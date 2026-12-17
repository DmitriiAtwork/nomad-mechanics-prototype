"""Чат по сделке и уведомления внутри приложения (этап 19, #27).

Правила участников (переиспользуемые, в том числе для групп бета-клуба #23):
- доступ к диалогу, его сообщениям и отметкам прочтения — только у **участника** (`conversation_member`,
  `left_at IS NULL`); всё проверяется на сервере, чужой диалог неотличим от несуществующего (404);
- для диалога по сделке участники — заказчик и исполнитель этой сделки (R-DEAL), их добавляет сервер при создании
  сделки; третьи лица (другие исполнители, предлагавшие цену) не добавляются;
- писать можно, пока диалог открыт: для сделки — пока она не в архиве (замена или отмена исполнителя);
  читать архивную переписку участники могут.

Идемпотентность отправки: клиент передаёт `client_msg_id` (тот же UUID — заголовок `Idempotency-Key`).
Повтор с тем же `client_msg_id` и тем же текстом возвращает первое сообщение без дубля (200, `replayed: true`);
тот же `client_msg_id` с другим текстом — 409 `message_id_reused`. Уникальность закреплена в БД.

Уведомления: строки `notification` пишет сервер в той же транзакции, что и событие. Клиент забирает их по
курсору (`after`), поэтому пропущенное уведомление или перезапуск не теряют событий. SOS от уведомлений
не зависит: статус заявки всегда читается из API.
"""
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .errors import conflict, not_found
from .models import (Account, Assignment, Conversation, ConversationMember, Deal, MechanicProfile, Message,
                     Notification, Service, SosRequest)

TEXT_MAX = 2000
PREVIEW = 80
# статусы услуги, о которых сообщаем второй стороне (offers и searching — служебные; assigned — событие «picked»)
NOTIFY_STATUSES = {'on_way', 'arrived', 'picked_up', 'delivered', 'received', 'estimate', 'approved', 'in_work',
                   'done', 'confirmed', 'cancelled', 'quoted'}


# ---------- участники ----------
def ensure_deal_conversation(db: Session, d: Deal) -> Conversation:
    c = db.scalars(select(Conversation).where(Conversation.deal_id == d.id)).first()
    if c is None:
        c = Conversation(kind='deal', deal_id=d.id)
        db.add(c)
        db.flush()
        db.add_all([ConversationMember(conversation_id=c.id, account_id=d.requester_id, role='requester'),
                    ConversationMember(conversation_id=c.id, account_id=d.executor_id, role='executor')])
        db.flush()
    return c


def member_of(db: Session, conv_id: uuid.UUID, account_id: uuid.UUID) -> ConversationMember:
    m = db.get(ConversationMember, (conv_id, account_id))
    if m is None or m.left_at is not None:
        raise not_found('conversation')
    return m


def is_open(db: Session, c: Conversation) -> bool:
    if c.kind == 'deal':
        return db.get(Deal, c.deal_id).archived_at is None
    return True


def require_open(db: Session, c: Conversation) -> None:
    if not is_open(db, c):
        raise conflict('conversation_closed', 'conversation is read-only: the deal is archived')


def validate_attachments(att: list) -> list:
    """Интерфейс вложений заложен (объекты {kind, object_key, mime, bytes}); загрузка в этом блоке не включена."""
    if att:
        raise conflict('attachments_not_enabled', 'attachments are not enabled yet')
    return []


# ---------- представление ----------
def account_name(db: Session, account_id: uuid.UUID, role: str | None = None) -> str:
    mp = db.get(MechanicProfile, account_id)
    if mp is not None and role != 'requester':
        return mp.display_name
    a = db.get(Account, account_id)
    return (a.name if a and a.name else 'Заказчик')


def message_out(m: Message, me: uuid.UUID) -> dict:
    return {'id': m.id, 'conversation_id': m.conversation_id, 'author_id': m.author_id, 'mine': m.author_id == me,
            'client_msg_id': m.client_msg_id, 'text': m.text, 'attachments': m.attachments or [],
            'created_at': m.created_at}


def deal_context(db: Session, d: Deal) -> dict:
    from .logic import deal_status, sos_number
    ctx = {'deal_id': d.id, 'deal_type': d.type, 'status': deal_status(db, d), 'archived': d.archived_at is not None,
           'sos_id': None, 'sos_number': None, 'service_id': None, 'service_kind': None}
    if d.assignment_id:
        s = db.get(Service, db.get(Assignment, d.assignment_id).service_id)
        sos = db.get(SosRequest, s.sos_id)
        ctx.update(sos_id=sos.id, sos_number=sos_number(sos.number), service_id=s.id, service_kind=s.kind)
    return ctx


def conversation_out(db: Session, c: Conversation, me: uuid.UUID) -> dict:
    my = db.get(ConversationMember, (c.id, me))
    others = db.scalars(select(ConversationMember).where(ConversationMember.conversation_id == c.id,
                                                          ConversationMember.account_id != me,
                                                          ConversationMember.left_at.is_(None)))
    last = db.scalars(select(Message).where(Message.conversation_id == c.id).order_by(Message.id.desc())).first()
    unread = db.scalar(select(func.count()).select_from(Message).where(
        Message.conversation_id == c.id, Message.id > my.last_read_id, Message.author_id != me)) or 0
    out = {'id': c.id, 'kind': c.kind, 'title': c.title, 'my_role': my.role,
           'participants': [{'account_id': o.account_id, 'role': o.role, 'name': account_name(db, o.account_id, o.role)}
                            for o in others],
           'last_message': message_out(last, me) if last else None, 'unread': unread, 'last_read_id': my.last_read_id,
           'open': is_open(db, c), 'updated_at': last.created_at if last else c.created_at, 'deal': None}
    if c.kind == 'deal':
        out['deal'] = deal_context(db, db.get(Deal, c.deal_id))
    return out


# ---------- уведомления ----------
def notify(db: Session, account_id: uuid.UUID | None, kind: str, **data) -> None:
    if account_id is None:
        return
    db.add(Notification(account_id=account_id, kind=kind,
                        data={k: (str(v) if isinstance(v, uuid.UUID) else v) for k, v in data.items() if v is not None}))


def _service_parties(db: Session, service_id) -> tuple[SosRequest, Service, uuid.UUID | None, uuid.UUID | None]:
    s = db.get(Service, service_id)
    sos = db.get(SosRequest, s.sos_id)
    a = db.scalars(select(Assignment).where(Assignment.service_id == s.id, Assignment.ended_at.is_(None))).first()
    d = db.scalars(select(Deal.id).where(Deal.assignment_id == a.id)).first() if a else None
    return sos, s, (a.executor_id if a else None), d


def on_event(db: Session, kind: str, actor, *, sos=None, service=None, deal=None, to=None, data: dict) -> None:
    """Вызывается из logic.log(): кому из участников сообщить о событии (кроме автора действия)."""
    from .logic import sos_number
    if service is not None:
        sos_r, s, executor, deal_id = _service_parties(db, service)
        base = dict(sos_id=sos_r.id, sos_number=sos_number(sos_r.number), service_id=s.id, service_kind=s.kind,
                    deal_id=deal or deal_id)
        if kind == 'offer':
            if sos_r.requester_id != actor:
                notify(db, sos_r.requester_id, 'offer', **base, offer_id=data.get('offer_id'))
        elif kind == 'picked':
            ex = uuid.UUID(str(data['executor_id']))
            if ex != actor:
                notify(db, ex, 'assigned', **base)
        elif kind in ('assignment_replaced', 'assignment_cancelled'):
            ex = uuid.UUID(str(data['executor_id']))
            if ex != actor:
                notify(db, ex, 'unassigned', **{**base, 'deal_id': deal}, reason=kind.split('_', 1)[1])
        elif kind == 'status' and to in NOTIFY_STATUSES:
            for who in {sos_r.requester_id, executor} - {actor, None}:
                notify(db, who, 'status', **base, status=to)
        return
    if deal is not None and kind in ('status', 'quoted', 'quote_sent', 'quote_withdrawn', 'handover_confirmed', 'estimate_sent') and (to in NOTIFY_STATUSES or kind != 'status'):
        d = db.get(Deal, deal)
        for who in {d.requester_id, d.executor_id} - {actor}:
            notify(db, who, 'deal', deal_id=d.id, deal_type=d.type, status=to, event=kind)


def notify_message(db: Session, c: Conversation, m: Message) -> None:
    ctx = deal_context(db, db.get(Deal, c.deal_id)) if c.kind == 'deal' else {}
    for mem in db.scalars(select(ConversationMember).where(ConversationMember.conversation_id == c.id,
                                                            ConversationMember.left_at.is_(None),
                                                            ConversationMember.account_id != m.author_id)):
        role = db.get(ConversationMember, (c.id, m.author_id)).role
        notify(db, mem.account_id, 'message', conversation_id=c.id, message_id=m.id,
               author_name=account_name(db, m.author_id, role), preview=m.text[:PREVIEW],
               deal_id=ctx.get('deal_id'), sos_number=ctx.get('sos_number'))


def notification_view(db: Session, n: Notification, cache: dict) -> dict:
    """Уведомление для клиента + роль ПОЛУЧАТЕЛЯ в этой заявке или сделке (requester / executor) и диалог сделки.
    Считается при чтении из данных заказа, поэтому верно и для ранее сохранённых уведомлений и не зависит от того,
    какая роль сейчас выбрана в приложении (у аккаунта может быть и RIDER, и MECHANIC)."""
    d = n.data or {}
    role, conv = None, d.get('conversation_id')
    try:
        if d.get('sos_id'):
            key = ('sos', d['sos_id'])
            if key not in cache:
                sos = db.get(SosRequest, uuid.UUID(str(d['sos_id'])))
                cache[key] = sos.requester_id if sos else None
            if cache[key] is not None:
                role = 'requester' if cache[key] == n.account_id else 'executor'
        if d.get('deal_id'):
            key = ('deal', d['deal_id'])
            if key not in cache:
                deal = db.get(Deal, uuid.UUID(str(d['deal_id'])))
                c = db.scalars(select(Conversation.id).where(Conversation.deal_id == deal.id)).first() if deal else None
                cache[key] = (deal.requester_id if deal else None, deal.executor_id if deal else None, c)
            req, ex, c = cache[key]
            if role is None and n.account_id in (req, ex):
                role = 'requester' if n.account_id == req else 'executor'
            conv = conv or (str(c) if c else None)
    except (ValueError, TypeError):
        pass
    return {'id': n.id, 'kind': n.kind, 'data': d, 'created_at': n.created_at, 'read_at': n.read_at,
            'role': role, 'conversation_id': conv}
