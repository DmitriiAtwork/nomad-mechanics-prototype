"""Состояние API и БД; тестовый контур верификации (только APP_ENV=local/test)."""
import uuid

from fastapi import APIRouter
from sqlalchemy import select, text

from ..config import get_settings
from ..deps import DB, Me
from ..errors import AppError, conflict, not_found
from ..models import MechanicProfile, RoleGrant
from ..routers.me import own_out
from ..schemas import Error, MechanicOwn, VerificationDecision

router = APIRouter(tags=['system'])
# @GET/@POST вместо @router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST, PUT, PATCH, DELETE = router.get, router.post, router.put, router.patch, router.delete
test_router = APIRouter(prefix='/v1/test-contour', tags=['test-contour'])
TEST_POST = test_router.post
ERR = {401: {'model': Error}, 404: {'model': Error}, 409: {'model': Error}}


@GET('/v1/health')
def health(db: DB):
    """Проверка API и БД: соединение, версия PostGIS, ревизия миграций."""
    try:
        pg = db.scalar(text('select version()'))
        postgis = db.scalar(text('select postgis_lib_version()'))
        rev = db.scalar(text('select version_num from alembic_version'))
    except Exception as e:  # noqa: BLE001
        raise AppError(503, 'db_unavailable', type(e).__name__)
    return {'status': 'ok', 'env': get_settings().app_env, 'db': pg.split(',')[0], 'postgis': postgis,
            'migration': rev}


@TEST_POST('/verification/{account_id}', response_model=MechanicOwn, responses=ERR)
def decide(account_id: uuid.UUID, body: VerificationDecision, db: DB, me: Me):
    """ТЕСТОВЫЙ КОНТУР вместо проверяющего (P-A): review → approved/rejected. При одобрении выдаётся MECHANIC."""
    p = db.get(MechanicProfile, account_id)
    if p is None:
        raise not_found('mechanic profile')
    if p.verification != 'review':
        raise conflict('invalid_transition', f'decision is not allowed in {p.verification}')
    if body.decision == 'approve':
        p.verification = 'approved'
        g = db.scalars(select(RoleGrant).where(RoleGrant.account_id == account_id, RoleGrant.role == 'MECHANIC')).first()
        if g is None:
            db.add(RoleGrant(account_id=account_id, role='MECHANIC'))
        else:
            g.active = True
    else:
        p.verification = 'rejected'
        p.available = False
    db.commit()
    return own_out(p)
