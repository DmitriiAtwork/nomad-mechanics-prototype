#!/usr/bin/env python3
"""Сквозная проверка своего OSRM (этап 18, #26): FastAPI → свой OSRM → маршрут «В NOMAD» до публичной точки.

Только тестовое окружение и синтетические данные: скрипт сам запускает osrm-routed и три экземпляра API
(рабочая конфигурация; изолированный экземпляр с разрешённым стартом от «геопозиции»; поставщик недоступен),
перемещает публичную точку синтетического исполнителя «steppe» в локальной БД и пишет отчёт.

    # БД: alembic upgrade head && python -m app.seed;  граф: scripts/osrm_prepare.sh test-monaco | almaty
    python scripts/osrm_check.py test-monaco [--out ../docs/stage-18]

«Подставная геопозиция» — синтетическая точка; реальная геолокация не используется. Публичный демо-OSRM не вызывается.
"""
import json
import math
import os
import re
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGIONS = {
    # origin — синтетический старт (ROUTE_SYNTHETIC_ORIGIN_*), central / peripheral — публичная точка исполнителя,
    # outside — точка вне покрытия (море), fake_gps — «подставная геопозиция» для изолированной ветки
    'test-monaco': dict(origin=(43.7311, 7.4166), central=(43.7396, 7.4276), peripheral=(43.7225, 7.4030),
                        peripheral_name="Кап-д'Ай (Франция), за границей Монако", outside=(43.60, 7.60), fake_gps=(43.7470, 7.4330)),
    'almaty': dict(origin=(43.2380, 76.9450), central=(43.2300, 76.9100), peripheral=(43.2010, 76.6290),
                   peripheral_name='Каскелен, ~25 км к западу от центра', outside=(44.50, 50.50), fake_gps=(43.2600, 76.9500)),
}
REGIONS['kazakhstan'] = dict(REGIONS['almaty'], peripheral=(43.3030, 77.2380), peripheral_name='Талгар, ~25 км к востоку')
OSRM_PORT, API = 5000, {'main': 8010, 'device': 8011, 'down': 8012}
results: list[dict] = []
measure: dict = {}


def ok(name, cond, info=''):
    results.append({'check': name, 'pass': bool(cond), 'info': info})
    print(('PASS ' if cond else 'FAIL ') + name + (f' — {info}' if info else ''), flush=True)


def get(url, token=None, timeout=15):
    req = urllib.request.Request(url, headers={'Authorization': f'Bearer {token}'} if token else {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or 'null')


def post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())


def wait(url, s=30):
    for _ in range(s * 4):
        try:
            urllib.request.urlopen(url, timeout=1); return True
        except urllib.error.HTTPError:
            return True
        except Exception:
            time.sleep(0.25)
    return False


def hav(a, b):
    (la1, lo1), (la2, lo2) = map(lambda p: (math.radians(p[0]), math.radians(p[1])), (a, b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def set_point(key, pt):
    sys.path.insert(0, str(ROOT))
    from sqlalchemy import select
    from app import db as dbm
    from app.models import Account, MechanicProfile
    from app.seed import PEOPLE
    from app.logic import wkt
    phone = next(p for k, p, *_ in PEOPLE if k == key)
    dbm.configure(None)
    with dbm.new_session() as s:
        acc = s.scalars(select(Account).where(Account.phone == phone)).one()
        mp = s.get(MechanicProfile, acc.id)
        mp.public_point = wkt(*pt) if pt else None
        s.commit()
        return str(acc.id)


def road_check(geom, n=25):
    """Каждая выбранная вершина линии лежит на дороге графа: /nearest того же OSRM ≤ 3 м."""
    idx = sorted({round(i * (len(geom) - 1) / (n - 1)) for i in range(n)})
    worst = 0.0
    for i in idx:
        lon, lat = geom[i]
        _, d = get(f'http://127.0.0.1:{OSRM_PORT}/nearest/v1/driving/{lon:.6f},{lat:.6f}?number=1')
        worst = max(worst, d['waypoints'][0]['distance'])
    return worst, len(idx)


def main():
    region = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else 'test-monaco'
    out = Path(sys.argv[sys.argv.index('--out') + 1]) if '--out' in sys.argv else ROOT / 'osrm_data'
    R = REGIONS[region]
    data = ROOT / 'osrm_data'
    meta = json.loads((data / region / 'region.json').read_text())
    binp = data / 'tool/node_modules/@project-osrm/osrm/lib/binding_napi_v8/osrm-routed'
    py = sys.executable
    procs, logs = [], {}
    subprocess.run(['fuser', '-k', f'{OSRM_PORT}/tcp', '5001/tcp', *(f'{p}/tcp' for p in API.values())], capture_output=True)
    try:
        # INFO-журнал OSRM — только в тесте: по нему видно, какие координаты дошли до поставщика
        logs['osrm'] = Path('/tmp/osrm_check_routed.log')
        procs.append(subprocess.Popen([str(binp), '--algorithm', 'ch', '--verbosity', 'INFO', '-i', '127.0.0.1', '-p', str(OSRM_PORT),
                                       str(data / region / f'{region}.osrm')], stdout=logs['osrm'].open('w'), stderr=subprocess.STDOUT))
        base_env = dict(os.environ, APP_ENV='local', ROUTE_SYNTHETIC_ORIGIN_LAT=str(R['origin'][0]),
                        ROUTE_SYNTHETIC_ORIGIN_LON=str(R['origin'][1]), ROUTER_NAME=f'osrm-{region}')
        conf = {'main': dict(ROUTER_URL=f'http://127.0.0.1:{OSRM_PORT}', ROUTE_ALLOW_DEVICE_ORIGIN='false'),
                'device': dict(ROUTER_URL=f'http://127.0.0.1:{OSRM_PORT}', ROUTE_ALLOW_DEVICE_ORIGIN='true'),
                'down': dict(ROUTER_URL='http://127.0.0.1:9', ROUTE_ALLOW_DEVICE_ORIGIN='false')}
        for k, port in API.items():
            logs[k] = Path(f'/tmp/osrm_check_api_{k}.log')
            procs.append(subprocess.Popen([py, '-m', 'uvicorn', 'app.main:app', '--port', str(port)], cwd=ROOT,
                                          env={**base_env, **conf[k]}, stdout=logs[k].open('w'), stderr=subprocess.STDOUT))
        assert wait(f'http://127.0.0.1:{OSRM_PORT}/nearest/v1/driving/0,0') and all(wait(f'http://127.0.0.1:{p}/v1/health') for p in API.values())
        u = {k: f'http://127.0.0.1:{p}' for k, p in API.items()}
        code = post(u['main'] + '/v1/auth/otp/request', {'phone': '+447700900001'})['test_code']
        tok = post(u['main'] + '/v1/auth/otp/verify', {'phone': '+447700900001', 'code': code})['access_token']

        _, cfg = get(u['main'] + '/v1/route/config', tok)
        ok('рабочая конфигурация: свой OSRM подключён через ROUTER_URL, передача геопозиции выключена',
           cfg['available'] and cfg['provider'] == f'osrm-{region}' and cfg['allow_device_origin'] is False, json.dumps(cfg, ensure_ascii=False))

        steppe = set_point('steppe', R['central'])
        for label, pt in (('центр', R['central']), (R['peripheral_name'], R['peripheral'])):
            set_point('steppe', pt)
            t = time.perf_counter()
            st, j = get(f"{u['main']}/v1/route?mechanic_id={steppe}", tok)
            ms = (time.perf_counter() - t) * 1000
            if st != 200:
                ok(f'маршрут «В NOMAD» до публичной точки ({label})', False, f'{st} {j}'); continue
            straight = hav(R['origin'], pt)
            worst, n = road_check(j['geometry'])
            info = (f"{j['distance_m']} м по дорогам (по прямой {straight:.0f} м, ×{j['distance_m'] / straight:.2f}), "
                    f"{j['duration_s']} с, {len(j['geometry'])} вершин, {n} вершин на дорогах графа (макс. {worst:.1f} м), "
                    f"{ms:.0f} мс через API")
            ok(f'маршрут «В NOMAD» до публичной точки ({label}): дорожная геометрия своего OSRM',
               j['provider'] == f'osrm-{region}' and j['origin_synthetic'] and len(j['geometry']) >= 10 and worst <= 3.0
               and j['distance_m'] > straight, info)
            measure[label] = {'distance_m': j['distance_m'], 'straight_m': round(straight), 'duration_s': j['duration_s'],
                              'vertices': len(j['geometry']), 'api_ms': round(ms)}
            (data / f'osrm_route_{region}_{"center" if label == "центр" else "peripheral"}.geojson').write_text(json.dumps(
                {'type': 'Feature', 'properties': {'region': region, 'synthetic': True, **measure[label]},
                 'geometry': {'type': 'LineString', 'coordinates': j['geometry']}}))
        set_point('steppe', R['central'])
        lat = []
        for _ in range(20):
            t = time.perf_counter(); get(f"{u['main']}/v1/route?mechanic_id={steppe}", tok); lat.append((time.perf_counter() - t) * 1000)
        measure['api_latency_ms'] = {'median': round(statistics.median(lat), 1), 'max': round(max(lat), 1), 'n': 20}

        set_point('steppe', R['outside'])
        st, j = get(f"{u['main']}/v1/route?mechanic_id={steppe}", tok)
        ok('точка вне покрытия данных → 422 route_not_found (OutsideCoverage), а не ложный маршрут',
           st == 422 and j['code'] == 'route_not_found' and j['details'].get('provider_code') == 'OutsideCoverage', json.dumps(j, ensure_ascii=False))
        set_point('steppe', R['central'])

        ruslan = set_point('ruslan', None)
        st, j = get(f"{u['main']}/v1/route?mechanic_id={ruslan}", tok)
        ok('нет публичной точки → 409 no_public_point', st == 409 and j['code'] == 'no_public_point', j['code'])

        st, j = get(f"{u['down']}/v1/route?mechanic_id={steppe}", tok)
        ok('поставщик недоступен → 503 route_provider_unavailable', st == 503 and j['code'] == 'route_provider_unavailable', j['message'])

        gl, gn = R['fake_gps']
        mark = logs['osrm'].read_text().count('\n')
        st, j = get(f"{u['main']}/v1/route?mechanic_id={steppe}&from_lat={gl}&from_lon={gn}", tok)
        tail = ''.join(logs['osrm'].read_text().splitlines(True)[mark:])
        sent = f'{gn:.6f},{gl:.6f}' in tail
        ok('рабочая конфигурация: присланная «геопозиция» не уходит в OSRM, старт синтетический',
           st == 200 and j['origin_synthetic'] and not sent and f"{R['origin'][1]:.6f},{R['origin'][0]:.6f}" in tail,
           'в журнале OSRM только синтетический старт')

        mark = logs['osrm'].read_text().count('\n')
        st, j = get(f"{u['device']}/v1/route?mechanic_id={steppe}&from_lat={gl}&from_lon={gn}", tok)
        tail = ''.join(logs['osrm'].read_text().splitlines(True)[mark:])
        ok('изолированный экземпляр (ROUTE_ALLOW_DEVICE_ORIGIN=true): старт от подставной геопозиции',
           st == 200 and j['origin_synthetic'] is False and (j['origin']['lat'], j['origin']['lon']) == (gl, gn)
           and f'{gn:.6f},{gl:.6f}' in tail, f"{j.get('distance_m')} м от {gl},{gn}")
        time.sleep(0.5)
        alog = logs['device'].read_text()
        ok('журнал доступа API: координаты огрублены (2 знака), точных нет',
           f'from_lat={gl:.2f}~' in alog and str(gl) not in alog.replace(f'{gl:.2f}~', ''),
           next((x.strip() for x in alog.splitlines() if 'from_lat' in x), ''))
        wlog = Path('/tmp/osrm_check_routed_warn.log')
        pw = subprocess.Popen([str(binp), '--algorithm', 'ch', '--verbosity', 'WARNING', '-i', '127.0.0.1', '-p', '5001',
                               str(data / region / f'{region}.osrm')], stdout=wlog.open('w'), stderr=subprocess.STDOUT)
        procs.append(pw)
        wait('http://127.0.0.1:5001/nearest/v1/driving/0,0')
        o, d = R['origin'], R['central']
        st, _ = get(f'http://127.0.0.1:5001/route/v1/driving/{o[1]},{o[0]};{d[1]},{d[0]}')
        time.sleep(0.3)
        ok('рабочая настройка osrm-routed --verbosity WARNING: координаты запросов в журнал не пишутся',
           st == 200 and str(o[1]) not in wlog.read_text(), f'строк журнала после запроса: {wlog.read_text().count(chr(10))}')
    finally:
        for p in procs:
            p.terminate()
        set_point('steppe', (43.2300, 76.9100))   # вернуть точку сида
        try:
            set_point('ruslan', None)
        except Exception:
            pass
    rep = {'region': region, 'meta': meta, 'results': results, 'measure': measure, 'at': time.strftime('%Y-%m-%dT%H:%M:%S%z')}
    (data / f'osrm_check_{region}.json').write_text(json.dumps(rep, ensure_ascii=False, indent=2))
    npass = sum(r['pass'] for r in results)
    if '--out' in sys.argv:
        m = meta
        md = [f'# Этап 18 · свой OSRM: сквозная проверка ({region}, #26)\n',
              f'Запуск {rep["at"]}, `backend/scripts/osrm_check.py {region}`. Свой OSRM v{m["osrm"]} (профиль {m["profile"]}, {m["algorithm"].upper()}), '
              f'данные: {m["source"]}; дата данных OSM {m["osm_timestamp"]}; {m["license"]}. Синтетический старт {R["origin"]}, '
              'публичная точка — синтетический исполнитель «steppe» в локальной БД. Реальная геолокация не используется.\n',
              '| Итог | Проверка | Данные |', '|---|---|---|']
        md += [f"| {'PASS' if r['pass'] else 'FAIL'} | {r['check']} | {str(r['info']).replace('|', '/')[:220]} |" for r in results]
        md += ['', f'Итого: {npass} / {len(results)} PASS.', '', '## Измерения', '',
               f'- Подготовка графа: PBF {m["pbf_bytes"] / 1e6:.1f} МБ → граф {m["graph_bytes"] / 1e6:.1f} МБ; extract {m["extract_s"]} с '
               f'(пик ОЗУ {m["extract_peak_ram"] / 2**20:.0f} МиБ), contract {m["contract_s"]} с (пик {m["contract_peak_ram"] / 2**20:.0f} МиБ).',
               f'- Ответ API с маршрутом (20 запросов): медиана {measure["api_latency_ms"]["median"]} мс, максимум {measure["api_latency_ms"]["max"]} мс.']
        md += [f'- {k}: {v}' for k, v in measure.items() if k != 'api_latency_ms']
        (out / f'OSRM_CHECK_{region.upper().replace("-", "_")}.md').write_text('\n'.join(md) + '\n')
    print(f'{npass}/{len(results)} PASS')
    return 0 if npass == len(results) else 1


if __name__ == '__main__':
    sys.exit(main())
