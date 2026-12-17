"""Этап 19 (#27): чат и уведомления в ВЕБ-РЕНДЕРЕ (не нативная сборка). Три независимые сессии браузера —
райдер, выбранный механик и третий аккаунт — против реального FastAPI через scripts/serve_web.mjs.
Заявка, предложения и выбор готовятся через API (как в e2e), всё остальное — через интерфейс. Скриншоты 390 × 844.

python3 scripts/ui_chat_check.py http://127.0.0.1:8081 ../docs/stage-19/screens
"""
import asyncio
import json
import os
import sys
import urllib.request
import uuid

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'screens'
os.makedirs(OUT, exist_ok=True)
R = []
RIDER, MECH, THIRD = '+447700900001', '+447700900011', '+447700900012'


def ok(name, cond, info=''):
    R.append({'check': name, 'pass': bool(cond), 'info': str(info)})
    print('PASS' if cond else 'FAIL', name, info, flush=True)


def api(method, path, body=None, token=None):
    h = {'Content-Type': 'application/json', 'Idempotency-Key': str(uuid.uuid4())}
    if token:
        h['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(BASE + path, method=method, headers=h, data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode() or 'null')


def token(phone):
    code = api('POST', '/v1/auth/otp/request', {'phone': phone})['test_code']
    return api('POST', '/v1/auth/otp/verify', {'phone': phone, 'code': code})['access_token']


async def tid(p, t):
    return p.locator(f'[data-testid="{t}"]').first


async def body(p):
    return await p.inner_text('body')


async def login(p, phone, role):
    await p.goto(BASE)
    await p.wait_for_timeout(300)
    await p.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)
    await (await tid(p, 'api-url')).fill(BASE)
    await (await tid(p, 'api-save')).click()
    await p.wait_for_timeout(600)
    await (await tid(p, 'phone')).fill(phone)
    await (await tid(p, 'request-code')).click()
    await p.wait_for_timeout(700)
    await (await tid(p, 'verify')).click()
    await p.wait_for_timeout(900)
    await (await tid(p, f'role-{role}')).click()
    await p.wait_for_timeout(1500)


async def shot(p, name):
    await p.screenshot(path=f'{OUT}/27_{name}.png')


async def main():
    tr, tm, tt = token(RIDER), token(MECH), token(THIRD)
    veh = api('GET', '/v1/me/vehicles', token=tr)[0]['id']
    sos = api('POST', '/v1/sos', {'vehicle_id': veh, 'problem': 'chain', 'description': 'Цепь (веб-чат)', 'landmark': 'Тест',
                                  'point': {'lat': 43.238, 'lon': 76.945}, 'services': ['mobile']}, tr)
    s = sos['services'][0]['id']
    o = api('POST', f'/v1/services/{s}/offers', {'price': 900000, 'eta_min': 20}, tm)
    api('POST', f'/v1/services/{s}/offers', {'price': 1100000, 'eta_min': 35}, tt)
    deal = api('POST', f'/v1/services/{s}/pick', {'offer_id': o['id']}, tr)['services'][0]['assignment']['deal_id']
    conv = api('GET', f'/v1/deals/{deal}/conversation', token=tr)['id']
    num = sos['number']
    print('setup', num, conv)

    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        vp = {'width': 390, 'height': 844}
        rc, mc, tc = [await b.new_context(viewport=vp, device_scale_factor=2) for _ in range(3)]
        r, m, t = await rc.new_page(), await mc.new_page(), await tc.new_page()
        errs = []
        for pg in (r, m, t):
            pg.on('pageerror', lambda e: errs.append(str(e)))
        await login(r, RIDER, 'rider')
        await login(m, MECH, 'mechanic')
        await login(t, THIRD, 'mechanic')

        # райдер: вкладка «Чат» → диалог по заявке
        await r.goto(f'{BASE}/chat'); await r.wait_for_timeout(1500)
        txt = await body(r)
        ok('райдер: вкладка «Чат» — диалог по заявке с исполнителем', num in txt and 'Askar' in txt, num)
        await shot(r, '01_rider_chat_list')
        await (await tid(r, f'conv-{num}')).click(); await r.wait_for_timeout(1200)
        await (await tid(r, 'chat-input')).fill('Стою у заправки, цепь слетела')
        await (await tid(r, 'chat-send')).click(); await r.wait_for_timeout(1200)
        ok('райдер: сообщение отправлено и показано в переписке', 'Стою у заправки' in await body(r) and await r.locator('[data-testid="msg-failed"]').count() == 0)

        # механик: баннер уведомления → переход к переписке
        await m.goto(f'{BASE}/mechanic'); await m.wait_for_timeout(500)
        await m.locator('[data-testid="notif-banner"]').wait_for(timeout=15000)
        ban = await (await tid(m, 'notif-banner-body')).inner_text()
        await shot(m, '02_mech_banner')
        ok('механик: уведомление внутри приложения о новом сообщении', 'Стою у заправки' in ban, ban)
        await (await tid(m, 'notif-banner')).click(); await m.wait_for_timeout(1500)
        ok('механик: переход из уведомления к нужной переписке', m.url.endswith(f'/chat/{conv}') and 'Стою у заправки' in await body(m), m.url)
        await (await tid(m, 'chat-input')).fill('Выезжаю, буду через 20 минут')
        await (await tid(m, 'chat-send')).click(); await m.wait_for_timeout(800)
        await m.goto(f'{BASE}/chat'); await m.wait_for_timeout(500)   # механик уходит из переписки
        await r.wait_for_timeout(6000)   # опрос переписки — 5 с
        await shot(r, '03_rider_thread')
        ok('райдер: ответ механика появился в открытой переписке (опрос)', 'Выезжаю, буду через 20 минут' in await body(r))

        # третий аккаунт: прямой переход по известному ID
        await t.goto(f'{BASE}/chat/{conv}'); await t.wait_for_timeout(2000)
        tb = await body(t)
        await shot(t, '04_third_denied')
        ok('третий аккаунт: переписка по прямому адресу недоступна', 'Не найдено или нет доступа' in tb and 'Стою у заправки' not in tb)
        await t.goto(f'{BASE}/chat'); await t.wait_for_timeout(1500)
        ok('третий аккаунт: в списке чатов диалога нет', num not in await body(t))

        # потеря сети: «Не отправлено» → без автоповтора → «Повторить» → одно сообщение
        await rc.set_offline(True)
        await (await tid(r, 'chat-input')).fill('Перешёл к кафе через дорогу')
        await (await tid(r, 'chat-send')).click(); await r.wait_for_timeout(1500)
        await shot(r, '05_rider_offline_failed')
        ok('без сети: «Не отправлено» и кнопка «Повторить»', await r.locator('[data-testid="msg-failed"]').count() == 1 and await r.locator('[data-testid="msg-retry"]').count() == 1)
        await rc.set_offline(False); await r.wait_for_timeout(7000)
        srv = api('GET', f'/v1/conversations/{conv}/messages', token=tr)
        ok('сеть вернулась: само не отправилось (сервер и экран)', not any('кафе' in x['text'] for x in srv) and await r.locator('[data-testid="msg-failed"]').count() == 1)
        await (await tid(r, 'msg-retry')).click(); await r.wait_for_timeout(1500)
        srv = api('GET', f'/v1/conversations/{conv}/messages', token=tr)
        ok('«Повторить» → сообщение на сервере ровно одно, пометка снята', sum('кафе' in x['text'] for x in srv) == 1 and await r.locator('[data-testid="msg-failed"]').count() == 0)

        # #27 р.4: «мёртвое» соединение после обрыва (как на Android): первый POST не получает ни ответа, ни ошибки.
        # Ожидается: сразу «Отправляется…» без кнопок; через 8 с — «не ответил вовремя» и «Повторить»; само не уходит;
        # «Повторить» — ровно одно сообщение. Вариант «дошёл, ответ потерян» — тоже одно.
        for reach, text in ((False, 'Мёртвое соединение: не дошло'), (True, 'Мёртвое соединение: дошло, ответ потерян')):
            state = {'held': 0}

            async def hold(route, req, reach=reach, state=state):
                if req.method == 'POST' and state['held'] == 0:
                    state['held'] = 1
                    if reach:
                        await route.fetch()          # запрос дошёл до сервера, ответ клиенту не отдаём
                    return                           # ни fulfill, ни abort — клиент ждёт
                await route.continue_()
            await r.route('**/v1/conversations/*/messages', hold)
            await (await tid(r, 'chat-input')).fill(text)
            await (await tid(r, 'chat-send')).click(); await r.wait_for_timeout(700)
            sending = await r.locator('[data-testid="msg-sending"]').count()
            retry_now = await r.locator('[data-testid="msg-retry"]').count()
            if not reach:
                await shot(r, '13_dead_conn_sending')
            await r.wait_for_timeout(8500)
            ftxt = (await (await tid(r, 'msg-failed')).inner_text()) if await r.locator('[data-testid="msg-failed"]').count() else ''
            await r.wait_for_timeout(10000)
            srv0 = sum(text in x['text'] for x in api('GET', f'/v1/conversations/{conv}/messages?limit=200', token=tr))
            if not reach:
                await shot(r, '14_dead_conn_timeout')
            retry_vis = await r.locator('[data-testid="msg-retry"]').count()
            if retry_vis:
                await (await tid(r, 'msg-retry')).click(); await r.wait_for_timeout(2000)
            srv1 = sum(text in x['text'] for x in api('GET', f'/v1/conversations/{conv}/messages?limit=200', token=tr))
            left = await r.locator('[data-testid="msg-failed"]').count()
            await r.unroute('**/v1/conversations/*/messages')
            if not reach:
                ok('зависший запрос (не дошёл): сразу «Отправляется…» без кнопок, через 8 с «не ответил» и «Повторить»',
                   sending == 1 and retry_now == 0 and 'не ответил' in ftxt, ftxt[:60])
                ok('зависший запрос (не дошёл): само не повторилось; «Повторить» → ровно одно сообщение',
                   srv0 == 0 and retry_vis == 1 and srv1 == 1 and left == 0, f'на сервере до повтора {srv0}, после {srv1}')
            else:
                ok('зависший запрос (дошёл, ответ потерян): сразу «Отправляется…»; сервер принял одно — пометка снята по данным сервера, без повторной отправки',
                   sending == 1 and retry_now == 0 and srv0 == 1 and srv1 == 1 and retry_vis == 0 and left == 0 and state['held'] == 1,
                   f'на сервере {srv1}; «Повторить» на экране: {retry_vis}')

        # «перезапуск»: перезагрузка страницы — история и порядок с сервера
        await r.reload(); await r.wait_for_timeout(2500)
        await r.goto(f'{BASE}/chat/{conv}'); await r.wait_for_timeout(2000)
        bt = await body(r)
        order = [bt.find(x) for x in ('Стою у заправки', 'Выезжаю, буду', 'Перешёл к кафе', 'Мёртвое соединение: не дошло', 'Мёртвое соединение: дошло')]
        ok('после перезапуска история и порядок сохранены', all(i >= 0 for i in order) and order == sorted(order), order)

        # непрочитанные у механика: в списке и на вкладке
        await m.wait_for_timeout(11000)   # опрос списка — 10 с
        unread = await m.locator(f'[data-testid="conv-unread-{num}"]').count()
        await shot(m, '06_mech_unread')
        ok('механик: непрочитанное в списке чатов', unread == 1, await (await tid(m, f'conv-unread-{num}')).inner_text() if unread else '')

        # уведомления выключены у райдера: баннеров нет, статус заявки обновляется из API
        await r.goto(f'{BASE}/profile'); await r.wait_for_timeout(1000)
        await (await tid(r, 'profile-notif-toggle')).click(); await r.wait_for_timeout(500)
        ok('профиль: уведомления выключены', 'Выключены' in await (await tid(r, 'profile-notif-toggle')).inner_text())
        await r.goto(f'{BASE}/rider/sos/{sos["id"]}'); await r.wait_for_timeout(1500)
        api('POST', f'/v1/services/{s}/actions', {'action': 'depart'}, tm)
        await r.wait_for_timeout(12000)
        st = await (await tid(r, 'status')).inner_text()
        ban_off = await r.locator('[data-testid="notif-banner"]').count()
        await shot(r, '07_rider_notif_off_status')
        ok('уведомления выключены: баннера нет, статус «Выехал» на экране заявки', ban_off == 0 and st == 'Выехал', st)
        ok('экран заявки: кнопка «Чат с исполнителем»', await r.locator('[data-testid="open-chat"]').count() == 1)
        await (await tid(r, 'profile-notif-toggle')).count()
        await r.goto(f'{BASE}/profile'); await r.wait_for_timeout(800)
        await (await tid(r, 'profile-notif-toggle')).click(); await r.wait_for_timeout(300)
        await r.goto(f'{BASE}/map'); await r.wait_for_timeout(500)
        api('POST', f'/v1/services/{s}/actions', {'action': 'arrive'}, tm)
        await r.locator('[data-testid="notif-banner"]').wait_for(timeout=15000)
        bt2 = await (await tid(r, 'notif-banner-title')).inner_text()
        await shot(r, '08_rider_banner_arrived')
        ok('уведомления включены снова: «На месте» баннером, переход к заявке', 'На месте' in bt2, bt2)
        await (await tid(r, 'notif-banner')).click(); await r.wait_for_timeout(1500)
        ok('переход из уведомления о статусе к заявке', r.url.endswith(f'/rider/sos/{sos["id"]}'), r.url)
        await r.goto(f'{BASE}/notifications'); await r.wait_for_timeout(1500)
        nb = await body(r)
        await shot(r, '09_rider_notifications')
        ok('список уведомлений: предложения, выезд, прибытие, сообщение', all(x in nb for x in ('новое предложение', 'Выехал', 'На месте', 'Сообщение')))

        # QA #27 р.1: аккаунты с двумя ролями. Аскар (RIDER+MECHANIC) открыт с ВЫБРАННОЙ ролью «механик», но в своей
        # заявке он заказчик; Руслан открыт с выбранной ролью «райдер», но в этой заявке он исполнитель.
        ac, uc = await b.new_context(viewport=vp, device_scale_factor=2), await b.new_context(viewport=vp, device_scale_factor=2)
        a, u = await ac.new_page(), await uc.new_page()
        for pg in (a, u):
            pg.on('pageerror', lambda e: errs.append(str(e)))
        ta, tu = token(MECH), token(THIRD)
        await login(a, MECH, 'mechanic')
        await login(u, THIRD, 'rider')
        await a.goto(f'{BASE}/map'); await u.goto(f'{BASE}/map'); await a.wait_for_timeout(2500)
        own = api('POST', '/v1/sos', {'vehicle_id': None, 'problem': 'chain', 'description': 'Своя поломка механика', 'landmark': 'Тест',
                                      'point': {'lat': 43.238, 'lon': 76.945}, 'services': ['mobile']}, ta)
        s_own = own['services'][0]['id']
        o_own = api('POST', f'/v1/services/{s_own}/offers', {'price': 950000, 'eta_min': 25}, tu)
        await a.locator('[data-testid="notif-banner"]').wait_for(timeout=15000)
        t1 = await (await tid(a, 'notif-banner-title')).inner_text()
        await (await tid(a, 'notif-banner')).click(); await a.wait_for_timeout(1500)
        await shot(a, '10_dual_requester_offer')
        ok('две роли, выбрана «механик»: баннер «новое предложение» по СВОЕЙ заявке → открывается его заявка',
           a.url.endswith(f'/rider/sos/{own["id"]}') and 'новое предложение' in t1, a.url)
        deal_own = api('POST', f'/v1/services/{s_own}/pick', {'offer_id': o_own['id']}, ta)['services'][0]['assignment']['deal_id']
        await u.locator('[data-testid="notif-banner"]').wait_for(timeout=15000)
        t2 = await (await tid(u, 'notif-banner-title')).inner_text()
        await (await tid(u, 'notif-banner')).click(); await u.wait_for_timeout(2000)
        await shot(u, '11_dual_executor_assigned')
        ok('две роли, выбрана «райдер»: баннер «вас выбрали» → его заказ (Мои заказы, заказ первым)',
           u.url.endswith(f'/mechanic?deal={deal_own}') and await u.locator('[data-testid="deal-focus"]').count() == 1 and 'выбрали' in t2, u.url)
        api('POST', f'/v1/services/{s_own}/actions', {'action': 'depart'}, tu)
        api('POST', f'/v1/services/{s_own}/actions', {'action': 'arrive'}, tu)
        await a.goto(f'{BASE}/notifications'); await a.wait_for_timeout(12000)
        await a.goto(f'{BASE}/notifications'); await a.wait_for_timeout(1500)
        await a.get_by_text(f'{own["number"]}: На месте').first.click(); await a.wait_for_timeout(1500)
        ok('две роли, выбрана «механик»: элемент списка «На месте» → его заявка', a.url.endswith(f'/rider/sos/{own["id"]}'), a.url)
        await u.goto(f'{BASE}/notifications'); await u.wait_for_timeout(2000)
        await u.get_by_text('вас выбрали исполнителем').first.click(); await u.wait_for_timeout(1500)
        ok('две роли, выбрана «райдер»: элемент списка «вас выбрали» → его заказ', u.url.endswith(f'/mechanic?deal={deal_own}'), u.url)
        # QA #27 р.2: запрос стоимости. Руслан (выбрана роль «райдер») — исполнитель запроса; Ильяс — заказчик.
        acc_u = api('GET', '/v1/me', token=tu)['id']
        qr = api('POST', '/v1/quotes', {'mechanic_id': acc_u, 'services': ['diagnostics'], 'comment': 'Стук в двигателе (веб)'}, tr)
        qdeal = next(d for d in api('GET', '/v1/deals', token=tr) if d['quote_request_id'] == qr['id'])['id']
        qconv = api('GET', f'/v1/deals/{qdeal}/conversation', token=tr)['id']
        await u.goto(f'{BASE}/map'); await u.wait_for_timeout(1000)
        await u.locator('[data-testid="notif-banner"]').wait_for(timeout=15000)
        await (await tid(u, 'notif-banner')).click(); await u.wait_for_timeout(1500)
        await shot(u, '12_quote_executor_banner')
        ok('запрос стоимости: исполнитель (выбрана «райдер») — баннер → диалог сделки', u.url.endswith(f'/chat/{qconv}'), u.url)
        await u.goto(f'{BASE}/notifications'); await u.wait_for_timeout(2000)
        await u.get_by_text('Новый запрос стоимости').first.click(); await u.wait_for_timeout(1500)
        ok('запрос стоимости: исполнитель — элемент списка → диалог сделки', u.url.endswith(f'/chat/{qconv}'), u.url)
        await r.goto(f'{BASE}/map'); await r.wait_for_timeout(1500)
        api('POST', f'/v1/quotes/{qr["id"]}/price', {'price': 1500000}, tu)
        await r.locator('[data-testid="notif-banner"]').wait_for(timeout=15000)
        await (await tid(r, 'notif-banner')).click(); await r.wait_for_timeout(1500)
        ok('запрос стоимости: заказчик — баннер «Цена названа» → диалог сделки', r.url.endswith(f'/chat/{qconv}'), r.url)
        await r.goto(f'{BASE}/notifications'); await r.wait_for_timeout(2000)
        await r.get_by_text('Статус: Цена названа').first.click(); await r.wait_for_timeout(1500)
        ok('запрос стоимости: заказчик — элемент списка → диалог сделки', r.url.endswith(f'/chat/{qconv}'), r.url)
        ok('ошибок страницы нет', not errs, '; '.join(errs[:3]))
        await b.close()
    json.dump(R, open(f'{OUT}/ui_chat_check.json', 'w'), ensure_ascii=False, indent=1)
    n = sum(x['pass'] for x in R)
    print(f'{n}/{len(R)} PASS')


asyncio.run(main())
