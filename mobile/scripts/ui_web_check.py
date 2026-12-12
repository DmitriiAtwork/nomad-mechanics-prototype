"""Проверка интерфейса в ВЕБ-РЕНДЕРЕ (не нативная сборка): две независимые сессии браузера — райдер и механик —
против реального FastAPI через scripts/serve_web.mjs. Скриншоты 390 × 844 — в каталог из аргумента.

python3 scripts/ui_web_check.py http://127.0.0.1:8081 ../docs/stage-17/screens
"""
import asyncio
import json
import os
import sys

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'screens'
os.makedirs(OUT, exist_ok=True)
R = []


def ok(name, cond, info=''):
    R.append((bool(cond), name, str(info)))
    print('PASS' if cond else 'FAIL', name, info)


async def tid(p, t):
    return p.locator(f'[data-testid="{t}"]').first


async def login(p, phone, shot):
    await p.goto(BASE)
    await (await tid(p, 'api-url')).fill(BASE)
    await (await tid(p, 'api-save')).click()
    await p.wait_for_timeout(600)
    await (await tid(p, 'phone')).fill(phone)
    await (await tid(p, 'request-code')).click()
    await p.wait_for_timeout(700)
    await p.screenshot(path=f'{OUT}/{shot}_01_login_test_code.png')
    await (await tid(p, 'verify')).click()
    await p.wait_for_timeout(800)


async def body(p):
    return await p.inner_text('body')


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        vp = {'width': 390, 'height': 844}
        rc = await b.new_context(viewport=vp, device_scale_factor=2)
        mc = await b.new_context(viewport=vp, device_scale_factor=2)
        r, m = await rc.new_page(), await mc.new_page()
        errs = []
        for pg in (r, m):
            pg.on('pageerror', lambda e: errs.append(str(e)))

        # --- райдер: вход, роль, новая заявка ---
        await login(r, '+447700900001', 'rider')
        ok('rider: вход по тестовому коду и выбор роли', 'Райдер' in await body(r))
        await (await tid(r, 'role-rider')).click()
        await r.wait_for_timeout(800)
        await (await tid(r, 'new-sos')).click()
        await r.wait_for_timeout(800)
        await (await tid(r, 'description')).fill('Слетела цепь (веб-рендер)')
        await (await tid(r, 'landmark')).fill('Тестовая точка')
        await r.screenshot(path=f'{OUT}/rider_02_new_sos.png')
        # без сети: подтверждение → «НЕ отправлена», после восстановления связи само не уходит
        await (await tid(r, 'sos-next')).click()
        await rc.set_offline(True)
        await (await tid(r, 'sos-confirm')).click()
        await r.wait_for_timeout(1500)
        t = await body(r)
        ok('без сети: понятное сообщение, заявка НЕ отправлена', 'НЕ отправлена' in t and 'Нет связи с сервером' in t)
        await r.screenshot(path=f'{OUT}/rider_03_offline_unsent.png')
        await rc.set_offline(False)
        await r.wait_for_timeout(3000)
        ok('после восстановления связи нет автоотправки', 'НЕ отправлена' in await body(r))
        await (await tid(r, 'resend')).click()
        await r.wait_for_timeout(1500)
        t = await body(r)
        num = next((w for w in t.split() if w.startswith('SOS-')), None)
        ok('ручной повтор → заявка создана', num is not None and 'Ищем исполнителя' in t, num)
        sos_url = r.url
        await r.screenshot(path=f'{OUT}/rider_04_sos_searching.png')

        # --- механик: вход, лента, предложение ---
        await login(m, '+447700900011', 'mechanic')
        await (await tid(m, 'role-mechanic')).click()
        await m.wait_for_timeout(1200)
        ok('механик видит ту же заявку в ленте', num and num in await body(m), num)
        await m.screenshot(path=f'{OUT}/mechanic_02_feed.png')
        await (await tid(m, f'price-{num}')).fill('9500')
        await (await tid(m, f'eta-{num}')).fill('25')
        await (await tid(m, f'offer-{num}')).click()
        await (await tid(m, f'offer-confirm-{num}')).click()
        await m.wait_for_timeout(1200)
        ok('механик отправил предложение', 'Ваше предложение: 9 500 ₸' in await body(m))
        await m.screenshot(path=f'{OUT}/mechanic_03_offer_sent.png')

        # --- райдер: обновление, цена и время, явный выбор ---
        await (await tid(r, 'refresh')).click()
        await r.wait_for_timeout(1200)
        t = await body(r)
        ok('райдер видит цену и время прибытия', '9 500 ₸' in t and '≈ 25 мин' in t and 'Есть предложения' in t)
        await r.screenshot(path=f'{OUT}/rider_05_offers.png')
        await (await tid(r, 'pick-Askar Nurlanov')).click()
        await (await tid(r, 'pick-confirm')).click()
        await r.wait_for_timeout(1200)
        ok('явный выбор → «Исполнитель выбран»', 'Исполнитель выбран' in await body(r))

        # --- механик: смена статуса ---
        await (await tid(m, 'refresh')).click()
        await m.wait_for_timeout(1200)
        await (await tid(m, 'act-depart')).click()
        await m.wait_for_timeout(1200)
        ok('механик: «Выехал»', 'Выехал' in await body(m) or 'on_way' in await body(m))
        await m.screenshot(path=f'{OUT}/mechanic_04_departed.png')

        # --- райдер видит новый статус после обновления; перезапуск читает статус с сервера ---
        await (await tid(r, 'refresh')).click()
        await r.wait_for_timeout(1200)
        ok('райдер видит «Выехал» после обновления', 'Статус в API: on_way' in await body(r))
        await r.screenshot(path=f'{OUT}/rider_06_on_way.png')
        await r.close()
        r2 = await rc.new_page()
        await r2.goto(sos_url)
        await r2.wait_for_timeout(2000)
        ok('перезапуск клиента: статус читается с сервера', 'Статус в API: on_way' in await body(r2))
        await r2.screenshot(path=f'{OUT}/rider_07_after_restart.png')
        ok('без ошибок страницы', not errs, errs[:2])
        await b.close()
    n = sum(1 for x in R if x[0])
    json.dump([{'pass': a, 'check': c, 'info': i} for a, c, i in R], open(f'{OUT}/ui_web_check.json', 'w'),
              ensure_ascii=False, indent=1)
    print(f'{n}/{len(R)} PASS')
    sys.exit(0 if n == len(R) else 1)


asyncio.run(main())
