"""Сквозной серверный сценарий: SOS → предложение → явный выбор → статусы → сметы → заказ-наряд;
идемпотентность, недопустимые переходы, права к сделке, D-037, история замен, R-DEAL для запроса стоимости."""
import uuid

from .conftest import ALMATY

LINES_V1 = [{'kind': 'work', 'title': 'Диагностика', 'qty': 1, 'unit_price': 500_000},
            {'kind': 'part', 'title': 'Цепь', 'qty': 1, 'unit_price': 1_250_000}]          # 17 500 ₸
LINES_V2 = LINES_V1 + [{'kind': 'part', 'title': 'Звезда ведущая', 'qty': 1, 'unit_price': 300_000}]


def svc(sos: dict, kind: str, live=True) -> dict:
    return [s for s in sos['services'] if s['kind'] == kind and (not live or s['cancelled_at'] is None)][-1]


def new_sos(rider, kinds, vehicle=0):
    v = rider.get('/v1/me/vehicles').json()[vehicle]['id']
    r = rider.post('/v1/sos', json={'vehicle_id': v, 'problem': 'chain', 'description': 'Цепь слетела',
                                    'point': ALMATY, 'landmark': 'Трасса A-2, 34 км', 'services': kinds})
    assert r.status_code == 201, r.text
    return r.json()


def offer(mech, service_id, price=900_000, eta=20):
    r = mech.post(f'/v1/services/{service_id}/offers', json={'price': price, 'eta_min': eta})
    assert r.status_code == 201, r.text
    return r.json()


def pick(rider, service_id, offer_id):
    r = rider.post(f'/v1/services/{service_id}/pick', json={'offer_id': offer_id})
    assert r.status_code == 200, r.text
    return r.json()


def act(mech, service_id, action, code=200):
    r = mech.post(f'/v1/services/{service_id}/actions', json={'action': action})
    assert r.status_code == code, r.text
    return r.json()


def test_mobile_end_to_end_with_estimates_and_work_order(api, ids):
    il, ask, rus = api('ilya'), api('askar'), api('ruslan')
    sos = new_sos(il, ['mobile'])
    assert sos['number'].startswith('SOS-') and sos['services'][0]['status'] == 'searching'
    s = sos['services'][0]['id']
    # лента: без имени и телефона заказчика, точка огрублена
    feed = ask.get('/v1/mechanic/feed').json()
    item = next(x for x in feed if x['service_id'] == s)
    assert item['approx_point'] == {'lat': 43.24, 'lon': 76.94} or item['approx_point'] == {'lat': 43.24, 'lon': 76.95}
    assert 'requester_id' not in item and item['vehicle'] and 'vin' not in item['vehicle']
    # предложение: повтор с тем же ключом — без дубля; без ключа — 409
    key = str(uuid.uuid4())
    o1 = ask.post(f'/v1/services/{s}/offers', json={'price': 900_000, 'eta_min': 20}, key=key)
    o1b = ask.post(f'/v1/services/{s}/offers', json={'price': 900_000, 'eta_min': 20}, key=key)
    assert o1.status_code == 201 and o1b.status_code == 201 and o1b.headers.get('Idempotent-Replayed') == 'true'
    assert o1.json()['id'] == o1b.json()['id']
    assert ask.post(f'/v1/services/{s}/offers', json={'price': 1, 'eta_min': 5}, key=key).json()['code'] == \
        'idempotency_key_reused'
    assert ask.post(f'/v1/services/{s}/offers', json={'price': 800_000, 'eta_min': 20}).json()['code'] == 'offer_exists'
    o2 = offer(rus, s, 1_100_000, 30)
    view = il.get(f"/v1/sos/{sos['id']}").json()
    assert len(view['services'][0]['offers']) == 2 and view['services'][0]['status'] == 'offers'
    # явный выбор заказчиком; повтор выбора не создаёт второе назначение
    k = str(uuid.uuid4())
    p1 = il.post(f'/v1/services/{s}/pick', json={'offer_id': o1.json()['id']}, key=k)
    p2 = il.post(f'/v1/services/{s}/pick', json={'offer_id': o1.json()['id']}, key=k)
    assert p1.status_code == 200 and p2.headers.get('Idempotent-Replayed') == 'true'
    assert il.post(f'/v1/services/{s}/pick', json={'offer_id': o2['id']}).json()['code'] == 'invalid_transition'
    sv = svc(p1.json(), 'mobile')
    assert sv['status'] == 'assigned' and sv['assignment']['executor_id'] == ids['askar'] and len(sv['history']) == 1
    deal = sv['assignment']['deal_id']
    # не назначенный исполнитель и заказчик не могут менять статусы исполнителя
    assert rus.post(f'/v1/services/{s}/actions', json={'action': 'depart'}).status_code == 404
    assert il.post(f'/v1/services/{s}/actions', json={'action': 'depart'}).json()['code'] in ('mechanic_not_verified',)
    # недопустимый переход: ремонт до согласованной сметы
    r = ask.post(f'/v1/services/{s}/actions', json={'action': 'start'})
    assert r.status_code == 409 and r.json()['code'] == 'invalid_transition' and r.json()['details']['status'] == 'assigned'
    assert ask.post(f'/v1/services/{s}/actions', json={'action': 'receive'}).json()['code'] == 'invalid_action'
    act(ask, s, 'depart')
    act(ask, s, 'arrive')
    # смета v1 → согласование → заказ-наряд
    r = ask.post(f'/v1/deals/{deal}/estimates', json={'lines': LINES_V1})
    assert r.status_code == 201, r.text
    t = r.json()['estimates'][0]['totals']
    assert t['base']['amount'] == 1_750_000 and t['total_for_rider']['amount'] == 1_837_500
    assert t['commission']['amount'] == 175_000 and t['payout']['amount'] == 1_575_000 and t['base']['currency'] == 'KZT'
    assert il.post(f'/v1/deals/{deal}/estimates', json={'lines': LINES_V1}).json()['code'] == 'executor_only'
    assert ask.post(f'/v1/deals/{deal}/approve', json={'version': 1}).json()['code'] == 'requester_only'
    d = il.post(f'/v1/deals/{deal}/approve', json={'version': 1}).json()
    wo = d['work_order']
    assert d['status'] == 'approved' and wo['number'] == f"WO-{sos['number'][4:]}-S1" and wo['base_version'] == 1
    # новая версия после согласования требует нового согласия; заказ-наряд тот же
    d = ask.post(f'/v1/deals/{deal}/estimates', json={'lines': LINES_V2}).json()
    assert d['status'] == 'estimate' and len(d['estimates']) == 2 and d['work_order']['id'] == wo['id']
    assert ask.post(f'/v1/services/{s}/actions', json={'action': 'start'}).status_code == 409
    assert il.post(f'/v1/deals/{deal}/approve', json={'version': 1}).json()['code'] == 'estimate_outdated'
    d = il.post(f'/v1/deals/{deal}/approve', json={'version': 2}).json()
    assert d['status'] == 'approved' and d['work_order']['id'] == wo['id']
    act(ask, s, 'start')
    act(ask, s, 'complete')
    r = il.post(f'/v1/services/{s}/confirm')
    assert r.status_code == 200 and svc(r.json(), 'mobile')['status'] == 'confirmed'
    kinds = [e['kind'] for e in il.get(f'/v1/deals/{deal}').json()['events']]
    for k in ('picked', 'estimate_sent', 'work_order_created', 'estimate_approved'):
        assert k in kinds
    # время — UTC ISO 8601
    assert d['estimates'][0]['created_at'].endswith('Z') or d['estimates'][0]['created_at'].endswith('+00:00')


def test_deal_isolation(api, ids):
    il, ask, rus, da = api('ilya'), api('askar'), api('ruslan'), api('dana')
    sos = new_sos(il, ['mobile'])
    s = sos['services'][0]['id']
    o = offer(ask, s)
    deal = svc(pick(il, s, o['id']), 'mobile')['assignment']['deal_id']
    for other in (rus, da):
        assert other.get(f'/v1/deals/{deal}').status_code == 404
        assert other.get(f"/v1/sos/{sos['id']}").status_code == 404
        assert other.post(f'/v1/deals/{deal}/approve', json={'version': 1}).status_code == 404
        assert deal not in [x['id'] for x in other.get('/v1/deals').json()]
    # исполнитель видит заявку, но без VIN/госномера и без чужих предложений
    v = ask.get(f"/v1/sos/{sos['id']}").json()
    assert v['vehicle'] and 'vin' not in v['vehicle'] and 'plate' not in v['vehicle']
    assert v['services'][0]['offers'] is None
    assert ask.get(f'/v1/deals/{deal}').status_code == 200


def tow_workshop(api):
    il, st, al = api('ilya'), api('steppe'), api('alatau')
    sos = new_sos(il, ['workshop', 'tow'])
    ws, tw = svc(sos, 'workshop')['id'], svc(sos, 'tow')['id']
    assert svc(sos, 'tow')['dest_service_id'] == ws and svc(sos, 'tow')['status'] == 'waiting'
    # как в прототипе: до выбора мастерской эвакуатор ждёт — в ленте его нет, предложить нельзя
    assert tw not in [x['service_id'] for x in al.get('/v1/mechanic/feed').json()]
    assert al.post(f'/v1/services/{tw}/offers', json={'price': 1, 'eta_min': 1}).json()['code'] == 'service_not_open'
    view = pick(il, ws, offer(st, ws)['id'])
    assert svc(view, 'tow')['status'] == 'searching'
    pick(il, tw, offer(al, tw, 2_100_000, 40)['id'])
    return sos, ws, tw


def test_d037_cancel_tow_keeps_workshop_and_blocks_until_delivery(api, ids):
    il, st, nt = api('ilya'), api('steppe'), api('nurtow')
    sos, ws, tw = tow_workshop(api)
    r = st.post(f'/v1/services/{ws}/actions', json={'action': 'receive'})
    assert r.status_code == 409 and r.json()['code'] == 'tow_not_delivered'
    # отмена эвакуатора до выезда: мастерская сохранена, приём закрыт
    view = il.post(f'/v1/services/{tw}/cancel').json()
    assert svc(view, 'workshop')['status'] == 'assigned' and svc(view, 'workshop')['assignment']['executor_id'] == ids['steppe']
    assert svc(view, 'tow', live=False)['status'] == 'cancelled'
    assert svc(view, 'workshop')['receive_blocked_reason'] == 'tow_cancelled'
    assert st.post(f'/v1/services/{ws}/actions', json={'action': 'receive'}).json()['code'] == 'tow_cancelled'
    # повторный подбор: новая услуга эвакуатора в ту же мастерскую; назначение без доставки не открывает приём
    view = il.post(f"/v1/sos/{sos['id']}/tow-again").json()
    tw2 = svc(view, 'tow')['id']
    assert tw2 != tw and svc(view, 'tow')['dest_service_id'] == ws and svc(view, 'tow')['status'] == 'searching'
    assert il.post(f"/v1/sos/{sos['id']}/tow-again").json()['code'] == 'tow_not_cancelled'
    pick(il, tw2, offer(nt, tw2, 1_900_000, 30)['id'])
    assert st.post(f'/v1/services/{ws}/actions', json={'action': 'receive'}).json()['code'] == 'tow_not_delivered'
    act(nt, tw2, 'depart')
    act(nt, tw2, 'load')
    assert st.post(f'/v1/services/{ws}/actions', json={'action': 'receive'}).json()['code'] == 'tow_not_delivered'
    act(nt, tw2, 'deliver')
    r = act(st, ws, 'receive')  # положительный контроль: после «Доставлен» действующим эвакуатором
    assert svc(r, 'workshop')['status'] == 'received'


def test_d037_workshop_cancel_blocked_while_tow_active(api):
    il = api('ilya')
    sos, ws, tw = tow_workshop(api)
    r = il.post(f'/v1/services/{ws}/cancel')
    assert r.status_code == 409 and r.json()['code'] == 'tow_depends'


def test_workshop_cancel_takes_waiting_tow_along(api):
    """Прототип: отмена мастерской до выбора отменяет и ожидающий эвакуатор до неё."""
    il = api('ilya')
    sos = new_sos(il, ['workshop', 'tow'])
    view = il.post(f"/v1/services/{svc(sos, 'workshop')['id']}/cancel").json()
    assert [s['status'] for s in view['services']] == ['cancelled', 'cancelled']


def test_d037_replace_tow_keeps_history_and_blocks(api, ids):
    il, st, al, nt = api('ilya'), api('steppe'), api('alatau'), api('nurtow')
    sos, ws, tw = tow_workshop(api)
    act(al, tw, 'depart')
    view = il.post(f'/v1/services/{tw}/replace').json()
    t = svc(view, 'tow')
    assert t['status'] == 'searching' and t['assignment'] is None
    assert [h['end_reason'] for h in t['history']] == ['replaced'] and t['history'][0]['executor_id'] == ids['alatau']
    old_deal = t['history'][0]['deal_id']
    assert il.get(f'/v1/deals/{old_deal}').json()['archive_reason'] == 'replaced'
    assert al.post(f'/v1/services/{tw}/actions', json={'action': 'load'}).status_code == 404  # снят с услуги
    assert st.post(f'/v1/services/{ws}/actions', json={'action': 'receive'}).json()['code'] == 'tow_not_delivered'
    pick(il, tw, offer(nt, tw, 1_900_000, 30)['id'])
    t = svc(il.get(f"/v1/sos/{sos['id']}").json(), 'tow')
    assert len(t['history']) == 2 and t['assignment']['executor_id'] == ids['nurtow']
    assert st.post(f'/v1/services/{ws}/actions', json={'action': 'receive'}).json()['code'] == 'tow_not_delivered'
    for a in ('depart', 'load', 'deliver'):
        act(nt, tw, a)
    act(st, ws, 'receive')
    # прежний исполнитель видит архивную сделку, но не может её менять
    assert al.get(f'/v1/deals/{old_deal}').status_code == 200


def test_quote_request_is_a_deal(api, ids):
    il, ask, rus = api('ilya'), api('askar'), api('ruslan')
    q = il.post('/v1/quotes', json={'mechanic_id': ids['askar'], 'services': ['to_oil']}).json()
    assert q['number'].startswith('RQ-') and q['status'] == 'sent'
    assert rus.get(f"/v1/quotes/{q['id']}").status_code == 404
    assert rus.post(f"/v1/quotes/{q['id']}/price", json={'price': 1_200_000}).status_code == 404
    q = ask.post(f"/v1/quotes/{q['id']}/price", json={'price': 1_200_000}).json()
    assert q['status'] == 'quoted' and q['quote_price'] == {'amount': 1_200_000, 'currency': 'KZT'}
    assert il.post(f"/v1/quotes/{q['id']}/withdraw").json()['code'] == 'invalid_transition'
    d = ask.post(f"/v1/deals/{q['deal_id']}/estimates", json={'lines': LINES_V1}).json()
    assert d['type'] == 'quote' and d['status'] == 'estimate'
    d = il.post(f"/v1/deals/{q['deal_id']}/approve", json={'version': 1}).json()
    assert d['work_order']['number'] == f"WO-{q['number']}"
    assert ask.post(f"/v1/quotes/{q['id']}/actions", json={'action': 'start'}).json()['status'] == 'in_work'


def test_tow_has_no_repair_estimate_and_cancelled_service_is_closed(api):
    il, al, nt = api('ilya'), api('alatau'), api('nurtow')
    sos = new_sos(il, ['tow'])
    tw = sos['services'][0]['id']
    deal = svc(pick(il, tw, offer(al, tw)['id']), 'tow')['assignment']['deal_id']
    assert al.post(f'/v1/deals/{deal}/estimates', json={'lines': LINES_V1}).json()['code'] == 'no_repair_estimate'
    il.post(f'/v1/services/{tw}/cancel')
    assert nt.post(f'/v1/services/{tw}/offers', json={'price': 1, 'eta_min': 1}).json()['code'] == 'service_not_open'
    assert al.post(f'/v1/deals/{deal}/estimates', json={'lines': LINES_V1}).json()['code'] == 'deal_archived'


def test_withdraw_replace_to_searching_and_no_cancel_during_work(api, ids):
    il, ask, rus = api('ilya'), api('askar'), api('ruslan')
    sos = new_sos(il, ['mobile'])
    s = sos['services'][0]['id']
    o_r = offer(rus, s)
    assert rus.post(f"/v1/offers/{o_r['id']}/withdraw").json()['status'] == 'withdrawn'
    assert rus.post(f"/v1/offers/{o_r['id']}/withdraw").json()['code'] == 'invalid_transition'
    assert ask.post(f"/v1/offers/{o_r['id']}/withdraw").status_code == 404
    o = offer(ask, s)
    assert il.post(f'/v1/services/{s}/pick', json={'offer_id': o_r['id']}).json()['code'] == 'offer_not_available'
    pick(il, s, o['id'])
    view = il.post(f'/v1/services/{s}/replace').json()
    assert svc(view, 'mobile')['status'] == 'searching'  # других активных предложений нет
    o2 = offer(rus, s)
    deal = svc(pick(il, s, o2['id']), 'mobile')['assignment']['deal_id']
    for a in ('depart', 'arrive'):
        act(rus, s, a)
    rus.post(f'/v1/deals/{deal}/estimates', json={'lines': LINES_V1})
    il.post(f'/v1/deals/{deal}/approve', json={'version': 1})
    act(rus, s, 'start')
    r = il.post(f'/v1/services/{s}/cancel')
    assert r.status_code == 409 and r.json()['code'] == 'invalid_transition'
    assert il.post(f'/v1/services/{s}/replace').json()['code'] == 'invalid_transition'


def test_concurrent_pick_is_single_assignment(api, ids):
    """Два одновременных выбора: ограничение БД оставляет одно действующее назначение, второй получает 409."""
    import threading
    il, ask, rus = api('ilya'), api('askar'), api('ruslan')
    sos = new_sos(il, ['mobile'])
    s = sos['services'][0]['id']
    o1, o2 = offer(ask, s), offer(rus, s)
    res = []
    ts = [threading.Thread(target=lambda o=o: res.append(il.post(f'/v1/services/{s}/pick', json={'offer_id': o['id']})))
          for o in (o1, o2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    codes = sorted(r.status_code for r in res)
    assert codes[0] == 200 and codes[1] == 409, [r.text for r in res]
    view = il.get(f"/v1/sos/{sos['id']}").json()
    assert len(svc(view, 'mobile')['history']) == 1


# ---------- Раунд 2 (QA ChatGPT): матрица отмены и замены как в принятом прототипе (dev/sosx.js, svcCan) ----------
def mobile_to(api, upto):
    """Выездной механик Askar доведён до статуса upto ∈ arrived | estimate | approved."""
    il, ask = api('ilya'), api('askar')
    sos = new_sos(il, ['mobile'])
    s = sos['services'][0]['id']
    deal = svc(pick(il, s, offer(ask, s)['id']), 'mobile')['assignment']['deal_id']
    act(ask, s, 'depart')
    act(ask, s, 'arrive')
    if upto in ('estimate', 'approved'):
        ask.post(f'/v1/deals/{deal}/estimates', json={'lines': LINES_V1})
    if upto == 'approved':
        il.post(f'/v1/deals/{deal}/approve', json={'version': 1})
    return sos, s, deal


def test_replace_mobile_after_arrive_keeps_history_and_isolates_old_deal(api, ids):
    il, ask, rus = api('ilya'), api('askar'), api('ruslan')
    sos, s, old = mobile_to(api, 'arrived')
    r = il.post(f'/v1/services/{s}/replace')
    assert r.status_code == 200, r.text
    v = svc(r.json(), 'mobile')
    assert v['status'] == 'searching' and v['assignment'] is None
    assert [(h['executor_id'], h['end_reason']) for h in v['history']] == [(ids['askar'], 'replaced')]
    assert il.get(f'/v1/deals/{old}').json()['archive_reason'] == 'replaced'
    assert ask.post(f'/v1/services/{s}/actions', json={'action': 'start'}).status_code == 404  # снят с услуги
    assert ask.post(f'/v1/deals/{old}/estimates', json={'lines': LINES_V1}).json()['code'] == 'deal_archived'
    new = svc(pick(il, s, offer(rus, s)['id']), 'mobile')['assignment']['deal_id']
    assert new != old and rus.get(f'/v1/deals/{old}').status_code == 404  # новый исполнитель не видит прежнюю сделку
    assert il.get(f'/v1/deals/{new}').json()['estimates'] == []


def test_replace_mobile_with_estimate_but_not_after_approval(api):
    il = api('ilya')
    _, s, _ = mobile_to(api, 'estimate')
    assert il.post(f'/v1/services/{s}/replace').status_code == 200
    _, s2, _ = mobile_to(api, 'approved')
    r = il.post(f'/v1/services/{s2}/replace')
    assert r.status_code == 409 and r.json()['details']['status'] == 'approved'


def test_cancel_mobile_after_approved_estimate_before_start(api):
    il, ask = api('ilya'), api('askar')
    sos, s, deal = mobile_to(api, 'approved')
    r = il.post(f'/v1/services/{s}/cancel')
    assert r.status_code == 200, r.text
    assert svc(r.json(), 'mobile', live=False)['status'] == 'cancelled'
    d = il.get(f'/v1/deals/{deal}').json()
    assert d['archive_reason'] == 'cancelled' and d['work_order'] is not None  # история и наряд сохранены
    assert ask.post(f'/v1/services/{s}/actions', json={'action': 'start'}).status_code == 404


def test_workshop_cancel_and_replace_after_receive(api, ids):
    """Мастерская без эвакуатора (мотоцикл привёз заказчик): замена после приёма и отмена после согласования."""
    il, st = api('ilya'), api('steppe')
    sos = new_sos(il, ['workshop'])
    ws = sos['services'][0]['id']
    pick(il, ws, offer(st, ws)['id'])
    act(st, ws, 'receive')
    assert il.post(f'/v1/services/{ws}/replace').status_code == 200
    sos = new_sos(il, ['workshop'])
    ws = sos['services'][0]['id']
    deal = svc(pick(il, ws, offer(st, ws)['id']), 'workshop')['assignment']['deal_id']
    act(st, ws, 'receive')
    st.post(f'/v1/deals/{deal}/estimates', json={'lines': LINES_V1})
    il.post(f'/v1/deals/{deal}/approve', json={'version': 1})
    assert il.post(f'/v1/services/{ws}/cancel').status_code == 200


def test_tow_cannot_be_cancelled_after_loading(api):
    il, al = api('ilya'), api('alatau')
    sos = new_sos(il, ['tow'])
    tw = sos['services'][0]['id']
    pick(il, tw, offer(al, tw)['id'])
    act(al, tw, 'depart')
    act(al, tw, 'load')
    for cmd in ('cancel', 'replace'):
        r = il.post(f'/v1/services/{tw}/{cmd}')
        assert r.status_code == 409 and r.json()['details']['status'] == 'picked_up'


def test_rating_only_after_confirmed_order_by_requester(api, ids):
    """#29 (экран 20): оценка — только заказчик, только после подтверждения, одна на сделку; публичная карточка."""
    il, ask = api('ilya'), api('askar')
    before = api('dana').get(f"/v1/mechanics/{ids['askar']}").json().get('rating')
    s = new_sos(il, ['mobile'])['services'][0]['id']
    o = offer(ask, s)
    deal = svc(pick(il, s, o['id']), 'mobile')['assignment']['deal_id']
    r = il.post(f'/v1/deals/{deal}/rating', json={'stars': 5})
    assert r.status_code == 409 and r.json()['code'] == 'rating_not_allowed'
    act(ask, s, 'depart'); act(ask, s, 'arrive')
    assert ask.post(f'/v1/deals/{deal}/estimates', json={'lines': [{'kind': 'work', 'title': 'Цепь', 'qty': 1, 'unit_price': 500000}]}).status_code == 201
    assert il.post(f'/v1/deals/{deal}/approve', json={'version': 1}).status_code == 200
    act(ask, s, 'start'); act(ask, s, 'complete')
    assert il.post(f'/v1/deals/{deal}/rating', json={'stars': 5}).status_code == 409      # done, ещё не подтверждено
    assert il.post(f'/v1/services/{s}/confirm').status_code == 200
    assert ask.post(f'/v1/deals/{deal}/rating', json={'stars': 1}).json()['code'] == 'requester_only'
    assert il.post(f'/v1/deals/{deal}/rating', json={'stars': 6}).status_code == 422
    r = il.post(f'/v1/deals/{deal}/rating', json={'stars': 4, 'comment': ' Быстро приехал '})
    assert r.status_code == 201 and r.json()['rating']['stars'] == 4 and r.json()['rating']['comment'] == 'Быстро приехал'
    assert il.post(f'/v1/deals/{deal}/rating', json={'stars': 5}).json()['code'] == 'rating_exists'
    after = api('dana').get(f"/v1/mechanics/{ids['askar']}").json()['rating']
    assert after['count'] == (before['count'] if before else 0) + 1
    assert api('dana').get(f'/v1/deals/{deal}').status_code == 404       # чужая сделка


def test_handover_code_a3(api):
    """#29 A3: код видит только заказчик; исполнитель вводит его; неверные попытки ограничены; статус не меняется."""
    il, ask, rus = api('ilya'), api('askar'), api('ruslan')
    s = new_sos(il, ['mobile'])['services'][0]['id']
    deal = svc(pick(il, s, offer(ask, s)['id']), 'mobile')['assignment']['deal_id']
    assert ask.post(f'/v1/deals/{deal}/handover', json={'code': '000000'}).json()['code'] == 'handover_not_issued'
    h = il.get(f'/v1/deals/{deal}/handover').json()
    code = h['code']
    assert len(code) == 6 and h['confirmed_at'] is None and h['attempts_left'] == 5
    assert ask.get(f'/v1/deals/{deal}/handover').json()['code'] is None        # исполнитель кода не видит
    assert rus.get(f'/v1/deals/{deal}/handover').status_code == 404              # третий — нет доступа
    assert il.post(f'/v1/deals/{deal}/handover', json={'code': code}).json()['code'] == 'executor_only'
    assert ask.post(f'/v1/deals/{deal}/handover', json={'code': '12345'}).status_code == 422
    wrong = '000000' if code != '000000' else '111111'
    r = ask.post(f'/v1/deals/{deal}/handover', json={'code': wrong})
    assert r.json()['code'] == 'handover_wrong_code' and r.json()['details']['attempts_left'] == 4
    ok = ask.post(f'/v1/deals/{deal}/handover', json={'code': code})
    assert ok.status_code == 200 and ok.json()['confirmed_at']
    assert ask.post(f'/v1/deals/{deal}/handover', json={'code': code}).status_code == 200   # повтор — то же состояние
    assert il.get(f'/v1/deals/{deal}/handover').json()['code'] is None                      # одноразовый
    assert il.get(f'/v1/deals/{deal}').json()['status'] == 'assigned'                       # статус не изменился


def test_handover_locks_after_five_wrong(api):
    il, ask = api('ilya'), api('askar')
    s = new_sos(il, ['mobile'])['services'][0]['id']
    deal = svc(pick(il, s, offer(ask, s)['id']), 'mobile')['assignment']['deal_id']
    code = il.get(f'/v1/deals/{deal}/handover').json()['code']
    wrong = '000000' if code != '000000' else '111111'
    for _ in range(5):
        ask.post(f'/v1/deals/{deal}/handover', json={'code': wrong})
    assert ask.post(f'/v1/deals/{deal}/handover', json={'code': code}).json()['code'] == 'handover_locked'
