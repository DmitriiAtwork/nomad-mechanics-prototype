"""Сквозной сценарий через работающий API с записью реальных запросов и ответов в Markdown (примеры для клиента).

python scripts/demo_flow.py http://127.0.0.1:8000 ../docs/stage-16/EXAMPLES.md
Нужны синтетические данные (python -m app.seed) и APP_ENV=local. Ответы укорачиваются для читаемости.
"""
import json
import sys
import uuid

import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'EXAMPLES.md'
md: list[str] = []
tokens: dict[str, str] = {}


def short(o, depth=0):
    if isinstance(o, list):
        return [short(x, depth + 1) for x in o[:2]] + (['…'] if len(o) > 2 else [])
    if isinstance(o, dict):
        return {k: ('<скрыто>' if k in ('access_token', 'refresh_token') else short(v, depth + 1))
                for k, v in o.items()}
    if isinstance(o, str) and len(o) > 60:
        return o[:24] + '…'
    return o


def call(title, who, method, path, body=None, key=True, note=''):
    h = {}
    if who:
        h['Authorization'] = 'Bearer ' + tokens[who]
    if method != 'GET' and key:
        h['Idempotency-Key'] = str(uuid.uuid4())
    r = httpx.request(method, BASE + path, json=body, headers=h)
    md.append(f'### {title}\n')
    if note:
        md.append(note + '\n')
    cmd = f"curl -X {method} '{{API}}{path}'"
    if who:
        cmd += f" \\\n  -H 'Authorization: Bearer $TOKEN_{who.upper()}'"
    if 'Idempotency-Key' in h:
        cmd += " \\\n  -H 'Idempotency-Key: <uuid>'"
    if body is not None:
        cmd += f" \\\n  -H 'Content-Type: application/json' -d '{json.dumps(body, ensure_ascii=False)}'"
    md.append('```bash\n' + cmd + '\n```\n')
    try:
        data = r.json()
    except ValueError:
        data = None
    md.append(f'Ответ `{r.status_code}`:\n\n```json\n{json.dumps(short(data), ensure_ascii=False, indent=2)}\n```\n')
    return r.status_code, data


def login(who, phone):
    _, c = call(f'Вход {who}: запрос кода (тестовый контур)', None, 'POST', '/v1/auth/otp/request', {'phone': phone},
                key=False, note='SMS не отправляется: код приходит в ответе только при APP_ENV=local/test.')
    _, t = call(f'Вход {who}: подтверждение кода', None, 'POST', '/v1/auth/otp/verify',
                {'phone': phone, 'code': c['test_code']}, key=False)
    tokens[who] = t['access_token']


def main():
    md.append('# Этап 16 — примеры вызовов API `/v1`\n\nСгенерировано `backend/scripts/demo_flow.py` против '
              'локального API на синтетических данных. `{API}` — адрес API (локально `http://127.0.0.1:8000`). '
              'Длинные строки и списки укорочены («…»). Деньги — в тиынах.\n')
    _, h = call('Состояние API и БД', None, 'GET', '/v1/health')
    login('rider', '+447700900001')
    login('askar', '+447700900011')
    _, me = call('Мой аккаунт и роли', 'rider', 'GET', '/v1/me')
    _, veh = call('Гараж', 'rider', 'GET', '/v1/me/vehicles')
    vid = veh[0]['id']
    call('Поиск исполнителей рядом (PostGIS)', 'rider', 'GET',
         f'/v1/mechanics/search?lat=43.238&lon=76.945&radius_km=20&kind=mobile&vehicle_id={vid}')
    _, sos = call('Создать SOS-заявку', 'rider', 'POST', '/v1/sos',
                  {'vehicle_id': vid, 'problem': 'chain', 'description': 'Цепь слетела', 'landmark': 'Трасса A-2, 34 км',
                   'point': {'lat': 43.238, 'lon': 76.945}, 'services': ['mobile']})
    s = sos['services'][0]['id']
    call('Лента исполнителя', 'askar', 'GET', '/v1/mechanic/feed')
    _, off = call('Предложение исполнителя', 'askar', 'POST', f'/v1/services/{s}/offers',
                  {'price': 900000, 'eta_min': 20, 'comment': 'Буду через 20 минут'})
    _, view = call('Явный выбор исполнителя заказчиком', 'rider', 'POST', f'/v1/services/{s}/pick',
                   {'offer_id': off['id']})
    deal = view['services'][0]['assignment']['deal_id']
    call('Недопустимый переход (ремонт до сметы)', 'askar', 'POST', f'/v1/services/{s}/actions', {'action': 'start'})
    call('Исполнитель выехал', 'askar', 'POST', f'/v1/services/{s}/actions', {'action': 'depart'})
    call('Исполнитель на месте', 'askar', 'POST', f'/v1/services/{s}/actions', {'action': 'arrive'})
    call('Смета, версия 1', 'askar', 'POST', f'/v1/deals/{deal}/estimates',
         {'lines': [{'kind': 'work', 'title': 'Диагностика', 'qty': 1, 'unit_price': 500000},
                    {'kind': 'part', 'title': 'Цепь', 'qty': 1, 'unit_price': 1250000}]})
    call('Согласование сметы и заказ-наряд', 'rider', 'POST', f'/v1/deals/{deal}/approve', {'version': 1})
    call('Чужая сделка недоступна', 'askar', 'GET', '/v1/deals/' + str(uuid.uuid4()))
    open(OUT, 'w').write('\n'.join(md))
    print('written', OUT, len(md), 'blocks')


if __name__ == '__main__':
    main()
