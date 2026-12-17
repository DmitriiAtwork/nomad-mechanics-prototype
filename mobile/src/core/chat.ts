// Чат по сделке и уведомления (этап 19, #27) — чистая логика, проверяется в Node (tests/chat.test.ts).
//
// Отправка сообщения (то же правило, что у SOS-команд, R-OFFLINE):
// • текст сначала сохраняется локально как «отправляется» с client_msg_id (UUID) — он же Idempotency-Key;
// • без связи сообщение помечается «Не отправлено» и НЕ отправляется само — только кнопкой «Повторить»;
// • повтор идёт с тем же client_msg_id → сервер возвращает первое сообщение, дубля нет (даже если первый ответ потерялся);
// • черновики принадлежат паре «аккаунт + адрес API» (как Outbox), чужие не читаются.
import { ApiError, NetworkError, type Api } from './api';
import { KIND_RU, STATUS_RU } from './labels';
import { sameOwner, type KV, type OutboxOwner } from './outbox';
import type { AppNotification, ChatMessage, Conversation, ServiceStatus } from './types';

export type PendingMessage = {
  client_msg_id: string; text: string; state: 'sending' | 'failed'; reason?: string; at: string; owner: OutboxOwner;
};

const canon = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();

export class ChatDrafts {
  constructor(private kv: KV, readonly owner: OutboxOwner | null) {}

  private key(conv: string) {
    if (!this.owner?.userId) return null;
    return `chat:v1:${encodeURIComponent(canon(this.owner.apiUrl))}:${encodeURIComponent(this.owner.userId)}:${conv}`;
  }

  async list(conv: string): Promise<PendingMessage[]> {
    const k = this.key(conv);
    if (!k) return [];
    try {
      const arr = JSON.parse((await this.kv.get(k)) || '[]') as PendingMessage[];
      return arr.filter((p) => sameOwner(p.owner, this.owner));
    } catch { return []; }
  }

  private async save(conv: string, arr: PendingMessage[]) {
    const k = this.key(conv);
    if (!k) return;
    if (arr.length) await this.kv.set(k, JSON.stringify(arr)); else await this.kv.remove(k);
  }

  async put(conv: string, p: PendingMessage) {
    const arr = (await this.list(conv)).filter((x) => x.client_msg_id !== p.client_msg_id);
    await this.save(conv, [...arr, p]);
  }

  async drop(conv: string, clientMsgId: string) {
    await this.save(conv, (await this.list(conv)).filter((x) => x.client_msg_id !== clientMsgId));
  }
}

export type SendResult = { ok: true; message: ChatMessage } | { ok: false; pending: PendingMessage; error: unknown };

/** Отправка по явному действию (кнопка «Отправить» или «Повторить»). Без автоповтора. */
export async function sendChatMessage(api: Api, drafts: ChatDrafts, conv: string, clientMsgId: string, text: string,
  now = () => new Date().toISOString(), onSending?: (p: PendingMessage) => void): Promise<SendResult> {
  if (!drafts.owner) throw new Error('chat: no signed-in account');
  const p: PendingMessage = { client_msg_id: clientMsgId, text, state: 'sending', at: now(), owner: drafts.owner };
  await drafts.put(conv, p);
  onSending?.(p);   // экран сразу показывает «Отправляется…» и прячет кнопки — нажатие не теряется молча
  try {
    const m = await api.sendMessage(conv, clientMsgId, text);
    await drafts.drop(conv, clientMsgId);
    return { ok: true, message: m };
  } catch (e) {
    const reason = e instanceof NetworkError ? (e.timedOut ? 'timeout' : 'offline') : e instanceof ApiError ? e.code : 'error';
    const failed: PendingMessage = { ...p, state: 'failed', reason };
    await drafts.put(conv, failed);
    return { ok: false, pending: failed, error: e };
  }
}

/** После перезапуска «отправляется» без ответа = не подтверждено сервером → «Не отправлено» (повтор только вручную). */
export function recoverPending(list: PendingMessage[]): PendingMessage[] {
  return list.map((p) => (p.state === 'sending' ? { ...p, state: 'failed', reason: p.reason ?? 'interrupted' } : p));
}

export type ThreadItem = { key: string; text: string; mine: boolean; at: string; id?: number; pending?: PendingMessage };

/** Сообщения сервера по порядку id + свои неподтверждённые (если сервер их уже принял — показываем серверные, без дубля). */
export function mergeThread(server: ChatMessage[], pending: PendingMessage[]): ThreadItem[] {
  const byId = new Map<number, ChatMessage>();
  for (const m of server) byId.set(m.id, m);
  const ordered = [...byId.values()].sort((a, b) => a.id - b.id);
  const known = new Set(ordered.filter((m) => m.mine).map((m) => m.client_msg_id));
  return [
    ...ordered.map((m) => ({ key: `m${m.id}`, text: m.text, mine: m.mine, at: m.created_at, id: m.id })),
    ...pending.filter((p) => !known.has(p.client_msg_id)).map((p) => ({ key: `p${p.client_msg_id}`, text: p.text, mine: true, at: p.at, pending: p })),
  ];
}

/** Склейка страниц: новые по курсору after добавляются, повторы по id отбрасываются. */
export function appendMessages(cur: ChatMessage[], more: ChatMessage[]): ChatMessage[] {
  const seen = new Set(cur.map((m) => m.id));
  return [...cur, ...more.filter((m) => !seen.has(m.id))].sort((a, b) => a.id - b.id);
}

export const PENDING_RU: Record<string, string> = {
  timeout: 'Сервер не ответил вовремя — сообщение могло и дойти. Нажмите «Повторить»: дубля не будет.',
  offline: 'Не отправлено: нет связи. Нажмите «Повторить», когда появится сеть.',
  interrupted: 'Не подтверждено сервером (приложение закрылось при отправке). Нажмите «Повторить» — дубля не будет.',
};

// ---------- уведомления ----------
const QUOTE_RU: Record<string, string> = { sent: 'Запрос отправлен', quoted: 'Цена названа', withdrawn: 'Запрос отозван' };
const st = (s: unknown) => STATUS_RU[s as ServiceStatus] ?? QUOTE_RU[String(s)] ?? String(s ?? '');

export function notificationText(n: AppNotification): { title: string; body: string } {
  const d = n.data;
  const sos = d.sos_number ? String(d.sos_number) : 'Заявка';
  const kind = d.service_kind ? KIND_RU[d.service_kind as keyof typeof KIND_RU] : '';
  switch (n.kind) {
    case 'message': return { title: `Сообщение · ${d.author_name ?? 'участник'}`, body: String(d.preview ?? '') };
    case 'offer': return { title: `${sos}: новое предложение`, body: `${kind}. Откройте заявку, чтобы сравнить и выбрать.` };
    case 'assigned': return { title: `${sos}: вас выбрали исполнителем`, body: 'Заказчик подтвердил ваше предложение. Откройте заказ и чат.' };
    case 'unassigned': return { title: `${sos}: заказ снят`, body: d.reason === 'cancelled' ? 'Заказчик отменил услугу.' : 'Заказчик выбрал другого исполнителя.' };
    case 'status': return { title: `${sos}: ${st(d.status)}`, body: kind ? `${kind} · статус обновлён` : 'Статус обновлён' };
    case 'deal': return {
      title: d.deal_type === 'quote' ? 'Запрос стоимости' : 'Заказ',
      body: d.event === 'quote_sent' ? 'Новый запрос стоимости — ответьте в чате или в заказах' : d.status ? `Статус: ${st(d.status)}` : 'Есть изменения',
    };
    default: return { title: 'Обновление', body: '' };
  }
}

/** Куда ведёт уведомление. Решает роль ПОЛУЧАТЕЛЯ в этой заявке или сделке (`n.role`, её считает сервер по данным
 * заказа), а не роль, выбранная сейчас в приложении: у аккаунта могут быть RIDER и MECHANIC одновременно (QA #27 р.1).
 * Для уведомлений без `role` (старый сервер) — по виду: предложение получает только заказчик, выбор/снятие — исполнитель. */
export function notificationHref(n: AppNotification): string {
  const d = n.data;
  const conv = n.conversation_id ?? (d.conversation_id as string | undefined);
  if (n.kind === 'message') return conv ? `/chat/${conv}` : '/chat';
  // запрос стоимости (kind=deal, deal_type=quote): ни в заявке райдера, ни в «Моих заказах» (там только SOS-сделки)
  // его нет — обе стороны ведём в диалог этой сделки (QA #27 р.2). conversation_id сервер добавляет при чтении.
  if (n.kind === 'deal' || d.deal_type === 'quote') return conv ? `/chat/${conv}` : '/chat';
  const role = n.role ?? (n.kind === 'offer' ? 'requester' : n.kind === 'assigned' || n.kind === 'unassigned' ? 'executor' : null);
  if (role === 'requester' && d.sos_id) return `/rider/sos/${d.sos_id}`;
  if (role === 'executor' && (d.sos_id || d.deal_id)) return d.deal_id && n.kind !== 'unassigned' ? `/mechanic?deal=${d.deal_id}` : '/mechanic';
  return '/notifications';
}

export function conversationTitle(c: Conversation): string {
  const who = c.participants.map((p) => p.name).join(', ') || 'Участник';
  return who;
}

export function conversationSub(c: Conversation): string {
  const d = c.deal;
  if (!d) return c.title ?? '';
  const what = d.deal_type === 'quote' ? 'Запрос стоимости' : `${d.sos_number ?? 'Заявка'} · ${d.service_kind ? KIND_RU[d.service_kind] : ''}`;
  return `${what} · ${st(d.status)}${c.open ? '' : ' · только чтение'}`;
}

// настройка «Уведомления в приложении» — на пару «аккаунт + адрес API»; по умолчанию включены
export const notifPrefKey = (o: OutboxOwner) => `notif:v1:${encodeURIComponent(canon(o.apiUrl))}:${encodeURIComponent(o.userId)}:enabled`;
export const notifCursorKey = (o: OutboxOwner) => `notif:v1:${encodeURIComponent(canon(o.apiUrl))}:${encodeURIComponent(o.userId)}:cursor`;
