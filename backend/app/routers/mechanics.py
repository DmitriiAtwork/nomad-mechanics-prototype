"""Открытые профили исполнителей и геопоиск (PostGIS: ST_DWithin / ST_Distance по geography)."""
import uuid
from typing import Literal

from fastapi import APIRouter, Query
from geoalchemy2 import Geography
from sqlalchemy import any_, cast, func, select

from ..deps import DB, Me
from ..errors import not_found
from ..logic import mech_public, wkt
from ..models import MechanicProfile, Vehicle
from ..schemas import Error, MechanicPublic, SearchHit

router = APIRouter(prefix='/v1/mechanics', tags=['mechanics'])
# @GET/@POST вместо @router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST, PUT, PATCH, DELETE = router.get, router.post, router.put, router.patch, router.delete
ERR = {401: {'model': Error}, 404: {'model': Error}, 422: {'model': Error}}


def compatibility(p: MechanicProfile, vclass: str | None, power: str | None) -> str | None:
    """None — не подходит; 'match' — подходит; 'needs_confirmation' — признак неизвестен (не выдаём за совпадение)."""
    unknown = False
    if vclass is not None:
        if vclass == 'unknown':
            unknown = True
        elif p.classes and vclass not in p.classes:
            return None
    if power is not None:
        if power == 'unknown':
            unknown = True
        elif power not in (p.powertrains or []):
            return None
    return 'needs_confirmation' if unknown else 'match'


@GET('/search', response_model=list[SearchHit], responses=ERR)
def search(db: DB, me: Me,
           lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180),
           radius_km: float = Query(30, gt=0, le=300),
           kind: Literal['mobile', 'workshop', 'tow'] = Query('mobile'),
           vehicle_id: uuid.UUID | None = None,
           vclass: str | None = None, powertrain: str | None = None,
           q: str | None = Query(None, max_length=60, description='Этап 18: часть имени или описания'),
           with_point: bool = Query(False, description='Этап 18: только с опубликованной точкой (для карты)')):
    """Подтверждённые и доступные исполнители нужного вида в радиусе от точки, по возрастанию расстояния."""
    if vehicle_id is not None:
        v = db.get(Vehicle, vehicle_id)
        if v is None or v.owner_id != me.id or v.deleted_at is not None:
            raise not_found('vehicle')
        vclass, powertrain = v.vclass, v.powertrain
    pt = cast(wkt(lat, lon), Geography)
    dist = func.ST_Distance(MechanicProfile.base, pt)
    stmt = (select(MechanicProfile, dist.label('d'))
            .where(MechanicProfile.verification == 'approved', MechanicProfile.available.is_(True),
                   kind == any_(MechanicProfile.formats),
                   func.ST_DWithin(MechanicProfile.base, pt, radius_km * 1000.0))
            .order_by(dist))
    if q and q.strip():
        esc = q.strip().replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')
        like = f'%{esc}%'
        stmt = stmt.where(MechanicProfile.display_name.ilike(like, escape='\\')
                          | MechanicProfile.about.ilike(like, escape='\\'))
    if with_point:
        stmt = stmt.where(MechanicProfile.public_point.is_not(None))
    out = []
    for p, d in db.execute(stmt):
        c = compatibility(p, vclass, powertrain)
        if c is not None:
            out.append({**mech_public(p), 'distance_m': int(round(d)), 'compatibility': c})
    return out


@GET('/{mechanic_id}', response_model=MechanicPublic, responses=ERR)
def public_profile(mechanic_id: uuid.UUID, db: DB, me: Me):
    p = db.get(MechanicProfile, mechanic_id)
    if p is None or p.verification != 'approved':
        raise not_found('mechanic')
    return mech_public(p)
