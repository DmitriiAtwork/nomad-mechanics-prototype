// Конфигурация Expo (вместо app.json). HTTP в локальной сети разрешён только для тестового приложения:
// usesCleartextTraffic (Android) и NSAllowsLocalNetworking (iOS); продукт — HTTPS (этап 21).
import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  "name": "NOMAD MECHANICS (dev)",
  "slug": "nomad-mechanics",
  "version": "0.18.0",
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
    // 0.18.0 (6) — этап 18, #24: каркас, карта MapLibre/OpenFreeMap, поиск, карточка, маршрут «В NOMAD».
    // Включает 0.17.4 (5): клавиатура, иконка, тёмный запуск, микротизер, автоскрытие панели. Ставится поверх 0.17.x
    "versionCode": 6,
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
