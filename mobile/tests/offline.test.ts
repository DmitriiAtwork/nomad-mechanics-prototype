/// <reference types="node" />
// Этап 18 (#25): правила офлайн-регионов — доступность только после завершения, восстановление после обрыва,
// место на устройстве, источник подложки, локализация стиля.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  baseSource, baseSourceText, completeJob, failJob, fmtBytes, hasSpace, inside, localizeStyle, needBytes, progressJob,
  recoverOnStart, regionView, removeRegion, startJob, type RegionManifest,
} from '../src/core/offline';

const M: RegionManifest = {
  id: 'almaty', name: 'Алматы', version: 'v2', bounds: [76.75, 43.12, 77.12, 43.4], minzoom: 0, maxzoom: 15, center: [76.9, 43.25, 12],
  attribution: '© OSM', license: 'ODbL', source: 'x', files: [{ path: 'tiles.pmtiles', bytes: 100, md5: 'a' }], total_bytes: 20 * 1048576,
};

test('регион доступен только после завершения; незавершённая загрузка не делает его доступным', () => {
  let s = startJob({}, M, 't0');
  assert.equal(regionView(s.almaty, M), 'downloading');
  assert.equal(s.almaty.installed, null);
  s = progressJob(s, 'almaty', 5 * 1048576);
  assert.equal(s.almaty.job?.done, 5 * 1048576);
  s = failJob(s, 'almaty', 'network', 't1');
  assert.equal(regionView(s.almaty, M), 'failed');
  assert.equal(s.almaty.installed, null);
  s = completeJob(startJob(s, M, 't2'), M, 't3');
  assert.equal(regionView(s.almaty, M), 'ready');
  assert.equal(s.almaty.job, null);
});

test('обрыв обновления не трогает готовую версию; перезапуск помечает висящую загрузку как прерванную', () => {
  let s = completeJob({}, { ...M, version: 'v1' }, 't0');
  s = startJob(s, M, 't1');
  assert.equal(regionView(s.almaty, M), 'downloading');
  assert.equal(s.almaty.installed?.version, 'v1');
  const r = recoverOnStart(s, 't2');
  assert.equal(r.almaty.job?.state, 'failed');
  assert.equal(r.almaty.job?.error, 'interrupted');
  assert.equal(r.almaty.installed?.version, 'v1');
  assert.equal(regionView(r.almaty, M), 'ready-failed-update');
  assert.equal(regionView({ installed: r.almaty.installed, job: null }, M), 'ready-update');
});

test('удаление и место на устройстве', () => {
  const s = completeJob({}, M, 't');
  assert.deepEqual(removeRegion(s, 'almaty'), {});
  assert.ok(needBytes(M) > M.total_bytes);
  assert.equal(hasSpace(needBytes(M) - 1, M), false);
  assert.equal(hasSpace(needBytes(M), M), true);
  assert.equal(hasSpace(null, M), true);
  assert.equal(fmtBytes(7163436), '6,8 МБ');
});

test('источник подложки: сеть / регион / вне границ / ничего', () => {
  const inst = completeJob({}, M, 't').almaty.installed!;
  assert.deepEqual(baseSource({ online: true, regions: [inst], center: [76.9, 43.25] }), { kind: 'online' });
  const b1 = baseSource({ online: false, regions: [inst], center: [76.9, 43.25] });
  assert.equal(b1.kind === 'region' && !b1.outside, true);
  assert.equal(baseSourceText(b1), 'Офлайн-регион «Алматы» · © OSM');
  const b2 = baseSource({ online: false, regions: [inst], center: [71.4, 51.1], current: 'almaty' });
  assert.equal(b2.kind === 'region' && b2.outside, true);
  assert.match(baseSourceText(b2), /вне его границ/);
  assert.match(baseSourceText(baseSource({ online: false, regions: [], center: [0, 0] })), /не скачан/);
  assert.equal(inside(M.bounds, 77.12, 43.4), true);
});

test('стиль региона: {{BASE}} → локальная папка', () => {
  const st = { sources: { b: { url: 'pmtiles://{{BASE}}/tiles.pmtiles' } }, glyphs: '{{BASE}}/fonts/{fontstack}/{range}.pbf' };
  const out = localizeStyle(st, 'file:///data/user/0/app/files/offline/almaty/');
  assert.equal(out.sources.b.url, 'pmtiles://file:///data/user/0/app/files/offline/almaty/tiles.pmtiles');
  assert.equal(out.glyphs, 'file:///data/user/0/app/files/offline/almaty/fonts/{fontstack}/{range}.pbf');
});
