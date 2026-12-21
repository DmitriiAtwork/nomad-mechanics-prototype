// Конфигурация Expo (вместо app.json). HTTP в локальной сети разрешён только для тестового приложения:
// usesCleartextTraffic (Android) и NSAllowsLocalNetworking (iOS); продукт — HTTPS (этап 21).
import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  "name": "NOMAD MECHANICS (dev)",
  "slug": "nomad-mechanics",
  "version": "0.19.7",
  "orientation": "portrait",
  "icon": "./assets/icon.png",
  "scheme": "nomadmechanics",
  "userInterfaceStyle": "dark",
  "backgroundColor": "#080808",
  "ios": {
    "supportsTablet": false,
    "bundleIdentifier": "kz.nomadmechanics.dev",
    "infoPlist": {
      "NSAppTransportSecurity": {
        "NSAllowsLocalNetworking": true
      },
      // этап 18: проверка, установлено ли приложение Google Maps (иначе — веб-версия)
      "LSApplicationQueriesSchemes": ["comgooglemaps"]
    }
  },
  "android": {
    // 0.19.7 (16) — #30 P-B: вход в закрытой бете — поле кода показывается и без кода в ответе сервера (код выдаёт
    // владелец лично); подсказка о синтетических аккаунтах скрыта на сервере беты.
    // 0.19.6 (15) — #29 р.2, D-058: SOS и «Моё местоположение» на карте — в потоке над нижним блоком (не перекрываются
    // плашками источника и «ДЕМО-объекты», офлайн-подсказкой и сообщениями); на малой высоте — в ряд.
    // 0.19.5 (14) — #23: Бета-клуб NOMAD — приглашения, лента и обсуждения, скриншоты из галереи (expo-image-picker,
    // новый нативный модуль → нужна новая APK), очередь владельца со статусами.
    // 0.19.4 (13) — #29: мобильный MVP по ревизии #28 — сквозной заказ (смета, заказ-наряд, A3, оценка), «эвакуатор +
    // мастерская», запрос стоимости, профиль и смена роли, гараж и история, анкета механика, настройки RU/EN/KZ, госслужбы.
    // 0.19.3 (12) — #27 раунд 4 (исключение владельца): отправка в чат ждёт ответа ≤ 8 с, «Отправляется…» сразу.
    // 0.19.2 (11) — #27 раунд 3: уведомления о запросе стоимости ведут в диалог сделки (обе стороны).
    // 0.19.1 (10) — #27 раунд 2: переход из уведомления по роли получателя в заказе (не по выбранной роли).
    // 0.19.0 (9) — этап 19, #27: чат по заказу и уведомления внутри приложения. minSdk 24 (Android 7) — по умолчанию RN.
    // 0.18.2 (8) — #25 раунд 2: установка офлайн-региона на Android (шрифты с пробелами), диагностика шага ошибки.
    // 0.18.1 (7) — этап 18, #25: офлайн-регионы (PMTiles, «Офлайн-карты»). Включает 0.18.0 (6) — #24: каркас,
    // карта, поиск, карточка, маршрут — и всё из 0.17.x. Ставится обновлением поверх 0.18.0
    "versionCode": 16,
    "package": "kz.nomadmechanics.dev",
    "adaptiveIcon": {
      "backgroundColor": "#080808",
      "foregroundImage": "./assets/android-icon-foreground.png",
      "backgroundImage": "./assets/android-icon-background.png",
      "monochromeImage": "./assets/android-icon-monochrome.png"
    },
    "predictiveBackGestureEnabled": false
  },
  "web": {
    "favicon": "./assets/favicon.png",
    "bundler": "metro",
    "output": "single"
  },
  "plugins": [
    "expo-router",
    "expo-secure-store",
    [
      "expo-build-properties",
      {
        "android": {
          "usesCleartextTraffic": true
        }
      }
    ],
    // #20: панель навигации Android скрыта с первого кадра, прозрачная и со светлыми кнопками,
    // если показана (свайп снизу или прошивка не даёт скрыть). Требует новой нативной сборки (APK).
    [
      "expo-navigation-bar",
      {
        "hidden": true,
        "enforceContrast": false,
        "style": "light"
      }
    ],
    // #20, раунд 2: режим «показ по свайпу и автоскрытие» задаётся нативно в MainActivity
    // (onCreate и каждый возврат фокуса окну), а не только из JS — см. plugins/withImmersiveNavigationBar.js
    "./plugins/withImmersiveNavigationBar",
    // #23 Бета-клуб: выбор скриншотов из галереи. Камера и микрофон не запрашиваются.
    [
      "expo-image-picker",
      {
        "photosPermission": "NOMAD открывает галерею только чтобы приложить скриншот к сообщению в Бета-клубе.",
        "cameraPermission": false,
        "microphonePermission": false
      }
    ],
    // этап 18: нативная карта MapLibre (тайлы OpenFreeMap) и геопозиция только «при использовании»
    "@maplibre/maplibre-react-native",
    [
      "expo-location",
      {
        "locationWhenInUsePermission": "NOMAD показывает вашу точку на карте и ищет помощь рядом. Координаты не передаются сторонним сервисам без вашего согласия.",
        "isAndroidBackgroundLocationEnabled": false,
        "isIosBackgroundLocationEnabled": false
      }
    ],
    // #22: экран запуска — оригинальная эмблема на Carbon Black #080808 (раньше фон был белым — светлая вспышка)
    [
      "expo-splash-screen",
      {
        "backgroundColor": "#080808",
        "image": "./assets/splash-icon.png",
        "imageWidth": 240,
        "resizeMode": "contain"
      }
    ]
  ],
  "experiments": {
    "typedRoutes": false
  }
};

export default config;
