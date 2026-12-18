"""NOMAD MECHANICS API — этап 16 (вариант A: FastAPI + PostgreSQL/PostGIS).

Запуск: uvicorn app.main:app --reload (см. backend/README.md).
"""
from fastapi import FastAPI

from . import errors, logsafe
from .config import get_settings
from .idempotency import IdempotencyMiddleware
from .routers import auth, chat, club, deals, me, mechanics, offline, quotes, route, sos, system

API_VERSION = '0.19.3'  # 0.19.3: Бета-клуб NOMAD — приглашения, лента и обсуждения, скриншоты, очередь владельца (#23), миграция 0006. 0.19.2: оценка исполнителя по подтверждённому заказу (#29), миграция 0005. 0.19.1: роль получателя и диалог в уведомлениях (#27 р.2). 0.19: чат по сделке и уведомления внутри приложения (#27). 0.18.1: маршрут вне покрытия OSRM, координаты в журнале доступа огрублены (#26). 0.18: публичная точка исполнителя, поиск q/with_point, /v1/route (этап 18)

DESCRIPTION = """
REST API NOMAD MECHANICS, версия `/v1`. Только локальное окружение и синтетические данные (этап 16).

**Соглашения.** Время — UTC ISO 8601. Деньги — `{amount, currency}`, `amount` — целое в минимальных единицах
(тиын для KZT). Ошибки — `{code, message, details}`; чужие данные отдаются как `404 not_found`.
Изменяющие запросы принимают `Idempotency-Key` (UUID): повтор с тем же ключом и телом возвращает первый ответ
(`Idempotent-Replayed: true`), тот же ключ с другим телом — `422 idempotency_key_reused`.

**Тестовый контур.** Вход по коду без SMS (`/v1/auth/otp/*` отдаёт `test_code`) и решение по верификации
(`/v1/test-contour/*`) работают только при `APP_ENV=local|test`.
"""


def create_app() -> FastAPI:
    app = FastAPI(title='NOMAD MECHANICS API', version=API_VERSION, description=DESCRIPTION,
                  openapi_url='/v1/openapi.json', docs_url='/v1/docs', redoc_url=None)
    errors.install(app)
    logsafe.install()
    app.add_middleware(IdempotencyMiddleware)
    for r in (system.router, auth.router, me.router, mechanics.router, sos.router, deals.router, quotes.router,
              route.router, offline.router, chat.router, club.router):
        app.include_router(r)
    if get_settings().test_contour:
        app.include_router(system.test_router)
    return app


app = create_app()
