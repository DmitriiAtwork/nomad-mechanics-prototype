"""Схемы запросов и ответов API /v1 (попадают в OpenAPI)."""
import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .enums import LOCALES, POWERTRAINS, SERVICE_KINDS, VEHICLE_CLASSES

Role = Literal['RIDER', 'MECHANIC']
Kind = Literal['mobile', 'workshop', 'tow']
VClass = Literal[VEHICLE_CLASSES]  # type: ignore[valid-type]
Power = Literal[POWERTRAINS]  # type: ignore[valid-type]
Locale = Literal[LOCALES]  # type: ignore[valid-type]


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid')


class Money(BaseModel):
    amount: int = Field(description='Сумма в минимальных единицах валюты (тиын для KZT)')
    currency: str = Field(examples=['KZT'])


class Error(BaseModel):
    code: str
    message: str
    details: object | None = None


class Point(Strict):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


# ---------- вход (тестовый контур) ----------
class OtpRequest(Strict):
    phone: str = Field(pattern=r'^\+[1-9]\d{7,14}$', examples=['+447700900001'], description='E.164')


class OtpRequestOut(BaseModel):
    sent: bool = Field(description='false: SMS не отправляется (тестовый контур; в закрытой бете код выдаёт владелец)')
    test_code: str | None = Field(None, description='Только в APP_ENV=local/test')
    expires_at: datetime


class OtpVerify(Strict):
    phone: str = Field(pattern=r'^\+[1-9]\d{7,14}$')
    code: str = Field(pattern=r'^\d{6}$')
    name: str | None = Field(None, max_length=80)


class Tokens(BaseModel):
    access_token: str
    access_expires_at: datetime
    refresh_token: str
    token_type: str = 'bearer'
    account_id: uuid.UUID
    created: bool = False


class RefreshIn(Strict):
    refresh_token: str


# ---------- аккаунт ----------
class Me(BaseModel):
    id: uuid.UUID
    phone: str
    name: str
    locale: str
    country: str
    roles: list[Role]
    mechanic_verification: str | None = None


class MePatch(Strict):
    name: str | None = Field(None, max_length=80)
    locale: Locale | None = None


# ---------- профиль механика ----------
class MechanicProfileIn(Strict):
    display_name: str = Field(min_length=2, max_length=80)
    about: str = Field('', max_length=1000)
    formats: list[Kind] = Field(min_length=1)
    classes: list[VClass] = Field(default_factory=list, description='Пусто — все классы')
    powertrains: list[Literal['ice', 'ev', 'hybrid']] = Field(min_length=1)
    base: Point
    radius_km: int = Field(20, ge=1, le=300)
    price_from: int | None = Field(None, ge=0, description='Тиын')
    public_point: Point | None = Field(None, description='Публичная точка для карты и маршрута (этап 18); не база')
    public_address: str | None = Field(None, max_length=200, description='Публичный адрес (этап 18)')


class MechanicPublic(BaseModel):
    """Открытые поля профиля. Телефон, документы и точный адрес базы сюда не попадают."""
    id: uuid.UUID
    display_name: str
    about: str
    formats: list[str]
    classes: list[str]
    powertrains: list[str]
    radius_km: int
    available: bool
    verified: bool
    price_from: Money | None = None
    public_point: Point | None = Field(None, description='Опубликованная точка; null — точка не опубликована')
    public_address: str | None = Field(None, description='Опубликованный адрес; null — адрес не опубликован')
    rating: dict | None = Field(None, description='{avg, count} по подтверждённым заказам; null — оценок нет (#29)')


class MechanicOwn(MechanicPublic):
    verification: str
    base: Point | None


class Availability(Strict):
    available: bool


class SearchHit(MechanicPublic):
    distance_m: int
    compatibility: Literal['match', 'needs_confirmation']


# ---------- гараж ----------
class VehicleIn(Strict):
    make: str = Field(min_length=1, max_length=40)
    model: str = Field(min_length=1, max_length=60)
    year: int | None = Field(None, ge=1900, le=2100)
    mileage_km: int | None = Field(None, ge=0)
    vclass: VClass = 'unknown'
    powertrain: Power = 'unknown'
    vin: str | None = Field(None, max_length=17)
    plate: str | None = Field(None, max_length=12)


class VehiclePatch(Strict):
    make: str | None = Field(None, min_length=1, max_length=40)
    model: str | None = Field(None, min_length=1, max_length=60)
    year: int | None = Field(None, ge=1900, le=2100)
    mileage_km: int | None = Field(None, ge=0)
    vclass: VClass | None = None
    powertrain: Power | None = None
    vin: str | None = Field(None, max_length=17)
    plate: str | None = Field(None, max_length=12)


class VehicleOwn(BaseModel):
    id: uuid.UUID
    make: str
    model: str
    year: int | None
    mileage_km: int | None
    vclass: str
    powertrain: str
    vin: str | None
    plate: str | None
    created_at: datetime


class VehicleShared(BaseModel):
    """Что видит исполнитель: без VIN и госномера."""
    make: str
    model: str
    year: int | None
    vclass: str
    powertrain: str


# ---------- SOS ----------
class SosIn(Strict):
    vehicle_id: uuid.UUID | None = None
    problem: str = Field(min_length=2, max_length=40, examples=['chain'])
    description: str = Field('', max_length=2000)
    point: Point
    landmark: str = Field('', max_length=200)
    services: list[Kind] = Field(min_length=1, max_length=3, description='Независимые услуги заявки')
    radius_km: int = Field(30, ge=1, le=300)


class OfferIn(Strict):
    price: int = Field(gt=0, description='Тиын')
    eta_min: int = Field(ge=1, le=24 * 60)
    comment: str = Field('', max_length=500)


class PickIn(Strict):
    offer_id: uuid.UUID


class ActionIn(Strict):
    action: Literal['depart', 'arrive', 'load', 'deliver', 'receive', 'start', 'complete']


class EventOut(BaseModel):
    kind: str
    from_status: str | None
    to_status: str | None
    actor_id: uuid.UUID | None
    data: dict
    at: datetime


class OfferOut(BaseModel):
    id: uuid.UUID
    service_id: uuid.UUID
    mechanic: MechanicPublic
    price: Money
    eta_min: int
    comment: str
    status: str
    created_at: datetime


class AssignmentOut(BaseModel):
    id: uuid.UUID
    executor_id: uuid.UUID
    executor_name: str
    offer_id: uuid.UUID
    created_at: datetime
    ended_at: datetime | None
    end_reason: str | None
    deal_id: uuid.UUID | None


class ServiceOut(BaseModel):
    id: uuid.UUID
    sos_id: uuid.UUID
    code: str = Field(description='S1, S2… внутри заявки')
    kind: str
    status: str
    dest_service_id: uuid.UUID | None
    radius_km: int
    created_at: datetime
    cancelled_at: datetime | None
    assignment: AssignmentOut | None
    history: list[AssignmentOut] = Field(description='Все назначения, включая заменённые и отменённые')
    offers: list[OfferOut] | None = Field(None, description='Только для заказчика')
    receive_blocked_reason: str | None = Field(None, description='Мастерская: почему приём пока недоступен (D-037)')


class SosOut(BaseModel):
    id: uuid.UUID
    number: str
    requester_id: uuid.UUID
    vehicle: VehicleShared | None
    problem: str
    description: str
    point: Point
    landmark: str
    created_at: datetime
    services: list[ServiceOut]
    events: list[EventOut]


class FeedItem(BaseModel):
    """Открытая услуга для исполнителя: без имени и телефона заказчика, позиция огрублена до ~1 км."""
    service_id: uuid.UUID
    sos_number: str
    kind: str
    status: str
    problem: str
    vehicle: VehicleShared | None
    approx_point: Point
    distance_m: int
    created_at: datetime
    my_offer: OfferOut | None


# ---------- сделка, сметы, заказ-наряд ----------
class EstimateLine(Strict):
    kind: Literal['work', 'part']
    title: str = Field(min_length=1, max_length=120)
    qty: int = Field(1, ge=1, le=1000)
    unit_price: int = Field(ge=0, description='Тиын')


class EstimateIn(Strict):
    lines: list[EstimateLine] = Field(min_length=1, max_length=100)


class EstimateOut(BaseModel):
    id: uuid.UUID
    version: int
    lines: list[dict]
    amount: Money
    totals: dict = Field(description='K15: база, сбор райдера, итог, комиссия, к выплате')
    created_at: datetime
    approved_at: datetime | None


class WorkOrderOut(BaseModel):
    id: uuid.UUID
    number: str
    base_version: int
    created_at: datetime


class DealOut(BaseModel):
    id: uuid.UUID
    type: str
    status: str
    service_id: uuid.UUID | None
    service_kind: str | None = Field(None, description='#29: вид услуги SOS-сделки')
    sos_id: uuid.UUID | None = None
    sos_number: str | None = None
    problem: str | None = None
    created_at: datetime | None = None
    quote_request_id: uuid.UUID | None
    requester_id: uuid.UUID
    executor_id: uuid.UUID
    currency: str
    archived_at: datetime | None
    archive_reason: str | None
    estimates: list[EstimateOut]
    work_order: WorkOrderOut | None
    events: list[EventOut]
    rating: dict | None = Field(None, description='Оценка заказчика {stars, comment, created_at} (#29)')


class HandoverOut(BaseModel):
    code: str | None = Field(description='Код — только заказчику; исполнителю null')
    confirmed_at: datetime | None
    attempts_left: int


class HandoverIn(Strict):
    code: str = Field(pattern=r'^[0-9]{6}$')


class RatingIn(Strict):
    stars: int = Field(ge=1, le=5)
    comment: str = Field('', max_length=500)


class ApproveIn(Strict):
    version: int = Field(ge=1, description='Согласуется только последняя версия')


class QuoteIn(Strict):
    mechanic_id: uuid.UUID
    vehicle_id: uuid.UUID | None = None
    services: list[str] = Field(min_length=1, max_length=10)
    comment: str = Field('', max_length=1000)


class QuotePriceIn(Strict):
    price: int = Field(gt=0, description='Тиын')


class QuoteOut(BaseModel):
    id: uuid.UUID
    number: str
    requester_id: uuid.UUID
    mechanic_id: uuid.UUID
    services: list[str]
    comment: str
    status: str
    quote_price: Money | None
    deal_id: uuid.UUID
    created_at: datetime


class VerificationDecision(Strict):
    decision: Literal['approve', 'reject']


KINDS = SERVICE_KINDS


# ---------- маршрут (этап 18, R-ROUTE-2) ----------
class RouteConfig(BaseModel):
    provider: str = Field(description="'none' — поставщик не настроен; иначе имя OSRM-совместимого поставщика")
    available: bool
    allow_device_origin: bool = Field(description='false: старт маршрута — синтетическая точка; геопозиция '
                                                  'устройства поставщику не передаётся (до решения владельца)')
    synthetic_origin: Point
    attribution: str


class RouteOut(BaseModel):
    provider: str
    distance_m: int
    duration_s: int
    origin: Point
    destination: Point
    origin_synthetic: bool
    geometry: list[list[float]] = Field(description='Линия маршрута [[lon, lat], …] по дорожной сети')
    attribution: str


# ---------- этап 19 (#27): чат и уведомления ----------
class AttachmentRef(Strict):
    """Интерфейс вложения (объект хранилища). В этом блоке загрузка не включена: сервер принимает только []."""
    kind: Literal['image', 'file']
    object_key: str = Field(max_length=200)
    mime: str = Field(max_length=80)
    bytes: int = Field(ge=0)


class MessageIn(Strict):
    client_msg_id: str = Field(min_length=8, max_length=80, description='UUID клиента: повтор с тем же id не создаёт дубль')
    text: str = Field(min_length=1, max_length=2000)
    attachments: list[AttachmentRef] = Field(default_factory=list)


class MessageOut(BaseModel):
    id: int = Field(description='Порядок сообщений в диалоге; курсор after/before')
    conversation_id: uuid.UUID
    author_id: uuid.UUID
    mine: bool
    client_msg_id: str
    text: str
    attachments: list[dict]
    created_at: datetime
    replayed: bool = False


class Participant(BaseModel):
    account_id: uuid.UUID
    role: str
    name: str


class ConversationDeal(BaseModel):
    deal_id: uuid.UUID
    deal_type: str
    status: str
    archived: bool
    sos_id: uuid.UUID | None
    sos_number: str | None
    service_id: uuid.UUID | None
    service_kind: str | None


class ConversationOut(BaseModel):
    id: uuid.UUID
    kind: str
    title: str | None
    my_role: str
    participants: list[Participant]
    last_message: MessageOut | None
    unread: int
    last_read_id: int
    open: bool = Field(description='false — сделка в архиве, переписка только для чтения')
    updated_at: datetime
    deal: ConversationDeal | None


class ReadIn(Strict):
    up_to: int = Field(ge=0, description='id последнего прочитанного сообщения')


class NotificationOut(BaseModel):
    id: int = Field(description='Курсор: GET /v1/notifications?after=<id>')
    kind: Literal['message', 'offer', 'assigned', 'unassigned', 'status', 'deal']
    data: dict
    created_at: datetime
    read_at: datetime | None
    role: Literal['requester', 'executor'] | None = Field(
        description='Роль получателя в этой заявке или сделке (не выбранная в приложении роль): куда вести переход')
    conversation_id: uuid.UUID | None = Field(description='Диалог сделки, если есть')


class NotificationsOut(BaseModel):
    items: list[NotificationOut]
    unread: int = Field(description='Непрочитанные уведомления')
    unread_messages: int = Field(description='Непрочитанные сообщения во всех диалогах')
    cursor: int = Field(description='Наибольший id уведомления аккаунта (для следующего after)')


class NotificationsReadIn(Strict):
    up_to: int | None = Field(default=None, ge=0, description='Отметить прочитанными все до этого id')
    ids: list[int] = Field(default_factory=list, max_length=200)


# ---------- #23: Бета-клуб NOMAD ----------
ClubReviewStatus = Literal['check', 'plan', 'later', 'closed']


class ClubOut(BaseModel):
    member: bool = Field(description='Активный участник клуба. Не участник видит только этот ответ, без ленты')
    role: Literal['owner', 'member'] | None
    revoked: bool
    title: str
    unread: int
    last_id: int


class ClubInviteIn(Strict):
    label: str = Field('', max_length=80, description='Пометка для владельца: кого приглашаем (без персональных данных)')
    role_hint: Literal['rider', 'mechanic', 'any'] = 'any'
    ttl_hours: int = Field(72, ge=1, le=720)


class ClubInviteOut(BaseModel):
    id: uuid.UUID
    code: str | None = Field(None, description='Показывается один раз — при создании')
    label: str
    role_hint: str
    created_at: datetime
    expires_at: datetime
    state: Literal['active', 'used', 'expired', 'revoked']
    used_by_name: str | None = None


class ClubJoinIn(Strict):
    code: str = Field(min_length=6, max_length=20)


class ClubMemberOut(BaseModel):
    account_id: uuid.UUID
    name: str
    role: Literal['owner', 'member']
    badges: list[str] = Field(description='Роли в приложении: RIDER / MECHANIC (не влияют на доступ к клубу)')
    joined_at: datetime
    revoked_at: datetime | None


class ClubFileOut(BaseModel):
    id: uuid.UUID
    mime: str
    bytes: int
    url: str
    replayed: bool = False


class ClubMessageIn(Strict):
    client_msg_id: str = Field(min_length=8, max_length=80, description='UUID клиента: повтор не создаёт дубль')
    text: str = Field('', max_length=2000)
    reply_to: int | None = Field(None, ge=1)
    file_ids: list[uuid.UUID] = Field(default_factory=list, max_length=4)


class ClubReviewRef(BaseModel):
    id: uuid.UUID
    status: ClubReviewStatus
    note: str
    issue_url: str | None


class ClubMessageOut(BaseModel):
    id: int
    author_id: uuid.UUID
    author_name: str
    author_badges: list[str]
    mine: bool
    client_msg_id: str
    kind: Literal['text', 'decision']
    text: str
    reply_to: int | None
    replies: int
    attachments: list[ClubFileOut]
    review: ClubReviewRef | None
    created_at: datetime
    replayed: bool = False


class ClubReadIn(Strict):
    up_to: int = Field(ge=0)


class ClubReviewIn(Strict):
    status: ClubReviewStatus
    note: str = Field('', max_length=500)
    issue_url: str | None = Field(None, max_length=300, pattern=r'^https://github\.com/[^\s]+$',
                                  description='Ссылка на задачу, созданную владельцем вручную. Сервер задач не создаёт')


class ClubReviewOut(BaseModel):
    id: uuid.UUID
    status: ClubReviewStatus
    note: str
    issue_url: str | None
    created_at: datetime
    updated_at: datetime
    message: ClubMessageOut
    thread: str = Field(description='Ссылка на обсуждение внутри приложения')
    replayed: bool = False
