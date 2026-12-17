/// <reference types="node" />
// Этап 19 (#27): сквозной путь «заявка → выбор → переписка → события» через РЕАЛЬНЫЙ FastAPI в трёх независимых
// сессиях (райдер, выбранный механик, третий аккаунт — другой механик). Тот же код клиента (src/core), что и приложение.
// Потеря сети и явный повтор без дубля, «перезапуск» (новые сессии и курсоры), выключенные уведомления
// не влияют на SOS, SOS без сети не отправляется и сам не повторяется (K6). Это не нативная сборка.
//
//   npm run e2e:chat -- http://127.0.0.1:8000 ../docs/stage-19/E2E_CHAT.md
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

import { Api, ApiError, type FetchLike } from '../src/core/api';
import { ChatDrafts, mergeThread, notificationHref, notificationText, recoverPending, sendChatMessage } from '../src/core/chat';
import { MemoryKV, Outbox } from '../src/core/outbox';
import type { SosIn } from '../src/core/types';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8000';
const OUT = process.argv[3] ?? 'E2E_CHAT.md';
const RIDER = '+447700900001';
const MECH = '+447700900011';
const THIRD = '+447700900012';
const rows: string[] = [];
let fails = 0;
const check = (name: string, ok: boolean, info = '') => {
  if (!ok) fails += 1;
  rows.push(`| ${ok ? 'PASS' : 'FAIL'} | ${name} | ${info.replace(/\|/g, '/')} |`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`);
};

async function session(phone: string, fetchImpl?: FetchLike) {
  const api = new Api({ baseUrl: BASE, fetch: fetchImpl });
  const c = await api.requestCode(phone);
  const t = await api.verify(phone, c.test_code as string);
  api.token = t.access_token;
  return { api, token: t.access_token, account: t.account_id };
}
const err = (p: Promise<unknown>) => p.then(() => null, (e) => e as ApiError);

async function main() {
  const started = new Date().toISOString();
  const h = await new Api({ baseUrl: BASE }).health();
  check('API и БД доступны', h.status === 'ok' && h.migration === '0004', `миграция ${h.migration}`);
  const rider = await session(RIDER);
  const mech = await session(MECH);
  const third = await session(THIRD);
  const cur = { r: (await rider.api.notifications(undefined, 1)).cursor, m: (await mech.api.notifications(undefined, 1)).cursor,
    t: (await third.api.notifications(undefined, 1)).cursor };

  // заявка → два предложения → выбор
  const veh = (await rider.api.vehicles())[0];
  const body: SosIn = { vehicle_id: veh?.id ?? null, problem: 'chain', description: 'Слетела цепь (e2e чат)',
    landmark: 'Тестовая точка', point: { lat: 43.238, lon: 76.945 }, services: ['mobile'], radius_km: 30 };
  const sos = await rider.api.createSos(body, randomUUID());
  const s = sos.services[0];
  const o = await mech.api.offer(s.id, 900000, 20, randomUUID(), 'Буду через 20 минут');
  await third.api.offer(s.id, 1100000, 35, randomUUID(), 'Могу через 35 минут');
  const picked = await rider.api.pick(s.id, o.id, randomUUID());
  const dealId = picked.services[0].assignment?.deal_id as string;
  check('заявка → выбор исполнителя → сделка', !!dealId, `${sos.number}, сделка ${dealId.slice(0, 8)}…`);

  // переписка открыта обоим участникам
  const cr = await rider.api.dealConversation(dealId);
  const cm = (await mech.api.conversations()).find((c) => c.id === cr.id);
  check('переписка по сделке у райдера и механика (один диалог)', !!cm && cr.my_role === 'requester' && cm.my_role === 'executor',
    `диалог ${cr.id.slice(0, 8)}…; собеседник райдера: ${cr.participants.map((p) => p.name).join(', ')}`);

  // третий аккаунт: ни список, ни прямой запрос по известному ID
  const tList = await third.api.conversations();
  const tGet = await err(third.api.conversation(cr.id));
  const tMsgs = await err(third.api.messages(cr.id));
  const tSend = await err(third.api.sendMessage(cr.id, randomUUID(), 'чужое'));
  const tRead = await err(third.api.readConversation(cr.id, 1));
  const tDeal = await err(third.api.dealConversation(dealId));
  check('третьему аккаунту переписка недоступна (список и прямые запросы по ID → 404)',
    !tList.some((c) => c.id === cr.id) && [tGet, tMsgs, tSend, tRead, tDeal].every((e) => e instanceof ApiError && e.status === 404),
    'список, диалог, сообщения, отправка, прочтение, диалог сделки');

  // сообщения: порядок, двусторонне
  const rDrafts = new ChatDrafts(new MemoryKV(), { userId: rider.account, apiUrl: BASE });
  const mDrafts = new ChatDrafts(new MemoryKV(), { userId: mech.account, apiUrl: BASE });
  await sendChatMessage(rider.api, rDrafts, cr.id, randomUUID(), 'Стою у заправки, цепь слетела');
  await sendChatMessage(mech.api, mDrafts, cr.id, randomUUID(), 'Выезжаю, буду через 20 минут');
  await sendChatMessage(rider.api, rDrafts, cr.id, randomUUID(), 'Жду');
  const seen = await mech.api.messages(cr.id);
  check('порядок сообщений одинаков у обоих', JSON.stringify(seen.map((m) => m.text)) === JSON.stringify((await rider.api.messages(cr.id)).map((m) => m.text))
    && seen.map((m) => m.text).join(' / ') === 'Стою у заправки, цепь слетела / Выезжаю, буду через 20 минут / Жду', seen.map((m) => m.text).join(' / '));

  // потеря сети: «Не отправлено», без автоповтора; явный повтор — без дубля (в т. ч. когда ответ потерян)
  let mode: 'down' | 'lose' | 'up' = 'down';
  let posts = 0;
  const flaky: FetchLike = async (u, i) => {
    if (mode === 'down') throw new TypeError('Network request failed');
    const r = await (globalThis.fetch as unknown as FetchLike)(u, i);
    if (i.method === 'POST') posts += 1;
    if (mode === 'lose') { mode = 'up'; throw new TypeError('connection reset'); }
    return r;
  };
  const riderFlaky = new Api({ baseUrl: BASE, token: rider.token, fetch: flaky });
  const cmid = randomUUID();
  const f1 = await sendChatMessage(riderFlaky, rDrafts, cr.id, cmid, 'Я перешёл к кафе через дорогу');
  const pend = await rDrafts.list(cr.id);
  await new Promise((r) => setTimeout(r, 1500));
  const n0 = (await rider.api.messages(cr.id)).length;
  check('нет сети: сообщение «Не отправлено», на сервере его нет, само не уходит',
    !f1.ok && pend[0]?.state === 'failed' && pend[0]?.reason === 'offline' && n0 === 4 - 1 && posts === 0, `в переписке ${n0}`);
  mode = 'lose';
  const f2 = await sendChatMessage(riderFlaky, rDrafts, cr.id, cmid, 'Я перешёл к кафе через дорогу');
  const f3 = await sendChatMessage(riderFlaky, rDrafts, cr.id, cmid, 'Я перешёл к кафе через дорогу');
  const after = await rider.api.messages(cr.id);
  check('явный «Повторить» (ответ первого повтора потерян, затем ещё раз) → одно сообщение, без дубля',
    !f2.ok && f3.ok && after.filter((m) => m.client_msg_id === cmid).length === 1 && posts === 2
      && (await rDrafts.list(cr.id)).length === 0, `POST дошли ${posts}, повтор вернул сообщение id ${f3.ok ? f3.message.id : '-'} (сервер ответил первым результатом по Idempotency-Key)`);
  check('после восстановления показывается серверное сообщение, черновик не дублирует',
    mergeThread(after, recoverPending(await rDrafts.list(cr.id))).filter((x) => x.text.startsWith('Я перешёл')).length === 1);

  // статусы SOS → уведомления второй стороне
  await mech.api.action(s.id, 'depart', randomUUID());
  await mech.api.action(s.id, 'arrive', randomUUID());
  // «перезапуск»: новые сессии (новые токены, пустые хранилища), дочитывание с сохранённых курсоров
  const rider2 = await session(RIDER);
  const mech2 = await session(MECH);
  const nr = await rider2.api.notifications(cur.r, 100);
  const nm = await mech2.api.notifications(cur.m, 100);
  const kr = nr.items.map((n) => `${n.kind}${n.data.status ? `:${n.data.status}` : ''}`);
  const km = nm.items.map((n) => `${n.kind}${n.data.status ? `:${n.data.status}` : ''}`);
  check('райдер после перезапуска: предложения, выезд, прибытие, сообщения механика',
    kr.filter((k) => k === 'offer').length === 2 && kr.includes('status:on_way') && kr.includes('status:arrived') && kr.includes('message'), kr.join(', '));
  check('механик после перезапуска: «вас выбрали» и сообщения райдера; своих статусов нет',
    km.includes('assigned') && km.filter((k) => k === 'message').length >= 3 && !km.includes('status:on_way'), km.join(', '));
  const arrived = nr.items.find((n) => n.data.status === 'arrived');
  const msgN = nm.items.find((n) => n.kind === 'message');
  check('переход из уведомления: к заявке (райдер) и к переписке (механик)',
    !!arrived && notificationHref(arrived) === `/rider/sos/${sos.id}` && !!msgN && notificationHref(msgN) === `/chat/${cr.id}`,
    `${arrived ? notificationText(arrived).title : '-'}; ${msgN ? notificationText(msgN).title : '-'}`);
  const st = (await rider2.api.sos(sos.id)).services[0].status;
  check('актуальный статус после перезапуска читается из API', st === 'arrived', st);

  // непрочитанные и отметки прочтения переживают «перезапуск»
  const cm2 = await mech2.api.conversation(cr.id);
  const read = await mech2.api.readConversation(cr.id, Math.max(...(await mech2.api.messages(cr.id)).map((m) => m.id)));
  const unreadMsgsAfter = (await mech2.api.conversations()).find((c) => c.id === cr.id)?.unread;
  check('непрочитанные у механика и отметка прочтения сохраняются на сервере (этот диалог)', cm2.unread >= 2 && read.unread === 0 && unreadMsgsAfter === 0,
    `было непрочитано ${cm2.unread}, после прочтения ${read.unread}`);
  const tn = await third.api.notifications(cur.t, 100);
  check('третий аккаунт: уведомлений о чужой сделке и её переписке нет',
    !tn.items.some((n) => ['message', 'status', 'assigned'].includes(n.kind)), tn.items.map((n) => n.kind).join(', ') || 'нет уведомлений');

  // уведомления выключены (клиент не опрашивает) — SOS и статусы работают через API; SOS без сети — K6
  const sos2 = await rider.api.createSos({ ...body, description: 'Вторая заявка при выключенных уведомлениях (e2e)' }, randomUUID());
  const o2 = await mech.api.offer(sos2.services[0].id, 800000, 15, randomUUID());
  const fresh = await rider.api.sos(sos2.id);
  check('уведомления выключены: заявка создаётся, предложение видно в заявке из API', fresh.services[0].status === 'offers'
    && (fresh.services[0].offers ?? []).some((x) => x.id === o2.id), `${sos2.number}: ${fresh.services[0].status}`);
  const box = new Outbox(new MemoryKV(), randomUUID, { userId: rider.account, apiUrl: BASE });
  const offline = new Api({ baseUrl: 'http://127.0.0.1:9', token: rider.token, timeoutMs: 1500 });
  const before = (await rider.api.mySos()).length;
  await box.confirm('sos-new', 'sos', body);
  const r = await box.send<SosIn, { id: string }>('sos-new', (b, k) => offline.createSos(b, k));
  await new Promise((res) => setTimeout(res, 1500));
  check('SOS без сети не отправлен и сам не повторяется (K6)', !r.result && r.pending.state === 'failed'
    && r.pending.reason === 'offline' && (await rider.api.mySos()).length === before, `заявок на сервере: ${before} → ${(await rider.api.mySos()).length}`);

  // QA #27 р.1: аккаунт с двумя ролями — механик как заказчик своей заявки; переход по роли получателя в заказе
  const own = await mech.api.createSos({ ...body, vehicle_id: null, description: 'Своя поломка механика (e2e)' }, randomUUID());
  const cOwn = (await mech.api.notifications(undefined, 1)).cursor;
  const oo = await third.api.offer(own.services[0].id, 950000, 25, randomUUID());
  const dOwn = (await mech.api.pick(own.services[0].id, oo.id, randomUUID())).services[0].assignment?.deal_id;
  await third.api.action(own.services[0].id, 'depart', randomUUID());
  const nOwn = (await mech.api.notifications(cOwn, 50)).items;
  const nEx = (await third.api.notifications(undefined, 50)).items.find((n) => n.kind === 'assigned' && n.data.deal_id === dOwn);
  check('две роли: заказчик своей заявки ведётся в заявку, исполнитель — в свой заказ (роль получателя с сервера)',
    nOwn.filter((n) => n.data.sos_id === own.id).every((n) => n.role === 'requester' && notificationHref(n) === `/rider/sos/${own.id}`)
      && nOwn.some((n) => n.kind === 'offer') && nOwn.some((n) => n.data.status === 'on_way')
      && !!nEx && nEx.role === 'executor' && notificationHref(nEx) === `/mechanic?deal=${dOwn}`,
    nOwn.map((n) => `${n.kind}:${n.role}`).join(', '));

  // QA #27 р.2: запрос стоимости — обе стороны из уведомления в диалог сделки (реальный формат API)
  const cQ = { r: (await rider.api.notifications(undefined, 1)).cursor, m: (await mech.api.notifications(undefined, 1)).cursor };
  const q = await rider.api.call<{ id: string; number?: string }>('POST', '/v1/quotes', { mechanic_id: mech.account, services: ['diagnostics'], comment: 'Стук в двигателе (e2e)' }, randomUUID());
  const qN = (await mech.api.notifications(cQ.m, 50)).items.find((n) => n.kind === 'deal' && n.data.event === 'quote_sent');
  await mech.api.call('POST', `/v1/quotes/${q.id}/price`, { price: 1500000 }, randomUUID());
  const qR = (await rider.api.notifications(cQ.r, 50)).items.find((n) => n.kind === 'deal' && n.data.event === 'quoted');
  const qConv = qN ? await mech.api.dealConversation(String(qN.data.deal_id)) : null;
  check('запрос стоимости: исполнитель и заказчик из уведомления попадают в диалог этой сделки',
    !!qN && !!qR && !!qConv && qN.role === 'executor' && qR.role === 'requester' && qN.data.deal_type === 'quote'
      && notificationHref(qN) === `/chat/${qConv.id}` && notificationHref(qR) === `/chat/${qConv.id}`,
    `${qN ? `${qN.kind}/${qN.data.event}/${qN.role} → ${notificationHref(qN)}` : '-'}; ${qR ? `${qR.data.event}/${qR.role} → ${notificationHref(qR)}` : '-'}`);

  // замена исполнителя: переписка только для чтения
  const rep = await err(rider.api.call('POST', `/v1/services/${s.id}/replace`, undefined, randomUUID()));
  const closed = await mech.api.conversation(cr.id);
  const sendClosed = await err(mech.api.sendMessage(cr.id, randomUUID(), 'после замены'));
  check('после замены исполнителя переписка закрыта для отправки, история доступна',
    rep === null && closed.open === false && sendClosed instanceof ApiError && sendClosed.code === 'conversation_closed'
      && (await mech.api.messages(cr.id)).length === 4, `open=${closed.open}`);

  const md = [
    '# Этап 19 — сквозной чат и уведомления через реальный FastAPI (ядро клиента, три сессии)', '',
    `Запуск: ${started} → ${new Date().toISOString()} (UTC). API: \`${BASE}\` (${h.db}; миграция ${h.migration}).`, '',
    'Тот же клиентский код (`mobile/src/core`: API-клиент, отправка сообщений, черновики, тексты и переходы уведомлений), что и приложение Expo. Три независимые сессии: райдер, выбранный механик, третий аккаунт (механик, предлагавший цену). Синтетические аккаунты. **Это не нативная сборка.**', '',
    `Заявка: **${sos.number}** · диалог \`${cr.id}\``, '',
    '| Итог | Проверка | Данные |', '|---|---|---|', ...rows, '', `Итого: ${rows.length - fails} / ${rows.length} PASS.`, '',
  ].join('\n');
  writeFileSync(OUT, md);
  console.log(`\n${rows.length - fails}/${rows.length} PASS → ${OUT}`);
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
