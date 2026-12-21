"""Бета-клуб NOMAD (#23): правила доступа, приглашения, файлы, представление сообщений.

Доступ решает только сервер: активная запись club_member (revoked_at IS NULL). Активная роль RIDER/MECHANIC не влияет.
Не участник и отозванный участник не читают ленту, не пишут и не открывают скриншот даже по прямому адресу.
Лента клуба хранится в общей таблице message (conversation.kind='group'), но чат сделки её не видит: там доступ
по conversation_member, а участники клуба туда не добавляются.
"""
import hashlib
import secrets
import uuid
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .config import get_settings
from .deps import roles_of
from .errors import AppError, conflict, forbidden, not_found
from .models import (
    Account,
    ClubFile,
    ClubInvite,
    ClubJoinFail,
    ClubMember,
    ClubReview,
    Conversation,
    MechanicProfile,
    Message,
)
from .security import now
from .storage import club_storage

CLUB_TITLE = 'Бета-клуб NOMAD'
CLUB_CONV_ID = uuid.uuid5(uuid.NAMESPACE_URL, 'nomad-mechanics:beta-club')
STATUS_RU = {'check': 'Нужно проверить', 'plan': 'В план', 'later': 'Позже', 'closed': 'Закрыто'}
# Без похожих символов (0/O, 1/I/L): код диктуют и вводят вручную
ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
MAGIC = {b'\x89PNG\r\n\x1a\n': 'image/png', b'\xff\xd8\xff': 'image/jpeg'}


def ensure_conversation(db: Session) -> Conversation:
    db.execute(insert(Conversation).values(id=CLUB_CONV_ID, kind='group', title=CLUB_TITLE).on_conflict_do_nothing())
    return db.get(Conversation, CLUB_CONV_ID)


# ---------- доступ ----------
def membership(db: Session, me_id: uuid.UUID) -> ClubMember | None:
    return db.get(ClubMember, me_id)


def require_member(db: Session, me_id: uuid.UUID) -> ClubMember:
    m = membership(db, me_id)
    if m is None:
        raise forbidden('club_access_denied', 'beta club is available by invitation only')
    if m.revoked_at is not None:
        raise forbidden('club_access_revoked', 'club access was revoked by the owner')
    return m


def require_owner(db: Session, me_id: uuid.UUID) -> ClubMember:
    m = require_member(db, me_id)
    if m.role != 'owner':
        raise forbidden('club_owner_only', 'only the club owner can do this')
    return m


# ---------- приглашения ----------
def new_code() -> str:
    raw = ''.join(secrets.choice(ALPHABET) for _ in range(8))
    return f'NMC-{raw[:4]}-{raw[4:]}'


def code_hash(code: str) -> str:
    norm = ''.join(ch for ch in code.upper() if ch.isalnum())
    norm = norm.removeprefix('NMC')
    return hashlib.sha256(f'nmc-club:{norm}'.encode()).hexdigest()


def invite_state(inv: ClubInvite) -> str:
    if inv.revoked_at is not None:
        return 'revoked'
    if inv.used_at is not None:
        return 'used'
    if inv.expires_at <= now():
        return 'expired'
    return 'active'


def _fail(db: Session, me_id: uuid.UUID, reason: str, err: AppError) -> AppError:
    """Неудачный ввод записывается отдельно от основной транзакции и не откатывается вместе с ошибкой."""
    db.rollback()
    db.add(ClubJoinFail(account_id=me_id, reason=reason[:16]))
    db.commit()
    return err


def join(db: Session, me_id: uuid.UUID, code: str) -> ClubMember:
    """Вход по приглашению. Повторный вход тем же кодом — то же членство. Код другого участника, истёкший или
    отозванный — отказ. Отозванного участника возвращает только новое приглашение владельца.
    B-024: после CLUB_JOIN_FAIL_LIMIT неудачных вводов за час — 429, даже верный код (перебор кодов)."""
    limit = get_settings().club_join_fail_limit
    fails = db.scalar(select(func.count()).select_from(ClubJoinFail).where(
        ClubJoinFail.account_id == me_id, ClubJoinFail.at > now() - timedelta(hours=1))) or 0
    if fails >= limit:
        raise AppError(429, 'invite_attempts_exceeded', 'too many wrong invitation codes, try again later',
                       {'retry_after_minutes': 60})
    inv = db.scalars(select(ClubInvite).where(ClubInvite.code_hash == code_hash(code)).with_for_update()).first()
    if inv is None:
        raise _fail(db, me_id, 'not_found', AppError(404, 'invite_not_found', 'invitation code not found',
                                                     {'attempts_left': max(0, limit - fails - 1)}))
    m = membership(db, me_id)
    if inv.used_by == me_id:
        if m is not None and m.revoked_at is not None and m.invite_id == inv.id:
            raise forbidden('club_access_revoked', 'club access was revoked by the owner')
        return m
    st = invite_state(inv)
    if st != 'active':
        raise _fail(db, me_id, st, conflict(f'invite_{st}', f'invitation is {st}'))
    if m is not None and m.revoked_at is None:
        return m  # уже участник: приглашение не расходуется
    inv.used_at, inv.used_by = now(), me_id
    if m is None:
        m = ClubMember(account_id=me_id, role='member', invite_id=inv.id)
        db.add(m)
    else:  # отозванный участник по новому приглашению владельца
        m.revoked_at, m.invite_id = None, inv.id
    db.flush()
    return m


# ---------- файлы ----------
def sniff(data: bytes) -> str:
    for sig, mime in MAGIC.items():
        if data.startswith(sig):
            return mime
    raise AppError(415, 'unsupported_file', 'only PNG or JPEG screenshots are accepted')


def save_file(db: Session, me_id: uuid.UUID, data: bytes, declared: str) -> tuple[ClubFile, bool]:
    if not data:
        raise AppError(422, 'empty_file', 'file is empty')
    if len(data) > get_settings().club_max_bytes:
        raise AppError(413, 'file_too_large', 'screenshot is larger than the limit',
                       {'max_bytes': get_settings().club_max_bytes})
    mime = sniff(data)
    if declared and declared.split(';')[0].strip().lower() not in (mime, 'application/octet-stream'):
        raise AppError(415, 'unsupported_file', 'content type does not match the file')
    digest = hashlib.sha256(data).hexdigest()
    prev = db.scalars(select(ClubFile).where(ClubFile.uploader_id == me_id, ClubFile.sha256 == digest,
                                             ClubFile.message_id.is_(None))).first()
    if prev is not None:  # повтор загрузки после обрыва (ещё не прикреплён) — тот же файл; прикреплённый — новый объект
        return prev, True
    f = ClubFile(uploader_id=me_id, mime=mime, bytes=len(data), sha256=digest)
    db.add(f)
    db.flush()
    club_storage().put(str(f.id), data, mime)   # до commit: строка в БД ⇒ объект в хранилище уже есть
    return f, False


def readable_file(db: Session, me_id: uuid.UUID, file_id: uuid.UUID) -> ClubFile:
    """Файл видят активные участники, если он прикреплён к сообщению; неприкреплённый — только загрузивший."""
    require_member(db, me_id)
    f = db.get(ClubFile, file_id)
    if f is None or (f.message_id is None and f.uploader_id != me_id):
        raise not_found('file')
    return f


def file_bytes(f: ClubFile) -> bytes | None:
    return club_storage().get(str(f.id))


def file_out(f: ClubFile, replayed: bool = False) -> dict:
    return {'id': f.id, 'mime': f.mime, 'bytes': f.bytes, 'url': f'/v1/club/files/{f.id}', 'replayed': replayed}


# ---------- представление ----------
def author(db: Session, account_id: uuid.UUID, cache: dict) -> tuple[str, list[str]]:
    if account_id not in cache:
        acc = db.get(Account, account_id)
        mp = db.get(MechanicProfile, account_id)
        roles = roles_of(db, account_id)
        name = (mp.display_name if mp is not None and 'MECHANIC' in roles else None) or (acc.name if acc else '') or '—'
        badges = [r for r in ('RIDER', 'MECHANIC') if r in roles]
        cm = db.get(ClubMember, account_id)
        if cm is not None and cm.role == 'owner':
            badges = ['OWNER', *badges]
        cache[account_id] = (name, badges)
    return cache[account_id]


def review_ref(r: ClubReview | None) -> dict | None:
    return None if r is None else {'id': r.id, 'status': r.status, 'note': r.note, 'issue_url': r.issue_url}


def message_out(db: Session, m: Message, me_id: uuid.UUID, cache: dict | None = None) -> dict:
    cache = {} if cache is None else cache
    name, badges = author(db, m.author_id, cache)
    files = db.scalars(select(ClubFile).where(ClubFile.message_id == m.id).order_by(ClubFile.created_at)).all()
    replies = db.scalar(select(func.count()).select_from(Message).where(Message.reply_to == m.id)) or 0
    rv = db.scalars(select(ClubReview).where(ClubReview.message_id == m.id)).first()
    return {'id': m.id, 'author_id': m.author_id, 'author_name': name, 'author_badges': badges,
            'mine': m.author_id == me_id, 'client_msg_id': m.client_msg_id, 'kind': m.kind, 'text': m.text,
            'reply_to': m.reply_to, 'replies': replies, 'attachments': [file_out(f) for f in files],
            'review': review_ref(rv), 'created_at': m.created_at}


def club_message(db: Session, message_id: int) -> Message:
    m = db.get(Message, message_id)
    if m is None or m.conversation_id != CLUB_CONV_ID:
        raise not_found('message')
    return m


def post_decision(db: Session, owner_id: uuid.UUID, root: Message, r: ClubReview) -> Message:
    """Решение владельца — ответ в обсуждении исходного сообщения: участник видит его там, где писал."""
    text = f'Решение владельца: «{STATUS_RU[r.status]}».'
    if r.note:
        text += f' {r.note}'
    if r.issue_url:
        text += f' Задача: {r.issue_url}'
    d = Message(conversation_id=CLUB_CONV_ID, author_id=owner_id, client_msg_id=f'decision:{uuid.uuid4()}',
                text=text, kind='decision', reply_to=root.reply_to or root.id)
    db.add(d)
    db.flush()
    return d
