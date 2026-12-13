// Офлайн-регионы (этап 18, #25, B-005) — модель и правила без React Native (проверяются в node:test).
// Регион считается доступным ТОЛЬКО после того, как все файлы скачаны и сверены (размер и md5) и папка
// атомарно переименована из временной в постоянную. Незавершённая загрузка не делает регион доступным и
// не трогает ранее готовую версию.

export type RegionFile = { path: string; bytes: number; md5: string };
export type RegionManifest = {
  id: string; name: string; version: string; test?: boolean;
  bounds: [number, number, number, number]; minzoom: number; maxzoom: number; center: [number, number, number];
  schema?: string; attribution: string; license: string; source: string; built_at?: string;
  files: RegionFile[]; total_bytes: number; files_url?: string;
};

export type Installed = Pick<RegionManifest, 'id' | 'name' | 'version' | 'bounds' | 'minzoom' | 'maxzoom' | 'center' | 'attribution' | 'total_bytes' | 'test'> & { installedAt: string };
export type JobError = 'network' | 'no_space' | 'verify' | 'interrupted' | 'server' | 'storage' | 'unknown';
/** Диагностика неудачи: шаг, файл региона и короткая причина без адресов и токенов (поля необязательны — старое состояние читается). */
export type JobDiag = { stage?: 'prepare' | 'download' | 'verify' | 'install'; file?: string; detail?: string };
export type Job = { version: string; state: 'downloading' | 'failed'; done: number; total: number; error?: JobError; at: string } & JobDiag;
export type RegionRecord = { installed: Installed | null; job: Job | null };
export type OfflineState = Record<string, RegionRecord>;

export const OFFLINE_STATE_KEY = 'offline_regions_v1';
export const SPACE_MARGIN = 1.15;           // запас под временные файлы и базу MapLibre
export const SPACE_RESERVE = 50 * 1048576;  // не занимать последние 50 МБ телефона

export const JOB_ERROR_RU: Record<JobError, string> = {
  network: 'Загрузка прервалась: нет связи с сервером. Скачанное ранее не потеряно — нажмите «Повторить».',
  no_space: 'Недостаточно места на телефоне. Освободите место и повторите.',
  verify: 'Файл скачан с ошибкой (не совпала контрольная сумма). Повторите загрузку.',
  interrupted: 'Загрузка не завершилась (приложение было закрыто). Нажмите «Повторить».',
  server: 'Сервер не отдал файлы региона. Повторите позже.',
  storage: 'Не удалось записать или установить файлы на телефоне. Повторите загрузку.',
  unknown: 'Загрузка не удалась по внутренней причине. Повторите; если повторится — сообщите подробности ниже.',
};

const STAGE_RU: Record<NonNullable<JobDiag['stage']>, string> = {
  prepare: 'подготовка папки', download: 'скачивание', verify: 'проверка файла', install: 'установка региона',
};
/** Строка подробностей под ошибкой: «Шаг: установка региона · файл … · причина». Пусто, если шага нет. */
export function jobDiagText(j: JobDiag | null | undefined): string {
  if (!j?.stage) return '';
  return [`Шаг: ${STAGE_RU[j.stage]}`, j.file ? `файл ${j.file}` : '', j.detail ?? ''].filter(Boolean).join(' · ');
}

export function fmtBytes(b: number): string {
  if (b < 1048576) return `${Math.max(1, Math.round(b / 1024))} КБ`;
  return `${(b / 1048576).toFixed(b < 10 * 1048576 ? 1 : 0).replace('.', ',')} МБ`;
}

export function needBytes(m: Pick<RegionManifest, 'total_bytes'>): number {
  return Math.ceil(m.total_bytes * SPACE_MARGIN) + SPACE_RESERVE;
}
export function hasSpace(free: number | null, m: Pick<RegionManifest, 'total_bytes'>): boolean {
  return free === null || free >= needBytes(m); // свободное место неизвестно (web) — не блокируем, ошибка записи всё равно поймается
}

/** Запуск приложения: загрузка, «висевшая» в момент закрытия, — неудача «прервано»; готовый регион не трогаем. */
export function recoverOnStart(s: OfflineState, now: string): OfflineState {
  const out: OfflineState = {};
  for (const [id, r] of Object.entries(s)) {
    out[id] = r.job?.state === 'downloading' ? { ...r, job: { ...r.job, state: 'failed', error: 'interrupted', at: now } } : r;
  }
  return out;
}

export function startJob(s: OfflineState, m: RegionManifest, now: string): OfflineState {
  const r = s[m.id] ?? { installed: null, job: null };
  return { ...s, [m.id]: { ...r, job: { version: m.version, state: 'downloading', done: 0, total: m.total_bytes, at: now } } };
}
export function progressJob(s: OfflineState, id: string, done: number): OfflineState {
  const r = s[id];
  if (!r?.job || r.job.state !== 'downloading') return s;
  return { ...s, [id]: { ...r, job: { ...r.job, done: Math.min(done, r.job.total) } } };
}
export function failJob(s: OfflineState, id: string, error: JobError, now: string, diag: JobDiag = {}): OfflineState {
  const r = s[id];
  if (!r?.job) return s;
  const { stage, file, detail } = diag;
  return { ...s, [id]: { ...r, job: { ...r.job, state: 'failed', error, at: now, stage, file, detail } } };
}
/** Успех — только после проверки всех файлов и переименования папки. */
export function completeJob(s: OfflineState, m: RegionManifest, now: string): OfflineState {
  const { id, name, version, bounds, minzoom, maxzoom, center, attribution, total_bytes, test } = m;
  return { ...s, [id]: { installed: { id, name, version, bounds, minzoom, maxzoom, center, attribution, total_bytes, test, installedAt: now }, job: null } };
}
export function removeRegion(s: OfflineState, id: string): OfflineState {
  const { [id]: _drop, ...rest } = s;
  void _drop;
  return rest;
}

export type RegionView = 'available' | 'downloading' | 'failed' | 'ready' | 'ready-update' | 'ready-failed-update';
export function regionView(r: RegionRecord | undefined, m?: Pick<RegionManifest, 'version'>): RegionView {
  if (r?.job?.state === 'downloading') return 'downloading';
  if (r?.installed) {
    if (r.job?.state === 'failed') return 'ready-failed-update';
    return m && m.version !== r.installed.version ? 'ready-update' : 'ready';
  }
  return r?.job?.state === 'failed' ? 'failed' : 'available';
}

export function inside(b: [number, number, number, number], lon: number, lat: number): boolean {
  return lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3];
}

/** Стиль региона: плейсхолдер {{BASE}} → локальный адрес папки региона (file:///… на телефоне). */
export function localizeStyle<T>(style: T, base: string): T {
  return JSON.parse(JSON.stringify(style).split('{{BASE}}').join(base.replace(/\/+$/, ''))) as T;
}

/** Источник подложки карты: сеть, скачанный регион (внутри или вне его границ) или ничего — с объяснением. */
export type BaseSource =
  | { kind: 'online' }
  | { kind: 'region'; region: Installed; outside: boolean }
  | { kind: 'none' };
export function baseSource(o: { online: boolean | null; regions: Installed[]; center: [number, number]; current?: string | null }): BaseSource {
  if (o.online !== false) return { kind: 'online' };
  if (!o.regions.length) return { kind: 'none' };
  // регион не переключается при панорамировании: остаётся текущий, пока он установлен
  const cur = o.regions.find((r) => r.id === o.current)
    ?? o.regions.find((r) => inside(r.bounds, o.center[0], o.center[1])) ?? o.regions[0];
  return { kind: 'region', region: cur, outside: !inside(cur.bounds, o.center[0], o.center[1]) };
}

export function baseSourceText(b: BaseSource): string {
  if (b.kind === 'online') return '';
  if (b.kind === 'none') return 'Нет сети, офлайн-регион не скачан — подложки нет. Профиль → Офлайн-карты.';
  return b.outside
    ? `Офлайн-регион «${b.region.name}»: вы вне его границ — здесь подложки нет`
    : `Офлайн-регион «${b.region.name}» · ${b.region.attribution}`;
}
