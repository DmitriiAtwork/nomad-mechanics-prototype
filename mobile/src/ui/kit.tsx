// Базовые элементы интерфейса в стиле прототипа (DS 1.0.2): карточки, кнопки, метки, поля, баннеры.
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { T } from './theme';

// Клавиатура (#20, раунд 3, QA r2 P2): в Expo SDK 58 Android работает edge-to-edge, и окно больше НЕ сжимается
// под клавиатуру (adjustResize не действует) — без своей обработки нижняя часть формы («Далее») оставалась под ней.
// KeyboardAvoidingView с behavior="padding" на Android и iOS (рекомендация Expo для edge-to-edge) добавляет снизу
// отступ высотой с клавиатуру: ScrollView укорачивается и прокручивается до последней кнопки; после закрытия
// клавиатуры отступ снимается — обычная геометрия. Смещение — высота заголовка Stack (включает строку состояния).
// softwareKeyboardLayoutMode не «pan» — иначе поле поднималось бы дважды. На web клавиатура системная — без обработки.
export const KEYBOARD_BEHAVIOR = Platform.OS === 'web' ? undefined : ('padding' as const);

export function Screen({ children, onRefresh, refreshing }: { children: ReactNode; onRefresh?: () => void; refreshing?: boolean }) {
  const header = useContext(HeaderHeightContext) ?? 0;
  return (
    <KeyboardAvoidingView style={s.safe} behavior={KEYBOARD_BEHAVIOR} keyboardVerticalOffset={header}>
      <SafeAreaView style={s.safe} edges={['bottom']}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={T.ink} /> : undefined}>
          {children}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

export function H1({ children }: { children: ReactNode }) { return <Text style={s.h1}>{children}</Text>; }
export function Lead({ children }: { children: ReactNode }) { return <Text style={s.lead}>{children}</Text>; }
export function Label({ children }: { children: ReactNode }) { return <Text style={s.label}>{children}</Text>; }
export function Mono({ children }: { children: ReactNode }) { return <Text style={s.mono}>{children}</Text>; }

export function Card({ children }: { children: ReactNode }) { return <View style={s.card}>{children}</View>; }

export function Row({ k, v }: { k: string; v: ReactNode }) {
  return <View style={s.row}><Text style={s.rk}>{k}</Text><Text style={s.rv}>{v}</Text></View>;
}

export function Btn({ title, onPress, kind = 'primary', disabled, busy, testID }:
  { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; busy?: boolean; testID?: string }) {
  const off = disabled || busy;
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={off ? undefined : onPress}
      style={[s.btn, kind === 'primary' && s.btnP, kind === 'danger' && s.btnD, kind === 'secondary' && s.btnS, off && s.btnOff]}>
      {busy ? <ActivityIndicator color={kind === 'secondary' ? T.ink : T.onInk} /> :
        <Text style={[s.btnT, kind !== 'secondary' && s.btnTP]}>{title}</Text>}
    </Pressable>
  );
}

export function Tag({ children, tone = 'mute' }: { children: ReactNode; tone?: 'mute' | 'ok' | 'busy' | 'red' | 'demo' }) {
  const c = tone === 'ok' ? T.ok : tone === 'busy' ? T.busy : tone === 'red' ? T.red : tone === 'demo' ? T.busy : T.mute;
  return <Text style={[s.tag, { color: c, borderColor: c }]}>{children}</Text>;
}

export function Banner({ children, tone = 'warn', testID }: { children: ReactNode; tone?: 'warn' | 'info' | 'ok'; testID?: string }) {
  return <View testID={testID} style={[s.banner, tone === 'warn' && { borderColor: T.busy }, tone === 'ok' && { borderColor: T.ok }]}>
    <Text style={s.bannerT}>{children}</Text></View>;
}

export function Field(p: TextInputProps & { label: string }) {
  const { label, ...rest } = p;
  return <View style={{ marginBottom: 12 }}><Label>{label}</Label>
    <TextInput placeholderTextColor={T.mute} style={s.input} {...rest} /></View>;
}

export function Chips<V extends string>({ items, value, onChange, testPrefix }: { items: { v: V; t: string }[]; value: V; onChange: (v: V) => void; testPrefix?: string }) {
  return <View style={s.chips}>{items.map((i) => (
    <Pressable key={i.v} testID={testPrefix ? `${testPrefix}-${i.v}` : undefined} accessibilityRole="button" accessibilityState={{ selected: value === i.v }}
      onPress={() => onChange(i.v)} style={[s.chip, value === i.v && s.chipOn]}>
      <Text style={[s.chipT, value === i.v && s.chipTOn]}>{i.t}</Text></Pressable>))}</View>;
}

/** Множественный выбор (#29: форматы работы, типы техники, виды работ в запросе стоимости). */
export function MultiChips<V extends string>({ items, value, onChange, testPrefix }: { items: { v: V; t: string }[]; value: V[]; onChange: (v: V[]) => void; testPrefix?: string }) {
  return <View style={s.chips}>{items.map((i) => {
    const on = value.includes(i.v);
    return (
      <Pressable key={i.v} testID={testPrefix ? `${testPrefix}-${i.v}` : undefined} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
        onPress={() => onChange(on ? value.filter((x) => x !== i.v) : [...value, i.v])} style={[s.chip, on && s.chipOn]}>
        <Text style={[s.chipT, on && s.chipTOn]}>{on ? '✓ ' : ''}{i.t}</Text></Pressable>);
  })}</View>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: T.bg },
  body: { padding: 16, paddingBottom: 40, gap: 12 },
  h1: { color: T.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.2 },
  lead: { color: T.ink2, fontSize: 15, lineHeight: 21 },
  label: { color: T.mute, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 },
  mono: { color: T.ink2, fontFamily: T.mono, fontSize: 13 },
  card: { backgroundColor: T.surface, borderColor: T.line, borderWidth: 1, borderRadius: T.rL, padding: 14, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rk: { color: T.mute, fontSize: 14 },
  rv: { color: T.ink, fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  btn: { minHeight: 48, borderRadius: T.rM, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnP: { backgroundColor: T.ink },
  btnD: { backgroundColor: T.red },
  btnS: { borderWidth: 1, borderColor: T.line2 },
  btnOff: { opacity: 0.45 },
  btnT: { color: T.ink, fontSize: 16, fontWeight: '600' },
  btnTP: { color: T.onInk },
  tag: { borderWidth: 1, borderRadius: T.rS, paddingHorizontal: 6, paddingVertical: 2, fontSize: 12, alignSelf: 'flex-start', overflow: 'hidden' },
  banner: { borderWidth: 1, borderColor: T.line2, borderRadius: T.rM, padding: 12, backgroundColor: T.surface2 },
  bannerT: { color: T.ink, fontSize: 14, lineHeight: 20 },
  input: { backgroundColor: T.surface2, color: T.ink, borderColor: T.line2, borderWidth: 1, borderRadius: T.rM, paddingHorizontal: 12, minHeight: 46, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: T.line2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: T.ink, borderColor: T.ink },
  chipT: { color: T.ink2, fontSize: 14 },
  chipTOn: { color: T.onInk, fontWeight: '600' },
});
