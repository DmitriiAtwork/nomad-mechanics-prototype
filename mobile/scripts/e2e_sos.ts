/// <reference types="node" />
// Сквозной SOS через РЕАЛЬНЫЙ FastAPI в двух независимых клиентских сессиях (райдер и механик).
// Использует то же ядро клиента (src/core), что и приложение. Это НЕ нативная сборка: проверяется логика клиента
// и контракт API. Результат пишется в Markdown.
//
//   npm run e2e -- http://127.0.0.1:8000 ../docs/stage-17/E2E_RESULT.md
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

import { Api, NetworkError, type FetchLike } from '../src/core/api';
import { MemoryKV, Outbox } from '../src/core/outbox';
import { confirmAndPick } from '../src/core/pick';
import type { Sos, SosIn } from '../src/core/types';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8000';
const OUT = process.argv[3] ?? 'E2E_RESULT.md';
const RIDER = '+447700900001';
const MECH = '+447700900011';
const MECH2 = '+447700900012'; // второй верифицированный выездной механик (Ruslan B.) — для проверки выбора другого предложения
const rows: string[] = [];
let fails = 0;

function check(name: string, ok: boolean, info = '') {
  if (!ok) fails += 1;
  rows.push(`| ${ok ? 'PASS' : 'FAIL'} | ${name} | ${info.replace(/\|/g, '/')} |`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`);
}

async function session(phone: string, fetchImpl?: FetchLike) {
  const api = new Api({ baseUrl: BASE, fetch: fetchImpl });
  const c = await api.requestCode(phone);
  const t = await api.verify(phone, c.test_code as string);
  api.token = t.access_token;
  return { api, token: t.access_token, account: t.account_id };
}

const svcOf = (s: Sos) => s.services[0];

async function main() {
  const started = new Date().toISOString();
  const h = await new Api({ baseUrl: BASE }).health();
  check('API и БД доступны', h.status === 'ok', `${h.db}; PostGIS ${h.postgis}; миграция ${h.migration}`);

  // две независимые сессии: свои токены, свои локальные хранилища
  const rider = await session(RIDER);
  const mech = await session(MECH);
  const riderKV = new MemoryKV();
  const rbox = new Outbox(riderKV, randomUUID, { userId: rider.account, apiUrl: BASE });
  check('две сессии с разными аккаунтами', rider.account !== mech.account, `райдер ${rider.account.slice(0, 8)}…, механик ${mech.account.slice(0, 8)}…`);
  const me = await mech.api.me();
  check('механик верифицирован (роль MECHANIC от сервера)', me.roles.includes('MECHANIC'));

  const veh = (await rider.api.vehicles())[0];
  const body: SosIn = { vehicle_id: veh?.id ?? null, problem: 'chain', description: 'Слетела цепь (e2e)',
    landmark: 'Тестовая точка', point: { lat: 43.238, lon: 76.945 }, services: ['mobile'], radius_km: 30 };

  // 1) БЕЗ СЕТИ: подтверждённая отправка не уходит и не помечается отправленной
  const before = (await rider.api.mySos()).length;
  const offline = new Api({ baseUrl: 'http://127.0.0.1:9', token: rider.token, timeoutMs: 2000 });
  await rbox.confirm('sos-new', 'sos', body);
  const r0 = await rbox.send<SosIn, Sos>('sos-new', (b, k) => offline.createSos(b, k));
  const p0 = await rbox.get('sos-new');
  check('без сети: понятная причина, заявка НЕ отправлена', r0.error instanceof NetworkError && p0?.state === 'failed' && p0.reason === 'offline', `state=${p0?.state}, reason=${p0?.reason}`);
  check('без сети: на сервере новых заявок нет', (await rider.api.mySos()).length === before);
  await new Promise((r) => setTimeout(r, 1500)); // «связь вернулась»: ничего не отправляется само
  check('после восстановления связи нет самопроизвольной отправки', (await rider.api.mySos()).length === before && (await rbox.get('sos-new'))?.state === 'failed');

  // 1б) ИЗОЛЯЦИЯ ЧЕРНОВИКОВ (QA r1, P2): на том же устройстве (общее хранилище) черновик райдера
  //     не виден другому аккаунту и другому адресу API; старая запись без владельца не восстанавливается
  const rKey = (await rbox.get('sos-new'))!.idempotencyKey;
  const mbox = new Outbox(riderKV, randomUUID, { userId: mech.account, apiUrl: BASE });
  const mSees = await mbox.get('sos-new');
  const mDraft = await mbox.confirm('sos-new', 'sos', { ...body, description: 'чужой черновик' });
  await mbox.clear('sos-new');
  const otherApi = new Outbox(riderKV, randomUUID, { userId: rider.account, apiUrl: 'http://192.0.2.10:8000' });
  await riderKV.set('outbox:sos-new', JSON.stringify({ id: 'sos-new', kind: 'sos', body, idempotencyKey: 'legacy-key', state: 'failed', confirmedAt: started, attempts: 1 }));
  const legacySeen = await rbox.get('sos-new');
  await Outbox.dropLegacy(riderKV, ['sos-new']);
  const back = await rbox.get('sos-new');
  check('смена аккаунта / адреса API: чужой черновик не виден, старая запись без владельца не восстанавливается',
    mSees === null && mDraft.idempotencyKey !== rKey && (await otherApi.get('sos-new')) === null
      && legacySeen?.idempotencyKey === rKey && (await riderKV.get('outbox:sos-new')) === null
      && back?.state === 'failed' && back.idempotencyKey === rKey && (await rider.api.mySos()).length === before,
    `механик: ${mSees === null ? 'нет' : 'ВИДИТ'}; другой API: нет; исходная сессия: тот же ключ ${rKey.slice(0, 8)}…`);

  // 2) ПОТЕРЯННЫЙ ОТВЕТ: запрос дошёл, ответ потерян → повтор пользователем с тем же ключом → один SOS
  const lossy: FetchLike = async (u, i) => { await fetch(u, i as RequestInit); throw new TypeError('response lost'); };
  const lossyApi = new Api({ baseUrl: BASE, token: rider.token, fetch: lossy });
  const r1 = await rbox.send<SosIn, Sos>('sos-new', (b, k) => lossyApi.createSos(b, k));
  check('ответ потерян: клиент считает заявку не отправленной', r1.pending.state === 'failed');
  const r2 = await rbox.send<SosIn, Sos>('sos-new', (b, k) => rider.api.createSos(b, k));
  const sos = r2.result as Sos;
  const after = (await rider.api.mySos()).length;
  check('повтор той же подтверждённой отправки → один SOS (Idempotency-Key)', !!sos && after === before + 1, `ключ ${r2.pending.idempotencyKey.slice(0, 8)}…, попыток ${r2.pending.attempts}, заявок +${after - before}`);
  const s = svcOf(sos);
  check('райдер создал SOS «выездной механик»', s.kind === 'mobile' && s.status === 'searching', `${sos.number}, id ${sos.id}, статус ${s.status}`);

  // 3) механик видит ТУ ЖЕ заявку в ленте и отправляет предложение
  const feed = await mech.api.feed();
  const item = feed.find((f) => f.service_id === s.id);
  check('механик видит ту же заявку в ленте', !!item && item.sos_number === sos.number, item ? `${item.sos_number}, ${item.distance_m} м, точка огрублена ${JSON.stringify(item.approx_point)}` : 'нет');
  check('в ленте нет данных заказчика', !!item && !('requester_id' in (item as object)) && !(item.vehicle && 'vin' in item.vehicle));
  const okey = randomUUID();
  const offer = await mech.api.offer(s.id, 900000, 20, okey, 'Буду через 20 минут (e2e)');
  const offerAgain = await mech.api.offer(s.id, 900000, 20, okey, 'Буду через 20 минут (e2e)');
  check('предложение отправлено; повтор с тем же ключом — тот же объект', offerAgain.id === offer.id, `offer ${offer.id.slice(0, 8)}…`);

  // 4) райдер видит цену и время прибытия и явно выбирает
  const v1 = await rider.api.sos(sos.id);
  const o = svcOf(v1).offers?.find((x) => x.id === offer.id);
  check('райдер видит цену и время прибытия', !!o && o.price.amount === 900000 && o.eta_min === 20, o ? `${o.price.amount / 100} ${o.price.currency}, ${o.eta_min} мин, статус ${svcOf(v1).status}` : 'нет');

  // 4б) ВЫБОР ДРУГОГО ПРЕДЛОЖЕНИЯ (QA r2, P2), случай «запрос не дошёл»: выбор A (Ruslan) без сети,
  //     затем явное подтверждение B (Askar) — сверка с сервером, A не уходит, B — со своим телом и новым ключом
  const mech2 = await session(MECH2);
  const offerA = await mech2.api.offer(s.id, 1100000, 35, randomUUID(), 'Второе предложение (e2e)');
  const offlinePick = { sos: (id: string) => offline.sos(id), pick: (sv: string, of: string, k: string) => offline.pick(sv, of, k) };
  const a1 = await confirmAndPick(rbox, offlinePick, sos.id, s.id, offerA.id);
  const kA = a1.kind === 'failed' ? a1.pending?.idempotencyKey : undefined;
  const midA = svcOf(await rider.api.sos(sos.id));
  check('выбор A без сети: не отправлен, назначения на сервере нет', a1.kind === 'failed' && !!kA && !midA.assignment, `A = ${offerA.id.slice(0, 8)}… (Ruslan B.)`);
  const b1 = await confirmAndPick(rbox, rider.api, sos.id, s.id, offer.id);
  const pr = b1.kind === 'picked' ? b1.sos : null;
  const kB = b1.kind === 'picked' ? b1.pending.idempotencyKey : '';
  check('явное подтверждение B после несостоявшегося A → назначен B, A не отправлялся, ключ новый',
    !!pr && svcOf(pr).status === 'assigned' && svcOf(pr).assignment?.offer_id === offer.id && kB !== kA && svcOf(pr).history.length === 1,
    pr ? `исполнитель ${svcOf(pr).assignment?.executor_name}, ключ B ${kB.slice(0, 8)}… ≠ A ${kA?.slice(0, 8)}…` : b1.kind);
  const pr2 = await rider.api.pick(s.id, offer.id, kB);
  check('явный выбор → assigned; повтор выбора с тем же ключом — без второго назначения', svcOf(pr2).status === 'assigned' && svcOf(pr2).history.length === 1,
    `исполнитель ${svcOf(pr2).assignment?.executor_name}`);

  // 5) механик обновляет статус, райдер видит его после обновления
  const deal = (await mech.api.deals()).find((d) => d.service_id === s.id);
  check('у механика сделка по этой услуге', !!deal && deal.status === 'assigned');
  await mech.api.action(s.id, 'depart', randomUUID());
  const v2 = await rider.api.sos(sos.id);
  check('механик: «Выехал» → райдер видит on_way после обновления', svcOf(v2).status === 'on_way');
  await mech.api.action(s.id, 'arrive', randomUUID());
  const bad = await mech.api.action(s.id, 'arrive', randomUUID()).then(() => null, (e) => e);
  check('повторная смена статуса из устаревшего состояния отклоняется', bad?.code === 'invalid_transition', bad?.code ?? '');

  // 6) «перезапуск» клиента райдера: новая сессия читает подтверждённый статус с сервера
  const rider2 = await session(RIDER);
  const v3 = await rider2.api.sos(sos.id);
  check('после перезапуска клиента статус читается с сервера', svcOf(v3).status === 'arrived', `статус ${svcOf(v3).status}`);
  const statuses = v3.events.filter((e) => e.to_status).map((e) => e.to_status).join(' → ');
  check('история статусов с сервера', statuses.endsWith('arrived'), statuses);

  // 7) ВЫБОР ДРУГОГО ПРЕДЛОЖЕНИЯ, случай «ответ потерян после назначения»: отдельная заявка; выбор A дошёл
  //    и применён, ответ потерян → подтверждение B ничего не отправляет и показывает действующее назначение A
  const sos2 = await rider.api.createSos({ ...body, description: 'Вторая заявка: потерянный ответ выбора (e2e)' }, randomUUID());
  const s2 = svcOf(sos2);
  const oA2 = await mech2.api.offer(s2.id, 1100000, 35, randomUUID(), 'A (e2e)');
  const oB2 = await mech.api.offer(s2.id, 900000, 20, randomUUID(), 'B (e2e)');
  const lossyPick = { sos: (id: string) => rider.api.sos(id), pick: (sv: string, of: string, k: string) => lossyApi.pick(sv, of, k) };
  const a2 = await confirmAndPick(rbox, lossyPick, sos2.id, s2.id, oA2.id);
  const onServer = svcOf(await rider.api.sos(sos2.id));
  check('выбор A: запрос дошёл, ответ потерян — клиент не знает результата, на сервере назначен A',
    a2.kind === 'failed' && onServer.assignment?.offer_id === oA2.id, `${sos2.number}, исполнитель на сервере ${onServer.assignment?.executor_name}`);
  const b2 = await confirmAndPick(rbox, rider.api, sos2.id, s2.id, oB2.id);
  const after2 = svcOf(await rider.api.sos(sos2.id));
  check('подтверждение B после потерянного ответа → B не отправлен, показано действующее назначение A',
    b2.kind === 'already_assigned' && b2.offerId === oA2.id && after2.assignment?.offer_id === oA2.id && after2.history.length === 1
      && !(await mech.api.deals()).some((d) => d.service_id === s2.id) && (await rbox.get(`pick:${s2.id}`)) === null,
    b2.kind === 'already_assigned' ? `показано: ${b2.executor}; у Askar сделки по ${sos2.number} нет` : b2.kind);

  const md = [
    '# Этап 17 — сквозной SOS через реальный FastAPI (ядро клиента, две сессии)', '',
    `Запуск: ${started} → ${new Date().toISOString()} (UTC). API: \`${BASE}\` (${h.db}; PostGIS ${h.postgis}; миграция ${h.migration}).`, '',
    '**Что это проверяет.** Тот же клиентский код (`mobile/src/core`: API-клиент и отправки с ключами идемпотентности), что и приложение Expo, в двух независимых сессиях (райдер и механик, разные токены и хранилища) против одного экземпляра FastAPI + PostgreSQL/PostGIS на синтетических данных. **Это не нативная сборка** и не интерфейс: нативные сборки и запуск на устройствах — в `docs/stage-17/README.md` (Android и iOS — BLOCKED в среде Claude).', '',
    `Общий ID заявки: **${sos.number}** · \`${sos.id}\``, '',
    '| Итог | Проверка | Данные |', '|---|---|---|', ...rows, '',
    `Итого: ${rows.length - fails} / ${rows.length} PASS.`, '',
  ].join('\n');
  writeFileSync(OUT, md);
  console.log(`\n${rows.length - fails}/${rows.length} PASS → ${OUT}`);
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
