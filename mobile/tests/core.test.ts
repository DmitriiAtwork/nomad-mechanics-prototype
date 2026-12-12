/// <reference types="node" />
// Модульные проверки ядра клиента (Node, без React Native): ошибки API, сеть, отправки и идемпотентность.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

import { Api, ApiError, NetworkError, type FetchLike } from '../src/core/api';
import { defaultApiUrl, normalizeApiUrl } from '../src/core/config';
import { fmtMoney } from '../src/core/labels';
import { MemoryKV, Outbox } from '../src/core/outbox';

const ok = (status: number, body: unknown): Awaited<ReturnType<FetchLike>> =>
  ({ status, ok: status < 400, json: async () => body, headers: { get: () => null } });

test('ошибка сервера разбирается в {code, message, details}', async () => {
  const api = new Api({ baseUrl: 'http://x/', fetch: async () => ok(409, { code: 'invalid_transition', message: 'm', details: { status: 'assigned' } }) });
  await assert.rejects(api.sos('1'), (e: unknown) => e instanceof ApiError && e.code === 'invalid_transition' && e.status === 409);
});

test('нет сети → NetworkError, а не ответ сервера', async () => {
  const api = new Api({ baseUrl: 'http://x', fetch: async () => { throw new TypeError('Network request failed'); } });
  await assert.rejects(api.feed(), (e: unknown) => e instanceof NetworkError);
});

test('токен и Idempotency-Key уходят в заголовках', async () => {
  let seen: Record<string, string> = {};
  const api = new Api({ baseUrl: 'http://x', token: 'T', fetch: async (_u, i) => { seen = i.headers; return ok(201, { id: 's1' }); } });
  await api.createSos({ problem: 'chain', point: { lat: 1, lon: 2 }, services: ['mobile'] }, 'K1');
  assert.equal(seen.Authorization, 'Bearer T');
  assert.equal(seen['Idempotency-Key'], 'K1');
});

test('без сети: не отправлено, причина offline, ключ сохранён; повтор — тот же ключ; автоотправки нет', async () => {
  const kv = new MemoryKV();
  const box = new Outbox(kv, randomUUID);
  const keys: string[] = [];
  let net = false;
  const run = async (_b: unknown, key: string) => { keys.push(key); if (!net) throw new NetworkError(); return { id: 'SOS-1' }; };
  const p = await box.confirm('sos-new', 'sos', { problem: 'chain' });
  const r1 = await box.send('sos-new', run);
  assert.equal(r1.pending.state, 'failed');
  assert.equal(r1.pending.reason, 'offline');
  assert.equal(r1.result, undefined);
  // «перезапуск»: новый Outbox на том же хранилище видит НЕ отправленную заявку с тем же ключом
  const box2 = new Outbox(kv, randomUUID);
  const again = await box2.confirm('sos-new', 'sos', { problem: 'other' });
  assert.equal(again.idempotencyKey, p.idempotencyKey);
  assert.equal((await box2.get('sos-new'))?.state, 'failed');
  // связь появилась — пока пользователь не нажал, вызовов нет
  net = true;
  assert.equal(keys.length, 1);
  const r2 = await box2.send('sos-new', run);
  assert.equal(r2.pending.state, 'sent');
  assert.equal(r2.result?.id, 'SOS-1');
  assert.deepEqual(keys, [p.idempotencyKey, p.idempotencyKey]);
  // отправленное повторно не уходит
  const r3 = await box2.send('sos-new', run);
  assert.equal(r3.pending.state, 'sent');
  assert.equal(keys.length, 2);
});

test('ошибка сервера — причина = код ошибки', async () => {
  const box = new Outbox(new MemoryKV(), randomUUID);
  await box.confirm('x', 'offer', {});
  const r = await box.send('x', async () => { throw new ApiError(409, 'offer_exists', 'dup'); });
  assert.equal(r.pending.reason, 'offer_exists');
});

test('адрес API: по платформе и из конфигурации; проверка формата', () => {
  assert.equal(defaultApiUrl('android', undefined), 'http://10.0.2.2:8000');
  assert.equal(defaultApiUrl('ios', ''), 'http://127.0.0.1:8000');
  assert.equal(defaultApiUrl('android', 'http://192.168.1.20:8000'), 'http://192.168.1.20:8000');
  assert.equal(normalizeApiUrl(' http://192.168.1.20:8000/ '), 'http://192.168.1.20:8000');
  assert.equal(normalizeApiUrl('192.168.1.20'), null);
});

test('деньги из тиынов', () => {
  assert.equal(fmtMoney({ amount: 900000, currency: 'KZT' }), '9 000 ₸');
});

test('fetch по умолчанию вызывается без привязки к экземпляру (иначе «Illegal invocation» в браузере)', async () => {
  const orig = globalThis.fetch;
  let self: unknown = 'unset';
  globalThis.fetch = function (this: unknown) { self = this; return Promise.resolve(new Response('{"status":"ok"}', { status: 200 })); } as typeof fetch;
  try {
    await new Api({ baseUrl: 'http://x' }).health();
    assert.notEqual(self instanceof Api, true);
  } finally { globalThis.fetch = orig; }
});
