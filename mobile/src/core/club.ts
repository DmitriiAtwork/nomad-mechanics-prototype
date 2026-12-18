// #23 Бета-клуб: неотправленное (текст и скриншоты) и явная отправка. Без React Native — проверяется в Node.
// Правило: возврат сети сам ничего не публикует. Повтор — только кнопкой, с тем же client_msg_id; уже загруженные
// скриншоты повторно не загружаются (их id сохранены), а сервер узнаёт повтор файла по содержимому.
import { ApiError, NetworkError, type Api, type RawBody } from './api';
import { sameOwner, type KV, type OutboxOwner } from './outbox';
import type { ClubMessage, ClubReviewStatus } from './types';

export type ClubAttachment = { uri: string; mime: string; name: string; bytes?: number; file_id?: string };
export type ClubPending = {
  client_msg_id: string; text: string; reply_to: number | null; files: ClubAttachment[];
  state: 'sending' | 'failed';
  /** На каком шаге остановились: загрузка скриншота N (1…) или публикация сообщения. */
  step?: { kind: 'upload'; index: number } | { kind: 'message' };
  reason?: string; at: string; owner: OutboxOwner;
};

export const CLUB_MAX_FILES = 4;
export const CLUB_MAX_BYTES = 5 * 1024 * 1024;
export const REVIEW_STATUSES: ClubReviewStatus[] = ['check', 'plan', 'later', 'closed'];

const canon = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();

/** Неотправленное хранится на телефоне по аккаунту и адресу API: после перезапуска видно, что именно не ушло. */
export class ClubOutbox {
  constructor(private kv: KV, readonly owner: OutboxOwner | null) {}

  private key() {
    if (!this.owner?.userId) return null;
    return `club:v1:${encodeURIComponent(canon(this.owner.apiUrl))}:${encodeURIComponent(this.owner.userId)}`;
  }

  async list(): Promise<ClubPending[]> {
    const k = this.key();
    if (!k) return [];
    try {
      return (JSON.parse((await this.kv.get(k)) || '[]') as ClubPending[]).filter((p) => sameOwner(p.owner, this.owner));
    } catch { return []; }
  }

  private async save(arr: ClubPending[]) {
    const k = this.key();
    if (!k) return;
    if (arr.length) await this.kv.set(k, JSON.stringify(arr)); else await this.kv.remove(k);
  }

  async put(p: ClubPending) { await this.save([...(await this.list()).filter((x) => x.client_msg_id !== p.client_msg_id), p]); }
  async drop(cid: string) { await this.save((await this.list()).filter((x) => x.client_msg_id !== cid)); }

  /** «Отправляется» без ответа после перезапуска = не подтверждено → «Не отправлено» (повтор только вручную). */
  async recover(): Promise<ClubPending[]> {
    const arr = (await this.list()).map((p) => (p.state === 'sending' ? { ...p, state: 'failed' as const, reason: p.reason ?? 'interrupted' } : p));
    await this.save(arr);
    return arr;
  }

  /** Сервер уже принял (ответ потерян): снять по данным сервера, без повторной отправки. */
  async dropAccepted(server: ClubMessage[]): Promise<boolean> {
    const accepted = new Set(server.filter((m) => m.mine).map((m) => m.client_msg_id));
    const arr = await this.list();
    const keep = arr.filter((p) => !(p.state === 'failed' && accepted.has(p.client_msg_id)));
    if (keep.length !== arr.length) { await this.save(keep); return true; }
    return false;
  }
}

const reasonOf = (e: unknown) => (e instanceof NetworkError ? (e.timedOut ? 'timeout' : 'offline') : e instanceof ApiError ? e.code : 'error');

export type ClubSendResult = { ok: true; message: ClubMessage } | { ok: false; pending: ClubPending; error: unknown };

/** Отправка по явному действию. Сначала скриншоты (каждый — отдельный шаг), затем сообщение. На первой ошибке —
 * остановка: в черновике видно, какой скриншот не загружен или что не опубликован текст. */
export async function sendClub(api: Api, box: ClubOutbox, p0: Omit<ClubPending, 'state' | 'at' | 'owner' | 'step' | 'reason'>,
  readFile: (uri: string) => Promise<RawBody>, onChange?: (p: ClubPending) => void, now = () => new Date().toISOString()): Promise<ClubSendResult> {
  if (!box.owner) throw new Error('club: no signed-in account');
  let p: ClubPending = { ...p0, files: p0.files.map((f) => ({ ...f })), state: 'sending', at: now(), owner: box.owner };
  await box.put(p);
  onChange?.(p);
  for (let i = 0; i < p.files.length; i++) {
    const f = p.files[i];
    if (f.file_id) continue;
    try {
      const out = await api.clubUpload(await readFile(f.uri), f.mime);
      p = { ...p, files: p.files.map((x, j) => (j === i ? { ...x, file_id: out.id, bytes: out.bytes } : x)) };
      await box.put(p);
      onChange?.(p);
    } catch (e) {
      p = { ...p, state: 'failed', step: { kind: 'upload', index: i + 1 }, reason: reasonOf(e) };
      await box.put(p);
      onChange?.(p);
      return { ok: false, pending: p, error: e };
    }
  }
  try {
    const m = await api.clubSend(p.client_msg_id, p.text, p.reply_to, p.files.map((f) => f.file_id as string));
    await box.drop(p.client_msg_id);
    return { ok: true, message: m };
  } catch (e) {
    p = { ...p, state: 'failed', step: { kind: 'message' }, reason: reasonOf(e) };
    await box.put(p);
    onChange?.(p);
    return { ok: false, pending: p, error: e };
  }
}

/** Что именно не ушло — для подписи под черновиком (ключи i18n и параметры). */
export function pendingParts(p: ClubPending): { uploaded: number; total: number; textPublished: false } {
  return { uploaded: p.files.filter((f) => f.file_id).length, total: p.files.length, textPublished: false };
}

/** Лента: серверные сообщения по id без дублей. */
export function mergeClub(cur: ClubMessage[], more: ClubMessage[]): ClubMessage[] {
  const m = new Map<number, ClubMessage>();
  for (const x of cur) m.set(x.id, x);
  for (const x of more) m.set(x.id, x);
  return [...m.values()].sort((a, b) => a.id - b.id);
}

/** Нормализация кода приглашения при вводе: верхний регистр, без пробелов. */
export const normCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9-]/g, '');

/** Ссылка на обсуждение из очереди: nomad://club/thread/<root>?focus=<id> → маршрут приложения. */
export function threadRoute(link: string): { root: number; focus: number | null } | null {
  const m = /^nomad:\/\/club\/thread\/(\d+)(?:\?focus=(\d+))?$/.exec(link);
  return m ? { root: Number(m[1]), focus: m[2] ? Number(m[2]) : null } : null;
}
