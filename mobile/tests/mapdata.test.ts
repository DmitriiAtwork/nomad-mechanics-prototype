/// <reference types="node" />
// Этап 18 (#24): данные карты, внешние карты, состояния данных, тексты ошибок маршрута.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { boundsOf, mapDataText, externalMaps, fmtDistance, fmtDuration, hitsToGeoJSON, mapDataState, publicPlace, routeGeoJSON } from '../src/core/mapdata';
import type { SearchHit } from '../src/core/types';

const hit = (id: string, pp: { lat: number; lon: number } | null, c: 'match' | 'needs_confirmation' = 'match'): SearchHit => ({
  id, display_name: id, about: '', formats: ['mobile'], classes: [], powertrains: ['ice'], radius_km: 20, available: true,
  verified: true, price_from: null, public_point: pp, public_address: null, distance_m: 100, compatibility: c,
});

test('маркеры — только с опубликованной точкой; координаты в порядке [lon, lat]', () => {
  const g = hitsToGeoJSON([hit('a', { lat: 43.2, lon: 76.9 }), hit('b', null), hit('c', { lat: 43.3, lon: 77 }, 'needs_confirmation')], 'mobile');
  assert.deepEqual(g.features.map((f) => f.properties.id), ['a', 'c']);
  assert.deepEqual(g.features[0].geometry.coordinates, [76.9, 43.2]);
  assert.equal(g.features[1].properties.match, 0);
});

test('маршрут: линия и границы', () => {
  const r = { provider: 'osrm', distance_m: 1, duration_s: 1, origin: { lat: 0, lon: 0 }, destination: { lat: 1, lon: 1 },
    origin_synthetic: true, geometry: [[76.9, 43.2], [76.95, 43.25], [76.92, 43.3]] as [number, number][], attribution: '' };
  const fc = routeGeoJSON(r).features as { properties: { role: string }; geometry: { coordinates: unknown[] } }[];
  assert.equal(fc[0].geometry.coordinates.length, 3);
  assert.deepEqual(fc.map((f) => f.properties.role), ['line', 'origin', 'destination']);
  assert.equal(routeGeoJSON(null).features.length, 0);
  assert.deepEqual(boundsOf(r.geometry), [[76.9, 43.2], [76.95, 43.3]]);
  assert.equal(boundsOf([]), null);
});

test('форматы расстояния и времени', () => {
  assert.equal(fmtDistance(437), '440 м');
  assert.equal(fmtDistance(4321), '4,3 км');
  assert.equal(fmtDistance(23456), '23 км');
  assert.equal(fmtDuration(20), '1 мин');
  assert.equal(fmtDuration(3900), '1 ч 05 мин');
});

test('состояние данных карты: сеть / сохранённые / нет данных', () => {
  assert.equal(mapDataState({ online: true, styleLoaded: true, styleFailed: false }), 'network');
  assert.equal(mapDataState({ online: false, styleLoaded: true, styleFailed: false }), 'cache');
  assert.equal(mapDataState({ online: false, styleLoaded: false, styleFailed: true }), 'none');
  assert.equal(mapDataState({ online: null, styleLoaded: false, styleFailed: false }), 'loading');
  assert.equal(mapDataText('network', 'https://tiles.openfreemap.org/styles/dark'), 'Онлайн-карта · OpenFreeMap');
  assert.match(mapDataText('network', 'http://127.0.0.1:8081/test-style.json'), /тестовый стиль/);
});

test('внешние карты: Android — Google по https; iOS — Google и Apple; только точка назначения', () => {
  const a = externalMaps({ lat: 43.23, lon: 76.91 }, 'android');
  assert.deepEqual(a.map((m) => m.id), ['google']);
  assert.ok(a[0].url.includes('destination=43.230000,76.910000') && !a[0].url.includes('origin'));
  const i = externalMaps({ lat: 43.23, lon: 76.91 }, 'ios');
  assert.deepEqual(i.map((m) => m.id), ['google', 'apple']);
  assert.ok(i[1].url.startsWith('maps://?daddr=43.230000,76.910000') && !i[1].url.includes('saddr'));
});

test('публичное место: явные состояния отсутствия', () => {
  assert.equal(publicPlace({ public_point: null, public_address: null }).text, 'Адрес и точка не опубликованы');
  assert.equal(publicPlace({ public_point: null, public_address: 'ул. X' }).point, null);
  assert.equal(publicPlace({ public_point: { lat: 1, lon: 2 }, public_address: null }).text, 'Точка опубликована (адрес не указан)');
});
