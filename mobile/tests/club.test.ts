/// <reference types="node" />
// #23 Бета-клуб: неотправленный текст и скриншоты, явный повтор без дублей, загруженное повторно не грузится,
// возврат сети ничего не публикует сам, черновик снимается по данным сервера.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Api, type FetchLike } from '../src/core/api';
import { ClubOutbox, mergeClub, normCode, sendClub, threadRoute } from '../src/core/club';
import { MemoryKV, type OutboxOwner } from '../src/core/outbox';
import type { ClubMessage } from '../src/core/types';

const A: OutboxOwner = { userId: 'rider-a', apiUrl: 'http://10.0.0.5:8000' };
const res = (status: number, body: unknown): Awaited<ReturnType<FetchLike>> =>
  ({ status, ok: status < 400, json: async () => body, headers: { get: () => null } });

/** Модель сервера клуба: файлы по содержимому, сообщения по client_msg_id. Сеть и ошибки управляются из теста. */
function server() {
  const files = new Map<string, string>();     // содержимое → id
  const msgs = new Map<string, ClubMessage>();
  const st = { net: true, failUploadOf: null as string | null, uploads: [] as string[], posts: 0, loseMsgResponse: false };
  const fetch: FetchLike = async (u, i) => {
    if (!st.net) throw new TypeError('Network request failed');
    if (u.endsWith('/v1/club/files')) {
      const data = new TextDecoder().decode(i.body as Uint8Array);
      if (st.failUploadOf === data) throw new TypeError('Network request failed');
      st.uploads.push(data);
      const prev = files.get(data);
      const id = prev ?? `f${files.size + 1}`;
      files.set(data, id);
      return res(201, { id, mime: i.headers['Content-Type'], bytes: data.length, url: `/v1/club/files/${id}`, replayed: !!prev });
    }
    const b = JSON.parse(i.body as string);
    st.posts++;
    const m = msgs.get(b.client_msg_id) ?? {
      id: msgs.size + 1, author_id: 'rider-a', author_name: 'Dana', author_badges: ['RIDER'], mine: true, client_msg_id: b.client_msg_id,
      kind: 'text', text: b.text, reply_to: b.reply_to, replies: 0, review: null, created_at: '2026-12-18T05:00:00Z',
      attachments: b.file_ids.map((id: string) => ({ id, mime: 'image/png', bytes: 1, url: `/v1/club/files/${id}` })),
    } as ClubMessage;
    msgs.set(b.client_msg_id, m);
    if (st.loseMsgResponse) throw new TypeError('Network request failed');
    return res(201, m);
  };
  return { st, msgs, api: new Api({ baseUrl: A.apiUrl, fetch, token: 't' }) };
}
const readFile = async (uri: string) => new TextEncoder().encode(uri);

test('скриншот 2 не загружен: видно что именно; повтор не грузит первый заново и даёт одно сообщение', async () => {
  const { st, msgs, api } = server();
  const box = new ClubOutbox(new MemoryKV(), A);
  const files = [{ uri: 'img-1', mime: 'image/png', name: 'a' }, { uri: 'img-2', mime: 'image/png', name: 'b' }];
  st.failUploadOf = 'img-2';
  const seen: string[] = [];
  const r1 = await sendClub(api, box, { client_msg_id: 'c-1', text: 'Плашка перекрывает SOS', reply_to: null, files }, readFile, (p) => seen.push(p.state));
  assert.equal(r1.ok, false);
  assert.equal(seen[0], 'sending');
  if (r1.ok) return;
  assert.deepEqual(r1.pending.step, { kind: 'upload', index: 2 });
  assert.equal(r1.pending.reason, 'offline');
  assert.equal(r1.pending.files[0].file_id, 'f1');
  assert.equal(msgs.size, 0, 'текст не опубликован');
  // возврат сети сам ничего не отправляет: черновик лежит
  st.failUploadOf = null;
  assert.equal((await box.list()).length, 1);
  assert.equal(st.posts, 0);
  // повтор по кнопке
  const r2 = await sendClub(api, box, r1.pending, readFile);
  assert.equal(r2.ok, true);
  assert.deepEqual(st.uploads, ['img-1', 'img-2'], 'первый скриншот повторно не загружался');
  assert.equal(msgs.size, 1);
  assert.deepEqual(msgs.get('c-1')?.attachments.map((a) => a.id), ['f1', 'f2']);
  assert.equal((await box.list()).length, 0);
});

test('ответ на публикацию потерян: повтор с тем же id — без дубля; черновик снимается по данным сервера', async () => {
  const { st, msgs, api } = server();
  const box = new ClubOutbox(new MemoryKV(), A);
  st.loseMsgResponse = true;
  const r1 = await sendClub(api, box, { client_msg_id: 'c-2', text: 'Только текст', reply_to: 7, files: [] }, readFile);
  assert.equal(r1.ok, false);
  if (r1.ok) return;
  assert.deepEqual(r1.pending.step, { kind: 'message' });
  assert.equal(msgs.size, 1, 'сервер принял');
  // лента показывает своё сообщение с тем же client_msg_id → черновик снимается без повторной отправки
  assert.equal(await box.dropAccepted([...msgs.values()]), true);
  assert.equal((await box.list()).length, 0);
  assert.equal(st.posts, 1);
  // а если бы пользователь нажал «Повторить» — то же сообщение
  st.loseMsgResponse = false;
  const r2 = await sendClub(api, box, { client_msg_id: 'c-2', text: 'Только текст', reply_to: 7, files: [] }, readFile);
  assert.ok(r2.ok && r2.message.id === 1 && msgs.size === 1);
});

test('нет сети совсем: «НЕ отправлено», после перезапуска «отправляется» → не подтверждено; черновики по аккаунту', async () => {
  const { st, api } = server();
  const kv = new MemoryKV();
  const box = new ClubOutbox(kv, A);
  st.net = false;
  const r = await sendClub(api, box, { client_msg_id: 'c-3', text: 'x', reply_to: null, files: [{ uri: 'i', mime: 'image/png', name: 'i' }] }, readFile);
  assert.ok(!r.ok && r.pending.step?.kind === 'upload' && r.pending.reason === 'offline');
  await box.put({ ...(await box.list())[0], client_msg_id: 'c-4', state: 'sending' });
  const rec = await box.recover();
  assert.deepEqual(rec.map((p) => [p.client_msg_id, p.state]), [['c-3', 'failed'], ['c-4', 'failed']]);
  assert.equal(rec[1].reason, 'offline');
  // другой аккаунт или другой адрес API черновиков не видит
  assert.equal((await new ClubOutbox(kv, { userId: 'mech-b', apiUrl: A.apiUrl }).list()).length, 0);
  assert.equal((await new ClubOutbox(kv, { userId: A.userId, apiUrl: 'http://other:8000' }).list()).length, 0);
});

test('утилиты: код приглашения, ссылка на обсуждение, лента без дублей', () => {
  assert.equal(normCode(' nmc-ab cd-2345 '), 'NMC-ABCD-2345');
  assert.deepEqual(threadRoute('nomad://club/thread/12?focus=15'), { root: 12, focus: 15 });
  assert.deepEqual(threadRoute('nomad://club/thread/12'), { root: 12, focus: null });
  assert.equal(threadRoute('https://evil/x'), null);
  const m = (id: number) => ({ id } as ClubMessage);
  assert.deepEqual(mergeClub([m(3), m(1)], [m(2), m(3)]).map((x) => x.id), [1, 2, 3]);
});
