/// <reference types="node" />
// Модульные проверки ядра клиента (Node, без React Native): ошибки API, сеть, отправки и идемпотентность.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

import { Api, ApiError, NetworkError, type FetchLike } from '../src/core/api';
import { defaultApiUrl, normalizeApiUrl } from '../src/core/config';
import { fmtMoney } from '../src/core/labels';
import { MemoryKV, NoOwnerError, Outbox, type OutboxOwner } from '../src/core/outbox';

const A: OutboxOwner = { userId: 'acc-rider-a', apiUrl: 'http://192.168.1.20:8000' };
const B: OutboxOwner = { userId: 'acc-mech-b', apiUrl: 'http://192.168.1.20:8000' };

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
  const box = new Outbox(kv, randomUUID, A);
  const keys: string[] = [];
  let net = false;
  const run = async (_b: unknown, key: string) => { keys.push(key); if (!net) throw new NetworkError(); return { id: 'SOS-1' }; };
  const p = await box.confirm('sos-new', 'sos', { problem: 'chain' });
  const r1 = await box.send('sos-new', run);
  assert.equal(r1.pending.state, 'failed');
  assert.equal(r1.pending.reason, 'offline');
  assert.equal(r1.result, undefined);
  // «перезапуск»: новый Outbox на том же хранилище видит НЕ отправленную заявку с тем же ключом
  const box2 = new Outbox(kv, randomUUID, A);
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
  const box = new Outbox(new MemoryKV(), randomUUID, A);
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

test('изоляция: черновик аккаунта A не виден аккаунту B на том же устройстве и не смешивается', async () => {
  const kv = new MemoryKV();
  const a = new Outbox(kv, randomUUID, A);
  const pa = await a.confirm('sos-new', 'sos', { problem: 'chain' });
  await a.send('sos-new', async () => { throw new NetworkError(); });
  const b = new Outbox(kv, randomUUID, B);
  assert.equal(await b.get('sos-new'), null);
  const pb = await b.confirm('sos-new', 'sos', { problem: 'flat' });
  assert.notEqual(pb.idempotencyKey, pa.idempotencyKey);
  assert.deepEqual(pb.owner, B);
  await b.clear('sos-new');
  // A вернулся: его черновик на месте, ручной повтор — с исходным ключом
  const a2 = new Outbox(kv, randomUUID, { ...A });
  const keys: string[] = [];
  const r = await a2.send('sos-new', async (_b, k) => { keys.push(k); return { id: 'S' }; });
  assert.equal(r.pending.state, 'sent');
  assert.deepEqual(keys, [pa.idempotencyKey]);
  assert.deepEqual((r.pending.body as { problem: string }).problem, 'chain');
});

test('изоляция: другой адрес API (тот же аккаунт) — черновик не виден; регистр и слэш адреса не важны', async () => {
  const kv = new MemoryKV();
  await new Outbox(kv, randomUUID, A).confirm('pick:s1', 'pick', { offer_id: 'o1' });
  assert.equal(await new Outbox(kv, randomUUID, { ...A, apiUrl: 'http://10.0.2.2:8000' }).get('pick:s1'), null);
  assert.ok(await new Outbox(kv, randomUUID, { ...A, apiUrl: 'HTTP://192.168.1.20:8000/' }).get('pick:s1'));
});

test('изоляция: без владельца ничего не читается и не подтверждается; старые записи без владельца не восстанавливаются', async () => {
  const kv = new MemoryKV();
  const legacy = { id: 'sos-new', kind: 'sos', body: { problem: 'chain' }, idempotencyKey: 'K-old', state: 'failed', confirmedAt: 'x', attempts: 1 };
  await kv.set('outbox:sos-new', JSON.stringify(legacy));
  const none = new Outbox(kv, randomUUID, null);
  assert.equal(await none.get('sos-new'), null);
  await assert.rejects(none.confirm('sos-new', 'sos', {}), NoOwnerError);
  const a = new Outbox(kv, randomUUID, A);
  assert.equal(await a.get('sos-new'), null);
  const p = await a.confirm('sos-new', 'sos', { problem: 'flat' });
  assert.notEqual(p.idempotencyKey, 'K-old');
  await Outbox.dropLegacy(kv, ['sos-new']);
  assert.equal(await kv.get('outbox:sos-new'), null);
  assert.ok(await a.get('sos-new'));
});

test('изоляция: запись под ключом A, но с чужим owner (подмена/повреждение) — не читается', async () => {
  const kv = new MemoryKV();
  const a = new Outbox(kv, randomUUID, A);
  await a.confirm('x', 'offer', {});
  const k = [...kv.m.keys()][0];
  const rec = JSON.parse(kv.m.get(k) as string);
  kv.m.set(k, JSON.stringify({ ...rec, owner: B }));
  assert.equal(await a.get('x'), null);
  kv.m.set(k, '{broken');
  assert.equal(await a.get('x'), null);
});

// --- явный выбор предложения (#19, QA раунд 2, P2) — фейковый сервер с идемпотентностью и назначением ---
import { confirmAndPick } from '../src/core/pick';
import type { Sos } from '../src/core/types';

function fakeServer() {
  const st = { assigned: null as null | string, keys: new Map<string, string>(), picks: [] as { offer: string; key: string }[] };
  const sos = (): Sos => ({
    id: 'SOS', number: 'SOS-1', requester_id: 'r', vehicle: null, problem: 'chain', description: '', landmark: '', created_at: '',
    point: { lat: 0, lon: 0 }, events: [],
    services: [{
      id: 'svc', sos_id: 'SOS', code: 'A', kind: 'mobile', status: st.assigned ? 'assigned' : 'offers', dest_service_id: null, radius_km: 30,
      created_at: '', cancelled_at: null, receive_blocked_reason: null, offers: [], history: [],
      assignment: st.assigned ? { id: 'as', executor_id: 'm', executor_name: `исполнитель ${st.assigned}`, offer_id: st.assigned, created_at: '', ended_at: null, end_reason: null, deal_id: null } : null,
    }],
  } as unknown as Sos);
  const apply = (offer: string, key: string) => {
    st.picks.push({ offer, key });
    if (st.keys.has(key)) return sos();               // идемпотентный повтор
    if (st.assigned) throw new ApiError(409, 'invalid_transition', 'already assigned');
    st.assigned = offer; st.keys.set(key, offer); return sos();
  };
  return { st, sos, apply };
}

test('выбор: повтор ТОГО ЖЕ предложения после сбоя — прежний ключ, одно назначение', async () => {
  const srv = fakeServer(); const box = new Outbox(new MemoryKV(), randomUUID, A);
  let net = false;
  const api = { sos: async () => srv.sos(), pick: async (_s: string, o: string, k: string) => { if (!net) throw new NetworkError(); return srv.apply(o, k); } };
  const r1 = await confirmAndPick(box, api, 'SOS', 'svc', 'A');
  assert.equal(r1.kind, 'failed');
  const k1 = r1.kind === 'failed' ? r1.pending?.idempotencyKey : '';
  net = true;
  const r2 = await confirmAndPick(box, api, 'SOS', 'svc', 'A');
  assert.equal(r2.kind, 'picked');
  assert.deepEqual(srv.st.picks, [{ offer: 'A', key: k1 }]);
  assert.equal(srv.st.assigned, 'A');
});

test('выбор: запрос A НЕ дошёл → подтверждение B отправляет B с новым ключом, A не уходит', async () => {
  const srv = fakeServer(); const box = new Outbox(new MemoryKV(), randomUUID, A);
  let net = false;
  const api = { sos: async () => srv.sos(), pick: async (_s: string, o: string, k: string) => { if (!net) throw new NetworkError(); return srv.apply(o, k); } };
  const r1 = await confirmAndPick(box, api, 'SOS', 'svc', 'A');
  const kA = r1.kind === 'failed' ? r1.pending?.idempotencyKey : '';
  net = true;
  const r2 = await confirmAndPick(box, api, 'SOS', 'svc', 'B');
  assert.equal(r2.kind, 'picked');
  assert.equal(srv.st.picks.length, 1);
  assert.equal(srv.st.picks[0].offer, 'B');
  assert.notEqual(srv.st.picks[0].key, kA);
  assert.equal(srv.st.assigned, 'B');
  assert.equal(await box.get('pick:svc'), null);
});

test('выбор: A назначен, но ответ потерян → подтверждение B ничего не отправляет и показывает действующее назначение A', async () => {
  const srv = fakeServer(); const box = new Outbox(new MemoryKV(), randomUUID, A);
  let lose = true;
  const api = { sos: async () => srv.sos(), pick: async (_s: string, o: string, k: string) => { const r = srv.apply(o, k); if (lose) throw new NetworkError(); return r; } };
  const r1 = await confirmAndPick(box, api, 'SOS', 'svc', 'A');
  assert.equal(r1.kind, 'failed');
  lose = false;
  const r2 = await confirmAndPick(box, api, 'SOS', 'svc', 'B');
  assert.equal(r2.kind, 'already_assigned');
  if (r2.kind === 'already_assigned') { assert.equal(r2.offerId, 'A'); assert.equal(r2.executor, 'исполнитель A'); }
  assert.deepEqual(srv.st.picks.map((x) => x.offer), ['A']);   // B не отправлялся
  assert.equal(await box.get('pick:svc'), null);
});

test('выбор: сверка невозможна (нет связи) → ничего не отправляется, прежний черновик A сохраняется; автоотправки нет', async () => {
  const srv = fakeServer(); const box = new Outbox(new MemoryKV(), randomUUID, A);
  const api = { sos: async (): Promise<Sos> => { throw new NetworkError(); }, pick: async (): Promise<Sos> => { throw new NetworkError(); } };
  const r1 = await confirmAndPick(box, api, 'SOS', 'svc', 'A');
  const kA = r1.kind === 'failed' ? r1.pending?.idempotencyKey : '';
  const calls: string[] = [];
  const api2 = { sos: async (): Promise<Sos> => { calls.push('sos'); throw new NetworkError(); }, pick: async (_s: string, o: string): Promise<Sos> => { calls.push(`pick ${o}`); return srv.sos(); } };
  const r2 = await confirmAndPick(box, api2, 'SOS', 'svc', 'B');
  assert.equal(r2.kind, 'failed');
  if (r2.kind === 'failed') assert.equal(r2.reconciled, false);
  assert.deepEqual(calls, ['sos']);
  const p = await box.get<{ offer_id: string }>('pick:svc');
  assert.equal(p?.body.offer_id, 'A'); assert.equal(p?.idempotencyKey, kA);
});

test('выбор: черновик выбора другого аккаунта не влияет (граница аккаунта сохранена)', async () => {
  const srv = fakeServer(); const kv = new MemoryKV();
  const api = { sos: async () => srv.sos(), pick: async (_s: string, o: string, k: string) => srv.apply(o, k) };
  await new Outbox(kv, randomUUID, B).confirm('pick:svc', 'pick', { offer_id: 'A' });
  const r = await confirmAndPick(new Outbox(kv, randomUUID, A), api, 'SOS', 'svc', 'B');
  assert.equal(r.kind, 'picked');
  assert.deepEqual(srv.st.picks.map((x) => x.offer), ['B']);
});
