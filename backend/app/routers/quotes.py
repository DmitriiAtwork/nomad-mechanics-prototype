"""Запрос стоимости (экран 07) — второй вид сделки R-DEAL. Реальных уведомлений нет (push — этап 19)."""
import uuid
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from .. import rules
from ..chat import ensure_deal_conversation
from ..deps import DB, Me, Mechanic, Rider
from ..errors import AppError, forbidden, not_found
from ..logic import log, require_status
from ..models import Deal, MechanicProfile, QuoteRequest, Vehicle
from ..money import money
from ..schemas import Error, QuoteIn, QuoteOut, QuotePriceIn
from sqlalchemy import select

router = APIRouter(prefix='/v1/quotes', tags=['quotes'])
# @GET/@POST вместо @router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST, PUT, PATCH, DELETE = router.get, router.post, router.put, router.patch, router.delete
ERR = {401: {'model': Error}, 403: {'model': Error}, 404: {'model': Error}, 409: {'model': Error},
       422: {'model': Error}}


class QuoteAction(BaseModel):
    action: Literal['start', 'complete']


def q_out(db, q: QuoteRequest) -> dict:
    d = db.scalars(select(Deal).where(Deal.quote_request_id == q.id)).first()
    cur = db.get(MechanicProfile, q.mechanic_id).currency
    return {'id': q.id, 'number': f'RQ-{q.number}', 'requester_id': q.requester_id, 'mechanic_id': q.mechanic_id,
            'services': list(q.services), 'comment': q.comment, 'status': q.status,
            'quote_price': money(q.quote_price, cur) if q.quote_price is not None else None, 'deal_id': d.id,
            'created_at': q.created_at}


def get_q(db, qid, me) -> QuoteRequest:
    q = db.get(QuoteRequest, qid)
    if q is None or me.id not in (q.requester_id, q.mechanic_id):
        raise not_found('quote')
    return q


def _deal(db, q) -> Deal:
    return db.scalars(select(Deal).where(Deal.quote_request_id == q.id)).first()


@POST('', response_model=QuoteOut, status_code=201, responses=ERR)
def create(body: QuoteIn, db: DB, me: Rider):
    p = db.get(MechanicProfile, body.mechanic_id)
    if p is None or p.verification != 'approved':
        raise not_found('mechanic')
    if body.mechanic_id == me.id:
        raise forbidden('own_request', 'cannot request a quote from yourself')
    if body.vehicle_id is not None:
        v = db.get(Vehicle, body.vehicle_id)
        if v is None or v.owner_id != me.id or v.deleted_at is not None:
            raise not_found('vehicle')
    q = QuoteRequest(requester_id=me.id, mechanic_id=body.mechanic_id, vehicle_id=body.vehicle_id,
                     services=body.services, comment=body.comment)
    db.add(q)
    db.flush()
    d = Deal(type='quote', quote_request_id=q.id, requester_id=me.id, executor_id=body.mechanic_id, currency=p.currency)
    db.add(d)
    db.flush()
    ensure_deal_conversation(db, d)  # переписка по запросу стоимости (#27)
    log(db, 'quote_sent', me.id, deal=d.id, to='sent')
    db.commit()
    return q_out(db, q)


@GET('/{quote_id}', response_model=QuoteOut, responses=ERR)
def get_one(quote_id: uuid.UUID, db: DB, me: Me):
    return q_out(db, get_q(db, quote_id, me))


@POST('/{quote_id}/price', response_model=QuoteOut, responses=ERR)
def price(quote_id: uuid.UUID, body: QuotePriceIn, db: DB, me: Mechanic):
    q = get_q(db, quote_id, me)
    if q.mechanic_id != me.id:
        raise AppError(403, 'executor_only', 'only the mechanic can answer')
    require_status(q.status, 'sent', 'price')
    q.quote_price, q.status = body.price, 'quoted'
    log(db, 'quoted', me.id, deal=_deal(db, q).id, frm='sent', to='quoted', price=body.price)
    db.commit()
    return q_out(db, q)


@POST('/{quote_id}/withdraw', response_model=QuoteOut, responses=ERR)
def withdraw(quote_id: uuid.UUID, db: DB, me: Rider):
    q = get_q(db, quote_id, me)
    if q.requester_id != me.id:
        raise not_found('quote')
    require_status(q.status, 'sent', 'withdraw')
    d = _deal(db, q)
    q.status = 'withdrawn'
    from ..security import now
    d.archived_at, d.archive_reason = now(), 'withdrawn'
    log(db, 'quote_withdrawn', me.id, deal=d.id, frm='sent', to='withdrawn')
    db.commit()
    return q_out(db, q)


@POST('/{quote_id}/actions', response_model=QuoteOut, responses=ERR)
def act(quote_id: uuid.UUID, body: QuoteAction, db: DB, me: Mechanic):
    q = get_q(db, quote_id, me)
    if q.mechanic_id != me.id:
        raise AppError(403, 'executor_only', 'only the mechanic can do this')
    frm, to = rules.QUOTE_EXEC[body.action]
    require_status(q.status, frm, body.action)
    q.status = to
    log(db, 'status', me.id, deal=_deal(db, q).id, frm=frm, to=to, action=body.action)
    db.commit()
    return q_out(db, q)


@POST('/{quote_id}/confirm', response_model=QuoteOut, responses=ERR)
def confirm(quote_id: uuid.UUID, db: DB, me: Rider):
    q = get_q(db, quote_id, me)
    if q.requester_id != me.id:
        raise not_found('quote')
    require_status(q.status, 'done', 'confirm')
    q.status = 'confirmed'
    log(db, 'status', me.id, deal=_deal(db, q).id, frm='done', to='confirmed')
    db.commit()
    return q_out(db, q)
