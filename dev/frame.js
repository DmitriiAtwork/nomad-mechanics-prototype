/* =====================================================================
   Каркас 1.0 единого прототипа: маршрутизация, доступ, история, состояния.
   Выполняется внутри модуля главного экрана DS 1.0.2 (общие S, svg, toast…).
   ===================================================================== */
const SCREENS = __SCREENS__;                                  // реестр 01–55 из инвентаризации
const SCR = Object.fromEntries(SCREENS.map((s) => [s.n, s]));
/* переходы, зависящие от активной роли: общая страница сообщений 21 ведёт в чат своей роли */
const ROLE_OUT = { '21': { rider: ['22'], mechanic: ['48'] } };
/* заказчик видит свои чаты в любой роли: в роли MECHANIC общая страница 21 ведёт и в 48, и в чат своей заявки 22 */
const outFor = (s) => { if (!ROLE_OUT[s.n]) return s.out; const r = ROLE_OUT[s.n][S.role].slice(); if (s.n === '21' && S.role === 'mechanic' && ORDER.requester === APP.user && !ORDER.cancelled && ORDER.status !== 'draft') r.push('22'); return r; };
/* к какой вкладке относится экран (подсветка активной вкладки на вложенных экранах) */
const TAB_OF = { '22': 'chat', '48': 'chat' };
const SCREEN_RENDER = {};                                     // экраны, перенесённые на DS 1.0.2 (этапы 2+)
const STAGE_NAMES = { 1: 'каркас', 2: 'старт и аккаунт', 3: 'SOS', 4: 'профиль и гараж', 5: 'поиск и исполнитель', 6: 'сообщения и заказ райдера', 7: 'роль механика', 8: 'работа механика', 9: 'смета, выполнение, сквозной SOS', 10: 'запчасти', 11: 'ночлег и маршруты', 12: 'бизнес механика' };
/* события, которые переводят экран дальше — не кнопки, а действия другой стороны */
const EVENTS = {
  '07': 'Ответ механика откроет предложение 17 (событие от исполнителя, не кнопка райдера).',
  '15': 'Новые предложения приходят от исполнителей; выбор — действие райдера.',
  '18': 'Переход к оплате 19 — только после отметки «Работы завершены» исполнителем на экране 50.',
  '19': 'Оплата доступна только после подтверждения выполнения исполнителем.',
  '45': 'Статус «В пути» и «На месте» меняет только исполнитель.',
  '50': 'Отметка выполнения меняет статус заказа у райдера (18 → 19).',
};
/* обязательные правила экранов (требования владельца) */
const RULES = {
  '10': 'Экран не тупиковый: звонок по номеру страны, координаты для диктовки, возврат к SOS (09).',
  '11': 'Без интернета запрос не отправляется и не ставится в очередь. SMS-шлюз не реализован. Доступен только звонок в экстренную службу через сотовую сеть, если она есть.',
  '14': 'Отправка только при наличии интернета. Без сети — честное сообщение, без имитации отправки.',
  '52': 'Входы: дашборд механика (41) и профиль механика (54).',
};

/* ---------- 1. Централизованные ставки (демо, настраиваемые) ---------- */
const RATES = { riderFee: 0.05, mechCommission: 0.10, mechProCommission: 0.07 };
function calcOrder(lines, pro = false) {                       // одна формула для обеих сторон
  const works = lines.filter((l) => l.kind === 'work').reduce((s, l) => s + l.price, 0);
  const parts = lines.filter((l) => l.kind === 'part').reduce((s, l) => s + l.price, 0);
  const base = works + parts;
  const fee = Math.round(base * RATES.riderFee);
  const rate = pro ? RATES.mechProCommission : RATES.mechCommission;
  const commission = Math.round(base * rate);
  return { works, parts, base, fee, client: base + fee, rate, commission, payout: base - commission };
}
const pct = (r) => `${+(r * 100).toFixed(2)}%`;               // 0.07 → «7%», без артефактов плавающей точки
const tg = (n) => n.toLocaleString('ru-RU').replace(/ /g, ' ') + ' ₸';

/* ---------- 2. Участники: один аккаунт с ролями + отдельные тестовые пользователи ---------- */
const USERS = {
  ilya: { id: 'ilya', name: 'Ilya Sorokin', ini: 'IS', main: true, note: 'Основной аккаунт прототипа', mechVerified: true, role: 'rider', avail: true, pro: false },
  askar: { id: 'askar', name: 'Askar Nurlanov', ini: 'AN', note: 'Отдельный пользователь · исполнитель в сквозном сценарии', mechVerified: true, role: 'mechanic', avail: true, pro: false },
  ruslan: { id: 'ruslan', name: 'Ruslan Kim', ini: 'RK', note: 'Отдельный пользователь · выездной механик', mechVerified: true, role: 'mechanic', avail: true, pro: true },
};
const APP = { auth: true, user: 'ilya' };
const me = () => USERS[APP.user];
function saveUserState() { const u = me(); u.role = S.role; u.mechVerified = S.mechVerified; u.avail = S.avail; }
function loadUserState() { const u = me(); S.role = u.role; S.mechVerified = u.mechVerified; S.avail = u.avail; }
loadUserState();
function switchParticipant(id) {
  if (!USERS[id] || id === APP.user) return;
  saveUserState(); APP.user = id; loadUserState();
  selected = null; listCtx = null; filter = 'all'; clearRoute();
  NAV_STACK.length = 0; go(homeRoute(), { replace: true });
  refresh(); renderTestChip();
  toast(`Тест: теперь вы — ${me().name}. Это другой пользователь, не смена роли.`);
}

/* ---------- 3. Сквозной заказ: один набор идентификаторов, статусы меняет только нужная сторона ---------- */
const ORDER_STEPS = [
  ['draft', 'Черновик SOS-запроса'], ['sent', 'Запрос отправлен'], ['offered', 'Получено предложение'], ['accepted', 'Исполнитель выбран'],
  ['enroute', 'Исполнитель в пути'], ['onsite', 'Исполнитель на месте'], ['estimate', 'Смета отправлена'], ['approved', 'Смета согласована · создан заказ-наряд'],
  ['inwork', 'Работы выполняются'], ['done', 'Работы завершены'], ['paid', 'Оплачено'], ['closed', 'Взаимные оценки · заказ закрыт'],
];
let ORDER_SEQ = 0;
const orderIds = (n) => ({ sos: `SOS-${45210 + n}`, est: `EST-${45210 + n}-1`, wo: `WO-1202-${String(45 + n).padStart(3, '0')}` });
/* единый сквозной заказ: заказчик назначается при отправке, исполнитель — при выборе предложения */
const ORDER = {
  ...orderIds(0),
  requester: null, executor: null, offers: [], req: null, sentAt: null, updatedAt: null, status: 'draft', cancelled: false, ratedBy: [], log: [],
  lines: [
    { kind: 'work', name: 'Выезд и диагностика', price: 10000 }, { kind: 'work', name: 'Замена цепи и звёзд', price: 12000 },
    { kind: 'part', name: 'Комплект DID 525 ZVM-X + JT 16/42', price: 118000 },
  ],
};
/* действие → кто вправе: сторона заказа + активная роль + (для исполнителя) верификация; из какого статуса и в какой */
const ACTIONS = {
  send:     { side: 'requester', from: 'draft', to: 'sent', label: 'Отправить SOS-запрос', net: true },
  offer:    { side: 'executor', from: ['sent', 'offered'], to: 'offered', label: 'Отправить предложение', net: true },
  accept:   { side: 'requester', from: 'offered', to: 'accepted', label: 'Выбрать исполнителя', net: true },
  depart:   { side: 'executor', from: 'accepted', to: 'enroute', label: 'Выехать к клиенту', net: true },
  arrive:   { side: 'executor', from: 'enroute', to: 'onsite', label: 'Я на месте', net: true },
  estimate: { side: 'executor', from: 'onsite', to: 'estimate', label: 'Отправить смету', net: true },
  approve:  { side: 'requester', from: 'estimate', to: 'approved', label: 'Согласовать смету', net: true },
  start:    { side: 'executor', from: 'approved', to: 'inwork', label: 'Начать работы', net: false },
  complete: { side: 'executor', from: 'inwork', to: 'done', label: 'Отметить работы выполненными', net: true },
  pay:      { side: 'requester', from: 'done', to: 'paid', label: 'Оплатить (демо-платёж)', net: true },
  rateR:    { side: 'requester', from: 'paid', to: null, label: 'Оценить исполнителя', net: true },
  rateE:    { side: 'executor', from: 'paid', to: null, label: 'Оценить клиента', net: true },
  cancel:   { side: 'requester', from: ['sent', 'offered', 'accepted', 'enroute', 'onsite', 'estimate'], to: 'cancelled', label: 'Отменить заявку', net: true },
};
const uname = (id) => (id && USERS[id] ? USERS[id].name : '—');
function canDo(key, as = APP.user) {
  const a = ACTIONS[key]; const u = USERS[as];
  if (!u) return { ok: false, why: 'Нет пользователя' };
  if (as === APP.user && !APP.auth) return { ok: false, why: 'Нужно войти в аккаунт' };
  if (ORDER.cancelled) return { ok: false, why: 'Заявка отменена' };
  const from = [].concat(a.from);
  if (!from.includes(ORDER.status)) return { ok: false, why: `Недоступно в статусе «${(ORDER_STEPS.find((s) => s[0] === ORDER.status) || [0, ORDER.status])[1]}»` };
  const role = as === APP.user ? S.role : u.role;
  const verified = as === APP.user ? S.mechVerified : u.mechVerified;
  if (key === 'send') { /* заказчиком становится отправитель — в любой активной роли */ }
  else if (key === 'offer') {
    if (as === ORDER.requester) return { ok: false, why: 'Нельзя откликнуться на собственную заявку' };
    if (ORDER.offers.some((o) => o.by === as)) return { ok: false, why: 'Предложение уже отправлено' };
  } else if (ORDER[a.side] !== as) return { ok: false, why: a.side === 'executor' ? `Только исполнитель (${uname(ORDER.executor)})` : `Только заказчик (${uname(ORDER.requester)})` };
  if (a.side === 'executor' && (role !== 'mechanic' || !verified)) return { ok: false, why: 'Нужна активная роль MECHANIC и верификация' };
  if (key === 'accept' && !ORDER.offers.length) return { ok: false, why: 'Нет предложений' };
  if (key === 'rateR' && ORDER.ratedBy.includes('requester')) return { ok: false, why: 'Оценка уже оставлена' };
  if (key === 'rateE' && ORDER.ratedBy.includes('executor')) return { ok: false, why: 'Оценка уже оставлена' };
  if (a.net && !online()) return { ok: false, why: 'Нет интернета — действие недоступно, в очередь не ставится' };
  return { ok: true };
}
function newOrder() {
  ORDER_SEQ += 1;
  Object.assign(ORDER, orderIds(ORDER_SEQ), { requester: null, executor: null, offers: [], accepted: null, req: null, sentAt: null, updatedAt: null, status: 'draft', cancelled: false, ratedBy: [], log: [] });
}
function doAction(key, as = APP.user, payload = {}) {
  const c = canDo(key, as); if (!c.ok) { if (as === APP.user) toast(c.why); return false; }
  const a = ACTIONS[key];
  const now = new Date().toISOString(); ORDER.updatedAt = now;
  if (key === 'send') { ORDER.requester = as; ORDER.sentAt = now; ORDER.req = payload.req || ORDER.req; ORDER.status = 'sent'; }
  else if (key === 'offer') { ORDER.offers.push({ by: as, price: payload.price || 15000, eta: payload.eta || 25, type: payload.type || 'mech_site', note: payload.note || '', at: now }); ORDER.status = 'offered'; }
  else if (key === 'accept') { const o = ORDER.offers.find((x) => x.by === payload.by) || ORDER.offers[0]; ORDER.executor = o.by; ORDER.accepted = o; ORDER.status = 'accepted'; }
  else if (key === 'cancel') ORDER.cancelled = true;
  else if (key === 'rateR' || key === 'rateE') { ORDER.ratedBy.push(a.side); if (ORDER.ratedBy.length === 2) ORDER.status = 'closed'; }
  else ORDER.status = a.to;
  ORDER.log.push({ key, by: as, role: as === APP.user ? S.role : USERS[as].role, at: now });
  return true;
}

/* ---------- 4. Маршрутизация и доступ ---------- */
const TABS = {
  rider: [['map', 'Map', 'Карта', 's03'], ['search', 'Search', 'Поиск', 's08'], ['chat', 'MessageCircle', 'Чат', 's21'], ['profile', 'User', 'Профиль', 's32']],
  mechanic: [['map', 'ClipboardList', 'Заявки', 's03'], ['work', 'Wrench', 'Работа', 's41'], ['chat', 'MessageCircle', 'Чат', 's21'], ['profile', 'User', 'Профиль', 's54']],
};
const homeRoute = () => (APP.auth ? 's03' : 's01');
const parseRoute = (h) => { const m = /^#?(s\d\d|registry)$/.exec(h || ''); return m ? m[1] : null; };
function access(route) {
  if (route === 'registry') return { ok: true };
  const s = SCR[route.slice(1)]; if (!s) return { ok: false, why: 'Экран не найден', acts: [['home', 'На главный экран']] };
  if (s.pub) return { ok: true };                               // SOS 09–10: без входа, в любой роли, без сети
  if (!APP.auth) return s.role === 'guest' ? { ok: true } : { ok: false, why: online() ? 'Нужно войти в аккаунт.' : 'Нужно войти в аккаунт. Сейчас нет интернета — вход и регистрация недоступны. Экстренный вызов работает: кнопка SOS.', acts: [['go:s01', 'К приветствию (01)'], ['go:s09', 'SOS']] };
  if (s.role === 'guest') return { ok: false, why: `Вы уже вошли как ${me().name}. Экраны регистрации доступны после выхода.`, acts: [['logout', 'Выйти (демо)'], ['home', 'На карту']] };
  if (s.role === 'mechanic') {
    if (!S.mechVerified) return { ok: false, why: 'Экран роли MECHANIC. Роль механика не активирована или не прошла верификацию.', acts: [['go:s37', 'Стать механиком (37)'], ['home', 'На карту']] };
    if (S.role !== 'mechanic') return { ok: false, why: 'Экран роли MECHANIC. Сейчас активна роль RIDER.', acts: [['role:mechanic', 'Переключиться в MECHANIC'], ['home', 'На карту']] };
  }
  if (s.role === 'rider' && S.role !== 'rider') return { ok: false, why: 'Экран роли RIDER. Сейчас активна роль MECHANIC.', acts: [['role:rider', 'Переключиться в RIDER'], ['home', 'К заявкам']] };
  return { ok: true };
}
const NAV_STACK = [];
/* история: у каждой записи браузера свой номер шага, поэтому «Назад/Вперёд» определяется точно, а не по совпадению адреса */
let current = null, histIdx = 0;
function go(route, opt = {}) {
  if (opt.replace) { history.replaceState({ i: histIdx }, '', '#' + route); if (NAV_STACK.length) NAV_STACK[NAV_STACK.length - 1] = route; else NAV_STACK.push(route); }
  else { histIdx += 1; history.pushState({ i: histIdx }, '', '#' + route); NAV_STACK.push(route); }
  current = route; render();
}
function goBack() {
  if (NAV_STACK.length > 1) history.back();
  else go(APP.auth ? TABS[S.role][0][3] : homeRoute(), { replace: true });
}
function onRoute(e) {
  const parsed = parseRoute(location.hash); const route = parsed || homeRoute();
  const i = e && e.state && typeof e.state.i === 'number' ? e.state.i : null;
  if (i === null) {                                             // первый запуск или адрес введён/изменён вручную
    if (!e) { NAV_STACK.length = 0; NAV_STACK.push(route); history.replaceState({ i: histIdx }, '', '#' + route); }
    else { histIdx += 1; history.replaceState({ i: histIdx }, '', '#' + route); NAV_STACK.push(route); }
  } else if (i < histIdx) { NAV_STACK.splice(Math.max(1, NAV_STACK.length - (histIdx - i)), histIdx - i); NAV_STACK[NAV_STACK.length - 1] = route; histIdx = i; }
  else if (i > histIdx) { NAV_STACK.push(route); histIdx = i; }
  if (!parsed) history.replaceState({ i: histIdx }, '', '#' + route);
  current = route; render();
}
window.addEventListener('popstate', onRoute);

/* ---------- 5. Отрисовка: главный экран (03/05) или страница ---------- */
const page = document.createElement('section'); page.className = 'page'; page.setAttribute('aria-live', 'polite'); root.appendChild(page);
const testChip = document.createElement('button'); testChip.className = 'testchip'; testChip.dataset.act = 'settings'; root.appendChild(testChip);
function renderTestChip() { const u = me(); testChip.classList.toggle('on', APP.auth && !!u.test); root.classList.toggle('testing', APP.auth && !!u.test); testChip.textContent = `ТЕСТ · ${u.name}`; root.querySelectorAll('.brand .avatar').forEach((a) => { a.textContent = u.ini; }); }
function setTab(route) {
  const t = TABS[S.role].find((x) => x[3] === route); if (t) { tab = t[0]; return; }
  const n = route && route.slice(1); if (TAB_OF[n]) { tab = TAB_OF[n]; return; }
  for (let i = NAV_STACK.length - 1; i >= 0; i--) { const r = TABS[S.role].find((x) => x[3] === NAV_STACK[i]); if (r) { tab = r[0]; return; } }
}
let lastRoute = null;
function render() {
  const route = current; const acc = access(route);
  const routeChanged = route !== lastRoute; lastRoute = route;
  setTab(route);
  const onMap = acc.ok && (route === 's03' || route === 's05');
  root.classList.toggle('paged', !onMap);
  page.classList.toggle('on', !onMap);
  if (onMap) {
    page.innerHTML = ''; root.classList.remove('pagenonav');
    if (routeChanged && route === 's05' && selected == null) { const p = visible()[0]; if (p) select(p.id); }
    if (routeChanged && route === 's03' && selected != null) select(null);
    renderNav(); if (map) map.resize(); return;
  }
  const showNav = APP.auth && (!acc.ok || route === 'registry' || TABS[S.role].some((t) => t[3] === route) || (SCR[route.slice(1)] || {}).nav);
  root.classList.toggle('pagenonav', !showNav); page.classList.toggle('nonav', !showNav);
  const n = route.slice(1);
  page.classList.toggle('guest', !APP.auth || n === '01' || n === '02');
  page.innerHTML = !acc.ok ? guardPage(route, acc) : route === 'registry' ? registryPage() : SCREEN_RENDER[n] ? SCREEN_RENDER[n]() : screenPage(SCR[n]);
  if (routeChanged) page.querySelector('.pbody').scrollTop = 0;
  renderNav();
}
const isRoot = (route) => TABS[S.role].some((t) => t[3] === route);
function pageHead(title, sub, route) {
  const back = !isRoot(route) && APP.auth || route === 's02' || route === 'registry';
  return `<header class="phead">${back ? `<button class="ibtn" data-act="pback" aria-label="Назад">${svg('ArrowLeft')}</button>` : '<span style="width:6px"></span>'}
    <div class="ttl"><h2>${esc(title)}</h2><span class="pn">${esc(sub)}</span></div>
    ${route === 's09' ? '' : '<button class="sosbtn" data-act="sos" aria-label="SOS: экстренная и техническая помощь">SOS</button>'}</header>`;
}
function goRow(n, note) {
  const s = SCR[n]; const a = access('s' + n);
  return `<button class="go" data-go="s${n}"><span class="nb">${n}</span><span><b>${esc(s.t)}</b><small>${esc(note || s.b)}</small></span><span class="lk">${a.ok ? svg('ChevronRight', 18) : svg('Lock', 14) + 'нет доступа'}</span></button>`;
}
function screenPage(s) {
  const st = s.status === 'ds' ? 'Реализован в DS 1.0.2' : s.status === 'partial' ? 'Частично покрыт DS 1.0.2' : 'Ещё не перенесён на DS 1.0.2';
  const nice = (x) => (/^демо$/i.test(x) ? 'Данные и действия экрана демонстрационные' : x);
  const kinds = [['real', 'Реально', s.k.real], ['demo', 'Демо', s.k.demo.map(nice)], ['none', 'Не реализовано', s.k.none]].filter((x) => x[2].length);
  const extra = s.n === '10' ? `<div class="pcard"><span class="eyebrow">Действия (работают уже сейчас)</span>
      <a class="btn danger" href="tel:${SOS_NUMBERS_FOR()}">${svg('PhoneCall', 18)}Позвонить ${SOS_NUMBERS_FOR()}</a>
      <div class="note">${svg('Info', 14)}Звонок — через сотовую сеть, если она есть. Координаты для диктовки: ${fmtLL(here())}${S.gps.mode === 'real' ? '' : ' (ДЕМО-координаты)'}</div>
      <button class="btn secondary" data-act="sos">Открыть панель SOS (М6)</button></div>` : '';
  return pageHead(s.t, `ЭКРАН ${s.n} · ${s.code} · ${s.role === 'any' ? `ОБЩИЙ · ${S.role === 'mechanic' ? 'MECHANIC' : 'RIDER'}` : s.role === 'mechanic' ? 'MECHANIC' : s.role === 'rider' ? 'RIDER' : s.who.toUpperCase()}`, 's' + s.n) + `<div class="pbody">
    <div class="pstat">${svg(s.status === 'stub' ? 'Hourglass' : 'CircleCheck', 18)}<div><b>${st}.</b> ${s.status === 'stub' ? `Перенос — этап ${s.stage} плана (${STAGE_NAMES[s.stage]}). Ниже — паспорт экрана из реестра.` : 'Доработка — по плану.'}</div></div>
    ${RULES[s.n] ? `<div class="pstat" style="background:transparent;box-shadow:inset 0 0 0 1px var(--line-2)">${svg('ShieldAlert', 18)}<div><b>Обязательное правило.</b> ${esc(RULES[s.n])}</div></div>` : ''}
    ${extra}
    <div class="pcard"><span class="eyebrow">Назначение</span><p>${esc(s.p)}.</p><span class="eyebrow" style="margin-top:6px">Основные функции</span><ul>${s.f.split(/[;,]\s+(?![^()]*\))/).map((x) => `<li>${esc(x.trim())}</li>`).join('')}</ul></div>
    ${kinds.length ? `<div class="pcard"><span class="eyebrow">Реальные функции · демо · не реализовано</span><div class="kinds">${kinds.map(([c, l, xs]) => xs.map((x) => `<div class="kind"><span class="k ${c}">${l}</span><span>${esc(x)}</span></div>`).join('')).join('')}</div></div>` : ''}
    <div class="ofl"><div><small>Онлайн</small>${esc(s.on)}</div><div><small>Без интернета</small>${esc(s.off)}</div></div>
    ${EVENTS[s.n] ? `<div class="note">${svg('Info', 14)}${esc(EVENTS[s.n])}</div>` : ''}
    <div class="grp"><span class="eyebrow">Переходы с экрана · ${outFor(s).length}${ROLE_OUT[s.n] ? ` · для роли ${S.role.toUpperCase()}` : ''}</span><div class="golist">${outFor(s).map((n) => goRow(n)).join('') || '<p class="note">Возврат — кнопкой «Назад». Дальнейший переход — по событию (см. выше).</p>'}</div></div>
    <div class="note">${svg('Layers', 14)}Компоненты DS 1.0.2: ${esc(s.c)}</div>
    <details class="ref"><summary>Исходный макет · старый стиль · только справка</summary><img loading="lazy" src="ref/${s.n}.jpg" alt="Исходный макет экрана ${s.n}" onerror="this.replaceWith(document.createTextNode('Макет не найден'))"></details>
  </div>`;
}
const SOS_NUMBERS_FOR = () => { const c = countryCode(); return c === 'GE' ? '112' : '112'; };
function guardPage(route, acc) {
  const s = SCR[(route || '').slice(1)];
  return pageHead(s ? s.t : 'Нет доступа', s ? `ЭКРАН ${s.n} · ДОСТУП ОГРАНИЧЕН` : 'ДОСТУП', route) + `<div class="pbody guard">
    <span style="color:var(--mute)">${svg('Lock', 28)}</span><h3>Нет доступа к экрану</h3><p style="margin:0;font-size:15px;line-height:1.5">${esc(acc.why)}</p>
    <div class="note">${svg('Info', 14)}Прямая ссылка не обходит ограничения роли, верификации и входа.</div>
    ${acc.acts.map(([a, l], i) => `<button class="btn ${i ? 'secondary' : 'primary'}" data-guard="${a}">${esc(l)}</button>`).join('')}</div>`;
}
function registryPage() {
  let blk = null, html = '';
  for (const s of SCREENS) {
    if (s.b !== blk) { blk = s.b; html += `<div class="blk">${esc(blk)}</div>`; }
    const a = access('s' + s.n);
    html += `<button class="go" data-go="s${s.n}"><span class="nb">${s.n}</span><span><b>${esc(s.t)}</b><small>${s.code} · ${s.role === 'guest' ? 'гость' : s.role === 'any' ? 'любая роль' : s.role.toUpperCase()}${s.ver ? ' · верификация' : ''} · этап ${s.stage}</small></span><span style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><span class="st ${s.status}">${s.status === 'ds' ? 'DS 1.0.2' : s.status === 'partial' ? 'частично' : 'каркас'}</span>${a.ok ? '' : `<span class="lk">${svg('Lock', 12)}закрыт</span>`}</span></button>`;
  }
  return pageHead('Реестр экранов', `55 ЭКРАНОВ · ${me().name.toUpperCase()} · ${S.role.toUpperCase()}`, 'registry') + `<div class="pbody">
    <div class="note">${svg('Info', 14)}Нумерация 01–55 исходная. Прямой адрес экрана: #s01 … #s55. Замок — экран закрыт для текущего участника, роли или без входа.</div>
    <div class="reg">${html}</div>
    <div class="pcard"><span class="eyebrow">Модальные окна DS 1.0.2 (вне нумерации)</span><ul><li>М1 Настройки — аватар на карте, раздел профиля</li><li>М2 Соединение и карта</li><li>М3 Офлайн-карты</li><li>М4 GPS</li><li>М5 Слои</li><li>М6 SOS</li><li>М7 Ворота верификации</li></ul></div></div>`;
}
function orderPanel() {
  const ex = ORDER.executor && USERS[ORDER.executor]; const c = calcOrder(ORDER.lines, !!(ex && ex.pro));
  const idx = ORDER_STEPS.findIndex((s) => s[0] === ORDER.status);
  return head('Сквозной заказ (тест)', 'settings') + `<div class="dbody">
    <div class="note">${svg('Info', 14)}Единые идентификаторы для обеих сторон. Статус меняет только та сторона, которой принадлежит действие: заказчик — в любой роли, исполнитель — в роли MECHANIC с верификацией. Данные демо.</div>
    <div class="calc"><span>Запрос</span><span>#${ORDER.sos}</span><span>Смета</span><span>${ORDER.est}</span><span>Заказ-наряд</span><span>${ORDER.wo}</span>
      <span>Заказчик</span><span>${uname(ORDER.requester)}</span><span>Исполнитель</span><span>${uname(ORDER.executor)}</span></div>
    <div class="grp"><span class="eyebrow">Статус${ORDER.cancelled ? ' · ОТМЕНЕНА' : ''}</span><div class="otl">${ORDER_STEPS.map(([k, l], i) => `<div class="s ${i < idx ? 'done' : i === idx ? 'cur' : ''}"><i></i><span>${l}</span><small>${(ORDER.log.find((x) => ACTIONS[x.key].to === k) || {}).by ? USERS[ORDER.log.find((x) => ACTIONS[x.key].to === k).by].ini : ''}</small></div>`).join('')}</div></div>
    <div class="grp"><span class="eyebrow">Действия для: ${me().name} · ${S.role.toUpperCase()}</span><div class="oact">${Object.keys(ACTIONS).map((k) => { const r = canDo(k); return `<button data-act="oact" data-k="${k}" ${r.ok ? '' : 'disabled'}><span>${ACTIONS[k].label}<small>${r.ok ? 'доступно' : esc(r.why)}</small></span>${r.ok ? svg('ChevronRight', 16) : svg('Lock', 14)}</button>`; }).join('')}</div></div>
    <div class="grp"><span class="eyebrow">Расчёт — одна формула для обеих сторон</span><div class="calc">
      <span>Работы</span><span>${tg(c.works)}</span><span>Запчасти</span><span>${tg(c.parts)}</span>
      <span>Сбор райдера ${pct(RATES.riderFee)}</span><span>${tg(c.fee)}</span><span class="tot">Райдер платит</span><span class="tot">${tg(c.client)}</span>
      <span>Комиссия ${pct(c.rate)}${ex && ex.pro ? ' (Mechanic Pro)' : ''}</span><span>−${tg(c.commission)}</span><span class="tot">Механик получает</span><span class="tot">${tg(c.payout)}</span></div>
      <div class="note">${svg('Info', 14)}Ставки демо и задаются в одном месте: сбор райдера ${pct(RATES.riderFee)}, комиссия ${pct(RATES.mechCommission)}, Mechanic Pro ${pct(RATES.mechProCommission)}.</div></div>
    <button class="btn secondary" data-act="oreset">Сбросить сценарий</button></div>`;
}

/* ---------- 6. Связка с главным экраном ---------- */
renderNav = function () {                                     // та же разметка DS, новые маршруты вкладок
  $('.nav').innerHTML = (APP.auth ? TABS[S.role] : []).map(([k, i, l, r]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}" data-route="${r}" aria-current="${tab === k ? 'page' : 'false'}">${svg(i, 24, 1.8)}${l}${k === 'chat' && !online() ? '<span class="nbadge">нет сети</span>' : ''}</button>`).join('');
};
const _setRole = setRole;
setRole = function (r) {
  const before = S.role; _setRole(r);
  if (S.role !== before) { saveUserState(); NAV_STACK.length = 0; if (current === 's03' || current === 's05') { render(); } else render(); }
};
root.addEventListener('click', (e) => {
  const sosB = e.target.closest('[data-act="sos"],[data-act="verifygate"]');
  if (sosB) { e.stopImmediatePropagation(); if (drawerView) closeDrawer(); go(sosB.dataset.act === 'sos' ? 's09' : 's37'); return; }
  const t = e.target.closest('[data-go],[data-guard],[data-act="pback"],[data-act="registry"],[data-act="oact"],[data-act="oreset"],[data-act="order"],[data-act="logout"],[data-act="login"],[data-act="myprofile"],[data-user],[data-tab]');
  if (!t) return;
  if (t.dataset.tab) { e.stopImmediatePropagation(); if (t.dataset.tab === 'map' && selected != null) select(null); go(t.dataset.route); return; }
  e.stopImmediatePropagation();
  const d = t.dataset;
  if (d.go) go(d.go);
  else if (d.guard) {
    const g = d.guard;
    if (g === 'home') go(homeRoute()); else if (g.startsWith('go:')) go(g.slice(3));
    else if (g.startsWith('role:')) { setRole(g.slice(5)); render(); }
    else if (g === 'logout') { if (window.__frame.resetAuth) { window.__frame.resetAuth(); window.__frame.resetReg(); } APP.auth = false; NAV_STACK.length = 0; go('s01', { replace: true }); }
  }
  else if (d.act === 'pback') goBack();
  else if (d.act === 'registry') { closeDrawer(); go('registry'); }
  else if (d.act === 'myprofile') { closeDrawer(); go(S.role === 'mechanic' ? 's54' : 's32'); }
  else if (d.act === 'order') { drawerView = 'order'; drawer.classList.add('on'); dpanel.innerHTML = orderPanel(); }
  else if (d.act === 'oact') { doAction(d.k, APP.user, d.k === 'send' ? { req: ORDER.req || { cat: 'other', help: 'mech_site', demo: true } } : {}); dpanel.innerHTML = orderPanel(); }
  else if (d.act === 'oreset') { Object.assign(ORDER, { requester: null, executor: null, offers: [], accepted: null, req: null, status: 'draft', cancelled: false, ratedBy: [], log: [] }); dpanel.innerHTML = orderPanel(); }
  else if (d.act === 'logout') { closeDrawer(); if (window.__frame.resetAuth) { window.__frame.resetAuth(); window.__frame.resetReg(); } APP.auth = false; NAV_STACK.length = 0; go('s01', { replace: true }); refresh(); }
  else if (d.act === 'login') { APP.auth = true; NAV_STACK.length = 0; go('s03', { replace: true }); refresh(); }
  else if (d.user) { closeDrawer(); switchParticipant(d.user); }
}, true);
/* дополнения панели настроек: профиль, тестирование, реестр, выход */
const _renderDrawer = renderDrawer;
renderDrawer = function () {
  if (drawerView === 'order') { dpanel.innerHTML = orderPanel(); return; }
  _renderDrawer();
  if (drawerView !== 'settings') return;
  const b = dpanel.querySelector('.dbody'); if (!b) return;
  const u = me();
  b.querySelectorAll('.avatar').forEach((a) => { a.textContent = u.ini; });
  const nm = b.querySelector('b'); if (nm) nm.textContent = u.name;
  const extra = document.createElement('div'); extra.className = 'grp';
  extra.innerHTML = `<div class="eyebrow">Каркас прототипа</div>
    <button class="rowx" data-act="myprofile"><span>${svg('User', 20)}</span><span><b>Мой профиль</b><small>Экран ${S.role === 'mechanic' ? '54 · профиль механика' : '32 · профиль и роли'}</small></span>${svg('ChevronRight', 18)}</button>
    <button class="rowx" data-act="registry"><span>${svg('ClipboardList', 20)}</span><span><b>Реестр 55 экранов</b><small>Прямые адреса #s01–#s55 с проверкой доступа</small></span>${svg('ChevronRight', 18)}</button>
    <button class="rowx" data-act="order"><span>${svg('Route', 20)}</span><span><b>Сквозной заказ (тест)</b><small>#${ORDER.sos} · ${(ORDER_STEPS.find((s) => s[0] === ORDER.status) || [])[1]}${ORDER.cancelled ? ' · отменён' : ''}</small></span>${svg('ChevronRight', 18)}</button>
    <button class="rowx" data-act="logout"><span>${svg('X', 20)}</span><span><b>Выйти (демо)</b><small>Проверка экранов 01–02 и закрытых адресов</small></span><span></span></button>`;
  const test = document.createElement('div'); test.className = 'grp';
  test.innerHTML = `<div class="eyebrow">Тестирование · участник сценария</div>
    <div class="note">${svg('Users', 14)}Это смена пользователя для проверки обеих сторон заказа, а не переключение ролей одного аккаунта.</div>
    ${Object.values(USERS).map((x) => `<button class="rowx" data-user="${x.id}" ${x.id === APP.user ? 'aria-current="true"' : ''}><span class="avatar" style="width:28px;height:28px;font-size:10px">${x.ini}</span><span><b>${x.name}</b><small>${x.note}</small></span><span class="tagx ${x.id === APP.user ? 'ok' : ''}">${x.id === APP.user ? 'сейчас' : 'выбрать'}</span></button>`).join('')}`;
  const ver = b.lastElementChild;
  b.insertBefore(extra, b.children[1]); b.insertBefore(test, ver);
};
const _refresh = refresh;
refresh = function () { _refresh(); saveUserState(); if (current) render(); renderTestChip(); };
renderTestChip();
/* открытый API для автотестов (только чтение и тестовые действия) */
window.__frame = { newOrder, uname, pct, outFor, SCREENS, access, go, ORDER, canDo, doAction, calcOrder, RATES, USERS, APP, stack: NAV_STACK, current: () => current, S, switchParticipant, setRole: (r) => setRole(r) };
