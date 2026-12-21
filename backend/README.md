# NOMAD MECHANICS — backend (этап 16)

FastAPI + PostgreSQL 16 / PostGIS 3.4 по утверждённому варианту A ([R-STACK](../docs/DECISIONS.md), [архитектура](../docs/stage-15/ARCHITECTURE.md)).
Только **локальное окружение и синтетические данные**: без публикации API в интернет, облака, SMS и платежей.

Контракты, форматы и что отложено — [docs/stage-16/API.md](../docs/stage-16/API.md); реальные примеры вызовов — [docs/stage-16/EXAMPLES.md](../docs/stage-16/EXAMPLES.md); OpenAPI — [openapi/openapi.yaml](openapi/openapi.yaml) (в работающем API: `/v1/openapi.json`, `/v1/docs`).

## Требования

- Python 3.12+ (проверено на 3.13)
- PostgreSQL 16 + PostGIS 3.4: Docker (`docker compose`) **или** пакеты Ubuntu 24.04 `postgresql-16 postgresql-16-postgis-3`

## Запуск с нуля

```bash
cd backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.lock          # закреплённые версии (прямые — requirements.txt)
cp .env.example .env                      # APP_ENV=local, адреса БД, локальный секрет

# База: вариант 1 — Docker
docker compose up -d db                   # postgis/postgis:16-3.4 на 127.0.0.1:5433, базы nomad и nomad_test
# База: вариант 2 — без Docker (Ubuntu)
sudo apt-get install -y postgresql-16 postgresql-16-postgis-3
sudo -u postgres bash scripts/local_pg.sh start

alembic upgrade head                      # миграции на пустую БД (PostGIS, таблицы, справочники KZ/KZT/ставки)
python -m app.seed                        # синтетические участники и техника (повторный запуск не дублирует)
uvicorn app.main:app --reload             # http://127.0.0.1:8000/v1/docs
```

## Проверка состояния

```bash
curl -s http://127.0.0.1:8000/v1/health
# {"status":"ok","env":"local","db":"PostgreSQL 16.x …","postgis":"3.4.x","migration":"0002"}
alembic current                           # 0002 (head)
alembic check                             # «No new upgrade operations detected» — модели и миграции совпадают
```

## Тесты

```bash
python -m pytest -q                       # интеграционные тесты на реальной PostgreSQL+PostGIS (TEST_DATABASE_URL, база очищается)
python scripts/restart_check.py           # запись сохраняется после перезапуска API
PG_RESTART_CMD="docker compose restart db" python scripts/restart_check.py           # …и PostgreSQL (Docker)
PG_RESTART_CMD="sudo -u postgres bash scripts/local_pg.sh restart" python scripts/restart_check.py  # …без Docker
python scripts/demo_flow.py http://127.0.0.1:8000 ../docs/stage-16/EXAMPLES.md      # сквозной сценарий + примеры
python scripts/write_openapi.py          # обновить openapi/openapi.yaml
```

## Маршрут «В NOMAD» (этап 18, R-ROUTE-2)

`GET /v1/route?mechanic_id=…` — линия по дорожной сети до ПУБЛИЧНОЙ точки исполнителя через OSRM-совместимый сервер; `GET /v1/route/config` — настройки для клиента. Переменные окружения:

| Переменная | По умолчанию | Смысл |
|---|---|---|
| `ROUTER_URL` | пусто | OSRM-совместимый сервер; пусто — маршрутизация не настроена (503 `route_provider_not_configured`) |
| `ROUTER_NAME`, `ROUTER_ATTRIBUTION` | `osrm`, «Маршрут: OSRM · данные © участники OpenStreetMap» | подпись в приложении |
| `ROUTE_ALLOW_DEVICE_ORIGIN` | `false` | `false`: старт — синтетическая точка, геопозиция устройства поставщику НЕ передаётся (до решения владельца) |
| `ROUTE_SYNTHETIC_ORIGIN_LAT/LON` | 43.2380 / 76.9450 | синтетический старт (Алматы) |

Тест на реальной дорожной сети (только синтетические точки, демо-сервер FOSSGIS — без гарантий, не для нагрузки):
`ROUTER_URL=https://router.project-osrm.org uvicorn app.main:app --host 0.0.0.0 --port 8000`.
Без сети — заглушка `python scripts/fake_osrm.py 5005` и `ROUTER_URL=http://127.0.0.1:5005` (ломаная линия, НЕ дороги). Выбор поставщика для пилота — `docs/stage-18/ROUTING.md`.

## Закрытая бета: режим `APP_ENV=beta`, S3, копии (#30, P-B)

**Режим `APP_ENV=beta`:**
- нет тестового кода входа и маршрута `/v1/test-contour/*`;
- `app.seed` отказывает;
- API не стартует с локальными секретами, тестовой заглушкой маршрутов и локальной папкой скриншотов;
- аккаунты и одноразовые коды входа заводит владелец командой `python -m app.ops user …`.

**Хранилище скриншотов** — `CLUB_STORAGE=s3`: закрытый бакет, файлы отдаёт только API после проверки членства.

**Копии** — `python -m app.ops backup run|status|list`:
- дамп БД и согласованный архив скриншотов в отдельный бакет со своими ключами;
- хранится 7 копий;
- результат пишется в статус-файл, при ошибке — ненулевой код.

Восстановление — `python -m app.ops restore`. Объём — `python -m app.ops usage`.

**Миграция 0007** — ограничение перебора кодов приглашения (B-024).

Развёртывание — `deploy/beta/README.md`. Локальный прогон — `scripts/beta_drill.py` → `docs/beta-deploy/DRILL.md`.

## Бета-клуб NOMAD (#23, API 0.19.3)

Миграция 0006 обратно совместима: добавлены новые таблицы `club_invite`, `club_member`, `club_file`, `club_review` и столбцы `message.reply_to` и `message.kind`.

Адреса — `/v1/club/*`:
- приглашения и вход;
- лента и обсуждения;
- скриншоты: `POST /v1/club/files` принимает байты PNG/JPEG, `GET` отдаётся только активному участнику;
- очередь владельца и статусы.

Доступ проверяется по `club_member` и не зависит от роли RIDER/MECHANIC. Скриншоты хранятся в папке `CLUB_DIR` (по умолчанию `club_data`, в .gitignore). Владелец клуба в `seed` — +447700900030.

Подробно — `docs/stage-23/README.md`.

## Оценка и код передачи A3 (#29, API 0.19.2)

Миграция 0005 (только новые таблицы и столбцы со значением по умолчанию): `rating`, `handover`, `mechanic_profile.rating_sum/rating_count`.

`POST /v1/deals/{id}/rating` — оценка 1–5:
- ставит только заказчик, только после `confirmed`/`paid`, одна на сделку;
- средняя оценка — в публичном профиле и в предложениях.

`GET/POST /v1/deals/{id}/handover` — код из 6 цифр:
- код видит только заказчик, вводит исполнитель;
- после 5 ошибок — `handover_locked`;
- срок жизни не ограничен до решения владельца.

Подробно — `docs/stage-19/README.md`.

## Чат и уведомления (этап 19, #27)

Миграция 0004: `conversation`, `conversation_member`, `message`, `notification` (для существующих сделок диалоги создаются миграцией). API: `/v1/conversations…`, `/v1/deals/{id}/conversation`, `/v1/notifications…`. Доступ — только участникам диалога (404 иначе), повтор отправки — тот же `client_msg_id` / `Idempotency-Key`, уведомления пишутся в транзакции события (`app/chat.py`). Подробно — `docs/stage-19/README.md`.

## Свой OSRM (этап 18, #26)

`scripts/osrm_prepare.sh almaty|kazakhstan|test-monaco` — OSRM v26.4.0 (npm `@project-osrm/osrm`), данные OSM с Geofabrik, граф в `osrm_data/` (в git не попадает). Запуск: `osrm-routed --algorithm ch --verbosity WARNING -i 127.0.0.1 -p 5000 …`, API — `ROUTER_URL=http://127.0.0.1:5000`. Точка дальше `ROUTER_MAX_SNAP_M` (1500 м) от дорог графа — `422 route_not_found` (`OutsideCoverage`). Журнал доступа огрубляет координаты (`app/logsafe.py`). Сквозная проверка — `scripts/osrm_check.py`. Подробно — `docs/stage-18/OSRM.md`.

## Офлайн-регионы (этап 18, #25)

`GET /v1/offline/regions` — каталог собранных регионов (manifest.json каждой папки), `GET /v1/offline/files/<id>/<файл>` — только файлы из манифеста, с поддержкой Range. Папка — `OFFLINE_DIR` (по умолчанию `backend/offline_data/`, в git не попадает). Сборка региона — `mobile/tools/offline/build_region.mjs`, порядок и источники — `docs/stage-18/OFFLINE.md`.

## Синтетические участники (`python -m app.seed`)

| Ключ | Телефон | Роль | Профиль |
|---|---|---|---|
| ilya | +447700900001 | RIDER | гараж: Honda CRF1100L (adventure_touring, ice), Zero SR/F (naked, ev) |
| dana | +447700900002 | RIDER | гараж: класс и силовая установка unknown |
| askar | +447700900011 | RIDER + MECHANIC | выездной, ice/hybrid, все классы |
| ruslan | +447700900012 | RIDER + MECHANIC | выездной, ice/ev/hybrid, adventure/enduro/naked |
| steppe | +447700900013 | RIDER + MECHANIC | мастерская |
| alatau, nurtow | +447700900014 / 15 | RIDER + MECHANIC | эвакуаторы |
| marat | +447700900016 | RIDER | профиль механика на проверке (review) |
| garage1…garage4 | +447700900017…20 | RIDER + MECHANIC | этап 18: близкие мастерские — кластер на карте |

Публичные точки (этап 18, миграция 0003): askar, steppe, alatau, garage1…4 — опубликованы (синтетические адреса Алматы; у garage3 только точка); ruslan, nurtow — не публикуют (проверка «точка не опубликована»).

Телефоны — из диапазона Ofcom (Великобритания), зарезервированного для вымышленных номеров: реальным абонентам не принадлежат. Вход — `POST /v1/auth/otp/request` → код в ответе (`test_code`, только local/test) → `POST /v1/auth/otp/verify`.

## Структура

```
app/main.py          приложение, /v1, OpenAPI
app/models.py        модель данных (SQLAlchemy 2 + GeoAlchemy2)
app/rules.py         таблицы статусов (R-STATUS, R-ORDER, D-037)
app/logic.py         серверные проверки и сборка ответов
app/money.py         K15: сбор 5% и комиссия 10% из fee_schedule, тиын
app/idempotency.py   Idempotency-Key
app/routers/         auth, me (профиль, гараж), mechanics (поиск), sos, deals, quotes, route и offline (этап 18), system (health, тестовый контур)
migrations/          Alembic
tests/               интеграционные тесты
scripts/             локальная БД, перезапуск, примеры, OpenAPI
```
