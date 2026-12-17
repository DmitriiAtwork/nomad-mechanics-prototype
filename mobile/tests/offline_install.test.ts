/// <reference types="node" />
// Этап 18 (#25, раунд 2): установка офлайн-региона на МОДЕЛИ Android-файловой системы.
// Модель повторяет expo-file-system (legacy) на Android: file://-адрес → Uri.getPath() — путь РАСКОДИРУЕТСЯ (%20 → пробел),
// а copyAsync папки в саму себя падает (FileUtils.copyDirectory). Глифы ищутся как в MapLibre Native: имя шрифта
// подставляется с percent-encoding, file://-адрес раскодируется (LocalFileSource).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as nfs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { failJob, jobDiagText, localizeStyle, startJob, type RegionManifest } from '../src/core/offline';
import { encPath, installRegion, OfflineError, recoverRegions, safeDetail, type FsLike } from '../src/core/offlineInstall';

const md5 = (b: Buffer) => createHash('md5').update(b).digest('hex');
/** Uri.parse(u).getPath() на Android: схема отбрасывается, ?/# обрезают путь, %XX раскодируются.
 * Модель переносима (QA #27 р.1, Windows): адреса строятся через pathToFileURL (file:///C:/…, только «/»),
 * путь для node:fs — через fileURLToPath (тоже раскодирует %XX). Поведение Android-модели то же. */
const androidPath = (uri: string) => fileURLToPath(uri.split(/[?#]/)[0]).replace(/[\\/]+$/, '');

const FONTS = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'];
function region(version: string): { m: RegionManifest; served: Map<string, Buffer> } {
  const served = new Map<string, Buffer>();
  served.set('tiles.pmtiles', Buffer.from(`PMTiles-${version}`.repeat(50)));
  served.set('style.json', Buffer.from(JSON.stringify({ version: 8, glyphs: '{{BASE}}/fonts/{fontstack}/{range}.pbf', sources: { p: { type: 'vector', url: 'pmtiles://{{BASE}}/tiles.pmtiles' } }, layers: [] })));
  for (const f of FONTS) for (const r of ['0-255', '1024-1279']) served.set(`fonts/${f}/${r}.pbf`, Buffer.from(`${f}:${r}:${version}`));
  const files = [...served].map(([p, b]) => ({ path: p, bytes: b.length, md5: md5(b) }));
  return { m: { id: 'almaty', name: 'Алматы', version, bounds: [76.75, 43.12, 77.12, 43.4], minzoom: 0, maxzoom: 15, center: [76.9, 43.25, 12], attribution: '© OSM', license: 'ODbL', source: 'test', files, total_bytes: files.reduce((a, f) => a + f.bytes, 0) }, served };
}

type Faults = { fetchFailAt?: string; corrupt?: string; moveFailTo?: string };
function androidFs(served: Map<string, Buffer>, faults: Faults = {}) {
  const fs: FsLike & { readDirectoryAsync(u: string): Promise<string[]>; copyAsync(o: { from: string; to: string }): Promise<void> } = {
    async getInfoAsync(u, o) {
      const p = androidPath(u);
      if (!nfs.existsSync(p)) return { exists: false };
      const st = nfs.statSync(p);
      return { exists: true, isDirectory: st.isDirectory(), size: st.size, md5: o?.md5 && st.isFile() ? md5(nfs.readFileSync(p)) : undefined };
    },
    async makeDirectoryAsync(u) { nfs.mkdirSync(androidPath(u), { recursive: true }); },
    async deleteAsync(u) { nfs.rmSync(androidPath(u), { recursive: true, force: true }); },
    async moveAsync({ from, to }) {
      if (faults.moveFailTo && to.includes(faults.moveFailTo)) throw new Error(`File '${from}' could not be moved to '${to}'`);
      nfs.renameSync(androidPath(from), androidPath(to));
    },
    async copyAsync({ from, to }) {
      const a = androidPath(from), b = androidPath(to);
      if (a === b) throw new Error(`Source '${a}' and destination '${b}' are the same`); // FileUtils.copyDirectory
      nfs.cpSync(a, b, { recursive: true });
    },
    async writeAsStringAsync(u, s) { nfs.writeFileSync(androidPath(u), s); },
    async readDirectoryAsync(u) { return nfs.readdirSync(androidPath(u)); },
    async fetchTo(url, uri, onBytes) {
      const rel = decodeURIComponent(url.replace('https://api.test/v1/offline/files/almaty/', ''));
      if (faults.fetchFailAt === rel) throw new Error('java.net.SocketException: Connection reset (https://api.test/x?token=abc)');
      let b = served.get(rel);
      if (!b) return 404;
      if (faults.corrupt === rel) b = Buffer.concat([b, Buffer.from('x')]);
      nfs.writeFileSync(androidPath(uri), b); // каталог назначения должен существовать, как в DownloadResumable
      onBytes(b.length);
      return 200;
    },
  };
  return fs;
}
const URL = 'https://api.test/v1/offline/files/almaty/';
const mkRoot = () => `${pathToFileURL(nfs.mkdtempSync(path.join(os.tmpdir(), 'nomad-off-'))).href}/files/offline/`;
const ls = (root: string, rel = '') => nfs.readdirSync(path.join(androidPath(root), rel)).sort();

test('причина дефекта раунда 1 воспроизводится на модели: копия «Noto%20Sans…» на Android — та же папка', async () => {
  const { m, served } = region('v1');
  const root = mkRoot(); const fs = androidFs(served);
  await installRegion(fs, root, m, URL, () => {});
  const fonts = `${root}almaty/fonts/`;
  await assert.rejects(fs.copyAsync({ from: `${fonts}Noto Sans Regular`, to: `${fonts}${encodeURIComponent('Noto Sans Regular')}` }), /are the same/);
});

test('Android: регион со шрифтами с пробелами устанавливается полностью, без копий и временных папок', async () => {
  const { m, served } = region('v1');
  const root = mkRoot(); const fs = androidFs(served);
  let last = 0;
  await installRegion(fs, root, m, URL, (d) => { last = d; });
  assert.equal(last, m.total_bytes);
  assert.deepEqual(ls(root), ['almaty']);
  assert.deepEqual(ls(root, 'almaty/fonts'), [...FONTS].sort());          // нет «Noto%20Sans…»
  assert.deepEqual(ls(root, 'almaty/fonts/Noto Sans Regular'), ['0-255.pbf', '1024-1279.pbf']);
  assert.ok(nfs.existsSync(path.join(androidPath(root), 'almaty/manifest.json')));
  assert.equal(encPath('fonts/Noto Sans Regular/0-255.pbf'), 'fonts/Noto%20Sans%20Regular/0-255.pbf');
});

test('глифы находятся так, как их ищет MapLibre Native (percentEncode имени → percentDecode file://)', async () => {
  const { m, served } = region('v1');
  const root = mkRoot();
  await installRegion(androidFs(served), root, m, URL, () => {});
  const st = localizeStyle(JSON.parse(served.get('style.json')!.toString()), `${root}almaty/`) as { glyphs: string; sources: { p: { url: string } } };
  assert.match(st.sources.p.url, /^pmtiles:\/\/file:\/\/\/.+\/almaty\/tiles\.pmtiles$/);
  for (const f of FONTS) for (const r of ['0-255', '1024-1279']) {
    const url = st.glyphs.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', r);
    assert.ok(nfs.existsSync(fileURLToPath(url)), url);   // percentDecode адреса file:// → папка с пробелами
  }
});

test('обрыв на шрифте → «скачивание» с именем файла; повтор после ошибки — регион готов', async () => {
  const { m, served } = region('v1');
  const root = mkRoot();
  const e = await installRegion(androidFs(served, { fetchFailAt: 'fonts/Noto Sans Medium/0-255.pbf' }), root, m, URL, () => {}).catch((x) => x);
  assert.ok(e instanceof OfflineError);
  assert.deepEqual([e.code, e.stage, e.file], ['network', 'download', 'fonts/Noto Sans Medium/0-255.pbf']);
  assert.ok(!(e.detail ?? '').includes('token') && !(e.detail ?? '').includes('https://'), e.detail);    // без адресов и токенов
  assert.deepEqual(ls(root), ['almaty.partial']);                                          // не готов
  assert.deepEqual(await recoverRegions(androidFs(served), root), []);                     // перезапуск: недоступен
  await installRegion(androidFs(served), root, m, URL, () => {});                          // «Повторить»
  assert.deepEqual(await recoverRegions(androidFs(served), root), ['almaty']);             // и после перезапуска — готов
});

test('обновление: битый файл или сбой установки не трогают готовую версию; причина различима', async () => {
  const v1 = region('v1'), v2 = region('v2');
  const root = mkRoot();
  await installRegion(androidFs(v1.served), root, v1.m, URL, () => {});
  const bad = await installRegion(androidFs(v2.served, { corrupt: 'tiles.pmtiles' }), root, v2.m, URL, () => {}).catch((x) => x);
  assert.deepEqual([bad.code, bad.stage, bad.file], ['verify', 'verify', 'tiles.pmtiles']);
  const inst = await installRegion(androidFs(v2.served, { moveFailTo: 'almaty/' }), root, v2.m, URL, () => {}).catch((x) => x);
  assert.deepEqual([inst.code, inst.stage], ['storage', 'install']);
  const ready = await recoverRegions(androidFs(v1.served), root);
  assert.deepEqual(ready, ['almaty']);
  assert.equal(JSON.parse(nfs.readFileSync(path.join(androidPath(root), 'almaty/manifest.json'), 'utf8')).version, 'v1');
  await installRegion(androidFs(v2.served), root, v2.m, URL, () => {});
  assert.equal(JSON.parse(nfs.readFileSync(path.join(androidPath(root), 'almaty/manifest.json'), 'utf8')).version, 'v2');
  assert.deepEqual(ls(root), ['almaty']);
});

test('перезапуск посреди замены версии: .old возвращается, .partial удаляется', async () => {
  const { m, served } = region('v1');
  const root = mkRoot(); const fs = androidFs(served);
  await installRegion(fs, root, m, URL, () => {});
  await fs.moveAsync({ from: `${root}almaty/`, to: `${root}almaty.old/` });
  await fs.makeDirectoryAsync(`${root}almaty.partial/`);
  assert.deepEqual(await recoverRegions(fs, root), ['almaty']);
  assert.deepEqual(ls(root), ['almaty']);
});

test('диагностика в состоянии: шаг, файл, причина; старое состояние без полей читается', () => {
  const { m } = region('v1');
  let s = startJob({}, m, 't0');
  s = failJob(s, 'almaty', 'storage', 't1', { stage: 'install', detail: 'rename failed' });
  assert.equal(jobDiagText(s.almaty.job), 'Шаг: установка региона · rename failed');
  assert.equal(jobDiagText({ stage: 'download', file: 'tiles.pmtiles', detail: 'HTTP 503' }), 'Шаг: скачивание · файл tiles.pmtiles · HTTP 503');
  assert.equal(jobDiagText(failJob(startJob({}, m, 't0'), 'almaty', 'network', 't1').almaty.job), '');
  assert.equal(safeDetail(new Error('fail at file:///data/user/0/x/files/a b and https://h/x?token=1')), 'fail at <адрес> b and <адрес>');
});

test('переносимость фикстуры: корень Windows (C:\\…) даёт валидный стиль и те же пути глифов', () => {
  // без файловой системы Windows: только построение адресов, как в mkRoot на Windows
  const base = `${pathToFileURL('C:\\Users\\Dev User\\AppData\\Local\\Temp\\nomad-off-x', { windows: true }).href}/files/offline/almaty/`;
  assert.ok(!base.includes('\\'), base);
  const st = localizeStyle({ glyphs: '{{BASE}}/fonts/{fontstack}/{range}.pbf', sources: { p: { url: 'pmtiles://{{BASE}}/tiles.pmtiles' } } }, base);
  const url = st.glyphs.replace('{fontstack}', encodeURIComponent('Noto Sans Regular')).replace('{range}', '0-255');
  assert.equal(fileURLToPath(url, { windows: true }), 'C:\\Users\\Dev User\\AppData\\Local\\Temp\\nomad-off-x\\files\\offline\\almaty\\fonts\\Noto Sans Regular\\0-255.pbf');
  assert.equal(st.sources.p.url, 'pmtiles://file:///C:/Users/Dev%20User/AppData/Local/Temp/nomad-off-x/files/offline/almaty/tiles.pmtiles');
  // прежняя фикстура (file:// + путь Windows с «\\») ломала JSON — именно это и падало на Windows
  assert.throws(() => localizeStyle({ glyphs: '{{BASE}}/x' }, 'file://C:\\Users\\x'));
});
