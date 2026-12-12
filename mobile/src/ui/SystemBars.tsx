// Системная панель навигации Android (#20). Цель: тёмный экран NOMAD без постоянной светлой полосы снизу.
// • Панель скрыта (immersive): появляется по свайпу от нижнего края и сама скрывается
//   (setHidden в expo-navigation-bar ставит BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE).
// • Если устройство/версия Android всё же оставляет панель видимой — она прозрачная (enforceContrast: false
//   в app.config.ts), поверх тёмного фона, со светлыми кнопками (style: light).
// • Повторно скрываем при возврате из фона: часть прошивок возвращает панель после смены приложения.
// Верхняя строка состояния не трогается (expo-status-bar в _layout); iOS и web — без изменений.
import { NavigationBar } from 'expo-navigation-bar';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

export function AndroidSystemBars() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const apply = () => { NavigationBar.setHidden(true); NavigationBar.setStyle('light'); };
    apply();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') apply(); });
    return () => sub.remove();
  }, []);
  return Platform.OS === 'android' ? <NavigationBar hidden style="light" /> : null;
}
