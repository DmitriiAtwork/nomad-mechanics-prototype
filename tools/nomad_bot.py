#!/usr/bin/env python3
"""Служебный скрипт автономного цикла ChatGPT → Claude для NOMAD MECHANICS.

Адаптация tools/lifeos_bot.py из проекта LIFE OS. Работает только с GitHub Issues
репозитория DmitriiAtwork/nomad-mechanics-prototype через REST api.github.com
(авторизацию добавляет прокси среды Claude; токенов в коде и репозитории нет).

Команды:
  next                          выбрать задачу: JSON задачи или NONE / BUSY / CAP
  claim N [ROUND]               взять задачу N: метка claude:in-progress + комментарий о начале
  report N ROUND FILE [ACK]     отчёт из FILE, метка claude:review
  fail N ROUND FILE [ACK]       причина остановки из FILE, метка needs-owner
  open TITLE FILE               создать служебное issue Claude (например, согласование); не считается задачей
  ensure-labels                 создать недостающие метки цикла
  Код выхода 3 и строка BLOCKED — у приложения Claude нет права записи в Issues (нужен владелец).
  selftest                      проверить доступ к API (только чтение)

Запуск работы — только метка claude:todo (явная готовность); замечания — QA-комментарии (см. pick).

Ограничители (в коде, а не в тексте задания):
  MAX_ROUNDS  — не больше 3 отчётов Claude на одно issue, затем needs-owner;
  DAILY_CAP   — не больше 6 отчётов Claude в сутки по всему репозиторию (сутки по UTC+5);
  STALE_HOURS — claude:in-progress дольше 3 ч переводится в needs-owner;
  одна задача за запуск; Claude не ставит себе claude:todo и не закрывает issue.
"""
import datetime as dt
import json
import re
import subprocess
import sys

REPO = 'DmitriiAtwork/nomad-mechanics-prototype'
MARK = '<!-- nomad-bot:'
MAX_ROUNDS, DAILY_CAP, STALE_HOURS = 3, 6, 3
STOPCMD = re.compile(r'(?m)^\s*/(stop|ok)\b')
SKIP = {'needs-owner', 'approved', 'claude:skip', 'claude:in-progress'}
TRUSTED = {'OWNER', 'MEMBER', 'COLLABORATOR'}
TZ = dt.timezone(dt.timedelta(hours=5))  # Asia/Qyzylorda
LABELS = {
    'claude:todo': ('1d76db', 'Задача для Claude (необязательно: новые issue берутся сами)'),
    'claude:in-progress': ('fbca04', 'Claude выполняет задачу'),
    'claude:review': ('0e8a16', 'Отчёт Claude готов, ждёт аудита ChatGPT'),
    'needs-owner': ('b60205', 'Автоматика остановлена: нужно решение владельца'),
    'approved': ('5319e7', 'Принято ChatGPT / владельцем'),
    'claude:skip': ('cccccc', 'Автоматика не трогает это issue'),
}


def api(method, path, body=None, ok=(200, 201, 204)):
    cmd = ['curl', '-sS', '-X', method, '-H', 'Accept: application/vnd.github+json',
           '-H', 'Content-Type: application/json', '-w', '\n%{http_code}', 'https://api.github.com' + path]
    if body is not None:
        cmd += ['--data-binary', json.dumps(body, ensure_ascii=False)]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=60).stdout
    b, code = out.rsplit('\n', 1)
    code = int(code)
    if code not in ok:
        if code == 403 and method != 'GET' and 'not accessible by integration' in b:
            # Нет права записи в Issues у приложения Claude для этого репозитория — внешний блокер.
            print(f'BLOCKED: GitHub API {method} {path}: HTTP 403 Resource not accessible by integration')
            sys.exit(3)
        raise SystemExit(f'GitHub API {method} {path}: HTTP {code} {b[:300]}')
    return json.loads(b) if b.strip() else None


def pages(path):
    out, p = [], 1
    while True:
        sep = '&' if '?' in path else '?'
        r = api('GET', f'{path}{sep}per_page=100&page={p}')
        out += r
        if len(r) < 100:
            return out
        p += 1


def is_bot(c):
    """Комментарий (или issue) Claude: служебная метка или публикация через приложение claude."""
    app = (c.get('performed_via_github_app') or {}).get('slug')
    return MARK in (c.get('body') or '') or app == 'claude'


def labels(i):
    return [l['name'] for l in i.get('labels', [])]


def set_labels(n, add=(), remove=()):
    for l in remove:
        try:
            api('DELETE', f'/repos/{REPO}/issues/{n}/labels/{l}', ok=(200, 204, 404))
        except SystemExit:
            pass
    if add:
        api('POST', f'/repos/{REPO}/issues/{n}/labels', {'labels': list(add)})


def comment(n, text):
    return api('POST', f'/repos/{REPO}/issues/{n}/comments', {'body': text})


def hours_since(ts):
    return (dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(ts.replace('Z', '+00:00'))).total_seconds() / 3600


STATUSES = ['claude:todo', 'claude:in-progress', 'claude:review', 'approved', 'needs-owner']
QA_HEAD = re.compile(r'(?i)\bQA\b|замечани')


def transition(kind):
    """Один актуальный статус (регламент AUTOMATION 1.0): ставит новый и снимает все прочие статусы цикла.
    approved Claude не ставит и не снимает (это решение ChatGPT)."""
    new = {'claim': 'claude:in-progress', 'report': 'claude:review', 'fail': 'needs-owner', 'stale': 'needs-owner',
           'limit': 'needs-owner'}[kind]
    return [new], [x for x in STATUSES if x not in (new, 'approved')]


def is_qa(c):
    """Явно обозначенное QA-замечание: первая непустая строка содержит «QA» или «замечани»."""
    first = next((l for l in (c.get('body') or '').splitlines() if l.strip()), '')
    return bool(QA_HEAD.search(first))


def pick(issues, comments_of, today_reports):
    """Чистая логика выбора (без сети, проверяется tools/bot_test.py).
    Работу запускает только явная готовность: метка claude:todo (её ставит ChatGPT: новая задача или возврат после FAIL).
    Замечания для раунда — новые (не квитированные) QA-комментарии участников; информационные комментарии
    работу не запускают и в задание не попадают.
    Возвращает ('BUSY'|'CAP'|'NONE'|'TASK', данные, действия), где действия — список (вид, номер)."""
    actions = []
    for i in issues:
        if 'claude:in-progress' in labels(i):
            if hours_since(i['updated_at']) > STALE_HOURS:
                actions.append(('stale', i['number']))
            else:
                return 'BUSY', None, actions
    if today_reports >= DAILY_CAP:
        return 'CAP', None, actions
    for i in issues:
        L = labels(i)
        if SKIP & set(L) or ('stale', i['number']) in actions or 'claude:todo' not in L:
            continue
        cs = comments_of(i['number'])
        bot = [c for c in cs if is_bot(c)]
        reports = [c for c in bot if MARK + 'report' in c['body'] or MARK + 'fail' in c['body']]
        acked = {x for a in re.findall(r'ack=([\w,]+)', ' '.join(c['body'] for c in bot)) for x in a.split(',')}
        fresh = [c for c in cs if not is_bot(c) and c.get('author_association') in TRUSTED and str(c['id']) not in acked]
        if any(STOPCMD.search(c['body'] or '') for c in fresh):
            continue  # /ok или /stop после последнего отчёта — квитанция, работы нет
        qa = [c for c in fresh if is_qa(c)]
        if len(reports) >= MAX_ROUNDS:
            actions.append(('limit', i['number']))
            continue
        issue_key = f'i{i["id"]}'
        ack = [str(c['id']) for c in qa] + ([] if (bot or issue_key in acked) else [issue_key])
        return 'TASK', {'number': i['number'], 'title': i['title'], 'round': len(reports) + 1,
                        'body': i.get('body') or '', 'labels': L,
                        'new_comments': [{'id': c['id'], 'author': c['user']['login'], 'at': c['created_at'],
                                          'body': c['body']} for c in qa],
                        'ignored_info_comments': len(fresh) - len(qa),
                        'previous_reports': len(reports), 'ack': ack}, actions
    return 'NONE', None, actions


def cmd_next():
    issues = [i for i in pages(f'/repos/{REPO}/issues?state=open&sort=created&direction=asc') if 'pull_request' not in i]
    start = dt.datetime.now(TZ).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    today = [c for c in pages(f'/repos/{REPO}/issues/comments?since={start}')
             if MARK + 'report' in (c.get('body') or '') and c['created_at'] >= start]
    cache = {}

    def comments_of(n):
        if n not in cache:
            cache[n] = pages(f'/repos/{REPO}/issues/{n}/comments')
        return cache[n]

    kind, task, actions = pick(issues, comments_of, len(today))
    for what, n in actions:
        add, rem = transition(what)
        set_labels(n, add=add, remove=rem)
        if what == 'stale':
            comment(n, f'Автоматика: задача в работе больше {STALE_HOURS} ч — вероятно, прерванный запуск. '
                       f'Остановлено, нужно решение владельца.\n\n{MARK}stale -->')
        else:
            comment(n, f'Автоматика: достигнут лимит {MAX_ROUNDS} раунда(ов) на задачу. Чтобы не зациклиться, '
                       f'Claude остановлен — нужно решение владельца.\n\n{MARK}limit -->')
    print(json.dumps(task, ensure_ascii=False, indent=1) if kind == 'TASK' else kind)


FOOT = '\n\n---\n_Claude · автономный цикл NOMAD MECHANICS (docs/AUTOMATION.md)_'


def footer(kind, n, rnd, ack):
    return f'\n\n{MARK}{kind} issue={n} round={rnd} ack={",".join(ack) if ack else "-"} -->'


def main():
    a = sys.argv[1:]
    if not a:
        print(__doc__)
        return
    c = a[0]
    if c == 'next':
        cmd_next()
    elif c == 'claim':
        n = int(a[1])
        rnd = a[2] if len(a) > 2 else '?'
        add, rem = transition('claim')
        set_labels(n, add=add, remove=rem)
        comment(n, f'Claude: задача принята в работу автоматически (раунд {rnd}), метка `claude:in-progress`. '
                   f'Отчёт с версией, SHA коммита, тестами и ссылкой на публикацию будет здесь.{FOOT}\n\n'
                   f'{MARK}claim issue={n} round={rnd} -->')
        print('claimed', n)
    elif c in ('report', 'fail'):
        n, rnd, f = int(a[1]), int(a[2]), a[3]
        ack = a[4].split(',') if len(a) > 4 and a[4] else []
        text = open(f, encoding='utf-8').read()
        r = comment(n, text + FOOT + footer('report' if c == 'report' else 'fail', n, rnd, ack))
        add, rem = transition(c)
        set_labels(n, add=add, remove=rem)
        print(r['html_url'])
    elif c == 'open':
        title, f = a[1], a[2]
        body = open(f, encoding='utf-8').read() + FOOT + f'\n\n{MARK}issue -->'
        r = api('POST', f'/repos/{REPO}/issues', {'title': title, 'body': body})
        print(r['html_url'])
    elif c == 'ensure-labels':
        have = {l['name'] for l in pages(f'/repos/{REPO}/labels')}
        for name, (color, desc) in LABELS.items():
            if name not in have:
                api('POST', f'/repos/{REPO}/labels', {'name': name, 'color': color, 'description': desc})
                print('создана метка', name)
        print('ok')
    elif c == 'selftest':
        api('GET', f'/repos/{REPO}')
        print('ok')
    else:
        print(__doc__)


if __name__ == '__main__':
    main()
