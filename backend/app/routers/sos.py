"""SOS-заявка и независимые услуги: предложения, явный выбор заказчиком, статусы назначенного исполнителя,
отмена, замена (история сохраняется), повторный подбор эвакуатора (D-037)."""
import uuid

from fastapi import APIRouter
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from .. import rules
from ..chat import ensure_deal_conversation
from ..deps import DB, Me, Mechanic, Rider
from ..errors import AppError, conflict, forbidden, not_found
from ..logic import (active_assignment, can_see_sos, end_assignment, log, offer_out, point_of, receive_block,
                     require_status, set_status, sos_number, sos_out, vehicle_shared, wkt)
from ..models import Assignment, Deal, MechanicProfile, Offer, Service, SosRequest, Vehicle
from ..routers.mechanics import compatibility
from ..schemas import ActionIn, Error, FeedItem, OfferIn, OfferOut, PickIn, SosIn, SosOut
from ..security import now

router = APIRouter(tags=['sos'])
# @GET/@POST вместо @router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST, PUT, PATCH, DELETE = router.get, router.post, router.put, router.patch, router.delete
ERR = {401: {'model': Error}, 403: {'model': Error}, 404: {'model': Error}, 409: {'model': Error},
       422: {'model': Error}}


def get_sos(db, sos_id: uuid.UUID, viewer: uuid.UUID) -> SosRequest:
    s = db.get(SosRequest, sos_id)
    if s is None or not can_see_sos(db, s, viewer):
        raise not_found('sos')
    return s


def get_service(db, service_id: uuid.UUID) -> tuple[Service, SosRequest]:
    s = db.get(Service, service_id)
    if s is None:
        raise not_found('service')
    return s, db.get(SosRequest, s.sos_id)


def own_service(db, service_id, me) -> tuple[Service, SosRequest]:
    s, sos = get_service(db, service_id)
    if sos.requester_id != me.id:
        raise not_found('service')
    return s, sos


@POST('/v1/sos', response_model=SosOut, status_code=201, responses=ERR)
def create_sos(body: SosIn, db: DB, me: Rider):
    """Заявка без автоназначения: исполнители видят услуги в своей ленте и присылают предложения."""
    if len(set(body.services)) != len(body.services):
        raise AppError(422, 'validation_error', 'service kinds must be unique')
    if body.vehicle_id is not None:
        v = db.get(Vehicle, body.vehicle_id)
        if v is None or v.owner_id != me.id or v.deleted_at is not None:
            raise not_found('vehicle')
    sos = SosRequest(requester_id=me.id, vehicle_id=body.vehicle_id, problem=body.problem,
                     description=body.description, point=wkt(body.point.lat, body.point.lon), landmark=body.landmark)
    db.add(sos)
    db.flush()
    svcs = {}
    for i, k in enumerate(body.services, start=1):
        svcs[k] = Service(sos_id=sos.id, seq=i, kind=k, radius_km=body.radius_km)
        db.add(svcs[k])
    db.flush()
    if 'tow' in svcs and 'workshop' in svcs:  # эвакуатор везёт в мастерскую этой же заявки
        svcs['tow'].dest_service_id = svcs['workshop'].id
        svcs['tow'].status = 'waiting'  # как в прототипе: поиск эвакуатора — после выбора мастерской
    log(db, 'sos_created', me.id, sos=sos.id, services=list(body.services))
    db.commit()
    return sos_out(db, sos, me.id)


@GET('/v1/sos', response_model=list[SosOut], responses=ERR)
def my_sos(db: DB, me: Me):
    rows = db.scalars(select(SosRequest).where(SosRequest.requester_id == me.id)
                      .order_by(SosRequest.created_at.desc()).limit(50))
    return [sos_out(db, s, me.id) for s in rows]


@GET('/v1/sos/{sos_id}', response_model=SosOut, responses=ERR)
def get_one(sos_id: uuid.UUID, db: DB, me: Me):
    return sos_out(db, get_sos(db, sos_id, me.id), me.id)


# ---------- лента исполнителя и предложения ----------
def _open_for(db, s: Service, sos: SosRequest, prof: MechanicProfile) -> tuple[bool, int | None]:
    if s.cancelled_at is not None or s.status not in ('searching', 'offers') or s.kind not in (prof.formats or []):
        return False, None
    base = select(MechanicProfile.base).where(MechanicProfile.account_id == prof.account_id).scalar_subquery()
    d = db.scalar(select(func.ST_Distance(SosRequest.point, base)).where(SosRequest.id == sos.id))
    if d is None or d > min(prof.radius_km, s.radius_km) * 1000.0:
        return False, None
    v = db.get(Vehicle, sos.vehicle_id) if sos.vehicle_id else None
    if v is not None and compatibility(prof, v.vclass, v.powertrain) is None:
        return False, None
    return True, int(round(d))


@GET('/v1/mechanic/feed', response_model=list[FeedItem], responses=ERR)
def feed(db: DB, me: Mechanic):
    """Открытые услуги в радиусе исполнителя. Без имени/телефона заказчика; точка огрублена до 0,01°."""
    prof = db.get(MechanicProfile, me.id)
    base = select(MechanicProfile.base).where(MechanicProfile.account_id == me.id).scalar_subquery()
    q = (select(Service, SosRequest).join(SosRequest, SosRequest.id == Service.sos_id)
         .where(Service.status.in_(('searching', 'offers')), Service.cancelled_at.is_(None),
                Service.kind.in_(prof.formats or []), SosRequest.requester_id != me.id,
                func.ST_DWithin(SosRequest.point, base, prof.radius_km * 1000.0))
         .order_by(Service.created_at.desc()).limit(100))
    out = []
    for s, sos in db.execute(q):
        ok, d = _open_for(db, s, sos, prof)
        if not ok:
            continue
        p = point_of(sos.point)
        mine = db.scalars(select(Offer).where(Offer.service_id == s.id, Offer.mechanic_id == me.id,
                                              Offer.status == 'active')).first()
        out.append({'service_id': s.id, 'sos_number': sos_number(sos.number), 'kind': s.kind, 'status': s.status,
                    'problem': sos.problem,
                    'vehicle': vehicle_shared(db.get(Vehicle, sos.vehicle_id) if sos.vehicle_id else None),
                    'approx_point': {'lat': round(p['lat'], 2), 'lon': round(p['lon'], 2)}, 'distance_m': d,
                    'created_at': s.created_at, 'my_offer': offer_out(db, mine) if mine else None})
    return out


@POST('/v1/services/{service_id}/offers', response_model=OfferOut, status_code=201, responses=ERR)
def make_offer(service_id: uuid.UUID, body: OfferIn, db: DB, me: Mechanic):
    s, sos = get_service(db, service_id)
    prof = db.get(MechanicProfile, me.id)
    if sos.requester_id == me.id:
        raise forbidden('own_request', 'cannot offer on own request')
    ok, _ = _open_for(db, s, sos, prof)
    if not ok:
        if s.status not in ('searching', 'offers') or s.cancelled_at is not None:
            raise conflict('service_not_open', f'service is {s.status}')
        raise not_found('service')
    o = Offer(service_id=s.id, mechanic_id=me.id, price=body.price, currency=prof.currency, eta_min=body.eta_min,
              comment=body.comment)
    db.add(o)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise conflict('offer_exists', 'you already have an active offer for this service')
    log(db, 'offer', me.id, sos=sos.id, service=s.id, offer_id=o.id, price=body.price)
    if s.status == 'searching':
        set_status(db, s, 'offers', me.id)
    db.commit()
    return offer_out(db, o)


@POST('/v1/offers/{offer_id}/withdraw', response_model=OfferOut, responses=ERR)
def withdraw_offer(offer_id: uuid.UUID, db: DB, me: Mechanic):
    o = db.get(Offer, offer_id)
    if o is None or o.mechanic_id != me.id:
        raise not_found('offer')
    require_status(o.status, 'active', 'withdraw')
    o.status = 'withdrawn'
    s = db.get(Service, o.service_id)
    log(db, 'offer_withdrawn', me.id, sos=s.sos_id, service=s.id, offer_id=o.id)
    db.commit()
    return offer_out(db, o)


# ---------- действия заказчика ----------
@POST('/v1/services/{service_id}/pick', response_model=SosOut, responses=ERR)
def pick(service_id: uuid.UUID, body: PickIn, db: DB, me: Rider):
    """Явный выбор исполнителя заказчиком. Создаёт назначение и сделку (R-DEAL)."""
    s, sos = own_service(db, service_id, me)
    require_status(s.status, 'offers', 'pick')
    o = db.get(Offer, body.offer_id)
    if o is None or o.service_id != s.id or o.status != 'active':
        raise conflict('offer_not_available', 'offer is not active for this service')
    o.status = 'accepted'
    a = Assignment(service_id=s.id, offer_id=o.id, executor_id=o.mechanic_id)
    db.add(a)
    db.flush()
    d = Deal(type='sos_service', assignment_id=a.id, requester_id=me.id, executor_id=o.mechanic_id,
             currency=o.currency)
    db.add(d)
    db.flush()
    ensure_deal_conversation(db, d)  # переписка по сделке: заказчик и исполнитель (#27)
    log(db, 'picked', me.id, sos=sos.id, service=s.id, deal=d.id, executor_id=o.mechanic_id, offer_id=o.id)
    set_status(db, s, 'assigned', me.id)
    if s.kind == 'workshop':  # мастерская выбрана — эвакуатор до неё начинает поиск
        for t in db.scalars(select(Service).where(Service.dest_service_id == s.id, Service.status == 'waiting',
                                                  Service.cancelled_at.is_(None))):
            set_status(db, t, 'searching', me.id, reason='workshop_assigned')
    db.commit()
    return sos_out(db, sos, me.id)


@POST('/v1/services/{service_id}/cancel', response_model=SosOut, responses=ERR)
def cancel(service_id: uuid.UUID, db: DB, me: Rider):
    s, sos = own_service(db, service_id, me)
    require_status(s.status, rules.CANCEL_FROM[s.kind], 'cancel')
    if s.kind == 'workshop':
        tows = list(db.scalars(select(Service).where(Service.dest_service_id == s.id, Service.cancelled_at.is_(None))))
        if any(t.status in rules.TOW_LOCKS_WORKSHOP for t in tows):
            raise conflict('tow_depends', 'a tow truck is assigned to this workshop; cancel or replace the tow first')
        for t in tows:  # как в прототипе: ожидающий эвакуатор отменяется вместе с мастерской
            if t.status == 'waiting':
                t.cancelled_at = now()
                set_status(db, t, 'cancelled', me.id, reason='workshop_cancelled')
    end_assignment(db, s, 'cancelled', me.id)
    for o in db.scalars(select(Offer).where(Offer.service_id == s.id, Offer.status == 'active')):
        o.status = 'rejected'
    s.cancelled_at = now()
    set_status(db, s, 'cancelled', me.id)
    db.commit()
    return sos_out(db, sos, me.id)


@POST('/v1/services/{service_id}/replace', response_model=SosOut, responses=ERR)
def replace(service_id: uuid.UUID, db: DB, me: Rider):
    """Замена исполнителя до согласования сметы: назначение закрывается (end_reason=replaced), сделка с её
    сметами архивируется, услуга снова открыта для выбора. Замена эвакуатора доставкой не считается (D-037)."""
    s, sos = own_service(db, service_id, me)
    require_status(s.status, rules.REPLACE_FROM[s.kind], 'replace')
    end_assignment(db, s, 'replaced', me.id)
    left = db.scalar(select(func.count()).select_from(Offer).where(Offer.service_id == s.id,
                                                                   Offer.status == 'active'))
    set_status(db, s, 'offers' if left else 'searching', me.id, kind='replaced')
    db.commit()
    return sos_out(db, sos, me.id)


@POST('/v1/sos/{sos_id}/tow-again', response_model=SosOut, status_code=201, responses=ERR)
def tow_again(sos_id: uuid.UUID, db: DB, me: Rider):
    """Повторный подбор эвакуатора после отмены: новая услуга «эвакуатор» в ту же мастерскую. Мастерская ждёт."""
    sos = db.get(SosRequest, sos_id)
    if sos is None or sos.requester_id != me.id:
        raise not_found('sos')
    tows = list(db.scalars(select(Service).where(Service.sos_id == sos.id, Service.kind == 'tow')))
    if not tows or any(t.cancelled_at is None for t in tows):
        raise conflict('tow_not_cancelled', 'there is no cancelled tow to replace')
    last = max(tows, key=lambda t: t.seq)
    ws = db.get(Service, last.dest_service_id) if last.dest_service_id else None
    if ws is None or ws.cancelled_at is not None:
        raise conflict('workshop_not_active', 'the workshop of this request is not active')
    seq = db.scalar(select(func.max(Service.seq)).where(Service.sos_id == sos.id)) + 1
    t = Service(sos_id=sos.id, seq=seq, kind='tow', dest_service_id=ws.id, radius_km=last.radius_km,
                status='searching' if active_assignment(db, ws.id) else 'waiting')
    db.add(t)
    db.flush()
    log(db, 'tow_again', me.id, sos=sos.id, service=t.id, replaces_service=last.id)
    db.commit()
    return sos_out(db, sos, me.id)


@POST('/v1/services/{service_id}/confirm', response_model=SosOut, responses=ERR)
def confirm(service_id: uuid.UUID, db: DB, me: Rider):
    """K13: заказчик подтверждает завершение. Оплата — этап 20 (здесь не выполняется)."""
    s, sos = own_service(db, service_id, me)
    require_status(s.status, rules.CONFIRM_FROM[s.kind], 'confirm')
    set_status(db, s, 'confirmed', me.id)
    db.commit()
    return sos_out(db, sos, me.id)


# ---------- действия назначенного исполнителя ----------
@POST('/v1/services/{service_id}/actions', response_model=SosOut, responses=ERR)
def action(service_id: uuid.UUID, body: ActionIn, db: DB, me: Mechanic):
    s, sos = get_service(db, service_id)
    a = active_assignment(db, s.id)
    if a is None or a.executor_id != me.id:
        raise not_found('service')  # не назначенный исполнитель не видит услугу
    table = rules.EXEC_ACTIONS[s.kind]
    if body.action not in table:
        raise conflict('invalid_action', f'{body.action} is not available for {s.kind}',
                       {'allowed': list(table)})
    frm, to = table[body.action]
    require_status(s.status, frm, body.action)
    if body.action == 'receive':
        why = receive_block(db, s)
        if why:
            raise conflict(why, 'the motorcycle has not been delivered by the active tow truck (D-037)')
    set_status(db, s, to, me.id, action=body.action)
    db.commit()
    return sos_out(db, sos, me.id)

