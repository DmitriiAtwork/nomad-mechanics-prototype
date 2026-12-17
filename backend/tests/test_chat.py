"""Этап 19 (#27): чат по сделке и уведомления внутри приложения — доступ по участию, порядок, идемпотентность,
отметки прочтения, курсоры дозагрузки, архив сделки, события SOS для второй стороны."""
import uuid

from .test_sos_flow import act, new_sos, offer, pick, svc


def kinds(user, after=0):
    return [(n['kind'], n['data'].get('status')) for n in user.get(f'/v1/notifications?after={after}').json()['items']]


def cursor(user):
    return user.get('/v1/notifications?limit=1').json()['cursor']


def assigned_deal(api):
    """Ильяс (райдер) выбирает Аскара; Руслан тоже предлагал цену, но не выбран."""
    il, ask, rus = api('ilya'), api('askar'), api('ruslan')
    c_il, c_ask, c_rus = cursor(il), cursor(ask), cursor(rus)
    sos = new_sos(il, ['mobile'])
    s = sos['services'][0]['id']
    o = offer(ask, s)
    offer(rus, s, price=950_000)
    deal = svc(pick(il, s, o['id']), 'mobile')['assignment']['deal_id']
    return il, ask, rus, s, deal, (c_il, c_ask, c_rus)


def test_conversation_access_only_for_deal_participants(api):
    il, ask, rus, s, deal, _ = assigned_deal(api)
    c = il.get(f'/v1/deals/{deal}/conversation')
    assert c.status_code == 200, c.text
    cid = c.json()['id']
    assert c.json()['my_role'] == 'requester' and c.json()['open'] is True and c.json()['deal']['sos_number'].startswith('SOS-')
    assert [p['name'] for p in c.json()['participants']] == ['Аскар — выездной механик'] or c.json()['participants'][0]['role'] == 'executor'
    assert ask.get(f'/v1/conversations/{cid}').json()['my_role'] == 'executor'
    assert any(x['id'] == cid for x in ask.get('/v1/conversations').json())
    # третий аккаунт (предлагал цену, не выбран): список, диалог, сообщения, прочтение, отправка — недоступны (как несуществующие)
    assert all(x['id'] != cid for x in rus.get('/v1/conversations').json())
    assert rus.get(f'/v1/conversations/{cid}').status_code == 404
    assert rus.get(f'/v1/conversations/{cid}/messages').status_code == 404
    assert rus.post(f'/v1/conversations/{cid}/read', json={'up_to': 1}).status_code == 404
    r = rus.post(f'/v1/conversations/{cid}/messages', json={'client_msg_id': str(uuid.uuid4()), 'text': 'Я тоже тут'})
    assert r.status_code == 404 and r.json()['code'] == 'not_found'
    assert rus.get(f'/v1/deals/{deal}/conversation').status_code == 404
    assert rus.get(f'/v1/conversations/{uuid.uuid4()}').status_code == 404


def test_messages_order_idempotency_cursor_and_read_marks(api):
    il, ask, rus, s, deal, (c_il, c_ask, _) = assigned_deal(api)
    cid = il.get(f'/v1/deals/{deal}/conversation').json()['id']
    send = lambda u, text, mid=None: u.post(f'/v1/conversations/{cid}/messages',  # noqa: E731
                                           json={'client_msg_id': mid or str(uuid.uuid4()), 'text': text})
    mid = str(uuid.uuid4())
    a = send(il, 'Цепь слетела, стою у заправки', mid)
    assert a.status_code == 201 and a.json()['mine'] is True and a.json()['replayed'] is False
    # повтор после обрыва: тот же client_msg_id и текст — то же сообщение, без дубля
    a2 = send(il, 'Цепь слетела, стою у заправки', mid)
    assert a2.status_code in (200, 201) and a2.json()['id'] == a.json()['id'] and a2.json()['replayed'] is True
    assert send(il, 'другой текст', mid).json()['code'] == 'message_id_reused'
    b = send(ask, 'Выезжаю, буду через 20 минут')
    c = send(il, 'Жду')
    msgs = il.get(f'/v1/conversations/{cid}/messages').json()
    assert [m['text'] for m in msgs] == ['Цепь слетела, стою у заправки', 'Выезжаю, буду через 20 минут', 'Жду']
    assert [m['id'] for m in msgs] == sorted(m['id'] for m in msgs)
    assert [m['mine'] for m in ask.get(f'/v1/conversations/{cid}/messages').json()] == [False, True, False]
    # курсоры: новые после id и история до id
    assert [m['text'] for m in ask.get(f'/v1/conversations/{cid}/messages?after={b.json()["id"]}').json()] == ['Жду']
    assert [m['text'] for m in ask.get(f'/v1/conversations/{cid}/messages?before={c.json()["id"]}&limit=1').json()] == \
        ['Выезжаю, буду через 20 минут']
    # непрочитанные: отправка своего сообщения отмечает прочитанным всё до него (как в мессенджерах),
    # поэтому у механика 1 непрочитанное («Жду»), у райдера 0
    conv_ask = ask.get(f'/v1/conversations/{cid}').json()
    assert conv_ask['unread'] == 1 and conv_ask['last_message']['text'] == 'Жду'
    assert il.get(f'/v1/conversations/{cid}').json()['unread'] == 0   # своё последнее сообщение прочитано
    # уведомления о сообщениях — только второй стороне
    n_ask = ask.get(f'/v1/notifications?after={c_ask}').json()
    msg_n = [n for n in n_ask['items'] if n['kind'] == 'message']
    assert [n['data']['preview'] for n in msg_n] == ['Цепь слетела, стою у заправки', 'Жду']
    assert [bool(n['read_at']) for n in msg_n] == [True, False]   # на первое механик ответил — прочитано
    assert all(n['data']['conversation_id'] == cid for n in msg_n) and n_ask['unread_messages'] >= 1
    assert not [n for n in il.get(f'/v1/notifications?after={c_il}').json()['items']
                if n['kind'] == 'message' and n['data']['preview'] == 'Жду']
    # отметка прочтения: только вперёд, не дальше последнего; гасит уведомления о прочитанных сообщениях
    r = ask.post(f'/v1/conversations/{cid}/read', json={'up_to': a.json()['id']})
    assert r.json()['unread'] == 1 and r.json()['last_read_id'] == b.json()['id']
    assert ask.post(f'/v1/conversations/{cid}/read', json={'up_to': 0}).json()['unread'] == 1   # назад не откатывается
    r = ask.post(f'/v1/conversations/{cid}/read', json={'up_to': 10**12}).json()
    assert r['last_read_id'] == c.json()['id'] and r['unread'] == 0
    items = ask.get(f'/v1/notifications?after={c_ask}').json()['items']
    assert all(n['read_at'] for n in items if n['kind'] == 'message' and n['data']['conversation_id'] == cid)


def test_validation_attachments_and_archived_deal(api):
    il, ask, rus, s, deal, (_, c_ask, _) = assigned_deal(api)
    cid = il.get(f'/v1/deals/{deal}/conversation').json()['id']
    url = f'/v1/conversations/{cid}/messages'
    assert il.post(url, json={'client_msg_id': str(uuid.uuid4()), 'text': ''}).status_code == 422
    assert il.post(url, json={'client_msg_id': str(uuid.uuid4()), 'text': '   '}).json()['code'] == 'empty_message'
    assert il.post(url, json={'client_msg_id': str(uuid.uuid4()), 'text': 'x' * 2001}).status_code == 422
    att = [{'kind': 'image', 'object_key': 'chat/1.jpg', 'mime': 'image/jpeg', 'bytes': 1000}]
    r = il.post(url, json={'client_msg_id': str(uuid.uuid4()), 'text': 'фото', 'attachments': att})
    assert r.status_code == 409 and r.json()['code'] == 'attachments_not_enabled'
    assert il.post(url, json={'client_msg_id': str(uuid.uuid4()), 'text': 'до замены'}).status_code == 201
    # замена исполнителя: сделка в архиве — переписка только для чтения у обоих; снятый исполнитель уведомлён
    assert il.post(f'/v1/services/{s}/replace').status_code == 200
    conv = ask.get(f'/v1/conversations/{cid}').json()
    assert conv['open'] is False and conv['deal']['archived'] is True
    r = ask.post(url, json={'client_msg_id': str(uuid.uuid4()), 'text': 'после замены'})
    assert r.status_code == 409 and r.json()['code'] == 'conversation_closed'
    assert [m['text'] for m in il.get(url).json()] == ['до замены']
    assert ('unassigned', None) in kinds(ask, c_ask)


def test_sos_events_notify_the_other_side_and_survive_restart(api):
    il, ask, rus, s, deal, (c_il, c_ask, c_rus) = assigned_deal(api)
    act(ask, s, 'depart')
    act(ask, s, 'arrive')
    # райдер: предложения обоих механиков, выезд, прибытие; своих действий (выбор) в уведомлениях нет
    k_il = kinds(il, c_il)
    assert k_il.count(('offer', None)) == 2 and ('status', 'on_way') in k_il and ('status', 'arrived') in k_il
    assert not [k for k in k_il if k[0] == 'assigned']
    # механик: «вас выбрали»; своих смен статуса не получает
    k_ask = kinds(ask, c_ask)
    assert ('assigned', None) in k_ask and ('status', 'on_way') not in k_ask
    # не выбранный механик о чужой сделке ничего не получает
    assert not [k for k in kinds(rus, c_rus) if k[0] in ('status', 'assigned')]
    # «перезапуск»: новое чтение с курсора, данные уведомления ведут к заявке и сделке
    items = il.get(f'/v1/notifications?after={c_il}').json()['items']
    arrived = next(n for n in items if n['data'].get('status') == 'arrived')
    assert arrived['data']['service_id'] == s and arrived['data']['deal_id'] == deal and arrived['data']['sos_number'].startswith('SOS-')
    assert [n['id'] for n in items] == sorted(n['id'] for n in items)
    # отметить прочитанными до курсора
    top = items[-1]['id']
    out = il.post('/v1/notifications/read', json={'up_to': top}).json()
    assert all(n['read_at'] for n in il.get(f'/v1/notifications?after={c_il}').json()['items'] if n['id'] <= top)
    assert out['unread'] == 0 or out['unread'] < len(items)
    assert il.post('/v1/notifications/read', json={}).json()['code'] == 'nothing_to_mark'
    # чужие уведомления не отмечаются
    other = ask.get(f'/v1/notifications?after={c_ask}').json()['items'][0]['id']
    il.post('/v1/notifications/read', json={'ids': [other]})
    assert next(n for n in ask.get(f'/v1/notifications?after={c_ask}').json()['items'] if n['id'] == other)['read_at'] is None


def test_quote_request_has_conversation(api, ids):
    il, steppe = api('ilya'), api('steppe')
    r = il.post('/v1/quotes', json={'mechanic_id': ids['steppe'], 'services': ['diagnostics'], 'comment': 'Стук в двигателе'})
    assert r.status_code == 201, r.text
    deal = next(d for d in il.get('/v1/deals').json() if d['quote_request_id'] == r.json()['id'])
    c = steppe.get(f"/v1/deals/{deal['id']}/conversation")
    assert c.status_code == 200 and c.json()['deal']['deal_type'] == 'quote' and c.json()['my_role'] == 'executor'


def test_notification_role_is_participation_not_active_role(api):
    """QA #27 р.1: аккаунт с ролями RIDER и MECHANIC. Роль для перехода — участие получателя в заявке/сделке,
    вычисляется сервером при чтении (и для ранее сохранённых уведомлений), а не выбранная в приложении роль."""
    ask, rus, il = api('askar'), api('ruslan'), api('ilya')
    c_ask = cursor(ask)
    # Аскар — заказчик своей заявки (машина без ТС), Руслан — исполнитель
    r = ask.post('/v1/sos', json={'vehicle_id': None, 'problem': 'chain', 'description': 'Своя поломка механика',
                                  'point': {'lat': 43.238, 'lon': 76.945}, 'landmark': 'Тест', 'services': ['mobile']})
    assert r.status_code == 201, r.text
    s_own = r.json()['services'][0]['id']
    o = offer(rus, s_own)
    pick(ask, s_own, o['id'])
    act(rus, s_own, 'depart')
    act(rus, s_own, 'arrive')
    # и одновременно Аскар — исполнитель в заявке Ильи
    s_job = new_sos(il, ['mobile'])['services'][0]['id']
    o2 = offer(ask, s_job)
    pick(il, s_job, o2['id'])
    items = ask.get(f'/v1/notifications?after={c_ask}&limit=200').json()['items']
    mine = [(n['kind'], n['data'].get('status'), n['role']) for n in items if n['data'].get('service_id') == s_own]
    assert ('offer', None, 'requester') in mine and ('status', 'arrived', 'requester') in mine, mine
    job = [(n['kind'], n['role']) for n in items if n['data'].get('service_id') == s_job]
    assert ('assigned', 'executor') in job, job
    assert all(n['conversation_id'] for n in items if n['kind'] in ('assigned', 'status'))
    # сообщение: роль в сделке и диалог
    conv = next(n['conversation_id'] for n in items if n['kind'] == 'assigned')
    il.post(f'/v1/conversations/{conv}/messages', json={'client_msg_id': str(uuid.uuid4()), 'text': 'Жду'})
    m = [n for n in ask.get(f'/v1/notifications?after={c_ask}&limit=200').json()['items'] if n['kind'] == 'message'][-1]
    assert m['role'] == 'executor' and m['conversation_id'] == conv
