/// <reference types="node" />
// #29: сквозной заказ через РЕАЛЬНЫЙ FastAPI тем же клиентским кодом, что и приложение (src/core), в независимых
// сессиях. (1) выездной механик: заявка → предложения → выбор → выезд → код A3 → прибытие → смета v1/v2 →
// согласование → заказ-наряд → работы → завершение → подтверждение → оценка → история; (2) «эвакуатор + мастерская»:
// правила доставки и приёма, отмена эвакуатора и повторный подбор, замена исполнителя; ошибочные переходы (409);
// смена ролей; отказ без сети (K6); запрос стоимости; регрессия карты и чата через API.
//   npm run e2e:order -- http://127.0.0.1:8000 ../docs/stage-19/E2E_ORDER.md
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

import { Api, ApiError } from '../src/core/api';
import { executorNext, riderOps, serviceHistory } from '../src/core/flow';
import { MemoryKV, Outbox } from '../src/core/outbox';
import type { Service, Sos, SosIn } from '../src/core/types';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8000';
const OUT = process.argv[3] ?? 'E2E_ORDER.md';
const P = { rider: '+447700900002', askar: '+447700900011', ruslan: '+447700900012', steppe: '+447700900013', alatau: '+447700900014', nurtow: '+447700900015' };
const rows: string[] = [];
let fails = 0;
const check = (name: string, ok: boolean, info = '') => {
  if (!ok) fails += 1;
  rows.push(`| ${ok ? 'PASS' : 'FAIL'} | ${name} | ${info.replace(/\|/g, '/')} |`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`);
};
const k = () => randomUUID();
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e instanceof ApiError ? e.code : 'network'));

async function session(phone: string) {
  const api = new Api({ baseUrl: BASE });
  const c = await api.requestCode(phone);
  const t = await api.verify(phone, c.test_code as string);
  api.token = t.access_token;
  return { api, id: t.account_id };
}
const svcOf = (s: Sos, kind: string) => s.services.filter((x) => x.kind === kind).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

async function main() {
  const started = new Date().toISOString();
  const h = await new Api({ baseUrl: BASE }).health();
  check('API и БД, миграция ≥ 0005', h.status === 'ok' && h.migration >= '0005', h.migration);
  const rider = await session(P.rider);       // Dana — райдер без роли механика
  const askar = await session(P.askar);       // выездной механик (+ роль райдера)
  const ruslan = await session(P.ruslan);
  const steppe = await session(P.steppe);     // мастерская
  const alatau = await session(P.alatau);     // эвакуатор
  const nurtow = await session(P.nurtow);
  const base: SosIn = { vehicle_id: null, problem: 'chain', description: 'e2e #29', landmark: 'Тестовая точка', point: { lat: 43.238, lon: 76.945 }, services: ['mobile'], radius_km: 30 };

  // ---------- 1. выездной механик: полный цикл ----------
  let sos = await rider.api.createSos(base, k());
  let s = sos.services[0];
  const oA = await askar.api.offer(s.id, 1_000_000, 20, k(), 'Буду через 20 минут');
  await ruslan.api.offer(s.id, 1_200_000, 30, k());
  sos = await rider.api.sos(sos.id);
  check('выездной: два предложения видны заказчику, автоназначения нет', sos.services[0].status === 'offers' && sos.services[0].offers?.filter((o) => o.status === 'active').length === 2);
  sos = await rider.api.pick(s.id, oA.id, k());
  s = sos.services[0];
  const deal = s.assignment?.deal_id as string;
  check('выездной: явный выбор → исполнитель и сделка', s.status === 'assigned' && !!deal, s.assignment?.executor_name);
  check('ошибочный переход: «Начать работы» до сметы → 409', await code(askar.api.action(s.id, 'start', k())) === 'invalid_transition');
  check('ошибочный переход: «Прибыл» до «Выехал» → 409', await code(askar.api.action(s.id, 'arrive', k())) === 'invalid_transition');
  check('чужой исполнитель не может менять статус → 404/403', ['not_found', 'forbidden', 'not_assigned'].includes(await code(ruslan.api.action(s.id, 'depart', k()))));
  await askar.api.action(s.id, 'depart', k());
  const hv = await rider.api.handover(deal);
  check('A3: код видит только заказчик', !!hv.code && (await askar.api.handover(deal)).code === null);
  check('A3: неверный код → отказ, верный → подтверждено; статус не меняется',
    await code(askar.api.confirmHandover(deal, hv.code === '000000' ? '111111' : '000000', k())) === 'handover_wrong_code'
    && !!(await askar.api.confirmHandover(deal, hv.code as string, k())).confirmed_at && (await rider.api.sos(sos.id)).services[0].status === 'on_way');
  await askar.api.action(s.id, 'arrive', k());
  check('исполнитель: после прибытия — смета, не работы', JSON.stringify(executorNext('mobile', 'arrived')) === JSON.stringify({ action: null, estimate: true, waitApproval: false }));
  await askar.api.sendEstimate(deal, [{ kind: 'work', title: 'Замена цепи', qty: 1, unit_price: 800_000 }], k());
  await askar.api.sendEstimate(deal, [{ kind: 'work', title: 'Замена цепи', qty: 1, unit_price: 800_000 }, { kind: 'part', title: 'Цепь 520', qty: 1, unit_price: 1_500_000 }], k());
  let d = await rider.api.deal(deal);
  check('смета: две версии, согласуется только последняя', d.estimates?.length === 2 && await code(rider.api.approveEstimate(deal, 1, k())) === 'estimate_outdated', `v2 = ${d.estimates?.[1].amount.amount}`);
  check('смета согласует только заказчик', ['requester_only', 'forbidden'].includes(await code(askar.api.approveEstimate(deal, 2, k()))));
  sos = await rider.api.sos(sos.id);
  check('райдер видит «Согласовать» для смета-статуса', riderOps(sos.services[0], sos.services, d).approve);
  d = await rider.api.approveEstimate(deal, 2, k());
  check('согласование → заказ-наряд по версии 2', !!d.work_order && d.work_order.base_version === 2, d.work_order?.number);
  check('после согласования замена исполнителя недоступна (правило)', !riderOps((await rider.api.sos(sos.id)).services[0], [], d).replace
    && await code(rider.api.replaceExecutor(s.id, k())) === 'invalid_transition');
  await askar.api.action(s.id, 'start', k());
  check('оценка до завершения → 409', await code(rider.api.rate(deal, 5, '', k())) === 'rating_not_allowed');
  await askar.api.action(s.id, 'complete', k());
  sos = await rider.api.confirmService(s.id, k());
  check('завершение и подтверждение заказчиком', sos.services[0].status === 'confirmed');
  d = await rider.api.rate(deal, 5, 'Быстро и аккуратно', k());
  const pub = await rider.api.mechanic(askar.id);
  check('оценка после подтверждения, повтор запрещён, рейтинг в карточке', d.rating?.stars === 5 && await code(rider.api.rate(deal, 4, '', k())) === 'rating_exists' && (pub.rating?.count ?? 0) >= 1, `★ ${pub.rating?.avg} · ${pub.rating?.count}`);
  const hist = serviceHistory(await rider.api.deals());
  check('история: подтверждённый заказ с заказ-нарядом сохраняется', hist.some((x) => x.id === deal), `${hist.length} записей`);

  // ---------- 2. эвакуатор + мастерская ----------
  let combo = await rider.api.createSos({ ...base, services: ['tow', 'workshop'], problem: 'no_start', description: 'Не заводится (e2e связка)' }, k());
  const ws = svcOf(combo, 'workshop'); let tow = svcOf(combo, 'tow');
  check('связка: эвакуатор ждёт выбора мастерской', tow.status === 'waiting' && ws.status === 'searching' && tow.dest_service_id === ws.id);
  check('эвакуатор не видит заявку до выбора мастерской', !(await alatau.api.feed()).some((f) => f.service_id === tow.id));
  const oW = await steppe.api.offer(ws.id, 900_000, 60, k());
  combo = await rider.api.pick(ws.id, oW.id, k());
  tow = svcOf(combo, 'tow');
  check('после выбора мастерской начинается поиск эвакуатора', tow.status === 'searching' && (await alatau.api.feed()).some((f) => f.service_id === tow.id));
  check('мастерская не принимает мотоцикл до доставки → 409', ['invalid_transition', 'receive_blocked', 'tow_not_delivered'].includes(await code(steppe.api.action(ws.id, 'receive', k()))));
  const oT1 = await alatau.api.offer(tow.id, 2_000_000, 25, k());
  combo = await rider.api.pick(tow.id, oT1.id, k());
  // отмена эвакуатора до погрузки и повторный подбор
  combo = await rider.api.cancelService(tow.id, k());
  const cancelled = combo.services.find((x) => x.id === tow.id) as Service;
  check('отмена эвакуатора до погрузки → «Найти другой эвакуатор»', !!cancelled.cancelled_at && riderOps(cancelled, combo.services).towAgain);
  combo = await rider.api.towAgain(combo.id, k());
  tow = svcOf(combo, 'tow');
  check('повторный подбор: новая услуга эвакуатора в ту же мастерскую', !tow.cancelled_at && tow.dest_service_id === ws.id && tow.status === 'searching');
  const oT2 = await nurtow.api.offer(tow.id, 1_800_000, 20, k());
  combo = await rider.api.pick(tow.id, oT2.id, k());
  await nurtow.api.action(tow.id, 'depart', k());
  await nurtow.api.action(tow.id, 'load', k());
  check('мастерскую нельзя отменить, пока эвакуатор везёт мотоцикл', riderOps(svcOf(await rider.api.sos(combo.id), 'workshop'), (await rider.api.sos(combo.id)).services).cancelBlocked === 'tow_en_route'
    && await code(rider.api.cancelService(ws.id, k())) !== 'ok');
  check('погруженный эвакуатор нельзя отменить', await code(rider.api.cancelService(tow.id, k())) !== 'ok');
  await nurtow.api.action(tow.id, 'deliver', k());
  combo = await rider.api.confirmService(tow.id, k());
  await steppe.api.action(ws.id, 'receive', k());
  const wsDeal = svcOf(await rider.api.sos(combo.id), 'workshop').assignment?.deal_id as string;
  await steppe.api.sendEstimate(wsDeal, [{ kind: 'work', title: 'Диагностика зажигания', qty: 1, unit_price: 500_000 }], k());
  await rider.api.approveEstimate(wsDeal, 1, k());
  await steppe.api.action(ws.id, 'start', k());
  await steppe.api.action(ws.id, 'complete', k());
  combo = await rider.api.confirmService(ws.id, k());
  check('связка: доставка → приём → смета → работы → подтверждение обеих услуг',
    svcOf(combo, 'tow').status === 'confirmed' && svcOf(combo, 'workshop').status === 'confirmed',
    combo.services.map((x) => `${x.kind}:${x.status}`).join(', '));

  // ---------- 3. замена исполнителя ----------
  let rep = await rider.api.createSos({ ...base, description: 'Замена исполнителя (e2e)' }, k());
  const rs = rep.services[0];
  rep = await rider.api.pick(rs.id, (await askar.api.offer(rs.id, 900_000, 15, k())).id, k());
  const oldDeal = rep.services[0].assignment?.deal_id as string;
  await askar.api.action(rs.id, 'depart', k());
  rep = await rider.api.replaceExecutor(rs.id, k());
  const conv = await askar.api.dealConversation(oldDeal);
  check('замена: заявка снова открыта, история и переписка (только чтение) сохраняются',
    ['searching', 'offers'].includes(rep.services[0].status) && rep.services[0].history.some((a) => a.end_reason === 'replaced') && conv.open === false);
  check('снятый исполнитель больше не может менять статус → 409/404', await code(askar.api.action(rs.id, 'arrive', k())) !== 'ok');

  // ---------- 4. смена ролей: механик как заказчик ----------
  const own = await askar.api.createSos({ ...base, description: 'Своя поломка механика (e2e)' }, k());
  const oo = await ruslan.api.offer(own.services[0].id, 950_000, 25, k());
  const ownPicked = await askar.api.pick(own.services[0].id, oo.id, k());
  check('один аккаунт: заказчик своей заявки и исполнитель чужих', ownPicked.services[0].assignment?.executor_name === 'Ruslan B.'
    && (await askar.api.deals()).some((x) => x.executor_id === askar.id) && (await askar.api.deals()).some((x) => x.requester_id === askar.id));
  check('чужую заявку не видно третьему аккаунту', await code(steppe.api.sos(own.id)) === 'not_found');

  // ---------- 5. запрос стоимости ----------
  const q = await rider.api.createQuote(steppe.id, ['diagnostics'], 'Стук на холостых (e2e)', null, k());
  await steppe.api.priceQuote(q.id, 1_500_000, k());
  await steppe.api.sendEstimate(q.deal_id, [{ kind: 'work', title: 'Диагностика', qty: 1, unit_price: 1_500_000 }], k());
  await rider.api.approveEstimate(q.deal_id, 1, k());
  await steppe.api.quoteAction(q.id, 'start', k());
  await steppe.api.quoteAction(q.id, 'complete', k());
  const qc = await rider.api.confirmQuote(q.id, k());
  const qd = await rider.api.rate(q.deal_id, 4, '', k());
  check('запрос стоимости: цена → смета → согласование → работы → подтверждение → оценка', qc.status === 'confirmed' && qd.rating?.stars === 4 && !!qd.work_order, qd.work_order?.number);

  // ---------- 6. отказ без сети (K6) ----------
  const box = new Outbox(new MemoryKV(), randomUUID, { userId: rider.id, apiUrl: BASE });
  const offline = new Api({ baseUrl: 'http://127.0.0.1:9', token: rider.api.token, timeoutMs: 1500 });
  const before = (await rider.api.mySos()).length;
  await box.confirm('sos-new', 'sos', base);
  const r = await box.send<SosIn, { id: string }>('sos-new', (b, key) => offline.createSos(b, key));
  await new Promise((res) => setTimeout(res, 1500));
  check('без сети SOS не отправлен, не поставлен в очередь, сам не повторён (K6)', !r.result && r.pending.state === 'failed' && (await rider.api.mySos()).length === before);
  check('без сети действие исполнителя не выполнено', await code(new Api({ baseUrl: 'http://127.0.0.1:9', token: askar.api.token, timeoutMs: 1500 }).action(rs.id, 'depart', k())) === 'network');

  // ---------- 7. регрессия карты и чата через API ----------
  const hits = await rider.api.search({ lat: 43.238, lon: 76.945, radius_km: 30, with_point: true });
  check('карта/поиск: исполнители с публичной точкой', hits.length > 0 && hits.every((x) => x.public_point));
  const c = await rider.api.dealConversation(deal);
  await rider.api.sendMessage(c.id, randomUUID(), 'Спасибо! (e2e #29)');
  check('чат по завершённому заказу доступен участникам', (await askar.api.messages(c.id)).some((m) => m.text.includes('e2e #29')) && await code(steppe.api.conversation(c.id)) === 'not_found');

  const md = ['# #29 — сквозной заказ через реальный FastAPI (ядро клиента, независимые сессии)', '',
    `Запуск: ${started} → ${new Date().toISOString()} (UTC). API \`${BASE}\` (${h.db}; миграция ${h.migration}).`, '',
    'Тот же клиентский код (`mobile/src/core`: API-клиент, правила действий, Outbox), что и приложение. Независимые сессии: райдер Dana, выездные механики Askar и Ruslan, мастерская Steppe, эвакуаторы Alatau и Nur. Синтетические аккаунты и координаты. **Это не нативная сборка.**', '',
    '| Итог | Проверка | Данные |', '|---|---|---|', ...rows, '', `Итого: ${rows.length - fails} / ${rows.length} PASS.`, ''].join('\n');
  writeFileSync(OUT, md);
  console.log(`\n${rows.length - fails}/${rows.length} PASS → ${OUT}`);
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
