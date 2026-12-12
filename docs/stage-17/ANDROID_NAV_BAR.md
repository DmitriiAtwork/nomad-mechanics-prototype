# Этап 17 · #20 — системная панель навигации Android

**Наблюдение владельца** (APK 0.17.0 (1), коммит `881c442`): на Android с кнопочной навигацией под тёмным экраном NOMAD постоянно видна светлая полоса системной панели.

**Причина** (по конфигурации): в SDK 58 приложение работает edge-to-edge (`edgeToEdgeEnabled=true`), панель навигации прозрачна, но Android по умолчанию включает «контрастную подложку» (`enforceNavigationBarContrast=true`) — при кнопочной навигации это полупрозрачная светлая полоса. Скрытие панели в проекте не было настроено.

## Изменение (только Android, версия 0.17.1, versionCode 2)

| Что | Где | Эффект |
|---|---|---|
| `expo-navigation-bar` `~58.0.4`, плагин `{ hidden: true, enforceContrast: false, style: "light" }` | `app.config.ts` | в теме Android: `expoNavigationBarHidden=true` (скрыта с первого кадра), `android:enforceNavigationBarContrast=false` (без светлой подложки), `android:windowLightNavigationBar=false` (светлые кнопки) |
| `NavigationBar.setHidden(true)` при запуске и возврате из фона, `<NavigationBar hidden style="light" />` | `src/ui/SystemBars.tsx`, `src/app/_layout.tsx` | режим `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`: панель появляется по свайпу снизу поверх приложения и сама скрывается; часть прошивок возвращает панель после смены приложения — повторное скрытие |
| `expo-system-ui` `~58.0.7` | `package.json` | фон окна `#080808` и тёмный стиль интерфейса — без светлых участков за прозрачными системными областями |

Не менялись: верхняя строка состояния (`expo-status-bar`, светлый текст), iOS (safe area, `SafeAreaView edges=['bottom']` в `Screen`), сценарий SOS, backend, веб-прототип.

Проверено по исходнику `expo-navigation-bar` 58.0.4: `setHidden` ставит `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE` и скрывает `navigationBars()`; скрытие из темы при `onCreate` поведение не задаёт, поэтому `setHidden(true)` из JS обязателен — он вызывается при монтировании.

## Проверки Claude (12.12.2026)

| Проверка | Итог |
|---|---|
| `npx expo prebuild --platform android --no-install` (во временной копии) — `styles.xml`: `expoNavigationBarHidden=true`, `enforceNavigationBarContrast=false`, `windowLightNavigationBar=false`, `windowBackground=#080808`; `build.gradle`: versionCode 2, versionName 0.17.1; `edgeToEdgeEnabled=true`; `windowSoftInputMode=adjustResize` | PASS |
| `npm ci` из lock-файла, `npm run typecheck`, `npx expo lint`, `npm test` 17/17, `export:native` (бандлы Hermes Android/iOS) | PASS |
| Веб-рендер, Chrome 390 × 844 — 15/15 (сценарий SOS не изменился; на web компонент панели ничего не делает) | PASS |
| Сборка APK 0.17.1 | **BLOCKED** в среде Claude (нет Android SDK/Gradle, EAS) |
| Внешний вид и свайп на физическом Android | **BLOCKED** — проверка на телефоне владельца |

## Сборка новой APK

```bash
cd mobile
npm ci
EXPO_PUBLIC_API_URL=http://<IP ПК>:8000 npx eas-cli@latest build -p android --profile apk
```

Установить APK из ссылки EAS поверх 0.17.0 (данные входа сохранятся при той же подписи). Если Android откажет из-за другой подписи — удалить 0.17.0 и установить заново.

## Чек-лист на телефоне (кнопочная и жестовая навигация)

1. Вход, «Кабинет механика», экран заявки райдера, «Новая заявка»: снизу нет светлой полосы; верхняя строка состояния на месте.
2. Свайп от нижнего края: панель появляется поверх приложения и через несколько секунд скрывается; «Назад», «Домой», «Недавние» работают.
3. Длинный экран: прокрутка до конца — «Обновить» и «Сменить роль» нажимаются, в том числе при показанной панели.
4. Поле ввода (телефон, код, описание, цена): клавиатура не закрывает поле и кнопку под ним; после закрытия клавиатуры панель снова скрыта.
5. Свернуть приложение и вернуться: панель снова скрыта; системное «Назад» с главного экрана выходит из приложения.
6. Если прошивка оставляет панель видимой — она прозрачная, кнопки светлые, полоса не светлая.

Если пункт 4 не проходит (Android 15+ с edge-to-edge не сжимает окно под клавиатуру) — это отдельная правка экранов форм, повышение до P2 по условиям #20.
