#!/usr/bin/env node
/**
 * Этап 18 (#25): сборка офлайн-региона NOMAD — воспроизводимо, из открытых данных.
 *
 * Регион = папка `<out>/<id>/`: tiles.pmtiles (векторные тайлы OSM, схема Protomaps), style.json (тёмный стиль с
 * плейсхолдерами {{BASE}}), fonts/<шрифт>/<диапазон>.pbf (только нужные диапазоны: латиница, кириллица с казахскими
 * буквами, пунктуация), sprites (если стиль их использует), manifest.json (размеры, md5, границы, масштабы, лицензия).
 * Backend отдаёт папку как есть (OFFLINE_DIR), приложение скачивает файлы и подставляет локальный путь вместо {{BASE}}.
 *
 * Регион Казахстана (нужен интернет и CLI go-pmtiles https://github.com/protomaps/go-pmtiles/releases):
 *   pmtiles extract https://build.protomaps.com/20261201.pmtiles /tmp/almaty.pmtiles --bbox=76.75,43.12,77.12,43.40 --maxzoom=15
 *   node tools/offline/build_region.mjs --id almaty --name "Алматы и окрестности" --pmtiles /tmp/almaty.pmtiles \
 *        --build 20261201 --out ../backend/offline_data
 * Тестовый регион без доступа к build.protomaps.com (реальные данные OSM, образец из репозитория PMTiles, ODbL):
 *   node tools/offline/build_region.mjs --test-firenze --out ../backend/offline_data
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PMTiles } from 'pmtiles';
import { layers, namedFlavor } from '@protomaps/basemaps';

const ASSETS = 'https://raw.githubusercontent.com/protomaps/basemaps-assets/main';
const FIRENZE = 'https://raw.githubusercontent.com/protomaps/PMTiles/main/spec/v3/protomaps(vector)ODbL_firenze.pmtiles';
// диапазоны глифов: латиница и расширения, кириллица (вкл. ә ғ қ ң ө ұ ү һ і), общая пунктуация, символы валют
const RANGES = ['0-255', '256-511', '1024-1279', '1280-1535', '8192-8447', '8448-8703'];

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes(`--${k}`);

class FileSrc {
  constructor(p) { this.fd = fs.openSync(p, 'r'); this.p = p; }
  getKey() { return this.p; }
  async getBytes(o, l) { const b = Buffer.alloc(l); fs.readSync(this.fd, b, 0, l, o); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + l) }; }
}

async function download(url, dest) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
}

/** Стиль для старой схемы Protomaps («pmap:kind») — только тестовый образец Флоренции. */
function legacyDarkStyle() {
  const K = ['get', 'pmap:kind'];
  return {
    version: 8, name: 'NOMAD offline (legacy schema, test)',
    glyphs: '{{BASE}}/fonts/{fontstack}/{range}.pbf',
    sources: { basemap: { type: 'vector', url: 'pmtiles://{{BASE}}/tiles.pmtiles' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0d0e10' } },
      { id: 'earth', type: 'fill', source: 'basemap', 'source-layer': 'earth', paint: { 'fill-color': '#16181b' } },
      { id: 'landuse-park', type: 'fill', source: 'basemap', 'source-layer': 'landuse', filter: ['in', K, ['literal', ['park', 'garden', 'grass', 'cemetery', 'recreation_ground', 'pitch']]], paint: { 'fill-color': '#1a2420' } },
      { id: 'natural', type: 'fill', source: 'basemap', 'source-layer': 'natural', paint: { 'fill-color': '#18211d' } },
      { id: 'water', type: 'fill', source: 'basemap', 'source-layer': 'water', paint: { 'fill-color': '#0e1c26' } },
      { id: 'waterway', type: 'line', source: 'basemap', 'source-layer': 'physical_line', paint: { 'line-color': '#15303f', 'line-width': 1.5 } },
      { id: 'buildings', type: 'fill', source: 'basemap', 'source-layer': 'buildings', minzoom: 13, paint: { 'fill-color': '#202327', 'fill-outline-color': '#2a2e33' } },
      { id: 'roads-minor', type: 'line', source: 'basemap', 'source-layer': 'roads', filter: ['in', K, ['literal', ['minor_road', 'path', 'other']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#2c3036', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.6, 16, 3] } },
      { id: 'roads-medium', type: 'line', source: 'basemap', 'source-layer': 'roads', filter: ['==', K, 'medium_road'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#3a3f46', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 16, 5] } },
      { id: 'roads-major', type: 'line', source: 'basemap', 'source-layer': 'roads', filter: ['in', K, ['literal', ['major_road', 'highway']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#4b515a', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1, 16, 7] } },
      { id: 'road-labels', type: 'symbol', source: 'basemap', 'source-layer': 'roads', minzoom: 14, filter: ['has', 'name'], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': '#a9adb3', 'text-halo-color': '#0d0e10', 'text-halo-width': 1.5 } },
      { id: 'places', type: 'symbol', source: 'basemap', 'source-layer': 'places', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 14 }, paint: { 'text-color': '#e8e6e1', 'text-halo-color': '#0d0e10', 'text-halo-width': 1.5 } },
    ],
  };
}

/** Актуальная схема Protomaps (v4) — стиль из @protomaps/basemaps, тёмный вариант, подписи по-русски. */
function protomapsDarkStyle(lang) {
  const style = {
    version: 8, name: 'NOMAD offline (Protomaps dark)',
    glyphs: '{{BASE}}/fonts/{fontstack}/{range}.pbf',
    sprite: '{{BASE}}/sprites/dark',
    sources: { protomaps: { type: 'vector', url: 'pmtiles://{{BASE}}/tiles.pmtiles' } },
    layers: layers('protomaps', namedFlavor('dark'), { lang }),
  };
  return style;
}

function fontsOf(style) {
  const out = new Set();
  const walk = (v) => { if (Array.isArray(v)) { if (v.every((x) => typeof x === 'string') && v.some((x) => /^Noto /.test(x))) v.forEach((x) => /^Noto /.test(x) && out.add(x)); else v.forEach(walk); } };
  for (const l of style.layers) if (l.layout?.['text-font']) walk(l.layout['text-font']);
  return [...out];
}

const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');

async function main() {
  const outRoot = path.resolve(arg('out', '../backend/offline_data'));
  const test = flag('test-firenze');
  const id = test ? 'test-firenze' : arg('id');
  if (!id || !/^[a-z0-9-]+$/.test(id)) throw new Error('--id: латиница, цифры, дефис');
  const dir = path.join(outRoot, id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const tiles = path.join(dir, 'tiles.pmtiles');
  if (test) await download(FIRENZE, tiles);
  else fs.copyFileSync(arg('pmtiles'), tiles);

  const pm = new PMTiles(new FileSrc(tiles));
  const h = await pm.getHeader();
  const meta = await pm.getMetadata();
  const legacy = JSON.stringify(meta.vector_layers || []).includes('pmap:kind');
  const style = legacy ? legacyDarkStyle() : protomapsDarkStyle(arg('lang', 'ru'));
  fs.writeFileSync(path.join(dir, 'style.json'), JSON.stringify(style));
  for (const f of fontsOf(style)) for (const r of RANGES) await download(`${ASSETS}/fonts/${encodeURIComponent(f)}/${r}.pbf`, path.join(dir, 'fonts', f, `${r}.pbf`));
  if (style.sprite) for (const s of ['', '@2x'].flatMap((r) => ['json', 'png'].map((e) => `dark${r}.${e}`))) await download(`${ASSETS}/sprites/v4/${s}`, path.join(dir, 'sprites', s));

  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name !== 'manifest.json') files.push(p); } };
  walk(dir);
  const list = files.sort().map((p) => ({ path: path.relative(dir, p).split(path.sep).join('/'), bytes: fs.statSync(p).size, md5: md5(p) }));
  const manifest = {
    id,
    name: test ? 'Тест: Флоренция (OSM)' : arg('name', id),
    version: test ? 'protomaps-sample-firenze' : `protomaps-${arg('build', 'unknown')}`,
    test,
    bounds: [h.minLon, h.minLat, h.maxLon, h.maxLat],
    minzoom: h.minZoom, maxzoom: h.maxZoom,
    center: [h.centerLon, h.centerLat, Math.max(h.centerZoom, 13)],
    schema: legacy ? 'protomaps-legacy (pmap:kind)' : 'protomaps v4',
    attribution: '© участники OpenStreetMap (ODbL) · Protomaps',
    license: 'ODbL 1.0 — данные OpenStreetMap; шрифты Noto — SIL OFL 1.1; стиль/спрайты @protomaps/basemaps — BSD-3-Clause',
    source: test ? FIRENZE : `https://build.protomaps.com/${arg('build', '<build>')}.pmtiles (pmtiles extract)`,
    built_at: new Date().toISOString(),
    files: list,
    total_bytes: list.reduce((a, f) => a + f.bytes, 0),
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  console.log(`ok: ${id} — ${list.length} файлов, ${(manifest.total_bytes / 1048576).toFixed(1)} МБ, z${h.minZoom}–${h.maxZoom}, ${manifest.schema}`);
}

main().catch((e) => { console.error('ОШИБКА:', e.message); process.exit(1); });
