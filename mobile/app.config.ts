// Конфигурация Expo (вместо app.json). HTTP в локальной сети разрешён только для тестового приложения:
// usesCleartextTraffic (Android) и NSAllowsLocalNetworking (iOS); продукт — HTTPS (этап 21).
import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  "name": "NOMAD MECHANICS (dev)",
  "slug": "nomad-mechanics",
  "version": "0.17.3",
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
      }
    }
  },
  "android": {
    // 0.17.3 (4) — #22 фирменная иконка, экран запуска, микротизер + #20 раунд 2 (панель навигации);
    // ставится поверх 0.17.0 (1) … 0.17.2 (3)
    "versionCode": 4,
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
