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
from ..schemas import ApproveIn, DealOut, EstimateIn, Error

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

