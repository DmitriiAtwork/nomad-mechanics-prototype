"""Зависимости FastAPI: сессия БД, текущий аккаунт, проверка ролей на сервере."""
import uuid
from typing import Annotated

from fastapi import Depends, Header
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_session
from .errors import AppError, forbidden
from .models import Account, MechanicProfile, RoleGrant
from .security import decode_access

DB = Annotated[Session, Depends(get_session)]


def current_account(db: DB, authorization: Annotated[str | None, Header()] = None) -> Account:
    if not authorization or not authorization.lower().startswith('bearer '):
        raise AppError(401, 'unauthorized', 'bearer token required')
    aid = decode_access(authorization.split(' ', 1)[1].strip())
    acc = db.get(Account, aid) if aid else None
    if acc is None or acc.deleted_at is not None:
        raise AppError(401, 'unauthorized', 'invalid or expired token')
    return acc


Me = Annotated[Account, Depends(current_account)]


def roles_of(db: Session, account_id: uuid.UUID) -> list[str]:
    return list(db.scalars(select(RoleGrant.role).where(RoleGrant.account_id == account_id, RoleGrant.active)))


def require_rider(db: DB, me: Me) -> Account:
    if 'RIDER' not in roles_of(db, me.id):
        raise forbidden('role_required', 'RIDER role required')
    return me


def require_mechanic(db: DB, me: Me) -> Account:
    """MECHANIC: роль выдана (только после одобренной верификации) и профиль одобрен."""
    prof = db.get(MechanicProfile, me.id)
    if 'MECHANIC' not in roles_of(db, me.id) or prof is None or prof.verification != 'approved':
        raise forbidden('mechanic_not_verified', 'verified MECHANIC role required')
    return me


Rider = Annotated[Account, Depends(require_rider)]
Mechanic = Annotated[Account, Depends(require_mechanic)]
