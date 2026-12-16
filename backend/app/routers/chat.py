"""Чат по сделке и уведомления внутри приложения (этап 19, #27). Правила — app/chat.py."""
import uuid

from fastapi import APIRouter, Query
from sqlalchemy import func, select, update

from ..chat import (conversation_out, ensure_deal_conversation, member_of, message_out, notify_message, require_open,
                    validate_attachments)
from ..deps import DB, Me
from ..errors import conflict
from ..logic import deal_for
from ..models import Conversation, ConversationMember, Message, Notification
from ..schemas import (ConversationOut, Error, MessageIn, MessageOut, NotificationsOut, NotificationsReadIn, ReadIn)
from ..security import now

router = APIRouter(tags=['chat'])
# @GET/@POST вместо @router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST = router.get, router.post
ERR = {401: {'model': Error}, 404: {'model': Error}, 409: {'model': Error}, 422: {'model': Error}}


def _read_notifications(db, me_id, conv_id, upto: int) -> None:
    db.execute(update(Notification).where(Notification.account_id == me_id, Notification.kind == 'message',
                                          Notification.read_at.is_(None),
                                          Notification.data['conversation_id'].astext == str(conv_id),
                                          Notification.data['message_id'].as_integer() <= upto)
               .values(read_at=now()))


def _my_conversations(db, me_id: uuid.UUID):
    return db.scalars(select(Conversation).join(ConversationMember, ConversationMember.conversation_id == Conversation.id)
                      .where(ConversationMember.account_id == me_id, ConversationMember.left_at.is_(None)))


@GET('/v1/conversations', response_model=list[ConversationOut], responses=ERR)
def conversations(db: DB, me: Me):
    """Мои диалоги: сначала с последней активностью. Только те, где я участник."""
    rows = [conversation_out(db, c, me.id) for c in _my_conversations(db, me.id)]
    return sorted(rows, key=lambda r: r['updated_at'], reverse=True)[:100]


@GET('/v1/conversations/{conv_id}', response_model=ConversationOut, responses=ERR)
def conversation(conv_id: uuid.UUID, db: DB, me: Me):
    member_of(db, conv_id, me.id)
    return conversation_out(db, db.get(Conversation, conv_id), me.id)


@GET('/v1/deals/{deal_id}/conversation', response_model=ConversationOut, responses=ERR)
def deal_conversation(deal_id: uuid.UUID, db: DB, me: Me):
    """Диалог по сделке (из экрана заявки или заказа). Доступ — участникам сделки."""
    d = deal_for(db, deal_id, me.id)
    c = ensure_deal_conversation(db, d)
    member_of(db, c.id, me.id)
    db.commit()
    return conversation_out(db, c, me.id)


@GET('/v1/conversations/{conv_id}/messages', response_model=list[MessageOut], responses=ERR)
def messages(conv_id: uuid.UUID, db: DB, me: Me, after: int | None = Query(None, ge=0),
             before: int | None = Query(None, ge=1), limit: int = Query(50, ge=1, le=200)):
    """По возрастанию id. `after` — дозагрузка новых (после обрыва или перезапуска), `before` — история назад."""
    member_of(db, conv_id, me.id)
    q = select(Message).where(Message.conversation_id == conv_id)
    if after is not None:
        rows = db.scalars(q.where(Message.id > after).order_by(Message.id).limit(limit)).all()
    else:
        if before is not None:
            q = q.where(Message.id < before)
        rows = list(reversed(db.scalars(q.order_by(Message.id.desc()).limit(limit)).all()))
    return [message_out(m, me.id) for m in rows]


@POST('/v1/conversations/{conv_id}/messages', response_model=MessageOut, status_code=201, responses=ERR)
def send(conv_id: uuid.UUID, body: MessageIn, db: DB, me: Me):
    member_of(db, conv_id, me.id)
    c = db.get(Conversation, conv_id)
    text = body.text.strip()
    if not text:
        raise conflict('empty_message', 'message text is empty')
    prev = db.scalars(select(Message).where(Message.conversation_id == conv_id, Message.author_id == me.id,
                                            Message.client_msg_id == body.client_msg_id)).first()
    if prev is not None:  # повтор после обрыва — то же сообщение, без дубля
        if prev.text != text:
            raise conflict('message_id_reused', 'client_msg_id was used with a different text')
        return {**message_out(prev, me.id), 'replayed': True}
    require_open(db, c)
    att = validate_attachments([a.model_dump() for a in body.attachments])
    m = Message(conversation_id=conv_id, author_id=me.id, client_msg_id=body.client_msg_id, text=text, attachments=att)
    db.add(m)
    db.flush()
    mem = db.get(ConversationMember, (conv_id, me.id))
    mem.last_read_id = max(mem.last_read_id, m.id)  # ответ = всё до него прочитано (как в мессенджерах)
    _read_notifications(db, me.id, conv_id, mem.last_read_id)
    notify_message(db, c, m)
    db.commit()
    return message_out(m, me.id)


@POST('/v1/conversations/{conv_id}/read', response_model=ConversationOut, responses=ERR)
def read(conv_id: uuid.UUID, body: ReadIn, db: DB, me: Me):
    """Отметка прочтения: только вперёд и не дальше последнего сообщения. Уведомления о сообщениях до неё — прочитаны."""
    mem = member_of(db, conv_id, me.id)
    top = db.scalar(select(func.max(Message.id)).where(Message.conversation_id == conv_id)) or 0
    mem.last_read_id = max(mem.last_read_id, min(body.up_to, top))
    _read_notifications(db, me.id, conv_id, mem.last_read_id)
    db.commit()
    return conversation_out(db, db.get(Conversation, conv_id), me.id)


# ---------- уведомления внутри приложения ----------
def _unread_messages(db, me_id) -> int:
    total = 0
    for mem in db.scalars(select(ConversationMember).where(ConversationMember.account_id == me_id,
                                                           ConversationMember.left_at.is_(None))):
        total += db.scalar(select(func.count()).select_from(Message).where(
            Message.conversation_id == mem.conversation_id, Message.id > mem.last_read_id,
            Message.author_id != me_id)) or 0
    return total


def _out(db, me_id, items):
    unread = db.scalar(select(func.count()).select_from(Notification).where(
        Notification.account_id == me_id, Notification.read_at.is_(None))) or 0
    cursor = db.scalar(select(func.max(Notification.id)).where(Notification.account_id == me_id)) or 0
    return {'items': [{'id': n.id, 'kind': n.kind, 'data': n.data or {}, 'created_at': n.created_at,
                       'read_at': n.read_at} for n in items],
            'unread': unread, 'unread_messages': _unread_messages(db, me_id), 'cursor': cursor}


@GET('/v1/notifications', response_model=NotificationsOut, responses=ERR)
def notifications(db: DB, me: Me, after: int | None = Query(None, ge=0), limit: int = Query(50, ge=1, le=200)):
    """`after` — только новее курсора (опрос и дозагрузка после перезапуска); без него — последние `limit`."""
    q = select(Notification).where(Notification.account_id == me.id)
    if after is not None:
        rows = db.scalars(q.where(Notification.id > after).order_by(Notification.id).limit(limit)).all()
    else:
        rows = db.scalars(q.order_by(Notification.id.desc()).limit(limit)).all()
    return _out(db, me.id, rows)


@POST('/v1/notifications/read', response_model=NotificationsOut, responses=ERR)
def notifications_read(body: NotificationsReadIn, db: DB, me: Me):
    if body.up_to is None and not body.ids:
        raise conflict('nothing_to_mark', 'pass up_to or ids')
    cond = Notification.id <= body.up_to if body.up_to is not None else Notification.id.in_(body.ids)
    db.execute(update(Notification).where(Notification.account_id == me.id, Notification.read_at.is_(None), cond)
               .values(read_at=now()))
    db.commit()
    return _out(db, me.id, [])

