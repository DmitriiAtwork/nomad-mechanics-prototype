// Этап 18 (#24): данные карты, поиска и маршрута без React Native — проверяются в node:test.
import type { MechanicPublic, Point, RouteOut, SearchHit, ServiceKind } from './types';

export type LngLat = [number, number];
/** Тестовая точка контура (та же, что ДЕМО-точка SOS и синтетический старт маршрута) — центр, пока нет геопозиции. */
export const TEST_CENTER: Point = { lat: 43.238, lon: 76.945 };
export const DEFAULT_ZOOM = 11.5;

export const KIND_ICON: Record<ServiceKind, 'Wrench' | 'Warehouse' | 'Truck'> = { mobile: 'Wrench', workshop: 'Warehouse', tow: 'Truck' };
export const KIND_TITLE: Record<ServiceKind, string> = { mobile: 'Выездной механик', workshop: 'Мастерская', tow: 'Эвакуатор' };

/** Маркеры только для исполнителей с ОПУБЛИКОВАННОЙ точкой; остальные — в списке с пометкой «точка не опубликована». */
export function hitsToGeoJSON(hits: SearchHit[], kind: ServiceKind) {
  return {
    type: 'FeatureCollection' as const,
    features: hits.filter((h) => h.public_point).map((h) => ({
      type: 'Feature' as const,
      id: h.id,
      properties: { id: h.id, name: h.display_name, kind, match: h.compatibility === 'match' ? 1 : 0 },
      geometry: { type: 'Point' as const, coordinates: [h.public_point!.lon, h.public_point!.lat] as LngLat },
    })),
  };
}

export function routeGeoJSON(r: RouteOut | null) {
  if (!r) return { type: 'FeatureCollection' as const, features: [] as unknown[] };
  const pt = (p: { lat: number; lon: number }, role: 'origin' | 'destination') =>
    ({ type: 'Feature' as const, properties: { role }, geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] as LngLat } });
  return {
    type: 'FeatureCollection' as const,
    features: [
      { type: 'Feature' as const, properties: { role: 'line' }, geometry: { type: 'LineString' as const, coordinates: r.geometry } },
      pt(r.origin, 'origin'), pt(r.destination, 'destination'),
    ] as unknown[],
  };
}

/** Границы набора точек [[minLon, minLat], [maxLon, maxLat]] — для «показать весь маршрут». */
export function boundsOf(coords: LngLat[]): [LngLat, LngLat] | null {
  if (!coords.length) return null;
  let [w, s] = coords[0]; let [e, n] = coords[0];
  for (const [x, y] of coords) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return [[w, s], [e, n]];
}

export function fmtDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} м`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} км`;
}
export function fmtDuration(s: number): string {
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} мин` : `${Math.floor(min / 60)} ч ${String(min % 60).padStart(2, '0')} мин`;
}

/** Где взять данные карты: сеть, сохранённые (кэш MapLibre) или нет ничего. Офлайн-регионы — отдельная поставка этапа 18. */
export type MapDataState = 'network' | 'cache' | 'none' | 'loading';
export function mapDataState(o: { online: boolean | null; styleLoaded: boolean; styleFailed: boolean }): MapDataState {
  if (o.styleFailed && !o.styleLoaded) return 'none';
  if (!o.styleLoaded) return 'loading';
  return o.online === false ? 'cache' : 'network';
}
export function mapDataText(st: MapDataState, styleUrl: string): string {
  if (st === 'network' && !/openfreemap\.org/.test(styleUrl)) return 'Онлайн · тестовый стиль без тайлов';
  return MAP_DATA_TEXT[st];
}
export const MAP_DATA_TEXT: Record<MapDataState, string> = {
  network: 'Онлайн-карта · OpenFreeMap',
  cache: 'Нет сети · показаны сохранённые данные карты',
  none: 'Нет сети и нет сохранённых данных карты',
  loading: 'Загрузка карты…',
};

/** Внешние карты (R-ROUTE-2): только по явному выбору; передаётся ТОЛЬКО публичная точка назначения. */
export type ExternalMap = { id: 'google' | 'apple'; title: string; url: string; fallbackUrl?: string };
export function externalMaps(dst: Point, platform: 'android' | 'ios' | 'web' | string): ExternalMap[] {
  const ll = `${dst.lat.toFixed(6)},${dst.lon.toFixed(6)}`;
  const google: ExternalMap = {
    id: 'google', title: 'Google Maps',
    url: platform === 'ios' ? `comgooglemaps://?daddr=${ll}&directionsmode=driving`
      : `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving`,
    fallbackUrl: platform === 'ios' ? `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving` : undefined,
  };
  const apple: ExternalMap = { id: 'apple', title: 'Apple Maps', url: `maps://?daddr=${ll}&dirflg=d` };
  return platform === 'ios' ? [google, apple] : [google];
}

export const ROUTE_ERROR_RU: Record<string, string> = {
  no_public_point: 'Исполнитель не опубликовал адрес или точку — маршрут построить нельзя. Свяжитесь с ним через заявку.',
  route_not_found: 'Маршрут по дорогам между точками не найден.',
  route_provider_not_configured: 'Маршрутизация не настроена на сервере (тестовый контур). Можно открыть внешнюю карту.',
  route_provider_unavailable: 'Сервис маршрутов недоступен. Повторите позже или откройте внешнюю карту.',
  network: 'Нет связи с сервером — маршрут не построен. Можно открыть внешнюю карту, если она работает без сети.',
};

export function publicPlace(m: Pick<MechanicPublic, 'public_point' | 'public_address'>): { point: Point | null; text: string } {
  const p = m.public_point ?? null;
  if (m.public_address && p) return { point: p, text: m.public_address };
  if (p) return { point: p, text: 'Точка опубликована (адрес не указан)' };
  if (m.public_address) return { point: null, text: `${m.public_address} · точка на карте не опубликована` };
  return { point: null, text: 'Адрес и точка не опубликованы' };
}
