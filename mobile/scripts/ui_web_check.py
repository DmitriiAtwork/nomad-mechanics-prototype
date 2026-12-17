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


async def no_teaser(p):
    # #22: на чистом контексте первое открытие показывает микротизер ~1 с — ждём, пока он уйдёт
    await p.wait_for_timeout(300)
    await p.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)


async def login(p, phone, shot):
    await p.goto(BASE)
    await no_teaser(p)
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
        await r.wait_for_timeout(1500)  # этап 18: роль «Райдер» открывает карту; SOS — отдельная кнопка
        await (await tid(r, 'sos-map')).click()
        await r.wait_for_timeout(1000)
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
        ok('механик отправил предложение', 'Предложение отправлено: 9 500 ₸' in await body(m))   # #29: текст кабинета обновлён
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

        # --- одно устройство, смена аккаунта (QA r1, P2): черновик райдера не виден механику и возвращается райдеру ---
        dc = await b.new_context(viewport=vp, device_scale_factor=2)
        d = await dc.new_page()
        d.on('pageerror', lambda e: errs.append(str(e)))
        await login(d, '+447700900001', 'device_rider')
        await (await tid(d, 'role-rider')).click()
        await d.wait_for_timeout(1500)  # этап 18: роль «Райдер» открывает карту; SOS — отдельная кнопка
        await (await tid(d, 'sos-map')).click()
        await d.wait_for_timeout(1000)
        await (await tid(d, 'new-sos')).click()
        await d.wait_for_timeout(800)
        await (await tid(d, 'description')).fill('Черновик на общем устройстве')
        await (await tid(d, 'sos-next')).click()
        await dc.set_offline(True)
        await (await tid(d, 'sos-confirm')).click()
        await d.wait_for_timeout(1500)
        await dc.set_offline(False)
        ok('общее устройство: райдер оставил НЕ отправленный черновик', 'НЕ отправлена' in await body(d))
        await d.goto(BASE)
        await d.wait_for_timeout(1200)
        await d.get_by_text('Выйти').first.click()
        await d.wait_for_timeout(800)
        await login(d, '+447700900011', 'device_mechanic')
        await d.goto(BASE + '/rider')
        await d.wait_for_timeout(1500)
        t1 = await body(d)
        await d.goto(BASE + '/rider/new')
        await d.wait_for_timeout(1500)
        t2 = await body(d)
        ok('после смены аккаунта черновик райдера не виден (ни баннера, ни заявки «НЕ отправлена»)',
           'НЕ отправленная заявка' not in t1 and 'НЕ отправлена' not in t2 and 'Черновик на общем устройстве' not in t2
           and 'Сессия истекла' not in t1 + t2 and 'Новая заявка SOS' in t2)   # #29: форма SOS — выбор услуги, заголовок общий
        await d.screenshot(path=f'{OUT}/device_02_mechanic_no_foreign_draft.png')
        await d.goto(BASE)
        await d.wait_for_timeout(1200)
        await d.get_by_text('Выйти').first.click()
        await d.wait_for_timeout(800)
        await login(d, '+447700900001', 'device_rider_back')
        await d.goto(BASE + '/rider')
        await d.wait_for_timeout(1500)
        ok('райдер вернулся: его черновик снова виден, отправка только вручную', 'НЕ отправленная заявка' in await body(d))
        await d.screenshot(path=f'{OUT}/device_03_rider_draft_back.png')
        await d.goto(BASE + '/rider/new')
        await d.wait_for_timeout(1200)
        await d.get_by_text('Удалить черновик').first.click()
        await d.wait_for_timeout(600)

        # --- #22: микротизер первого открытия (веб-рендер — без блика; блик по металлу только в нативной сборке) ---
        import time
        tc = await b.new_context(viewport=vp, device_scale_factor=2, record_video_dir=f'{OUT}/video', record_video_size={'width': 390, 'height': 844})
        t = await tc.new_page()
        t.on('pageerror', lambda e: errs.append(str(e)))
        t0 = time.monotonic()
        await t.goto(BASE)
        seen = await t.locator('[data-testid="first-run-teaser"]').wait_for(state='visible', timeout=3000) is None
        txt = await body(t)
        await t.screenshot(path=f'{OUT}/teaser_01_first_open.png')
        await t.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)
        dt_ms = int((time.monotonic() - t0) * 1000)
        ok('первое открытие: тизер (эмблема + RIDE. REPAIR. ANYWHERE.), затем экран входа',
           seen and 'RIDE. REPAIR. ANYWHERE.' in txt and await (await tid(t, 'phone')).is_visible(), f'от открытия до входа {dt_ms} мс')
        await t.screenshot(path=f'{OUT}/teaser_02_login_after.png')
        await t.wait_for_timeout(500)
        await t.reload()
        await t.wait_for_timeout(1200)
        again = await t.locator('[data-testid="first-run-teaser"]').count()
        ok('повторное открытие: без тизера, сразу экран входа', again == 0 and await (await tid(t, 'phone')).is_visible())
        await t.wait_for_timeout(600)
        await tc.close()
        rc = await b.new_context(viewport=vp, device_scale_factor=2, reduced_motion='reduce')
        r = await rc.new_page()
        await r.goto(BASE)
        await r.locator('[data-testid="first-run-teaser"]').wait_for(state='visible', timeout=3000)
        t1 = time.monotonic()
        await r.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=3000)
        ok('«уменьшить движение»: статичный кадр, короче полного', (time.monotonic() - t1) < 0.9, f'{int((time.monotonic() - t1) * 1000)} мс')
        await rc.close()
        dc2 = await b.new_context(viewport=vp, device_scale_factor=2)
        q = await dc2.new_page()
        await q.goto(BASE + '/rider/new')
        await q.wait_for_timeout(1200)
        ok('открытие по ссылке сразу в SOS — без тизера', await q.locator('[data-testid="first-run-teaser"]').count() == 0)
        await dc2.close()
        ok('без ошибок страницы', not errs, errs[:2])
        await b.close()
    n = sum(1 for x in R if x[0])
    json.dump([{'pass': a, 'check': c, 'info': i} for a, c, i in R], open(f'{OUT}/ui_web_check.json', 'w'),
              ensure_ascii=False, indent=1)
    print(f'{n}/{len(R)} PASS')
    sys.exit(0 if n == len(R) else 1)


asyncio.run(main())
