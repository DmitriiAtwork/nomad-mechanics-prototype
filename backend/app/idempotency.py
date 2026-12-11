"""Идемпотентность изменяющих запросов (R-API).

Клиент передаёт заголовок `Idempotency-Key` (UUID). Повтор с тем же ключом, методом, путём и телом
возвращает первый ответ (заголовок `Idempotent-Replayed: true`) без повторного выполнения.
Тот же ключ с другим телом или путём → 422 `idempotency_key_reused`. Сохраняются только ответы 2xx.
Область ключа — аккаунт из токена (для входа без токена — 'anon').
"""
import hashlib
import json

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from . import db as dbm
from .errors import body as err_body
from .models import IdempotencyRecord
from .security import decode_access

MUTATING = ('POST', 'PUT', 'PATCH', 'DELETE')


class IdempotencyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        key = request.headers.get('idempotency-key')
        if request.method not in MUTATING or not key:
            return await call_next(request)
        if len(key) > 80:
            return JSONResponse(err_body('validation_error', 'Idempotency-Key too long', None), status_code=422)
        raw = await request.body()
        auth = request.headers.get('authorization', '')
        sub = decode_access(auth.split(' ', 1)[1]) if auth.lower().startswith('bearer ') else None
        scope = str(sub) if sub else 'anon'
        bh = hashlib.sha256(raw).hexdigest()
        path = request.url.path
        with dbm.new_session() as s:
            rec = s.scalars(select(IdempotencyRecord).where(IdempotencyRecord.scope == scope,
                                                            IdempotencyRecord.key == key)).first()
            if rec is not None:
                if rec.method != request.method or rec.path != path or rec.body_hash != bh:
                    return JSONResponse(err_body('idempotency_key_reused',
                                                 'Idempotency-Key was used with a different request', None),
                                        status_code=422)
                return JSONResponse(rec.response, status_code=rec.status_code, headers={'Idempotent-Replayed': 'true'})
        resp = await call_next(request)
        if 200 <= resp.status_code < 300:
            chunks = [c async for c in resp.body_iterator]
            data = b''.join(chunks)
            try:
                payload = json.loads(data) if data else None
            except ValueError:
                payload = None
            with dbm.new_session() as s:
                s.execute(insert(IdempotencyRecord).values(scope=scope, key=key, method=request.method, path=path,
                                                           body_hash=bh, status_code=resp.status_code,
                                                           response=payload).on_conflict_do_nothing())
                s.commit()
            return Response(content=data, status_code=resp.status_code, headers=dict(resp.headers),
                            media_type=resp.media_type)
        return resp
