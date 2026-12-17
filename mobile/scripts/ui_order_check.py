"""#29: полный заказ и новые экраны в ВЕБ-РЕНДЕРЕ (не нативная сборка) против реального FastAPI через serve_web.mjs.
Независимые сессии браузера: райдер (Dana), мастерская (Steppe), эвакуатор (Alatau — через API), смена роли,
язык EN/KZ, гараж и напоминание A2, история, анкета механика, публичный профиль A4, госслужбы без входа и без сети,
запрос стоимости, код A3, оценка, отказ SOS без сети (K6). Скриншоты 390 × 844.

python3 scripts/ui_order_check.py http://127.0.0.1:8081 ../docs/stage-19/mvp
"""
import asyncio
import json
import os
import sys
import urllib.request
import uuid

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'mvp'
os.makedirs(OUT, exist_ok=True)
R = []
DANA, STEPPE, ALATAU, ASKAR = '+447700900002', '+447700900013', '+447700900014', '+447700900011'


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
    c = api('POST', '/v1/auth/otp/request', {'phone': phone})['test_code']
    return api('POST', '/v1/auth/otp/verify', {'phone': phone, 'code': c})['access_token']


def tid(p, t):
    return p.locator(f'[data-testid="{t}"]').first


async def body(p):
    return await p.inner_text('body')


async def click(p, t, wait=900):
    await tid(p, t).scroll_into_view_if_needed()
    await tid(p, t).click()
    await p.wait_for_timeout(wait)


async def login(p, phone, role):
    await p.goto(BASE)
    await p.wait_for_timeout(300)
    await p.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)
    await tid(p, 'api-url').fill(BASE)
    await click(p, 'api-save', 600)
    await tid(p, 'phone').fill(phone)
    await click(p, 'request-code', 700)
    await click(p, 'verify', 900)
    await click(p, f'role-{role}', 1500)


async def shot(p, name):
    await p.screenshot(path=f'{OUT}/29_{name}.jpg', type='jpeg', quality=80)


async def main():
    td, ts, ta = token(DANA), token(STEPPE), token(ALATAU)
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        vp = {'width': 390, 'height': 844}
        rc, mc, gc = [await b.new_context(viewport=vp, device_scale_factor=2) for _ in range(3)]
        r, m, g = await rc.new_page(), await mc.new_page(), await gc.new_page()
        errs = []
        for pg in (r, m, g):
            pg.on('pageerror', lambda e: errs.append(str(e)))

        # госслужбы без входа и без сети
        await g.goto(BASE); await g.wait_for_timeout(500)
        await g.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)
        await click(g, 'open-emergency', 1200)
        await gc.set_offline(True)
        await g.wait_for_timeout(1500)   # экран статичный: без запросов к сети
        gb = await body(g)
        await shot(g, '01_emergency_no_login')
        ok('экстренные службы: без входа, номера 112/101/102/103/104, звонок не совершается', all(x in gb for x in ('112', '101', '102', '103', '104')) and 'НЕ совершается' in gb)
        ok('экстренные службы: экран остаётся доступен без сети', await g.locator('[data-testid="emergency-112"]').count() == 1)
        await gc.set_offline(False)

        await login(r, DANA, 'rider')
        await login(m, STEPPE, 'mechanic')

        # гараж: добавить мотоцикл, напоминание A2
        await r.goto(f'{BASE}/garage'); await r.wait_for_timeout(1500)
        await click(r, 'garage-add', 1200)
        await tid(r, 'v-make').fill('Yamaha'); await tid(r, 'v-model').fill('Tenere 700'); await tid(r, 'v-year').fill('2022'); await tid(r, 'v-mileage').fill('12000')
        await click(r, 'v-power-ice', 300)
        await click(r, 'v-save', 1500)
        ok('гараж: мотоцикл добавлен', 'Tenere 700' in await body(r))
        await click(r, 'vehicle-Tenere 700', 1500)
        await tid(r, 'rem-what').fill('Замена масла'); await tid(r, 'rem-km').fill('11000')
        await click(r, 'rem-add', 800)
        await shot(r, '02_vehicle_reminder')
        ok('A2: напоминание по пробегу добавлено и уже «пора» (пробег 12 000 ≥ 11 000)', await r.locator('[data-testid="rem-Замена масла"]').count() == 1)
        await r.goto(f'{BASE}/profile'); await r.wait_for_timeout(2000)
        ok('A2: напоминание видно в профиле', 'Замена масла' in await (tid(r, 'profile-due')).inner_text() if await r.locator('[data-testid="profile-due"]').count() else False)

        # SOS «эвакуатор + мастерская» через интерфейс
        await r.goto(f'{BASE}/rider/new'); await r.wait_for_timeout(1500)
        await click(r, 'want-tow_workshop', 400)
        await click(r, 'problem-no_start', 300)
        await tid(r, 'description').fill('Не заводится, нужен эвакуатор в мастерскую (веб)')
        await click(r, 'sos-next', 400)
        await shot(r, '03_sos_new_combo')
        await click(r, 'sos-confirm', 2500)
        sos_id = r.url.rstrip('/').split('/')[-1]
        rb = await body(r)
        ok('SOS «эвакуатор + мастерская»: эвакуатор ждёт выбора мастерской', 'Ждёт выбора мастерской' in rb and 'Ищем исполнителя' in rb, sos_id)
        sos = api('GET', f'/v1/sos/{sos_id}', token=td)
        ws = next(s for s in sos['services'] if s['kind'] == 'workshop')['id']
        num = sos['number']
        # мастерская предлагает цену через кабинет
        await m.goto(f'{BASE}/mechanic'); await m.wait_for_timeout(2500)
        await tid(m, f'price-{num}').fill('9000')
        await click(m, f'offer-{num}', 400)
        await click(m, f'offer-confirm-{num}', 1500)
        ok('мастерская: предложение отправлено из кабинета', 'Предложение отправлено' in await body(m) or 'Offer sent' in await body(m))
        await r.reload(); await r.wait_for_timeout(2500)
        await click(r, 'pick-Steppe Moto Works', 500)
        await click(r, 'pick-confirm', 2000)
        sos = api('GET', f'/v1/sos/{sos_id}', token=td)
        tow = next(s for s in sos['services'] if s['kind'] == 'tow')['id']
        ok('после выбора мастерской эвакуатор ищется', next(s for s in sos['services'] if s['kind'] == 'tow')['status'] == 'searching')
        o = api('POST', f'/v1/services/{tow}/offers', {'price': 2000000, 'eta_min': 25}, ta)
        await r.reload(); await r.wait_for_timeout(2500)
        await click(r, 'pick-Alatau Moto Tow', 500)
        await click(r, 'pick-confirm', 2000)
        for a in ('depart', 'load', 'deliver'):
            api('POST', f'/v1/services/{tow}/actions', {'action': a}, ta)
        await r.reload(); await r.wait_for_timeout(2500)
        await shot(r, '04_sos_combo_delivered')
        await click(r, 'tow-confirm', 500)
        await click(r, 'ask-yes', 1800)
        ok('райдер подтвердил доставку эвакуатором', 'Подтверждено' in await (tid(r, 'tow-status')).inner_text())
        # A3: код у райдера, ввод в кабинете мастерской
        code = await (tid(r, 'workshop-a3-code')).inner_text()
        await m.reload(); await m.wait_for_timeout(2500)
        await click(m, 'act-receive', 400)
        await click(m, 'act-confirm-receive', 1800)
        await tid(m, 'a3-input').fill(code.strip())
        await click(m, 'a3-check', 1200)
        ok('A3: мастерская подтвердила передачу кодом заказчика', await m.locator('[data-testid="a3-ok"]').count() == 1, code)
        # смета из кабинета
        await tid(m, 'est-title-0').fill('Диагностика зажигания'); await tid(m, 'est-price-0').fill('5000')
        await click(m, 'est-add-line', 400)
        await tid(m, 'est-title-1').fill('Свеча'); await tid(m, 'est-price-1').fill('3000')
        await shot(m, '05_mech_estimate_form')
        await click(m, 'est-send', 1800)
        ok('мастерская: смета из двух строк отправлена, ждёт согласования', await m.locator('[data-testid="est-wait"]').count() == 1)
        await r.reload(); await r.wait_for_timeout(2500)
        await shot(r, '06_rider_estimate')
        tot = await (tid(r, 'workshop-estimate-total')).inner_text()
        await click(r, 'workshop-approve', 500)
        await click(r, 'ask-yes', 1800)
        ok('райдер согласовал смету (8 000 ₸) → заказ-наряд', '8' in tot and await r.locator('[data-testid="work-order"]').count() >= 1, tot)
        await m.reload(); await m.wait_for_timeout(2500)
        await click(m, 'act-start', 400); await click(m, 'act-confirm-start', 1800)
        await click(m, 'act-complete', 400); await click(m, 'act-confirm-complete', 1800)
        await r.reload(); await r.wait_for_timeout(2500)
        await click(r, 'workshop-confirm', 500); await click(r, 'ask-yes', 2000)
        await click(r, 'workshop-rate-5', 300)
        await tid(r, 'workshop-rate-comment').fill('Нашли проблему быстро')
        await click(r, 'workshop-rate-send', 1800)
        await shot(r, '07_rider_rated')
        ok('завершение, подтверждение и оценка 5 из 5', await r.locator('[data-testid="workshop-rate-done"]').count() == 1)
        # история в гараже
        await r.goto(f'{BASE}/garage'); await r.wait_for_timeout(3500)
        gb = await body(r)
        await shot(r, '08_garage_history')
        ok('сервисная история: заказ с заказ-нарядом', num in gb and 'WO-' in gb)

        # язык EN и KZ
        await r.goto(f'{BASE}/settings'); await r.wait_for_timeout(1200)
        await click(r, 'lang-en', 800)
        await r.goto(f'{BASE}/rider/sos/{sos_id}'); await r.wait_for_timeout(2500)
        en = await body(r)
        await shot(r, '09_sos_en')
        await r.goto(f'{BASE}/settings'); await r.wait_for_timeout(1000)
        await click(r, 'lang-kk', 800)
        await r.goto(f'{BASE}/profile'); await r.wait_for_timeout(1500)
        kk = await body(r)
        await r.goto(f'{BASE}/settings'); await r.wait_for_timeout(1000)
        await click(r, 'lang-ru', 800)
        ok('язык EN: экран заявки на английском', 'Workshop' in en and 'Confirmed' in en and 'Tow truck' in en)
        ok('язык KZ: профиль на казахском', 'Гараж және сервис тарихы' in kk)

        # анкета механика (Dana — не механик)
        await r.goto(f'{BASE}/mechanic/profile'); await r.wait_for_timeout(1500)
        await tid(r, 'mp-name').fill('D')   # формат «выездной» и ДВС выбраны по умолчанию
        await click(r, 'mp-submit', 1200)
        err_shown = 'силовой установки' in await body(r)   # слишком короткое имя — понятная ошибка, на сервер не уходит
        await tid(r, 'mp-name').fill('Dana Moto Help')
        await click(r, 'mp-submit', 2000)
        st = api('GET', '/v1/me/mechanic-profile', token=td)['verification']
        await shot(r, '10_verification_review')
        ok('анкета механика: без обязательных полей — понятная ошибка; затем отправлена на проверку, документы не загружаются', err_shown and st == 'review' and 'НЕ РЕАЛИЗОВАНО' in await body(r), st)

        # A4
        await r.goto(f'{BASE}/rider/public'); await r.wait_for_timeout(1500)
        hidden = await r.locator('[data-testid="pub-preview-hidden"]').count()
        await click(r, 'pub-consent', 300); await click(r, 'pub-name', 300)
        await click(r, 'pub-save', 500)
        ok('A4: профиль скрыт по умолчанию; после согласия видно только выбранное поле', hidden == 1 and await r.locator('[data-testid="pub-preview-name"]').count() == 1)

        # A1
        await r.goto(f'{BASE}/volunteer'); await r.wait_for_timeout(1000)
        ok('A1: отдельный вход, честно помечено НЕ РЕАЛИЗОВАНО, ссылки на 112 и SOS', 'НЕ РЕАЛИЗОВАНО' in await body(r) and await r.locator('[data-testid="volunteer-emergency"]').count() == 1)

        # запрос стоимости из карточки
        steppe_id = api('GET', '/v1/me', token=ts)['id']
        await r.goto(f'{BASE}/m/{steppe_id}'); await r.wait_for_timeout(2000)
        await click(r, 'card-quote', 1200)
        await tid(r, 'q-comment').fill('Плановое ТО (веб)')
        await click(r, 'q-next', 300); await click(r, 'q-send', 2000)
        qid = r.url.rstrip('/').split('/')[-1]
        await m.goto(f'{BASE}/quote/{qid}'); await m.wait_for_timeout(2000)
        await tid(m, 'q-price-input').fill('15000'); await click(m, 'q-price-send', 1500)
        await r.reload(); await r.wait_for_timeout(2000)
        await shot(r, '11_quote_priced')
        ok('запрос стоимости: из карточки → исполнитель назвал цену → заказчик видит', '15' in await (tid(r, 'q-price')).inner_text())

        # смена роли (Askar: механик ↔ райдер)
        a = await (await b.new_context(viewport=vp, device_scale_factor=2)).new_page()
        a.on('pageerror', lambda e: errs.append(str(e)))
        await login(a, ASKAR, 'mechanic')
        await a.goto(f'{BASE}/profile'); await a.wait_for_timeout(1500)
        await click(a, 'profile-switch-role', 2000)
        sw1 = a.url
        await a.goto(f'{BASE}/profile'); await a.wait_for_timeout(1500)
        await click(a, 'profile-switch-role', 2000)
        ok('смена роли в профиле: механик → райдер → механик', sw1.endswith('/map') and a.url.endswith('/mechanic'), f'{sw1} → {a.url}')

        # SOS без сети (K6)
        before = len(api('GET', '/v1/sos', token=td))
        await r.goto(f'{BASE}/rider/new'); await r.wait_for_timeout(1500)
        await rc.set_offline(True)
        await click(r, 'sos-next', 300); await click(r, 'sos-confirm', 2500)
        unsent = await r.locator('[data-testid="unsent"]').count()
        await rc.set_offline(False); await r.wait_for_timeout(6000)
        ok('SOS без сети: «НЕ отправлена», после восстановления сама не ушла (K6)', unsent == 1 and len(api('GET', '/v1/sos', token=td)) == before)
        await click(r, 'sos-discard' if await r.locator('[data-testid="sos-discard"]').count() else 'unsent', 300)
        ok('ошибок страницы нет', not errs, '; '.join(errs[:3]))
        await b.close()
    n = sum(x['pass'] for x in R)
    lines = ['# #29 · веб-рендер: полный заказ и новые экраны', '',
             f'Среда: веб-экспорт Expo в Chrome (Playwright), {BASE} → локальный FastAPI. НЕ нативная сборка и НЕ физический телефон.', '',
             f'Итог: **{n}/{len(R)} PASS**', '', '| # | Проверка | Результат | Детали |', '|---|---|---|---|']
    lines += [f"| {i} | {x['check']} | {'PASS' if x['pass'] else 'FAIL'} | {x['info']} |" for i, x in enumerate(R, 1)]
    open(f'{OUT}/UI_ORDER_CHECK.md', 'w').write('\n'.join(lines) + '\n')
    print(f'{n}/{len(R)} PASS')


asyncio.run(main())
