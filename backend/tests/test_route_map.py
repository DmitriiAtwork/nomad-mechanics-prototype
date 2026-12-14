"""Этап 18 (#24): публичная точка исполнителя, поиск для карты (q, with_point) и маршрут /v1/route (R-ROUTE-2).
Поставщик маршрутов подменяется (fetch_osrm): в тестах нет внешних запросов и реальных координат."""
from app.config import get_settings
from app.errors import AppError
from app.routers import route as route_mod

Q = {'lat': 43.238, 'lon': 76.945, 'radius_km': 50}


def test_public_card_has_point_or_explicit_null(api, ids):
    il = api('ilya')
    st = il.get(f"/v1/mechanics/{ids['steppe']}").json()
    assert st['public_point'] == {'lat': 43.23, 'lon': 76.91} and 'синтетический' in st['public_address']
    ru = il.get(f"/v1/mechanics/{ids['ruslan']}").json()
    assert ru['public_point'] is None and ru['public_address'] is None   # не опубликовано — явный null
    assert 'base' not in ru                                               # точная база по-прежнему закрыта


def test_search_q_and_with_point(api, ids):
    il = api('ilya')
    allm = il.get('/v1/mechanics/search', params={**Q, 'kind': 'mobile'}).json()
    pts = il.get('/v1/mechanics/search', params={**Q, 'kind': 'mobile', 'with_point': True}).json()
    assert {ids['askar'], ids['ruslan']} <= {h['id'] for h in allm}
    assert [h['id'] for h in pts] == [ids['askar']] and pts[0]['public_point']
    byname = il.get('/v1/mechanics/search', params={**Q, 'kind': 'mobile', 'q': 'rusl'}).json()
    assert [h['id'] for h in byname] == [ids['ruslan']]
    wild = il.get('/v1/mechanics/search', params={**Q, 'kind': 'mobile', 'q': '%'}).json()
    assert wild == []                                                     # % экранируется, не «все»


def test_put_profile_keeps_public_fields_unless_sent(api, ids):
    m = api('+447700900099')   # новый синтетический аккаунт (диапазон Ofcom)
    body = {'display_name': 'Test Point', 'formats': ['workshop'], 'powertrains': ['ice'],
            'base': {'lat': 43.25, 'lon': 76.95}}
    r = m.req('PUT', '/v1/me/mechanic-profile', json={**body, 'public_point': {'lat': 43.251, 'lon': 76.951},
                                                      'public_address': '  Тестовый адрес  '})
    assert r.status_code == 200 and r.json()['public_point'] == {'lat': 43.251, 'lon': 76.951}
    assert r.json()['public_address'] == 'Тестовый адрес'
    r = m.req('PUT', '/v1/me/mechanic-profile', json=body)   # клиент этапа 16: полей не знает
    assert r.json()['public_point'] == {'lat': 43.251, 'lon': 76.951}
    r = m.req('PUT', '/v1/me/mechanic-profile', json={**body, 'public_point': None, 'public_address': ''})
    assert r.json()['public_point'] is None and r.json()['public_address'] is None


def _cfg(monkeypatch, url='http://router.test', allow=False):
    s = get_settings()
    monkeypatch.setattr(s, 'router_url', url)
    monkeypatch.setattr(s, 'route_allow_device_origin', allow)


def test_route_config_and_not_configured(api, ids, monkeypatch):
    _cfg(monkeypatch, url='')
    il = api('ilya')
    c = il.get('/v1/route/config').json()
    assert c['provider'] == 'none' and c['available'] is False and c['allow_device_origin'] is False
    r = il.get('/v1/route', params={'mechanic_id': ids['steppe']})
    assert r.status_code == 503 and r.json()['code'] == 'route_provider_not_configured'


def test_route_ok_synthetic_origin_by_default(api, ids, monkeypatch):
    _cfg(monkeypatch)
    seen = {}

    def fake(base, frm, to, timeout):
        seen.update(base=base, frm=frm, to=to)
        return {'code': 'Ok', 'routes': [{'distance': 4321.4, 'duration': 600.2,
                                          'geometry': {'coordinates': [[frm[1], frm[0]], [76.93, 43.235], [to[1], to[0]]]}}]}
    monkeypatch.setattr(route_mod, 'fetch_osrm', fake)
    il = api('ilya')
    r = il.get('/v1/route', params={'mechanic_id': ids['steppe'], 'from_lat': 43.3, 'from_lon': 76.8})
    j = r.json()
    assert r.status_code == 200, r.text
    assert seen['frm'] == (43.2380, 76.9450) and j['origin_synthetic'] is True   # геопозиция не ушла поставщику
    assert seen['to'] == (43.23, 76.91) and j['destination'] == {'lat': 43.23, 'lon': 76.91}
    assert j['distance_m'] == 4321 and j['duration_s'] == 600 and len(j['geometry']) == 3


def test_route_device_origin_only_when_allowed(api, ids, monkeypatch):
    _cfg(monkeypatch, allow=True)
    seen = {}
    monkeypatch.setattr(route_mod, 'fetch_osrm', lambda b, f, t, to: seen.update(frm=f) or
                        {'code': 'Ok', 'routes': [{'distance': 1, 'duration': 1,
                                                   'geometry': {'coordinates': [[0, 0], [1, 1]]}}]})
    j = api('ilya').get('/v1/route', params={'mechanic_id': ids['steppe'], 'from_lat': 43.3, 'from_lon': 76.8}).json()
    assert seen['frm'] == (43.3, 76.8) and j['origin_synthetic'] is False


def test_route_errors(api, ids, monkeypatch):
    _cfg(monkeypatch)
    il = api('ilya')
    r = il.get('/v1/route', params={'mechanic_id': ids['ruslan']})
    assert r.status_code == 409 and r.json()['code'] == 'no_public_point'
    r = il.get('/v1/route', params={'mechanic_id': ids['marat']})               # не подтверждён
    assert r.status_code == 404
    monkeypatch.setattr(route_mod, 'fetch_osrm', lambda *a: {'code': 'NoRoute', 'routes': []})
    r = il.get('/v1/route', params={'mechanic_id': ids['steppe']})
    assert r.status_code == 422 and r.json()['code'] == 'route_not_found'

    def down(*a):
        raise AppError(503, 'route_provider_unavailable', 'routing provider unreachable: URLError')
    monkeypatch.setattr(route_mod, 'fetch_osrm', down)
    r = il.get('/v1/route', params={'mechanic_id': ids['steppe']})
    assert r.status_code == 503 and r.json()['code'] == 'route_provider_unavailable'


def test_fetch_osrm_real_function_unreachable_is_503():
    try:
        route_mod.fetch_osrm('http://127.0.0.1:9', (43.2, 76.9), (43.3, 76.95), 2.0)
    except AppError as e:
        assert e.status == 503 and e.code == 'route_provider_unavailable'
    else:
        raise AssertionError('expected AppError')


def test_route_outside_coverage_is_422(api, ids, monkeypatch):
    """#26: OSRM притягивает точку к ближайшей дороге даже за сотни км — такой «маршрут» не выдаём."""
    _cfg(monkeypatch)
    ok = {'code': 'Ok', 'routes': [{'distance': 9e5, 'duration': 3e4, 'geometry': {'coordinates': [[0, 0], [1, 1]]}}]}
    monkeypatch.setattr(route_mod, 'fetch_osrm', lambda *a: {**ok, 'waypoints': [{'distance': 3.2}, {'distance': 812000.0}]})
    r = api('ilya').get('/v1/route', params={'mechanic_id': ids['steppe']})
    assert r.status_code == 422 and r.json()['code'] == 'route_not_found'
    assert r.json()['details'] == {'provider_code': 'OutsideCoverage', 'snap_m': 812000}
    monkeypatch.setattr(route_mod, 'fetch_osrm', lambda *a: {**ok, 'waypoints': [{'distance': 3.2}, {'distance': 40.0}]})
    assert api('ilya').get('/v1/route', params={'mechanic_id': ids['steppe']}).status_code == 200


def test_access_log_coordinates_are_coarse():
    import logging
    from app.logsafe import CoarseCoordsFilter, coarse_path
    assert coarse_path('/v1/route?mechanic_id=x&from_lat=43.238123&from_lon=76.945678') == \
        '/v1/route?mechanic_id=x&from_lat=43.24~&from_lon=76.95~'
    assert coarse_path('/v1/mechanics/search?lat=-43.2&lon=76&radius_km=10') == \
        '/v1/mechanics/search?lat=-43.20~&lon=76.00~&radius_km=10'
    assert coarse_path('/v1/route/config') == '/v1/route/config'
    rec = logging.LogRecord('uvicorn.access', logging.INFO, '', 0, '%s - "%s %s HTTP/%s" %d',
                            ('127.0.0.1:5', 'GET', '/v1/route?from_lat=43.2381&from_lon=76.9456', '1.1', 200), None)
    CoarseCoordsFilter().filter(rec)
    assert '43.2381' not in rec.getMessage() and 'from_lat=43.24~' in rec.getMessage()
