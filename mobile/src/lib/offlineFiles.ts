// Файлы офлайн-регионов на телефоне (этап 18, #25): expo-file-system (legacy API — прогресс и md5).
// Схема: offline/<id>.partial/ — идёт загрузка; offline/<id>/ — готовый регион; offline/<id>.old/ — прежняя версия
// на время замены. Порядок шагов и адреса файлов — src/core/offlineInstall.ts (проверяется в node:test).
import * as FS from 'expo-file-system/legacy';

import { localizeStyle, type RegionManifest } from '@/core/offline';
import { dirOf, installRegion, OfflineError, recoverRegions, type FsLike } from '@/core/offlineInstall';

export { OfflineError };

const ROOT = `${FS.documentDirectory}offline/`;

const fs: FsLike & { readDirectoryAsync(uri: string): Promise<string[]> } = {
  getInfoAsync: (u, o) => FS.getInfoAsync(u, o) as never,
  makeDirectoryAsync: (u, o) => FS.makeDirectoryAsync(u, o),
  deleteAsync: (u, o) => FS.deleteAsync(u, o),
  moveAsync: (o) => FS.moveAsync(o),
  writeAsStringAsync: (u, s) => FS.writeAsStringAsync(u, s),
  readDirectoryAsync: (u) => FS.readDirectoryAsync(u),
  fetchTo: async (url, uri, onBytes) => {
    const res = await FS.createDownloadResumable(url, uri, {}, (p) => onBytes(p.totalBytesWritten)).downloadAsync();
    if (!res) throw new Error('загрузка отменена');
    return res.status;
  },
};

export async function freeBytes(): Promise<number | null> {
  try { return await FS.getFreeDiskStorageAsync(); } catch { return null; }
}

export const recoverFiles = () => recoverRegions(fs, ROOT);

export const download = (m: RegionManifest, filesUrl: string, onBytes: (done: number) => void) => installRegion(fs, ROOT, m, filesUrl, onBytes);

export async function discardPartial(id: string): Promise<void> {
  await FS.deleteAsync(dirOf(ROOT, id, '.partial'), { idempotent: true });
}

export async function remove(id: string): Promise<void> {
  for (const s of ['', '.partial', '.old']) await FS.deleteAsync(dirOf(ROOT, id, s), { idempotent: true });
}

/** Стиль готового региона с локальными путями: pmtiles://file:///…/tiles.pmtiles, file:///…/fonts/{fontstack}/… */
export async function styleFor(id: string): Promise<object> {
  const raw = await FS.readAsStringAsync(`${dirOf(ROOT, id)}style.json`);
  return localizeStyle(JSON.parse(raw), dirOf(ROOT, id));
}
