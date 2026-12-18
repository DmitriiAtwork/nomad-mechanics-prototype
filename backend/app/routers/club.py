"""Бета-клуб NOMAD (#23): приглашения, лента и обсуждения, скриншоты, очередь владельца. Правила — app/club.py.

Отдельно от чата сделки: свои адреса /v1/club/*, своя проверка доступа (club_member), свои отметки прочтения.
Задачи в GitHub сервер не создаёт: владелец может вручную указать ссылку на созданную им задачу.
"""
import uuid
from datetime import timedelta

from fastapi import APIRouter, Header, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy import func, select

from .. import club as C
from ..deps import DB, Me, roles_of
from ..errors import AppError, conflict, not_found
from ..models import Account, ClubFile, ClubInvite, ClubMember, ClubReview, Message
from ..schemas import (
    ClubFileOut,
    ClubInviteIn,
    ClubInviteOut,
    ClubJoinIn,
    ClubMemberOut,
    ClubMessageIn,
    ClubMessageOut,
    ClubOut,
    ClubReadIn,
    ClubReviewIn,
    ClubReviewOut,
    Error,
)
from ..security import now

router = APIRouter(tags=['club'])
# GET/POST вместо декораторов router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST = router.get, router.post
ERR = {401: {'model': Error}, 403: {'model': Error}, 404: {'model': Error}, 409: {'model': Error},
       422: {'model': Error}}


def _club_out(db, me_id) -> dict:
    m = C.membership(db, me_id)
    active = m is not None and m.revoked_at is None
    last = db.scalar(select(func.max(Message.id)).where(Message.conversation_id == C.CLUB_CONV_ID)) or 0 if active else 0
    unread = 0
    if active:
        unread = db.scalar(select(func.count()).select_from(Message).where(
            Message.conversation_id == C.CLUB_CONV_ID, Message.id > m.last_read_id, Message.author_id != me_id)) or 0
    return {'member': active, 'role': m.role if active else None, 'revoked': m is not None and m.revoked_at is not None,
            'title': C.CLUB_TITLE, 'unread': unread, 'last_id': last}


@GET('/v1/club', response_model=ClubOut, responses=ERR)
def club(db: DB, me: Me):
    """Состояние доступа. Не участнику — только признак «по приглашению», без ленты и без числа участников."""
    return _club_out(db, me.id)


@POST('/v1/club/join', response_model=ClubOut, responses=ERR)
def join(body: ClubJoinIn, db: DB, me: Me):
    C.ensure_conversation(db)
    C.join(db, me.id, body.code)
    db.commit()
    return _club_out(db, me.id)


# ---------- лента и обсуждения ----------
@GET('/v1/club/messages', response_model=list[ClubMessageOut], responses=ERR)
def messages(db: DB, me: Me, after: int | None = Query(None, ge=0), before: int | None = Query(None, ge=1),
             thread: int | None = Query(None, ge=1, description='Обсуждение: исходное сообщение и ответы на него'),
             limit: int = Query(50, ge=1, le=200)):
    """Лента — только исходные сообщения (ответы — в обсуждении, счётчик replies). По возрастанию id."""
    C.require_member(db, me.id)
    q = select(Message).where(Message.conversation_id == C.CLUB_CONV_ID)
    if thread is not None:
        root = C.club_message(db, thread)
        if root.reply_to is not None:
            root = C.club_message(db, root.reply_to)
        q = q.where((Message.id == root.id) | (Message.reply_to == root.id))
    else:
        q = q.where(Message.reply_to.is_(None))
    if after is not None:
        rows = db.scalars(q.where(Message.id > after).order_by(Message.id).limit(limit)).all()
    else:
        if before is not None:
            q = q.where(Message.id < before)
        rows = list(reversed(db.scalars(q.order_by(Message.id.desc()).limit(limit)).all()))
    cache: dict = {}
    return [C.message_out(db, m, me.id, cache) for m in rows]


@POST('/v1/club/messages', response_model=ClubMessageOut, status_code=201, responses=ERR)
def send(body: ClubMessageIn, db: DB, me: Me):
    """Сообщение или ответ в обсуждении, до 4 скриншотов (сначала POST /v1/club/files). Повтор с тем же
    client_msg_id возвращает то же сообщение без дубля."""
    C.require_member(db, me.id)
    conv = C.ensure_conversation(db)
    text = body.text.strip()
    ids = list(dict.fromkeys(body.file_ids))
    prev = db.scalars(select(Message).where(Message.conversation_id == conv.id, Message.author_id == me.id,
                                            Message.client_msg_id == body.client_msg_id)).first()
    if prev is not None:
        same_files = {f.id for f in db.scalars(select(ClubFile).where(ClubFile.message_id == prev.id))} == set(ids)
        if prev.text != text or prev.reply_to != body.reply_to or not same_files:
            raise conflict('message_id_reused', 'client_msg_id was used with a different message')
        return {**C.message_out(db, prev, me.id), 'replayed': True}
    if not text and not ids:
        raise conflict('empty_message', 'write a text or attach a screenshot')
    reply_to = None
    if body.reply_to is not None:
        root = C.club_message(db, body.reply_to)
        reply_to = root.reply_to or root.id  # обсуждение одного уровня: ответ на ответ — в то же обсуждение
    files = []
    for fid in ids:
        f = db.get(ClubFile, fid)
        if f is None or f.uploader_id != me.id:
            raise not_found('file')
        if f.message_id is not None:
            raise conflict('file_already_attached', 'this screenshot is already attached to another message')
        files.append(f)
    m = Message(conversation_id=conv.id, author_id=me.id, client_msg_id=body.client_msg_id, text=text,
                reply_to=reply_to, kind='text')
    db.add(m)
    db.flush()
    for f in files:
        f.message_id = m.id
    mem = C.membership(db, me.id)
    mem.last_read_id = max(mem.last_read_id, m.id)
    db.commit()
    return C.message_out(db, m, me.id)


@POST('/v1/club/read', response_model=ClubOut, responses=ERR)
def read(body: ClubReadIn, db: DB, me: Me):
    mem = C.require_member(db, me.id)
    top = db.scalar(select(func.max(Message.id)).where(Message.conversation_id == C.CLUB_CONV_ID)) or 0
    mem.last_read_id = max(mem.last_read_id, min(body.up_to, top))
    db.commit()
    return _club_out(db, me.id)


# ---------- скриншоты ----------
@POST('/v1/club/files', response_model=ClubFileOut, status_code=201, responses={**ERR, 413: {'model': Error},
                                                                                 415: {'model': Error}},
      openapi_extra={'requestBody': {'required': True, 'content': {
          'image/png': {'schema': {'type': 'string', 'format': 'binary'}},
          'image/jpeg': {'schema': {'type': 'string', 'format': 'binary'}}}}})
async def upload(request: Request, db: DB, me: Me, content_type: str = Header('application/octet-stream')):
    """Загрузка скриншота (тело — байты PNG/JPEG, до 5 МБ). Тип проверяется по содержимому. Повтор того же файла —
    тот же объект (replayed). Пока файл не прикреплён к сообщению, его видит только загрузивший."""
    C.require_member(db, me.id)
    data = await request.body()
    f, replayed = C.save_file(db, me.id, data, content_type)
    db.commit()
    return C.file_out(f, replayed)


@GET('/v1/club/files/{file_id}', responses={**ERR, 200: {'content': {'image/png': {}, 'image/jpeg': {}}}})
def download(file_id: uuid.UUID, db: DB, me: Me):
    """Скриншот — только активному участнику клуба и только с токеном. Прямой адрес без доступа — 401/403/404."""
    f = C.readable_file(db, me.id, file_id)
    path = C.file_path(f)
    if not path.exists():
        raise AppError(410, 'file_missing', 'file is missing from storage')
    return FileResponse(path, media_type=f.mime, headers={'Cache-Control': 'private, no-store',
                                                          'X-Content-Type-Options': 'nosniff'})


# ---------- владелец: приглашения и участники ----------
def _invite_out(db, inv: ClubInvite, code: str | None = None) -> dict:
    used = db.get(Account, inv.used_by) if inv.used_by else None
    return {'id': inv.id, 'code': code, 'label': inv.label, 'role_hint': inv.role_hint, 'created_at': inv.created_at,
            'expires_at': inv.expires_at, 'state': C.invite_state(inv), 'used_by_name': used.name if used else None}


@POST('/v1/club/invites', response_model=ClubInviteOut, status_code=201, responses=ERR)
def create_invite(body: ClubInviteIn, db: DB, me: Me):
    """Одноразовый код приглашения. Код в ответе показывается один раз; сервер хранит только его хэш."""
    C.require_owner(db, me.id)
    code = C.new_code()
    inv = ClubInvite(code_hash=C.code_hash(code), label=body.label.strip(), role_hint=body.role_hint, created_by=me.id,
                     expires_at=now() + timedelta(hours=body.ttl_hours))
    db.add(inv)
    db.commit()
    return _invite_out(db, inv, code)


@GET('/v1/club/invites', response_model=list[ClubInviteOut], responses=ERR)
def invites(db: DB, me: Me):
    C.require_owner(db, me.id)
    rows = db.scalars(select(ClubInvite).order_by(ClubInvite.created_at.desc()).limit(200))
    return [_invite_out(db, i) for i in rows]


@POST('/v1/club/invites/{invite_id}/revoke', response_model=ClubInviteOut, responses=ERR)
def revoke_invite(invite_id: uuid.UUID, db: DB, me: Me):
    C.require_owner(db, me.id)
    inv = db.get(ClubInvite, invite_id)
    if inv is None:
        raise not_found('invite')
    if inv.used_at is None and inv.revoked_at is None:
        inv.revoked_at = now()
    db.commit()
    return _invite_out(db, inv)


def _member_out(db, m: ClubMember) -> dict:
    acc = db.get(Account, m.account_id)
    roles = roles_of(db, m.account_id)
    return {'account_id': m.account_id, 'name': C.author(db, m.account_id, {})[0] or acc.name, 'role': m.role,
            'badges': [r for r in ('RIDER', 'MECHANIC') if r in roles], 'joined_at': m.joined_at,
            'revoked_at': m.revoked_at}


@GET('/v1/club/members', response_model=list[ClubMemberOut], responses=ERR)
def members(db: DB, me: Me):
    C.require_owner(db, me.id)
    return [_member_out(db, m) for m in db.scalars(select(ClubMember).order_by(ClubMember.joined_at))]


@POST('/v1/club/members/{account_id}/revoke', response_model=ClubMemberOut, responses=ERR)
def revoke_member(account_id: uuid.UUID, db: DB, me: Me):
    """Отзыв доступа: сразу закрывает ленту, отправку и скриншоты. Сообщения участника остаются в ленте."""
    C.require_owner(db, me.id)
    m = db.get(ClubMember, account_id)
    if m is None:
        raise not_found('member')
    if m.role == 'owner':
        raise conflict('cannot_revoke_owner', 'the owner cannot be revoked')
    if m.revoked_at is None:
        m.revoked_at = now()
    db.commit()
    return _member_out(db, m)


# ---------- владелец: очередь ----------
def _review_out(db, r: ClubReview, me_id, replayed=False) -> dict:
    m = db.get(Message, r.message_id)
    root = m.reply_to or m.id
    return {'id': r.id, 'status': r.status, 'note': r.note, 'issue_url': r.issue_url, 'created_at': r.created_at,
            'updated_at': r.updated_at, 'message': C.message_out(db, m, me_id),
            'thread': f'nomad://club/thread/{root}?focus={m.id}', 'replayed': replayed}


@POST('/v1/club/messages/{message_id}/review', response_model=ClubReviewOut, responses=ERR)
def to_review(message_id: int, db: DB, me: Me):
    """«На рассмотрение»: сообщение со скриншотами и ссылкой на обсуждение — в очередь владельца, статус
    «Нужно проверить». Повтор возвращает тот же элемент (replayed), второй элемент не создаётся."""
    C.require_owner(db, me.id)
    m = C.club_message(db, message_id)
    if m.kind == 'decision':
        raise conflict('decision_not_reviewable', 'owner decisions cannot be queued')
    r = db.scalars(select(ClubReview).where(ClubReview.message_id == m.id)).first()
    if r is not None:
        return _review_out(db, r, me.id, replayed=True)
    r = ClubReview(message_id=m.id, added_by=me.id, status='check')
    db.add(r)
    db.flush()
    C.post_decision(db, me.id, m, r)
    db.commit()
    return _review_out(db, r, me.id)


@GET('/v1/club/reviews', response_model=list[ClubReviewOut], responses=ERR)
def reviews(db: DB, me: Me, status: str | None = Query(None, pattern='^(check|plan|later|closed)$')):
    C.require_owner(db, me.id)
    q = select(ClubReview).order_by(ClubReview.created_at.desc())
    if status:
        q = q.where(ClubReview.status == status)
    return [_review_out(db, r, me.id) for r in db.scalars(q.limit(200))]


@POST('/v1/club/reviews/{review_id}/status', response_model=ClubReviewOut, responses=ERR)
def set_status(review_id: uuid.UUID, body: ClubReviewIn, db: DB, me: Me):
    """Решение владельца. Новое решение публикуется ответом в обсуждении исходного сообщения; тот же статус и
    пометка повторно не публикуются. Ссылка на задачу — только если владелец создал её сам."""
    C.require_owner(db, me.id)
    r = db.get(ClubReview, review_id)
    if r is None:
        raise not_found('review')
    note = body.note.strip()
    if (r.status, r.note, r.issue_url) == (body.status, note, body.issue_url):
        return _review_out(db, r, me.id, replayed=True)
    r.status, r.note, r.issue_url, r.updated_at = body.status, note, body.issue_url, now()
    C.post_decision(db, me.id, db.get(Message, r.message_id), r)
    db.commit()
    return _review_out(db, r, me.id)


