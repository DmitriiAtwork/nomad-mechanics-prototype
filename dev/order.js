/* =====================================================================
   Этап 6 · экраны 17–22 на DS 1.0.2.
   21 сообщения · 22 чат · 17 предложение и смета (версии) · 18 заказ-наряд · 19 подтверждение и демо-оплата · 20 оценка.
   Одна модель: «сделка» — это SOS-услуга из ORDER.services (этапы 3–3.1) или отправленный запрос стоимости из 07 (этап 5).
   Данные чата, смет, заказ-наряда, оплаты и отзыва хранятся на самой услуге / запросе — параллельной модели нет.
   Ответы и действия исполнителя — только тестовые события в блоке «ТЕСТ». Реальных сообщений, платежей и отзывов нет.
   ===================================================================== */
const D6 = { sel: null, err: '', stars: 0, tags: [], text: '', q21: '' };
const REQ_ARCH = [];                                                // отозванные запросы с перепиской (отдельные контексты)
let RQ_SEQ = 0;
const D6_DONE = (st) => st === 'done' || st === 'delivered';
const nowIso = () => new Date().toISOString();
const hm = (iso) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '');

/* ---------- сделки: SOS-услуги и запросы стоимости ---------- */
function d6Orders() { return [ORDER, ...HISTORY].filter((o) => o.requester && o.status !== 'draft'); }
function d6All() {
  const out = [];
  d6Orders().forEach((o) => (o.services || []).forEach((s, i) => {
    if (s.executor) out.push({ t: 'sos', key: `sos:${o.sos}:${s.id}`, o, s, obj: s, idx: i });
    (s.archive || []).forEach((a) => out.push({ t: 'sos', key: `sos:${o.sos}:${s.id}:old${a.n}`, o, s: a, obj: a, idx: i, arch: true }));   // прежние назначения после замены
  }));
  Object.entries(REQ5).forEach(([id, q]) => { if (q.deal) out.push({ t: 'req', key: `req:${q.deal}`, id: +id, q, obj: q }); });
  REQ_ARCH.forEach((q) => out.push({ t: 'req', key: `req:${q.deal}`, id: q.placeId, q, obj: q, arch: true }));
  return out;
}
const d6Find = (key) => d6All().find((d) => d.key === key) || null;
const d6Cur = () => (D6.sel ? d6Find(D6.sel) : null);
function d6Exec(d) { return d.t === 'sos' ? d.s.executor : d.q.exec; }
function d6Req(d) { return d.t === 'sos' ? d.o.requester : d.q.requester; }
function d6ExecName(d) { const e = d6Exec(d); if (PROV[e]) return PROV[e].name; const p = PLACES.find((x) => `place${x.id}` === e); return p ? p.name : uname(e); }
function d6Ini(d) { const e = d6Exec(d); if (PROV[e]) return PROV[e].ini; const p = PLACES.find((x) => `place${x.id}` === e); return p ? p.ini : '—'; }
function d6Kind(d) { if (d.t === 'sos') return d.s.kind; return d.q.place === 'tow' ? 'tow' : d.q.place === 'mobile' ? 'mobile' : 'workshop'; }
function d6Status(d) { return d.t === 'sos' ? (d.arch ? 'replaced' : d.s.cancelled ? 'cancelled' : d.s.status) : d.arch ? 'withdrawn' : d.q.dst || 'sent'; }
const D6_ST = { replaced: 'Исполнитель заменён · архив', sent: 'Запрос отправлен', quoted: 'Предварительная цена', estimate: 'Смета на согласовании', approved: 'Смета согласована', inwork: 'Работы выполняются', done: 'Работы завершены', delivered: 'Доставлен', withdrawn: 'Запрос отозван', cancelled: 'Отменена' };
const d6StName = (d) => { const st = d6Status(d); return d.t === 'sos' && st !== 'replaced' ? XT.ru.st[st] || D6_ST[st] || st : D6_ST[st] || st; };
function d6Ids(d) {
  if (d.t === 'req') return { id: d.q.deal, est: `EST-${d.q.deal}`, wo: d.obj.wo ? d.obj.wo.id : null };
  return { id: `#${d.o.sos}`, est: `${d.o.est.replace(/-\d+$/, '')}-${d.idx + 1}`, wo: d.s.wo ? d.s.wo.id : null };
}
function d6Title(d) { return d.t === 'sos' ? `${XT.ru.svc[d.s.kind]} · #${d.o.sos}${d.arch ? ' · архив' : ''}` : `Запрос стоимости · ${d.q.deal}`; }
/* актуальная цена: согласованная смета (последняя согласованная версия), иначе предложение / предварительная цена */
function d6Price(d) {
  if (d.t === 'sos') return svcPrice(d.s);
  const ok = d.obj.estOk || []; if (ok.length) return ok[ok.length - 1].amount;
  return d.q.quote ? d.q.quote.price : 0;
}
const d6Prelim = (d) => (d.t === 'sos' ? (d.s.accepted ? d.s.accepted.price : 0) : d.q.quote ? d.q.quote.price : 0);
const d6CurV = (d) => { const v = d.obj.estV || []; return v.length ? v[v.length - 1] : null; };
const d6OkV = (d) => { const v = d.obj.estOk || []; return v.length ? v[v.length - 1] : null; };
const d6Snap = (d) => {
  if (d.t === 'req') { const c = d.q.crit || {}; const b = c.bike && ensureBikes(USERS[d.q.requester] || me()).find((x) => x.id === c.bike); return { bike: b ? bikeName(b) : 'не из гаража', cls: c.cls ? CLS_L[c.cls] : 'не указан', pwr: c.pwr ? PWR_L[c.pwr] : 'не указана', manual: !!c.manual }; }
  const b = (d.o.req || {}).bike; return { bike: b ? bikeName(b) : '—', cls: b && b.cls ? CLS_L[b.cls] : 'не указан', pwr: b && b.pwr ? PWR_L[b.pwr] : 'не указана', manual: false };
};
function d6Msg(d, by, text, extra) { (d.obj.msgs || (d.obj.msgs = [])).push({ by, text, at: nowIso(), ...(extra || {}) }); }
function d6Init(d) {                                                // первая системная запись — при первом обращении к сделке
  if (d.obj.msgs) return;
  d.obj.msgs = []; d.obj.readN = 0;
  if (d.t === 'sos') d6Msg(d, 'sys', `Исполнитель выбран: ${d6ExecName(d)}${d.s.accepted ? ` · предложение ${tg(d.s.accepted.price)}` : ''}`);
  else d6Msg(d, 'sys', `Запрос отправлен ${d.q.at}: ${d.q.svc.map((s) => SVC5_L[s]).join(', ')}`);
}

/* ---------- смета: версии, согласование, заказ-наряд (общая логика для SOS и запросов) ---------- */
function d6Lines(d, v) {
  if (d.t === 'sos') {
    const base = d.s.accepted.price;
    const L = [{ kind: 'work', name: d.s.kind === 'workshop' ? 'Диагностика и ремонт в мастерской' : 'Выезд, диагностика и ремонт', price: base }, { kind: 'part', name: 'Запчасти и расходники', price: 12000 }];
    if (v > 1) L.push({ kind: 'work', name: `Дополнительные работы (версия ${v})`, price: 8000 * (v - 1) });
    return L;
  }
  const L = d.q.svc.map((s, i) => ({ kind: 'work', name: SVC5_L[s], price: (d.q.quote ? Math.round(d.q.quote.price / d.q.svc.length) : 10000) + i * 0 }));
  L.push({ kind: 'part', name: 'Запчасти и расходники', price: 9000 });
  if (v > 1) L.push({ kind: 'work', name: `Дополнительные работы (версия ${v})`, price: 6000 * (v - 1) });
  return L;
}
function d6PushVersion(d, by, custom) {                             // этап 9: позиции из конструктора сметы (47); без них — прежние демо-позиции
  const V = d.obj.estV || (d.obj.estV = []), v = V.length + 1, lines = custom ? custom.map((l) => ({ kind: l.kind, name: l.name, price: l.price })) : d6Lines(d, v);
  const ver = { v, lines, amount: lines.reduce((a, l) => a + l.price, 0), at: nowIso(), by };
  V.push(ver); return ver;
}
function d6MakeWO(d) {
  if (d.obj.wo) return d.obj.wo;                                    // повторное согласование не пересоздаёт заказ-наряд
  let id;
  if (d.t === 'sos') { const n = (d.o.woSeq = (d.o.woSeq || 0) + 1); id = n === 1 ? d.o.wo : `${d.o.wo}-${n}`; } else id = `WO-${d.q.deal}`;
  d.obj.wo = { id, at: nowIso() }; return d.obj.wo;
}
/* SOS: оборачиваем действия услуги — версии сметы, проверка версии, заказ-наряд после согласования (K11) */
const _svcDo6 = svcDo;
svcDo = function (svc, key, as = APP.user, p = {}) {
  const d = d6All().find((x) => x.t === 'sos' && x.s === svc);
  if (key === 'estimate' && d) { const lines = p.lines || d6Lines(d, (svc.estV || []).length + 1); p = { ...p, amount: lines.reduce((a, l) => a + l.price, 0) }; }
  if (key === 'approve' && p.v && svc.estimate && p.v !== svc.estimate.v) { if (as === APP.user) toast(`Смета обновлена до версии ${svc.estimate.v} — проверьте актуальную`); return false; }
  const resume = svc.resumeTo;
  if (key === 'replace' && svcCan(svc, 'replace', as).ok) d6Archive(svc);
  const ok = _svcDo6(svc, key, as, p); if (!ok || !svc.executor) return ok;   // после замены — ждём выбора нового исполнителя
  if (!d) { const d2 = d6All().find((x) => x.t === 'sos' && x.s === svc); if (d2) d6Init(d2); return ok; }   // выбор исполнителя: первая запись нового диалога
  d6Init(d);
  if (key === 'estimate') { const ver = d6PushVersion(d, as, p.lines); Object.assign(svc.estimate, { v: ver.v, lines: ver.lines }); d6Msg(d, 'sys', `Смета ${d6Ids(d).est}, версия ${ver.v}: ${tg(ver.amount)}`); }
  else if (key === 'approve') {
    (svc.estOk || (svc.estOk = [])).push({ v: svc.estimate.v, amount: svc.estimate.amount, at: nowIso() });
    svc.estApproved = null; d6MakeWO(d);
    if (resume === 'inwork') { svc.status = 'inwork'; svc.resumeTo = null; }
    d6Msg(d, 'sys', `Смета версии ${svc.estimate.v} согласована: ${tg(svc.estimate.amount)} · заказ-наряд ${svc.wo.id}`);
  } else if (key === 'start') d6Msg(d, 'sys', 'Исполнитель начал работы');
  else if (key === 'complete') d6Msg(d, 'sys', 'Исполнитель отметил работы выполненными');
  else if (key === 'deliver') d6Msg(d, 'sys', 'Мотоцикл доставлен');
  return ok;
};
/* замена исполнителя: данные этапа 6 прежнего назначения уходят в архивный контекст услуги; новый исполнитель начинает с чистого диалога и сметы */
const D6_FIELDS = ['msgs', 'readN', 'draft', 'estV', 'estOk', 'wo', 'confirmed', 'pay', 'review', 'estApproved', 'resumeTo', 'readE', 'draftE', 'estDraft', 'woCheck', 'resDraft', 'result', 'reviewE'];
function d6Archive(svc) {
  const A = svc.archive || (svc.archive = []);
  const rec = { n: A.length + 1, id: svc.id, kind: svc.kind, executor: svc.executor, accepted: svc.accepted ? { ...svc.accepted } : null, estimate: svc.estimate ? { ...svc.estimate } : null,
    status: 'replaced', at: svc.status, cancelled: false, history: [], log: [], replacedAt: nowIso() };
  D6_FIELDS.forEach((k) => { if (svc[k] !== undefined) { rec[k] = svc[k]; delete svc[k]; } });
  (rec.msgs || (rec.msgs = [])).push({ by: 'sys', text: `Исполнитель заменён заказчиком. Диалог и смета этого назначения сохранены в архиве`, at: rec.replacedAt });
  A.push(rec);
}
/* проверки действий по сделке; сторона берётся из участника заказа, а не из активной роли */
function d6Can(d, key, as = APP.user) {
  if (!d) return { ok: false, why: 'Заказ не найден' };
  if (d.arch && d.t === 'sos') return { ok: false, why: `Архив: исполнитель ${d6ExecName(d)} заменён — действия по этому назначению недоступны` };
  const st = d6Status(d), exe = d6Exec(d), req = d6Req(d), o = d.obj;
  if (st === 'cancelled' || st === 'withdrawn') return { ok: false, why: st === 'cancelled' ? 'Услуга отменена' : 'Запрос отозван' };
  const reqSide = ['msg', 'approve', 'confirm', 'pay', 'review'].includes(key);
  if (reqSide && as !== req) return { ok: false, why: `Только заказчик (${uname(req)})` };
  if (!reqSide && as !== exe) return { ok: false, why: `Только исполнитель (${d6ExecName(d)})` };
  const need = {
    msg: null, reply: null,
    quote: d.t === 'req' ? ['sent'] : [], estimate: d.t === 'req' ? ['quoted'] : svc6EstFrom(d), reestimate: ['approved', 'inwork'],
    approve: ['estimate'], start: ['approved'], complete: ['inwork'],
    confirm: ['done', 'delivered'], pay: ['done', 'delivered'], review: ['done', 'delivered'], reviewE: ['done', 'delivered'],
  }[key];
  if (need && !need.includes(st)) return { ok: false, why: `Недоступно в статусе «${d6StName(d)}»` };
  if (key === 'reestimate' && d6Kind(d) === 'tow') return { ok: false, why: 'У эвакуации нет сметы' };
  if (key === 'confirm' && o.confirmed) return { ok: false, why: 'Выполнение уже подтверждено' };
  if (key === 'pay' && !o.confirmed) return { ok: false, why: 'Сначала подтвердите выполнение работ' };
  if (key === 'pay' && o.pay) return { ok: false, why: `Уже оплачено (демо, ${o.pay.id})` };
  if (key === 'review' && !o.pay) return { ok: false, why: 'Отзыв — после подтверждения и оплаты заказа' };
  if (key === 'review' && o.review) return { ok: false, why: 'Отзыв по этому заказу уже отправлен' };
  if (key === 'reviewE' && !(o.confirmed && o.pay)) return { ok: false, why: 'Оценка клиента — после подтверждения и демо-оплаты заказа' };
  if (key === 'reviewE' && o.reviewE) return { ok: false, why: 'Вы уже оценили клиента по этому заказу' };
  if (as === APP.user && !online()) return { ok: false, why: 'Нет интернета — действие недоступно и не уйдёт автоматически после восстановления связи' };
  return { ok: true };
}
function svc6EstFrom(d) { return d.s.kind === 'workshop' ? ['received'] : d.s.kind === 'mobile' ? ['onsite'] : []; }
let RQ_PAY = 0;
function d6Do(d, key, as = APP.user, p = {}) {
  const c = d6Can(d, key, as); if (!c.ok) { if (as === APP.user) { D6.err = c.why; toast(c.why); } return false; }
  D6.err = ''; d6Init(d); const o = d.obj;
  if (d.t === 'sos' && ['estimate', 'approve', 'start', 'complete'].includes(key)) return svcDo(d.s, key, as, p);
  if (key === 'msg') d6Msg(d, 'req', p.text);
  else if (key === 'reply') d6Msg(d, 'exe', p.text, p.test ? { test: true } : null);
  else if (key === 'quote') { d.q.quote = { price: p.price || 14000, at: nowIso() }; d.q.dst = 'quoted'; d6Msg(d, 'exe', `Предварительная цена: ${tg(d.q.quote.price)}. Точную смету пришлю после осмотра.`); }
  else if (key === 'estimate') { const ver = d6PushVersion(d, as, p.lines); d.q.dst = 'estimate'; d6Msg(d, 'sys', `Смета ${d6Ids(d).est}, версия ${ver.v}: ${tg(ver.amount)}`); }
  else if (key === 'reestimate') {
    if (d.t === 'sos') { const s = d.s; s.resumeTo = s.status; s.estApproved = { ...s.estimate }; const ver = d6PushVersion(d, as, p.lines); s.estimate = { amount: ver.amount, by: as, at: ver.at, v: ver.v, lines: ver.lines }; s.status = 'estimate'; s.log.push({ key: 'estimate', by: as, at: ver.at, status: 'estimate' }); refreshParent(); }
    else { d.q.resumeTo = d.q.dst; d6PushVersion(d, as, p.lines); d.q.dst = 'estimate'; }
    d6Msg(d, 'sys', `Смета обновлена: версия ${d6CurV(d).v}, ${tg(d6CurV(d).amount)} — нужно повторное согласование. Согласованная ранее сумма ${tg(d6OkV(d).amount)} сохранена в истории`);
  } else if (key === 'approve') {
    const cur = d6CurV(d); if (p.v && p.v !== cur.v) { D6.err = `Смета обновлена до версии ${cur.v} — проверьте актуальную`; return false; }
    (o.estOk || (o.estOk = [])).push({ v: cur.v, amount: cur.amount, at: nowIso() }); d6MakeWO(d);
    d.q.dst = d.q.resumeTo === 'inwork' ? 'inwork' : 'approved'; d.q.resumeTo = null;
    d6Msg(d, 'sys', `Смета версии ${cur.v} согласована: ${tg(cur.amount)} · заказ-наряд ${o.wo.id}`);
  } else if (key === 'start') { d.q.dst = 'inwork'; d6Msg(d, 'sys', 'Исполнитель начал работы'); }
  else if (key === 'complete') { d.q.dst = 'done'; d6Msg(d, 'sys', 'Исполнитель отметил работы выполненными'); }
  else if (key === 'confirm') { o.confirmed = { at: nowIso(), by: as }; d6Msg(d, 'sys', 'Заказчик подтвердил выполнение работ'); }
  else if (key === 'pay') { RQ_PAY += 1; const base = d6Price(d), c = calcOrder([{ kind: 'work', price: base }]); o.pay = { id: `P-DEMO-${String(RQ_PAY).padStart(3, '0')}`, base, fee: c.fee, total: c.client, commission: c.commission, payout: c.payout, at: nowIso() }; d6Msg(d, 'sys', `Демо-оплата ${o.pay.id}: ${tg(o.pay.total)} (реального списания нет)`); }
  else if (key === 'review') { o.review = { stars: p.stars, tags: p.tags || [], text: p.text || '', at: nowIso() }; d6Msg(d, 'sys', `Отзыв отправлен: ★ ${p.stars}`); }
  else if (key === 'reviewE') { o.reviewE = { stars: p.stars, text: p.text || '', at: nowIso(), by: as }; d6Msg(d, 'sys', `Исполнитель оценил клиента: ★ ${p.stars} (ДЕМО)`); }
  if (d.t === 'sos') refreshParent();
  return true;
}

/* ---------- общие элементы экранов ---------- */
const d6Tag = (d) => `<span class="tagx ${['done', 'delivered'].includes(d6Status(d)) ? 'ok' : ['estimate'].includes(d6Status(d)) ? 'warn' : ''}">${esc(d6StName(d))}</span>`;
function d6Gate(route) {
  const d = d6Cur(), title = { s17: 'Предложение и смета', s18: 'Заказ-наряд', s19: 'Подтверждение и оплата', s20: 'Оценка механика', s22: 'Чат' }[route];
  const back = `<button class="btn primary" data-go="s21">Сообщения (21)</button><button class="btn secondary" data-go="s36">Заказы и платежи (36)</button>`;
  if (!d) return pageHead(title, `ЭКРАН ${route.slice(1)} · НЕТ КОНТЕКСТА`, route) + `<div class="pbody aform"><div class="pstat">${svg('Info', 18)}<div><b>Заказ не выбран или не найден.</b> Откройте диалог или заказ из списка — прямая ссылка не открывает чужие и несуществующие заказы.</div></div>${back}</div>`;
  if (d6Req(d) !== APP.user && d6Exec(d) !== APP.user) return pageHead(title, `ЭКРАН ${route.slice(1)} · ДОСТУП ОГРАНИЧЕН`, route) + `<div class="pbody aform guard"><span style="color:var(--mute)">${svg('Lock', 28)}</span><h3>Нет доступа к заказу</h3><p>Вы не участник заказа ${esc(d6Ids(d).id)}. Доступ определяется участием в заказе, а не адресом экрана.</p>${back}</div>`;
  if (route === 's22' && d6Exec(d) === APP.user) return pageHead(title, 'ЭКРАН 22 · ДИАЛОГ ЗАКАЗЧИКА', route) + `<div class="pbody aform"><div class="pstat">${svg('Info', 18)}<div>Вы исполнитель этого заказа. Диалог со стороны исполнителя — экран 48.</div></div><button class="btn primary" data-go="s48">Открыть чат исполнителя (48)</button><button class="btn secondary" data-go="s21">Сообщения (21)</button></div>`;
  return null;
}
const isExecView = (d) => d6Exec(d) === APP.user && d6Req(d) !== APP.user;
function dealHead(d, compact) {
  if (d.arch && d.t === 'sos') return `<div class="pstat d6arch">${svg('RefreshCw', 18)}<div><b>Архив прежнего назначения.</b> ${esc(d6ExecName(d))} заменён ${dmy(d.s.replacedAt)} ${hm(d.s.replacedAt)}. Переписка и сметы этого назначения только для чтения и не влияют на суммы и статусы нового исполнителя.</div></div>` + dealHead({ ...d, arch: false }, compact);
  const ids = d6Ids(d), sn = d6Snap(d);
  const top = `<div class="sfhead"><div class="d6who"><span class="avatar" style="width:40px;height:40px">${esc(d6Ini(d))}</span><span><b>${esc(d6ExecName(d))}</b><small>${esc(d6Title(d))}</small></span></div>${d6Tag(d)}</div>`;
  const calc = `<div class="calc"><span>Заказ</span><span>${esc(ids.id)}</span><span>Мотоцикл</span><span>${esc(sn.bike)}</span><span>Класс · установка</span><span>${esc(sn.cls)} · ${esc(sn.pwr)}${sn.manual ? ' (изменено в поиске)' : ''}</span>${ids.wo ? `<span>Заказ-наряд</span><span>${esc(ids.wo)}</span>` : ''}</div>`;
  return compact ? `<div class="pcard d6head"><details><summary>${top}<span class="d6more">Мотоцикл и параметры подбора</span></summary>${calc}</details></div>` : `<div class="pcard d6head">${top}${calc}</div>`;
}
const D6_REPLIES = ['Добрый день! Посмотрел запрос, могу принять сегодня.', 'Понял. Возьму запчасти с собой, если они есть на складе.', 'Готово, проверьте, пожалуйста.'];
function d6TestBlock(d) {
  if (isExecView(d)) return '';
  const exe = d6Exec(d), items = [];
  const add = (k, label) => { const r = d6Can(d, k, exe); if (r.ok) items.push([k, label]); };
  add('reply', 'Ответить сообщением');
  if (d.t === 'req') add('quote', 'Ответить предварительной ценой');
  if (d.t === 'sos') { ['depart', 'arrive', 'load', 'deliver', 'receive'].forEach((k) => { if (svcCan(d.s, k, exe).ok) items.push(['svc:' + k, xto('tAct', k)]); }); }
  add('estimate', 'Выставить смету'); add('reestimate', 'Обновить смету (новая версия)'); add('start', 'Начать работы'); add('complete', 'Отметить работы выполненными');
  if (!items.length) return '';
  return `<details class="sxtest d6test"><summary>${svg('Users', 14)}ТЕСТ · события исполнителя (${esc(d6ExecName(d))})</summary><div class="note">Имитация действий другой стороны для демонстрации. Реальный исполнитель ничего не получает.</div><div class="oact">${items.map(([k, l]) => `<button data-d6="ex" data-k="${k}"><span>${esc(l)}<small>демо-событие</small></span></button>`).join('')}</div></details>`;
}
const offline6 = () => (online() ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: доступна сохранённая история. Сообщения, согласования, оплата и отзыв не отправляются и не уйдут автоматически после восстановления связи.</div>`);
const errBox6 = () => (D6.err ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(D6.err)}</div></div>` : '');
const navRow = (d, here) => `<div class="sxrow3 d6nav">${[['s22', 'Чат', 'MessageCircle'], ['s17', 'Смета', 'ClipboardList'], ['s18', 'Заказ-наряд', 'Wrench'], ['s19', 'Оплата', 'CircleCheck']].filter((x) => x[0] !== here).map(([r, l, i]) => `<button class="btn secondary" data-go="${r}" data-deal="${d.key}">${svg(i, 16)}${l}</button>`).join('')}</div>`;

/* ---------- 21 · Сообщения ---------- */
function d6Unread(d) { const m = d.obj.msgs || []; return m.slice(d.obj.readN || 0).filter((x) => x.by !== 'req').length; }
function d6UnreadE(d) { const m = d.obj.msgs || []; return m.slice(d.obj.readE || 0).filter((x) => x.by !== 'exe').length; }   // этап 9: непрочитанные у исполнителя (48)
const d6UnreadAny = (d) => (d6Req(d) === APP.user ? d6Unread(d) : d6UnreadE(d));
function render21() {
  const all = d6All().filter((d) => d6Req(d) === APP.user || d6Exec(d) === APP.user);
  all.forEach(d6Init);
  const q = D6.q21.trim().toLowerCase();
  const list = all.filter((d) => !q || `${d6ExecName(d)} ${d6Title(d)} ${(d.obj.msgs || []).map((m) => m.text).join(' ')}`.toLowerCase().includes(q))
    .sort((a, b) => ((b.obj.msgs || []).slice(-1)[0] || {}).at > ((a.obj.msgs || []).slice(-1)[0] || {}).at ? 1 : -1);
  const unread = all.reduce((a, d) => a + d6UnreadAny(d), 0);
  const row = (d) => {
    const last = (d.obj.msgs || []).slice(-1)[0], mine = d6Req(d) === APP.user, u = d6UnreadAny(d);
    const to = mine ? 's22' : 's48';
    return `<button class="go d6row ${u ? 'unread' : ''}" data-go="${to}" data-deal="${d.key}"><span class="nb">${esc(mine ? d6Ini(d) : (USERS[d6Req(d)] || {}).ini || '—')}</span><span><b>${esc(mine ? d6ExecName(d) : uname(d6Req(d)))}</b><small>${esc(d6Title(d))} · ${esc(d6StName(d))}${mine ? '' : ' · вы исполнитель → 48'}</small>${last ? `<small class="d6last">${last.by === 'sys' ? '• ' : (last.by === 'req' && mine) || (last.by === 'exe' && !mine) ? 'Вы: ' : ''}${esc(last.text)}</small>` : ''}</span><span class="d6meta">${last ? `<small>${hm(last.at)}</small>` : ''}${u ? `<i class="d6badge" aria-label="Непрочитанных: ${u}">${u}</i>` : ''}</span></button>`;
  };
  return pageHead('Сообщения', `ЭКРАН 21 · ОБЩИЙ · ${S.role === 'mechanic' ? 'MECHANIC' : 'RIDER'} · НЕПРОЧИТАННЫХ: ${unread}`, 's21') + `<div class="pbody aform d6">
    <label class="afield"><input type="search" id="d6-q" data-d6q placeholder="Поиск по диалогам" aria-label="Поиск по диалогам" value="${esc(D6.q21)}" autocomplete="off"></label>
    ${offline6()}
    ${S.role === 'mechanic' ? `<button class="go" data-go="s48"><span class="nb">48</span><span><b>Чаты с клиентами</b><small>Диалоги исполнителя — экран 48</small></span><span class="lk">${access('s48').ok ? svg('ChevronRight', 18) : svg('Lock', 14) + 'нет доступа'}</span></button>` : ''}
    ${list.length ? (() => { const own = list.filter((d) => d6Req(d) === APP.user), work = list.filter((d) => d6Req(d) !== APP.user);   /* этап 9: свои заказы и работа исполнителя — раздельно */
      return own.length && work.length ? `<div class="grp"><span class="eyebrow">Мои заказы · ${own.length}</span><div class="golist">${own.map(row).join('')}</div></div><div class="grp"><span class="eyebrow">Работа исполнителя · ${work.length}</span><div class="golist">${work.map(row).join('')}</div></div>`
        : `${work.length ? `<span class="eyebrow">Работа исполнителя · ${work.length}</span>` : ''}<div class="golist">${list.map(row).join('')}</div>`; })() : all.length ? `<p class="note">${svg('Info', 14)}Ничего не найдено.</p>`
      : `<div class="pstat">${svg('MessageCircle', 18)}<div><b>Диалогов пока нет.</b> Диалог появляется после выбора исполнителя в SOS или отправки запроса стоимости (07).</div></div>${S.role === 'rider' ? '<div class="sxrow"><button class="btn secondary" data-go="s08">Поиск услуг (08)</button><button class="btn secondary" data-go="s09">SOS</button></div>' : ''}`}
    <div class="note">${svg('Info', 14)}<span>Диалоги своих заказов открываются в любой активной роли. Сообщения хранятся в этой вкладке ${tagK('demo')}; сервер и доставка ${tagK('na')}</span></div>
  </div>`;
}

/* ---------- 22 · Чат ---------- */
function render22() {
  const g = d6Gate('s22'); if (g) return g;
  const d = d6Cur(); d6Init(d); d.obj.readN = d.obj.msgs.length;
  const can = d6Can(d, 'msg'), dr = d.obj.draft || '';
  const bub = (m) => m.by === 'sys' ? `<div class="d6sys">${esc(m.text)}<small>${hm(m.at)}</small></div>`
    : `<div class="d6msg ${m.by === 'req' ? 'mine' : ''}">${m.by === 'exe' ? (m.test ? '<span class="d6t">ТЕСТ · исполнитель</span>' : `<span class="d6t">${esc(d6ExecName(d))}</span>`) : ''}<p>${esc(m.text)}</p><small>${hm(m.at)}</small></div>`;
  return pageHead(d6ExecName(d), `ЭКРАН 22 · ${esc(d6Ids(d).id)} · ДЕМО`, 's22') + `<div class="pbody aform d6 d6chat">
    ${dealHead(d, true)}${navRow(d, 's22')}${offline6()}
    <div class="d6log" role="log" aria-label="Сообщения">${d.obj.msgs.map(bub).join('')}</div>
    ${errBox6()}
    <div class="d6in"><label class="sr6" for="d6-in">Сообщение</label><textarea id="d6-in" data-d6in maxlength="1000" rows="2" placeholder="Сообщение исполнителю">${esc(dr)}</textarea>
      <div class="d6inrow"><small><span id="d6-cnt">${dr.length}</span>/1000${dr ? ' · черновик только в этой вкладке' : ''}</small><button class="btn primary" data-d6="send" ${can.ok ? '' : 'disabled'} title="${esc(can.why || '')}">${svg('Send', 18)}Отправить</button></div>
      ${!can.ok ? `<small class="d6why">${esc(can.why)}</small>` : ''}</div>
    <div class="note">${svg('Info', 14)}<span>Автоперевод, голосовые сообщения и вложения ${tagK('na')}. Исполнитель отвечает со своей стороны (48); тестовые события ниже помечены «ТЕСТ».</span></div>
    ${d6TestBlock(d)}
  </div>`;
}

/* ---------- 17 · Предложение и смета ---------- */
function render17() {
  const g = d6Gate('s17'); if (g) return g;
  const d = d6Cur(); d6Init(d); if (!isExecView(d)) d.obj.readN = d.obj.msgs.length;
  const cur = d6CurV(d), ok = d6OkV(d), ids = d6Ids(d), st = d6Status(d), prelim = d6Prelim(d), can = d6Can(d, 'approve');
  const lines = (L) => `<div class="calc d6lines">${L.map((l) => `<span>${esc(l.name)}<small>${l.kind === 'part' ? 'запчасти' : 'работы'}</small></span><span>${tg(l.price)}</span>`).join('')}</div>`;
  const tot = (a) => { const c = calcOrder([{ kind: 'work', price: a }]); return `<div class="calc"><span>Смета</span><span>${tg(a)}</span><span>Сервисный сбор ${pct(RATES.riderFee)}</span><span>${tg(c.fee)}</span><span class="tot">Итого</span><span class="tot">${tg(c.client)}</span></div>`; };
  return pageHead('Предложение и смета', `ЭКРАН 17 · ${esc(ids.est)}${cur ? ` · ВЕРСИЯ ${cur.v}` : ''} · ДЕМО`, 's17') + `<div class="pbody aform d6">
    ${dealHead(d)}${offline6()}
    <div class="pcard"><span class="eyebrow">Цена</span><div class="calc"><span>Предварительно (${d.t === 'sos' ? 'предложение' : 'ответ на запрос'})</span><span>${prelim ? tg(prelim) : '—'}</span><span>Согласованная смета</span><span>${ok ? `${tg(ok.amount)} · v${ok.v}` : 'ещё нет'}</span></div>
      <p class="note">${svg('Info', 14)}<span>Предварительная цена — ориентир исполнителя. Основа оплаты — только согласованная смета (K15).</span></p></div>
    ${d6Kind(d) === 'tow' ? `<div class="pstat">${svg('Truck', 18)}<div>Для эвакуации смета не оформляется: основа оплаты — принятое предложение.</div></div>`
      : !cur ? `<div class="pstat">${svg('Hourglass', 18)}<div><b>Смета ещё не выставлена.</b> ${d.t === 'sos' ? (d.s.kind === 'workshop' ? 'Сервис выставит смету после приёмки мотоцикла.' : 'Механик выставит смету после осмотра на месте.') : 'Исполнитель ответит ценой, затем выставит смету.'}</div></div>`
      : `<div class="pcard d6est ${st === 'estimate' ? 'pending' : ''}"><div class="sfhead"><span class="eyebrow">${esc(ids.est)} · версия ${cur.v}</span><span class="tagx ${st === 'estimate' ? 'warn' : 'ok'}">${st === 'estimate' ? 'на согласовании' : 'согласована'}</span></div>
        ${lines(cur.lines)}${tot(cur.amount)}
        ${st === 'estimate' && ok ? `<div class="warnbox">${svg('ShieldAlert', 18)}Исполнитель обновил смету: было ${tg(ok.amount)} (v${ok.v}), стало ${tg(cur.amount)} (v${cur.v}). Без вашего согласия новая сумма не применяется.</div>` : ''}
        ${st === 'estimate' && !isExecView(d) ? `${errBox6()}<button class="btn primary" data-d6="approve" data-v="${cur.v}" ${can.ok ? '' : 'disabled'}>Согласовать версию ${cur.v} · ${tg(calcOrder([{ kind: 'work', price: cur.amount }]).client)}</button>${!can.ok ? `<small class="d6why">${esc(can.why)}</small>` : ''}<button class="btn secondary" data-go="s22" data-deal="${d.key}">${svg('MessageCircle', 16)}Обсудить в чате</button>` : ''}</div>`}
    ${(d.obj.estV || []).length > 1 || (d.obj.estOk || []).length ? `<div class="grp"><span class="eyebrow">История версий</span><div class="golist">${(d.obj.estV || []).slice().reverse().map((x) => { const a = (d.obj.estOk || []).find((y) => y.v === x.v); return `<div class="go"><span class="nb">v${x.v}</span><span><b>${tg(x.amount)}</b><small>${dmy(x.at)} ${hm(x.at)} · ${a ? `согласована ${hm(a.at)}` : x.v === cur.v && st === 'estimate' ? 'ждёт согласия' : 'не согласовывалась'}</small></span><span class="lk">${a ? 'OK' : ''}</span></div>`; }).join('')}</div></div>` : ''}
    ${navRow(d, 's17')}${d6TestBlock(d)}
  </div>`;
}

/* ---------- 18 · Заказ-наряд ---------- */
const WO_STEPS = [['approved', 'Смета согласована'], ['inwork', 'Работы выполняются'], ['done', 'Работы завершены (механик)'], ['confirmed', 'Выполнение подтверждено'], ['paid', 'Оплачено (демо)']];
function render18() {
  const g = d6Gate('s18'); if (g) return g;
  const d = d6Cur(); d6Init(d); if (!isExecView(d)) d.obj.readN = d.obj.msgs.length;
  const wo = d.obj.wo, ok = d6OkV(d), st = d6Status(d);
  let body;
  if (d6Kind(d) === 'tow') body = `<div class="pstat">${svg('Truck', 18)}<div>Для эвакуации заказ-наряд не оформляется. После доставки — подтверждение и оплата (19).</div></div>`;
  else if (!wo) body = `<div class="pstat">${svg('Hourglass', 18)}<div><b>Заказ-наряда пока нет.</b> Он создаётся после согласования сметы (K11).</div></div><button class="btn secondary" data-go="s17" data-deal="${d.key}">Открыть смету (17)</button>`;
  else {
    const idx = d.obj.pay ? 4 : d.obj.confirmed ? 3 : D6_DONE(st) ? 2 : st === 'inwork' ? 1 : 0;
    const okL = (d.obj.estV || []).find((x) => x.v === ok.v);
    body = `<div class="pcard"><div class="sfhead"><span class="eyebrow">${esc(wo.id)} · по смете v${ok.v}</span>${st === 'estimate' ? '<span class="tagx warn">новая смета на согласовании</span>' : ''}</div>
      <div class="calc d6lines">${okL.lines.map((l) => `<span>${esc(l.name)}</span><span>${tg(l.price)}</span>`).join('')}<span class="tot">Согласовано</span><span class="tot">${tg(ok.amount)}</span></div>
      <small class="sxmuted">Создан ${dmy(wo.at)} ${hm(wo.at)}. Повторное согласование не создаёт новый заказ-наряд.</small></div>
      <div class="otl">${WO_STEPS.map(([k, l], i) => `<div class="s ${i < idx ? 'done' : i === idx ? 'cur' : ''}"><i></i><span>${esc(l)}</span></div>`).join('')}</div>
      ${d.t === 'sos' && d.s.kind === 'workshop' && towSvc() ? `<div class="note">${svg('Info', 14)}${xt('gateRepair')}</div>` : ''}
      <div class="note">${svg('Info', 14)}<span>Завершение работ отмечает механик (K13). Заказчик подтверждает результат на экране 19.</span></div>`;
  }
  return pageHead('Заказ-наряд', `ЭКРАН 18 · ${esc(wo ? wo.id : d6Ids(d).id)} · ДЕМО`, 's18') + `<div class="pbody aform d6">${dealHead(d)}${offline6()}${body}${d.obj.result ? f9ResultCard(d) : ''}
    <div class="grp"><span class="eyebrow">История</span><div class="d6hist">${(d.obj.msgs || []).filter((m) => m.by === 'sys').map((m) => `<small>${hm(m.at)} · ${esc(m.text)}</small>`).join('')}</div></div>
    ${D6_DONE(st) && !isExecView(d) ? `<button class="btn primary" data-go="s19" data-deal="${d.key}">${d.obj.pay ? 'Чек и оплата (19)' : 'Подтвердить и оплатить (19)'}</button>` : ''}
    ${navRow(d, 's18')}${d6TestBlock(d)}</div>`;
}

/* ---------- 19 · Подтверждение и демо-оплата ---------- */
function render19() {
  const g = d6Gate('s19'); if (g) return g;
  const d = d6Cur(); d6Init(d); if (!isExecView(d)) d.obj.readN = d.obj.msgs.length;
  const st = d6Status(d), o = d.obj, base = d6Price(d), c = calcOrder([{ kind: 'work', price: base }]);
  const cc = d6Can(d, 'confirm'), cp = d6Can(d, 'pay');
  let body;
  if (!D6_DONE(st)) body = `<div class="pstat">${svg('Hourglass', 18)}<div><b>Работы ещё не завершены.</b> Подтверждение и оплата станут доступны после того, как исполнитель отметит завершение. Сейчас: ${esc(d6StName(d))}.</div></div>`;
  else body = `${d.obj.result ? f9ResultCard(d) : ''}<div class="pcard"><span class="eyebrow">1 · Подтверждение результата</span>
      ${o.confirmed ? `<div class="note">${svg('CircleCheck', 14)}<span>Выполнение подтверждено ${hm(o.confirmed.at)}.</span></div>` : `<p>Проверьте результат. Подтверждение результата — отдельный шаг, оно не списывает деньги.</p>${!isExecView(d) ? `<button class="btn primary" data-d6="confirm" ${cc.ok ? '' : 'disabled'}>Подтвердить выполнение</button>${!cc.ok ? `<small class="d6why">${esc(cc.why)}</small>` : ''}` : ''}`}</div>
    <div class="pcard"><span class="eyebrow">2 · Оплата · ДЕМО</span>
      <div class="calc"><span>${d.t === 'sos' && !svcIsEstimated(d.s) ? 'Принятое предложение' : 'Согласованная смета'}</span><span>${tg(base)}</span><span>Сервисный сбор ${pct(RATES.riderFee)}</span><span>${tg(c.fee)}</span><span class="tot">К оплате</span><span class="tot">${tg(c.client)}</span></div>
      <details class="sxexc"><summary>Расчёт для исполнителя (та же формула)</summary><div>Комиссия платформы ${pct(RATES.mechCommission)}: ${tg(c.commission)}</div><div>Выплата исполнителю: ${tg(c.payout)}</div><div>Mechanic Pro (7%) — V1.2, в этом этапе не применяется.</div></details>
      ${o.pay ? `<div class="pstat d6paid" role="status">${svg('CircleCheck', 18)}<div><b>Оплачено · ДЕМО · ${esc(o.pay.id)}</b> ${tg(o.pay.total)} · ${hm(o.pay.at)}. Реального списания не было.</div></div>`
        : !isExecView(d) ? `${errBox6()}<button class="btn primary" data-d6="pay" ${cp.ok ? '' : 'disabled'}>Оплатить ${tg(c.client)} · ДЕМО</button>${!cp.ok ? `<small class="d6why">${esc(cp.why)}</small>` : ''}` : ''}
      <p class="note">${svg('Info', 14)}<span>Платёжная система ${tagK('na')}: нет ввода карты и внешних платёжных вызовов. Повторное нажатие не создаёт второй платёж.</span></p></div>
    ${o.pay && !isExecView(d) ? `<button class="btn primary" data-go="s20" data-deal="${d.key}">${o.review ? 'Ваш отзыв (20)' : 'Оценить исполнителя (20)'}</button>` : ''}`;
  return pageHead('Подтверждение и оплата', `ЭКРАН 19 · ${esc(d6Ids(d).id)} · ДЕМО`, 's19') + `<div class="pbody aform d6">${dealHead(d)}${offline6()}${body}${navRow(d, 's19')}</div>`;
}

/* ---------- 20 · Оценка ---------- */
const TAGS20 = ['Быстро приехал', 'Объяснил работы', 'Цена по смете', 'Аккуратно', 'Рекомендую'];
function render20() {
  const g = d6Gate('s20'); if (g) return g;
  const d = d6Cur(); d6Init(d); if (!isExecView(d)) d.obj.readN = d.obj.msgs.length; const o = d.obj, can = d6Can(d, 'review');
  let body;
  if (o.review) body = `<div class="pstat d6paid" role="status">${svg('CircleCheck', 18)}<div><b>Отзыв отправлен · ДЕМО.</b> ★ ${o.review.stars}${o.review.tags.length ? ` · ${esc(o.review.tags.join(', '))}` : ''}${o.review.text ? `<br>${esc(o.review.text)}` : ''}</div></div><p class="note">${svg('Info', 14)}Повторно оставить отзыв по этому заказу нельзя.</p>`;
  else if (!o.pay) body = `<div class="pstat">${svg('Lock', 18)}<div><b>Оценка недоступна.</b> ${esc(can.why)}.</div></div>`;
  else if (isExecView(d)) body = `<p class="note">${svg('Info', 14)}Отзыв оставляет заказчик.</p>`;
  else body = `<div class="pcard"><span class="eyebrow">Оценка заказа ${esc(d6Ids(d).id)}</span>
      <div class="d6stars" role="radiogroup" aria-label="Оценка">${[1, 2, 3, 4, 5].map((n) => `<button data-d6="star" data-v="${n}" role="radio" aria-checked="${D6.stars === n}" aria-label="${n} из 5" class="${D6.stars >= n ? 'on' : ''}">★</button>`).join('')}</div>
      <div class="sxchips">${TAGS20.map((t) => `<button class="sxchip ${D6.tags.includes(t) ? 'on' : ''}" data-d6="tag" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="afield"><label for="d6-rv">Комментарий · <span id="d6-rvc">${D6.text.length}</span>/500</label><textarea id="d6-rv" data-d6rv maxlength="500">${esc(D6.text)}</textarea></div>
      ${errBox6()}<button class="btn primary" data-d6="review" ${can.ok && D6.stars ? '' : 'disabled'}>Отправить отзыв · ДЕМО</button>${!can.ok ? `<small class="d6why">${esc(can.why)}</small>` : !D6.stars ? '<small class="d6why">Поставьте оценку от 1 до 5</small>' : ''}</div>`;
  return pageHead('Оценка механика', `ЭКРАН 20 · ${esc(d6ExecName(d))} · ДЕМО`, 's20') + `<div class="pbody aform d6">${dealHead(d)}${offline6()}${body}
    <div class="note">${svg('Info', 14)}<span>Отзыв привязан к подтверждённому и оплаченному заказу. Рейтинг и число отзывов в профилях (05, 06) — демо-данные, отдельно от отзывов по заказам прототипа.</span></div>
    <div class="sxrow"><button class="btn secondary" data-go="s36">Заказы и платежи (36)</button><button class="btn secondary" data-go="s03">На карту</button></div></div>`;
}
Object.assign(SCREEN_RENDER, { '17': render17, '18': render18, '19': render19, '20': render20, '21': render21, '22': render22 });

/* ---------- действия ---------- */
document.addEventListener('click', (e) => { const t = e.target.closest('[data-deal],[data-go],[data-act="pback"]'); if (!t) return; D6.err = ''; if (t.dataset.deal) D6.sel = t.dataset.deal; }, true);
root.addEventListener('click', (e) => {
  const t = e.target.closest('[data-d6]'); if (!t) return;
  const a = t.dataset.d6, v = t.dataset.v, d = d6Cur(); if (!d && a !== 'star') return;
  if (a === 'send') { const el = page.querySelector('#d6-in'); const text = (el ? el.value : '').trim(); if (!text) { D6.err = 'Введите сообщение'; } else if (d6Do(d, 'msg', APP.user, { text: text.slice(0, 1000) })) { d.obj.draft = ''; } render(); const n = page.querySelector('#d6-in'); if (n) n.focus(); return; }
  if (a === 'approve') d6Do(d, 'approve', APP.user, { v: +v });
  else if (a === 'confirm' || a === 'pay') d6Do(d, a);
  else if (a === 'star') D6.stars = +v;
  else if (a === 'tag') D6.tags = D6.tags.includes(v) ? D6.tags.filter((x) => x !== v) : [...D6.tags, v];
  else if (a === 'review') { const ta = page.querySelector('#d6-rv'); if (!D6.stars) D6.err = 'Поставьте оценку от 1 до 5'; else if (d6Do(d, 'review', APP.user, { stars: D6.stars, tags: D6.tags.slice(), text: (ta ? ta.value : D6.text).trim().slice(0, 500) })) { D6.stars = 0; D6.tags = []; D6.text = ''; } }
  else if (a === 'ex') {                                             // ТЕСТ: событие исполнителя
    const k = t.dataset.k, exe = d6Exec(d);
    if (k.startsWith('svc:')) svcDo(d.s, k.slice(4), exe);
    else if (k === 'reply') { const n = (d.obj.msgs || []).filter((m) => m.by === 'exe').length; d6Do(d, 'reply', exe, { text: D6_REPLIES[n % D6_REPLIES.length], test: true }); }
    else d6Do(d, k, exe);
    D6.err = '';
  }
  render();
});
page.addEventListener('input', (e) => {
  if (e.target.matches('[data-d6in]')) { const d = d6Cur(); if (d) d.obj.draft = e.target.value.slice(0, 1000); const n = page.querySelector('#d6-cnt'); if (n) n.textContent = e.target.value.length; return; }
  if (e.target.matches('[data-d6rv]')) { D6.text = e.target.value.slice(0, 500); const n = page.querySelector('#d6-rvc'); if (n) n.textContent = D6.text.length; return; }
  if (e.target.matches('[data-d6q]')) { D6.q21 = e.target.value.slice(0, 60); render(); const n = page.querySelector('#d6-q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }
});
/* запрос стоимости из 07: при отправке — новый отдельный контекст сделки; отзыв возможен только до ответа исполнителя */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-sf="send"],[data-sf="withdraw"]'); if (!t) return;
  const p = curMech(); if (!p) return; const q = REQ5[p.id];
  if (t.dataset.sf === 'withdraw' && q && q.deal && q.dst && q.dst !== 'sent') { e.stopImmediatePropagation(); toast('Исполнитель уже ответил — отзыв запроса недоступен, обсудите в чате'); return; }
  if (t.dataset.sf === 'withdraw' && q && q.deal) { if (q.msgs && q.msgs.length > 1) REQ_ARCH.push({ ...deepCopy(q), placeId: p.id, status: 'withdrawn' }); setTimeout(() => { ['deal', 'dst', 'quote', 'estV', 'estOk', 'wo', 'confirmed', 'pay', 'review', 'msgs', 'readN', 'draft', 'requester', 'exec'].forEach((k) => delete q[k]); render(); }, 0); }
  if (t.dataset.sf === 'send') setTimeout(() => {
    const r = REQ5[p.id]; if (!r || r.status !== 'sent' || r.deal) return;
    RQ_SEQ += 1; Object.assign(r, { deal: `RQ-${String(1200 + RQ_SEQ)}`, dst: 'sent', requester: APP.user, exec: COMP[p.id].prov || `place${p.id}`, placeId: p.id });
    d6Init({ t: 'req', q: r, obj: r }); render();
  }, 0);
}, true);
Object.assign(window.__frame, { D6, d6All: () => d6All().map((d) => ({ key: d.key, t: d.t, st: d6Status(d), price: d6Price(d), wo: d.obj.wo ? d.obj.wo.id : null, pay: d.obj.pay || null, review: d.obj.review || null, ver: (d.obj.estV || []).length, ok: (d.obj.estOk || []).map((x) => x.v), msgs: (d.obj.msgs || []).length, req: d6Req(d), exe: d6Exec(d) })), d6Do: (key, k, as, p) => d6Do(d6Find(key), k, as, p), d6Can: (key, k, as) => d6Can(d6Find(key), k, as), d6Sel: (k) => { D6.sel = k; } });
