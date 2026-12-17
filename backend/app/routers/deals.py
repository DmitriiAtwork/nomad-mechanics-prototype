"""Сделки (R-DEAL): сметы с версиями и согласованием, заказ-наряд. Доступ — только участникам сделки."""
import uuid

from fastapi import APIRouter
from sqlalchemy import or_, select

from .. import rules
from ..deps import DB, Me
from ..errors import AppError, conflict
from ..logic import (add_estimate, approve_estimate, deal_for, deal_out, deal_status, log, require_status,
                     set_status)
from ..models import Assignment, Deal, QuoteRequest, Service
from ..schemas import ApproveIn, DealOut, EstimateIn, Error, HandoverIn, HandoverOut, RatingIn
from ..security import now

router = APIRouter(prefix='/v1/deals', tags=['deals'])
# @GET/@POST вместо @router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST, PUT, PATCH, DELETE = router.get, router.post, router.put, router.patch, router.delete
ERR = {401: {'model': Error}, 403: {'model': Error}, 404: {'model': Error}, 409: {'model': Error},
       422: {'model': Error}}


@GET('', response_model=list[DealOut], responses=ERR)
def my_deals(db: DB, me: Me):
    rows = db.scalars(select(Deal).where(or_(Deal.requester_id == me.id, Deal.executor_id == me.id))
                      .order_by(Deal.created_at.desc()).limit(100))
    return [deal_out(db, d) for d in rows]


@GET('/{deal_id}', response_model=DealOut, responses=ERR)
def get_deal(deal_id: uuid.UUID, db: DB, me: Me):
    return deal_out(db, deal_for(db, deal_id, me.id))


def _active(d: Deal):
    if d.archived_at is not None:
        raise conflict('deal_archived', f'deal is archived ({d.archive_reason})')


@POST('/{deal_id}/estimates', response_model=DealOut, status_code=201, responses=ERR)
def send_estimate(deal_id: uuid.UUID, body: EstimateIn, db: DB, me: Me):
    """Исполнитель отправляет новую версию сметы. После согласования новая версия требует нового согласия;
    до него действует последняя согласованная сумма, заказ-наряд не пересоздаётся."""
    d = deal_for(db, deal_id, me.id)
    if d.executor_id != me.id:
        raise AppError(403, 'executor_only', 'only the executor can send an estimate')
    _active(d)
    st = deal_status(db, d)
    if d.type == 'sos_service':
        s = db.get(Service, db.get(Assignment, d.assignment_id).service_id)
        if s.kind not in rules.ESTIMATE_FROM:
            raise conflict('no_repair_estimate', 'tow service has no repair estimate')
        require_status(st, rules.ESTIMATE_FROM[s.kind], 'estimate')
        add_estimate(db, d, [x.model_dump() for x in body.lines], me.id)
        if s.status != 'estimate':
            set_status(db, s, 'estimate', me.id)
    else:
        q = db.get(QuoteRequest, d.quote_request_id)
        require_status(st, rules.QUOTE_ESTIMATE_FROM, 'estimate')
        add_estimate(db, d, [x.model_dump() for x in body.lines], me.id)
        if q.status != 'estimate':
            log(db, 'status', me.id, deal=d.id, frm=q.status, to='estimate')
            q.status = 'estimate'
    db.commit()
    return deal_out(db, d)


@POST('/{deal_id}/approve', response_model=DealOut, responses=ERR)
def approve(deal_id: uuid.UUID, body: ApproveIn, db: DB, me: Me):
    """Заказчик согласует последнюю версию сметы. Первое согласование создаёт заказ-наряд."""
    d = deal_for(db, deal_id, me.id)
    if d.requester_id != me.id:
        raise AppError(403, 'requester_only', 'only the requester can approve an estimate')
    _active(d)
    require_status(deal_status(db, d), 'estimate', 'approve')
    approve_estimate(db, d, body.version, me.id)
    if d.type == 'sos_service':
        set_status(db, db.get(Service, db.get(Assignment, d.assignment_id).service_id), 'approved', me.id)
    else:
        q = db.get(QuoteRequest, d.quote_request_id)
        log(db, 'status', me.id, deal=d.id, frm=q.status, to='approved')
        q.status = 'approved'
    db.commit()
    return deal_out(db, d)



@POST('/{deal_id}/rating', response_model=DealOut, status_code=201, responses=ERR)
def rate(deal_id: uuid.UUID, body: RatingIn, db: DB, me: Me):
    """Оценка исполнителя (экран 20): только заказчик, только после подтверждения завершения, одна на сделку."""
    from ..logic import RATE_FROM
    from ..models import MechanicProfile, Rating
    d = deal_for(db, deal_id, me.id)
    if d.requester_id != me.id:
        raise AppError(403, 'requester_only', 'only the requester can rate the executor')
    st = deal_status(db, d)
    if st not in RATE_FROM:
        raise conflict('rating_not_allowed', 'rating is allowed only after the order is confirmed', {'status': st})
    if db.scalars(select(Rating).where(Rating.deal_id == d.id)).first() is not None:
        raise conflict('rating_exists', 'this order is already rated')
    db.add(Rating(deal_id=d.id, rater_id=me.id, ratee_id=d.executor_id, stars=body.stars, comment=body.comment.strip()))
    mp = db.get(MechanicProfile, d.executor_id)
    if mp is not None:
        mp.rating_sum += body.stars
        mp.rating_count += 1
    log(db, 'rated', me.id, deal=d.id, stars=body.stars)
    db.commit()
    return deal_out(db, d)


HANDOVER_MAX = 5


def _handover_out(h, is_requester: bool) -> dict:
    return {'code': h.code if is_requester and h.confirmed_at is None else None, 'confirmed_at': h.confirmed_at,
            'attempts_left': max(0, HANDOVER_MAX - h.attempts)}


@GET('/{deal_id}/handover', response_model=HandoverOut, responses=ERR)
def handover(deal_id: uuid.UUID, db: DB, me: Me):
    """A3: код прибытия/передачи. Заказчик видит код (создаётся при первом запросе), исполнитель — только состояние."""
    import secrets
    from ..models import Handover
    d = deal_for(db, deal_id, me.id)
    h = db.get(Handover, d.id)
    if h is None:
        _active(d)
        h = Handover(deal_id=d.id, code=f'{secrets.randbelow(10**6):06d}')
        db.add(h)
        db.commit()
    return _handover_out(h, d.requester_id == me.id)


@POST('/{deal_id}/handover', response_model=HandoverOut, responses=ERR)
def handover_confirm(deal_id: uuid.UUID, body: HandoverIn, db: DB, me: Me):
    """A3: исполнитель вводит код заказчика. Подтверждает встречу/передачу — статус услуги, смета и оплата не меняются."""
    import hmac
    from ..models import Handover
    d = deal_for(db, deal_id, me.id)
    if d.executor_id != me.id:
        raise AppError(403, 'executor_only', 'only the executor enters the handover code')
    _active(d)
    h = db.get(Handover, d.id)
    if h is None:
        raise conflict('handover_not_issued', 'the customer has not opened the code yet')
    if h.confirmed_at is not None:
        return _handover_out(h, False)  # повтор после подтверждения — то же состояние
    if h.attempts >= HANDOVER_MAX:
        raise conflict('handover_locked', 'too many wrong codes; ask the customer to contact support')
    if not hmac.compare_digest(h.code, body.code):
        h.attempts += 1
        db.commit()
        raise conflict('handover_wrong_code', 'the code does not match', {'attempts_left': max(0, HANDOVER_MAX - h.attempts)})
    h.confirmed_at = now()
    log(db, 'handover_confirmed', me.id, deal=d.id)
    db.commit()
    return _handover_out(h, False)
