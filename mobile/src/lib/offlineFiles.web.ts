// Web-рендер (проверки в браузере): файлы офлайн-региона в Cache Storage — та же логика, что на телефоне:
// загрузка во временный кэш, проверка размеров, затем замена готового кэша. md5 в браузере не считается (только размер).
import { localizeStyle, type RegionManifest } from '@/core/offline';
import { OfflineError, safeDetail } from '@/core/offlineInstall';
import { attachRegionArchive, cacheKey, cacheName } from '@/map/webProtocols';

export { OfflineError };
const partName = (id: string) => `${cacheName(id)}.partial`;

export async function freeBytes(): Promise<number | null> {
  try { const e = await navigator.storage.estimate(); return e.quota != null && e.usage != null ? e.quota - e.usage : null; } catch { return null; }
}

export async function recoverFiles(): Promise<string[]> {
  const keys = await caches.keys();
  for (const k of keys.filter((x) => x.endsWith('.partial'))) await caches.delete(k);
  const ready: string[] = [];
  for (const k of keys.filter((x) => x.startsWith('nomad-offline-') && !x.endsWith('.partial'))) {
    const id = k.slice('nomad-offline-'.length);
    if (await (await caches.open(k)).match(cacheKey(id, 'manifest.json'))) ready.push(id);
  }
  return ready;
}

export async function download(m: RegionManifest, filesUrl: string, onBytes: (done: number) => void): Promise<void> {
  await caches.delete(partName(m.id));
  const part = await caches.open(partName(m.id));
  let doneFiles = 0;
  for (const f of m.files) {
    let res: Response;
    try { res = await fetch(filesUrl + f.path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' }); } catch (e) { throw new OfflineError('network', 'download', f.path, safeDetail(e)); }
    if (!res.ok || !res.body) throw new OfflineError(res.status >= 500 ? 'server' : 'network', 'download', f.path, `HTTP ${res.status}`);
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.length;
        onBytes(doneFiles + got);
      }
    } catch (e) { throw new OfflineError('network', 'download', f.path, safeDetail(e)); }
    if (got !== f.bytes) throw new OfflineError('verify', 'verify', f.path, `размер ${got} из ${f.bytes}`);
    try { await part.put(cacheKey(m.id, f.path), new Response(new Blob(chunks as BlobPart[]))); } catch (e) { throw new OfflineError('storage', 'download', f.path, safeDetail(e)); }
    doneFiles += f.bytes;
  }
  try {
    await part.put(cacheKey(m.id, 'manifest.json'), new Response(JSON.stringify(m)));
    await caches.delete(cacheName(m.id));               // в браузере нет переименования: копируем готовый набор
    const fin = await caches.open(cacheName(m.id));
    for (const req of await part.keys()) await fin.put(req, (await part.match(req))!);
    await caches.delete(partName(m.id));
  } catch (e) { throw new OfflineError('storage', 'install', undefined, safeDetail(e)); }
}

export async function discardPartial(id: string): Promise<void> { await caches.delete(partName(id)); }
export async function remove(id: string): Promise<void> { await caches.delete(partName(id)); await caches.delete(cacheName(id)); }

export async function styleFor(id: string): Promise<object> {
  const res = await (await caches.open(cacheName(id))).match(cacheKey(id, 'style.json'));
  if (!res) throw new OfflineError('storage', 'install', 'style.json');
  const key = await attachRegionArchive(id);
  const st = localizeStyle(await res.json(), `nomadoff://${id}`);
  return JSON.parse(JSON.stringify(st).split(`pmtiles://nomadoff://${id}/tiles.pmtiles`).join(`pmtiles://${key}`));
}
