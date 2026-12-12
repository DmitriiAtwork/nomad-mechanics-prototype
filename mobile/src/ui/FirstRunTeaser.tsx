// Микротизер первого открытия (#22): Carbon Black, оригинальная эмблема, короткий блик по металлу,
// слоган RIDE. REPAIR. ANYWHERE. — около секунды, без звука. Один раз на чистой установке.
// • Накладывается поверх приложения: экран входа уже готов под ним, касание — сразу пропустить.
// • «Уменьшить движение» — статичный кадр без блика; открытие по ссылке (например, в SOS) — без тизера.
// • Системный экран запуска (тот же знак на #080808) скрывается только когда известно, что рисовать,
//   поэтому светлой вспышки нет: окно, экран запуска и тизер — одного цвета.
import MaskedViewImpl from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ComponentType, type ReactElement, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, StyleSheet, View } from 'react-native';

import { EXISTING_INSTALL_KEYS, TEASER_MS, TEASER_SEEN_KEY, TEASER_STATIC_MS, teaserMode, type TeaserMode } from '@/core/teaser';
import { kv } from '@/lib/storage';
import { T } from '@/ui/theme';

// типы masked-view 0.3.2 описывают класс, несовместимый с типами React 19 — сужаем до используемых свойств
const MaskedView = MaskedViewImpl as unknown as ComponentType<{
  style?: StyleProp<ViewStyle>; maskElement: ReactElement; pointerEvents?: 'none'; children?: ReactNode;
}>;
const EMBLEM = require('../../assets/brand/emblem-original.png');
export const EMBLEM_DP = 150; // ≈ размер знака на системном экране запуска (240 dp × 0,62)
const RATIO = 402 / 392;

export function FirstRunTeaser({ appReady }: { appReady: boolean }) {
  const [mode, setMode] = useState<TeaserMode | null>(null);
  const [done, setDone] = useState(false);
  const [sheen] = useState(() => new Animated.Value(0));
  const [slogan] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let alive = true;
    (async () => {
      let m: TeaserMode = 'skip';
      try {
        const [seen, initialUrl, reduceMotion, ...old] = await Promise.all([
          kv.get(TEASER_SEEN_KEY), Linking.getInitialURL(), AccessibilityInfo.isReduceMotionEnabled(),
          ...EXISTING_INSTALL_KEYS.map((k) => kv.get(k)),
        ]);
        m = teaserMode({ seen: !!seen, existingInstall: old.some(Boolean), initialUrl, reduceMotion });
        if (m !== 'skip' || !seen) await kv.set(TEASER_SEEN_KEY, new Date().toISOString());
      } catch { m = 'skip'; } // хранилище недоступно — сразу в приложение
      if (alive) setMode(m);
    })();
    return () => { alive = false; };
  }, []);

  // системный экран запуска скрываем, когда решение принято и (без тизера) приложение готово
  useEffect(() => {
    if (mode === null) return;
    if (mode !== 'skip' || appReady) SplashScreen.hide();
  }, [mode, appReady]);

  useEffect(() => {
    if (mode === 'animated') {
      Animated.sequence([
        Animated.parallel([
          Animated.timing(sheen, { toValue: 1, duration: 560, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.sequence([Animated.delay(320), Animated.timing(slogan, { toValue: 1, duration: 240, useNativeDriver: true })]),
        ]),
        Animated.delay(TEASER_MS - 560 - 180),
        Animated.timing(fade, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(() => setDone(true));
    } else if (mode === 'static') {
      slogan.setValue(1);
      const t = setTimeout(() => setDone(true), TEASER_STATIC_MS);
      return () => clearTimeout(t);
    }
  }, [mode, sheen, slogan, fade]);

  if (mode === 'skip' || done) return null;
  if (mode === null) return <View style={[StyleSheet.absoluteFill, s.root]} />; // под экраном запуска, тот же цвет

  const w = EMBLEM_DP, h = Math.round(EMBLEM_DP * RATIO);
  const x = sheen.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.9, w * 0.9] });
  const emblem = <Image source={EMBLEM} style={{ width: w, height: h }} resizeMode="contain" />;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.root, { opacity: fade }]} testID="first-run-teaser">
      <Pressable style={s.center} onPress={() => setDone(true)} accessibilityRole="button" accessibilityLabel="Пропустить заставку">
        <View style={{ width: w, height: h }}>
          {emblem}
          {mode === 'animated' && Platform.OS !== 'web' ? (
            <MaskedView style={StyleSheet.absoluteFill} maskElement={emblem} pointerEvents="none">
              <Animated.View style={[s.band, { width: w * 0.45, height: h * 1.6, top: -h * 0.3, left: w * 0.275, transform: [{ translateX: x }, { rotate: '18deg' }] }]}>
                <LinearGradient style={StyleSheet.absoluteFill} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
                  colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']} />
              </Animated.View>
            </MaskedView>
          ) : null}
        </View>
        <Animated.Text style={[s.slogan, { opacity: slogan }]}>RIDE. REPAIR. ANYWHERE.</Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { backgroundColor: T.bg, zIndex: 100, elevation: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute' },
  slogan: { marginTop: 28, color: T.ink, fontSize: 13, fontWeight: '700', letterSpacing: 3.2 },
});
