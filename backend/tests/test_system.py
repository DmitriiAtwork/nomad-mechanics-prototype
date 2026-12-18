"""Состояние API/БД, миграции с пустой базы, формат ошибок, OpenAPI."""
from alembic import command
from sqlalchemy import create_engine, text

from .conftest import URL, alembic_cfg


def test_health_reports_db_postgis_and_migration(client):
    r = client.get('/v1/health')
    assert r.status_code == 200
    j = r.json()
    assert j['status'] == 'ok' and j['postgis'].startswith('3.') and j['migration'] == '0006'
    assert j['db'].startswith('PostgreSQL 16')


def test_migrations_from_empty_db_and_back(ids):
    """Пустая БД → head → base → head на отдельной базе (не трогает тестовую)."""
    base = URL.rsplit('/', 1)[0]
    admin = create_engine(base + '/postgres', isolation_level='AUTOCOMMIT')
    with admin.connect() as c:
        c.execute(text('DROP DATABASE IF EXISTS nomad_migcheck'))
        c.execute(text('CREATE DATABASE nomad_migcheck'))
    cfg = alembic_cfg()
    cfg.cmd_opts.x = [f'url={base}/nomad_migcheck']
    command.upgrade(cfg, 'head')
    eng = create_engine(base + '/nomad_migcheck')
    with eng.connect() as c:
        n = c.scalar(text("select count(*) from information_schema.tables where table_schema='public'"))
        fee = c.execute(text("select rider_fee_bp, commission_bp from fee_schedule where country='KZ'")).one()
    assert n >= 20 and tuple(fee) == (500, 1000)
    command.downgrade(cfg, 'base')
    with eng.connect() as c:
        left = c.scalar(text("select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE' "
                             "and table_name not in ('spatial_ref_sys','alembic_version')"))
    assert left == 0
    command.upgrade(cfg, 'head')
    eng.dispose()
    with admin.connect() as c:
        c.execute(text('DROP DATABASE nomad_migcheck WITH (FORCE)'))
    admin.dispose()


def test_error_format_and_unauthorized(client):
    r = client.get('/v1/me')
    assert r.status_code == 401 and r.json()['code'] == 'unauthorized' and 'message' in r.json()
    r = client.get('/v1/nope')
    assert r.status_code == 404 and r.json()['code'] == 'not_found'
    r = client.post('/v1/auth/otp/request', json={'phone': '123'})
    assert r.status_code == 422 and r.json()['code'] == 'validation_error' and r.json()['details']


def test_openapi_published(client):
    s = client.get('/v1/openapi.json').json()
    assert s['info']['version'] == '0.19.3'
    for p in ('/v1/sos', '/v1/services/{service_id}/pick', '/v1/deals/{deal_id}/approve', '/v1/mechanics/search',
              '/v1/test-contour/verification/{account_id}', '/v1/route', '/v1/route/config',
              '/v1/offline/regions', '/v1/offline/files/{region_id}/{file_path}',
              '/v1/conversations', '/v1/conversations/{conv_id}', '/v1/conversations/{conv_id}/messages',
              '/v1/conversations/{conv_id}/read', '/v1/deals/{deal_id}/conversation', '/v1/notifications',
              '/v1/notifications/read', '/v1/deals/{deal_id}/rating', '/v1/deals/{deal_id}/handover',
              '/v1/club', '/v1/club/join', '/v1/club/messages', '/v1/club/files', '/v1/club/files/{file_id}',
              '/v1/club/invites', '/v1/club/members', '/v1/club/reviews', '/v1/club/reviews/{review_id}/status'):
        assert p in s['paths'], p
    assert 'Money' in s['components']['schemas'] and 'Error' in s['components']['schemas']
