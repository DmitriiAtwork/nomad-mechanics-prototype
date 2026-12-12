// Подтверждённые пользователем отправки (Offline First, R-OFFLINE):
// • без сети команда не отправляется и не помечается отправленной — остаётся «не отправлено» с понятной причиной;
// • после восстановления связи НИЧЕГО не отправляется само — только повторным нажатием пользователя;
// • повтор той же подтверждённой отправки идёт с тем же Idempotency-Key → сервер не создаёт дубль
//   (в том числе если первый ответ потерялся, а запрос дошёл);
// • изоляция (#19, QA раунд 1, P2): запись принадлежит паре «аккаунт + адрес API». Ключ хранилища и поле owner
//   включают обе части; чужие записи и старые записи без владельца (формат outbox:<id>) не читаются никогда.
//   Без владельца (никто не вошёл) Outbox ничего не читает и не подтверждает.
import { ApiError, NetworkError } from './api';

export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export class MemoryKV implements KV {
  m = new Map<string, string>();
  async get(k: string) { return this.m.has(k) ? (this.m.get(k) as string) : null; }
  async set(k: string, v: string) { this.m.set(k, v); }
  async remove(k: string) { this.m.delete(k); }
}

export type PendingState = 'unsent' | 'sending' | 'failed' | 'sent';
export type Pending<B> = {
  id: string;            // локальный идентификатор черновика
  kind: string;          // 'sos' | 'offer' | 'pick' | 'action'
  body: B;
  idempotencyKey: string;
  state: PendingState;
  reason?: string;       // почему не отправлено: offline | error code
  resultId?: string;     // id созданного объекта после успеха
  confirmedAt: string;   // когда пользователь подтвердил отправку
  attempts: number;
  owner: OutboxOwner;    // аккаунт и адрес API, в которых пользователь подтвердил отправку
};

export type OutboxOwner = { userId: string; apiUrl: string };

const canonUrl = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();
export function sameOwner(a: OutboxOwner | undefined | null, b: OutboxOwner | undefined | null): boolean {
  return !!a && !!b && !!a.userId && a.userId === b.userId && canonUrl(a.apiUrl) === canonUrl(b.apiUrl);
}

export class NoOwnerError extends Error {
  constructor() { super('outbox: no signed-in account'); }
}

export type UuidFn = () => string;

export class Outbox {
  constructor(private kv: KV, private uuid: UuidFn, readonly owner: OutboxOwner | null) {}

  private key(id: string) {
    if (!this.owner || !this.owner.userId) throw new NoOwnerError();
    return `outbox:v2:${encodeURIComponent(canonUrl(this.owner.apiUrl))}:${encodeURIComponent(this.owner.userId)}:${id}`;
  }

  async get<B>(id: string): Promise<Pending<B> | null> {
    if (!this.owner || !this.owner.userId) return null;
    const raw = await this.kv.get(this.key(id));
    if (!raw) return null;
    try {
      const p = JSON.parse(raw) as Pending<B>;
      return sameOwner(p.owner, this.owner) ? p : null; // защита второго уровня: запись без владельца или чужая — не наша
    } catch { return null; }
  }

  /** Пользователь подтвердил отправку: фиксируем тело и ОДИН ключ идемпотентности на эту отправку. */
  async confirm<B>(id: string, kind: string, body: B): Promise<Pending<B>> {
    if (!this.owner || !this.owner.userId) throw new NoOwnerError();
    const prev = await this.get<B>(id);
    if (prev && prev.state !== 'sent') return prev; // уже подтверждено ранее — тот же ключ
    const p: Pending<B> = {
      id, kind, body, idempotencyKey: this.uuid(), state: 'unsent', confirmedAt: new Date().toISOString(), attempts: 0,
      owner: { userId: (this.owner as OutboxOwner).userId, apiUrl: (this.owner as OutboxOwner).apiUrl },
    };
    await this.kv.set(this.key(id), JSON.stringify(p));
    return p;
  }

  /** Отправка по явному действию пользователя. Результат: обновлённая запись. */
  async send<B, R extends { id: string }>(id: string, run: (body: B, key: string) => Promise<R>):
    Promise<{ pending: Pending<B>; result?: R; error?: unknown }> {
    const p = await this.get<B>(id);
    if (!p) throw new Error(`nothing confirmed for ${id}`);
    if (p.state === 'sent') return { pending: p };
    p.state = 'sending';
    p.attempts += 1;
    await this.kv.set(this.key(id), JSON.stringify(p));
    try {
      const r = await run(p.body, p.idempotencyKey);
      p.state = 'sent';
      p.resultId = r.id;
      p.reason = undefined;
      await this.kv.set(this.key(id), JSON.stringify(p));
      return { pending: p, result: r };
    } catch (e) {
      p.state = 'failed';
      p.reason = e instanceof NetworkError ? 'offline' : e instanceof ApiError ? e.code : 'error';
      await this.kv.set(this.key(id), JSON.stringify(p));
      return { pending: p, error: e };
    }
  }

  async clear(id: string) { if (this.owner && this.owner.userId) await this.kv.remove(this.key(id)); }

  /** Старые записи формата `outbox:<id>` (раунд 1, без владельца) — удалить, не восстанавливая. */
  static async dropLegacy(kv: KV, ids: string[]) { for (const id of ids) await kv.remove(`outbox:${id}`); }
}
