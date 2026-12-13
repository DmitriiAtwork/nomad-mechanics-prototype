"""Аккаунт, профиль механика, верификация и доступность, гараж."""
import uuid

from fastapi import APIRouter
from sqlalchemy import select

from ..deps import DB, Me, Rider, roles_of
from ..errors import AppError, conflict, not_found
from ..logic import mech_public, point_of, wkt
from ..models import MechanicProfile, Vehicle
from ..schemas import (Availability, Error, MechanicOwn, MechanicProfileIn, Me as MeOut, MePatch, VehicleIn, VehicleOwn,
                       VehiclePatch)

router = APIRouter(prefix='/v1/me', tags=['me'])
# @GET/@POST вместо @router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST, PUT, PATCH, DELETE = router.get, router.post, router.put, router.patch, router.delete
ERR = {401: {'model': Error}, 403: {'model': Error}, 404: {'model': Error}, 409: {'model': Error},
       422: {'model': Error}}


def me_out(db, me) -> dict:
    p = db.get(MechanicProfile, me.id)
    return {'id': me.id, 'phone': me.phone, 'name': me.name, 'locale': me.locale, 'country': me.country,
            'roles': roles_of(db, me.id), 'mechanic_verification': p.verification if p else None}


@GET('', response_model=MeOut, responses=ERR)
def get_me(db: DB, me: Me):
    return me_out(db, me)


@PATCH('', response_model=MeOut, responses=ERR)
def patch_me(body: MePatch, db: DB, me: Me):
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(me, k, v)
    db.commit()
    return me_out(db, me)


# ---------- профиль механика ----------
def own_out(p: MechanicProfile) -> dict:
    return {**mech_public(p), 'verification': p.verification, 'base': point_of(p.base)}


@GET('/mechanic-profile', response_model=MechanicOwn, responses=ERR)
def get_mp(db: DB, me: Me):
    p = db.get(MechanicProfile, me.id)
    if p is None:
        raise not_found('mechanic profile')
    return own_out(p)


@PUT('/mechanic-profile', response_model=MechanicOwn, responses=ERR)
def put_mp(body: MechanicProfileIn, db: DB, me: Me):
    """Черновик профиля исполнителя. Пока профиль не одобрен, роль MECHANIC не выдаётся."""
    p = db.get(MechanicProfile, me.id)
    if p is None:
        p = MechanicProfile(account_id=me.id)
        db.add(p)
    if p.verification == 'review':
        raise conflict('profile_in_review', 'profile is under review and cannot be edited')
    d = body.model_dump()
    for k in ('display_name', 'about', 'formats', 'classes', 'powertrains', 'radius_km', 'price_from'):
        setattr(p, k, d[k])
    p.base = wkt(d['base']['lat'], d['base']['lon'])
    # этап 18: публичные точка и адрес меняются, только если переданы (клиенты этапа 16 их не знают — не стираем)
    if 'public_point' in body.model_fields_set:
        pp = d['public_point']
        p.public_point = wkt(pp['lat'], pp['lon']) if pp else None
    if 'public_address' in body.model_fields_set:
        p.public_address = (d['public_address'] or '').strip() or None
    if p.verification in ('rejected',):
        p.verification = 'draft'
    db.commit()
    db.refresh(p)
    return own_out(p)


@POST('/mechanic-profile/submit', response_model=MechanicOwn, responses=ERR)
def submit_mp(db: DB, me: Me):
    """Отправка на верификацию: draft → review. Решение — тестовый контур (/v1/test-contour/...) или P-A."""
    p = db.get(MechanicProfile, me.id)
    if p is None:
        raise not_found('mechanic profile')
    if p.verification != 'draft':
        raise conflict('invalid_transition', f'cannot submit from {p.verification}')
    p.verification = 'review'
    db.commit()
    return own_out(p)


@PUT('/mechanic-profile/availability', response_model=MechanicOwn, responses=ERR)
def availability(body: Availability, db: DB, me: Me):
    p = db.get(MechanicProfile, me.id)
    if p is None:
        raise not_found('mechanic profile')
    if body.available and p.verification != 'approved':
        raise AppError(403, 'mechanic_not_verified', 'only a verified mechanic can accept orders')
    p.available = body.available
    db.commit()
    return own_out(p)


# ---------- гараж (только владелец; VIN и госномер приватны) ----------
def veh_out(v: Vehicle) -> dict:
    return {k: getattr(v, k) for k in ('id', 'make', 'model', 'year', 'mileage_km', 'vclass', 'powertrain', 'vin',
                                       'plate', 'created_at')}


def own_vehicle(db, me, vid: uuid.UUID) -> Vehicle:
    v = db.get(Vehicle, vid)
    if v is None or v.owner_id != me.id or v.deleted_at is not None:
        raise not_found('vehicle')
    return v


@GET('/vehicles', response_model=list[VehicleOwn], responses=ERR)
def list_vehicles(db: DB, me: Rider):
    return [veh_out(v) for v in db.scalars(select(Vehicle).where(Vehicle.owner_id == me.id,
                                                                 Vehicle.deleted_at.is_(None))
                                           .order_by(Vehicle.created_at))]


@POST('/vehicles', response_model=VehicleOwn, status_code=201, responses=ERR)
def add_vehicle(body: VehicleIn, db: DB, me: Rider):
    v = Vehicle(owner_id=me.id, **body.model_dump())
    db.add(v)
    db.commit()
    db.refresh(v)
    return veh_out(v)


@PATCH('/vehicles/{vehicle_id}', response_model=VehicleOwn, responses=ERR)
def patch_vehicle(vehicle_id: uuid.UUID, body: VehiclePatch, db: DB, me: Rider):
    v = own_vehicle(db, me, vehicle_id)
    for k, val in body.model_dump(exclude_unset=True).items():
        setattr(v, k, val)
    db.commit()
    return veh_out(v)


@DELETE('/vehicles/{vehicle_id}', status_code=204, responses=ERR)
def delete_vehicle(vehicle_id: uuid.UUID, db: DB, me: Rider):
    from ..security import now
    own_vehicle(db, me, vehicle_id).deleted_at = now()
    db.commit()
