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


def beta_problems(st) -> list[str]:
    """#30: закрытая бета не стартует с локальными значениями (секрет JWT, пароль БД, тестовый поставщик маршрутов,
    локальная папка скриншотов). Проверка без БД; синтетические аккаунты проверяет `python -m app.ops preflight`."""
    p = []
    if len(st.jwt_secret) < 32 or 'change-me' in st.jwt_secret or 'local' in st.jwt_secret:
        p.append('JWT_SECRET: нужен свой случайный секрет (≥ 32 символов)')
    if 'nomad_local' in st.database_url:
        p.append('DATABASE_URL: локальный пароль БД')
    if st.router_name == 'test-stub' or '127.0.0.1:5005' in st.router_url:
        p.append('ROUTER_*: тестовая заглушка маршрутов')
    if st.club_storage != 's3' or not (st.s3_screens_bucket and st.s3_screens_key_id and st.s3_screens_secret):
        p.append('CLUB_STORAGE=s3 и S3_SCREENS_*: скриншоты только в закрытом бакете')
    if st.backup_s3_key_id and st.backup_s3_key_id == st.s3_screens_key_id:
        p.append('BACKUP_S3_KEY_ID: у бэкапа должны быть отдельные ключи')
    return p


def create_app() -> FastAPI:
    st = get_settings()
    if st.beta and (bad := beta_problems(st)):
        raise RuntimeError('APP_ENV=beta: конфигурация не готова — ' + '; '.join(bad))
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
