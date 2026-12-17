# NOMAD MECHANICS — мобильное приложение (этап 17)

Expo SDK 58 / React Native 0.88 / TypeScript, навигация — Expo Router (`src/app`). Работает только с тестовым FastAPI этапа 16 на синтетических данных. Первый срез — сквозной SOS «выездной механик» (райдер и механик). Статус сборок по платформам — [docs/stage-17/README.md](../docs/stage-17/README.md).

> Только тестовый контур: без реальных звонков, SMS, пушей, платежей и публикации в магазинах. Тестовый backend не открывать в интернет.

## Что внутри

| Путь | Что |
|---|---|
| `src/app/` | экраны: вход и роль (`index`), райдер (`rider/`), механик (`mechanic/`) |
| `src/core/` | ядро без React Native: API-клиент `/v1`, отправки с `Idempotency-Key` (`outbox.ts`), адрес API, подписи |
| `src/lib/` | сессия (токен в SecureStore), хранилище устройства |
| `src/ui/` | тема DS 1.0.2 (тёмная) и базовые элементы |
| `app.config.ts` | конфигурация Expo: идентификаторы, плагины, HTTP в локальной сети для тестового приложения |
| `eas.json` | профили сборок: `development`, `development-simulator`, `apk` |
| `tests/` | модульные проверки ядра (`npm test`) |
| `scripts/e2e_sos.ts` | сквозной SOS через реальный FastAPI в двух сессиях (`npm run e2e`) |
| `scripts/ui_web_check.py`, `scripts/serve_web.mjs` | проверка интерфейса в веб-рендере (иллюстрация, не нативная сборка) |

## Установка

```bash
cd mobile
npm ci                 # зависимости строго по package-lock.json (Node 22)
npm run typecheck      # TypeScript
npm run lint           # ESLint (expo lint)
npm test               # ядро клиента
```

## 1. Запустить тестовый API (компьютер в доверенной локальной сети)

```bash
cd backend && . .venv/bin/activate          # подготовка — backend/README.md
alembic upgrade head && python -m app.seed   # синтетические аккаунты
uvicorn app.main:app --host 0.0.0.0 --port 8000   # 0.0.0.0 — чтобы телефон в той же Wi-Fi сети видел API
```

- Узнайте IP компьютера в локальной сети: macOS `ipconfig getifaddr en0`, Linux `hostname -I`, Windows `ipconfig` (IPv4-адрес). Пример: `192.168.1.20`.
- Проверка с телефона: откройте в браузере телефона `http://192.168.1.20:8000/v1/health` — должен прийти `{"status":"ok",…}`.
- Разрешите входящие подключения к порту 8000 **только в локальной сети** (брандмауэр). Не пробрасывайте порт на роутере и не используйте туннели в интернет: это тестовый контур.
- Сеть должна быть доверенной (домашняя/офисная Wi-Fi), без «изоляции клиентов» (гостевые сети часто запрещают устройствам видеть друг друга).

## 2. Адрес API в приложении

| Где запущено | Адрес |
|---|---|
| Телефон в той же Wi-Fi | `http://<IP компьютера>:8000`, например `http://192.168.1.20:8000` |
| Эмулятор Android | `http://10.0.2.2:8000` (по умолчанию) |
| iOS Simulator | `http://127.0.0.1:8000` (по умолчанию) |

Задать адрес можно двумя способами: (1) на экране входа — поле «Адрес тестового API» → «Проверить и сохранить» (адрес сохраняется на устройстве); (2) при сборке — переменная `EXPO_PUBLIC_API_URL=http://192.168.1.20:8000`. Для локальной сети по HTTP включены `usesCleartextTraffic` (Android, через `expo-build-properties`) и `NSAllowsLocalNetworking` (iOS) — только для тестового приложения; перед продуктовой сборкой — HTTPS (этап 21).

## 3. Сборка Android APK

**Вариант А — EAS (облако Expo, бесплатный аккаунт; без Android Studio).** Один раз:
```bash
npx eas-cli@latest login            # бесплатный аккаунт Expo (вводит владелец; токены в репозиторий не кладутся)
npx eas-cli@latest init             # создаст проект на expo.dev и покажет projectId — добавьте его в app.config.ts
                                     # (extra: { eas: { projectId: "…" } }) и закоммитьте; projectId не секрет
```
APK, который **работает без запущенного Metro** (JS встроен в приложение), профиль `apk`:
```bash
EXPO_PUBLIC_API_URL=http://192.168.1.20:8000 npx eas-cli@latest build -p android --profile apk
```
Development-сборка (dev client; JS берётся с Metro на компьютере — для разработки):
```bash
npx eas-cli@latest build -p android --profile development
npx expo start --dev-client          # Metro на компьютере; телефон в той же сети
```
Готовый APK: ссылка/QR в выводе `eas build` и на expo.dev → скачать на телефон → установить (разрешить установку из этого источника).

**Вариант Б — локально (Android Studio, JDK 17, Android SDK).**
```bash
npx expo prebuild -p android         # создаст android/ (в git не попадает)
EXPO_PUBLIC_API_URL=http://192.168.1.20:8000 npx expo run:android --variant release   # APK без Metro на подключённое устройство
# или APK-файл: cd android && ./gradlew assembleRelease → android/app/build/outputs/apk/release/app-release.apk
```

### Системная панель навигации Android (#20, с версии 0.17.1; автоскрытие — 0.17.2)

Нижняя панель Android скрыта: появляется по свайпу от нижнего края и сама скрывается. Если прошивка оставляет её видимой, она прозрачная поверх тёмного фона, со светлыми кнопками. Настройки — плагины `expo-navigation-bar` и `./plugins/withImmersiveNavigationBar` (режим свайпа и скрытие в `MainActivity`) в `app.config.ts`, страховка автоскрытия — `src/ui/SystemBars.tsx`; это нативная настройка, поэтому нужна **новая APK** (той же командой EAS, профиль `apk`). Версия 0.17.2 (versionCode 3) ставится поверх 0.17.0 (1) и 0.17.1 (2) при той же подписи EAS. Чек-лист проверки на телефоне — `docs/stage-17/ANDROID_NAV_BAR.md`.

### Иконка, экран запуска и микротизер (#22, 0.17.3)

Фирменная иконка из утверждённой эмблемы и экран запуска на `#080808` — нативные ресурсы, нужна новая APK. Микротизер показывается один раз при первом открытии чистой установки. Ресурсы генерирует `python3 tools/make_brand_assets.py`. Шаги проверки — `docs/stage-17/BRAND_LAUNCH.md`. 0.17.3 (versionCode 4) ставится поверх 0.17.0–0.17.2. Клавиатура в формах (#20, раунд 3) — 0.17.4 (versionCode 5): общий `Screen` поднимает содержимое над клавиатурой, т. к. при edge-to-edge окно под неё не сжимается.

### Этап 18: карта, поиск, карточка, маршрут (#24, 0.18.0)

Вкладки «Карта · Поиск · Чат · Профиль», карта MapLibre Native со стилем OpenFreeMap (`EXPO_PUBLIC_MAP_STYLE_URL` — другой стиль), маркеры с кластерами, публичная карточка исполнителя, «Маршрут» → «В NOMAD» (линия от сервера `/v1/route`) или внешняя карта. Новые нативные модули (`@maplibre/maplibre-react-native`, `expo-location`) — нужна новая APK. 0.18.0 (versionCode 6) ставится поверх 0.17.x. Backend для маршрутов по дорогам: `ROUTER_URL=https://router.project-osrm.org` (только синтетические точки). Проверка — `docs/stage-18/README.md`.

Проверки без устройства: `python ../backend/scripts/fake_osrm.py 5005` + API с `ROUTER_URL=http://127.0.0.1:5005`, веб-рендер со стилем `EXPO_PUBLIC_MAP_STYLE_URL=http://127.0.0.1:8081/test-style.json` и `python scripts/ui_map_check.py http://127.0.0.1:8081 <каталог> ../backend/scripts/fake_osrm.py ../backend/.venv/bin/python`.

### Чат и уведомления (#27, 0.19.0)

Вкладка «Чат» — переписка по заказу (после выбора исполнителя или запроса стоимости), экран «Уведомления», баннеры внутри приложения, настройка в профиле. Отправка без автоповтора: «Не отправлено» → «Повторить» с тем же `client_msg_id`. Проверки: `npm run e2e:chat -- http://127.0.0.1:8000 ../docs/stage-19/E2E_CHAT.md`, `python scripts/ui_chat_check.py http://127.0.0.1:8081 ../docs/stage-19/screens`. 0.19.0 (versionCode 9, minSdk 24) ставится поверх 0.18.2. Подробно — `docs/stage-19/README.md`.

### Мобильный MVP (#29, 0.19.4)

Сквозной заказ для двух ролей: выездной механик, мастерская, эвакуатор, «эвакуатор + мастерская» и запрос стоимости.

- Цепочка: смета и согласование → заказ-наряд → подтверждение → оценка. Код передачи A3.
- Профиль со сменой роли, гараж с историей и напоминаниями A2, анкета механика.
- Настройки RU/EN/KZ (EN и KZ — черновик), экстренные службы без входа, A1 и A4 (локально).
- Оплата — ДЕМО.

Проверки:
- `npm run e2e:order -- http://127.0.0.1:8000 ../docs/stage-19/E2E_ORDER.md`;
- `python scripts/ui_order_check.py http://127.0.0.1:8081 ../docs/stage-19/mvp`.

0.19.4 (versionCode 13) ставится поверх 0.19.3. Матрица экранов — `docs/stage-19/MVP_MATRIX.md`.

### Офлайн-регионы (#25, 0.18.2)

Профиль → «Офлайн-карты»: регион PMTiles с нашего API, прогресс, повтор, удаление; без сети подложка — скачанный регион. 0.18.2 (versionCode 8) ставится поверх 0.18.1 и 0.18.0. Подготовка региона — `node tools/offline/build_region.mjs …` (Алматы — из сборки Protomaps, тестовый — `--test-firenze`), проверка в браузере — `python scripts/ui_offline_check.py http://127.0.0.1:8081 <каталог>`. Подробно — `docs/stage-18/OFFLINE.md`.

## 4. iOS

| Цель | Что нужно |
|---|---|
| iOS Simulator | macOS с Xcode **или** EAS: `npx eas-cli@latest build -p ios --profile development-simulator` (Apple Developer не нужен; ставится в Simulator на Mac: `npx eas-cli@latest build:run -p ios --latest`) |
| Физический iPhone | Платный Apple Developer Program ($99/год), регистрация iPhone (`npx eas-cli@latest device:create` → UDID), сборка `npx eas-cli@latest build -p ios --profile development` (профиль с `distribution: internal` — ad hoc), на iPhone — режим разработчика (Настройки → Конфиденциальность и безопасность → Режим разработчика). Новое устройство Apple может обрабатывать 24–72 ч |

## 5. Проверка сценария

1. Телефон 1 (или симулятор) — вход `+447700900001` → «Райдер» → «SOS · выездной механик» → «Далее» → «Подтвердить и отправить».
2. Телефон 2 — вход `+447700900011` → «Механик» → заявка в ленте → цена и время → «Предложить» → «Подтвердить».
3. Телефон 1 — «Обновить» → цена и время → «Выбрать» → «Подтвердить выбор».
4. Телефон 2 — «Обновить» → «Выехал». Телефон 1 — «Обновить»: статус «Выехал» (`on_way`).
5. Без сети: включите режим полёта перед «Подтвердить и отправить» → «Заявка НЕ отправлена…»; выключите — заявка сама не уходит; «Отправить повторно» отправляет её с тем же ключом идемпотентности.
6. Перезапуск: закройте приложение и откройте снова — заявка и статус читаются с сервера.

Код входа приходит в ответе сервера (тестовый контур этапа 16, SMS не отправляется).

## Проверки без устройства

```bash
npm run e2e -- http://127.0.0.1:8000 ../docs/stage-17/E2E_RESULT.md   # ядро клиента, две сессии, реальный API
npm run export:native     # JS-бандлы Hermes для Android и iOS (проверка сборки Metro; не нативная сборка)
npm run export:web && node scripts/serve_web.mjs 8081 http://127.0.0.1:8000 &
python3 scripts/ui_web_check.py http://127.0.0.1:8081 ../docs/stage-17/screens   # интерфейс в веб-рендере
```
