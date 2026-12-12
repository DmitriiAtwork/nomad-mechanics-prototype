// Конфигурация Expo (вместо app.json). HTTP в локальной сети разрешён только для тестового приложения:
// usesCleartextTraffic (Android) и NSAllowsLocalNetworking (iOS); продукт — HTTPS (этап 21).
import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  "name": "NOMAD MECHANICS (dev)",
  "slug": "nomad-mechanics",
  "version": "0.17.0",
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
    ]
  ],
  "experiments": {
    "typedRoutes": false
  }
};

export default config;
