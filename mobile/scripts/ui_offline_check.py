#!/usr/bin/env python3
"""Этап 18 (#25): офлайн-регион в ВЕБ-РЕНДЕРЕ (Chrome 390×844) — не телефон и не нативная сборка.
Регион — тестовый test-firenze (реальные векторные данные OSM, образец PMTiles, ODbL), раздаётся нашим API;
в браузере файлы хранятся в Cache Storage, архив читается библиотекой pmtiles (на телефоне — pmtiles://file://).
«Перезапуск» в браузере — перезагрузка страницы с последующим отключением сети (страницу без сети не загрузить).

    python scripts/ui_offline_check.py http://127.0.0.1:8081 <каталог>
"""
import asyncio
import json
import sys

from playwright.async_api import async_playwright

BASE, OUT = sys.argv[1], sys.argv[2]
VP = {'width': 390, 'height': 844}
R = []
RID = 'test-firenze'


def ok(name, cond, info=''):
    R.append({'check': name, 'pass': bool(cond), 'info': str(info)})
    print(('PASS' if cond else 'FAIL'), name, info)


async def tid(p, t, timeout=8000):
    loc = p.get_by_test_id(t).first
    await loc.wait_for(state='visible', timeout=timeout)
    return loc


async def txt(p, t):
    return await (await tid(p, t)).inner_text()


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


async def open_offline(p):
    await (await tid(p, 'tab-profile')).click()
    await (await tid(p, 'profile-offline')).click()
    await p.wait_for_timeout(1200)


async def wait_status(p, word, secs=20):
    t = ''
    for _ in range(secs * 4):
        t = await txt(p, f'region-{RID}-status')
        if word in t:
            return t
        await p.wait_for_timeout(250)
    return t


async def basemap_layers(p):
    return await p.evaluate("(() => { const m = window.__nomadMap; const ids = new Set(m.queryRenderedFeatures().map(f => f.layer.id)); return ['roads-major','roads-medium','roads-minor','places','road-labels','buildings','water'].filter(x => ids.has(x)); })()")


async def cam(p):
    return await p.evaluate('(() => { const m = window.__nomadMap; const c = m.getCenter(); return [c.lng, c.lat, m.getZoom()]; })()')


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome',
                                     args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        errs = []
        c = await b.new_context(viewport=VP, device_scale_factor=2)
        p = await c.new_page()
        p.on('pageerror', lambda e: errs.append(str(e)))
        await login(p)

        # 0. без загрузки: подложки нет — объяснение
        await c.set_offline(True)
        await p.wait_for_timeout(1200)
        st0 = await txt(p, 'map-data-state')
        lim = await txt(p, 'offline-limits')
        ok('без сети и без региона: понятно, почему подложки нет; ограничения серверных функций и SOS', 'не скачан' in st0 and 'SOS не отправится и не встанет в очередь' in lim, st0)
        await p.screenshot(path=f'{OUT}/25_01_offline_no_region.png')
        await c.set_offline(False)
        await p.wait_for_timeout(800)

        # 1. «Офлайн-карты»: регион и размер до загрузки
        await open_offline(p)
        row = await txt(p, f'region-{RID}')
        ok('«Офлайн-карты»: регион, размер до загрузки, «Не скачан»', 'Тест: Флоренция (OSM)' in row and 'Размер: 6,8 МБ' in row and 'Не скачан' in row, row.replace('\n', ' | '))
        await p.screenshot(path=f'{OUT}/25_02_offline_list.png')

        # 2. прерванная загрузка: архив обрывается → «не удалась», регион недоступен
        async def abort(route):
            await route.abort('connectionreset')
        await p.route('**/v1/offline/files/test-firenze/tiles.pmtiles', abort)
        await (await tid(p, f'region-{RID}-download')).click()
        st = await wait_status(p, 'не удалась')
        err = await txt(p, f'region-{RID}-error')
        show = await p.get_by_test_id(f'region-{RID}-show').count()
        ok('обрыв загрузки: «не удалась», понятная ошибка, «Повторить», регион не доступен', 'не удалась' in st and 'Повторить' in await txt(p, f'region-{RID}-download') and show == 0, err)
        det = await txt(p, f'region-{RID}-error-detail')
        ok('причина различима: шаг «скачивание» и файл, без адресов', 'Шаг: скачивание' in det and 'tiles.pmtiles' in det and '://' not in det, det)
        await p.screenshot(path=f'{OUT}/25_03_download_failed.png')
        await p.unroute('**/v1/offline/files/test-firenze/tiles.pmtiles')

        # 3. повтор: прогресс виден, затем «Скачан»
        async def slow(route):
            r = await route.fetch()
            await asyncio.sleep(2.0)
            await route.fulfill(response=r)
        await p.route('**/v1/offline/files/test-firenze/tiles.pmtiles', slow)
        await (await tid(p, f'region-{RID}-download')).click()
        mid = await wait_status(p, 'Загрузка', 5)
        await p.screenshot(path=f'{OUT}/25_04_downloading.png')
        done = await wait_status(p, 'Скачан', 30)
        ok('повтор: прогресс «Загрузка…», затем «Скачан — доступен без сети»', 'Загрузка' in mid and 'доступен без сети' in done, f'{mid} → {done}')
        await p.unroute('**/v1/offline/files/test-firenze/tiles.pmtiles')
        await p.screenshot(path=f'{OUT}/25_05_ready.png')

        # 4. показать регион; отключить сеть: реальная карта региона, камера та же
        await (await tid(p, f'region-{RID}-show')).click()
        await p.wait_for_timeout(2500)
        c1 = await cam(p)
        await c.set_offline(True)
        await p.wait_for_timeout(3500)
        st1 = await txt(p, 'map-data-state')
        lay = await basemap_layers(p)
        c2 = await cam(p)
        ok('без сети: «Офлайн-регион» с атрибуцией OSM; улицы и подписи из скачанного архива',
           'Офлайн-регион «Тест: Флоренция (OSM)»' in st1 and 'OpenStreetMap' in st1 and {'roads-minor', 'places'} <= set(lay), f'{lay}')
        ok('смена источника (онлайн → офлайн-регион) не сбрасывает камеру', all(abs(a - b) < 1e-6 for a, b in zip(c1, c2)), f'{c1} → {c2}')
        await p.screenshot(path=f'{OUT}/25_06_offline_region_map.png')

        # 5. зум и панорамирование без сети
        await p.evaluate('window.__nomadMap.jumpTo({ zoom: 15.5 })')
        await p.wait_for_timeout(1500)
        lz = await basemap_layers(p)
        await p.evaluate('window.__nomadMap.panBy([150, -120], { duration: 0 })')
        await p.wait_for_timeout(1500)
        lp = await basemap_layers(p)
        ok('без сети: зум и панорамирование — подложка рисуется', 'roads-minor' in lz and 'roads-minor' in lp, f'zoom {lz}; pan {lp}')
        await p.screenshot(path=f'{OUT}/25_07_offline_zoom.png')

        # 6. «перезапуск»: перезагрузка страницы, затем снова без сети — регион и состояние сохранились
        await c.set_offline(False)
        await p.reload()
        await tid(p, 'tab-profile', 20000)       # приложение загрузилось
        # web-экспорт грузит экраны отдельными файлами (в APK — один бандл Hermes): открываем их, пока сеть есть
        await (await tid(p, 'tab-profile')).click()
        await (await tid(p, 'profile-offline')).click()
        await p.wait_for_timeout(1000)
        await p.go_back()
        await (await tid(p, 'tab-search')).click()
        await (await tid(p, 'tab-map')).click()
        await p.wait_for_timeout(800)
        await c.set_offline(True)
        await p.wait_for_timeout(500)
        await (await tid(p, 'tab-profile')).click()
        await (await tid(p, 'profile-offline')).click()
        await p.wait_for_timeout(1200)
        st_after = await txt(p, f'region-{RID}-status')
        await (await tid(p, f'region-{RID}-show')).click()
        await p.wait_for_timeout(3500)
        st2 = await txt(p, 'map-data-state')
        lay2 = await basemap_layers(p)
        ok('после перезапуска без сети: регион «Скачан», карта региона показывается', 'Скачан' in st_after and 'Офлайн-регион' in st2 and 'roads-minor' in lay2, st_after)

        # 7. за границами региона: объяснение
        await p.evaluate('window.__nomadMap.jumpTo({ center: [76.94, 43.24], zoom: 12 })')
        await p.wait_for_timeout(1800)
        st3 = await txt(p, 'map-data-state')
        ok('вне границ региона: «вы вне его границ — здесь подложки нет»', 'вне его границ' in st3, st3)
        await p.screenshot(path=f'{OUT}/25_08_outside_bounds.png')

        # 8. возврат онлайн: источник — сеть, камера сохраняется
        c3 = await cam(p)
        await c.set_offline(False)
        await p.wait_for_timeout(3000)
        st4 = await txt(p, 'map-data-state')
        c4 = await cam(p)
        ok('возврат онлайн: подложка из сети, офлайн-подпись снята, камера та же', 'Офлайн' not in st4 and all(abs(a - b) < 1e-6 for a, b in zip(c3, c4)), st4)

        # 9. удаление региона → недоступен
        await (await tid(p, 'tab-profile')).click()
        await (await tid(p, 'profile-offline')).click()
        await p.wait_for_timeout(1200)
        await (await tid(p, f'region-{RID}-delete')).click()
        await p.wait_for_timeout(1200)
        st5 = await txt(p, f'region-{RID}-status')
        caches = await p.evaluate('caches.keys()')
        await p.screenshot(path=f'{OUT}/25_10_deleted.png')
        await p.go_back()
        await (await tid(p, 'tab-map')).click()
        await c.set_offline(True)
        await p.wait_for_timeout(1500)
        st6 = await txt(p, 'map-data-state')
        ok('удаление: «Не скачан», файлы удалены, без сети подложки нет', 'Не скачан' in st5 and not any('test-firenze' in k for k in caches) and 'не скачан' in st6, f'{st5} | {caches} | {st6}')
        await c.set_offline(False)

        # 10. поиск без сети — ограничение сказано прямо
        await c.set_offline(True)
        await (await tid(p, 'tab-search')).click()
        await p.wait_for_timeout(1000)
        ok('«Поиск» без сети: сказано, что поиск идёт на сервере', 'поиск не работает' in await txt(p, 'search-offline'))
        await c.set_offline(False)
        await c.close()

        # 11. недостаточно места
        d = await b.new_context(viewport=VP, device_scale_factor=2)
        await d.add_init_script('navigator.storage.estimate = async () => ({ quota: 30 * 1048576, usage: 29 * 1048576 });')
        q = await d.new_page()
        await login(q)
        await open_offline(q)
        await (await tid(q, f'region-{RID}-download')).click()
        st7 = await wait_status(q, 'не удалась', 10)
        e7 = await txt(q, f'region-{RID}-error')
        ok('недостаточно места: загрузка не начинается, понятное сообщение, регион недоступен', 'Недостаточно места' in e7 and await q.get_by_test_id(f'region-{RID}-show').count() == 0, e7)
        await q.screenshot(path=f'{OUT}/25_09_no_space.png')
        await d.close()

        ok('без ошибок страницы', not errs, errs[:3])
        await b.close()
    json.dump(R, open(f'{OUT}/ui_offline_check.json', 'w'), ensure_ascii=False, indent=1)
    print(f"{sum(r['pass'] for r in R)}/{len(R)} PASS")


asyncio.run(main())
