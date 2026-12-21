"""#23 Бета-клуб NOMAD: приглашения и доступ, лента и обсуждения, скриншоты в закрытом хранилище, очередь владельца.
Картинки — синтетические (сгенерированы в тесте), реальных скриншотов нет."""
import struct
import uuid
import zlib
from datetime import timedelta

from app import db as dbm
from app.models import ClubInvite
from app.security import now


def png(seed: int, w: int = 8, h: int = 8) -> bytes:
    """Синтетический PNG w×h одного цвета (цвет зависит от seed)."""
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    row = b'\x00' + bytes([seed % 256, (seed * 7) % 256, (seed * 13) % 256]) * w
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(row * h)) + chunk(b'IEND', b''))


def upload(user, data: bytes, ctype='image/png'):
    return user.c.post('/v1/club/files', content=data, headers={**user.h, 'Content-Type': ctype})


def invite(owner, label='тест', role='any', ttl=72):
    r = owner.post('/v1/club/invites', {'label': label, 'role_hint': role, 'ttl_hours': ttl})
    assert r.status_code == 201, r.text
    return r.json()


def joined(api, owner, who):
    u = api(who)
    if not u.get('/v1/club').json()['member']:
        r = u.post('/v1/club/join', {'code': invite(owner, who)['code']})
        assert r.status_code == 200 and r.json()['member'] is True, r.text
    return u


def say(user, text, reply_to=None, files=(), cid=None):
    body = {'client_msg_id': cid or str(uuid.uuid4()), 'text': text, 'reply_to': reply_to,
            'file_ids': [str(f) for f in files]}
    return user.post('/v1/club/messages', body)


def test_invites_join_expired_used_revoked_and_reentry(api):
    owner, ilya, dana, outsider = api('owner'), api('ilya'), api('dana'), api('outsider')
    assert owner.get('/v1/club').json()['role'] == 'owner'
    # не участник: только признак «по приглашению», без ленты
    st = outsider.get('/v1/club').json()
    assert st == {'member': False, 'role': None, 'revoked': False, 'title': 'Бета-клуб NOMAD', 'unread': 0, 'last_id': 0}
    for path in ('/v1/club/messages', '/v1/club/invites', '/v1/club/members', '/v1/club/reviews'):
        assert outsider.get(path).json()['code'] == 'club_access_denied', path
    assert say(outsider, 'привет').json()['code'] == 'club_access_denied'
    assert upload(outsider, png(1)).json()['code'] == 'club_access_denied'
    # создавать приглашения может только владелец
    inv = invite(owner, 'Ильяс — райдер', 'rider')
    assert inv['code'].startswith('NMC-') and inv['state'] == 'active'
    assert all(i['code'] is None for i in owner.get('/v1/club/invites').json())  # код показан один раз
    # неверный код; код вводится без учёта регистра и дефисов
    assert ilya.post('/v1/club/join', {'code': 'NMC-AAAA-AAAA'}).json()['code'] == 'invite_not_found'
    r = ilya.post('/v1/club/join', {'code': inv['code'].lower().replace('-', ' ')})
    assert r.status_code == 200 and r.json()['member'] is True and r.json()['role'] == 'member'
    # повторный вход тем же кодом — то же членство; чужой (уже использованный) код — отказ
    assert ilya.post('/v1/club/join', {'code': inv['code']}).json()['member'] is True
    assert dana.post('/v1/club/join', {'code': inv['code']}).json()['code'] == 'invite_used'
    # просроченное приглашение
    old = invite(owner, 'просрочено')
    with dbm.new_session() as s:
        s.get(ClubInvite, uuid.UUID(old['id'])).expires_at = now() - timedelta(minutes=1)
        s.commit()
    assert dana.post('/v1/club/join', {'code': old['code']}).json()['code'] == 'invite_expired'
    # отозванное владельцем приглашение
    rv = invite(owner, 'отозвать')
    assert owner.post(f"/v1/club/invites/{rv['id']}/revoke").json()['state'] == 'revoked'
    assert dana.post('/v1/club/join', {'code': rv['code']}).json()['code'] == 'invite_revoked'
    states = {i['label']: i['state'] for i in owner.get('/v1/club/invites').json()}
    assert states['Ильяс — райдер'] == 'used' and states['просрочено'] == 'expired' and states['отозвать'] == 'revoked'
    # участник не управляет приглашениями и участниками
    assert ilya.post('/v1/club/invites', {'label': 'x'}).json()['code'] == 'club_owner_only'
    assert ilya.get('/v1/club/members').json()['code'] == 'club_owner_only'


def test_access_independent_of_active_role(api):
    owner, askar = api('owner'), api('askar')  # Аскар — и райдер, и механик
    joined(api, owner, 'askar')
    assert askar.get('/v1/club').json()['member'] is True
    m = [x for x in owner.get('/v1/club/members').json() if x['account_id'] == askar.id][0]
    assert set(m['badges']) == {'RIDER', 'MECHANIC'} and m['role'] == 'member'
    assert say(askar, 'Пишу как механик').status_code == 201


def test_post_screenshot_reply_and_file_access(api):
    owner = api('owner')
    rider, mech, outsider = joined(api, owner, 'dana'), joined(api, owner, 'ruslan'), api('outsider')
    f = upload(rider, png(42))
    assert f.status_code == 201 and f.json()['mime'] == 'image/png', f.text
    fid = f.json()['id']
    # повтор загрузки после обрыва — тот же объект
    again = upload(rider, png(42))
    assert again.json()['id'] == fid and again.json()['replayed'] is True
    # до отправки файл видит только загрузивший
    assert mech.get(f'/v1/club/files/{fid}').status_code == 404
    cid = str(uuid.uuid4())
    m = say(rider, 'Карта: плашка перекрывает кнопку', files=[fid], cid=cid)
    assert m.status_code == 201, m.text
    msg = m.json()
    assert msg['attachments'][0]['url'] == f'/v1/club/files/{fid}' and 'RIDER' in msg['author_badges']
    # повтор с тем же client_msg_id — без дубля; другой текст с тем же id — ошибка
    rep = say(rider, 'Карта: плашка перекрывает кнопку', files=[fid], cid=cid)
    assert rep.json()['id'] == msg['id'] and rep.json()['replayed'] is True
    assert say(rider, 'другое', cid=cid).json()['code'] == 'message_id_reused'
    # уже прикреплённый файл ко второму сообщению — нельзя; тот же скриншот можно загрузить заново (новый объект)
    assert say(rider, 'ещё', files=[fid]).json()['code'] == 'file_already_attached'
    again2 = upload(rider, png(42)).json()
    assert again2['id'] != fid and again2['replayed'] is False
    assert say(rider, 'тот же скриншот в новом сообщении', files=[again2['id']]).status_code == 201
    # чужой файл — как несуществующий
    assert say(mech, 'чужой', files=[fid]).json()['code'] == 'not_found'
    # механик открывает вложение и отвечает в обсуждении
    got = mech.get(f'/v1/club/files/{fid}')
    assert got.status_code == 200 and got.content == png(42) and got.headers['content-type'] == 'image/png'
    assert 'no-store' in got.headers['cache-control']
    r = say(mech, 'Подтверждаю на своём телефоне', reply_to=msg['id'])
    assert r.status_code == 201 and r.json()['reply_to'] == msg['id']
    r2 = say(rider, 'Спасибо', reply_to=r.json()['id'])  # ответ на ответ — в то же обсуждение
    assert r2.json()['reply_to'] == msg['id']
    feed = rider.get('/v1/club/messages').json()
    top = [x for x in feed if x['id'] == msg['id']][0]
    assert top['replies'] == 2 and all(x['reply_to'] is None for x in feed)
    thread = mech.get(f"/v1/club/messages?thread={r.json()['id']}").json()
    assert [x['id'] for x in thread] == [msg['id'], r.json()['id'], r2.json()['id']]
    # посторонний: ни ленты, ни файла по прямому адресу; без токена — 401
    assert outsider.get(f'/v1/club/files/{fid}').json()['code'] == 'club_access_denied'
    assert outsider.get(f"/v1/club/messages?thread={msg['id']}").json()['code'] == 'club_access_denied'
    assert rider.c.get(f'/v1/club/files/{fid}').status_code == 401
    # чат сделки не видит клуб
    assert all(c.get('kind', 'deal') != 'group' for c in rider.get('/v1/conversations').json())
    from app.club import CLUB_CONV_ID
    assert rider.get(f'/v1/conversations/{CLUB_CONV_ID}/messages').status_code == 404


def test_file_validation(api):
    owner = api('owner')
    u = joined(api, owner, 'askar')
    assert upload(u, b'GIF89a....', 'image/gif').json()['code'] == 'unsupported_file'
    assert upload(u, png(3), 'image/jpeg').json()['code'] == 'unsupported_file'   # тип не совпадает с содержимым
    big = png(4) + b'\x00' * (5 * 1024 * 1024)
    r = upload(u, big)
    assert r.status_code == 413 and r.json()['code'] == 'file_too_large'
    assert say(u, '   ').json()['code'] == 'empty_message'
    jpg = b'\xff\xd8\xff\xe0' + b'\x00' * 64
    assert upload(u, jpg, 'image/jpeg').json()['mime'] == 'image/jpeg'


def test_revoked_member_loses_everything_and_needs_new_invite(api):
    owner = api('owner')
    rider = joined(api, owner, 'ilya')
    fid = upload(rider, png(77)).json()['id']
    msg = say(rider, 'Сообщение до отзыва', files=[fid]).json()
    r = owner.post(f'/v1/club/members/{rider.id}/revoke')
    assert r.status_code == 200 and r.json()['revoked_at']
    st = rider.get('/v1/club').json()
    assert st['member'] is False and st['revoked'] is True
    assert rider.get('/v1/club/messages').json()['code'] == 'club_access_revoked'
    assert rider.get(f'/v1/club/files/{fid}').json()['code'] == 'club_access_revoked'
    assert say(rider, 'после отзыва').json()['code'] == 'club_access_revoked'
    assert upload(rider, png(78)).json()['code'] == 'club_access_revoked'
    # сообщения участника остаются в ленте для остальных
    assert any(x['id'] == msg['id'] for x in owner.get('/v1/club/messages').json())
    # старый код не возвращает доступ; новое приглашение владельца — возвращает
    assert owner.post(f'/v1/club/members/{owner.id}/revoke').json()['code'] == 'cannot_revoke_owner'
    r = rider.post('/v1/club/join', {'code': invite(owner, 'вернуть')['code']})
    assert r.json()['member'] is True
    assert rider.get(f'/v1/club/files/{fid}').status_code == 200


def test_owner_queue_no_duplicates_and_decisions_visible(api):
    owner = api('owner')
    rider, mech = joined(api, owner, 'dana'), joined(api, owner, 'ruslan')
    fid = upload(rider, png(99)).json()['id']
    msg = say(rider, 'Предложение: фильтр по электромотоциклам', files=[fid]).json()
    say(mech, 'Поддерживаю', reply_to=msg['id'])
    # «На рассмотрение» — только владелец
    assert rider.post(f"/v1/club/messages/{msg['id']}/review").json()['code'] == 'club_owner_only'
    r = owner.post(f"/v1/club/messages/{msg['id']}/review")
    assert r.status_code == 200, r.text
    item = r.json()
    assert item['status'] == 'check' and item['message']['text'].startswith('Предложение')
    assert item['message']['attachments'][0]['id'] == fid
    assert item['thread'] == f"nomad://club/thread/{msg['id']}?focus={msg['id']}"
    # повтор (двойное нажатие, повтор запроса) — тот же элемент
    again = owner.post(f"/v1/club/messages/{msg['id']}/review")
    assert again.json()['id'] == item['id'] and again.json()['replayed'] is True
    assert len([x for x in owner.get('/v1/club/reviews').json() if x['message']['id'] == msg['id']]) == 1
    # ответ из обсуждения тоже можно добавить; ссылка ведёт в то же обсуждение
    reply = owner.get(f"/v1/club/messages?thread={msg['id']}").json()[1]
    r2 = owner.post(f"/v1/club/messages/{reply['id']}/review").json()
    assert r2['thread'] == f"nomad://club/thread/{msg['id']}?focus={reply['id']}"
    # статусы владельца; каждое новое решение видно в обсуждении
    for status, note in (('plan', 'Берём в этап 22'), ('later', ''), ('closed', 'Сделано в 0.20')):
        x = owner.post(f"/v1/club/reviews/{item['id']}/status", {'status': status, 'note': note})
        assert x.status_code == 200 and x.json()['status'] == status, x.text
    same = owner.post(f"/v1/club/reviews/{item['id']}/status", {'status': 'closed', 'note': 'Сделано в 0.20'})
    assert same.json()['replayed'] is True
    assert rider.post(f"/v1/club/reviews/{item['id']}/status", {'status': 'plan'}).json()['code'] == 'club_owner_only'
    thread = rider.get(f"/v1/club/messages?thread={msg['id']}").json()
    decisions = [x['text'] for x in thread if x['kind'] == 'decision']
    assert decisions == ['Решение владельца: «Нужно проверить».', 'Решение владельца: «Нужно проверить».',  # исходное и ответ
                         'Решение владельца: «В план». Берём в этап 22',
                         'Решение владельца: «Позже».', 'Решение владельца: «Закрыто». Сделано в 0.20']
    root = [x for x in rider.get('/v1/club/messages').json() if x['id'] == msg['id']][0]
    assert root['review']['status'] == 'closed'  # участник видит решение и в ленте
    # ссылка на задачу — только вручную и только на github.com; сервер задач не создаёт
    bad = owner.post(f"/v1/club/reviews/{item['id']}/status", {'status': 'plan', 'issue_url': 'http://evil.example/x'})
    assert bad.status_code == 422
    ok = owner.post(f"/v1/club/reviews/{item['id']}/status",
                    {'status': 'plan', 'note': '', 'issue_url': 'https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/999'})
    assert ok.json()['issue_url'].endswith('/issues/999')
    assert owner.get('/v1/club/reviews?status=plan').json()[0]['id'] == item['id']
    # решение владельца нельзя добавить в очередь
    dec = [x for x in thread if x['kind'] == 'decision'][0]
    assert owner.post(f"/v1/club/messages/{dec['id']}/review").json()['code'] == 'decision_not_reviewable'


def test_unread_and_read_cursor(api):
    owner = api('owner')
    a, b = joined(api, owner, 'askar'), joined(api, owner, 'steppe')
    a.post('/v1/club/read', {'up_to': 10**9})
    before = a.get('/v1/club').json()
    assert before['unread'] == 0
    m = say(b, 'Новое сообщение').json()
    after = a.get('/v1/club').json()
    assert after['unread'] == 1 and after['last_id'] == m['id']
    assert a.post('/v1/club/read', {'up_to': m['id']}).json()['unread'] == 0
    # курсор дозагрузки
    assert [x['id'] for x in a.get(f"/v1/club/messages?after={m['id'] - 1}").json()] == [m['id']]


def test_join_attempts_limited_b024(api, monkeypatch):
    """B-024: после лимита неудачных вводов за час — 429 даже для верного кода; другой аккаунт не затронут."""
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), 'club_join_fail_limit', 3)
    owner, u, other = api('owner'), api('garage1'), api('garage2')
    good = invite(owner, 'перебор')['code']
    left = [u.post('/v1/club/join', {'code': f'NMC-AAAA-AAA{i}'}).json()['details']['attempts_left'] for i in range(2, 5)]
    assert left == [2, 1, 0]
    r = u.post('/v1/club/join', {'code': good})
    assert r.status_code == 429 and r.json()['code'] == 'invite_attempts_exceeded'
    assert other.post('/v1/club/join', {'code': good}).json()['member'] is True
