// Файлы офлайн-регионов на телефоне (этап 18, #25): expo-file-system (legacy API — прогресс и md5).
// Схема: offline/<id>.partial/ — идёт загрузка; offline/<id>/ — готовый регион; offline/<id>.old/ — прежняя версия
// на время замены. Готовым регион становится только переименованием .partial → <id> после проверки всех файлов.
import * as FS from 'expo-file-system/legacy';

import { localizeStyle, type JobError, type RegionManifest } from '@/core/offline';

export class OfflineError extends Error {
  constructor(readonly code: JobError) { super(code); }
}

const ROOT = `${FS.documentDirectory}offline/`;
const dirOf = (id: string, suffix = '') => `${ROOT}${id}${suffix}/`;
const exists = async (u: string) => (await FS.getInfoAsync(u)).exists;

export async function freeBytes(): Promise<number | null> {
  try { return await FS.getFreeDiskStorageAsync(); } catch { return null; }
}

/** Запуск: восстановить прерванную замену версии и убрать незавершённые загрузки. Возвращает id готовых папок. */
export async function recoverFiles(): Promise<string[]> {
  if (!(await exists(ROOT))) return [];
  const names = await FS.readDirectoryAsync(ROOT);
  for (const n of names.filter((x) => x.endsWith('.old'))) {
    const id = n.slice(0, -4);
    if (!(await exists(dirOf(id)))) await FS.moveAsync({ from: dirOf(id, '.old'), to: dirOf(id) });
    else await FS.deleteAsync(dirOf(id, '.old'), { idempotent: true });
  }
  for (const n of names.filter((x) => x.endsWith('.partial'))) await FS.deleteAsync(`${ROOT}${n}/`, { idempotent: true });
  const left = await FS.readDirectoryAsync(ROOT);
  const ready: string[] = [];
  for (const n of left) if (!n.includes('.') && (await exists(`${dirOf(n)}manifest.json`))) ready.push(n);
  return ready;
}

export async function download(m: RegionManifest, filesUrl: string, onBytes: (done: number) => void): Promise<void> {
  const part = dirOf(m.id, '.partial');
  await FS.deleteAsync(part, { idempotent: true });
  await FS.makeDirectoryAsync(part, { intermediates: true });
  let doneFiles = 0;
  for (const f of m.files) {
    const target = part + f.path;
    const sub = target.slice(0, target.lastIndexOf('/') + 1);
    try { await FS.makeDirectoryAsync(sub, { intermediates: true }); } catch { /* уже есть */ }
    const url = filesUrl + f.path.split('/').map(encodeURIComponent).join('/');
    const task = FS.createDownloadResumable(url, target, {}, (p) => onBytes(doneFiles + p.totalBytesWritten));
    let res;
    try { res = await task.downloadAsync(); } catch { throw new OfflineError('network'); }
    if (!res || res.status !== 200) throw new OfflineError(res && res.status >= 500 ? 'server' : 'network');
    const info = await FS.getInfoAsync(target, { md5: true });
    if (!info.exists || info.size !== f.bytes || (f.md5 && info.md5 !== f.md5)) throw new OfflineError('verify');
    doneFiles += f.bytes;
    onBytes(doneFiles);
  }
  // MapLibre подставляет имя шрифта в адрес глифов; на случай, если локальный источник не раскодирует %20,
  // кладём копию папок шрифтов и под закодированным именем (несколько сотен КБ)
  const fonts = `${part}fonts/`;
  if (await exists(fonts)) {
    for (const n of await FS.readDirectoryAsync(fonts)) {
      const enc = encodeURIComponent(n);
      if (enc !== n) await FS.copyAsync({ from: `${fonts}${n}`, to: `${fonts}${enc}` });
    }
  }
  try {
    await FS.writeAsStringAsync(`${part}manifest.json`, JSON.stringify(m));
    if (await exists(dirOf(m.id))) await FS.moveAsync({ from: dirOf(m.id), to: dirOf(m.id, '.old') });
    await FS.moveAsync({ from: part, to: dirOf(m.id) });
    await FS.deleteAsync(dirOf(m.id, '.old'), { idempotent: true });
  } catch { throw new OfflineError('storage'); }
}

export async function discardPartial(id: string): Promise<void> {
  await FS.deleteAsync(dirOf(id, '.partial'), { idempotent: true });
}

export async function remove(id: string): Promise<void> {
  for (const s of ['', '.partial', '.old']) await FS.deleteAsync(dirOf(id, s), { idempotent: true });
}

/** Стиль готового региона с локальными путями: pmtiles://file:///…/tiles.pmtiles, file:///…/fonts/… */
export async function styleFor(id: string): Promise<object> {
  const raw = await FS.readAsStringAsync(`${dirOf(id)}style.json`);
  return localizeStyle(JSON.parse(raw), dirOf(id));
}
