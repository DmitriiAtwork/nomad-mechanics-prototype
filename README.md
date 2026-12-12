# NOMAD MECHANICS — прототип главного экрана

Актуальная версия: **DS 1.0.2** — https://dmitriiatwork.github.io/nomad-mechanics-prototype/

Тестовый адрес единого прототипа (M1 — 10.12.2026, M2 — 11.12.2026, вариант A; прототип 44 MVP-экранов и A1–A4; предыдущие: `versions/unified-stage13.html`, `versions/unified-stageAP.html`, `versions/unified-stage12.html`, `versions/unified-stage9.html`, `versions/unified-stage9-r3.html`, `versions/unified-stage9-r2.html`, `versions/unified-stage9-r1.html`, `versions/unified-stage8.html`, `versions/unified-stage8-r1.html`, `versions/unified-stage7.html`, `versions/unified-stage6.html`, `versions/unified-stage5.html`, `versions/unified-stage4.html`, `versions/unified-stage31.html`, `versions/unified-stage3.html`, `versions/unified-stage2.html`, `versions/unified-1.0.1.html`, `versions/unified-1.0.html`): https://dmitriiatwork.github.io/nomad-mechanics-prototype/unified/

Предыдущие версии: [`versions/ds-1.0.1.html`](versions/ds-1.0.1.html). Изменения — в [CHANGELOG.md](CHANGELOG.md).

MapLibre GL JS + OpenFreeMap, нужен интернет.

## Управление проектом

- **Project Control Center:** https://dmitriiatwork.github.io/nomad-mechanics-prototype/dashboard/
- **Документация** (единый источник для владельца, ChatGPT и Claude):
  - [MASTER_ROADMAP](docs/MASTER_ROADMAP.md) — версия 1.1 на приёмке, план 1.0 сохранён
  - [MVP_SCOPE](docs/MVP_SCOPE.md) — состав MVP 1.0, карта экранов, оценка
  - [PRODUCT_VISION_2030](docs/PRODUCT_VISION_2030.md) — стратегический backlog, не обязательство
  - [PROJECT_STATUS](docs/PROJECT_STATUS.md)
  - [DECISIONS](docs/DECISIONS.md)
  - [BACKLOG](docs/BACKLOG.md)
  - [TIME_TRACKING](docs/TIME_TRACKING.md)
  - [QA_REGISTRY](docs/QA_REGISTRY.md)
  - [BUDGET](docs/BUDGET.md)
  - [Этап 15: выбор стека и архитектуры](docs/stage-15/DECISION_BRIEF.md) — принят, M2 (вариант A)
  - [Этап 16: backend FastAPI + PostgreSQL/PostGIS](backend/README.md) — запуск, тесты; [контракт API /v1](docs/stage-16/API.md), [примеры](docs/stage-16/EXAMPLES.md)
  - [Этап 17: мобильное приложение Expo](mobile/README.md) — сборки, подключение телефона к тестовому API; [первый срез: сквозной SOS](docs/stage-17/README.md)
- **Автономный цикл ChatGPT ↔ Claude:** [docs/AUTOMATION.md](docs/AUTOMATION.md); состояние — [docs/AUTOMATION_STATUS.md](docs/AUTOMATION_STATUS.md). Исходники, сборка и тесты прототипа — в `dev/`.
- **Источник показателей:** [`dashboard/project-data.json`](dashboard/project-data.json). Таблицы в `docs/` обновляет `python3 tools/sync_docs.py`; проверка — `python3 tools/sync_docs.py --check`.
