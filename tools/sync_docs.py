#!/usr/bin/env python3
"""NOMAD MECHANICS — синхронизация документации с dashboard/project-data.json.

Единственный источник показателей — dashboard/project-data.json.
Скрипт проверяет данные и перезаписывает блоки между маркерами
<!-- AUTO:имя --> и <!-- /AUTO:имя --> в docs/*.md. Текст вне блоков не трогается.

  python3 tools/sync_docs.py          # проверить данные и обновить docs/
  python3 tools/sync_docs.py --check  # только проверить (код 1, если docs/ устарели)
"""
import json, math, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'dashboard' / 'project-data.json'
DOCS = ROOT / 'docs'
D = json.loads(DATA.read_text(encoding='utf-8'))

ST_RU = {'accepted': 'принят', 'planned': 'план', 'active': 'в работе', 'qa': 'на QA', 'blocked': 'заблокирован'}
SCR_RU = {'ds': 'на DS 1.0.2', 'partial': 'частично', 'stub': 'заглушка'}
LVL_RU = {'high': 'высокий', 'medium': 'средний', 'low': 'низкий'}
GRP_RU = {'prototype': 'Прототип', 'mvp': 'MVP и архитектура', 'build': 'Разработка', 'release': 'Выпуск'}


def rng(a, b):
    return f'{a}–{b}' if a != b else f'{a}'


def esc(s):
    return str(s).replace('|', '\\|')

# ---------- вычисления ----------

def calc():
    plan = [s for s in D['stages'] if s['status'] != 'accepted']
    r = D['estimate']['reserve']
    amin = sum(s['hours']['min'] for s in plan)
    amax = sum(s['hours']['max'] for s in plan)
    imin = sum((s['independent'] or s['hours'])['min'] for s in plan) + sum(p['hours'][0] for p in D['proposedStages'])
    imax = sum((s['independent'] or s['hours'])['max'] for s in plan) + sum(p['hours'][1] for p in D['proposedStages'])
    sc = D['screens']
    cnt = {k: sum(1 for x in sc if x['status'] == k) for k in SCR_RU}
    act = [e['hours'] for e in D['time']['entries'] if isinstance(e.get('hours'), (int, float))]
    return dict(plan=plan, amin=amin, amax=amax, rmin=round(amin * (1 + r)), rmax=round(amax * (1 + r)),
                imin=imin, imax=imax, irmin=round(imin * (1 + r)), irmax=round(imax * (1 + r)),
                scr=cnt, actual=sum(act))


def validate(C):
    err = []
    ids = [s['id'] for s in D['stages']]
    if len(ids) != len(set(ids)):
        err.append('повторяющиеся id этапов')
    for s in C['plan']:
        for d in s['deps']:
            if d not in ids:
                err.append(f'этап {s["id"]}: неизвестная зависимость {d}')
        if s['hours']['min'] > s['hours']['max']:
            err.append(f'этап {s["id"]}: min > max')
    if len(D['screens']) != 55:
        err.append(f'экранов {len(D["screens"])}, ожидается 55')
    at = D['estimate']['approvedTotal']
    if (C['rmin'], C['rmax']) != (at['min'], at['max']):
        err.append(f'итог с резервом {C["rmin"]}–{C["rmax"]} не совпадает с утверждённым {at["min"]}–{at["max"]}')
    for k in ('defects', 'runs'):
        for x in D['qa'][k]:
            if k == 'runs' and x['passed'] > x['total']:
                err.append(f'QA {x["release"]}: passed > total')
    did = [x['id'] for x in D['qa']['defects']]
    if len(did) != len(set(did)):
        err.append('повторяющиеся id дефектов')
    for e in D['time']['entries']:
        h = e.get('hours')
        if h is not None and (not isinstance(h, (int, float)) or h < 0):
            err.append(f'время {e}: часы должны быть числом ≥ 0 или null')
    A = D.get('automation')
    if A:  # блок «ChatGPT ↔ Claude» (PM-002): неподтверждённое не выдаётся за активное
        for s in A.get('sides', []):
            if s.get('mode') not in ('AUTO', 'MANUAL', 'unknown'):
                err.append(f'automation {s.get("id")}: режим {s.get("mode")}')
            if s.get('schedule') not in ('enabled', 'disabled', 'unconfirmed', 'unknown', 'failing'):
                err.append(f'automation {s.get("id")}: статус расписания {s.get("schedule")}')
            if s.get('schedule') == 'enabled' and not s.get('confirmed'):
                err.append(f'automation {s.get("id")}: «включено» без подтверждения')
        snap = A.get('snapshot') or {}
        if not snap.get('at') or not isinstance(snap.get('issues'), list):
            err.append('automation: нет снимка snapshot.at / snapshot.issues')
    return err

# ---------- блоки ----------

def b_roadmap(C):
    rows = ['| Этап | Задача | План, ч | Зависит от | Экраны | Статус |', '|---|---|---:|---|---|---|']
    for s in D['stages']:
        h = rng(s['hours']['min'], s['hours']['max']) if 'hours' in s else '—'
        rows.append(f"| {s['id']} | {esc(s['title'])} | {h} | {', '.join(s.get('deps', [])) or '—'} | {', '.join(s.get('screens', [])) or '—'} | {ST_RU[s['status']]} |")
    return '\n'.join(rows)


def b_totals(C):
    return (f"- Сумма этапов 5–24 без резерва: **{C['amin']}–{C['amax']} ч**.\n"
            f"- С резервом {int(D['estimate']['reserve']*100)}%: **{C['rmin']}–{C['rmax']} ч** — совпадает с утверждённой оценкой "
            f"{D['estimate']['approvedTotal']['min']}–{D['estimate']['approvedTotal']['max']} ч (проверено скриптом).\n"
            f"- По группам: " + '; '.join(
                f"{GRP_RU[g]} — {sum(s['hours']['min'] for s in C['plan'] if s['group']==g)}–{sum(s['hours']['max'] for s in C['plan'] if s['group']==g)} ч"
                for g in GRP_RU) + '.')


def b_independent(C):
    rows = ['| Этап | Утверждено, ч | Независимая оценка, ч | Комментарий |', '|---|---:|---:|---|']
    for s in C['plan']:
        i = s['independent']
        rows.append(f"| {s['id']} {esc(s['title'])} | {rng(s['hours']['min'], s['hours']['max'])} | "
                    f"{('**' + rng(i['min'], i['max']) + '**') if i else 'согласен'} | {esc(s['note']) or ''} |")
    for p in D['proposedStages']:
        rows.append(f"| {p['id']} {esc(p['title'])} (предложение) | — | **{rng(*p['hours'])}** | {esc(p['why'])} |")
    rows.append(f"| **Итого без резерва** | **{C['amin']}–{C['amax']}** | **{C['imin']}–{C['imax']}** | |")
    rows.append(f"| **Итого с резервом 20%** | **{C['rmin']}–{C['rmax']}** | **{C['irmin']}–{C['irmax']}** | |")
    rows.append(f"\nРазница с утверждённым планом: **+{(C['irmin']/C['rmin']-1)*100:.0f}%** по нижней и **+{(C['irmax']/C['rmax']-1)*100:.0f}%** по верхней границе.")
    return '\n'.join(rows)


def b_proposed(C):
    return '\n'.join(f"- **{p['id']} · {p['title']}** — {rng(*p['hours'])} ч, после этапа {p['after']}. {p['why']}." for p in D['proposedStages'])


def b_risks(C):
    rows = ['| ID | Уровень | Риск | Описание | Что делать |', '|---|---|---|---|---|']
    for r in D['risks']:
        src = f" ([источник]({r['src']}))" if r.get('src') else ''
        rows.append(f"| {r['id']} | {LVL_RU[r['level']]} | {esc(r['t'])} | {esc(r['d'])}{src} | {esc(r['m'])} |")
    return '\n'.join(rows)


def b_milestones(C):
    return '\n'.join(f"- **{m['id']}** — {m['title']} (после {'этапов' if isinstance(m['afterStage'], list) else 'этапа'} {', '.join(m['afterStage']) if isinstance(m['afterStage'], list) else m['afterStage']})" for m in D['milestones'])


def b_status(C):
    st = D['status']
    cur = next((s for s in D['stages'] if s['id'] == st['currentStage']), None)
    return (f"| Показатель | Значение |\n|---|---|\n"
            f"| Фаза | {st['phase']} |\n| Последний принятый этап | {st['lastAccepted']} |\n"
            f"| Текущий этап | {st['currentStage']} — {cur['title'] if cur else ''} ({st['currentState']}) |\n"
            f"| Экраны на DS 1.0.2 | {C['scr']['ds']} из 55 (частично — {C['scr']['partial']}, заглушки — {C['scr']['stub']}) |\n"
            f"| Осталось до релиза (утверждённый план) | {C['rmin']}–{C['rmax']} ч с резервом |\n"
            f"| Последний прогон QA | {D['qa']['runs'][-1]['release']}: {D['qa']['runs'][-1]['passed']}/{D['qa']['runs'][-1]['total']} |\n"
            f"| Открытых дефектов | {sum(1 for d in D['qa']['defects'] if d['status'] != 'closed')} |\n"
            f"| Обновлено | {D['meta']['updated']} ({D['meta']['updatedBy']}) |\n\n{st['summary']} {st['gate']}.")


def b_screens(C):
    rows = ['| Экран | Код | Название | Блок | Этап | Статус |', '|---|---|---|---|---:|---|']
    for s in D['screens']:
        rows.append(f"| {s['n']} | {s['code']} | {esc(s['t'])} | {esc(s['b'])} | {s['stage']} | {SCR_RU[s['status']]} |")
    return '\n'.join(rows)


def b_done(C):
    rows = ['| Этап | Содержание | Опубликовано | Тесты этапа |', '|---|---|---|---|']
    for s in D['stages']:
        if s['status'] == 'accepted':
            rows.append(f"| {s['id']} {esc(s['title'])} | {esc(s['result'])} | {', '.join(p[:16].replace('T', ' ') for p in s['publishedAt'])} | {s['tests']} |")
    return '\n'.join(rows)


def b_next(C):
    return '\n'.join(f"- [ ] {t['t']} — этап {t['stage']}, отвечает: {t['owner']}" for t in D['nextTasks'])


def b_links(C):
    out, g = [], None
    for l in D['links']:
        if l['group'] != g:
            g = l['group']; out.append(f'\n**{g}**\n')
        out.append(f"- [{l['t']}]({l['u']})")
    return '\n'.join(out).strip()


def b_decisions(C):
    rows = ['| ID | Дата | Область | Решение |', '|---|---|---|---|']
    rows += [f"| {d['id']} | {d['date']} | {d['area']} | {esc(d['t'])} |" for d in D['decisions']]
    return '\n'.join(rows)


def b_backlog(C):
    rows = ['| ID | Приоритет | Задача | Этап |', '|---|---|---|---|']
    rows += [f"| {b['id']} | {b['p']} | {esc(b['t'])} | {b['stage']} |" for b in D['backlog']]
    rows += ['', '**Известные ограничения прототипа**', '']
    rows += [f"- {k['id']} — {k['t']} → {k['backlog']}" for k in D['qa']['known']]
    return '\n'.join(rows)


def b_time_plan(C):
    rows = ['| Этап | План, ч | Факт, ч | Отклонение |', '|---|---:|---:|---:|']
    for s in D['stages']:
        if 'hours' not in s:
            continue
        a = s.get('actualHours')
        dev = '—' if a is None else f"{a - (s['hours']['min'] + s['hours']['max'])/2:+.1f} к середине"
        rows.append(f"| {s['id']} {esc(s['title'])} | {rng(s['hours']['min'], s['hours']['max'])} | {'—' if a is None else a} | {dev} |")
    rows.append(f"| **Итого факт по записям** | | **{C['actual']:g}** | |")
    return '\n'.join(rows)


def b_time_entries(C):
    rows = ['| Дата | Этап | Кто | Часы | Комментарий |', '|---|---|---|---:|---|']
    rows += [f"| {e['date']} | {e['stage']} | {e['who']} | {'не зафиксировано' if e['hours'] is None else e['hours']} | {esc(e['note'])} |" for e in D['time']['entries']]
    return '\n'.join(rows)


def b_publications(C):
    rows = ['| Этап | Момент публикации (git) |', '|---|---|']
    for s in D['stages']:
        for p in s.get('publishedAt', []):
            rows.append(f"| {s['id']} {esc(s['title'])} | {p.replace('T', ' ')} |")
    return '\n'.join(rows)


def b_qa_runs(C):
    rows = ['| Релиз | Дата | Набор | Пройдено | Всего |', '|---|---|---|---:|---:|']
    rows += [f"| {r['release']} | {r['date']} | {esc(r['suite'])} | {r['passed']} | {r['total']} |" for r in D['qa']['runs']]
    return '\n'.join(rows)


def b_defects(C):
    rows = ['| ID | P | Найден | Источник | Исправлен | Статус | Описание |', '|---|---|---|---|---|---|---|']
    rows += [f"| {d['id']} | {d['p']} | {d['found']} | {d['src']} | {d['fixed'] or '—'} | {'закрыт' if d['status']=='closed' else 'открыт'} | {esc(d['t'])} |" for d in D['qa']['defects']]
    return '\n'.join(rows)


def b_defect_stats(C):
    rows = ['| Приоритет | Всего | Открыто |', '|---|---:|---:|']
    for p in ('P0', 'P1', 'P2', 'P3'):
        a = [d for d in D['qa']['defects'] if d['p'] == p]
        rows.append(f"| {p} | {len(a)} | {sum(1 for d in a if d['status'] != 'closed')} |")
    return '\n'.join(rows) + '\n\n' + D['qa']['priorityNote']


def b_budget(C):
    rows = ['| Статья | Сумма | Этап | Источник цены |', '|---|---|---|---|']
    for b in D['budget']['planned']:
        t = b['type']
        if t == 'fixed':
            v = f"${b['amount']} / {b['period']}"
        elif t == 'variable':
            v = f"${b['unit']} {b['unitLabel']}"
        elif t == 'range':
            v = f"${b['min']}–{b['max']} / {b['period']} · {b['text']}"
        else:
            v = b['text']
        rows.append(f"| {esc(b['item'])} | {esc(v)} | {b['stage']} | {('[ссылка](' + b['source'] + ')') if b.get('source') else '—'} |")
    fixed = sum(b['amount'] for b in D['budget']['planned'] if b['type'] == 'fixed')
    rows.append(f"\nФиксированные платежи для публикации: **${fixed}** в первый год (Apple — ежегодно). Остальные статьи зависят от объёма и выбора на этапах 14–15.")
    return '\n'.join(rows)


def b_budget_actual(C):
    a = D['budget']['actual']
    if not a:
        return f"Записей нет. {D['budget']['actualNote']}"
    rows = ['| Дата | Статья | Сумма | Комментарий |', '|---|---|---:|---|']
    rows += [f"| {x['date']} | {esc(x['item'])} | ${x['amount']} | {esc(x.get('note',''))} |" for x in a]
    rows.append(f"| | **Итого** | **${sum(x['amount'] for x in a):g}** | |")
    return '\n'.join(rows)


BLOCKS = {k[2:].replace('_', '-'): v for k, v in globals().items() if k.startswith('b_')}


def render(text, C):
    def rep(m):
        name = m.group(1)
        if name not in BLOCKS:
            raise SystemExit(f'Неизвестный блок {name}')
        return f'<!-- AUTO:{name} -->\n{BLOCKS[name](C)}\n<!-- /AUTO:{name} -->'
    return re.sub(r'<!-- AUTO:([\w-]+) -->.*?<!-- /AUTO:\1 -->', rep, text, flags=re.S)


def main():
    check = '--check' in sys.argv
    C = calc()
    err = validate(C)
    for e in err:
        print('ОШИБКА ДАННЫХ:', e)
    stale = []
    for f in sorted(DOCS.glob('*.md')):
        old = f.read_text(encoding='utf-8')
        new = render(old, C)
        if new != old:
            stale.append(f.name)
            if not check:
                f.write_text(new, encoding='utf-8')
    print(('Устарели: ' if check else 'Обновлены: ') + (', '.join(stale) or 'нет'))
    print(f"План 5–24: {C['amin']}–{C['amax']} ч; с резервом {C['rmin']}–{C['rmax']} ч; независимая оценка {C['irmin']}–{C['irmax']} ч")
    sys.exit(1 if err or (check and stale) else 0)


if __name__ == '__main__':
    main()
