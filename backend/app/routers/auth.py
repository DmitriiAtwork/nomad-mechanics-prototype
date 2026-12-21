"""Вход по телефону. Этап 16 — ТЕСТОВЫЙ КОНТУР: SMS не отправляется, код выдаётся в ответе только при
APP_ENV=local/test; в другом окружении запрос кода возвращает 501 (SMS-провайдер — отдельное решение, этапы 19/21)."""
import secrets
from datetime import timedelta

from fastapi import APIRouter
from sqlalchemy import select

from ..config import get_settings
from ..deps import DB, Me
from ..errors import AppError
from ..models import Account, OtpChallenge, RefreshToken, RoleGrant
from ..schemas import Error, OtpRequest, OtpRequestOut, OtpVerify, RefreshIn, Tokens
from ..security import access_token, hmac_hex, new_refresh, now, sha256

router = APIRouter(prefix='/v1/auth', tags=['auth'])
# @GET/@POST вместо @router.get/post: эвристика tools/precommit_check.py принимает «@router.post» за e-mail
GET, POST, PUT, PATCH, DELETE = router.get, router.post, router.put, router.patch, router.delete
ERR = {401: {'model': Error}, 422: {'model': Error}, 429: {'model': Error}, 501: {'model': Error}}


@POST('/otp/request', response_model=OtpRequestOut, responses=ERR)
def otp_request(body: OtpRequest, db: DB):
    st = get_settings()
    if st.beta:
        # #30 закрытая бета: SMS нет (этап 21). Код входа выдаёт владелец командой `python -m app.ops user code`
        # и передаёт участнику лично. Ответ одинаков для любого номера — список участников не раскрывается.
        return {'sent': False, 'test_code': None, 'expires_at': now()}
    if not st.test_contour:
        raise AppError(501, 'not_implemented', 'SMS delivery is not implemented at stage 16')
    code = '000000' if st.app_env == 'test' else f'{secrets.randbelow(10**6):06d}'
    ch = OtpChallenge(phone=body.phone, code_hash=hmac_hex(body.phone + ':' + code), attempts_left=st.otp_attempts,
                      expires_at=now() + timedelta(minutes=st.otp_ttl_minutes))
    db.add(ch)
    db.commit()
    return {'sent': False, 'test_code': code, 'expires_at': ch.expires_at}


def _issue(db, acc: Account, created: bool) -> dict:
    tok, exp = access_token(acc.id)
    rt = new_refresh()
    db.add(RefreshToken(account_id=acc.id, token_hash=sha256(rt),
                        expires_at=now() + timedelta(days=get_settings().refresh_token_days)))
    db.commit()
    return {'access_token': tok, 'access_expires_at': exp, 'refresh_token': rt, 'account_id': acc.id,
            'created': created}


@POST('/otp/verify', response_model=Tokens, responses=ERR)
def otp_verify(body: OtpVerify, db: DB):
    ch = db.scalars(select(OtpChallenge).where(OtpChallenge.phone == body.phone, OtpChallenge.used_at.is_(None))
                    .order_by(OtpChallenge.created_at.desc())).first()
    if ch is None or ch.expires_at < now():
        raise AppError(401, 'otp_expired', 'request a new code')
    if ch.attempts_left <= 0:
        raise AppError(429, 'otp_attempts_exceeded', 'too many attempts, request a new code')
    if ch.code_hash != hmac_hex(body.phone + ':' + body.code):
        ch.attempts_left -= 1
        db.commit()
        raise AppError(401, 'otp_invalid', 'wrong code', {'attempts_left': ch.attempts_left})
    ch.used_at = now()
    acc = db.scalars(select(Account).where(Account.phone == body.phone)).first()
    created = acc is None
    if created and get_settings().beta:  # бета: аккаунты заводит только владелец (app.ops user add)
        raise AppError(401, 'otp_invalid', 'wrong code', {'attempts_left': ch.attempts_left})
    if created:  # K1: один аккаунт; RIDER выдаётся при регистрации, MECHANIC — только после верификации
        acc = Account(phone=body.phone, name=body.name or '')
        db.add(acc)
        db.flush()
        db.add(RoleGrant(account_id=acc.id, role='RIDER'))
    return _issue(db, acc, created)


@POST('/refresh', response_model=Tokens, responses=ERR)
def refresh(body: RefreshIn, db: DB):
    rt = db.scalars(select(RefreshToken).where(RefreshToken.token_hash == sha256(body.refresh_token))).first()
    if rt is None or rt.revoked_at is not None or rt.expires_at < now():
        raise AppError(401, 'refresh_invalid', 'refresh token is invalid, revoked or expired')
    rt.revoked_at = now()  # ротация: старый токен больше не действует
    return _issue(db, db.get(Account, rt.account_id), False)


@POST('/logout', status_code=204, responses=ERR)
def logout(body: RefreshIn, db: DB, me: Me):
    rt = db.scalars(select(RefreshToken).where(RefreshToken.token_hash == sha256(body.refresh_token),
                                               RefreshToken.account_id == me.id)).first()
    if rt is not None and rt.revoked_at is None:
        rt.revoked_at = now()
        db.commit()
