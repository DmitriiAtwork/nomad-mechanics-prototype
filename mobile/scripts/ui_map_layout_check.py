#!/usr/bin/env python3
"""D-058 (#29 р.2): кнопки SOS и «Моё местоположение» не пересекаются с плашками источника и «ДЕМО-объекты»,
офлайн-подсказкой и сообщениями — в ВЕБ-РЕНДЕРЕ (Chrome), не на телефоне. Измеряются прямоугольники элементов.

Состояния — как в отчёте Meizu: онлайн; скачанный регион показан без сети, «Без сети: …», «Нет связи с сервером…»
(поиск без сети), сообщение о геопозиции; вне границ региона (статус в 3 строки). Экраны: 360×640 (малый Android),
411×683 (Meizu PRO 7 Plus без системных панелей ≈ 411×731 dp), 390×844.

    python scripts/ui_map_layout_check.py http://127.0.0.1:8081 <каталог>
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

BASE, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
RID = 'test-firenze'
R = []
VIEWS = [(360, 640), (411, 683), (390, 844)]


def ok(name, cond, info=''):
    R.append({'check': name, 'pass': bool(cond), 'info': str(info)})
    print(('PASS' if cond else 'FAIL'), name, info, flush=True)


async def tid(p, t, timeout=8000):
    loc = p.locator(f'[data-testid="{t}"]:visible').first
    await loc.wait_for(state='visible', timeout=timeout)
    return loc


async def box(p, t):
    loc = p.locator(f'[data-testid="{t}"]:visible').first
    if not await loc.count():
        return None
    return await loc.bounding_box()


def inter(a, b):
    return a and b and a['x'] < b['x'] + b['width'] and b['x'] < a['x'] + a['width'] and a['y'] < b['y'] + b['height'] and b['y'] < a['y'] + a['height']


async def check_state(p, label, name, vw, vh):
    """SOS и «Моё местоположение» не пересекаются ни с чем внизу; кнопки не уходят под верхние фильтры."""
    fabs = {k: await box(p, k) for k in ('sos-map', 'locate')}
    others = {k: await box(p, k) for k in ('map-demo-tag', 'map-data-state', 'map-sheet', 'offline-limits', 'map-note', 'map-count')}
    chips = await box(p, 'kind-workshop')
    hits = [f'{f}×{o}' for f, fb in fabs.items() for o, ob in others.items() if inter(fb, ob)]
    top_ok = chips is None or all(fb['y'] >= chips['y'] + chips['height'] for fb in fabs.values() if fb)
    visible = all(fb and fb['y'] >= 0 and fb['y'] + fb['height'] <= vh for fb in fabs.values())
    present = [k for k, v in others.items() if v]
    await p.screenshot(path=f'{OUT}/d058_{vw}x{vh}_{name}.jpg', type='jpeg', quality=80)
    ok(f'{vw}×{vh} · {label}: SOS и «Моё местоположение» не пересекаются с плашками, подсказкой и панелью; не под фильтрами',
       not hits and top_ok and visible, f"пересечения: {hits or 'нет'}; элементы: {', '.join(present)}; SOS y={fabs['sos-map']['y']:.0f}–{fabs['sos-map']['y'] + fabs['sos-map']['height']:.0f}" if fabs['sos-map'] else 'SOS не найден')


async def login(p):
    await p.goto(BASE)
    await p.wait_for_timeout(300)
    await p.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)
    await (await tid(p, 'api-url')).fill(BASE)
    await (await tid(p, 'api-save')).click()
    await p.wait_for_timeout(400)
    await (await tid(p, 'phone')).fill('+447700900001')
    await (await tid(p, 'request-code')).click()
    await p.wait_for_timeout(500)
    await (await tid(p, 'verify')).click()
    await p.wait_for_timeout(800)
    await (await tid(p, 'role-rider')).click()
    await p.wait_for_timeout(2500)


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome',
                                     args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        errs = []
        for vw, vh in VIEWS:
            c = await b.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=2)   # геопозиция не разрешена
            p = await c.new_page()
            p.on('pageerror', lambda e: errs.append(str(e)))
            await login(p)
            await check_state(p, 'онлайн', '1_online', vw, vh)
            # веб-экспорт грузит экраны отдельными файлами (в APK — один бандл): мастер SOS открываем, пока есть сеть
            # (переходом внутри приложения: перезагрузка страницы сбросила бы загруженные модули)
            await (await tid(p, 'sos-map')).click(); await p.wait_for_timeout(2000)
            await p.go_back(); await p.wait_for_timeout(2000)
            # скачать тестовый регион и показать его
            await (await tid(p, 'tab-profile')).click()
            await (await tid(p, 'profile-offline')).click()
            await p.wait_for_timeout(1200)
            await (await tid(p, f'region-{RID}-download')).click()
            for _ in range(160):
                if 'Скачан' in await (await tid(p, f'region-{RID}-status')).inner_text():
                    break
                await p.wait_for_timeout(250)
            await (await tid(p, f'region-{RID}-show')).click()
            await p.wait_for_timeout(2500)
            # без сети: регион, «Без сети: …», поиск → «Нет связи с сервером…», геопозиция → сообщение
            await c.set_offline(True)
            await p.wait_for_timeout(2500)
            await (await tid(p, 'kind-workshop')).click()
            await p.wait_for_timeout(2500)
            await (await tid(p, 'locate')).click()
            await p.wait_for_timeout(1500)
            st = await (await tid(p, 'map-data-state')).inner_text()
            cnt = await (await tid(p, 'map-count')).inner_text()
            ok(f'{vw}×{vh} · состояние как на Meizu: офлайн-регион, «Без сети», «Нет связи с сервером»',
               'Офлайн-регион' in st and await p.locator('[data-testid="offline-limits"]:visible').count() == 1 and 'Нет связи' in cnt, f'{st[:60]} | {cnt[:60]}')
            await check_state(p, 'офлайн-регион + «Без сети» + «Нет связи» + геопозиция', '2_offline_region', vw, vh)
            # вне границ региона — статус до 3 строк
            await p.evaluate('window.__nomadMap.jumpTo({ center: [76.94, 43.24], zoom: 12 })')
            await p.wait_for_timeout(2000)
            await check_state(p, 'вне границ региона (статус в 3 строки)', '3_outside', vw, vh)
            # SOS нажимается и без сети ведёт к мастеру, где отправка не уходит (K6 проверяется в ui_web/e2e)
            try:
                await (await tid(p, 'sos-map')).click(timeout=4000)   # без force: перекрытая кнопка не нажимается
                await p.wait_for_timeout(1500)
                ok(f'{vw}×{vh} · SOS нажимается в офлайн-состоянии (кнопка не перекрыта)', '/rider' in p.url, p.url)
            except Exception as e:
                ok(f'{vw}×{vh} · SOS нажимается в офлайн-состоянии (кнопка не перекрыта)', False, str(e).splitlines()[0][:120])
            await c.set_offline(False)
            await c.close()
        ok('ошибок страницы нет', not errs, '; '.join(errs[:3]))
        await b.close()
    n = sum(x['pass'] for x in R)
    lines = ['# D-058 · расположение SOS и плашек карты — веб-рендер', '',
             f'Среда: веб-экспорт Expo в Chrome (Playwright), {BASE}. НЕ нативная сборка и НЕ Meizu: нативную приёмку проводит ChatGPT.',
             'Измеряются прямоугольники `sos-map`, `locate` против `map-demo-tag`, `map-data-state`, `map-sheet`, `offline-limits`, `map-note`, `map-count`; кнопки не должны уходить под фильтры.', '',
             f'Итог: **{n}/{len(R)} PASS**', '', '| # | Проверка | Результат | Детали |', '|---|---|---|---|']
    lines += [f"| {i} | {x['check']} | {'PASS' if x['pass'] else 'FAIL'} | {x['info']} |" for i, x in enumerate(R, 1)]
    open(f'{OUT}/D058_LAYOUT.md', 'w').write('\n'.join(lines) + '\n')
    print(f'{n}/{len(R)} PASS')


asyncio.run(main())
