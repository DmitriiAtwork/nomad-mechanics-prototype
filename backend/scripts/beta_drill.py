"""#30 P-B: локальный прогон закрытой беты — режим APP_ENV=beta, закрытые бакеты S3 с раздельными правами (moto),
замечание со скриншотом, бэкап, ротация и сигнал об ошибке, восстановление БД и вложения в ЧИСТОЕ окружение.

Только синтетика: номера из вымышленного диапазона NANP 555-01xx, синтетический PNG, локальные БД и S3-эмулятор.
Провайдеры не используются. Запуск (от root локального контура: создаёт БД через суперпользователя postgres):

    python scripts/beta_drill.py ../docs/beta-deploy/DRILL.md
"""
import json
import os
import secrets
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
import zlib
from datetime import UTC, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent           # backend/
PY = sys.executable
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else 'DRILL.md')
PGH, PGP = '/tmp/pg', '5433'
PW = secrets.token_urlsafe(18)                          # пароль роли прогона: не локальный nomad_local
SRC, DST = 'nomad_drill_src', 'nomad_drill_dst'
S3P, API1, API2 = 5100, 8100, 8101
PH = {'owner': '+15555550100', 'rider': '+15555550101', 'mech': '+15555550102', 'stranger': '+15555550109'}
R: list[tuple[str, bool, str]] = []
procs: list[subprocess.Popen] = []


def ok(name, cond, info=''):
    R.append((name, bool(cond), str(info)))
    print('PASS' if cond else 'FAIL', name, info, flush=True)


def sh(cmd, env=None, check=False):
    r = subprocess.run(cmd, cwd=HERE, env=env, capture_output=True, text=True, shell=isinstance(cmd, str), check=False)
    if check and r.returncode:
        raise RuntimeError(f'{cmd}: {r.stderr[-500:]}')
    return r


def psql(sql, db='postgres'):
    return sh(['su', 'postgres', '-c', f"psql -h {PGH} -p {PGP} -d {db} -v ON_ERROR_STOP=1 -qAtc \"{sql}\""], check=True).stdout.strip()


def png(r, g, b, w=120, h=200):
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    row = b'\x00' + bytes([r, g, b]) * w
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(row * h)) + chunk(b'IEND', b''))


def http(base, method, path, body=None, token=None, raw=None, ctype=None):
    h = {'Idempotency-Key': str(uuid.uuid4())}
    data = None
    if raw is not None:
        data, h['Content-Type'] = raw, ctype
    elif body is not None:
        data, h['Content-Type'] = json.dumps(body).encode(), 'application/json'
    if token:
        h['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(base + path, method=method, headers=h, data=data)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            b = r.read()
            return r.status, (json.loads(b) if r.headers.get('content-type', '').startswith('application/json') else b)
    except urllib.error.HTTPError as e:
        b = e.read()
        try:
            return e.code, json.loads(b)
        except ValueError:
            return e.code, b


def ops(env, *args):
    r = sh([PY, '-m', 'app.ops', *args], env=env)
    return r.returncode, (r.stdout + r.stderr).strip()


def login(base, env, phone):
    _, out = ops(env, "user", "code", "--phone", phone)
    code = out.split(': ')[1].split(' ')[0]
    st, rq = http(base, 'POST', '/v1/auth/otp/request', {'phone': phone})
    assert st == 200 and rq['test_code'] is None, rq
    st, t = http(base, 'POST', '/v1/auth/otp/verify', {'phone': phone, 'code': code})
    assert st == 200, t
    return t['access_token']


def start_api(env, port):
    p = subprocess.Popen([PY, '-m', 'uvicorn', 'app.main:app', '--port', str(port)], cwd=HERE, env=env,
                         stdout=open(f'/tmp/drill_api_{port}.log', 'w'), stderr=subprocess.STDOUT)
    procs.append(p)
    for _ in range(60):
        try:
            if http(f'http://127.0.0.1:{port}', 'GET', '/v1/health')[0] == 200:
                return p
        except OSError:
            pass
        time.sleep(0.5)
    raise RuntimeError(f'API {port} не поднялся: ' + Path(f'/tmp/drill_api_{port}.log').read_text()[-800:])


def main():
    started = datetime.now(UTC)
    # ---------- 0. чистые БД и S3-эмулятор с раздельными правами ----------
    for db in (SRC, DST):
        psql(f'DROP DATABASE IF EXISTS {db}')
    psql('DROP ROLE IF EXISTS nomad_beta')
    psql(f"CREATE ROLE nomad_beta LOGIN SUPERUSER PASSWORD '{PW}'")   # в compose — POSTGRES_USER (тоже суперпользователь)
    for db in (SRC, DST):
        psql(f'CREATE DATABASE {db} OWNER nomad_beta')
    psql('CREATE EXTENSION IF NOT EXISTS postgis', SRC)
    sh('pkill -f "moto_server -p 5100"')
    procs.append(subprocess.Popen(['moto_server', '-p', str(S3P)], cwd=HERE, env={**os.environ, 'INITIAL_NO_AUTH_ACTION_COUNT': '12'},
                                  stdout=open('/tmp/drill_moto.log', 'w'), stderr=subprocess.STDOUT))
    time.sleep(3)
    keys = dict(x.split('=', 1) for x in sh([PY, 'scripts/s3_test_setup.py', f'http://127.0.0.1:{S3P}'], check=True).stdout.split())
    status_file = '/tmp/drill/backup-status.json'
    Path(status_file).unlink(missing_ok=True)
    base_env = {**{k: v for k, v in os.environ.items() if not k.startswith(('S3_', 'BACKUP_', 'CLUB_', 'APP_', 'ROUTER_'))},
                'APP_ENV': 'beta', 'JWT_SECRET': secrets.token_urlsafe(48), 'CLUB_STORAGE': 's3',
                'S3_ENDPOINT': keys['S3_ENDPOINT'], 'S3_ADDRESSING': 'path', 'ROUTER_URL': '', 'ROUTER_NAME': 'osrm',
                'BACKUP_S3_BUCKET': keys['BACKUP_S3_BUCKET'], 'BACKUP_S3_KEY_ID': keys['BACKUP_S3_KEY_ID'],
                'BACKUP_S3_SECRET': keys['BACKUP_S3_SECRET'], 'BACKUP_STATUS_FILE': status_file}
    src = {**base_env, 'DATABASE_URL': f'postgresql+psycopg://nomad_beta:{PW}@127.0.0.1:{PGP}/{SRC}',
           'S3_SCREENS_BUCKET': keys['S3_SCREENS_BUCKET'], 'S3_SCREENS_KEY_ID': keys['S3_SCREENS_KEY_ID'],
           'S3_SCREENS_SECRET': keys['S3_SCREENS_SECRET']}
    dst = {**base_env, 'DATABASE_URL': f'postgresql+psycopg://nomad_beta:{PW}@127.0.0.1:{PGP}/{DST}',
           'S3_SCREENS_BUCKET': keys['RESTORE_SCREENS_BUCKET'], 'S3_SCREENS_KEY_ID': keys['RESTORE_SCREENS_KEY_ID'],
           'S3_SCREENS_SECRET': keys['RESTORE_SCREENS_SECRET'], 'BACKUP_STATUS_FILE': '/tmp/drill/restore-status.json'}

    # ---------- 1. защита режима беты ----------
    r = sh([PY, '-c', 'import app.main'], env={**src, 'JWT_SECRET': 'change-me-local-only-0123456789abcdef'})
    ok('бета не стартует с локальным секретом JWT', r.returncode != 0 and 'JWT_SECRET' in r.stderr)
    r = sh([PY, '-c', 'import app.main'], env={**src, 'CLUB_STORAGE': 'local'})
    ok('бета не стартует с локальной папкой скриншотов', r.returncode != 0 and 'CLUB_STORAGE' in r.stderr)
    sh([PY, '-m', 'alembic', 'upgrade', 'head'], env=src, check=True)
    r = sh([PY, '-m', 'app.seed'], env=src)
    ok('синтетический seed отказывает при APP_ENV=beta', r.returncode != 0 and 'только при APP_ENV=local/test' in (r.stderr + r.stdout))
    rc, out = ops(src, 'preflight')
    ok('preflight без владельца клуба — НЕ ГОТОВО', rc != 0 and 'нет владельца клуба' in out, out.splitlines()[-1])
    for who, name in (('owner', 'Владелец (прогон)'), ('rider', 'Райдер (прогон)'), ('mech', 'Механик (прогон)')):
        ops(src, 'user', 'add', '--phone', PH[who], '--name', name)
    rc, out = ops(src, 'user', 'add', '--phone', '+447700900001', '--name', 'синтетика')
    ok('синтетический номер в бете не заводится', rc != 0)
    ops(src, 'club', 'owner', '--phone', PH['owner'])
    rc, out = ops(src, 'preflight')
    ok('preflight: конфигурация беты готова', rc == 0, out.splitlines()[-1])
    _, lst = ops(src, 'user', 'list')
    ok('номера в выводе маскируются', '+15555550100' not in lst and '+15 *** 00' in lst)

    # ---------- 2. API в режиме беты ----------
    a1 = f'http://127.0.0.1:{API1}'
    start_api(src, API1)
    st, h = http(a1, 'GET', '/v1/health')
    ok('API беты: health, миграция', st == 200 and h['migration'] == '0007', h.get('migration'))
    st, _ = http(a1, 'POST', '/v1/test-contour/verification/00000000-0000-0000-0000-000000000000', {'decision': 'approve'})
    ok('маршрут тестового контура отключён (404)', st == 404, st)
    st, rq = http(a1, 'POST', '/v1/auth/otp/request', {'phone': PH['stranger']})
    st2, v = http(a1, 'POST', '/v1/auth/otp/verify', {'phone': PH['stranger'], 'code': '000000'})
    ok('незаведённый номер: код не выдаётся, вход невозможен', rq['test_code'] is None and st2 == 401, v.get('code'))
    to, tr, tm = login(a1, src, PH['owner']), login(a1, src, PH['rider']), login(a1, src, PH['mech'])
    ok('вход по одноразовому коду владельца (индивидуальные аккаунты)', all((to, tr, tm)))
    st, inv = http(a1, 'POST', '/v1/club/invites', {'label': 'Райдер', 'role_hint': 'rider', 'ttl_hours': 24}, to)
    http(a1, 'POST', '/v1/club/join', {'code': inv['code']}, tr)
    st, inv2 = http(a1, 'POST', '/v1/club/invites', {'label': 'Механик', 'role_hint': 'mechanic', 'ttl_hours': 24}, to)
    http(a1, 'POST', '/v1/club/join', {'code': inv2['code']}, tm)
    shot = png(190, 32, 43)
    st, f = http(a1, 'POST', '/v1/club/files', token=tr, raw=shot, ctype='image/png')
    st2, msg = http(a1, 'POST', '/v1/club/messages', {'client_msg_id': str(uuid.uuid4()), 'text': 'Прогон P-B: замечание со скриншотом',
                                                      'reply_to': None, 'file_ids': [f['id']]}, tr)
    ok('тестовое замечание со скриншотом в закрытом бакете', st == 201 and st2 == 201 and msg['attachments'][0]['id'] == f['id'])
    st, rv = http(a1, 'POST', f"/v1/club/messages/{msg['id']}/review", token=to)
    st, _ = http(a1, 'POST', f"/v1/club/reviews/{rv['id']}/status", {'status': 'plan', 'note': 'прогон'}, to)
    st, got = http(a1, 'GET', f"/v1/club/files/{f['id']}", token=tm)
    ok('механик открывает скриншот через API (S3 за проверкой членства)', st == 200 and got == shot)
    import boto3
    anon = boto3.client('s3', endpoint_url=keys['S3_ENDPOINT'], region_name='us-east-1', aws_access_key_id='x', aws_secret_access_key='y')
    try:
        anon.get_object(Bucket=keys['S3_SCREENS_BUCKET'], Key=f['id'])
        denied = False
    except Exception:  # noqa: BLE001
        denied = True
    ok('объект в бакете без ключей не открывается (бакет закрыт)', denied)
    http(a1, 'POST', f'/v1/club/members/{json.loads(json.dumps(http(a1, "GET", "/v1/me", token=tm)[1]))["id"]}/revoke', token=to)
    st, _ = http(a1, 'GET', f"/v1/club/files/{f['id']}", token=tm)
    ok('после отзыва доступа скриншот не отдаётся (S3)', st == 403, st)

    # ---------- 2б. вход в веб-рендере приложения (тот же код Expo) против API беты ----------
    if os.environ.get('DRILL_WEB'):
        web = subprocess.Popen(['node', 'scripts/serve_web.mjs', '8082', a1], cwd=HERE.parent / 'mobile',
                               stdout=open('/tmp/drill_web.log', 'w'), stderr=subprocess.STDOUT)
        procs.append(web)
        time.sleep(2)
        _, out = ops(src, 'user', 'code', '--phone', PH['rider'])
        code = out.split(': ')[1].split(' ')[0]
        pw = f'''
import asyncio
from playwright.async_api import async_playwright
async def m():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={{'width': 390, 'height': 844}})).new_page()
        t = lambda x: pg.locator(f'[data-testid="{{x}}"]:visible').first
        await pg.goto('http://127.0.0.1:8082'); await pg.wait_for_timeout(500)
        await pg.locator('[data-testid="first-run-teaser"]').wait_for(state='detached', timeout=4000)
        await t('api-url').fill('http://127.0.0.1:8082'); await t('api-save').click(); await pg.wait_for_timeout(800)
        seed_hint = 'Тестовые аккаунты' in await pg.inner_text('body')
        await t('phone').fill('{PH['rider']}'); await t('request-code').click(); await pg.wait_for_timeout(800)
        hint = await pg.locator('[data-testid="beta-code-hint"]:visible').count()
        await pg.screenshot(path='{OUT.parent}/drill_web_beta_login.jpg', type='jpeg', quality=80)
        await t('code').fill('{code}'); await t('verify').click(); await pg.wait_for_timeout(2500)
        await t('role-rider').click(); await pg.wait_for_timeout(2000)
        await pg.goto('http://127.0.0.1:8082/club'); await pg.wait_for_timeout(2500)
        body = await pg.inner_text('body')
        await pg.screenshot(path='{OUT.parent}/drill_web_beta_club.jpg', type='jpeg', quality=80)
        print('RESULT', int(not seed_hint), hint, int('Прогон P-B' in body and 'Тестовый контур' not in body))
        await b.close()
asyncio.run(m())
'''
        r = subprocess.run(['/usr/local/bin/python3', '-c', pw], capture_output=True, text=True, timeout=120, check=False)
        res = next((ln.split()[1:] for ln in r.stdout.splitlines() if ln.startswith('RESULT')), ['0', '0', '0'])
        ok('веб-рендер приложения: вход по коду владельца на сервере беты, без подсказки о синтетике; лента клуба со скриншотом без пометки «Тестовый контур»',
           res == ['1', '1', '1'], ' '.join(res) if r.returncode == 0 else r.stderr[-200:])

    # ---------- 3. бэкап: успех, повтор без лишних копий, ротация, сигнал об ошибке ----------
    rc, out = ops(src, 'backup', 'run')
    ok('бэкап: дамп БД и архив скриншотов', rc == 0 and 'скриншотов 1 (новых 1)' in out, out)
    rc, _ = ops({**src, "BACKUP_S3_SECRET": "wrong-secret"}, "backup", "run")
    stat = json.loads(Path(status_file).read_text())
    rc3, out3 = ops(src, 'backup', 'status')
    ok('ошибка бэкапа: ненулевой код, статус с шагом и причиной, `backup status` — FAIL', rc != 0 and not stat['ok'] and stat.get('error')
       and rc3 != 0 and 'FAIL' in out3, out3[:140])
    for _ in range(2):
        time.sleep(1.1)
        rc, out = ops({**src, 'BACKUP_KEEP': '2'}, 'backup', 'run')
    _, ls = ops(src, 'backup', 'list')
    ok('ротация: хранится BACKUP_KEEP копий (в прогоне 2; в бете 7), скриншоты повторно не копируются',
       rc == 0 and len(ls.splitlines()) == 2 and 'новых 0' in out, ls.replace('\n', ' | '))
    rc, out = ops(src, 'backup', 'status')
    ok('`backup status` после успешного бэкапа — PASS', rc == 0, out)
    rc, out = ops(src, 'usage')
    ok('контроль объёма: скриншоты + бэкапы против пакета 50 ГБ', rc == 0 and '% из 50 ГБ' in out, out)
    try:
        boto3.client('s3', endpoint_url=keys['S3_ENDPOINT'], region_name='us-east-1', aws_access_key_id=keys['S3_SCREENS_KEY_ID'],
                     aws_secret_access_key=keys['S3_SCREENS_SECRET']).list_objects_v2(Bucket=keys['BACKUP_S3_BUCKET'])
        api_sees = True
    except Exception:  # noqa: BLE001
        api_sees = False
    ok('ключи API не видят бакет бэкапов (раздельные права)', not api_sees)

    # ---------- 4. восстановление в чистое окружение ----------
    rc, out = ops(dst, 'restore', '--stamp', 'latest', '--database-url', dst['DATABASE_URL'])
    ok('восстановление: пустая БД + пустой бакет нового окружения, контрольные суммы', rc == 0 and 'PASS' in out, out)
    rc, out = ops(dst, 'restore', '--stamp', 'latest', '--database-url', dst['DATABASE_URL'])
    ok('повторное восстановление в непустую БД — отказ', rc != 0 and 'не пустая' in out)
    a2 = f'http://127.0.0.1:{API2}'
    start_api(dst, API2)
    tr2, tm2 = login(a2, dst, PH['rider']), login(a2, dst, PH['mech'])
    st, feed = http(a2, 'GET', '/v1/club/messages', token=tr2)
    m2 = next((x for x in feed if x['id'] == msg['id']), None) if st == 200 else None
    st, got2 = http(a2, 'GET', f"/v1/club/files/{f['id']}", token=tr2)
    ok('восстановленное замечание открывается со скриншотом (те же байты)', m2 is not None and m2['review']['status'] == 'plan' and got2 == shot,
       f"статус {m2['review']['status'] if m2 else '—'}")
    st, _ = http(a2, 'GET', f"/v1/club/files/{f['id']}", token=tm2)
    ok('отзыв доступа сохранился после восстановления', st == 403, st)
    rc, out = ops(dst, 'preflight')
    ok('preflight восстановленного окружения — PASS', rc == 0, out.splitlines()[-1])

    n = sum(x[1] for x in R)
    md = ['# #30 · P-B: локальный прогон закрытой беты — развёртывание, бэкап, восстановление', '',
          f'Запуск: {started.isoformat()} → {datetime.now(UTC).isoformat()} (UTC). Скрипт `backend/scripts/beta_drill.py`.', '',
          'Среда: локальный PostgreSQL 16 + PostGIS, FastAPI в режиме `APP_ENV=beta` (две копии: исходная и восстановленная), '
          'S3-эмулятор moto с проверкой политик IAM (три бакета, три набора ключей с раздельными правами). '
          'Только синтетика: номера вымышленного диапазона NANP 555-01xx, синтетический PNG. **Это не провайдер:** '
          'AdastraCloud и MEGAHOST S3 не заказаны; проверка у провайдера — отдельный пункт.', '',
          f'Итог: **{n}/{len(R)} PASS**', '', '| # | Проверка | Результат | Детали |', '|---|---|---|---|']
    md += [f'| {i} | {a} | {"PASS" if b else "FAIL"} | {c.replace("|", "/")} |' for i, (a, b, c) in enumerate(R, 1)]
    OUT.write_text('\n'.join(md) + '\n')
    print(f'{n}/{len(R)} PASS → {OUT}')
    return 0 if n == len(R) else 1


if __name__ == '__main__':
    try:
        rc = main()
    finally:
        for p in procs:
            p.terminate()
    sys.exit(rc)
