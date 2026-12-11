"""Геопоиск PostGIS: граница радиуса, совместимость класса и силовой установки, только подтверждённые."""
from sqlalchemy import text

from app import db as dbm


def dist_m(mech_id: str, lat: float, lon: float) -> float:
    with dbm.new_session() as s:
        return s.scalar(text("select ST_Distance(base, ST_GeogFromText(:p)) from mechanic_profile "
                             "where account_id = :id"), {'p': f'SRID=4326;POINT({lon} {lat})', 'id': mech_id})


def test_radius_boundary_uses_postgis(api, ids):
    il = api('ilya')
    lat, lon = 43.2380, 76.9450
    d = dist_m(ids['askar'], lat, lon)  # фактическое расстояние PostGIS до базы Askar
    inside = il.get('/v1/mechanics/search', params={'lat': lat, 'lon': lon, 'radius_km': (d + 1) / 1000}).json()
    outside = il.get('/v1/mechanics/search', params={'lat': lat, 'lon': lon, 'radius_km': (d - 1) / 1000}).json()
    assert ids['askar'] in [h['id'] for h in inside]
    assert ids['askar'] not in [h['id'] for h in outside]
    hit = next(h for h in inside if h['id'] == ids['askar'])
    assert abs(hit['distance_m'] - d) <= 1


def test_sorted_by_distance_and_kind_filter(api, ids):
    r = api('ilya').get('/v1/mechanics/search', params={'lat': 43.238, 'lon': 76.945, 'radius_km': 50,
                                                        'kind': 'tow'}).json()
    assert [h['id'] for h in r] == sorted([ids['alatau'], ids['nurtow']], key=lambda x: dist_m(x, 43.238, 76.945))
    assert all('tow' in h['formats'] for h in r)


def test_compatibility_class_and_powertrain(api, ids):
    il = api('ilya')
    q = {'lat': 43.238, 'lon': 76.945, 'radius_km': 50, 'kind': 'mobile'}
    ev = il.get('/v1/mechanics/search', params={**q, 'vclass': 'naked', 'powertrain': 'ev'}).json()
    assert ids['ruslan'] in [h['id'] for h in ev] and ids['askar'] not in [h['id'] for h in ev]  # Askar без EV
    cruiser = il.get('/v1/mechanics/search', params={**q, 'vclass': 'cruiser', 'powertrain': 'ice'}).json()
    assert ids['ruslan'] not in [h['id'] for h in cruiser] and ids['askar'] in [h['id'] for h in cruiser]
    unk = il.get('/v1/mechanics/search', params={**q, 'vclass': 'unknown', 'powertrain': 'unknown'}).json()
    assert unk and all(h['compatibility'] == 'needs_confirmation' for h in unk)
    assert ids['marat'] not in [h['id'] for h in unk]  # не подтверждён


def test_search_by_foreign_vehicle_is_404(api):
    dana_v = api('dana').get('/v1/me/vehicles').json()[0]['id']
    r = api('ilya').get('/v1/mechanics/search', params={'lat': 43.2, 'lon': 76.9, 'vehicle_id': dana_v})
    assert r.status_code == 404
