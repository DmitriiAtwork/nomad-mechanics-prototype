"""Интеграционные тесты на РЕАЛЬНОЙ PostgreSQL + PostGIS (TEST_DATABASE_URL). База очищается в начале прогона."""
import os
import uuid

os.environ['APP_ENV'] = 'test'
# #23: скриншоты клуба в тестах — во временной папке, не в backend/club_data
import tempfile  # noqa: E402
os.environ['CLUB_DIR'] = tempfile.mkdtemp(prefix='nomad-club-')

from pytest import fixture  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402

from app import db as dbm  # noqa: E402
from app.config import get_settings  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(__file__))
URL = get_settings().test_database_url


def alembic_cfg() -> Config:
    c = Config(os.path.join(ROOT, 'alembic.ini'))
    c.set_main_option('script_location', os.path.join(ROOT, 'migrations'))
    c.cmd_opts = type('o', (), {'x': [f'url={URL}']})()
    return c


def reset_schema():
    eng = create_engine(URL)
    with eng.begin() as c:
        c.execute(text('DROP SCHEMA public CASCADE'))
        c.execute(text('CREATE SCHEMA public'))
    eng.dispose()


@fixture(scope='session')
def ids():
    reset_schema()
    command.upgrade(alembic_cfg(), 'head')
    dbm.configure(URL)
    from app.seed import run
    with dbm.new_session() as s:
        return run(s)


@fixture(scope='session')
def client(ids):
    from app.main import create_app
    return TestClient(create_app())


PHONES = {'ilya': '+447700900001', 'dana': '+447700900002', 'askar': '+447700900011', 'ruslan': '+447700900012',
          'steppe': '+447700900013', 'alatau': '+447700900014', 'nurtow': '+447700900015', 'marat': '+447700900016',
          'garage1': '+447700900017', 'garage2': '+447700900018', 'garage3': '+447700900019', 'garage4': '+447700900020',
          'owner': '+447700900030', 'outsider': '+447700900031'}


class Api:
    """Тонкая обёртка: вход по тестовому коду и вызовы от имени участника."""

    def __init__(self, client: TestClient, who: str):
        self.c, self.who = client, who
        phone = PHONES.get(who, who)
        r = client.post('/v1/auth/otp/request', json={'phone': phone})
        assert r.status_code == 200, r.text
        r = client.post('/v1/auth/otp/verify', json={'phone': phone, 'code': r.json()['test_code']})
        assert r.status_code == 200, r.text
        self.tokens = r.json()
        self.id = self.tokens['account_id']
        self.h = {'Authorization': f"Bearer {self.tokens['access_token']}"}

    def req(self, method, path, json=None, key=None, **kw):
        h = dict(self.h)
        if key is not None:
            h['Idempotency-Key'] = key
        return self.c.request(method, path, json=json, headers=h, **kw)

    def get(self, path, **kw):
        return self.req('GET', path, **kw)

    def post(self, path, json=None, key=None):
        return self.req('POST', path, json=json, key=key or str(uuid.uuid4()))


@fixture(scope='session')
def api(client):
    cache = {}

    def get(who):
        if who not in cache:
            cache[who] = Api(client, who)
        return cache[who]
    return get


ALMATY = {'lat': 43.2380, 'lon': 76.9450}
