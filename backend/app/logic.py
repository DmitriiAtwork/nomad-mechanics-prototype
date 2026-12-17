"""Серверная логика заявок, услуг и сделок + сборка ответов. Все проверки прав и статусов — здесь."""
import uuid

from geoalchemy2.shape import to_shape
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import rules
from .errors import AppError, conflict, not_found
from .models import (Account, Assignment, Deal, EstimateVersion, Event, MechanicProfile, Offer, QuoteRequest, Service,
                     SosRequest, Vehicle, WorkOrder)
from .money import breakdown, fees, money
from .security import now


# ---------- сборка ответов ----------
def point_of(geo) -> dict | None:
    if geo is None:
        return None
    if isinstance(geo, str):  # ещё не перечитано из БД: 'SRID=4326;POINT(lon lat)'
        lon, lat = geo.split('POINT(')[1].rstrip(')').split()
        return {'lat': float(lat), 'lon': float(lon)}
    p = to_shape(geo)
    return {'lat': p.y, 'lon': p.x}


def wkt(lat: float, lon: float) -> str:
    return f'SRID=4326;POINT({lon} {lat})'


def mech_public(p: MechanicProfile) -> dict:
    return {'id': p.account_id, 'display_name': p.display_name, 'about': p.about, 'formats': list(p.formats or []),
            'classes': list(p.classes or []), 'powertrains': list(p.powertrains or []), 'radius_km': p.radius_km,
            'available': p.available, 'verified': p.verification == 'approved',
            'price_from': money(p.price_from, p.currency) if p.price_from is not None else None,
            'public_point': point_of(p.public_point), 'public_address': p.public_address,
            'rating': ({'avg': round(p.rating_sum / p.rating_count, 1), 'count': p.rating_count}
                       if p.rating_count else None)}


def vehicle_shared(v: Vehicle | None) -> dict | None:
    if v is None:
        return None
    return {'make': v.make, 'model': v.model, 'year': v.year, 'vclass': v.vclass, 'powertrain': v.powertrain}


def event_out(e: Event) -> dict:
    return {'kind': e.kind, 'from_status': e.from_status, 'to_status': e.to_status, 'actor_id': e.actor_id,
            'data': e.data or {}, 'at': e.at}


def log(db: Session, kind: str, actor: uuid.UUID | None, *, sos=None, service=None, deal=None, frm=None, to=None,
        **data) -> None:
    db.add(Event(kind=kind, actor_id=actor, sos_id=sos, service_id=service, deal_id=deal, from_status=frm,
                 to_status=to, data={k: (str(v) if isinstance(v, uuid.UUID) else v) for k, v in data.items()}))
    from .chat import on_event  # уведомления участникам — в той же транзакции (этап 19, #27)
    on_event(db, kind, actor, sos=sos, service=service, deal=deal, to=to, data=data)


def sos_number(n: int) -> str:
    return f'SOS-{n}'


def offer_out(db: Session, o: Offer) -> dict:
    return {'id': o.id, 'service_id': o.service_id, 'mechanic': mech_public(db.get(MechanicProfile, o.mechanic_id)),
            'price': money(o.price, o.currency), 'eta_min': o.eta_min, 'comment': o.comment, 'status': o.status,
            'created_at': o.created_at}


def assignment_out(db: Session, a: Assignment) -> dict:
    d = db.scalars(select(Deal.id).where(Deal.assignment_id == a.id)).first()
    p = db.get(MechanicProfile, a.executor_id)
    return {'id': a.id, 'executor_id': a.executor_id, 'executor_name': p.display_name if p else '',
            'offer_id': a.offer_id, 'created_at': a.created_at, 'ended_at': a.ended_at, 'end_reason': a.end_reason,
            'deal_id': d}


def active_assignment(db: Session, service_id: uuid.UUID) -> Assignment | None:
    return db.scalars(select(Assignment).where(Assignment.service_id == service_id,
                                               Assignment.ended_at.is_(None))).first()


def receive_block(db: Session, svc: Service) -> str | None:
    """D-037: мастерская принимает мотоцикл только после «Доставлен» у ДЕЙСТВУЮЩЕГО эвакуатора этой заявки.
    Отмена, замена и повторное назначение сами по себе приём не открывают. Если эвакуатора в заявке не было —
    мотоцикл привозит заказчик, приём доступен после назначения."""
    if svc.kind != 'workshop':
        return None
    tows = list(db.scalars(select(Service).where(Service.sos_id == svc.sos_id, Service.kind == 'tow',
                                                 Service.dest_service_id == svc.id)))
    if not tows:
        return None
    live = [t for t in tows if t.cancelled_at is None]
    if not live:
        return 'tow_cancelled'
    for t in live:
        if t.status in rules.DELIVERED and active_assignment(db, t.id) is not None:
            return None
    return 'tow_not_delivered'


def service_out(db: Session, s: Service, viewer: uuid.UUID, requester: uuid.UUID) -> dict:
    asg = list(db.scalars(select(Assignment).where(Assignment.service_id == s.id).order_by(Assignment.created_at)))
    act = next((a for a in asg if a.ended_at is None), None)
    out = {'id': s.id, 'sos_id': s.sos_id, 'code': f'S{s.seq}', 'kind': s.kind, 'status': s.status,
           'dest_service_id': s.dest_service_id, 'radius_km': s.radius_km, 'created_at': s.created_at,
           'cancelled_at': s.cancelled_at, 'assignment': assignment_out(db, act) if act else None,
           'history': [assignment_out(db, a) for a in asg], 'offers': None,
           'receive_blocked_reason': receive_block(db, s) if s.kind == 'workshop' and s.status == 'assigned' else None}
    if viewer == requester:
        out['offers'] = [offer_out(db, o) for o in db.scalars(select(Offer).where(Offer.service_id == s.id)
                                                              .order_by(Offer.created_at))]
    return out


def can_see_sos(db: Session, sos: SosRequest, viewer: uuid.UUID) -> bool:
    if sos.requester_id == viewer:
        return True
    # исполнитель, когда-либо назначенный на услугу этой заявки (история сохраняется)
    q = select(func.count()).select_from(Assignment).join(Service, Service.id == Assignment.service_id).where(
        Service.sos_id == sos.id, Assignment.executor_id == viewer)
    return db.scalar(q) > 0


def sos_out(db: Session, sos: SosRequest, viewer: uuid.UUID) -> dict:
    svcs = list(db.scalars(select(Service).where(Service.sos_id == sos.id).order_by(Service.seq)))
    if viewer != sos.requester_id:  # исполнитель видит только свои услуги
        mine = {a.service_id for a in db.scalars(select(Assignment).where(Assignment.executor_id == viewer))}
        svcs = [s for s in svcs if s.id in mine]
    evs = db.scalars(select(Event).where(Event.sos_id == sos.id).order_by(Event.id))
    if viewer != sos.requester_id:
        ids = {s.id for s in svcs}
        evs = [e for e in evs if e.service_id in ids]
    return {'id': sos.id, 'number': sos_number(sos.number), 'requester_id': sos.requester_id,
            'vehicle': vehicle_shared(db.get(Vehicle, sos.vehicle_id) if sos.vehicle_id else None),
            'problem': sos.problem, 'description': sos.description, 'point': point_of(sos.point),
            'landmark': sos.landmark, 'created_at': sos.created_at,
            'services': [service_out(db, s, viewer, sos.requester_id) for s in svcs],
            'events': [event_out(e) for e in evs]}


# ---------- сделки ----------
def deal_status(db: Session, d: Deal) -> str:
    if d.type == 'quote':
        return db.get(QuoteRequest, d.quote_request_id).status
    a = db.get(Assignment, d.assignment_id)
    if a.ended_at is not None:
        return a.end_reason or 'archived'
    return db.get(Service, a.service_id).status


def deal_for(db: Session, deal_id: uuid.UUID, viewer: uuid.UUID) -> Deal:
    d = db.get(Deal, deal_id)
    if d is None or viewer not in (d.requester_id, d.executor_id):
        raise not_found('deal')  # чужая сделка неотличима от несуществующей
    return d


def estimate_out(db: Session, e: EstimateVersion, country: str) -> dict:
    return {'id': e.id, 'version': e.version, 'lines': e.lines, 'amount': money(e.amount, e.currency),
            'totals': breakdown(e.amount, e.currency, fees(db, country)), 'created_at': e.created_at,
            'approved_at': e.approved_at}


def deal_out(db: Session, d: Deal) -> dict:
    country = db.get(Account, d.requester_id).country
    ests = db.scalars(select(EstimateVersion).where(EstimateVersion.deal_id == d.id).order_by(EstimateVersion.version))
    wo = db.scalars(select(WorkOrder).where(WorkOrder.deal_id == d.id)).first()
    svc_id = db.get(Assignment, d.assignment_id).service_id if d.assignment_id else None
    svc = db.get(Service, svc_id) if svc_id else None
    sos = db.get(SosRequest, svc.sos_id) if svc else None
    evs = db.scalars(select(Event).where(Event.deal_id == d.id).order_by(Event.id))
    return {'id': d.id, 'type': d.type, 'status': deal_status(db, d), 'service_id': svc_id,
            'service_kind': svc.kind if svc else None, 'sos_id': sos.id if sos else None,
            'sos_number': sos_number(sos.number) if sos else None, 'problem': sos.problem if sos else None,
            'created_at': d.created_at,
            'quote_request_id': d.quote_request_id, 'requester_id': d.requester_id, 'executor_id': d.executor_id,
            'currency': d.currency, 'archived_at': d.archived_at, 'archive_reason': d.archive_reason,
            'estimates': [estimate_out(db, e, country) for e in ests],
            'work_order': ({'id': wo.id, 'number': wo.number, 'base_version': wo.base_version,
                            'created_at': wo.created_at} if wo else None),
            'events': [event_out(e) for e in evs],
            'rating': rating_of(db, d.id)}


RATE_FROM = ('confirmed', 'paid')  # оценка — только по подтверждённому заказу (MVP_SCOPE: рейтинги)


def rating_of(db: Session, deal_id) -> dict | None:
    from .models import Rating
    r = db.scalars(select(Rating).where(Rating.deal_id == deal_id)).first()
    return {'stars': r.stars, 'comment': r.comment, 'created_at': r.created_at} if r else None


def archive_deal(db: Session, assignment: Assignment, reason: str) -> None:
    d = db.scalars(select(Deal).where(Deal.assignment_id == assignment.id)).first()
    if d is not None and d.archived_at is None:
        d.archived_at, d.archive_reason = now(), reason


def end_assignment(db: Session, s: Service, reason: str, actor: uuid.UUID) -> Assignment | None:
    a = active_assignment(db, s.id)
    if a is None:
        return None
    a.ended_at, a.end_reason = now(), reason
    o = db.get(Offer, a.offer_id)
    o.status = 'rejected'
    archive_deal(db, a, reason)
    log(db, 'assignment_' + reason, actor, sos=s.sos_id, service=s.id, executor_id=a.executor_id)
    return a


def set_status(db: Session, s: Service, to: str, actor: uuid.UUID, kind: str = 'status', **data) -> None:
    frm = s.status
    s.status = to
    d = None
    a = active_assignment(db, s.id)
    if a is not None:
        d = db.scalars(select(Deal.id).where(Deal.assignment_id == a.id)).first()
    log(db, kind, actor, sos=s.sos_id, service=s.id, deal=d, frm=frm, to=to, **data)


def service_deal(db: Session, s: Service) -> Deal | None:
    a = active_assignment(db, s.id)
    return db.scalars(select(Deal).where(Deal.assignment_id == a.id)).first() if a else None


def require_status(cur: str, allowed, action: str):
    if cur not in (allowed if isinstance(allowed, tuple) else (allowed,)):
        raise conflict('invalid_transition', f'{action} is not allowed in status {cur}',
                       {'status': cur, 'allowed_from': list(allowed if isinstance(allowed, tuple) else (allowed,))})


def latest_estimate(db: Session, deal_id: uuid.UUID) -> EstimateVersion | None:
    return db.scalars(select(EstimateVersion).where(EstimateVersion.deal_id == deal_id)
                      .order_by(EstimateVersion.version.desc())).first()


def add_estimate(db: Session, d: Deal, lines: list[dict], actor: uuid.UUID) -> EstimateVersion:
    amount = sum(x['qty'] * x['unit_price'] for x in lines)
    if amount <= 0:
        raise AppError(422, 'estimate_empty', 'estimate amount must be positive')
    last = latest_estimate(db, d.id)
    e = EstimateVersion(deal_id=d.id, version=(last.version + 1) if last else 1, lines=lines, amount=amount,
                        currency=d.currency, created_by=actor)
    db.add(e)
    db.flush()
    log(db, 'estimate_sent', actor, deal=d.id, version=e.version, amount=amount)
    return e


def approve_estimate(db: Session, d: Deal, version: int, actor: uuid.UUID) -> EstimateVersion:
    last = latest_estimate(db, d.id)
    if last is None:
        raise conflict('no_estimate', 'there is no estimate to approve')
    if version != last.version:
        raise conflict('estimate_outdated', 'only the latest estimate version can be approved',
                       {'latest_version': last.version})
    if last.approved_at is not None:
        raise conflict('already_approved', 'this version is already approved')
    last.approved_at, last.approved_by = now(), actor
    if db.scalars(select(WorkOrder).where(WorkOrder.deal_id == d.id)).first() is None:
        if d.type == 'sos_service':
            s = db.get(Service, db.get(Assignment, d.assignment_id).service_id)
            num = f'WO-{db.get(SosRequest, s.sos_id).number}-S{s.seq}'
        else:
            num = f'WO-RQ-{db.get(QuoteRequest, d.quote_request_id).number}'
        db.add(WorkOrder(deal_id=d.id, number=num, base_version=last.version))
        log(db, 'work_order_created', actor, deal=d.id, number=num, base_version=last.version)
    log(db, 'estimate_approved', actor, deal=d.id, version=last.version)
    return last
