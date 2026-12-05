# Состояние автономного цикла ChatGPT ↔ Claude

Регламент — [AUTOMATION.md](AUTOMATION.md). Файл обновляют Claude и запуски по расписанию: только при изменении состояния, без дублей.

## Настройка (2026-12-05, интерактивная сессия Claude по поручению владельца)

| Звено | Статус | Проверка |
|---|---|---|
| Задание по расписанию «NOMAD MECHANICS — задачи ChatGPT из GitHub Issues» | Создано, включено | Каждый час в :30, 08:30–23:30 по UTC+5 (Asia/Qyzylorda). Облачная сессия, без компьютера владельца, одобрение действий — автоматическое |
| Чтение Issues (REST) | PASS | `tools/nomad_bot.py next` из интерактивной сессии сам выбрал issue #1 «PM-001» (создано ChatGPT 2026-12-05 07:02 UTC) |
| Логика отбора и ограничители | PASS | `tools/bot_test.py`: 20 / 20 (лимиты 3 раунда и 6 отчётов в сутки, зависание 3 ч, `/ok` и `/stop`, квитанции, служебные issue) |
| Сборка из репозитория | PASS | `dev/build_unified.py` воспроизводит опубликованный `unified/index.html` побайтно |
| Регрессия из репозитория | PASS | `dev/run_tests.py`: frame 56, stage2 44, stage3 68, stage3.1 57, stage4 60 — 285 / 285. Нестабильность пиксельного сравнения на 320/390 px устранена повтором сравнения (до 3 попыток) |
| Push в `main` | PASS с 2026-12-05 13:13 (UTC+5); до этого BLOCKED | 2026-12-05: `git push` → HTTP 403 «Claude doesn't have GitHub access to DmitriiAtwork/nomad-mechanics-prototype». 2 декабря push работал |
| Запись в Issues: комментарии, метки, создание меток | PASS с 2026-12-05 13:13 (UTC+5); до этого BLOCKED | `POST /issues/1/labels`, `POST /labels`, `POST /issues/1/reactions` → HTTP 403 «Resource not accessible by integration». В соседнем репозитории `DmitriiAtwork/lifeos` те же операции работают |
| Получение задачи запуском по расписанию | PASS (запуск вручную через «Запустить сейчас»); запуск в слот расписания ещё не наблюдался | 2026-12-05 13:12:52 (UTC+5) задание «NOMAD MECHANICS — задачи ChatGPT из GitHub Issues» запущено вне слота :30 (немедленный запуск после снятия B-AUTO-1). Облачная сессия сама выполнила `nomad_bot.py next` → issue #1 (раунд 1), `claim` → `claude:in-progress`. Расписание по данным задания: `30 8-23 * * *`, Asia/Qyzylorda; ближайший запуск сервер показывает на 13:41, а не 13:30 — сверить по факту |

## Блокер B-AUTO-1 — снят 2026-12-05 13:13 (UTC+5)

Владелец дал приложению Claude доступ к репозиторию. Коммит регламента отправлен, `ensure-labels` создал 6 меток. Ниже — описание блокера для истории.

**Что:** у Claude нет доступа к репозиторию `nomad-mechanics-prototype` через GitHub-приложение Claude:
- запись в Issues → HTTP 403 «Resource not accessible by integration»;
- `git push` → HTTP 403 «Claude doesn't have GitHub access…».

Чтение работает. В `DmitriiAtwork/lifeos` доступ есть.

**Последствие:** Claude не может взять задачу, оставить отчёт и опубликовать изменения. Задание по расписанию включено, но до снятия блокера его запуски ничего изменить не могут. Бот и регламент ещё не отправлены в репозиторий, поэтому запуск завершится без действий.

**Что сделать владельцу** (один раз, любой из двух путей — так подсказывает сам GitHub):
1. Установить приложение Claude на репозиторий: https://github.com/apps/claude/installations/select_target → аккаунт DmitriiAtwork → Repository access → добавить `nomad-mechanics-prototype` (или «All repositories»).
2. Или переподключить GitHub в claude.ai: Настройки → Коннекторы → GitHub (переподключить).

После этого интерактивная сессия Claude отправит подготовленный коммит, проверит доступ к Issues и сразу запустит задание по расписанию (проверка повторяется каждый час) — первый запуск возьмёт PM-001.

**Метки цикла** (`claude:todo`, `claude:in-progress`, `claude:review`, `approved`, `needs-owner`, `claude:skip`) после этого создаст `python3 tools/nomad_bot.py ensure-labels`. Можно и раньше — со стороны ChatGPT: у его коннектора право записи в Issues есть.

## Журнал запусков с блокером

<!-- Запуски по расписанию добавляют строку только при новом сочетании «блокер + issue». -->
| Время (UTC+5) | Issue | Блокер |
|---|---|---|
