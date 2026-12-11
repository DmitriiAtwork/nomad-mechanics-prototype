"""Единый формат ошибок API: {"code": ..., "message": ..., "details": ...}.

Коды стабильны и переводятся на клиенте (RU/EN/KZ); message — для разработчика.
"""
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str, details: Any = None):
        self.status, self.code, self.message, self.details = status, code, message, details


def not_found(what: str = 'resource') -> AppError:
    # Чужие данные отдаются как «не найдено», чтобы не раскрывать их существование
    return AppError(404, 'not_found', f'{what} not found')


def forbidden(code: str, message: str) -> AppError:
    return AppError(403, code, message)


def conflict(code: str, message: str, details: Any = None) -> AppError:
    return AppError(409, code, message, details)


def body(code: str, message: str, details: Any = None) -> dict:
    return {'code': code, 'message': message, 'details': details}


def install(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app(_: Request, e: AppError):
        return JSONResponse(body(e.code, e.message, e.details), status_code=e.status)

    @app.exception_handler(RequestValidationError)
    async def _val(_: Request, e: RequestValidationError):
        det = [{'loc': list(x.get('loc', [])), 'msg': x.get('msg'), 'type': x.get('type')} for x in e.errors()]
        return JSONResponse(body('validation_error', 'request validation failed', det), status_code=422)

    @app.exception_handler(IntegrityError)
    async def _integrity(_: Request, e: IntegrityError):
        # одновременные команды упираются в ограничения БД (одно назначение на услугу, одна версия сметы и т. п.)
        return JSONResponse(body('concurrent_update', 'the request conflicts with a concurrent change; reload and retry',
                                 None), status_code=409)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, e: StarletteHTTPException):
        codes = {401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 405: 'method_not_allowed'}
        return JSONResponse(body(codes.get(e.status_code, 'http_error'), str(e.detail), None), status_code=e.status_code)
