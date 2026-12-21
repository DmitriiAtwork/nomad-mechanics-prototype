"""Модель данных этапа 16 по docs/stage-15/ARCHITECTURE.md (раздел 2).

Деньги — целые в минимальных единицах (тиын) + код валюты. Время — timestamptz (UTC).
Геоданные — PostGIS geography(Point, 4326).
"""
import uuid
from datetime import datetime

from geoalchemy2 import Geography
from sqlalchemy import (ARRAY, BigInteger, Boolean, Identity, CheckConstraint, DateTime, ForeignKey, Index, Integer, SmallInteger, String,
                        Text, UniqueConstraint, func, text)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base
from .enums import (ASSIGNMENT_END, DEAL_TYPES, LOCALES, OFFER_STATUSES, POWERTRAINS, QUOTE_STATUSES, ROLES,
                    SERVICE_KINDS, SERVICE_STATUSES, VEHICLE_CLASSES, VERIFICATION, check)

PK = lambda: mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)  # noqa: E731
TS = lambda **kw: mapped_column(DateTime(timezone=True), server_default=func.now(), **kw)  # noqa: E731


def fk(target: str, nullable: bool = False, **kw):
    return mapped_column(UUID(as_uuid=True), ForeignKey(target, ondelete='RESTRICT'), nullable=nullable, **kw)


# ---------- международная конфигурация ----------
class Country(Base):
    __tablename__ = 'country'
    code: Mapped[str] = mapped_column(String(2), primary_key=True)
    currency: Mapped[str] = mapped_column(String(3), ForeignKey('currency.code'))
    phone_code: Mapped[str] = mapped_column(String(6))
    timezone: Mapped[str] = mapped_column(String(64))
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)


class Currency(Base):
    __tablename__ = 'currency'
    code: Mapped[str] = mapped_column(String(3), primary_key=True)
    minor_units: Mapped[int] = mapped_column(Integer)


class FeeSchedule(Base):
    """K15: сбор райдера и комиссия исполнителя в базисных пунктах (500 = 5%)."""
    __tablename__ = 'fee_schedule'
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    country: Mapped[str] = mapped_column(String(2), ForeignKey('country.code'))
    rider_fee_bp: Mapped[int] = mapped_column(Integer)
    commission_bp: Mapped[int] = mapped_column(Integer)
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    valid_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# ---------- аккаунт и роли (K1) ----------
class Account(Base):
    __tablename__ = 'account'
    __table_args__ = (CheckConstraint(check('locale', LOCALES), name='ck_account_locale'),)
    id: Mapped[uuid.UUID] = PK()
    phone: Mapped[str] = mapped_column(String(16), unique=True)  # E.164, приватно
    name: Mapped[str] = mapped_column(String(80), default='')
    locale: Mapped[str] = mapped_column(String(2), default='ru')
    country: Mapped[str] = mapped_column(String(2), ForeignKey('country.code'), default='KZ')
    created_at: Mapped[datetime] = TS()
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RoleGrant(Base):
    __tablename__ = 'role_grant'
    __table_args__ = (UniqueConstraint('account_id', 'role'), CheckConstraint(check('role', ROLES), name='ck_role'))
    id: Mapped[uuid.UUID] = PK()
    account_id: Mapped[uuid.UUID] = fk('account.id')
    role: Mapped[str] = mapped_column(String(10))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = TS()


class OtpChallenge(Base):
    """Тестовый контур входа: код не отправляется по SMS (SMS — этап 19/21)."""
    __tablename__ = 'otp_challenge'
    id: Mapped[uuid.UUID] = PK()
    phone: Mapped[str] = mapped_column(String(16), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    attempts_left: Mapped[int] = mapped_column(Integer)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = TS()


class RefreshToken(Base):
    __tablename__ = 'refresh_token'
    id: Mapped[uuid.UUID] = PK()
    account_id: Mapped[uuid.UUID] = fk('account.id')
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = TS()


class MechanicProfile(Base):
    __tablename__ = 'mechanic_profile'
    __table_args__ = (CheckConstraint(check('verification', VERIFICATION), name='ck_mp_verification'),
                      Index('ix_mp_base', 'base', postgresql_using='gist'))
    account_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey('account.id'), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(80))
    about: Mapped[str] = mapped_column(Text, default='')
    formats: Mapped[list[str]] = mapped_column(ARRAY(String(10)), default=list)       # mobile / workshop / tow
    classes: Mapped[list[str]] = mapped_column(ARRAY(String(24)), default=list)       # обслуживаемые классы
    powertrains: Mapped[list[str]] = mapped_column(ARRAY(String(8)), default=list)    # ice / ev / hybrid
    base = mapped_column(Geography('POINT', srid=4326, spatial_index=False), nullable=True)
    # этап 18 (#24): публичная точка и адрес — только то, что исполнитель сам опубликовал для карты и маршрута
    public_point = mapped_column(Geography('POINT', srid=4326, spatial_index=False), nullable=True)
    public_address: Mapped[str | None] = mapped_column(String(200), nullable=True)
    radius_km: Mapped[int] = mapped_column(Integer, default=20)
    available: Mapped[bool] = mapped_column(Boolean, default=False)
    verification: Mapped[str] = mapped_column(String(10), default='draft')
    price_from: Mapped[int | None] = mapped_column(BigInteger, nullable=True)  # тиын
    currency: Mapped[str] = mapped_column(String(3), ForeignKey('currency.code'), default='KZT')
    updated_at: Mapped[datetime] = TS(onupdate=func.now())
    # #29: оценки по подтверждённым заказам (счётчики для публичной карточки; строки — в rating)
    rating_sum: Mapped[int] = mapped_column(Integer, default=0, server_default='0')
    rating_count: Mapped[int] = mapped_column(Integer, default=0, server_default='0')


# ---------- техника (R-VEH) ----------
class Vehicle(Base):
    __tablename__ = 'vehicle'
    __table_args__ = (CheckConstraint(check('vclass', VEHICLE_CLASSES), name='ck_vehicle_class'),
                      CheckConstraint(check('powertrain', POWERTRAINS), name='ck_vehicle_powertrain'))
    id: Mapped[uuid.UUID] = PK()
    owner_id: Mapped[uuid.UUID] = fk('account.id', index=True)
    make: Mapped[str] = mapped_column(String(40))
    model: Mapped[str] = mapped_column(String(60))
    year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    mileage_km: Mapped[int | None] = mapped_column(Integer, nullable=True)
    vclass: Mapped[str] = mapped_column(String(24), default='unknown')
    powertrain: Mapped[str] = mapped_column(String(8), default='unknown')
    vin: Mapped[str | None] = mapped_column(String(17), nullable=True)    # приватно, не публикуется
    plate: Mapped[str | None] = mapped_column(String(12), nullable=True)  # приватно, не публикуется
    created_at: Mapped[datetime] = TS()
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# ---------- SOS и независимые услуги ----------
class SosRequest(Base):
    __tablename__ = 'sos_request'
    __table_args__ = (Index('ix_sos_point', 'point', postgresql_using='gist'),)
    id: Mapped[uuid.UUID] = PK()
    number: Mapped[int] = mapped_column(BigInteger, server_default=text("nextval('sos_number_seq')"), unique=True)
    requester_id: Mapped[uuid.UUID] = fk('account.id', index=True)
    vehicle_id: Mapped[uuid.UUID | None] = fk('vehicle.id', nullable=True)
    problem: Mapped[str] = mapped_column(String(40))
    description: Mapped[str] = mapped_column(Text, default='')
    point = mapped_column(Geography('POINT', srid=4326, spatial_index=False), nullable=False)
    landmark: Mapped[str] = mapped_column(String(200), default='')
    created_at: Mapped[datetime] = TS()


class Service(Base):
    __tablename__ = 'service'
    __table_args__ = (CheckConstraint(check('kind', SERVICE_KINDS), name='ck_service_kind'),
                      CheckConstraint(check('status', SERVICE_STATUSES), name='ck_service_status'),
                      CheckConstraint("dest_service_id IS NULL OR kind = 'tow'", name='ck_service_dest_tow'))
    id: Mapped[uuid.UUID] = PK()
    sos_id: Mapped[uuid.UUID] = fk('sos_request.id', index=True)
    seq: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(12), default='searching')
    dest_service_id: Mapped[uuid.UUID | None] = fk('service.id', nullable=True)  # эвакуатор → мастерская этой заявки
    radius_km: Mapped[int] = mapped_column(Integer, default=30)
    created_at: Mapped[datetime] = TS()
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Offer(Base):
    __tablename__ = 'offer'
    __table_args__ = (CheckConstraint(check('status', OFFER_STATUSES), name='ck_offer_status'),
                      Index('uq_offer_active', 'service_id', 'mechanic_id', unique=True,
                            postgresql_where=text("status = 'active'")))
    id: Mapped[uuid.UUID] = PK()
    service_id: Mapped[uuid.UUID] = fk('service.id', index=True)
    mechanic_id: Mapped[uuid.UUID] = fk('account.id')
    price: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3), ForeignKey('currency.code'))
    eta_min: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(Text, default='')
    status: Mapped[str] = mapped_column(String(10), default='active')
    created_at: Mapped[datetime] = TS()


class Assignment(Base):
    """Выбор исполнителя заказчиком. Замена/отмена закрывают запись — история сохраняется."""
    __tablename__ = 'assignment'
    __table_args__ = (CheckConstraint(f"end_reason IS NULL OR {check('end_reason', ASSIGNMENT_END)}", name='ck_asg_end'),
                      Index('uq_assignment_active', 'service_id', unique=True, postgresql_where=text('ended_at IS NULL')))
    id: Mapped[uuid.UUID] = PK()
    service_id: Mapped[uuid.UUID] = fk('service.id', index=True)
    offer_id: Mapped[uuid.UUID] = fk('offer.id')
    executor_id: Mapped[uuid.UUID] = fk('account.id', index=True)
    created_at: Mapped[datetime] = TS()
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    end_reason: Mapped[str | None] = mapped_column(String(10), nullable=True)


class QuoteRequest(Base):
    """Запрос стоимости (экран 07)."""
    __tablename__ = 'quote_request'
    __table_args__ = (CheckConstraint(check('status', QUOTE_STATUSES), name='ck_quote_status'),)
    id: Mapped[uuid.UUID] = PK()
    number: Mapped[int] = mapped_column(BigInteger, server_default=text("nextval('quote_number_seq')"), unique=True)
    requester_id: Mapped[uuid.UUID] = fk('account.id', index=True)
    mechanic_id: Mapped[uuid.UUID] = fk('account.id', index=True)
    vehicle_id: Mapped[uuid.UUID | None] = fk('vehicle.id', nullable=True)
    services: Mapped[list[str]] = mapped_column(ARRAY(String(24)), default=list)
    comment: Mapped[str] = mapped_column(Text, default='')
    status: Mapped[str] = mapped_column(String(10), default='sent')
    quote_price: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    created_at: Mapped[datetime] = TS()


class Deal(Base):
    """R-DEAL: сделка — SOS-услуга с выбранным исполнителем ИЛИ запрос стоимости. Параллельной модели нет."""
    __tablename__ = 'deal'
    __table_args__ = (CheckConstraint(check('type', DEAL_TYPES), name='ck_deal_type'),
                      CheckConstraint("(assignment_id IS NOT NULL)::int + (quote_request_id IS NOT NULL)::int = 1",
                                      name='ck_deal_exactly_one'),
                      CheckConstraint("(type = 'sos_service') = (assignment_id IS NOT NULL)", name='ck_deal_type_ref'))
    id: Mapped[uuid.UUID] = PK()
    type: Mapped[str] = mapped_column(String(12))
    assignment_id: Mapped[uuid.UUID | None] = fk('assignment.id', nullable=True, unique=True)
    quote_request_id: Mapped[uuid.UUID | None] = fk('quote_request.id', nullable=True, unique=True)
    requester_id: Mapped[uuid.UUID] = fk('account.id', index=True)
    executor_id: Mapped[uuid.UUID] = fk('account.id', index=True)
    currency: Mapped[str] = mapped_column(String(3), ForeignKey('currency.code'))
    created_at: Mapped[datetime] = TS()
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    archive_reason: Mapped[str | None] = mapped_column(String(20), nullable=True)


class EstimateVersion(Base):
    __tablename__ = 'estimate_version'
    __table_args__ = (UniqueConstraint('deal_id', 'version'),)
    id: Mapped[uuid.UUID] = PK()
    deal_id: Mapped[uuid.UUID] = fk('deal.id', index=True)
    version: Mapped[int] = mapped_column(Integer)
    lines: Mapped[list] = mapped_column(JSONB)
    amount: Mapped[int] = mapped_column(BigInteger)  # тиын, без сбора
    currency: Mapped[str] = mapped_column(String(3), ForeignKey('currency.code'))
    created_by: Mapped[uuid.UUID] = fk('account.id')
    created_at: Mapped[datetime] = TS()
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    approved_by: Mapped[uuid.UUID | None] = fk('account.id', nullable=True)


class WorkOrder(Base):
    """Заказ-наряд: создаётся при первом согласовании и не пересоздаётся при новых версиях."""
    __tablename__ = 'work_order'
    id: Mapped[uuid.UUID] = PK()
    deal_id: Mapped[uuid.UUID] = fk('deal.id', unique=True)
    number: Mapped[str] = mapped_column(String(32), unique=True)
    base_version: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = TS()


class Event(Base):
    """Журнал событий и переходов статусов: основа истории и аудита."""
    __tablename__ = 'event'
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    sos_id: Mapped[uuid.UUID | None] = fk('sos_request.id', nullable=True, index=True)
    service_id: Mapped[uuid.UUID | None] = fk('service.id', nullable=True, index=True)
    deal_id: Mapped[uuid.UUID | None] = fk('deal.id', nullable=True, index=True)
    actor_id: Mapped[uuid.UUID | None] = fk('account.id', nullable=True)
    kind: Mapped[str] = mapped_column(String(24))
    from_status: Mapped[str | None] = mapped_column(String(12), nullable=True)
    to_status: Mapped[str | None] = mapped_column(String(12), nullable=True)
    data: Mapped[dict] = mapped_column(JSONB, default=dict)
    at: Mapped[datetime] = TS()


class IdempotencyRecord(Base):
    __tablename__ = 'idempotency_record'
    scope: Mapped[str] = mapped_column(String(64), primary_key=True)   # id аккаунта или 'anon'
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    method: Mapped[str] = mapped_column(String(8))
    path: Mapped[str] = mapped_column(String(300))
    body_hash: Mapped[str] = mapped_column(String(64))
    status_code: Mapped[int] = mapped_column(Integer)
    response: Mapped[dict | list | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = TS()


# ---------- этап 19 (#27): чат по сделке и уведомления внутри приложения ----------
class Conversation(Base):
    """Диалог. kind='deal' — переписка по сделке (R-DEAL); 'group' — заложено для бета-клуба (#23)."""
    __tablename__ = 'conversation'
    __table_args__ = (CheckConstraint("kind IN ('deal','group')", name='ck_conversation_kind'),
                      CheckConstraint("(kind = 'deal') = (deal_id IS NOT NULL)", name='ck_conversation_deal'))
    id: Mapped[uuid.UUID] = PK()
    kind: Mapped[str] = mapped_column(String(12))
    deal_id: Mapped[uuid.UUID | None] = fk('deal.id', nullable=True, unique=True)
    title: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = TS()


class ConversationMember(Base):
    __tablename__ = 'conversation_member'
    __table_args__ = (CheckConstraint("role IN ('requester','executor','member','moderator')", name='ck_member_role'),
                      Index('ix_member_account', 'account_id'))
    conversation_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey('conversation.id', ondelete='CASCADE'),
                                                       primary_key=True)
    account_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey('account.id', ondelete='RESTRICT'),
                                                  primary_key=True)
    role: Mapped[str] = mapped_column(String(12))
    last_read_id: Mapped[int] = mapped_column(BigInteger, default=0, server_default='0')
    joined_at: Mapped[datetime] = TS()
    left_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Message(Base):
    __tablename__ = 'message'
    __table_args__ = (UniqueConstraint('conversation_id', 'author_id', 'client_msg_id', name='uq_message_client_id'),
                      CheckConstraint("kind IN ('text','decision')", name='ck_message_kind'),
                      Index('ix_message_conv', 'conversation_id', 'id'))
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    conversation_id: Mapped[uuid.UUID] = fk('conversation.id')
    author_id: Mapped[uuid.UUID] = fk('account.id')
    client_msg_id: Mapped[str] = mapped_column(String(80))
    text: Mapped[str] = mapped_column(Text)
    attachments: Mapped[list] = mapped_column(JSONB, default=list, server_default='[]')
    # #23 (0006): ответ в обсуждении и вид сообщения ('text' — участник, 'decision' — решение владельца по очереди)
    reply_to: Mapped[int | None] = mapped_column(BigInteger, ForeignKey('message.id', ondelete='RESTRICT'), nullable=True)
    kind: Mapped[str] = mapped_column(String(10), default='text', server_default='text')
    created_at: Mapped[datetime] = TS()


class Notification(Base):
    __tablename__ = 'notification'
    __table_args__ = (Index('ix_notification_account', 'account_id', 'id'),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    account_id: Mapped[uuid.UUID] = fk('account.id')
    kind: Mapped[str] = mapped_column(String(16))
    data: Mapped[dict] = mapped_column(JSONB, default=dict, server_default='{}')
    created_at: Mapped[datetime] = TS()
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Rating(Base):
    """Оценка исполнителя заказчиком по подтверждённой сделке (одна на сделку)."""
    __tablename__ = 'rating'
    __table_args__ = (CheckConstraint('stars BETWEEN 1 AND 5', name='ck_rating_stars'), Index('ix_rating_ratee', 'ratee_id'))
    id: Mapped[uuid.UUID] = PK()
    deal_id: Mapped[uuid.UUID] = fk('deal.id', unique=True)
    rater_id: Mapped[uuid.UUID] = fk('account.id')
    ratee_id: Mapped[uuid.UUID] = fk('account.id')
    stars: Mapped[int] = mapped_column(SmallInteger)
    comment: Mapped[str] = mapped_column(Text, default='', server_default='')
    created_at: Mapped[datetime] = TS()


class Handover(Base):
    """A3: одноразовый код прибытия/передачи по сделке. Не меняет статус услуги, смету и оплату."""
    __tablename__ = 'handover'
    deal_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey('deal.id', ondelete='RESTRICT'), primary_key=True)
    code: Mapped[str] = mapped_column(String(6))
    attempts: Mapped[int] = mapped_column(SmallInteger, default=0, server_default='0')
    created_at: Mapped[datetime] = TS()
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# ---------- #23: Бета-клуб NOMAD — закрытая группа, приглашения, скриншоты, очередь владельца ----------
CLUB_REVIEW_STATUSES = ('check', 'plan', 'later', 'closed')


class ClubMember(Base):
    """Членство в клубе. Не зависит от активной роли (RIDER/MECHANIC). owner — управляет доступом и очередью."""
    __tablename__ = 'club_member'
    __table_args__ = (CheckConstraint("role IN ('owner','member')", name='ck_club_member_role'),)
    account_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey('account.id', ondelete='RESTRICT'),
                                                  primary_key=True)
    role: Mapped[str] = mapped_column(String(8), default='member')
    invite_id: Mapped[uuid.UUID | None] = fk('club_invite.id', nullable=True)
    joined_at: Mapped[datetime] = TS()
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_read_id: Mapped[int] = mapped_column(BigInteger, default=0, server_default='0')


class ClubInvite(Base):
    """Одноразовое приглашение. Код показывается владельцу один раз; в БД — только SHA-256 кода."""
    __tablename__ = 'club_invite'
    __table_args__ = (CheckConstraint("role_hint IN ('rider','mechanic','any')", name='ck_club_invite_role'),)
    id: Mapped[uuid.UUID] = PK()
    code_hash: Mapped[str] = mapped_column(String(64), unique=True)
    label: Mapped[str] = mapped_column(String(80), default='')
    role_hint: Mapped[str] = mapped_column(String(8), default='any')
    created_by: Mapped[uuid.UUID] = fk('account.id')
    created_at: Mapped[datetime] = TS()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    used_by: Mapped[uuid.UUID | None] = fk('account.id', nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ClubFile(Base):
    """Скриншот в закрытом хранилище (папка CLUB_DIR). Отдаётся только активным участникам клуба."""
    __tablename__ = 'club_file'
    __table_args__ = (Index('ix_club_file_dedup', 'uploader_id', 'sha256'),)
    id: Mapped[uuid.UUID] = PK()
    uploader_id: Mapped[uuid.UUID] = fk('account.id')
    mime: Mapped[str] = mapped_column(String(20))
    bytes: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64))
    message_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey('message.id', ondelete='RESTRICT'), nullable=True)
    created_at: Mapped[datetime] = TS()


class ClubReview(Base):
    """Элемент очереди владельца: одно сообщение — один элемент (повтор не плодит записи)."""
    __tablename__ = 'club_review'
    __table_args__ = (CheckConstraint(check('status', CLUB_REVIEW_STATUSES), name='ck_club_review_status'),)
    id: Mapped[uuid.UUID] = PK()
    message_id: Mapped[int] = mapped_column(BigInteger, ForeignKey('message.id', ondelete='RESTRICT'), unique=True)
    added_by: Mapped[uuid.UUID] = fk('account.id')
    status: Mapped[str] = mapped_column(String(8), default='check')
    note: Mapped[str] = mapped_column(Text, default='', server_default='')
    issue_url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    created_at: Mapped[datetime] = TS()
    updated_at: Mapped[datetime] = TS()


class ClubJoinFail(Base):
    """#30 (B-024): неудачный ввод кода приглашения. Не больше CLUB_JOIN_FAIL_LIMIT за час на аккаунт."""
    __tablename__ = 'club_join_fail'
    __table_args__ = (Index('ix_club_join_fail_account_at', 'account_id', 'at'),)
    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    account_id: Mapped[uuid.UUID] = fk('account.id')
    reason: Mapped[str] = mapped_column(String(16))
    at: Mapped[datetime] = TS()
