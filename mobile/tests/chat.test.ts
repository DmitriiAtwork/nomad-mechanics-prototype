/// <reference types="node" />
// Этап 19 (#27): отправка сообщений без дублей и без автоповтора, склейка переписки, черновики по аккаунту,
// тексты и переходы уведомлений.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Api, type FetchLike } from '../src/core/api';
import {
  appendMessages, ChatDrafts, mergeThread, notificationHref, notificationText, recoverPending, sendChatMessage,
} from '../src/core/chat';
import { MemoryKV, type OutboxOwner } from '../src/core/outbox';
import type { AppNotification, ChatMessage } from '../src/core/types';

const A: OutboxOwner = { userId: 'rider-a', apiUrl: 'http://10.0.0.5:8000' };
const B: OutboxOwner = { userId: 'mech-b', apiUrl: 'http://10.0.0.5:8000' };
const res = (status: number, body: unknown): Awaited<ReturnType<FetchLike>> =>
  ({ status, ok: status < 400, json: async () => body, headers: { get: () => null } });
const msg = (id: number, text: string, mine = true, cid = `c${id}`): ChatMessage =>
  ({ id, conversation_id: 'conv', author_id: mine ? 'rider-a' : 'mech-b', mine, client_msg_id: cid, text, attachments: [], created_at: '2026-12-16T10:00:00Z' });

/** Модель сервера: client_msg_id уникален — повтор возвращает то же сообщение. */
function server() {
  const store = new Map<string, ChatMessage>();
  let net = true;
  let loseResponse = false;
  const calls: { key: string | undefined; body: { client_msg_id: string; text: string } }[] = [];
  const fetch: FetchLike = async (_u, i) => {
    if (!net) throw new TypeError('Network request failed');
    const body = JSON.parse(i.body as string);
    calls.push({ key: i.headers['Idempotency-Key'], body });
    const prev = store.get(body.client_msg_id);
    const m = prev ? { ...prev, replayed: true } : msg(store.size + 1, body.text, true, body.client_msg_id);
    if (!prev) store.set(body.client_msg_id, m);
    if (loseResponse) { loseResponse = false; throw new TypeError('connection reset'); }   // запрос дошёл, ответ потерян
    return res(prev ? 200 : 201, m);
  };
  return { store, calls, fetch, setNet: (v: boolean) => { net = v; }, loseNext: () => { loseResponse = true; } };
}

test('без сети: «Не отправлено», автоповтора нет; «Повторить» — тот же client_msg_id и ключ, без дубля', async () => {
  const s = server();
  const api = new Api({ baseUrl: 'http://x', fetch: s.fetch });
  const d = new ChatDrafts(new MemoryKV(), A);
  s.setNet(false);
  const r1 = await sendChatMessage(api, d, 'conv', 'cmid-1', 'Стою у заправки');
  assert.equal(r1.ok, false);
  assert.deepEqual((await d.list('conv')).map((p) => [p.state, p.reason]), [['failed', 'offline']]);
  s.setNet(true);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(s.calls.length, 0);                      // связь вернулась — само ничего не ушло
  s.loseNext();                                          // повтор дошёл, но ответ потерян
  const r2 = await sendChatMessage(api, d, 'conv', 'cmid-1', 'Стою у заправки');
  assert.equal(r2.ok, false);
  const r3 = await sendChatMessage(api, d, 'conv', 'cmid-1', 'Стою у заправки');   // ещё один явный повтор
  assert.ok(r3.ok && r3.message.replayed);
  assert.equal(s.store.size, 1);                         // на сервере одно сообщение
  assert.deepEqual(s.calls.map((c) => [c.key, c.body.client_msg_id]), [['cmid-1', 'cmid-1'], ['cmid-1', 'cmid-1']]);
  assert.deepEqual(await d.list('conv'), []);           // черновик снят после подтверждения
});

test('перезапуск: «отправляется» без ответа становится «не подтверждено»; черновики другого аккаунта не видны', async () => {
  const kv = new MemoryKV();
  const a = new ChatDrafts(kv, A);
  await a.put('conv', { client_msg_id: 'x', text: 'привет', state: 'sending', at: 't', owner: A });
  assert.deepEqual(recoverPending(await a.list('conv')).map((p) => [p.state, p.reason]), [['failed', 'interrupted']]);
  assert.deepEqual(await new ChatDrafts(kv, B).list('conv'), []);
  assert.deepEqual(await new ChatDrafts(kv, { ...A, apiUrl: 'http://other:8000' }).list('conv'), []);
  assert.deepEqual(await new ChatDrafts(kv, null).list('conv'), []);
});

test('склейка: порядок по id, без повторов; принятое сервером не дублируется черновиком', () => {
  const cur = [msg(1, 'a'), msg(3, 'c', false)];
  const all = appendMessages(cur, [msg(3, 'c', false), msg(2, 'b'), msg(4, 'd', true, 'p1')]);
  assert.deepEqual(all.map((m) => m.id), [1, 2, 3, 4]);
  const t = mergeThread(all, [
    { client_msg_id: 'p1', text: 'd', state: 'failed', at: 't', owner: A },   // уже на сервере (id 4)
    { client_msg_id: 'p2', text: 'e', state: 'failed', reason: 'offline', at: 't', owner: A },
  ]);
  assert.deepEqual(t.map((x) => [x.text, !!x.pending]), [['a', false], ['b', false], ['c', false], ['d', false], ['e', true]]);
});

test('уведомления: текст и переход к переписке или заявке — по роли получателя в заказе, а не по выбранной роли', () => {
  const n = (kind: AppNotification['kind'], data: AppNotification['data'], role?: AppNotification['role'], conv?: string): AppNotification =>
    ({ id: 1, kind, data, created_at: 't', read_at: null, role, conversation_id: conv ?? null });
  assert.equal(notificationHref(n('message', { conversation_id: 'c1', preview: 'Еду' }, 'executor')), '/chat/c1');
  assert.equal(notificationText(n('message', { author_name: 'Аскар', preview: 'Еду' })).body, 'Еду');
  // QA #27 р.1: аккаунт RIDER+MECHANIC — заказчик своей заявки ведётся в заявку при любой выбранной роли
  assert.equal(notificationHref(n('offer', { sos_id: 's1' }, 'requester')), '/rider/sos/s1');
  assert.equal(notificationHref(n('status', { sos_id: 's1', status: 'arrived', deal_id: 'd1' }, 'requester')), '/rider/sos/s1');
  // тот же аккаунт как исполнитель — в свой заказ
  assert.equal(notificationHref(n('assigned', { sos_id: 's2', deal_id: 'd2' }, 'executor')), '/mechanic?deal=d2');
  assert.equal(notificationHref(n('status', { sos_id: 's2', status: 'cancelled', deal_id: 'd2' }, 'executor')), '/mechanic?deal=d2');
  assert.equal(notificationHref(n('unassigned', { sos_id: 's2', reason: 'replaced' }, 'executor')), '/mechanic');
  // ранее сохранённые без role: по виду, иначе — к списку уведомлений (не угадываем по выбранной роли)
  assert.equal(notificationHref(n('offer', { sos_id: 's1' })), '/rider/sos/s1');
  assert.equal(notificationHref(n('assigned', { sos_id: 's2', deal_id: 'd2' })), '/mechanic?deal=d2');
  assert.equal(notificationHref(n('status', { sos_id: 's1', status: 'arrived' })), '/notifications');
  assert.equal(notificationHref(n('deal', { deal_type: 'quote', event: 'quoted' }, 'requester', 'c9')), '/chat/c9');
  // QA #27 р.2: реальный формат API для нового запроса стоимости у исполнителя (role=executor, deal_id есть)
  const quoteSent: AppNotification = { id: 7, kind: 'deal', created_at: '2026-12-17T08:30:00Z', read_at: null, role: 'executor',
    conversation_id: 'c42', data: { deal_id: 'd42', deal_type: 'quote', status: 'sent', event: 'quote_sent' } };
  assert.equal(notificationHref(quoteSent), '/chat/c42');
  assert.equal(notificationHref({ ...quoteSent, data: { ...quoteSent.data, event: 'quoted', status: 'quoted' }, role: 'requester' }), '/chat/c42');
  // сохранённое ранее: без role и без conversation_id в корне, диалог только в data — тоже переписка, иначе список чатов
  assert.equal(notificationHref({ ...quoteSent, role: undefined, conversation_id: undefined, data: { ...quoteSent.data, conversation_id: 'c42' } }), '/chat/c42');
  assert.equal(notificationHref({ ...quoteSent, role: undefined, conversation_id: null }), '/chat');
  assert.equal(notificationText(n('status', { sos_number: 'SOS-12', status: 'arrived', service_kind: 'mobile' })).title, 'SOS-12: На месте');
  assert.match(notificationText(n('unassigned', { sos_number: 'SOS-12', reason: 'replaced' })).body, /другого/);
  assert.match(notificationText(n('deal', { deal_type: 'quote', event: 'quote_sent', status: 'sent' })).body, /Новый запрос/);
  assert.equal(notificationText(n('deal', { deal_type: 'quote', event: 'quoted', status: 'quoted' })).body, 'Статус: Цена названа');
});

test('Android после обрыва: первый запрос «завис» без ответа → «не подтверждено» за 8 с, без автоповтора; «Повторить» — одно сообщение', async () => {
  // модель «мёртвого» соединения из пула: fetch не отвечает и не реагирует на отмену; в одном случае запрос до сервера
  // не дошёл, в другом — дошёл, но ответ потерян. Ожидание сокращено таймером теста (CHAT_SEND_TIMEOUT_MS = 8000).
  const { CHAT_SEND_TIMEOUT_MS } = await import('../src/core/api');
  assert.equal(CHAT_SEND_TIMEOUT_MS, 8000);
  for (const reached of [false, true]) {
    const store = new Map<string, ChatMessage>();
    let posts = 0;
    let hang = true;
    const fetch: FetchLike = async (_u, i) => {
      posts += 1;
      const body = JSON.parse(i.body as string);
      const make = () => { const prev = store.get(body.client_msg_id); const m = prev ?? msg(store.size + 1, body.text, true, body.client_msg_id); store.set(body.client_msg_id, m); return m; };
      if (hang) { hang = false; if (reached) make(); return new Promise(() => {}); }   // ни ответа, ни ошибки
      return res(201, make());
    };
    const api = new Api({ baseUrl: 'http://x', fetch });
    (api as unknown as { call: Api['call'] }).call = ((orig) => (m: string, p: string, b?: unknown, k?: string) =>
      orig.call(api, m, p, b, k, { timeoutMs: 60 }))(Api.prototype.call) as Api['call'];
    const d = new ChatDrafts(new MemoryKV(), A);
    const seen: string[] = [];
    const t0 = Date.now();
    const r1 = await sendChatMessage(api, d, 'conv', 'cm-hang', 'Перешёл к кафе', undefined, (p) => seen.push(p.state));
    assert.deepEqual(seen, ['sending']);                                   // «Отправляется…» сразу
    assert.equal(r1.ok, false);
    assert.ok(Date.now() - t0 < 1000);
    assert.deepEqual((await d.list('conv')).map((p) => [p.state, p.reason]), [['failed', 'timeout']]);
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(posts, 1);                                                // само не повторилось
    const r2 = await sendChatMessage(api, d, 'conv', 'cm-hang', 'Перешёл к кафе');
    assert.ok(r2.ok, `reached=${reached}`);
    assert.equal(store.size, 1);                                           // одно сообщение в обоих случаях
    assert.deepEqual(await d.list('conv'), []);
  }
});
