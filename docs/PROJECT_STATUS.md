# NOMAD MECHANICS — состояние проекта

Единый источник для владельца проекта, ChatGPT и Claude.

Показатели строятся из [`dashboard/project-data.json`](../dashboard/project-data.json); интерактивная версия — [Project Control Center](https://dmitriiatwork.github.io/nomad-mechanics-prototype/dashboard/).

## Сводка

<!-- AUTO:status -->
| Показатель | Значение |
|---|---|
| Фаза | Интерактивный прототип |
| Последний принятый этап | 4 |
| Текущий этап | 14 — Определение состава MVP (PM-003 (план MVP 1.1), раунд 3: исправлено замечание QA (D-022, P3) — передано на независимую приёмку) |
| Экраны на DS 1.0.2 | 17 из 55 (частично — 2, заглушки — 36) |
| Осталось до релиза (утверждённый план) | 460–748 ч с резервом |
| План MVP 1.1 (предложение, на приёмке) | 672–1104 ч с резервом |
| Последний прогон QA | PM-003, раунд 3: 409/409 |
| Открытых дефектов | 0 |
| Обновлено | 2026-12-08T10:10:00+05:00 (Claude) |

PM-001 и PM-002 приняты. План MVP 1.1 (PM-003): ChatGPT 08.12 проверил опубликованный дашборд вживую — PASS по обновлению, переключателю плана и вёрстке 390/768/1440; единственное замечание (P3, переполнение 2 px на 320 px) исправлено в раунде 3. Этап 5 не начат. Этап 5 — только после приёмки PM-003 и задачи ChatGPT; дальше — по-прежнему после независимого QA и приёмки.
<!-- /AUTO:status -->

## Завершённые этапы

<!-- AUTO:done -->
| Этап | Содержание | Опубликовано | Тесты этапа |
|---|---|---|---|
| 1 Каркас единого прототипа (1.0 → 1.0.1) | Маршрутизация 01–55, доступ по ролям, навигация, сквозной заказ, ставки, реестр экранов | 2026-12-02 17:29, 2026-12-02 17:46 | 56/56 |
| 2 Вход и регистрация (01–02) | Демо-вход по телефону и коду, регистрация, RU/EN/KZ | 2026-12-02 18:17 | 44/44 |
| 3 SOS 09–16 | SOS-хаб, экстренные номера 7 стран, мастер 4 шага, статус заявки | 2026-12-02 18:46 | 68/68 |
| 3.1 Маркетплейс SOS | Подбор исполнителей, комбинированная помощь, родительская заявка | 2026-12-02 19:26 | 57/57 |
| 4 Профиль, гараж, настройки, заказы (32–36) | Единый профиль, гараж, история обслуживания, настройки, заказы и платежи (демо) | 2026-12-02 20:00 | 60/60 |
<!-- /AUTO:done -->

## Ближайшие задачи

<!-- AUTO:next -->
- [ ] PM-003 (#3), раунд 2: независимая приёмка MASTER ROADMAP 1.1, MVP_SCOPE и калькулятора 1.0/1.1 — этап 14, отвечает: ChatGPT
- [ ] Решение по модели классификации техники (класс + силовая установка) до этапов 5/7 — этап 14, отвечает: Владелец
- [ ] Утверждение часов плана 1.1, стека (этап 15), типа аккаунтов разработчика и юридических вопросов — отдельно — этап 14–15, отвечает: Владелец
- [ ] Старт этапа 5 — задачей ChatGPT после приёмки PM-003 — этап 5, отвечает: ChatGPT → Claude
<!-- /AUTO:next -->

## Экраны 01–55

Статусы:
- **на DS 1.0.2** — экран переведён на утверждённую дизайн-систему и работает в едином прототипе;
- **частично** — используется в сценариях, но не переработан;
- **заглушка** — страница реестра с описанием, ждёт своего этапа.

<!-- AUTO:screens -->
| Экран | Код | Название | Блок | Этап | Статус |
|---|---|---|---|---:|---|
| 01 | R01 | Приветствие | A. Старт | 2 | на DS 1.0.2 |
| 02 | R02 | Регистрация и роли | A. Старт | 2 | на DS 1.0.2 |
| 03 | Main | Карта — главный экран | B. Карта и поиск | 1 | на DS 1.0.2 |
| 04 | R04 | Фильтры карты | B. Карта и поиск | 5 | заглушка |
| 05 | R05 | Карточка объекта на карте | B. Карта и поиск | 1 | на DS 1.0.2 |
| 06 | R06 | Профиль механика | B. Карта и поиск | 5 | заглушка |
| 07 | R07 | Запрос стоимости | C. Заказ услуги | 5 | заглушка |
| 08 | R08 | Поиск услуг | B. Карта и поиск | 5 | заглушка |
| 09 | R10 | SOS — главный | D. SOS | 3 | на DS 1.0.2 |
| 10 | R11 | Экстренные службы | D. SOS | 3 | на DS 1.0.2 |
| 11 | R12 | SOS: место и мотоцикл | D. SOS | 3 | на DS 1.0.2 |
| 12 | R13 | SOS: неисправность | D. SOS | 3 | на DS 1.0.2 |
| 13 | R14 | SOS: описание и фото | D. SOS | 3 | на DS 1.0.2 |
| 14 | R15 | SOS: помощь и отправка | D. SOS | 3 | на DS 1.0.2 |
| 15 | R16 | SOS: предложения | D. SOS | 3 | на DS 1.0.2 |
| 16 | R17 | SOS: статус заявки | D. SOS | 3 | на DS 1.0.2 |
| 17 | R20 | Предложение механика | C. Заказ услуги | 6 | заглушка |
| 18 | R21 | Электронный заказ-наряд | C. Заказ услуги | 6 | заглушка |
| 19 | R22 | Подтверждение и оплата | C. Заказ услуги | 6 | заглушка |
| 20 | R23 | Оценка механика | C. Заказ услуги | 6 | заглушка |
| 21 | R30 | Сообщения | E. Сообщения | 6 | заглушка |
| 22 | R31 | Чат с механиком | E. Сообщения | 6 | заглушка |
| 23 | R40 | Агрегатор запчастей | F. Запчасти | 10 | заглушка |
| 24 | R41 | Запчасть: сравнение цен | F. Запчасти | 10 | заглушка |
| 25 | R42 | Запчасть: оформление | F. Запчасти | 10 | заглушка |
| 26 | R43 | Запчасть: отслеживание | F. Запчасти | 10 | заглушка |
| 27 | R50 | Ночлег | G. Ночлег и маршруты | 11 | заглушка |
| 28 | R51 | Мотокемпинг | G. Ночлег и маршруты | 11 | заглушка |
| 29 | R52 | Бронирование кемпинга | G. Ночлег и маршруты | 11 | заглушка |
| 30 | R53 | Маршруты | G. Ночлег и маршруты | 11 | заглушка |
| 31 | R54 | Маршрут и офлайн | G. Ночлег и маршруты | 11 | заглушка |
| 32 | R60 | Профиль и роли | H. Профиль и гараж | 4 | на DS 1.0.2 |
| 33 | R61 | Мой гараж | H. Профиль и гараж | 4 | на DS 1.0.2 |
| 34 | R62 | Мотоцикл и сервисная история | H. Профиль и гараж | 4 | на DS 1.0.2 |
| 35 | R63 | Репутация и безопасность | H. Профиль и гараж | 4 | на DS 1.0.2 |
| 36 | R64 | Заказы и платежи | H. Профиль и гараж | 4 | на DS 1.0.2 |
| 37 | M01 | Активация роли механика | I. Роль механика | 7 | заглушка |
| 38 | M02 | Анкета: специализация | I. Роль механика | 7 | заглушка |
| 39 | M03 | Анкета: оборудование и цены | I. Роль механика | 7 | заглушка |
| 40 | M04 | Верификация механика | I. Роль механика | 7 | частично |
| 41 | M10 | Дашборд механика | J. Работа механика | 8 | заглушка |
| 42 | M11 | Запросы помощи рядом | J. Работа механика | 8 | частично |
| 43 | M12 | Детали запроса | J. Работа механика | 8 | заглушка |
| 44 | M13 | Отправка предложения | J. Работа механика | 8 | заглушка |
| 45 | M14 | Предложение принято: в путь | J. Работа механика | 8 | заглушка |
| 46 | M15 | Диагностика на месте | J. Работа механика | 8 | заглушка |
| 47 | M16 | Конструктор сметы | K. Смета и выполнение | 9 | заглушка |
| 48 | M17 | Чат с клиентом | E. Сообщения | 9 | заглушка |
| 49 | M18 | Заказ-наряд в работе | K. Смета и выполнение | 9 | заглушка |
| 50 | M19 | Завершение работ | K. Смета и выполнение | 9 | заглушка |
| 51 | M20 | Оплата получена | K. Смета и выполнение | 9 | заглушка |
| 52 | M30 | Доход и выплаты | L. Бизнес механика | 12 | заглушка |
| 53 | M31 | Расписание | L. Бизнес механика | 12 | заглушка |
| 54 | M32 | Публичный профиль механика | L. Бизнес механика | 12 | заглушка |
| 55 | M33 | Подписки для бизнеса | L. Бизнес механика | 12 | заглушка |
<!-- /AUTO:screens -->

## Ссылки

<!-- AUTO:links -->
**Прототип**

- [DS 1.0.2 — главный экран (утверждён)](https://dmitriiatwork.github.io/nomad-mechanics-prototype/)
- [Единый прототип — тестовый адрес](https://dmitriiatwork.github.io/nomad-mechanics-prototype/unified/)
- [Реестр 55 экранов](https://dmitriiatwork.github.io/nomad-mechanics-prototype/unified/#registry)

**GitHub**

- [Репозиторий](https://github.com/DmitriiAtwork/nomad-mechanics-prototype)
- [Журнал изменений](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/CHANGELOG.md)
- [Отчёт о тестировании (текущий)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/unified/TEST_REPORT.md)

**Документация**

- [MASTER_ROADMAP](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/MASTER_ROADMAP.md)
- [PROJECT_STATUS](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/PROJECT_STATUS.md)
- [DECISIONS](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/DECISIONS.md)
- [MVP_SCOPE — состав MVP 1.0 и версии](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/MVP_SCOPE.md)
- [PRODUCT_VISION_2030 — стратегический backlog](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/PRODUCT_VISION_2030.md)
- [BACKLOG](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/BACKLOG.md)
- [TIME_TRACKING](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/TIME_TRACKING.md)
- [QA_REGISTRY](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/QA_REGISTRY.md)
- [BUDGET](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/BUDGET.md)
- [AUTOMATION — регламент ChatGPT ↔ Claude](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/AUTOMATION.md)
- [AUTOMATION_STATUS — состояние цикла](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/AUTOMATION_STATUS.md)

**Версии**

- [DS 1.0.1](https://dmitriiatwork.github.io/nomad-mechanics-prototype/versions/ds-1.0.1.html)
- [DS 1.0.2](https://dmitriiatwork.github.io/nomad-mechanics-prototype/versions/ds-1.0.2.html)
- [Каркас 1.0](https://dmitriiatwork.github.io/nomad-mechanics-prototype/versions/unified-1.0.html)
- [Каркас 1.0.1](https://dmitriiatwork.github.io/nomad-mechanics-prototype/versions/unified-1.0.1.html)
- [Этап 2](https://dmitriiatwork.github.io/nomad-mechanics-prototype/versions/unified-stage2.html)
- [Этап 3](https://dmitriiatwork.github.io/nomad-mechanics-prototype/versions/unified-stage3.html)
- [Этап 3.1](https://dmitriiatwork.github.io/nomad-mechanics-prototype/versions/unified-stage31.html)
<!-- /AUTO:links -->

## Как обновлять

1. Изменить `dashboard/project-data.json`: статус этапа, экраны, время, QA, расходы, дату `meta.updated`.
2. Запустить `python3 tools/sync_docs.py`. Скрипт проверяет данные и обновляет таблицы в `docs/`.
3. Проверить, что `python3 tools/sync_docs.py --check` завершается без ошибок, и опубликовать.
