// Каркас этапа 18 (#24) по веб-эталону (экраны 03–06, 08): фирменная шапка, кнопка SOS, заголовок экрана,
// пометки ДЕМО / НЕ ПОДКЛЮЧЕНО. DS 1.0.2: Carbon Black, красный только для SOS и опасных действий.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/lib/session';
import { T } from './theme';

const EMBLEM = require('../../assets/brand/emblem-original.png');

export function initials(name?: string | null) {
  const p = (name || '').trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p[1]?.[0] || '')).toUpperCase() || '··';
}

/** Отдельная доступная кнопка SOS: ведёт в раздел заявок (существующий сквозной SOS). */
export function SosButton({ size = 52, testID = 'sos-button' }: { size?: number; testID?: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel="SOS — вызвать помощь"
      onPress={() => router.push('/rider')} hitSlop={8}
      style={[s.sos, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={s.sosT}>SOS</Text>
    </Pressable>
  );
}

/** Шапка главного экрана карты: знак, название, слоган, инициалы → профиль. */
export function BrandHeader() {
  const S = useSession();
  return (
    <View style={s.brand}>
      <Image source={EMBLEM} style={{ width: 34, height: 35 }} resizeMode="contain" />
      <View style={{ flex: 1 }}>
        <Text style={s.brandT}>NOMAD MECHANICS</Text>
        <Text style={s.brandS}>RIDE · REPAIR · ANYWHERE</Text>
      </View>
      <Pressable testID="avatar" onPress={() => router.navigate('/profile')} style={s.avatar} accessibilityLabel="Профиль">
        <Text style={s.avatarT}>{initials(S.me?.name)}</Text>
      </Pressable>
    </View>
  );
}

/** Заголовок вкладки: название, подпись (экран и роль), SOS справа. */
export function TabHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <View style={[s.th, { paddingTop: ins.top + 8 }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.thT}>{title}</Text>
        {sub ? <Text style={s.thS}>{sub}</Text> : null}
      </View>
      {right ?? <SosButton size={44} />}
    </View>
  );
}

export function DemoTag({ children = 'ДЕМО-данные' }: { children?: string }) {
  return <Text style={s.demo}>{children}</Text>;
}

const s = StyleSheet.create({
  sos: { backgroundColor: T.red, alignItems: 'center', justifyContent: 'center', elevation: 4,
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  sosT: { color: '#fff', fontWeight: '800', fontSize: 14, letterSpacing: 0.8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(18,19,20,0.94)', borderRadius: T.rL,
    borderWidth: 1, borderColor: T.line, paddingHorizontal: 12, paddingVertical: 8 },
  brandT: { color: T.ink, fontWeight: '800', fontSize: 15, letterSpacing: 2 },
  brandS: { color: T.mute, fontSize: 10, letterSpacing: 2.4, marginTop: 1 },
  avatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: T.line2, alignItems: 'center', justifyContent: 'center' },
  avatarT: { color: T.ink, fontWeight: '700', fontSize: 13 },
  th: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 10, backgroundColor: T.bg,
    borderBottomWidth: 1, borderBottomColor: T.line, gap: 12 },
  thT: { color: T.ink, fontSize: 21, fontWeight: '700' },
  thS: { color: T.mute, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', marginTop: 2 },
  demo: { alignSelf: 'flex-start', flexShrink: 0, color: T.busy, borderColor: T.busy, borderWidth: 1, borderRadius: T.rS, fontSize: 10,
    letterSpacing: 1.2, paddingHorizontal: 6, paddingVertical: 2, fontWeight: '700' },
});
