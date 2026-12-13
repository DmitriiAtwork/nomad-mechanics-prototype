// Web-рендер (проверки в браузере): протоколы MapLibre GL JS для офлайн-региона из Cache Storage.
// pmtiles://nomadoff-<id>.pmtiles — архив из кэша (FileSource); nomadoff://<id>/<path> — глифы и прочие файлы региона.
import maplibregl from 'maplibre-gl';
import { FileSource, PMTiles, Protocol } from 'pmtiles';

export const pmtilesProtocol = new Protocol();
let registered = false;
export const cacheName = (id: string) => `nomad-offline-${id}`;
export const cacheKey = (id: string, path: string) => `https://nomad-offline.invalid/${id}/${path}`;

export function registerWebProtocols() {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol('pmtiles', pmtilesProtocol.tile);
  maplibregl.addProtocol('nomadoff', async (params) => {
    const m = /^nomadoff:\/\/([^/]+)\/(.+)$/.exec(params.url);
    if (!m) throw new Error('bad offline url');
    const path = m[2].split('/').map(decodeURIComponent).join('/');
    const res = await (await caches.open(cacheName(m[1]))).match(cacheKey(m[1], path));
    if (!res) throw new Error(`offline file missing: ${path}`);
    return { data: params.type === 'json' ? await res.json() : await res.arrayBuffer() };
  });
}

export async function attachRegionArchive(id: string): Promise<string> {
  registerWebProtocols();
  const key = `nomadoff-${id}.pmtiles`;
  const res = await (await caches.open(cacheName(id))).match(cacheKey(id, 'tiles.pmtiles'));
  if (!res) throw new Error('offline archive missing');
  pmtilesProtocol.add(new PMTiles(new FileSource(new File([await res.blob()], key))));
  return key;
}
