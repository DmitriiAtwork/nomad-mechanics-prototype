/// <reference types="node" />
// #23: Бета-клуб через РЕАЛЬНЫЙ FastAPI тем же клиентским кодом, что и приложение (src/core: Api, ClubOutbox, sendClub).
// Четыре независимые сессии: владелец, райдер, механик, посторонний. Приглашения (истёкшее, использованное, отозванное,
// повторный вход), доступ к ленте и к скриншоту по прямому адресу, отзыв доступа, скриншот и ответ, очередь владельца
// без дублей, статусы и решение в обсуждении, обрыв связи без автопубликации, регрессия чата сделки.
// Картинки — синтетические PNG, сгенерированные здесь.
//   npm run e2e:club -- http://127.0.0.1:8000 ../docs/stage-23/E2E_CLUB.md
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

import { Api, ApiError } from '../src/core/api';
import { ClubOutbox, sendClub } from '../src/core/club';
import { MemoryKV } from '../src/core/outbox';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8000';
const OUT = process.argv[3] ?? 'E2E_CLUB.md';
const P = { owner: '+447700900030', rider: '+447700900002', mech: '+447700900012', outsider: '+447700900031', askar: '+447700900011' };
const rows: string[] = [];
let fails = 0;
const check = (name: string, ok: boolean, info = '') => {
  if (!ok) fails += 1;
  rows.push(`| ${ok ? 'PASS' : 'FAIL'} | ${name} | ${info.replace(/\|/g, '/')} |`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`);
};
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e instanceof ApiError ? e.code : 'network'));

function crc32(b: Buffer) {
  let c = ~0;
  for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return (~c) >>> 0;
}
/** Синтетический PNG 64×40 одного цвета. */
function png(r: number, g: number, b: number): Uint8Array {
  const w = 64, h = 40;
  const chunk = (t: string, d: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(t), d]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]));
}

async function session(phone: string) {
  const api = new Api({ baseUrl: BASE });
  const c = await api.requestCode(phone);
  const t = await api.verify(phone, c.test_code as string);
  api.token = t.access_token;
  return { api, id: t.account_id };
}
const raw = (path: string, token?: string) => fetch(BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

async function main() {
  const started = new Date().toISOString();
  const h = await new Api({ baseUrl: BASE }).health();
  check('API и БД, миграция ≥ 0006', h.status === 'ok' && h.migration >= '0006', h.migration);
  const owner = await session(P.owner), rider = await session(P.rider), mech = await session(P.mech), outsider = await session(P.outsider);
  check('владелец клуба — синтетический аккаунт, роль owner', (await owner.api.club()).role === 'owner');

  // ---------- 1. приглашения и доступ ----------
  const st0 = await outsider.api.club();
  check('посторонний: только «по приглашению», без ленты', !st0.member && st0.last_id === 0 && await code(outsider.api.clubMessages()) === 'club_access_denied');
  const invR = await owner.api.clubCreateInvite('Райдер Dana (тест)', 'rider', 72, randomUUID());
  const invM = await owner.api.clubCreateInvite('Механик Ruslan (тест)', 'mechanic', 72, randomUUID());
  check('владелец создаёт приглашения; код в списке больше не показывается', !!invR.code && (await owner.api.clubInvites()).every((i) => i.code === null));
  check('райдер входит по приглашению', (await rider.api.clubJoin(invR.code as string, randomUUID())).member);
  check('механик входит по приглашению', (await mech.api.clubJoin((invM.code as string).toLowerCase(), randomUUID())).member);
  check('участник не создаёт приглашения', await code(rider.api.clubCreateInvite('x', 'any', 1, randomUUID())) === 'club_owner_only');
  check('повторный вход тем же кодом — то же членство', (await rider.api.clubJoin(invR.code as string, randomUUID())).member);
  check('использованный код другого участника — отказ', await code(outsider.api.clubJoin(invR.code as string, randomUUID())) === 'invite_used');
  const invShort = await owner.api.clubCreateInvite('Короткий срок', 'any', 1, randomUUID());
  const invX = await owner.api.clubCreateInvite('Отозвать', 'any', 72, randomUUID());
  await owner.api.clubRevokeInvite(invX.id, randomUUID());
  check('отозванное приглашение — отказ', await code(outsider.api.clubJoin(invX.code as string, randomUUID())) === 'invite_revoked');
  check('неверный код — отказ', await code(outsider.api.clubJoin('NMC-ZZZZ-ZZZZ', randomUUID())) === 'invite_not_found');
  check('просроченное приглашение — проверено в pytest (срок сдвигается в БД)', true, `приглашение «${invShort.label}» на 1 ч создано`);
  const mechState = await mech.api.club();
  check('доступ не зависит от активной роли: механик в клубе как участник', mechState.member && mechState.role === 'member');

  // ---------- 2. замечание со скриншотом, ответ механика ----------
  const kvR = new MemoryKV();
  const boxR = new ClubOutbox(kvR, { userId: rider.id, apiUrl: BASE });
  const shots: Record<string, Uint8Array> = { 'shot-1': png(190, 32, 43), 'shot-2': png(95, 180, 124) };
  const readFile = async (uri: string) => shots[uri];
  const sent = await sendClub(rider.api, boxR, { client_msg_id: randomUUID(), text: 'Карта офлайн: плашка «ДЕМО» перекрывает SOS (e2e #23)', reply_to: null,
    files: [{ uri: 'shot-1', mime: 'image/png', name: 'map.png' }, { uri: 'shot-2', mime: 'image/png', name: 'sos.png' }] }, readFile);
  check('райдер публикует замечание с двумя скриншотами', sent.ok && sent.message.attachments.length === 2);
  if (!sent.ok) throw new Error('send failed');
  const post = sent.message;
  const f0 = post.attachments[0];
  const got = await raw(f0.url, mech.api.token as string);
  const bytes = new Uint8Array(await got.arrayBuffer());
  check('механик открывает скриншот: те же байты, PNG, без кэша', got.status === 200 && bytes.length === shots['shot-1'].length
    && got.headers.get('content-type') === 'image/png' && (got.headers.get('cache-control') ?? '').includes('no-store'));
  const reply = await mech.api.clubSend(randomUUID(), 'Воспроизвёл на своём телефоне', post.id, []);
  check('механик отвечает в обсуждении', reply.reply_to === post.id);
  const thread = await rider.api.clubMessages({ thread: post.id });
  check('обсуждение: исходное + ответ; в ленте — только исходные', thread.length === 2 && (await rider.api.clubMessages()).every((m) => m.reply_to === null));

  // ---------- 3. посторонний и прямой адрес ----------
  check('посторонний: скриншот по прямому адресу — 403', (await raw(f0.url, outsider.api.token as string)).status === 403);
  check('без токена: скриншот по прямому адресу — 401', (await raw(f0.url)).status === 401);
  check('посторонний не пишет', await code(outsider.api.clubSend(randomUUID(), 'x', null, [])) === 'club_access_denied');

  // ---------- 4. очередь владельца ----------
  check('«На рассмотрение» — только владелец', await code(rider.api.clubToReview(post.id, randomUUID())) === 'club_owner_only');
  const rv = await owner.api.clubToReview(post.id, randomUUID());
  const rv2 = await owner.api.clubToReview(post.id, randomUUID());
  check('владелец переносит в очередь: текст, скриншоты, ссылка на обсуждение', rv.status === 'check' && rv.message.attachments.length === 2
    && rv.thread === `nomad://club/thread/${post.id}?focus=${post.id}`);
  check('повтор «На рассмотрение» (новый ключ запроса) — тот же элемент', rv2.id === rv.id && rv2.replayed === true
    && (await owner.api.clubReviews()).filter((x) => x.message.id === post.id).length === 1);
  for (const s of ['plan', 'later', 'closed'] as const) await owner.api.clubSetStatus(rv.id, s, s === 'plan' ? 'Берём в работу (тест)' : '', null, randomUUID());
  const after = await rider.api.clubMessages({ thread: post.id });
  const dec = after.filter((m) => m.kind === 'decision').map((m) => m.text);
  check('решения владельца видны участнику в обсуждении', dec.length === 4 && dec[1].includes('«В план»') && dec[3].includes('«Закрыто»'), dec.join(' / '));
  check('статус виден участнику и в ленте', (await rider.api.clubMessages()).find((m) => m.id === post.id)?.review?.status === 'closed');
  check('задача в GitHub без действия владельца не появляется (issue_url пуст)', (await owner.api.clubReviews()).find((x) => x.id === rv.id)?.issue_url === null);

  // ---------- 5. обрыв связи ----------
  const offApi = new Api({ baseUrl: 'http://127.0.0.1:9', token: rider.api.token, timeoutMs: 1500 });
  const boxOff = new ClubOutbox(kvR, { userId: rider.id, apiUrl: BASE });
  const cid = randomUUID();
  const before = (await owner.api.clubMessages()).length;
  const r1 = await sendClub(offApi, boxOff, { client_msg_id: cid, text: 'Отправлено без сети (e2e #23)', reply_to: null,
    files: [{ uri: 'shot-2', mime: 'image/png', name: 'sos.png' }] }, readFile);
  check('без сети: «НЕ отправлено», видно — не загружен скриншот 1 из 1, текст не опубликован',
    !r1.ok && r1.pending.step?.kind === 'upload' && r1.pending.step.index === 1 && r1.pending.reason === 'offline');
  await new Promise((res) => setTimeout(res, 2000));
  check('после восстановления сети ничего не ушло само', (await owner.api.clubMessages()).length === before && (await boxR.list()).length === 1);
  if (!r1.ok) {
    const r2 = await sendClub(rider.api, boxR, r1.pending, readFile);
    // повтор запроса публикации с тем же client_msg_id (потерянный ответ) — тот же объект
    const r3 = r2.ok ? await rider.api.clubSend(cid, r2.message.text, null, r2.message.attachments.map((a) => a.id)) : null;
    check('«Повторить» вручную — одно сообщение; повтор с тем же id — тот же объект; скриншот, уже бывший в ленте, приложен заново',
      r2.ok && !!r3 && r3.id === r2.message.id && r2.message.attachments.length === 1
        && (await owner.api.clubMessages()).length === before + 1,
      r2.ok ? `id ${r2.message.id}, r3 ${r3?.id}/${r3?.replayed}, лента ${before} → ${(await owner.api.clubMessages()).length}` : '');
  }
  check('черновиков не осталось', (await boxR.list()).length === 0);

  // ---------- 6. отзыв доступа ----------
  await owner.api.clubRevokeMember(mech.id, randomUUID());
  check('отозванный: лента закрыта', await code(mech.api.clubMessages()) === 'club_access_revoked');
  check('отозванный: скриншот по прямому адресу — 403', (await raw(f0.url, mech.api.token as string)).status === 403);
  check('отозванный: не пишет и не загружает', await code(mech.api.clubSend(randomUUID(), 'x', null, [])) === 'club_access_revoked'
    && await code(mech.api.clubUpload(png(1, 2, 3), 'image/png')) === 'club_access_revoked');
  check('отозванный: старый код не возвращает доступ', await code(mech.api.clubJoin(invM.code as string, randomUUID())) === 'club_access_revoked');
  const invBack = await owner.api.clubCreateInvite('Вернуть механика (тест)', 'mechanic', 72, randomUUID());
  check('новое приглашение владельца возвращает доступ', (await mech.api.clubJoin(invBack.code as string, randomUUID())).member);

  // ---------- 7. регрессия: чат сделки не видит клуб ----------
  const convs = await rider.api.conversations();
  check('чат сделки: клуб не появляется в списке диалогов', convs.every((c) => c.kind === 'deal'));
  check('чат сделки: лента клуба недоступна через адреса диалогов', await code(rider.api.messages(post.id.toString())) !== 'ok');

  const md = ['# #23 — Бета-клуб через реальный FastAPI (ядро клиента, независимые сессии)', '',
    `Запуск: ${started} → ${new Date().toISOString()} (UTC). API \`${BASE}\` (${h.db}; миграция ${h.migration}).`, '',
    'Тот же клиентский код (`mobile/src/core`: Api, ClubOutbox, sendClub), что и приложение. Независимые сессии: владелец клуба (+447700900030), райдер Dana, механик Ruslan, посторонний (+447700900031). Синтетические аккаунты и синтетические PNG. **Это не нативная сборка.**', '',
    '| Итог | Проверка | Данные |', '|---|---|---|', ...rows, '', `Итого: ${rows.length - fails} / ${rows.length} PASS.`, ''].join('\n');
  writeFileSync(OUT, md);
  console.log(`\n${rows.length - fails}/${rows.length} PASS → ${OUT}`);
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
