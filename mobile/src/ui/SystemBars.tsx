// Системная панель навигации Android (#20). Цель: тёмный экран NOMAD без постоянной светлой полосы снизу;
// панель появляется по свайпу от нижнего края и сама скрывается.
//
// Основной механизм — нативный (plugins/withImmersiveNavigationBar.js): MainActivity задаёт режим
// BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE и скрывает панель в onCreate и при каждом возврате фокуса окну.
// Здесь — только JS-уровень:
// • <NavigationBar hidden style="light" /> — то же состояние для expo-navigation-bar (светлые кнопки, если панель видна);
// • страховка автоскрытия (раунд 2): если прошивка показала панель и не убрала её сама, через AUTO_HIDE_MS
//   без новых изменений скрываем её снова. setVisibilityAsync вызывает натив всегда — в отличие от
//   NavigationBar.setHidden, который не вызывает натив при неизменном значении (поэтому повторное скрытие
//   раунда 1 через setHidden при возврате из фона ничего не делало и удалено).
// Строка состояния не трогается; iOS и web — без изменений.
import { addVisibilityListener, NavigationBar, setVisibilityAsync } from 'expo-navigation-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

export const AUTO_HIDE_MS = 3500;

export function AndroidSystemBars() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sub = addVisibilityListener(({ visibility }) => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (visibility === 'visible') {
        timer = setTimeout(() => { timer = null; setVisibilityAsync('hidden').catch(() => {}); }, AUTO_HIDE_MS);
      }
    });
    return () => { sub.remove(); if (timer) clearTimeout(timer); };
  }, []);
  return Platform.OS === 'android' ? <NavigationBar hidden style="light" /> : null;
}
