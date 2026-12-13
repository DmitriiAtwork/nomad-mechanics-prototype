// Общий контракт карты NOMAD (этап 18): нативная реализация — MapLibre Native (NomadMap.tsx),
// web-рендер для проверок — maplibre-gl (NomadMap.web.tsx). Стиль — OpenFreeMap (см. config.ts).
import type { LngLat } from '@/core/mapdata';

export type FC = { type: 'FeatureCollection'; features: unknown[] };
export type NomadMapProps = {
  mapStyle: string | object;           // URL стиля (OpenFreeMap) или объект стиля офлайн-региона
  initial: { center: LngLat; zoom: number };
  markers: FC;
  route: FC;
  selectedId: string | null;
  me: LngLat | null;                   // своя точка — только на устройстве, никуда не передаётся
  onMarker: (id: string) => void;
  onMapPress?: () => void;
  onCamera: (c: { center: LngLat; zoom: number }) => void;
  onStyle: (s: 'loaded' | 'failed') => void;
};
export type NomadMapRef = {
  fitBounds: (b: [LngLat, LngLat], padding?: number) => void;
  flyTo: (center: LngLat, zoom?: number) => void;
};

export const MAP_STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/dark';

// слои — одинаковые в обеих реализациях (спецификация стиля MapLibre)
// маркер как в веб-эталоне (03): тёмный круг со светлым кантом; выбранный — красный кант; точка статуса — отдельный слой
export const PIN_PAINT = {
  'circle-radius': ['case', ['==', ['get', 'id'], ['literal', '__SEL__']], 17, 15],
  'circle-color': '#191B1D',
  'circle-stroke-color': ['case', ['==', ['get', 'id'], ['literal', '__SEL__']], '#BE202B', ['==', ['get', 'match'], 1], '#E8E6E1', '#9C9C97'],
  'circle-stroke-width': ['case', ['==', ['get', 'id'], ['literal', '__SEL__']], 3, 1.5],
};
export const PIN_CORE_PAINT = { 'circle-radius': 5, 'circle-color': ['case', ['==', ['get', 'match'], 1], '#E8E6E1', '#9C9C97'] };
export const PIN_DOT_PAINT = {
  'circle-radius': 4.5, 'circle-color': '#5FB47C', 'circle-stroke-color': '#080808', 'circle-stroke-width': 1.5,
  'circle-translate': [11, -11],
};
export function pinPaint(selectedId: string | null) {
  return JSON.parse(JSON.stringify(PIN_PAINT).split('__SEL__').join(selectedId ?? '—'));
}
export const CLUSTER_PAINT = {
  'circle-color': '#191B1D', 'circle-stroke-color': '#E8E6E1', 'circle-stroke-width': 1.5,
  'circle-radius': ['step', ['get', 'point_count'], 16, 5, 20, 20, 26],
};
export const CLUSTER_TEXT_LAYOUT = {
  // в стиле OpenFreeMap dark есть только «Noto Sans Regular» (проверено 13.12.2026)
  'text-field': ['get', 'point_count_abbreviated'], 'text-size': 13, 'text-font': ['Noto Sans Regular'],
};
export const ROUTE_PAINT = { 'line-color': '#BE202B', 'line-width': 5, 'line-opacity': 0.92 };
export const ROUTE_CASING = { 'line-color': '#080808', 'line-width': 9, 'line-opacity': 0.85 };
export const LINE_LAYOUT = { 'line-cap': 'round', 'line-join': 'round' };
export const ROUTE_LINE_FILTER = ['==', ['get', 'role'], 'line'];
export const ROUTE_END_FILTER = ['!=', ['get', 'role'], 'line'];
export const ROUTE_END_PAINT = {
  'circle-radius': 7, 'circle-color': ['case', ['==', ['get', 'role'], 'origin'], '#E8E6E1', '#BE202B'],
  'circle-stroke-color': '#080808', 'circle-stroke-width': 2,
};
export const ME_PAINT = { 'circle-radius': 7, 'circle-color': '#4A90E2', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 };
