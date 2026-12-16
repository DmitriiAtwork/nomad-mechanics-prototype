#!/usr/bin/env python3
"""Этап 18 (#24): проверка каркаса, карты, поиска, карточки и маршрута в ВЕБ-РЕНДЕРЕ (Chrome 390×844).
Не нативная сборка и не физический телефон. Карта — maplibre-gl с тестовым стилем без тайлов (OpenFreeMap в среде
проверки недоступен); маршрут — через реальный FastAPI и ЗАГЛУШКУ OSRM (не дорожная сеть).

    node scripts/serve_web.mjs 8081 http://127.0.0.1:8000     # сборка: EXPO_PUBLIC_MAP_STYLE_URL=…/test-style.json
    python scripts/ui_map_check.py http://127.0.0.1:8081 <каталог> <путь к backend/scripts/fake_osrm.py> [python]
Скрипт сам запускает заглушку OSRM на 127.0.0.1:5005, останавливает её для проверки отказа поставщика и запускает снова.
"""
import asyncio
import json
import subprocess
import sys

from playwright.async_api import async_playwright

BASE, OUT = sys.argv[1], sys.argv[2]
FAKE = sys.argv[3] if len(sys.argv) > 3 else ''
PY = sys.argv[4] if len(sys.argv) > 4 else sys.executable
osrm = None


def osrm_start():
    global osrm
    subprocess.run(['fuser', '-k', '5005/tcp'], capture_output=True)   # освобождаем порт (прежний экземпляр)
    osrm = subprocess.Popen([PY, FAKE, '5005'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def osrm_stop():
    if osrm:
        osrm.kill()
        osrm.wait()
VP = {'width': 390, 'height': 844}
R = []


def ok(name, cond, info=''):
    R.append({'check': name, 'pass': bool(cond), 'info': str(info)})
    print(('PASS' if cond else 'FAIL'), name, info)


async def tid(p, t):
    loc = p.get_by_test_id(t).first
    await loc.wait_for(state='visible', timeout=8000)
    return loc


async def body(p):
    return await p.inner_text('body')


async def map_eval(p, js):
    return await p.evaluate(f'(() => {{ const m = window.__nomadMap; if (!m) return null; {js} }})()')


async def login_to_map(p, phone='+447700900001'):
    await p.goto(BASE)
    await p.wait_for_timeout(300)
    await p.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)
    await (await tid(p, 'api-url')).fill(BASE)
    await (await tid(p, 'api-save')).click()
    await p.wait_for_timeout(500)
    await (await tid(p, 'phone')).fill(phone)
    await (await tid(p, 'request-code')).click()
    await p.wait_for_timeout(600)
    await (await tid(p, 'verify')).click()
    await p.wait_for_timeout(900)
    await (await tid(p, 'role-rider')).click()
    await p.wait_for_timeout(2500)


async def click_feature(p, layer):
    # объект в свободной части карты (не под шапкой и не под нижней панелью)
    pt = await map_eval(p, f"const H = m.getCanvas().clientHeight; for (const f of m.queryRenderedFeatures({{layers:['{layer}']}})) {{ const q = m.project(f.geometry.coordinates); if (q.y > 200 && q.y < H - 260 && q.x > 30 && q.x < 330) return [q.x, q.y]; }} return null;")
    if not pt:
        return False
    box = await p.get_by_test_id('nomad-map').bounding_box()
    await p.mouse.click(box['x'] + pt[0], box['y'] + pt[1])
    await p.wait_for_timeout(900)
    return True


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome',
                                     args=['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        errs = []
        osrm_start()
        c = await b.new_context(viewport=VP, device_scale_factor=2, permissions=['geolocation'],
                                geolocation={'latitude': 43.2500, 'longitude': 76.9300})
        p = await c.new_page()
        p.on('pageerror', lambda e: errs.append(str(e)))

        # 1. каркас: вход → карта; шапка, поиск, SOS, нижняя панель
        await login_to_map(p)
        t = await body(p)
        ok('каркас: карта после роли «Райдер» — шапка, поиск, SOS, вкладки',
           all(x in t for x in ('NOMAD MECHANICS', 'RIDE · REPAIR · ANYWHERE', 'SOS', 'КАРТА', 'ПОИСК', 'ЧАТ', 'ПРОФИЛЬ')))
        st = await (await tid(p, 'map-data-state')).inner_text()
        ok('состояние данных карты различается и честно подписано (тестовый стиль ≠ OpenFreeMap)', 'тестовый стиль' in st and 'OpenFreeMap' not in st, st)
        await p.screenshot(path=f'{OUT}/18_01_map_mechanics.png')
        cnt = await (await tid(p, 'map-count')).inner_text()
        ok('выездные механики: найдено 2, на карте 1 (точка опубликована только у одного)', 'Найдено: 2' in cnt and 'точка): 1' in cnt, cnt)

        # 2. мастерские: кластер → приближение → маркеры
        await (await tid(p, 'kind-workshop')).click()
        await p.wait_for_timeout(1800)
        z0 = await map_eval(p, 'return m.getZoom();')
        nclu = await map_eval(p, "return m.queryRenderedFeatures({layers:['clusters']}).length;")
        ok('кластеризация: близкие мастерские объединены в кластер', (nclu or 0) >= 1, f'кластеров {nclu}, zoom {z0:.1f}')
        await p.screenshot(path=f'{OUT}/18_02_cluster.png')
        await click_feature(p, 'clusters')
        await p.wait_for_timeout(900)
        z1 = await map_eval(p, 'return m.getZoom();')
        pins = await map_eval(p, "return m.queryRenderedFeatures({layers:['pins']}).length;")
        ok('касание кластера приближает карту и раскрывает маркеры', z1 > z0 and (pins or 0) >= 2, f'zoom {z0:.1f}→{z1:.1f}, маркеров {pins}')
        await p.screenshot(path=f'{OUT}/18_03_cluster_expanded.png')

        # 3. маркер → предпросмотр → карточка; возврат сохраняет камеру и поиск
        await (await tid(p, 'map-search')).fill('Garage')
        await (await tid(p, 'map-search')).press('Enter')
        await p.wait_for_timeout(1500)
        clicked = False
        for _ in range(4):   # после нового поиска объекты снова в кластере — раскрываем до маркеров
            if await click_feature(p, 'pins'):
                clicked = True
                break
            await click_feature(p, 'clusters')
        prev = await body(p)
        cam_before = await map_eval(p, 'const c = m.getCenter(); return [c.lng, c.lat, m.getZoom()];')
        ok('касание маркера: предпросмотр объекта', clicked and 'Test Garage' in prev)
        await (await tid(p, 'map-preview')).click()
        await p.wait_for_timeout(1500)
        card = await body(p)
        ok('карточка исполнителя: публичные сведения, адрес/точка, ДЕМО', 'Карточка исполнителя' in card and 'АДРЕС / ТОЧКА' in card and 'ДЕМО' in card)
        await p.screenshot(path=f'{OUT}/18_04_card.png')
        await p.go_back()
        await p.wait_for_timeout(1200)
        cam_after = await map_eval(p, 'const c = m.getCenter(); return [c.lng, c.lat, m.getZoom()];')
        qv = await (await tid(p, 'map-search')).input_value()
        same = cam_before and cam_after and all(abs(a - b) < 1e-4 for a, b in zip(cam_before, cam_after))
        ok('возврат из карточки: камера и строка поиска сохранены', same and qv == 'Garage', f'{cam_before} → {cam_after}; q={qv!r}')

        # 4. поиск (вкладка) → фильтр → карточка без точки: явное отсутствие, маршрут недоступен
        await (await tid(p, 'tab-search')).click()
        await p.wait_for_timeout(800)
        await (await tid(p, 's-kind-mobile')).click()
        await (await tid(p, 'search-q')).fill('')
        await (await tid(p, 'search-q')).press('Enter')
        await p.wait_for_timeout(1500)
        sc = await (await tid(p, 'search-count')).inner_text()
        ok('поиск: список по виду услуги', 'НАЙДЕНО: 2' in sc, sc)
        await (await tid(p, 'f-with-point')).click()
        await p.wait_for_timeout(1200)
        sc2 = await (await tid(p, 'search-count')).inner_text()
        ok('фильтр «только с точкой на карте»', 'НАЙДЕНО: 1' in sc2, sc2)
        await p.screenshot(path=f'{OUT}/18_05_search_filtered.png')
        await (await tid(p, 'f-with-point')).click()
        await p.wait_for_timeout(1200)
        await (await tid(p, 'hit-Ruslan B.')).click()
        await p.wait_for_timeout(1500)
        place = await (await tid(p, 'card-place')).inner_text()
        disabled = await p.get_by_test_id('route-btn').evaluate('e => e.getAttribute("aria-disabled") === "true" || getComputedStyle(e).opacity < 1')
        ok('нет публичной точки: «Адрес и точка не опубликованы», «Маршрут» недоступен', place == 'Адрес и точка не опубликованы' and disabled, place)
        await p.screenshot(path=f'{OUT}/18_06_card_no_point.png')
        await p.go_back()
        await p.wait_for_timeout(800)

        # 5. «На карте» из поиска → карточка → «Маршрут»: первым «В NOMAD», затем внешняя карта
        await (await tid(p, 's-kind-workshop')).click()
        await p.wait_for_timeout(1200)
        await (await tid(p, 'hit-Steppe Moto Works')).click()
        await p.wait_for_timeout(1500)
        await (await tid(p, 'route-btn')).click()
        await p.wait_for_timeout(500)
        opts = await p.locator('[data-testid="route-chooser"] [data-testid^="route-"]').evaluate_all('es => es.map(e => e.dataset.testid)')
        ok('«Маршрут»: первым «В NOMAD», затем доступные внешние карты', opts[:2] == ['route-nomad', 'route-google'], opts)
        await p.screenshot(path=f'{OUT}/18_07_route_chooser.png')
        # внешняя карта — только по явному выбору, только точка назначения
        seen = []

        async def capture(route):   # внешний сайт в среде проверки недоступен — фиксируем, какой адрес открыт
            seen.append(route.request.url)
            await route.fulfill(status=200, body='external map (test)')
        await c.route('https://www.google.com/**', capture)
        async with c.expect_page() as newp:
            await (await tid(p, 'route-google')).click()
        ext = await newp.value
        await ext.wait_for_timeout(800)
        url = seen[0] if seen else ext.url
        await ext.close()
        ok('Google Maps по явному выбору: передана только публичная точка назначения',
           'destination=43.230000,76.910000' in url and 'origin' not in url, url)
        await (await tid(p, 'route-btn')).click()
        await p.wait_for_timeout(400)
        await (await tid(p, 'route-nomad')).click()
        await p.wait_for_timeout(2500)
        rs = await (await tid(p, 'route-summary')).inner_text()
        line = await map_eval(p, "return m.queryRenderedFeatures({layers:['route-line']}).length;")
        ok('«В NOMAD»: линия маршрута на карте, расстояние и время, старт — синтетическая точка (ДЕМО)',
           (line or 0) >= 1 and 'км' in rs and 'мин' in rs and 'синтетическая' in rs and 'заглушка OSRM' in rs, rs.replace('\n', ' | '))
        await p.screenshot(path=f'{OUT}/18_08_route_in_nomad.png')
        n_maps = await p.locator('[data-testid="map-screen"]').count()
        ok('после «В NOMAD» одна карта (без второй копии экрана)', n_maps == 1, n_maps)
        await (await tid(p, 'route-end')).click()
        await p.wait_for_timeout(500)

        # 6. отказ поставщика маршрутов и отсутствие сети
        osrm_stop()
        await p.wait_for_timeout(500)
        await (await tid(p, 'tab-search')).click()
        await (await tid(p, 'hit-Steppe Moto Works')).click()
        await p.wait_for_timeout(1200)
        await (await tid(p, 'route-btn')).click()
        await (await tid(p, 'route-nomad')).click()
        await p.wait_for_timeout(3000)
        note = await (await tid(p, 'map-note')).inner_text()
        ok('поставщик маршрутов недоступен: понятное сообщение, маршрут не нарисован', 'Сервис маршрутов недоступен' in note
           and await p.get_by_test_id('route-summary').count() == 0, note)
        osrm_start()
        await c.set_offline(True)
        await p.wait_for_timeout(800)
        st2 = await (await tid(p, 'map-data-state')).inner_text()
        await (await tid(p, 'tab-search')).click()
        await (await tid(p, 'hit-Steppe Moto Works')).click()
        await p.wait_for_timeout(1500)
        cb = await body(p)
        ok('нет сети: карточка из результатов поиска с пометкой', 'Нет связи' in cb and 'Steppe Moto Works' in cb)
        await (await tid(p, 'route-btn')).click()
        await (await tid(p, 'route-nomad')).click()
        await p.wait_for_timeout(2500)
        note2 = await (await tid(p, 'map-note')).inner_text()
        ok('нет сети: карта подписана как сохранённые данные, маршрут — понятное сообщение', 'Нет сети' in st2 and 'Нет связи с сервером' in note2, f'{st2} | {note2}')
        await p.screenshot(path=f'{OUT}/18_09_offline.png')
        await c.set_offline(False)

        # 7. геопозиция: разрешено — своя точка и поиск от неё; запрещено — сообщение
        await (await tid(p, 'locate')).click()
        await p.wait_for_timeout(1800)
        me = await map_eval(p, "return m.querySourceFeatures('me').length;")
        ok('геопозиция разрешена: своя точка на карте (только на устройстве)', (me or 0) >= 1, me)
        dc = await b.new_context(viewport=VP, device_scale_factor=2)   # без разрешения на геопозицию
        d = await dc.new_page()
        await login_to_map(d, '+447700900002')
        await (await tid(d, 'locate')).click()
        await d.wait_for_timeout(1500)
        n3 = await (await tid(d, 'map-note')).inner_text()
        ok('геопозиция запрещена: понятное сообщение, карта у тестовой точки', 'не разрешён' in n3, n3)
        await d.screenshot(path=f'{OUT}/18_10_geo_denied.png')
        await dc.close()

        # 8. вкладки «Чат» (этап 19: переписка по заказам) и «Профиль»; SOS доступен из каркаса
        await (await tid(p, 'tab-chat')).click()
        await p.wait_for_timeout(1200)
        _cb = await body(p)
        ok('«Чат»: переписка по заказам открывается из каркаса (этап 19)', 'переписка по заказам' in _cb.lower(), _cb[:160].replace(chr(10), ' / '))
        await (await tid(p, 'tab-profile')).click()
        await p.wait_for_timeout(600)
        ok('«Профиль»: аккаунт тестового контура и переход к SOS', '+447700900001' in await body(p))
        await p.screenshot(path=f'{OUT}/18_11_profile.png')
        await (await tid(p, 'profile-sos')).click()
        await p.wait_for_timeout(1200)
        ok('SOS доступен из каркаса: раздел заявок открывается', await p.get_by_test_id('new-sos').count() == 1)

        ok('без ошибок страницы', not errs, errs[:3])
        await b.close()
    osrm_stop()
    json.dump(R, open(f'{OUT}/ui_map_check.json', 'w'), ensure_ascii=False, indent=1)
    print(f"{sum(r['pass'] for r in R)}/{len(R)} PASS")


asyncio.run(main())
