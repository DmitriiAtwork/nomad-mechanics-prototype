"""Проверка сохранения записей после перезапуска API и PostgreSQL.

python scripts/restart_check.py            — перезапускает только API
PG_RESTART_CMD="sudo -u postgres bash scripts/local_pg.sh restart" python scripts/restart_check.py
PG_RESTART_CMD="docker compose restart db" python scripts/restart_check.py
Требует загруженных синтетических данных (python -m app.seed). Пишет только синтетические записи.
"""
import os
import subprocess
import sys
import time
import uuid

import httpx

PORT = int(os.environ.get('CHECK_PORT', '8016'))
BASE = f'http://127.0.0.1:{PORT}'


def start_api() -> subprocess.Popen:
    p = subprocess.Popen([sys.executable, '-m', 'uvicorn', 'app.main:app', '--port', str(PORT)],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(100):
        try:
            if httpx.get(BASE + '/v1/health', timeout=1).status_code == 200:
                return p
        except httpx.HTTPError:
            pass
        time.sleep(0.2)
    p.kill()
    raise SystemExit('API did not start')


def login(phone: str) -> dict:
    c = httpx.post(BASE + '/v1/auth/otp/request', json={'phone': phone}).json()['test_code']
    t = httpx.post(BASE + '/v1/auth/otp/verify', json={'phone': phone, 'code': c}).json()
    return {'Authorization': 'Bearer ' + t['access_token']}


def main():
    marker = 'restart-' + uuid.uuid4().hex[:8]
    api = start_api()
    h = login('+447700900001')
    r = httpx.post(BASE + '/v1/me/vehicles', headers=h, json={'make': 'Synthetic', 'model': marker,
                                                              'vclass': 'unknown', 'powertrain': 'unknown'})
    assert r.status_code == 201, r.text
    vid = r.json()['id']
    rev = httpx.get(BASE + '/v1/health').json()['migration']
    api.terminate()
    api.wait()
    cmd = os.environ.get('PG_RESTART_CMD')
    if cmd:
        subprocess.run(cmd, shell=True, check=True)
        time.sleep(1)
    api = start_api()
    try:
        h = login('+447700900001')
        found = [v for v in httpx.get(BASE + '/v1/me/vehicles', headers=h).json() if v['id'] == vid]
        ok = bool(found) and found[0]['model'] == marker and httpx.get(BASE + '/v1/health').json()['migration'] == rev
        print(f"{'PASS' if ok else 'FAIL'}: vehicle {vid} ({marker}) after restart of API"
              f"{' and PostgreSQL' if cmd else ''}; migration {rev}")
        httpx.delete(BASE + f'/v1/me/vehicles/{vid}', headers=h)
        sys.exit(0 if ok else 1)
    finally:
        api.terminate()


if __name__ == '__main__':
    main()
