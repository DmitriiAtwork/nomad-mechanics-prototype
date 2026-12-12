# Этап 17, первый срез — сквозной SOS в Expo через реальный FastAPI

Задача [#19](https://github.com/DmitriiAtwork/nomad-mechanics-prototype/issues/19). Проект — [`mobile/`](../../mobile/README.md) (Expo SDK 58, React Native 0.88, TypeScript, Expo Router). API — принятый этап 16 без изменений ([контракт](../stage-16/API.md)). Только тестовый контур и синтетические данные. **Этап 17 открыт** до проверки на устройствах; дальнейшие экраны — отдельной постановкой.

## Статус по платформам

| Платформа | Нативная сборка | Запуск сценария на устройстве / симуляторе | Причина и следующий шаг |
|---|---|---|---|
| **Android** | **BLOCKED** | **BLOCKED** | В среде Claude закрыты `dl.google.com`, `maven.google.com`, `services.gradle.org`, `repo.maven.apache.org`, `plugins.gradle.org` (Android SDK, Gradle, Maven), `api.expo.dev` (EAS) и нет KVM для эмулятора. **Шаг владельца:** `npx eas-cli@latest login` (бесплатный аккаунт Expo) → `npx eas-cli@latest init` → `EXPO_PUBLIC_API_URL=http://<IP компьютера>:8000 npx eas-cli@latest build -p android --profile apk` → установить APK на телефон → сценарий из [mobile/README.md](../../mobile/README.md#5-проверка-сценария) с API на компьютере в той же Wi-Fi |
| **iOS Simulator** | **BLOCKED** | **BLOCKED** | Нет macOS/Xcode в среде Claude, нет доступа к EAS. **Шаг:** Mac с Xcode: `npx eas-cli@latest build -p ios --profile development-simulator` (Apple Developer не нужен) → `npx eas-cli@latest build:run -p ios --latest`, или локально `npx expo run:ios` |
| **iPhone (физический)** | **BLOCKED** | **BLOCKED** | Нужны: платный Apple Developer Program ($99/год — платная услуга, без решения владельца не оформляется), регистрация iPhone (`eas device:create`, UDID), подпись ad hoc через EAS (профиль `development`), режим разработчика на iPhone. Новое устройство Apple может обрабатывать 24–72 ч |

Expo Go и веб-рендер нативной сборкой не считаются — ниже они только подтверждают логику клиента и экраны.

## Что реально проверено (Claude, не независимо)

| Проверка | Как | Итог |
|---|---|---|
| Проект воспроизводим | `npm ci` по `package-lock.json`, Node 22 | PASS |
| Типы и линтер | `npm run typecheck` (приложение + ядро/скрипты), `npm run lint` (expo lint) | PASS, 0 ошибок |
| Ядро клиента | `npm test` — ошибки API, «нет сети», заголовки, отправки без сети, повтор с тем же ключом, отсутствие автоотправки, адрес API, вызов fetch | PASS 8/8 |
| JS-бандлы для нативных платформ | `npm run export:native` — Metro + Hermes собрали бандлы Android и iOS (по 2,6 МБ, `.hbc`) | PASS (это не APK/IPA) |
| Сквозной SOS: ядро клиента, две сессии, реальный FastAPI + PostgreSQL 16.16/PostGIS 3.4.2 | `npm run e2e` → [E2E_RESULT.md](E2E_RESULT.md): вход райдера и механика → SOS «выездной механик» → та же заявка в ленте механика → предложение → цена и время у райдера → явный выбор → «Выехал» → райдер видит `on_way` → «На месте»; без сети, потерянный ответ и повтор с тем же `Idempotency-Key` (одна заявка), перезапуск — статус с сервера | PASS 19/19 |
| Интерфейс: тот же код в веб-рендере, две сессии Chrome 390 × 844, реальный FastAPI | `scripts/ui_web_check.py` → [UI_WEB_CHECK.md](UI_WEB_CHECK.md), скриншоты `screens/` | PASS 12/12 |

Найдено и исправлено по ходу: клиент вызывал `fetch` как метод класса — браузер (и потенциально RN) отвечает «Illegal invocation», и любой запрос выглядел бы как «нет сети». Исправлено, добавлена проверка в `npm test`.

## Сценарий в приложении

| Шаг | Экран | API |
|---|---|---|
| Вход (код из ответа сервера, ТЕСТОВЫЙ КОНТУР) и выбор роли | `index` | `POST /v1/auth/otp/request`, `/otp/verify`, `GET /v1/me` |
| Райдер: SOS «выездной механик», подтверждение отправки | `rider/new` | `GET /v1/me/vehicles`, `POST /v1/sos` + `Idempotency-Key` |
| Механик: лента, предложение (цена, время), подтверждение | `mechanic/index` | `GET /v1/mechanic/feed`, `POST /v1/services/{id}/offers` + ключ |
| Райдер: цена и время, явный выбор | `rider/sos/[id]` | `GET /v1/sos/{id}`, `POST /v1/services/{id}/pick` + ключ |
| Механик: «Выехал» / «На месте» | `mechanic/index` | `GET /v1/deals`, `POST /v1/services/{id}/actions` + ключ |
| Райдер: статус после обновления (кнопка, «потянуть», опрос раз в 10 с — только чтение) | `rider/sos/[id]` | `GET /v1/sos/{id}` |

**Без сети.** Подтверждённая отправка без связи: «Заявка НЕ отправлена…», черновик с ключом сохраняется на устройстве, после восстановления связи ничего не отправляется само — только «Отправить повторно» (тот же `Idempotency-Key`, сервер не создаёт дубль). **Перезапуск.** Токен — в SecureStore, статусы читаются с сервера.

**Ограничения среза** (следующими постановками): сметы, заказ-наряд, чат, отмена/замена в интерфейсе, геолокация устройства (сейчас — тестовые координаты Алматы с меткой ДЕМО), карты (этап 18), пуши (этап 19), переводы EN/KZ, шрифты DS (сейчас системные). Механик видит действия для выездного формата. HTTP в локальной сети разрешён только для тестового приложения (`usesCleartextTraffic`, `NSAllowsLocalNetworking`).

## Запуск

Команды для API, сборок и подключения телефона по Wi-Fi — [mobile/README.md](../../mobile/README.md); backend — [backend/README.md](../../backend/README.md).
