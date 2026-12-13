// Установка офлайн-региона на телефоне (этап 18, #25) без привязки к React Native: файловая система передаётся
// интерфейсом, поэтому порядок шагов проверяется в node:test на модели Android (tests/offline_install.test.ts).
//
// Адреса файлов. expo-file-system на Android превращает file://-адрес в путь через Uri.getPath(), то есть
// РАСКОДИРУЕТ %XX. Поэтому каждый сегмент пути кодируется (encodeURIComponent): «Noto Sans Regular» →
// «Noto%20Sans%20Regular» в адресе → папка «Noto Sans Regular» на диске. MapLibre Native ищет глифы так же:
// подставляет имя шрифта с percent-encoding и раскодирует file://-адрес (LocalFileSource) — папка с пробелами.
// Копии папок под «закодированными» именами не нужны: на Android это была та же папка (дефект раунда 1).
import type { JobError, RegionManifest } from './offline';

/** Шаг, на котором произошла ошибка, — показывается пользователю и в отчётах QA. */
export type InstallStage = 'prepare' | 'download' | 'verify' | 'install';

export class OfflineError extends Error {
  constructor(readonly code: JobError, readonly stage: InstallStage, readonly file?: string, readonly detail?: string) {
    super(`${code}@${stage}${file ? `:${file}` : ''}`);
  }
}

/** Подмножество expo-file-system/legacy, нужное установке. */
export type FsLike = {
  getInfoAsync(uri: string, o?: { md5?: boolean }): Promise<{ exists: boolean; size?: number; md5?: string; isDirectory?: boolean }>;
  makeDirectoryAsync(uri: string, o?: { intermediates?: boolean }): Promise<void>;
  deleteAsync(uri: string, o?: { idempotent?: boolean }): Promise<void>;
  moveAsync(o: { from: string; to: string }): Promise<void>;
  writeAsStringAsync(uri: string, s: string): Promise<void>;
  /** Скачать url в uri; вернуть HTTP-статус. Исключение — обрыв связи. */
  fetchTo(url: string, uri: string, onBytes: (written: number) => void): Promise<number>;
};

/** Относительный путь региона → сегменты, закодированные для file://-адреса. */
export const encPath = (rel: string) => rel.split('/').map(encodeURIComponent).join('/');

/** Короткая причина без адресов и параметров: в ней не должно быть токенов, путей с данными или URL. */
export function safeDetail(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e ?? '');
  return raw.replace(/\b(?:https?|file|content|pmtiles):\/\/\S+/gi, '<адрес>').replace(/\s+/g, ' ').slice(0, 160);
}

export const dirOf = (root: string, id: string, suffix = '') => `${root}${id}${suffix}/`;

export async function installRegion(fs: FsLike, root: string, m: RegionManifest, filesUrl: string, onBytes: (done: number) => void): Promise<void> {
  const part = dirOf(root, m.id, '.partial');
  try {
    await fs.deleteAsync(part, { idempotent: true });
    await fs.makeDirectoryAsync(part, { intermediates: true });
  } catch (e) { throw new OfflineError('storage', 'prepare', undefined, safeDetail(e)); }
  let doneFiles = 0;
  for (const f of m.files) {
    const target = part + encPath(f.path);
    const sub = target.slice(0, target.lastIndexOf('/') + 1);
    try {
      if (!(await fs.getInfoAsync(sub)).exists) await fs.makeDirectoryAsync(sub, { intermediates: true });
    } catch (e) { throw new OfflineError('storage', 'prepare', f.path, safeDetail(e)); }
    let status: number;
    try { status = await fs.fetchTo(filesUrl + encPath(f.path), target, (w) => onBytes(doneFiles + w)); }
    catch (e) { throw new OfflineError('network', 'download', f.path, safeDetail(e)); }
    if (status !== 200) throw new OfflineError(status >= 500 ? 'server' : 'network', 'download', f.path, `HTTP ${status}`);
    let info;
    try { info = await fs.getInfoAsync(target, { md5: true }); }
    catch (e) { throw new OfflineError('storage', 'verify', f.path, safeDetail(e)); }
    if (!info.exists || info.size !== f.bytes || (f.md5 && info.md5 !== f.md5)) {
      throw new OfflineError('verify', 'verify', f.path, !info.exists ? 'файла нет' : info.size !== f.bytes ? `размер ${info.size} из ${f.bytes}` : 'md5 не совпал');
    }
    doneFiles += f.bytes;
    onBytes(doneFiles);
  }
  const ready = dirOf(root, m.id);
  const old = dirOf(root, m.id, '.old');
  try {
    await fs.writeAsStringAsync(`${part}manifest.json`, JSON.stringify(m));
    await fs.deleteAsync(old, { idempotent: true });
    if ((await fs.getInfoAsync(ready)).exists) await fs.moveAsync({ from: ready, to: old });
    await fs.moveAsync({ from: part, to: ready });
  } catch (e) {
    // прежняя версия, если её уже отодвинули, возвращается на место
    try { if (!(await fs.getInfoAsync(ready)).exists && (await fs.getInfoAsync(old)).exists) await fs.moveAsync({ from: old, to: ready }); } catch { /* восстановит recover при запуске */ }
    throw new OfflineError('storage', 'install', undefined, safeDetail(e));
  }
  try { await fs.deleteAsync(old, { idempotent: true }); } catch { /* уберёт recover при запуске */ }
}

/** Запуск: восстановить прерванную замену версии и убрать незавершённые загрузки. Возвращает id готовых папок. */
export async function recoverRegions(fs: FsLike & { readDirectoryAsync(uri: string): Promise<string[]> }, root: string): Promise<string[]> {
  if (!(await fs.getInfoAsync(root)).exists) return [];
  const names = await fs.readDirectoryAsync(root);
  for (const n of names.filter((x) => x.endsWith('.old'))) {
    const id = n.slice(0, -4);
    if (!(await fs.getInfoAsync(dirOf(root, id))).exists) await fs.moveAsync({ from: dirOf(root, id, '.old'), to: dirOf(root, id) });
    else await fs.deleteAsync(dirOf(root, id, '.old'), { idempotent: true });
  }
  for (const n of names.filter((x) => x.endsWith('.partial'))) await fs.deleteAsync(`${root}${n}/`, { idempotent: true });
  const ready: string[] = [];
  for (const n of await fs.readDirectoryAsync(root)) if (!n.includes('.') && (await fs.getInfoAsync(`${dirOf(root, n)}manifest.json`)).exists) ready.push(n);
  return ready;
}
