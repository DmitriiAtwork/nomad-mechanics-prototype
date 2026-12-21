# NOMAD MECHANICS — состояние проекта

Единый источник для владельца проекта, ChatGPT и Claude.

Показатели строятся из [`dashboard/project-data.json`](../dashboard/project-data.json); интерактивная версия — [Project Control Center](https://dmitriiatwork.github.io/nomad-mechanics-prototype/dashboard/).

## Сводка

<!-- AUTO:status -->
| Показатель | Значение |
|---|---|
| Фаза | Разработка MVP |
| Последний принятый этап | 18 |
| Текущий этап | 19 — SOS, чат, уведомления (Этап 19. Независимое QA 0.19.4 (13), Meizu PRO 7 Plus. #29 остаётся открытой. Три сквозных заказа и основные доступные сценарии прошли. D-058 (P3): плашка демо перекрывает край SOS на офлайн-карте Meizu. Оплата ДЕМО. iOS BLOCKED (#19). D-057 (#27) отложен до приёмки перед закрытой бетой. Этап 20 не начат. #23 Бета-клуб: раунд 1 сдан Claude на проверку — API 0.19.3 (миграция 0006), приложение 0.19.5 (versionCode 14); e2e 37/37, веб 20/20; физический Android — у ChatGPT. Реальных участников до приёмки не приглашать. #29 раунд 2: D-058 исправлен Claude в 0.19.6 (15) и сдан на проверку; ждёт повторной визуальной проверки офлайн-карты на Meizu. #30 P-B: раунд 1 сдан Claude на проверку — развёртывание закрытой беты, закрытый S3, ежедневные копии и восстановление проверены локально (27/27); AdastraCloud VPS S и MEGAHOST S3 50 (10 760 ₸/мес) не заказаны.) |
| Экраны на DS 1.0.2 | 44 из 55 (частично — 0, заглушки — 11) |
| Осталось до релиза (утверждённый план) | 460–748 ч с резервом |
| План MVP 1.1 (утверждён 08.12.2026, R-PLAN11) | 672–1104 ч с резервом |
| Последний прогон QA | #30 P-B раунд 1 — API 0.19.3 (0007), приложение 0.19.7 (16): 1672/1672 |
| Открытых дефектов | 5 |
| Обновлено | 2026-12-21T16:02:10+05:00 (ChatGPT) |

M1 достигнута 10.12.2026. Этап 15 (#14) принят, M2 достигнута 11.12.2026. Вариант A: Expo / React Native (TypeScript) для iOS и Android, FastAPI (Python) для API и серверной логики, PostgreSQL + PostGIS для данных с размещением в Казахстане. Провайдеры закрытой беты выбраны в #30. Закупка требует отдельного решения. Этап 16 (#18) принят 11.12.2026 после независимой проверки FastAPI, миграций и SOS. Этап 19 идёт в локальном тестовом контуре. Для закрытой беты выбраны AdastraCloud S и MEGAHOST S3 50 за 10 760 ₸/мес. #30 — локальная подготовка развёртывания и бэкапов; закупки нет. Маршруты проверяются на синтетических координатах. Реальный GPS и внешние уведомления требуют отдельного решения. Ревизия #28: APK 0.19.5 установлена на Meizu. Первый срез Бета-клуба #23 принят локально. До доступа реальной группы нужны тестовый сервер и B-024—B-027..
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
| 5 Поиск, фильтры, выбор механика | Поиск услуг (08), фильтры (04), профиль механика (06), запрос стоимости (07, ДЕМО, K12); подбор по услуге, классу и силовой установке; принят ChatGPT 08.12 (#4, раунд 2) | 2026-12-08 11:08, 2026-12-08 11:31 | 94/94 |
| 6 Чат, смета, заказ и оплата | Чат (21–22), смета с версиями (17), заказ-наряд (18), подтверждение и демо-оплата (19), оценка (20) на одной модели SOS-услуг и запросов 07; принят ChatGPT 08.12 (#5, раунд 2) | 2026-12-08 12:42, 2026-12-08 13:13 | 104/104 |
| 7 Регистрация и верификация механика | Подключение роли механика (37), анкета — специализация (38) и цены (39), демо-верификация (40) с тестовым решением; роль MECHANIC только после одобрения; принят ChatGPT 08.12 (#6, раунд 2) | 2026-12-08 14:26, 2026-12-08 15:06 | 96/96 |
| 8 Рабочий кабинет механика | Кабинет механика на модели SOS-услуг: работа и доступность (41), заявки рядом (42), детали (43), предложение — видно заказчику на 15 (44), назначение по виду услуги (45), диагностика (46); принят ChatGPT 09.12 (#7, раунд 2) | 2026-12-08 21:31, 2026-12-09 19:08 | 91/91 |
| 9 Сквозной сценарий Rider ↔ Mechanic | Сторона исполнителя в той же сделке этапа 6: конструктор сметы с версиями (47), чат с клиентом (48), заказ-наряд (49), завершение K13 (50), оплата получена (51); принят ChatGPT 10.12 (#8, раунд 4) | 2026-12-09 20:38, 2026-12-09 20:50, 2026-12-09 21:32, 2026-12-10 10:01, 2026-12-10 12:06 | 145/145 |
| 12 Бизнес-функции механика | 52: свои оплаченные услуги, комиссия 10%, выплата (ДЕМО, перевод не реализован); 54: «видит райдер» и «видите только вы»; принят ChatGPT 10.12 (#11) | 2026-12-10 15:18 | 79/79 |
| 13 Итоговое QA прототипа | Матрица 44 MVP-экранов, сквозные сценарии через оба кабинета, A1–A4, офлайн B-013, 320–1440 × 2 темы, RU/EN/KZ; D-039–D-041; принят ChatGPT 10.12 (#13), M1 | 2026-12-10 18:12 | 48/48 |
| 14 Определение состава MVP | Состав MVP (R-MVP) и MASTER ROADMAP 1.1: приёмка ChatGPT (#3), оценка утверждена владельцем 08.12 (R-PLAN11) | 2026-12-06 21:01, 2026-12-06 22:06, 2026-12-08 10:11 | 409/409 |
| 15 Технологический стек и архитектура | Вариант A — Expo + FastAPI, PostgreSQL + PostGIS в РК. Выбор владельца от 11.12.2026 (#14, R-STACK), M2 |  | QA документации и Control Center — PASS |
| 16 Backend, API, база данных | FastAPI /v1, PostgreSQL с PostGIS, миграции, OpenAPI, роли, геопоиск, SOS, сметы и заказ-наряд. Раунд 2 принят (#18) |  | 29/29 (независимый backend-прогон) |
| 18 Картография и реальный офлайн | На Android приняты карта, маршрут (#24), офлайн-регион Алматы (#25) и свой OSRM в локальном тесте (#26). |  | PASS на Android: маршрут OSRM и его линия на карте, 3,7 км / 5 мин |
<!-- /AUTO:done -->

## Ближайшие задачи

<!-- AUTO:next -->
- [ ] #30: проверка подготовки P-B из 6639c39 — deploy/beta, режим беты, копии и восстановление (повторить backend/scripts/beta_drill.py); решения владельца: коды входа через SSH, маршруты без OSRM, B-025 — https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/deploy/beta/README.md — этап 23, отвечает: ChatGPT / Владелец
- [ ] #30 после покупки: AdastraCloud VPS S + MEGAHOST S3 50 — развернуть по runbook, проверить закрытость бакетов и раздельные права, копию и восстановление, HTTPS и вход с телефона через мобильную сеть — этап 23, отвечает: Владелец / ChatGPT
- [ ] #29: APK 0.19.6 (versionCode 15) из 8efb464 — повторная визуальная проверка офлайн-карты Алматы на Meizu (D-058): SOS не перекрыт онлайн и офлайн; включает Бета-клуб #23 — https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-19/d058/D058_LAYOUT.md — этап 19, отвечает: ChatGPT / Владелец
- [ ] Первый срез #23 принят на Meizu. До первой группы подготовить тестовый контур и закрыть зависимости B-024—B-027. https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/23#issuecomment-7908299489 — этап 23, отвечает: Владелец / ChatGPT
- [ ] #30: подготовить развёртывание тестового FastAPI/PostGIS и проверить восстановление из закрытого S3 локально. План 10 760 ₸/мес; закупка и публикация отдельно. https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/30 — этап P-B, отвечает: Claude → ChatGPT
- [ ] #29: тексты EN и KZ — проверка носителем языка; срок жизни кода A3 (предложение 10 мин) — решение владельца — этап 19, отвечает: Владелец
- [ ] #27: D-057 — повтор после физического обрыва (0.19.3) проверить при нативной приёмке перед закрытой бетой — этап 19, отвечает: ChatGPT / Владелец
- [ ] #19: решение по первому срезу этапа 17 (Android на телефоне — PASS по проверке ChatGPT/владельца; iOS — BLOCKED) — этап 17, отвечает: ChatGPT / Владелец
- [ ] Решение по Apple Developer Program ($99/год) для установки на iPhone — этап 17, отвечает: Владелец
- [ ] Юридическая консультация по ПДн до этапа 21 и переговоры по эквайрингу до этапа 20 — этап 16–21, отвечает: Владелец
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
| 04 | R04 | Фильтры карты | B. Карта и поиск | 5 | на DS 1.0.2 |
| 05 | R05 | Карточка объекта на карте | B. Карта и поиск | 1 | на DS 1.0.2 |
| 06 | R06 | Профиль механика | B. Карта и поиск | 5 | на DS 1.0.2 |
| 07 | R07 | Запрос стоимости | C. Заказ услуги | 5 | на DS 1.0.2 |
| 08 | R08 | Поиск услуг | B. Карта и поиск | 5 | на DS 1.0.2 |
| 09 | R10 | SOS — главный | D. SOS | 3 | на DS 1.0.2 |
| 10 | R11 | Экстренные службы | D. SOS | 3 | на DS 1.0.2 |
| 11 | R12 | SOS: место и мотоцикл | D. SOS | 3 | на DS 1.0.2 |
| 12 | R13 | SOS: неисправность | D. SOS | 3 | на DS 1.0.2 |
| 13 | R14 | SOS: описание и фото | D. SOS | 3 | на DS 1.0.2 |
| 14 | R15 | SOS: помощь и отправка | D. SOS | 3 | на DS 1.0.2 |
| 15 | R16 | SOS: предложения | D. SOS | 3 | на DS 1.0.2 |
| 16 | R17 | SOS: статус заявки | D. SOS | 3 | на DS 1.0.2 |
| 17 | R20 | Предложение механика | C. Заказ услуги | 6 | на DS 1.0.2 |
| 18 | R21 | Электронный заказ-наряд | C. Заказ услуги | 6 | на DS 1.0.2 |
| 19 | R22 | Подтверждение и оплата | C. Заказ услуги | 6 | на DS 1.0.2 |
| 20 | R23 | Оценка механика | C. Заказ услуги | 6 | на DS 1.0.2 |
| 21 | R30 | Сообщения | E. Сообщения | 6 | на DS 1.0.2 |
| 22 | R31 | Чат с механиком | E. Сообщения | 6 | на DS 1.0.2 |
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
| 37 | M01 | Активация роли механика | I. Роль механика | 7 | на DS 1.0.2 |
| 38 | M02 | Анкета: специализация | I. Роль механика | 7 | на DS 1.0.2 |
| 39 | M03 | Анкета: оборудование и цены | I. Роль механика | 7 | на DS 1.0.2 |
| 40 | M04 | Верификация механика | I. Роль механика | 7 | на DS 1.0.2 |
| 41 | M10 | Дашборд механика | J. Работа механика | 8 | на DS 1.0.2 |
| 42 | M11 | Запросы помощи рядом | J. Работа механика | 8 | на DS 1.0.2 |
| 43 | M12 | Детали запроса | J. Работа механика | 8 | на DS 1.0.2 |
| 44 | M13 | Отправка предложения | J. Работа механика | 8 | на DS 1.0.2 |
| 45 | M14 | Предложение принято: в путь | J. Работа механика | 8 | на DS 1.0.2 |
| 46 | M15 | Диагностика на месте | J. Работа механика | 8 | на DS 1.0.2 |
| 47 | M16 | Конструктор сметы | K. Смета и выполнение | 9 | на DS 1.0.2 |
| 48 | M17 | Чат с клиентом | E. Сообщения | 9 | на DS 1.0.2 |
| 49 | M18 | Заказ-наряд в работе | K. Смета и выполнение | 9 | на DS 1.0.2 |
| 50 | M19 | Завершение работ | K. Смета и выполнение | 9 | на DS 1.0.2 |
| 51 | M20 | Оплата получена | K. Смета и выполнение | 9 | на DS 1.0.2 |
| 52 | M30 | Доход и выплаты | L. Бизнес механика | 12 | на DS 1.0.2 |
| 53 | M31 | Расписание | L. Бизнес механика | 12 | заглушка |
| 54 | M32 | Публичный профиль механика | L. Бизнес механика | 12 | на DS 1.0.2 |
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

**GitHub**

- [Независимая приёмка этапа 9 (ChatGPT, 10.12.2026, PASS)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/8#issuecomment-7578604811)
- [Независимая приёмка этапа 12 (ChatGPT, 10.12.2026, PASS)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/11#issuecomment-7583152738)
- [Независимая приёмка A-P (ChatGPT, 10.12.2026, PASS)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/12#issuecomment-7585367220)
- [Независимая приёмка этапа 13 и M1 (ChatGPT, 10.12.2026, PASS)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/13#issuecomment-7587490520)

**Этап 15**

- [Записка выбора стека и архитектуры](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-15/DECISION_BRIEF.md)
- [Сравнение вариантов A/B/C: часы, расходы, перенос данных](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-15/OPTIONS.md)
- [Схемы системы и модель данных](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-15/ARCHITECTURE.md)
- [Персональные данные в РК, сверка источников](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-15/PDN_KZ.md)

**GitHub**

- [Независимое QA #15 (D-042, D-043) на 430 × 932 — PASS](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/15#issuecomment-7613313123)

**Этап 16**

- [Backend: запуск, тесты, синтетические участники](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/backend/README.md)
- [Контракт API /v1 и отложенное по этапам](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-16/API.md)
- [Примеры запросов и ответов](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-16/EXAMPLES.md)
- [OpenAPI (YAML)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/backend/openapi/openapi.yaml)
- [QA ChatGPT этапа 16, раунд 1 (FAIL P2: отмена/замена)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/18#issuecomment-7615631319)
- [Независимая приёмка этапа 16, раунд 2 — PASS](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/18#issuecomment-7618248159)

**Этап 17**

- [Мобильное приложение: сборки и подключение телефона](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/mobile/README.md)
- [Первый срез: статус по платформам и проверки](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-17/README.md)
- [Сквозной SOS через реальный FastAPI (две сессии)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-17/E2E_RESULT.md)
- [Интерфейс в веб-рендере, скриншоты](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-17/UI_WEB_CHECK.md)
- [#20: панель навигации Android — изменение и чек-лист](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-17/ANDROID_NAV_BAR.md)
- [#22: иконка, экран запуска, микротизер — проверка и шаги](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-17/BRAND_LAUNCH.md)

**Этап 18**

- [Первый блок (#24): каркас, карта, поиск, карточка, маршрут — результаты и проверка на телефоне](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-18/README.md)
- [Источник маршрутов для пилота в Казахстане](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-18/ROUTING.md)
- [Офлайн-регионы (#25): формат, данные и лицензия, подготовка региона, результаты и приёмка на телефоне](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-18/OFFLINE.md)
- [Свой OSRM (#26): данные, воспроизведение, результаты по средам](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-18/OSRM.md)
- [Записка владельцу: маршрутизация для пилота — варианты, координаты, журналы, затраты, решения](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-18/ROUTING_PILOT_NOTE.md)

**Этап 19**

- [Этап 19: мобильный MVP (#29) и чат по заказу (#27) — что сделано, правила, API, миграции, результаты по средам](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-19/README.md)
- [Матрица 44 MVP-экранов и A1–A4 (#29): веб, автотесты и телефон раздельно](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-19/MVP_MATRIX.md)
- [D-058 (#29 р.2): расположение SOS и плашек карты — веб 16/16](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-19/d058/D058_LAYOUT.md)
- [Сквозной заказ клиент + API (#29): 36/36](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-19/E2E_ORDER.md)
- [Ревизия Android (#28) · проверено на Meizu 0.19.2, разница до MVP и магазинов](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/qa/ANDROID_COVERAGE_0191.md)
- [Ревизия #28 по всему Roadmap 1.1 · Meizu 0.19.4 и путь до пилота](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/qa/ROADMAP_REVISION_0194.md)

**Этап 23**

- [Бета-клуб NOMAD (#23): первый срез — запуск, учётные записи, ограничения, результаты по средам](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-23/README.md)
- [Бета-клуб: e2e через API (37/37) и веб-рендер (20/20)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/stage-23/E2E_CLUB.md)
- [Подготовка тестового сервера, решение и бюджет (#30)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/30)
- [AdastraCloud VPS S · Астана · 9 760 ₸/мес](https://adastracloud.kz/ru/#tariffs)
- [MEGAHOST S3 50 · Актау · 1 000 ₸/мес](https://megahost.kz/storage/)
- [P-B (#30): развёртывание закрытой беты — runbook, откат, диагностика](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/deploy/beta/README.md)
- [P-B (#30): локальный прогон — копия и восстановление (27/27)](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/blob/main/docs/beta-deploy/DRILL.md)
<!-- /AUTO:links -->

## Как обновлять

1. Изменить `dashboard/project-data.json`: статус этапа, экраны, время, QA, расходы, дату `meta.updated`.
2. Запустить `python3 tools/sync_docs.py`. Скрипт проверяет данные и обновляет таблицы в `docs/`.
3. Проверить, что `python3 tools/sync_docs.py --check` завершается без ошибок, и опубликовать.
