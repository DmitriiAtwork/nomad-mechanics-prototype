"""Вход (тестовый контур), токены, роли RIDER/MECHANIC, верификация, профиль, гараж, приватные поля."""
from .conftest import Api


def test_otp_flow_creates_rider_and_refresh_rotates(client):
    a = Api(client, '+447700900099')
    assert a.tokens['created'] is True
    me = a.get('/v1/me').json()
    assert me['roles'] == ['RIDER'] and me['mechanic_verification'] is None
    r = client.post('/v1/auth/refresh', json={'refresh_token': a.tokens['refresh_token']})
    assert r.status_code == 200 and r.json()['refresh_token'] != a.tokens['refresh_token']
    r2 = client.post('/v1/auth/refresh', json={'refresh_token': a.tokens['refresh_token']})
    assert r2.status_code == 401 and r2.json()['code'] == 'refresh_invalid'  # старый токен после ротации


def test_otp_wrong_code_and_attempts(client):
    client.post('/v1/auth/otp/request', json={'phone': '+447700900098'})
    for i in range(5):
        r = client.post('/v1/auth/otp/verify', json={'phone': '+447700900098', 'code': '123456'})
        assert r.status_code == 401 and r.json()['code'] == 'otp_invalid'
    r = client.post('/v1/auth/otp/verify', json={'phone': '+447700900098', 'code': '000000'})
    assert r.status_code == 429 and r.json()['code'] == 'otp_attempts_exceeded'


def test_verification_flow_grants_mechanic_only_after_approval(client, api):
    m = Api(client, '+447700900097')
    prof = {'display_name': 'Новый механик', 'formats': ['mobile'], 'powertrains': ['ice'],
            'base': {'lat': 43.24, 'lon': 76.95}, 'radius_km': 15}
    assert m.req('PUT', '/v1/me/mechanic-profile', json=prof).status_code == 200
    # до одобрения: нельзя принимать заказы и видеть ленту
    r = m.req('PUT', '/v1/me/mechanic-profile/availability', json={'available': True})
    assert r.status_code == 403 and r.json()['code'] == 'mechanic_not_verified'
    assert m.get('/v1/mechanic/feed').status_code == 403
    assert m.post('/v1/me/mechanic-profile/submit').json()['verification'] == 'review'
    assert m.req('PUT', '/v1/me/mechanic-profile', json=prof).json()['code'] == 'profile_in_review'
    r = api('ilya').post(f'/v1/test-contour/verification/{m.id}', json={'decision': 'approve'})
    assert r.status_code == 200 and r.json()['verification'] == 'approved'
    assert sorted(m.get('/v1/me').json()['roles']) == ['MECHANIC', 'RIDER']
    assert m.req('PUT', '/v1/me/mechanic-profile/availability', json={'available': True}).status_code == 200
    assert m.get('/v1/mechanic/feed').status_code == 200


def test_rider_cannot_act_as_mechanic_and_unverified_hidden(api, ids):
    il = api('ilya')
    assert il.get('/v1/mechanic/feed').json()['code'] == 'mechanic_not_verified'
    assert il.get(f"/v1/mechanics/{ids['marat']}").status_code == 404  # на проверке — не публичен
    pub = il.get(f"/v1/mechanics/{ids['askar']}").json()
    assert pub['verified'] is True and pub['display_name'] == 'Askar Nurlanov'
    assert 'phone' not in pub and 'base' not in pub and 'verification' not in pub


def test_garage_independent_attributes_and_privacy(api):
    il, da = api('ilya'), api('dana')
    v = il.post('/v1/me/vehicles', json={'make': 'BMW', 'model': 'R 1300 GS', 'vclass': 'adventure_touring',
                                         'powertrain': 'hybrid', 'vin': 'SYNTH000000000X99'})
    assert v.status_code == 201
    v = v.json()
    assert (v['vclass'], v['powertrain']) == ('adventure_touring', 'hybrid')
    assert il.req('PATCH', f"/v1/me/vehicles/{v['id']}", json={'powertrain': 'unknown'}).json()['vclass'] == \
        'adventure_touring'  # признаки независимы
    assert il.post('/v1/me/vehicles', json={'make': 'X', 'model': 'Y', 'vclass': 'tractor'}).status_code == 422
    assert da.req('PATCH', f"/v1/me/vehicles/{v['id']}", json={'make': 'Z'}).status_code == 404  # чужой
    assert all(x['id'] != v['id'] for x in da.get('/v1/me/vehicles').json())
    assert il.req('DELETE', f"/v1/me/vehicles/{v['id']}").status_code == 204


def test_logout_revokes_refresh(client):
    a = Api(client, '+447700900096')
    assert a.post('/v1/auth/logout', json={'refresh_token': a.tokens['refresh_token']}).status_code == 204
    r = client.post('/v1/auth/refresh', json={'refresh_token': a.tokens['refresh_token']})
    assert r.status_code == 401
    assert client.get('/v1/me', headers={'Authorization': 'Bearer not-a-token'}).status_code == 401
