"""PM-002: Project Control Center — блок «ChatGPT ↔ Claude» и обновление по кнопке.
Без сети: GitHub API и шрифты подменяются синтетическими ответами (page.route).
Запуск: python3 test_dashboard.py [папка_результатов]. Печатает PASS/FAIL по каждой проверке."""
import copy, functools, http.server, json, os, re, sys, threading, time
from playwright.sync_api import sync_playwright

DEV = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(DEV)
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(DEV, 'test-out', 'test_dashboard')
os.makedirs(OUT, exist_ok=True)
DATA = json.load(open(os.path.join(ROOT, 'dashboard', 'project-data.json'), encoding='utf-8'))
SRC = open(os.path.join(ROOT, 'dashboard', 'index.html'), encoding='utf-8').read()
REPO = DATA['automation']['repo']
fails = 0
# элементы, выходящие за clientWidth вне контейнеров с собственной прокруткой — для диагностики переполнения
WIDE = """(()=>{const cw=document.documentElement.clientWidth;return [...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();if(r.right<=cw+0.5)return false;let q=e.parentElement;while(q&&q!==document.body){if(getComputedStyle(q).overflowX!=='visible')return false;q=q.parentElement}return true}).slice(0,6).map(e=>e.tagName+'#'+e.id+'.'+(e.className.baseVal??e.className)+' r='+e.getBoundingClientRect().right.toFixed(1)+' cw='+cw)})()"""


def ok(name, cond, info=''):
    global fails
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else f'  {info}'))
    fails += 0 if cond else 1


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_address[1]}/dashboard/'

# ---------- синтетические данные (вымышленные issue, не рабочие) ----------
T0 = '2030-01-01T10:00:00Z'


def issue(n, state, labels, title=None):
    return {'number': n, 'title': title or f'TEST-{n} — синтетическая задача', 'state': state,
            'labels': [{'name': x} for x in labels], 'created_at': T0, 'closed_at': T0 if state == 'closed' else None}


def cm(body, bot=False, at='2030-01-01T11:00:00Z'):
    return {'body': body + ('\n\n<!-- nomad-bot:x -->' if bot and '<!-- nomad-bot:' not in body else ''),
            'author_association': 'OWNER', 'created_at': at}


GH = {'issues': [], 'comments': {}, 'mode': 'ok', 'hits': 0, 'chits': 0}
DATA_OVR = {'data': None, 'hits': 0, 'fail': None}


def gh_route(route):
    u = route.request.url
    if '/comments' in u:
        GH['chits'] += 1
    else:
        GH['hits'] += 1
    if GH['mode'] == 'limit':
        return route.fulfill(status=403, headers={'x-ratelimit-remaining': '0', 'access-control-allow-origin': '*',
                                                  'access-control-expose-headers': 'x-ratelimit-remaining'}, body='{"message":"API rate limit exceeded"}')
    if GH['mode'] == 'down':
        return route.abort('internetdisconnected')
    m = re.search(r'/issues/(\d+)/comments', u)
    body = GH['comments'].get(int(m.group(1)), []) if m else GH['issues']
    route.fulfill(status=200, headers={'access-control-allow-origin': '*', 'content-type': 'application/json'}, body=json.dumps(body))


def data_route(route):
    DATA_OVR['hits'] += 1
    if DATA_OVR['fail']:
        return route.fulfill(status=DATA_OVR['fail'], headers={'content-type': 'text/plain'}, body='Service Unavailable')
    if DATA_OVR['data'] is None:
        return route.continue_()
    route.fulfill(status=200, headers={'content-type': 'application/json'}, body=json.dumps(DATA_OVR['data'], ensure_ascii=False))


def with_auto(**kw):
    d = copy.deepcopy(DATA)
    for k, v in kw.items():
        if k == 'sides':
            for s, (mode, sched, conf) in zip(d['automation']['sides'], v):
                s.update(mode=mode, schedule=sched, confirmed=conf)
        else:
            d['automation'][k] = v
    return d


errors = []
with sync_playwright() as p:
    # PM-003 r3 (D-026): обычные (не наложенные) полосы прокрутки, как в браузере ChatGPT и на десктопе:
    # переполнение считается против clientWidth, с учётом видимой вертикальной полосы
    b = p.chromium.launch(ignore_default_args=['--hide-scrollbars'])

    def new_page(w=1440, h=900, theme='dark'):
        ctx = b.new_context(viewport={'width': w, 'height': h})
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errors.append(m.text))
        pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, headers={'content-type': 'text/css'}, body=''))
        pg.route('https://fonts.gstatic.com/**', lambda r: r.fulfill(status=200, body=''))
        pg.route('https://api.github.com/**', gh_route)
        pg.route('**/dashboard/project-data.json', data_route)
        if theme == 'light':
            pg.add_init_script("try{localStorage.setItem('nm-pcc-theme','light')}catch(e){}")
        pg.goto(URL)
        pg.wait_for_function("document.querySelector('#refresh') && !document.querySelector('#refresh').disabled && document.querySelector('#ai .v')")
        return pg

    def text(pg, sel='#ai'):  # textContent: без text-transform у меток
        return pg.eval_on_selector(sel, 'e => e.textContent.replace(/\\s+/g, " ")')

    def shot_ai(pg, path):  # снимок раздела на полной странице: липкая шапка не перекрывает его
        bb = pg.evaluate("(() => { const r = document.querySelector('#s-ai').getBoundingClientRect(); return {x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height}; })()")
        pg.screenshot(path=path, full_page=True, clip={'x': max(0, bb['x'] - 8), 'y': max(0, bb['y'] - 8), 'width': bb['width'] + 16, 'height': bb['height'] + 16})

    def refresh(pg):
        pg.click('#refresh')
        pg.wait_for_function("!document.querySelector('#refresh').disabled")

    # ---------- 1. AUTO, живые данные, задача в работе ----------
    GH.update(mode='ok', issues=[issue(7, 'open', ['enhancement', 'claude:in-progress']), issue(6, 'closed', ['approved'])],
              comments={7: [cm('<!-- nomad-bot:claim issue=7 round=1 -->', at='2030-01-01T10:10:00Z'),
                            cm('Отчёт\n<!-- nomad-bot:report issue=7 round=1 ack=- -->', at='2030-01-01T10:20:00Z'),
                            cm('QA-замечания, раунд 1\n1. пункт', at='2030-01-01T10:30:00Z'),
                            cm('<!-- nomad-bot:claim issue=7 round=2 -->', at='2030-01-01T10:40:00Z')]})
    pg = new_page()
    t = text(pg)
    _A=DATA['automation']; _m={s['mode'] for s in _A['sides']}
    _exp=DATA['automation']['mode']['value'] if len(_m)==1 and _A['mode']['value'] in _m else 'РАССИНХРОНИЗИРОВАНО'
    ok('auto_mode_shown', _exp in pg.inner_text('#ai .grid .card .v'), pg.inner_text('#ai .grid .card .v'))
    ok('auto_live_source', 'живые данные GitHub' in t and pg.get_attribute('#ai', 'data-src') == 'live', t[:200])
    ok('task_number_link', pg.get_attribute('#ai h3 a', 'href') == f'https://github.com/{REPO}/issues/7')
    ok('task_stage_label', 'claude:in-progress' in t and 'Claude — работа и отчёт в Issue' in t)
    ok('task_round_2_of_3', '2 из 3' in t, t)
    ok('task_verdict_fail_previous_round', 'FAIL' in t and 'PASS' not in t.split('Последние события')[0])
    ok('queue_counts', re.search(r'claude:in-progress\s*#7\s*1', t) is not None and re.search(r'approved\s*#6\s*1', t) is not None, t)
    ok('events_from_comments', 'Claude взял задачу в работу (раунд 2)' in t and 'QA-замечания — FAIL' in t)
    ok('commands_memo_no_switch_buttons', 'gitcheck' in t and 'autogitcheck' in t and pg.locator('#ai button').count() == 0)
    ok('docs_links', pg.locator('#ai a[href$="docs/AUTOMATION.md"]').count() == 1 and pg.locator('#ai a[href$="docs/AUTOMATION_STATUS.md"]').count() == 1)
    ok('header_sync_state_actual', pg.get_attribute('#upd', 'data-state') == 'актуально' and 'живые данные GitHub' in pg.inner_text('#upd'))
    ok('header_time_qyzylorda', re.search(r'\d\d\.\d\d\.\d{4}, \d\d:\d\d:\d\d', pg.inner_text('#sync-at')) is not None, pg.inner_text('#upd'))
    sides = DATA['automation']['sides']  # пометка подтверждения совпадает с данными (не зависит от текущего факта)
    ok('schedule_confirmed_marks_match_data', all((f'Расписание {s["name"]}' in t) for s in sides)
       and t.count('не подтверждено') >= sum(1 for s in sides if not s['confirmed']), t[:600])
    # существующие разделы не нарушены
    ok('kpi_cards_8', pg.locator('section[aria-label="Ключевые показатели"] .card').count() == 8)
    ok('screens_55', pg.locator('#scr button').count() == 55)
    ok('calculator_4', pg.locator('#calc [data-sc]').count() == 4 and pg.locator('#gantt svg').count() == 1)
    pg.screenshot(path=f'{OUT}/1440_dark_auto_live.png', clip={'x': 0, 'y': 0, 'width': 1440, 'height': 900})
    shot_ai(pg, f'{OUT}/1440_dark_section_auto.png')

    # ---------- 2. нет периодических запросов ----------
    h0, d0 = GH['hits'] + GH['chits'], DATA_OVR['hits']
    pg.wait_for_timeout(4000)
    ok('no_background_polling', GH['hits'] + GH['chits'] == h0 and DATA_OVR['hits'] == d0, f'{h0}->{GH["hits"] + GH["chits"]}')
    js = SRC.split('<script>')[1]
    ok('no_interval_timers_in_code', 'setInterval' not in js and js.count('setTimeout') == 1 and 'clearTimeout(rz); rz = setTimeout' in js)
    ok('github_get_only', not re.search(r"method\s*:\s*'(POST|PATCH|PUT|DELETE)'", js) and 'Authorization' not in js)

    # ---------- 3. обновление по кнопке: вид сохраняется, изменения видны ----------
    pg.click('#scrf [data-f="4"]'); pg.click('#scr [data-n="33"]')
    pg.fill('#dq', 'AUTO')
    pg.evaluate("scrollTo(0, document.querySelector('#s-qa').offsetTop)"); pg.wait_for_timeout(100)
    y0 = pg.evaluate('scrollY'); marker = pg.evaluate('window.__mark = 42')
    at0 = pg.inner_text('#sync-at'); h0 = GH['hits']
    GH['issues'] = [issue(7, 'open', ['enhancement', 'claude:review']), issue(6, 'closed', ['approved'])]
    GH['comments'][7].append(cm('Отчёт 2\n<!-- nomad-bot:report issue=7 round=2 ack=- -->', at='2030-01-01T11:00:00Z'))
    DATA_OVR['data'] = with_auto(); DATA_OVR['data']['meta']['updatedBy'] = 'TEST-SNAPSHOT'
    pg.wait_for_timeout(1100)
    pg.evaluate("for (let i = 0; i < 5; i++) document.getElementById('refresh').click()")
    pg.wait_for_function("!document.querySelector('#refresh').disabled")
    t = text(pg)
    ok('refresh_single_request_on_rapid_clicks', GH['hits'] - h0 == 1, GH['hits'] - h0)
    ok('refresh_label_change_visible', 'claude:review' in t and 'ChatGPT — независимая приёмка' in t, t[:400])
    ok('review_no_false_pass', 'нет результата' in t and 'PASS' not in t.split('Последние события')[0])
    ok('refresh_data_change_visible', 'TEST-SNAPSHOT' in pg.inner_text('footer'))
    ok('refresh_no_page_reload', pg.evaluate('window.__mark') == 42)
    ok('refresh_keeps_filters', pg.locator('#scrf .chip.on').inner_text() == 'Этап 4' and pg.input_value('#dq') == 'AUTO' and pg.inner_text('#scrd').startswith('33'))
    ok('refresh_keeps_scroll', abs(pg.evaluate('scrollY') - y0) <= 2, f"{y0} -> {pg.evaluate('scrollY')}")
    ok('refresh_time_updated', pg.inner_text('#sync-at') != at0)

    # ---------- 4. отказ сети и восстановление ----------
    at1 = pg.inner_text('#sync-at')
    pg.wait_for_timeout(1100)
    GH['mode'] = 'down'; refresh(pg)
    t = text(pg)
    ok('network_down_state', pg.get_attribute('#upd', 'data-state') == 'нет связи', pg.inner_text('#upd'))
    ok('network_down_keeps_success_time', pg.inner_text('#sync-at') == at1)
    ok('network_down_marks_old_live', 'последние живые данные' in t and 'GitHub недоступен' in t)
    shot_ai(pg, f'{OUT}/1440_dark_section_network_down.png')
    GH['mode'] = 'ok'; refresh(pg)
    ok('network_recovered', pg.get_attribute('#upd', 'data-state') == 'актуально' and pg.inner_text('#sync-at') != at1 and 'GitHub недоступен' not in text(pg))

    # ---------- 4a. частичный сбой: project-data.json 503, GitHub успешен (QA PM-002 р.1, P2) ----------
    at2 = pg.inner_text('#sync-at'); foot0 = pg.inner_text('footer')
    pg.wait_for_timeout(1100)
    DATA_OVR['fail'] = 503
    GH['issues'] = [issue(7, 'open', ['enhancement', 'claude:todo']), issue(6, 'closed', ['approved'])]
    refresh(pg)
    t = text(pg)
    ok('partial_data503_keeps_success_time', pg.inner_text('#sync-at') == at2, f"{at2} -> {pg.inner_text('#sync-at')}")
    ok('partial_data503_state', pg.get_attribute('#upd', 'data-state') == 'нет связи', pg.inner_text('#upd'))
    part = pg.inner_text('#sync-part') if pg.locator('#sync-part').count() else ''
    ok('partial_data503_sources_marked', 'данные нет связи' in part and 'GitHub ок' in part, part)
    ok('partial_data503_live_issues_shown', 'claude:todo' in t and 'живые данные GitHub' in t, t[:300])
    ok('partial_data503_old_data_kept', pg.inner_text('footer') == foot0)
    shot_ai(pg, f'{OUT}/1440_dark_section_partial_data503.png')
    pg.screenshot(path=f'{OUT}/1440_dark_header_partial_data503.png', clip={'x': 0, 'y': 0, 'width': 1440, 'height': 120})
    pg.set_viewport_size({'width': 320, 'height': 860}); pg.wait_for_timeout(200)
    pg.wait_for_timeout(300)
    ok('partial_data503_no_overflow_320', pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0 and pg.locator('#sync-part').is_visible(), [pg.evaluate('[document.documentElement.scrollWidth, document.documentElement.clientWidth]'), pg.locator('#sync-part').is_visible(), pg.evaluate(WIDE), pg.evaluate("""[...document.querySelectorAll('*')].filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+0.5&&getComputedStyle(e).overflowX==='visible').slice(0,12).map(e=>e.tagName+'#'+e.id+'.'+(e.className.baseVal??e.className)+' sw='+e.scrollWidth+' cw='+e.clientWidth)""")])
    pg.screenshot(path=f'{OUT}/320_dark_header_partial_data503.png', clip={'x': 0, 'y': 0, 'width': 320, 'height': 200})
    pg.set_viewport_size({'width': 1440, 'height': 900}); pg.wait_for_timeout(200)
    pg.wait_for_timeout(1100)
    DATA_OVR['fail'] = None; refresh(pg)
    ok('partial_data503_recovered', pg.get_attribute('#upd', 'data-state') == 'актуально' and pg.inner_text('#sync-at') != at2 and pg.locator('#sync-part').count() == 0)

    # ---------- 4b. частичный сбой: project-data.json успешен, GitHub недоступен ----------
    at3 = pg.inner_text('#sync-at')
    pg.wait_for_timeout(1100)
    GH['mode'] = 'down'; refresh(pg)
    part = pg.inner_text('#sync-part') if pg.locator('#sync-part').count() else ''
    ok('partial_gh_down_keeps_success_time', pg.inner_text('#sync-at') == at3, f"{at3} -> {pg.inner_text('#sync-at')}")
    ok('partial_gh_down_sources_marked', 'данные ок' in part and 'GitHub нет связи' in part and pg.get_attribute('#upd', 'data-state') == 'нет связи', part)
    pg.wait_for_timeout(1100)
    GH['mode'] = 'ok'; refresh(pg)
    ok('partial_gh_down_recovered', pg.get_attribute('#upd', 'data-state') == 'актуально' and pg.inner_text('#sync-at') != at3 and pg.locator('#sync-part').count() == 0)
    pg.context.close()

    # ---------- 5. GitHub недоступен с самого начала: снимок, без ложных статусов ----------
    DATA_OVR['data'] = None
    GH['mode'] = 'limit'
    pg = new_page(1440, 900)
    t = text(pg)
    ok('github_limit_snapshot', pg.get_attribute('#ai', 'data-src') == 'snapshot' and 'сохранённый снимок' in t and 'лимит запросов GitHub исчерпан' in t, t[:300])
    ok('github_limit_no_live_claim', 'живые данные GitHub' not in t and pg.get_attribute('#upd', 'data-state') == 'нет связи' and 'ещё не было' in pg.inner_text('#sync-at'))
    snap_at = DATA['automation']['snapshot']['at']
    ok('github_limit_snapshot_time', snap_at[8:10] + '.' + snap_at[5:7] in t)
    shot_ai(pg, f'{OUT}/1440_dark_section_github_limit.png')
    pg.context.close()
    GH['mode'] = 'ok'

    # ---------- 6. MANUAL / рассинхронизация / BLOCKED / нет задач ----------
    cases = [
        ('manual', with_auto(sides=[('MANUAL', 'disabled', True), ('MANUAL', 'disabled', True)], mode={'value': 'MANUAL', 'since': '2030-01-01T10:00:00+05:00', 'source': 'TEST gitcheck'}), 'MANUAL'),
        ('desync_modes', with_auto(sides=[('AUTO', 'enabled', True), ('MANUAL', 'disabled', True)]), 'РАССИНХРОНИЗИРОВАНО'),
        ('desync_schedule', with_auto(sides=[('AUTO', 'disabled', True), ('AUTO', 'unconfirmed', False)]), 'РАССИНХРОНИЗИРОВАНО'),
        ('blocked', with_auto(blocker='TEST: нет права записи в Issues'), 'BLOCKED'),
    ]
    GH['issues'] = [issue(9, 'open', ['claude:review'])]; GH['comments'] = {9: [cm('<!-- nomad-bot:report issue=9 round=1 ack=- -->')]}
    for name, data, want in cases:
        DATA_OVR['data'] = data
        pg = new_page(1440, 900)
        v = pg.inner_text('#ai .grid .card .v')
        ok(f'state_{name}', v == want, v)
        if name == 'desync_schedule':
            tt = text(pg)
            ok('chatgpt_schedule_not_confirmed', 'Не подтверждено' in tt and 'не подтверждено' in tt, tt[:400])
        if name in ('manual', 'blocked', 'desync_modes'):
            shot_ai(pg, f'{OUT}/1440_dark_section_{name}.png')
        pg.context.close()
    DATA_OVR['data'] = None
    GH['issues'] = [issue(6, 'closed', ['approved']), issue(5, 'open', ['documentation'])]; GH['comments'] = {}
    pg = new_page(1440, 900)
    t = text(pg)
    ok('state_no_tasks', 'Нет задач' in t and GH['chits'] >= 0, t[:300])
    shot_ai(pg, f'{OUT}/1440_dark_section_no_tasks.png')
    pg.context.close()
    GH['issues'] = [issue(9, 'open', ['needs-owner'])]; GH['comments'] = {9: [cm('<!-- nomad-bot:fail issue=9 round=3 ack=- -->')]}
    pg = new_page(1440, 900)
    t = text(pg)
    ok('state_needs_owner_task', 'needs-owner' in t and 'BLOCKED' in t and 'Владелец — решение' in t, t[:400])
    pg.context.close()

    # ---------- 7. ширины и темы: без горизонтального переполнения ----------
    GH['issues'] = [issue(7, 'open', ['enhancement', 'claude:in-progress'], 'TEST-7 — очень длинное синтетическое название задачи для проверки переноса строк в карточке текущей задачи')]
    GH['comments'] = {7: [cm('<!-- nomad-bot:claim issue=7 round=1 -->')]}
    for theme in ('dark', 'light'):
        for w in (320, 390, 768, 1440):
            pg = new_page(w, 860, theme)
            over = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
            ok(f'no_overflow_{w}_{theme}', over <= 0, over)
            ok(f'refresh_visible_{w}_{theme}', pg.locator('#refresh').is_visible() and pg.locator('#upd').is_visible())
            ok(f'theme_{w}_{theme}', pg.evaluate("document.documentElement.classList.contains('light')") == (theme == 'light'))
            pg.screenshot(path=f'{OUT}/{w}_{theme}_header.png')
            shot_ai(pg, f'{OUT}/{w}_{theme}_section.png')
            pg.context.close()

    # ---------- 8. PM-003: план MVP 1.1 (данные — реальный project-data.json, только чтение) ----------
    P11 = DATA.get('plan11')
    ok('plan11_in_data', bool(P11))
    if P11:
        a = sum(x['h'][0] for x in P11['stages']); bb = sum(x['h'][1] for x in P11['stages']); r = 1 + P11['reserve']
        ok('plan11_mvp_screens_44', sum(1 for s in DATA['screens'] if s.get('release') == 'MVP') == 44)
        ok('plan11_no_double_count', not ({x['id'] for x in P11['stages']} & {x['id'] for x in P11['deferred']}))
        ok('plan10_hours_kept', (DATA['estimate']['approvedTotal']['min'], DATA['estimate']['approvedTotal']['max']) == (460, 748))
        for w in (320, 1440):
            pg = new_page(w, 860)
            t = text(pg, '#mvp')
            def hn(v):  # число в формате страницы (ru-RU, неразрывный пробел в тысячах)
                return pg.evaluate(f"rng({v[0]}, {v[1]})").replace("\xa0", " ").replace("\u202f", " ")
            ok(f'plan11_totals_shown_{w}', hn((round(a * r), round(bb * r))) in t and hn((a, bb)) in t, t[:300])
            ok(f'plan11_status_from_data_{w}', DATA['plan11']['status'].lower() in pg.inner_text('#s-mvp .sh').lower())
            rows = pg.eval_on_selector_all('#mvptab tbody tr', 'r => r.length')
            ok(f'plan11_rows_{w}', rows == len(P11['stages']) + 1, rows)
            ok(f'plan11_cond_and_acc_shown_{w}', all(('приёмка: ' + ', '.join(x['acc'])) in t for x in P11['stages'] if x.get('acc'))
               and t.count('условно ') >= sum(1 for x in P11['stages'] if x.get('cond')), t[:200])
            ids = pg.eval_on_selector_all('#gantt .bar', 'g => g.map((x) => x.dataset.id)')
            ok(f'gantt_no_deferred_{w}', '10' not in ids and '11' not in ids and '14' in ids, ids)
            ok(f'gantt_14_before_5_{w}', pg.evaluate("(() => { const s = schedule('mid', ST); const f = (i) => s.items.find((x) => x.id === i); return f('14').end <= f('5').start && f('14').end <= f('7').start; })()"))
            over = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
            ok(f'plan11_no_overflow_{w}', over <= 0, over)
            if w == 1440:
                bx = pg.evaluate("(() => { const r = document.querySelector('#s-mvp').getBoundingClientRect(); return {x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height}; })()")
                pg.screenshot(path=f'{OUT}/plan11_{w}.png', full_page=True, clip={'x': max(0, bx['x'] - 8), 'y': max(0, bx['y'] - 8), 'width': bx['width'] + 16, 'height': bx['height'] + 16})
            pg.context.close()

    # ---------- 9. PM-003 раунд 2: Гантт и калькулятор — выбор плана 1.0 (архив) / 1.1 (предложение) ----------
    if P11:
        ids11 = [x['id'] for x in P11['stages']]
        a11 = sum(x['h'][0] for x in P11['stages']); b11 = sum(x['h'][1] for x in P11['stages']); r11 = 1 + P11['reserve']
        rem10 = [s for s in DATA['stages'] if s.get('hours')]  # архив 1.0 — фиксированный набор этапов 5–24 (B-022)
        a10 = sum(s['hours']['min'] for s in rem10); b10 = sum(s['hours']['max'] for s in rem10)
        for w in (320, 390, 768, 1440):
            pg = new_page(w, 900)
            ok(f'plan_switch_default_11_{w}', pg.evaluate('planKey()') == '11' and pg.get_attribute('#c-pl [data-v="11"]', 'aria-pressed') == 'true')
            ok(f'plan_switch_labels_{w}', 'утверждён' in pg.inner_text('#c-pl [data-v="11"]') and 'архив' in pg.inner_text('#c-pl [data-v="10"]'))
            bars = pg.eval_on_selector_all('#gantt .bar', 'g => g.map((x) => x.dataset.id)')
            ok(f'gantt11_stages_from_plan11_{w}', sorted(bars) == sorted(ids11) and all(i in bars for i in ('A-P', 'A1', 'A4', 'P-A', 'P-B', 'P-C')), bars)
            if w == 1440:
                res = pg.evaluate("""(() => { const o = {}; for (const sc of ['min', 'mid', 'max']) for (const rv of [true, false]) o[sc + rv] = Math.round(schedule(sc, { ...ST, reserve: rv }, '11').hours); return o; })()""")
                exp = {'mintrue': round(a11 * r11), 'minfalse': a11, 'midtrue': round((a11 + b11) / 2 * r11), 'midfalse': round((a11 + b11) / 2), 'maxtrue': round(b11 * r11), 'maxfalse': b11}
                ok('calc11_hours_min_mid_max_reserve', res == exp, (res, exp))
                deps_ok = pg.evaluate("""(() => { const s = schedule('max', ST, '11'), f = Object.fromEntries(s.items.map((x) => [x.id, x]));
                  return s.items.every((x) => x.deps.every((d) => !f[d] || f[d].end <= x.start + 1e-9)) && D.plan11.stages.every((p) => JSON.stringify(f[p.id].deps) === JSON.stringify(p.deps)); })()""")
                ok('calc11_deps_respected', deps_ok)
                ok('calc11_reserve_lengthens', pg.evaluate("schedule('mid', { ...ST, reserve: true }, '11').endDays > schedule('mid', { ...ST, reserve: false }, '11').endDays"))
                ok('calc11_indep_hidden', pg.evaluate("document.querySelector('#c-sc [value=\"indep\"]').disabled && document.querySelector('#c-sc [value=\"indep\"]').hidden"))
                c = text(pg, '#calc')
                ok('calc11_cards_labeled', 'MVP 1.1' in c and 'утверждён' in c and 'План 1.0' in c and pg.locator('#calc [data-pl="11"]').count() == 3, c)
                ok('gantt11_note_approved_estimate', 'утверждён владельцем 08.12.2026' in pg.inner_text('#g-note') and 'B-022' in pg.inner_text('#g-note') and 'MVP 1.1' in pg.inner_text('#g-sub'))
            pg.click('#c-pl [data-v="10"]')
            bars = pg.eval_on_selector_all('#gantt .bar', 'g => g.map((x) => x.dataset.id)')
            ok(f'gantt10_archive_{w}', pg.evaluate('planKey()') == '10' and sorted(bars) == sorted(s['id'] for s in rem10) and 'архив' in pg.inner_text('#g-sub').lower(), bars)
            if w == 1440:
                r10 = 1 + DATA['estimate']['reserve']
                h10 = pg.evaluate("[Math.round(schedule('min', { ...ST, reserve: true }, '10').hours), Math.round(schedule('max', { ...ST, reserve: true }, '10').hours)]")
                ok('calc10_archive_equals_approved', h10 == [round(a10 * r10), round(b10 * r10)] == [DATA['estimate']['approvedTotal']['min'], DATA['estimate']['approvedTotal']['max']], h10)
                ok('calc10_indep_available', not pg.evaluate("document.querySelector('#c-sc [value=\"indep\"]').disabled") and pg.locator('#calc [data-sc="indep"]').count() == 1)
                pg.click('#calc [data-sc="indep"]')
                ok('calc10_indep_selected', pg.evaluate("ST.plan === '10' && ST.scen === 'indep'"))
                pg.click('#c-pl [data-v="11"]')
                ok('switch_back_indep_to_mid', pg.evaluate("planKey() === '11' && ST.scen === 'mid'"))
                pg.click('#c-pl [data-v="10"]')
            over = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
            ok(f'plan_switch_no_overflow_{w}', over <= 0, over)
            pg.click('#c-pl [data-v="11"]')
            pg.locator('#s-gantt').scroll_into_view_if_needed()
            bx = pg.evaluate("(() => { const r = document.querySelector('#s-gantt').getBoundingClientRect(); return {x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height}; })()")
            pg.screenshot(path=f'{OUT}/gantt11_{w}.png', full_page=True, clip={'x': max(0, bx['x'] - 8), 'y': max(0, bx['y'] - 8), 'width': bx['width'] + 16, 'height': bx['height'] + 16})
            pg.context.close()

    ok('no_js_errors', not errors, errors[:5])
    b.close()
srv.shutdown()
sys.exit(1 if fails else 0)
