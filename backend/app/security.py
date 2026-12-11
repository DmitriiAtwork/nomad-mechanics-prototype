"""Токены: JWT доступа (HS256, 15 мин) + непрозрачный refresh-токен с ротацией (хранится только хэш)."""
import hashlib
import hmac
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import jwt

from .config import get_settings


def now() -> datetime:
    return datetime.now(UTC)


def sha256(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def hmac_hex(s: str) -> str:
    return hmac.new(get_settings().jwt_secret.encode(), s.encode(), hashlib.sha256).hexdigest()


def access_token(account_id: uuid.UUID) -> tuple[str, datetime]:
    st = get_settings()
    exp = now() + timedelta(minutes=st.access_token_minutes)
    tok = jwt.encode({'sub': str(account_id), 'exp': exp, 'iat': now(), 'typ': 'access'}, st.jwt_secret, algorithm='HS256')
    return tok, exp


def decode_access(token: str) -> uuid.UUID | None:
    try:
        p = jwt.decode(token, get_settings().jwt_secret, algorithms=['HS256'])
        if p.get('typ') != 'access':
            return None
        return uuid.UUID(p['sub'])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def new_refresh() -> str:
    return secrets.token_urlsafe(32)
