// Экран 03 «Карта — главный экран» (этап 18, #24): MapLibre + OpenFreeMap, маркеры исполнителей с опубликованной
// точкой (кластеры), поиск и фильтр вида, своя геопозиция, маршрут «В NOMAD» до публичной точки (R-ROUTE-2).
import NetInfo from '@react-native-community/netinfo';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, NetworkError } from '@/core/api';
import {
  boundsOf, fmtDistance, fmtDuration, hitsToGeoJSON, KIND_TITLE, mapDataState, mapDataText, ROUTE_ERROR_RU, routeGeoJSON,
} from '@/core/mapdata';
import type { ServiceKind } from '@/core/types';
import { GEO_TEXT, locateMe } from '@/lib/geo';
import { useMapState } from '@/lib/mapstate';
import { useOffline } from '@/lib/offline';
import { baseSource, baseSourceText } from '@/core/offline';
import { useSession } from '@/lib/session';
import { NomadMap } from '@/map/NomadMap';
import { MAP_STYLE_URL, type NomadMapRef } from '@/map/types';
import { BrandHeader, DemoTag, SosButton } from '@/ui/Chrome';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/theme';

const KINDS: { v: ServiceKind; t: string }[] = [{ v: 'mobile', t: 'Механик' }, { v: 'workshop', t: 'Мастерская' }, { v: 'tow', t: 'Эвакуатор' }];

export default function MapScreen() {
  const S = useSession();
  const M = useMapState();
  const ins = useSafeAreaInsets();
  // D-058: высота свободного места между фильтрами и нижним блоком. Если вертикальная колонка кнопок
  // (48 + 12 + 56 + отступы) туда не помещается — кнопки в ряд, чтобы не уйти под фильтры на малых экранах.
  const [lay, setLay] = useState({ root: 0, top: 0, info: 0 });
  const fabRow = lay.root > 0 && lay.root - lay.top - lay.info < FAB_COLUMN_H + 8;
  const map = useRef<NomadMapRef>(null);
  const params = useLocalSearchParams<{ focus?: string }>();
  const [online, setOnline] = useState<boolean | null>(null);
  const [style, setStyle] = useState({ loaded: false, failed: false });
  const [note, setNote] = useState<string | null>(null);
  const [routing, setRouting] = useState(false);
  const [q, setQ] = useState(M.filters.q);
  const [initial] = useState(() => M.camera); // камера восстанавливается при возврате на экран
  const O = useOffline();
  // #25: без сети подложка — скачанный офлайн-регион (стиль с локальными файлами); камера при смене не сбрасывается
  const [regionStyle, setRegionStyle] = useState<{ id: string; style: object } | null>(null);
  const src = baseSource({ online, regions: O.installed, center: M.camera.center, current: regionStyle?.id });
  const wantRegion = src.kind === 'region' ? src.region.id : null;
  const { styleOf } = O;
  useEffect(() => {
    if (!wantRegion || regionStyle?.id === wantRegion) return;
    let alive = true;
    styleOf(wantRegion).then((st) => { if (alive && st) setRegionStyle({ id: wantRegion, style: st }); });
    return () => { alive = false; };
  }, [wantRegion, regionStyle?.id, styleOf]);
  const offlineRegion = src.kind === 'region' && regionStyle?.id === src.region.id;
  const mapStyle = offlineRegion ? regionStyle!.style : MAP_STYLE_URL;

  useEffect(() => NetInfo.addEventListener((s) => setOnline(s.isConnected !== false)), []);
  const { search, hits, filters } = M;
  useEffect(() => { search(); }, [search, filters.kind, filters.q, filters.radiusKm, filters.withPoint, filters.vehicleId]);

  const markers = useMemo(() => hitsToGeoJSON(hits ?? [], M.filters.kind), [hits, M.filters.kind]);
  const routeFc = useMemo(() => routeGeoJSON(M.route?.route ?? null), [M.route]);
  const selected = hits?.find((h) => h.id === M.selectedId) ?? null;
  const withPoint = hits?.filter((h) => h.public_point).length ?? 0;
  const dataState = mapDataState({ online, styleLoaded: style.loaded, styleFailed: style.failed });

  const buildRoute = useCallback(async (mechanicId: string) => {
    setRouting(true); setNote(null);
    try {
      const cfg = await S.api.routeConfig();
      let from = null;
      if (cfg.allow_device_origin) { // сервер разрешил передавать геопозицию поставщику (решение владельца)
        const g = await locateMe();
        if (!g.ok) { setNote(GEO_TEXT[g.reason] + ' Маршрут не построен.'); return; }
        from = { lat: g.pos[1], lon: g.pos[0] };
      }
      const [r, m] = await Promise.all([S.api.route(mechanicId, from), S.api.mechanic(mechanicId)]);
      M.setRoute({ mechanicId, name: m.display_name, route: r });
      M.select(mechanicId);
    } catch (e) {
      const code = e instanceof NetworkError ? 'network' : e instanceof ApiError ? e.code : '';
      setNote(ROUTE_ERROR_RU[code] ?? S.explain(e));
    } finally { setRouting(false); }
  }, [S, M]);

  // «В NOMAD» из карточки исполнителя: карточка кладёт запрос в общее состояние и возвращает на карту
  const { pendingRoute } = M;
  const handled = useRef(0);
  useEffect(() => {
    if (pendingRoute && pendingRoute.n !== handled.current) { handled.current = pendingRoute.n; buildRoute(pendingRoute.id); }
  }, [pendingRoute, buildRoute]);
  // «Показать на карте» из «Офлайн-карт»
  const { flyRequest } = M;
  const flown = useRef(0);
  useEffect(() => {
    if (!flyRequest || flyRequest.n === flown.current) return;
    flown.current = flyRequest.n;
    const t = setTimeout(() => map.current?.flyTo(flyRequest.center, flyRequest.zoom), 300);
    return () => clearTimeout(t);
  }, [flyRequest]);
  // весь маршрут в кадре — после того, как экран карты снова на переднем плане и линия передана карте
  useEffect(() => {
    const b = M.route ? boundsOf(M.route.route.geometry) : null;
    if (!b) return;
    const t = setTimeout(() => map.current?.fitBounds(b, 40), 350);
    return () => clearTimeout(t);
  }, [M.route]);
  // «На карте» из поиска: /map?focus=<id>
  useEffect(() => {
    const h = hits?.find((x) => x.id === params.focus);
    if (h?.public_point) { M.select(h.id); map.current?.flyTo([h.public_point.lon, h.public_point.lat], 14); }
  }, [params.focus, hits, M]);

  async function onLocate() {
    setNote(null);
    const g = await locateMe();
    if (!g.ok) { M.setGeoDenied(g.reason === 'denied'); setNote(GEO_TEXT[g.reason]); return; }
    M.setGeoDenied(false); M.setMyPos(g.pos);
    map.current?.flyTo(g.pos, 13);
    M.search(g.pos);
  }

  return (
    <View style={s.root} testID="map-screen" onLayout={(e) => { const h = e.nativeEvent.layout.height; setLay((o) => (o.root === h ? o : { ...o, root: h })); }}>
      <NomadMap ref={map} mapStyle={mapStyle} initial={initial} markers={markers} route={routeFc} selectedId={M.selectedId}
        me={M.myPos} onMarker={(id) => { M.select(id); setNote(null); }} onMapPress={() => M.select(null)}
        onCamera={M.setCamera} onStyle={(st) => setStyle((o) => (st === 'loaded' ? { loaded: true, failed: false } : { ...o, failed: true }))} />

      <View style={[s.top, { paddingTop: ins.top + 8 }]} pointerEvents="box-none"
        onLayout={(e) => { const b = e.nativeEvent.layout.y + e.nativeEvent.layout.height; setLay((o) => (o.top === b ? o : { ...o, top: b })); }}>
        <BrandHeader />
        <View style={s.searchRow}>
          <Icon name="Search" size={18} color={T.mute} />
          <TextInput testID="map-search" value={q} onChangeText={setQ} placeholder="Механик, сервис, мотокэмп" placeholderTextColor={T.mute}
            style={s.searchIn} returnKeyType="search" onSubmitEditing={() => M.setFilters({ q })} />
          {q ? <Pressable onPress={() => { setQ(''); M.setFilters({ q: '' }); }} hitSlop={8}><Icon name="X" size={18} color={T.mute} /></Pressable> : null}
        </View>
        <View style={s.chips}>
          {KINDS.map((k) => (
            <Pressable key={k.v} testID={`kind-${k.v}`} onPress={() => { M.select(null); M.setFilters({ kind: k.v }); }}
              style={[s.chip, M.filters.kind === k.v && s.chipOn]}>
              <Text style={[s.chipT, M.filters.kind === k.v && s.chipTOn]}>{k.t}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={s.bottom} pointerEvents="box-none">
        {/* D-058: кнопки «Моё местоположение» и SOS — в потоке над нижним блоком, а не на фиксированной высоте.
            Нижний блок растёт (статус источника до 3 строк, «ДЕМО-объекты», офлайн-подсказка, сообщение об ошибке),
            и кнопки поднимаются вместе с ним — пересечения нет при любой высоте. */}
        <View style={[s.right, fabRow && s.rightRow]} pointerEvents="box-none" testID="map-fabs">
          <Pressable testID="locate" accessibilityLabel="Моё местоположение" onPress={onLocate} style={s.fab}><Icon name="LocateFixed" size={22} /></Pressable>
          <SosButton size={56} testID="sos-map" />
        </View>
        <View pointerEvents="box-none" onLayout={(e) => { const h = e.nativeEvent.layout.height; setLay((o) => (o.info === h ? o : { ...o, info: h })); }}>
        <View style={s.statusRow} pointerEvents="none">
          {src.kind === 'online' ? (
            <Text testID="map-data-state" numberOfLines={1} style={[s.pill, dataState === 'none' && { borderColor: T.red, color: T.ink }]}>
              {dataState === 'network' ? '● ' : dataState === 'loading' ? '' : '○ '}{mapDataText(dataState, MAP_STYLE_URL)}
            </Text>
          ) : (
            <Text testID="map-data-state" numberOfLines={3} style={[s.pill, (src.kind === 'none' || (src.kind === 'region' && src.outside)) && { borderColor: T.busy, color: T.ink }]}>
              {src.kind === 'region' && !src.outside ? '◆ ' : '○ '}{src.kind === 'region' && !offlineRegion ? 'Загрузка офлайн-региона…' : baseSourceText(src)}
            </Text>
          )}
          <View testID="map-demo-tag"><DemoTag>ДЕМО-объекты</DemoTag></View>
        </View>
        <View style={s.sheet} testID="map-sheet">
          {online === false ? (
            <Text testID="offline-limits" style={s.note}>Без сети: поиск, карточки, маршрут и SOS недоступны — им нужен сервер. SOS не отправится и не встанет в очередь — отправка только вручную при связи.</Text>
          ) : null}
          {note ? <Text testID="map-note" style={s.note}>{note}</Text> : null}
          {M.route ? (
            <View testID="route-summary">
              <Text style={s.label}>МАРШРУТ В NOMAD · {M.route.route.provider.toUpperCase()}</Text>
              <Text style={s.title}>{M.route.name}</Text>
              <Text style={s.big}>{fmtDistance(M.route.route.distance_m)} · {fmtDuration(M.route.route.duration_s)}</Text>
              {M.route.route.origin_synthetic ? (
                <Text style={s.demoNote}>ДЕМО: старт — синтетическая тестовая точка; ваша геопозиция поставщику маршрутов не передаётся.</Text>
              ) : <Text style={s.sub}>Старт — ваша геопозиция.</Text>}
              <Text style={s.attr}>{M.route.route.attribution}</Text>
              <View style={s.row}>
                <Pressable testID="route-fit" style={s.btnS} onPress={() => { const b = boundsOf(M.route!.route.geometry); if (b) map.current?.fitBounds(b, 40); }}><Text style={s.btnST}>Весь маршрут</Text></Pressable>
                <Pressable testID="route-end" style={s.btnS} onPress={() => M.setRoute(null)}><Text style={s.btnST}>Завершить</Text></Pressable>
              </View>
            </View>
          ) : selected ? (
            <Pressable testID="map-preview" onPress={() => router.push({ pathname: '/m/[id]', params: { id: selected.id } })}>
              <Text style={s.label}>{KIND_TITLE[M.filters.kind].toUpperCase()} · {fmtDistance(selected.distance_m)} ПО ПРЯМОЙ</Text>
              <View style={s.row}>
                <Text style={[s.title, { flex: 1 }]}>{selected.display_name}</Text>
                <Icon name="ChevronRight" size={20} color={T.mute} />
              </View>
              <Text style={s.sub}>{selected.compatibility === 'match' ? 'Подходит по данным профиля' : 'Совместимость не подтверждена'}{selected.public_address ? ` · ${selected.public_address}` : ''}</Text>
            </Pressable>
          ) : (
            <View>
              <Text testID="map-count" style={s.sub}>
                {M.searching ? 'Поиск…' : M.searchError ? M.searchError
                  : `Найдено: ${hits?.length ?? 0} · на карте (опубликована точка): ${withPoint}`}
              </Text>
              <View style={s.row}>
                <Pressable testID="open-list" style={s.btnS} onPress={() => router.navigate('/search')}><Text style={s.btnST}>Список и фильтры</Text></Pressable>
                <Pressable testID="role-mechanic-map" style={s.btnS} onPress={() => router.push(S.me?.roles.includes('MECHANIC') ? '/mechanic' : '/profile')}>
                  <Text style={s.btnST}>{S.me?.roles.includes('MECHANIC') ? 'Кабинет механика' : 'Я механик'}</Text>
                </Pressable>
              </View>
            </View>
          )}
          {routing ? <ActivityIndicator color={T.ink} style={{ marginTop: 8 }} /> : null}
        </View>
        </View>
      </View>
    </View>
  );
}

/** Вертикальная колонка кнопок: «Моё местоположение» 48 + промежуток 12 + SOS 56 + отступ снизу 10. */
const FAB_COLUMN_H = 48 + 12 + 56 + 10;

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  top: { position: 'absolute', left: 12, right: 12, top: 0, gap: 8 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(18,19,20,0.94)', borderRadius: T.rL,
    borderWidth: 1, borderColor: T.line, paddingHorizontal: 12, height: 46 },
  searchIn: { flex: 1, color: T.ink, fontSize: 16, paddingVertical: 0 },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: T.line2, backgroundColor: 'rgba(8,8,8,0.85)' },
  chipOn: { backgroundColor: T.ink, borderColor: T.ink },
  chipT: { color: T.ink2, fontSize: 13 }, chipTOn: { color: T.onInk, fontWeight: '700' },
  right: { alignSelf: 'flex-end', marginRight: 12, marginBottom: 10, alignItems: 'center', gap: 12 },
  rightRow: { flexDirection: 'row' },
  fab: { width: 48, height: 48, borderRadius: T.rM, backgroundColor: 'rgba(18,19,20,0.94)', borderWidth: 1, borderColor: T.line,
    alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, marginBottom: 6 },
  pill: { flexShrink: 1, color: T.ink2, fontSize: 11, borderWidth: 1, borderColor: T.line2, borderRadius: T.rS, paddingHorizontal: 6, paddingVertical: 3,
    backgroundColor: 'rgba(8,8,8,0.85)', overflow: 'hidden' },
  sheet: { backgroundColor: T.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderTopWidth: 1, borderColor: T.line,
    padding: 14, gap: 6, minHeight: 118 },
  label: { color: T.mute, fontSize: 11, letterSpacing: 1.2 },
  title: { color: T.ink, fontSize: 18, fontWeight: '700' },
  big: { color: T.ink, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sub: { color: T.ink2, fontSize: 13, lineHeight: 18 },
  demoNote: { color: T.busy, fontSize: 12, lineHeight: 16 },
  attr: { color: T.mute, fontSize: 10 },
  note: { color: T.ink, fontSize: 13, lineHeight: 18, borderLeftWidth: 3, borderLeftColor: T.busy, paddingLeft: 8, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  btnS: { flex: 1, height: 44, borderRadius: T.rM, borderWidth: 1, borderColor: T.line2, alignItems: 'center', justifyContent: 'center' },
  btnST: { color: T.ink, fontWeight: '600', fontSize: 14 },
});
