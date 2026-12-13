// Экран 08 «Поиск услуг» + фильтры (04) в одном списке (этап 18, #24): строка поиска, вид услуги, радиус,
// «только с точкой на карте», мотоцикл из гаража (совместимость по данным профиля). Результат → карточка (05/06).
import { router } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { fmtDistance, KIND_TITLE } from '@/core/mapdata';
import { fmtMoney } from '@/core/labels';
import type { ServiceKind, Vehicle } from '@/core/types';
import { useMapState } from '@/lib/mapstate';
import { useSession } from '@/lib/session';
import { DemoTag, initials, TabHeader } from '@/ui/Chrome';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/theme';

const KINDS: { v: ServiceKind; t: string }[] = [{ v: 'mobile', t: 'Механик' }, { v: 'workshop', t: 'Мастерская' }, { v: 'tow', t: 'Эвакуатор' }];
const RADII = [10, 30, 50];

export default function SearchScreen() {
  const S = useSession();
  const M = useMapState();
  const [q, setQ] = useState(M.filters.q);
  const [garage, setGarage] = useState<Vehicle[]>([]);
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => NetInfo.addEventListener((x) => setOnline(x.isConnected !== false)), []);
  useEffect(() => { S.api.vehicles().then(setGarage).catch(() => setGarage([])); }, [S]);
  const F = M.filters;
  const active = [F.withPoint && 'точка на карте', F.vehicleId && 'мой мотоцикл', F.radiusKm !== 30 && `${F.radiusKm} км`].filter(Boolean);

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }} testID="search-screen">
      <TabHeader title="Поиск услуг" sub="Экран 08 · rider · демо-данные" />
      <FlatList
        data={M.hits ?? []}
        keyExtractor={(h) => h.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 32 }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 6 }}>
            <View style={s.searchRow}>
              <Icon name="Search" size={18} color={T.mute} />
              <TextInput testID="search-q" value={q} onChangeText={setQ} onSubmitEditing={() => M.setFilters({ q })} returnKeyType="search"
                placeholder="Механик, сервис или услуга" placeholderTextColor={T.mute} style={s.searchIn} />
              {q ? <Pressable onPress={() => { setQ(''); M.setFilters({ q: '' }); }} hitSlop={8}><Icon name="X" size={18} color={T.mute} /></Pressable> : null}
            </View>
            <Text style={s.label}>УСЛУГА</Text>
            <View style={s.chips}>
              {KINDS.map((k) => <Chip key={k.v} testID={`s-kind-${k.v}`} on={F.kind === k.v} t={k.t} onPress={() => M.setFilters({ kind: k.v })} />)}
            </View>
            <Text style={s.label}>ФИЛЬТРЫ{active.length ? ` · ${active.length}` : ''}</Text>
            <View style={s.chips}>
              {RADII.map((r) => <Chip key={r} on={F.radiusKm === r} t={`${r} км`} onPress={() => M.setFilters({ radiusKm: r })} />)}
              <Chip testID="f-with-point" on={F.withPoint} t="Только с точкой на карте" onPress={() => M.setFilters({ withPoint: !F.withPoint })} />
            </View>
            {garage.length ? (
              <View style={s.chips}>
                {garage.map((v) => <Chip key={v.id} on={F.vehicleId === v.id} t={`${v.make} ${v.model}`} onPress={() => M.setFilters({ vehicleId: F.vehicleId === v.id ? null : v.id })} />)}
              </View>
            ) : null}
            {active.length ? <Pressable onPress={() => M.setFilters({ withPoint: false, vehicleId: null, radiusKm: 30 })}><Text style={s.link}>Сбросить фильтры</Text></Pressable> : null}
            <View style={s.row}>
              <Text testID="search-count" style={[s.label, { flex: 1 }]}>
                {M.searching ? 'ПОИСК…' : `НАЙДЕНО: ${M.hits?.length ?? 0} · ${KIND_TITLE[F.kind].toUpperCase()}`}
              </Text>
              <DemoTag>ДЕМО-данные</DemoTag>
            </View>
            {online === false ? <Text testID="search-offline" style={s.err}>Без сети поиск не работает: он идёт на сервере. Ниже — результаты последнего поиска, если были.</Text> : null}
            {M.searchError ? <Text style={s.err}>{M.searchError}</Text> : null}
            <Text style={s.hint}>Центр поиска — центр карты{M.geoDenied ? ' (геопозиция не разрешена — тестовая точка)' : ''}. Записи синтетические.</Text>
          </View>
        }
        ListEmptyComponent={!M.searching && M.hits ? <Text style={s.hint}>Ничего не найдено. Измените строку поиска, вид услуги или радиус.</Text> : undefined}
        renderItem={({ item: h }) => (
          <Pressable testID={`hit-${h.display_name}`} onPress={() => router.push({ pathname: '/m/[id]', params: { id: h.id } })} style={s.hit}>
            <View style={s.ava}><Text style={s.avaT}>{initials(h.display_name)}</Text></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.name}>{h.display_name}{h.verified ? ' ✓' : ''}</Text>
              <Text style={s.sub}>{KIND_TITLE[F.kind]} · {fmtDistance(h.distance_m)}{h.price_from ? ` · от ${fmtMoney(h.price_from)}` : ''}</Text>
              <Text style={[s.sub, !h.public_point && { color: T.mute }]}>{h.public_point ? (h.public_address ?? 'Точка на карте опубликована') : 'Адрес и точка не опубликованы'}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <Text style={[s.tag, h.compatibility === 'match' ? { color: T.ok, borderColor: T.ok } : { color: T.busy, borderColor: T.busy }]}>
                {h.compatibility === 'match' ? 'ПОДХОДИТ' : 'НЕ ПОДТВЕРЖДЕНО'}
              </Text>
              {h.public_point ? (
                <Pressable testID={`on-map-${h.display_name}`} hitSlop={6} onPress={() => router.navigate({ pathname: '/map', params: { focus: h.id } })}>
                  <Text style={s.link}>На карте</Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

function Chip({ t, on, onPress, testID }: { t: string; on: boolean; onPress: () => void; testID?: string }) {
  return <Pressable testID={testID} onPress={onPress} style={[s.chip, on && s.chipOn]}><Text style={[s.chipT, on && s.chipTOn]}>{t}</Text></Pressable>;
}

const s = StyleSheet.create({
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.surface, borderRadius: T.rL, borderWidth: 1,
    borderColor: T.line, paddingHorizontal: 12, height: 50 },
  searchIn: { flex: 1, color: T.ink, fontSize: 16, paddingVertical: 0 },
  label: { color: T.mute, fontSize: 11, letterSpacing: 1.4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: T.line2 },
  chipOn: { backgroundColor: T.ink, borderColor: T.ink },
  chipT: { color: T.ink2, fontSize: 13 }, chipTOn: { color: T.onInk, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { color: T.ink, textDecorationLine: 'underline', fontSize: 13 },
  hint: { color: T.mute, fontSize: 12, lineHeight: 17 },
  err: { color: T.ink, borderLeftWidth: 3, borderLeftColor: T.busy, paddingLeft: 8 },
  hit: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: T.line },
  ava: { width: 40, height: 40, borderRadius: T.rS, borderWidth: 1, borderColor: T.line2, alignItems: 'center', justifyContent: 'center' },
  avaT: { color: T.ink2, fontSize: 12, fontWeight: '700' },
  name: { color: T.ink, fontSize: 16, fontWeight: '600' },
  sub: { color: T.ink2, fontSize: 13 },
  tag: { fontSize: 10, letterSpacing: 1, borderWidth: 1, borderRadius: T.rS, paddingHorizontal: 5, paddingVertical: 2, fontWeight: '700' },
});
