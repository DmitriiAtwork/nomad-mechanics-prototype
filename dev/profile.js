/* =====================================================================
   Этап 4 · экраны 32–36 на DS 1.0.2.
   32 профиль и роли · 33 гараж · 34 мотоцикл и сервисная история · 35 настройки, репутация, безопасность · 36 заказы и платежи.
   Данные: единый аккаунт (USERS[APP.user]), гараж, архив SOS-заявок, настройки.
   Метки: РЕАЛЬНО — работает в прототипе на данных вкладки; ДЕМО — демонстрационные данные; НЕ РЕАЛИЗОВАНО — функции нет.
   ===================================================================== */
const PK = { real: 'Работает', demo: 'ДЕМО', na: 'Не реализовано' };
const tagK = (k) => `<span class="pk ${k}">${PK[k]}</span>`;
let BIKE_SEQ = 100;
function ensureBikes(u) { (u.garage || (u.garage = [])).forEach((b) => { if (!b.id) { BIKE_SEQ += 1; b.id = `B${BIKE_SEQ}`; } }); return u.garage; }
/* демо-данные основного аккаунта (помечены) */
Object.assign(USERS.ilya.garage[0], { cls: 'adv', pwr: 'ice', id: 'B1', plate: 'GE 7781 TB', vin: 'JH2SD1013NK200481', demoHistory: [
  { date: '2026-10-02', title: 'ТО-40 000: масло, фильтры, свечи', by: 'Moto Centre Tbilisi', amount: '€310' },
  { date: '2026-06-14', title: 'Замена передних колодок', by: 'Biker Nest, Ош', amount: '18 000 ₸' }] });
Object.assign(USERS.ilya.garage[1], { id: 'B2', plate: '—', vin: 'VBKTU7400MM731122', note: 'хранится дома', demoHistory: [{ date: '2026-04-03', title: 'ТО-30 000', by: 'KTM Riga', amount: '€240' }] });
Object.assign(USERS.ilya, { primary: 'B1', since: '2025-03-14', mechStatus: 'verified', demoStats: { km: 18640, countries: 11, helped: 7, rating: 4.9 } });
Object.values(USERS).forEach((u) => { ensureBikes(u); if (!u.mechStatus) u.mechStatus = u.mechVerified ? 'verified' : 'none'; });
APP.notif = { sos: true, status: true, chat: true, promo: false };
APP.privacy = { loc: 'order', hidePhone: true, garage: true };
APP.bikeSel = null;
const DEMO_ORDERS = {
  ilya: [
    { sos: 'SOS-44966', date: '2026-11-30', demo: true, cat: 'chain', bike: 'B1', status: 'closed', services: [{ kind: 'mobile', by: 'Askar Nurlanov', status: 'done', offer: 15000, estimate: 133000 }] },
    { sos: 'SOS-44102', date: '2026-11-19', demo: true, cat: 'wheels', bike: 'B1', status: 'closed', services: [{ kind: 'tow', by: 'Alatau Moto Tow', status: 'delivered', offer: 21660 }, { kind: 'workshop', by: 'Steppe Moto Works', status: 'done', offer: 10000, estimate: 7000 }] },
  ],
};
const DEMO_PAYMENTS = { ilya: [['2026-11-30', 'Askar Nurlanov · замена цепи и звёзд', 'P-88201', '−139 650 ₸'], ['2026-11-28', 'Nomad Moto Camp · 2 ночи', 'P-88120', '−8 000 ₸'], ['2026-11-19', 'Steppe Moto Works · ремонт прокола', 'P-87310', '−7 350 ₸'], ['2026-10-02', 'Moto Centre Tbilisi · ТО-40 000', 'P-85002', '−€310']] };

/* ---------- архив заявок: при создании новой заявки прежняя сохраняется в истории ---------- */
const HISTORY = [];
const deepCopy = (o) => JSON.parse(JSON.stringify(o));
const _newOrder = newOrder;
newOrder = function () { if (ORDER.status !== 'draft' && ORDER.requester) HISTORY.unshift(deepCopy(ORDER)); _newOrder(); };
const myOrders = () => {
  const list = [];
  if (ORDER.requester === APP.user && ORDER.status !== 'draft') list.push({ o: ORDER, live: true });
  HISTORY.filter((o) => o.requester === APP.user).forEach((o) => list.push({ o, live: false }));
  return list;
};
const isActiveOrder = (o) => !o.cancelled && o.status !== 'closed' && o.status !== 'draft';
const sameBike = (a, b) => !!(a && b && ((a.id && b.id && a.id === b.id) || (!a.id || !b.id) && a.brand === b.brand && a.model === b.model));
const bikeName = (b) => (b ? `${b.brand} ${b.model}` : '—');
const dmy = (iso) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const fmtKmP = (n) => (n || n === 0 ? `${Number(n).toLocaleString('ru-RU').replace(/ /g, ' ')} км` : '—');
const svcStatusRu = (k) => (XT.ru.st[k] || k);
const svcCur = (s) => svcPrice(s);                            // одна функция цены для 16, 18, 19 и 36

/* ---------- общие элементы ---------- */
let P_ERR = '', P_MODAL = null, P_TAB36 = 'active', P_EDIT = null, P_OPEN = {};
const pHead = (title, sub, route) => pageHead(title, sub, route);
const pErr = () => (P_ERR ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(P_ERR)}</div></div>` : '');
const pModal = () => (P_MODAL ? `<div class="sxmodal" role="dialog" aria-modal="true"><div class="sxcard">${P_MODAL}</div></div>` : '');
const prow = (act, icon, title, sub, tag, extra = '') => `<button class="rowx" ${act}><span>${svg(icon, 20)}</span><span><b>${title}</b><small>${sub}</small></span>${tag || svg('ChevronRight', 18)}</button>${extra}`;
const sw = (key, on, label, sub, dis) => `<button class="rowx" data-p="toggle" data-v="${key}" role="switch" aria-checked="${on}" ${dis ? 'disabled' : ''}><span></span><span><b>${label}</b><small>${sub}</small></span><span class="tg ${on ? 'on' : ''}"></span></button>`;
const legend = () => `<div class="pleg">${tagK('real')}<span>в прототипе на данных этой вкладки</span>${tagK('demo')}<span>демонстрационные данные</span>${tagK('na')}<span>функции нет</span></div>`;
const rerenderP = () => render();

/* ---------- 32 · Профиль и роли ---------- */
function render32() {
  const u = me(), g = ensureBikes(u), orders = myOrders(), act = orders.filter((x) => isActiveOrder(x.o)).length;
  const ms = u.id === APP.user ? (S.mechVerified ? 'verified' : u.mechStatus) : u.mechStatus;
  const mechLabel = { verified: 'Верифицирован · ДЕМО', pending: 'Анкета на проверке', draft: 'Анкета: черновик', returned: 'Анкета возвращена на исправление', none: 'Не активирована' }[ms] || 'Не активирована';
  const st = u.demoStats;
  return pHead('Профиль', `ЭКРАН 32 · ЕДИНЫЙ АККАУНТ · ${S.role === 'mechanic' ? 'MECHANIC' : 'RIDER'}`, 's32') + `<div class="pbody aform">
    <div class="pprof"><span class="avatar" style="width:64px;height:64px;font-size:18px">${esc(u.ini)}</span><div>
      ${P_EDIT === 'name' ? `<div class="afield"><label for="p-name">Имя</label><input id="p-name" data-pf="name" maxlength="40" value="${esc(u.name)}"></div><div class="sxrow"><button class="btn primary" data-p="savename">Сохранить</button><button class="btn secondary" data-p="canceledit">Отмена</button></div>`
        : `<b>${esc(u.name)}</b><small>${u.cc ? esc(fullPhone(u.cc, APP.privacy.hidePhone ? '•• ••• ' + u.phone.slice(-4) : fmtPhone(u.cc, u.phone))) : 'Телефон не указан'}${u.since ? ` · с ${dmy(u.since)}` : ''}</small><button class="alink" data-p="editname">Изменить имя</button>`}
    </div></div>${pErr()}
    <div class="pcard"><span class="eyebrow">Роли · один аккаунт</span>
      <div class="arole on">${svg('Bike', 18)}<span><b>RIDER</b> — помощь, гараж, заказы</span><span class="tagx ok">активна</span></div>
      <div class="arole ${ms === 'verified' ? 'on' : ''}">${svg(ms === 'verified' ? 'Wrench' : 'Lock', 18)}<span><b>MECHANIC</b> — ${mechLabel}</span><span class="tagx ${ms === 'verified' ? 'ok' : ''}">${ms === 'verified' ? 'доступна' : ms === 'pending' ? 'проверка' : ms === 'returned' ? 'исправить' : ms === 'draft' ? 'черновик' : 'нет'}</span></div>
      ${ms === 'verified' ? `<div class="mrole"><span>Роль: <b>доступна</b></span><span>Проверка: ${tagK('demo')} документы, сертификаты и квалификация не проверялись</span></div>` : ''}
      <span class="eyebrow" style="margin-top:6px">Активная роль</span>
      <div class="seg"><button class="${S.role === 'rider' ? 'on' : ''}" data-role="rider">${svg('Bike', 18)}RIDER</button><button class="${S.role === 'mechanic' ? 'on' : ''}" data-role="mechanic">${svg(ms === 'verified' ? 'Wrench' : 'Lock', 18)}MECHANIC</button></div>
      ${ms === 'verified' ? `<button class="alink" data-go="s40">Статус проверки механика (40)</button>` : `<button class="btn secondary" data-go="s37">${ms === 'none' ? 'Стать механиком: анкета и верификация (37)' : `Анкета механика: ${mechLabel.toLowerCase()} (37)`}</button>`}
      <div class="note">${svg('Info', 14)}Гараж, заказы и история общие для обеих ролей. Роль меняет нижнюю навигацию, маркеры и действия.</div></div>
    <div class="pstats"><div><b>${orders.length}</b><small>заявок ${tagK('real')}</small></div><div><b>${g.length}</b><small>мотоциклов ${tagK('real')}</small></div>
      ${st ? `<div><b>${st.km.toLocaleString('ru-RU')}</b><small>км в пути ${tagK('demo')}</small></div><div><b>${st.countries}</b><small>стран ${tagK('demo')}</small></div>` : ''}</div>
    <div class="golist">
      ${prow('data-go="s33"', 'Bike', 'Мой гараж', g.length ? `${g.length} · основной: ${esc(bikeName(g.find((b) => b.id === u.primary) || g[0]))}` : 'Пусто — добавьте мотоцикл')}
      ${prow('data-go="s36"', 'ClipboardList', 'Заказы и платежи', act ? `Активных заявок: ${act}` : `Заявок: ${orders.length + (DEMO_ORDERS[u.id] || []).length}`)}
      ${prow('data-go="s35"', 'Settings2', 'Настройки, репутация и безопасность', 'Язык, тема, уведомления, офлайн-карты, приватность')}
      ${prow('data-go="s30"', 'Route', 'Маршруты и офлайн', 'Экран 30 · этап 11', '<span class="tagx">этап 11</span>')}
      ${prow('data-go="s55"', 'Warehouse', 'Для бизнеса', 'Экран 55 · этап 12', '<span class="tagx">этап 12</span>')}
    </div>
    ${legend()}
    <button class="btn secondary" data-act="logout">Выйти (демо)</button>
  </div>`;
}

/* ---------- 33 · Гараж ---------- */
const bikeForm = (b, idp) => `<div class="pform">
  <div class="afield"><label for="${idp}-brand">Марка</label><select id="${idp}-brand" data-pf="brand"><option value="">—</option>${BRANDS.map((x) => `<option ${b.brand === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
  <div class="afield"><label for="${idp}-model">Модель</label><input id="${idp}-model" data-pf="model" maxlength="40" value="${esc(b.model || '')}"></div>
  <div class="arow2"><div class="afield"><label for="${idp}-year">Год</label><input id="${idp}-year" data-pf="year" inputmode="numeric" maxlength="4" value="${esc(b.year || '')}"></div>
    <div class="afield"><label for="${idp}-km">Пробег, км</label><input id="${idp}-km" data-pf="km" inputmode="numeric" maxlength="6" value="${esc(b.km ?? '')}"></div></div>
  <div class="arow2"><div class="afield"><label for="${idp}-plate">Госномер</label><input id="${idp}-plate" data-pf="plate" maxlength="12" value="${esc(b.plate && b.plate !== '—' ? b.plate : '')}"></div>
    <div class="afield"><label for="${idp}-vin">VIN</label><input id="${idp}-vin" data-pf="vin" maxlength="17" value="${esc(b.vin || '')}"></div></div>
  <div class="arow2"><div class="afield"><label for="${idp}-cls">Класс · необязательно</label><select id="${idp}-cls" data-pf="cls"><option value="">Не указан</option>${CLS.map(([k, l]) => `<option value="${k}" ${b.cls === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="afield"><label for="${idp}-pwr">Силовая установка · необязательно</label><select id="${idp}-pwr" data-pf="pwr"><option value="">Не указана</option>${PWR.map(([k, l]) => `<option value="${k}" ${b.pwr === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div></div>`;
let FORM = {};
function render33() {
  const u = me(), g = ensureBikes(u);
  const active = myOrders().find((x) => isActiveOrder(x.o));
  return pHead('Мой гараж', `ЭКРАН 33 · ${g.length} МОТО · ${tagTxt('real')}`, 's33') + `<div class="pbody aform">
    ${g.length ? g.map((b) => `<div class="pbike ${b.id === u.primary ? 'main' : ''}">
        <button class="pbmain" data-p="openbike" data-v="${b.id}"><span class="pbico">${svg('Bike', 22)}</span><span><b>${esc(bikeName(b))}</b><small>${b.year || '—'} · ${fmtKmP(b.km)}${b.plate && b.plate !== '—' ? ` · ${esc(b.plate)}` : ''}</small>
          ${active && sameBike(active.o.req && active.o.req.bike, b) ? `<small class="pact">${svg('Siren', 12)} Активная SOS-заявка #${active.o.sos}</small>` : ''}</span>${svg('ChevronRight', 18)}</button>
        <div class="pbact">${b.id === u.primary ? `<span class="tagx ok">основной</span>` : `<button class="alink" data-p="primary" data-v="${b.id}">Сделать основным</button>`}
          <button class="alink" data-p="sosbike" data-v="${b.id}">Запросить помощь</button></div></div>`).join('')
      : `<div class="pstat">${svg('Bike', 18)}<div><b>Гараж пуст.</b> Добавьте мотоцикл — механики в SOS увидят марку и сервисную историю.</div></div>`}
    ${P_EDIT === 'add' ? `<div class="pcard"><span class="eyebrow">Новый мотоцикл</span>${bikeForm(FORM, 'nb')}${pErr()}<div class="sxrow"><button class="btn primary" data-p="addsave">Добавить</button><button class="btn secondary" data-p="canceledit">Отмена</button></div></div>`
      : `<button class="btn primary" data-p="addbike">${svg('Plus', 18)}Добавить мотоцикл</button>`}
    <div class="note">${svg('Info', 14)}<span>Гараж общий для ролей RIDER и MECHANIC. Мотоцикл выбирается на шаге 1 SOS-заявки; «Запросить помощь» откроет мастер с этим мотоциклом. ${tagK('real')} Данные хранятся в этой вкладке; синхронизация с сервером ${tagK('na')}</span></div>
  </div>${pModal()}`;
}
const tagTxt = (k) => ({ real: 'РАБОТАЕТ', demo: 'ДЕМО', na: 'НЕ РЕАЛИЗОВАНО' }[k]);

/* ---------- 34 · Мотоцикл и сервисная история ---------- */
const REGS = [['Масло и фильтр', 8000, 4520], ['Цепь и звёзды', 25000, 18420], ['Воздушный фильтр', 16000, 4520], ['Тормозная жидкость', 24000, 24620]];
function bikeHistory(b) {
  const out = [];
  myOrders().forEach(({ o, live }) => {
    if (!sameBike(o.req && o.req.bike, b)) return;
    (o.services || []).forEach((s) => {
      if (s.cancelled && !s.executor) return;
      out.push({ date: o.sentAt, title: `${XT.ru.svc[s.kind]} · ${XT.ru.st[s.cancelled ? 'cancelled' : s.status]}`, by: s.executor ? exName(s.executor) : '—', amount: s.executor ? tg(svcCur(s)) : '—', order: o.sos, live, res: s.result ? `пробег ${fmtKmP(s.result.km)} · ${s.result.text.slice(0, 80)}` : '', est: s.estimate && ['approved', 'inwork', 'done'].includes(s.status) ? `оценка ${tg(s.accepted.price)} → смета ${tg(s.estimate.amount)}` : '' });
    });
  });
  return out;
}
function render34() {
  const u = me(), g = ensureBikes(u);
  const b = g.find((x) => x.id === APP.bikeSel) || g.find((x) => x.id === u.primary) || g[0];
  if (!b) return pHead('Мотоцикл', 'ЭКРАН 34', 's34') + `<div class="pbody aform"><div class="pstat">${svg('Bike', 18)}<div>В гараже нет мотоциклов.</div></div><button class="btn primary" data-go="s33">Открыть гараж</button></div>`;
  APP.bikeSel = b.id;
  const hist = bikeHistory(b), demo = b.demoHistory || [];
  return pHead(bikeName(b), `ЭКРАН 34 · ${b.year || '—'} · ${b.id === u.primary ? 'ОСНОВНОЙ' : 'ГАРАЖ'}`, 's34') + `<div class="pbody aform">
    ${P_EDIT === 'bike' ? `<div class="pcard"><span class="eyebrow">Редактирование</span>${bikeForm(FORM, 'eb')}${pErr()}<div class="sxrow"><button class="btn primary" data-p="editsave">Сохранить</button><button class="btn secondary" data-p="canceledit">Отмена</button></div></div>`
      : `<div class="pcard"><div class="calc"><span>Марка</span><span>${esc(b.brand)}</span><span>Модель</span><span>${esc(b.model)}</span><span>Год</span><span>${b.year || '—'}</span><span>Пробег</span><span>${fmtKmP(b.km)}</span><span>Госномер</span><span>${esc(b.plate || '—')}</span><span>VIN</span><span>${esc(b.vin || '—')}</span><span>Класс</span><span>${b.cls ? esc(CLS_L[b.cls]) : 'не указан'}</span><span>Силовая установка</span><span>${b.pwr ? esc(PWR_L[b.pwr]) : 'не указана'}</span></div>
        <div class="sxrow3"><button class="btn secondary" data-p="editbike">Изменить</button>${b.id === u.primary ? '' : `<button class="btn secondary" data-p="primary" data-v="${b.id}">Сделать основным</button>`}<button class="btn secondary" data-p="askdel">Удалить</button></div></div>`}
    <button class="btn primary" data-p="sosbike" data-v="${b.id}">${svg('Siren', 18)}Запросить помощь для этого мотоцикла</button>
    <div class="grp"><span class="eyebrow">Сервисная история · заказы в прототипе ${tagK('real')}</span>
      ${hist.length ? `<div class="golist">${hist.map((h) => `<button class="go" data-p="openorder" data-v="${h.order}"><span class="nb">${h.live ? 'АКТ' : 'АРХ'}</span><span><b>${esc(h.title)}</b><small>${dmy(h.date)} · ${esc(h.by)} · #${h.order}${h.est ? ` · ${esc(h.est)}` : ''}</small>${h.res ? `<small class="pres">Результат: ${esc(h.res)}</small>` : ''}</span><span class="lk">${esc(h.amount)}</span></button>`).join('')}</div>`
        : `<p class="note">${svg('Info', 14)}Заказов по этому мотоциклу в прототипе пока нет.</p>`}</div>
    ${demo.length ? `<div class="grp"><span class="eyebrow">Ранее · ${tagK('demo')}</span><div class="golist">${demo.map((h) => `<div class="go"><span class="nb">ДЕМО</span><span><b>${esc(h.title)}</b><small>${dmy(h.date)} · ${esc(h.by)}</small></span><span class="lk">${esc(h.amount)}</span></div>`).join('')}</div></div>` : ''}
    <div class="grp"><span class="eyebrow">Регламент обслуживания · ${tagK('demo')}</span>${REGS.map(([n, every, done]) => { const p = Math.min(100, Math.round(done / every * 100)); return `<div class="preg"><span>${n}</span><small>каждые ${fmtKmP(every)} · ${done.toLocaleString('ru-RU')} / ${every.toLocaleString('ru-RU')}</small><i><b style="width:${p}%" class="${p >= 100 ? 'over' : ''}"></b></i></div>`; }).join('')}
      <div class="note">${svg('Info', 14)}<span>Регламент производителя и напоминания о ТО ${tagK('na')} — показаны демо-значения.</span></div></div>
    <button class="btn secondary" data-p="svcbike" data-v="${b.id}">${svg('Search', 18)}Найти сервис для этого мотоцикла (08)</button>
  </div>${pModal()}`;
}

/* ---------- 35 · Настройки, репутация и безопасность ---------- */
function render35() {
  const u = me(), done = myOrders().filter((x) => x.o.status === 'closed').length;
  const regions = S.regions.filter((r) => r.state !== 'none');
  const ms = S.mechVerified ? 'verified' : u.mechStatus;
  return pHead('Настройки и безопасность', 'ЭКРАН 35 · R63', 's35') + `<div class="pbody aform">
    <div class="grp"><span class="eyebrow">Язык ${tagK('real')}</span>${langSeg()}<div class="note">${svg('Globe', 14)}Переведены: приветствие и вход (01–02), блок SOS (09–16). Остальные экраны — на русском до их переноса.</div></div>
    <div class="grp"><span class="eyebrow">Тема интерфейса ${tagK('real')}</span><div class="seg"><button class="${S.theme === 'dark' ? 'on' : ''}" data-theme="dark">${svg('Moon', 18)}Тёмная</button><button class="${S.theme === 'light' ? 'on' : ''}" data-theme="light">${svg('Sun', 18)}Светлая</button><button class="${S.theme === 'system' ? 'on' : ''}" data-theme="system">${svg('Monitor', 18)}Система</button></div></div>
    <div class="grp"><span class="eyebrow">Уведомления · настройка ${tagK('real')} · отправка push ${tagK('na')}</span>
      ${sw('notif.sos', APP.notif.sos, 'Предложения по SOS-заявкам', 'Новые отклики исполнителей')}${sw('notif.status', APP.notif.status, 'Статусы заказов', 'Выехал, доставлен, смета, ремонт')}${sw('notif.chat', APP.notif.chat, 'Сообщения в чате', 'Новые сообщения исполнителей')}${sw('notif.promo', APP.notif.promo, 'Новости и предложения', 'Акции партнёров')}
      <div class="note">${svg('Info', 14)}Экстренные службы не зависят от уведомлений приложения.</div></div>
    <div class="grp"><span class="eyebrow">Офлайн-карты ${tagK('demo')}</span>
      ${prow('data-act="maps"', 'Download', 'Загруженные регионы', regions.length ? `${regions.length} · ${usedMb()} МБ · ${regions.map((r) => r.name).join(', ')}` : 'Нет загруженных регионов')}
      <div class="note">${svg('Info', 14)}<span>Загрузка пакетов карт (PMTiles) ${tagK('na')} — управление регионами показано на демо-данных DS 1.0.2.</span></div></div>
    <div class="grp"><span class="eyebrow">Местоположение и сеть</span>
      ${prow('data-act="gpsinfo"', 'LocateFixed', S.gps.mode === 'real' ? `Фактическая позиция · ±${S.gps.acc} м` : 'Демо-координаты', S.gps.mode === 'real' ? 'GPS разрешён' : 'Разрешите геолокацию для точной позиции', tagK(S.gps.mode === 'real' ? 'real' : 'demo'))}
      <div class="rowx"><span>${svg(online() ? 'Wifi' : 'WifiOff', 20)}</span><span><b>${online() ? 'Интернет доступен' : 'Нет интернета'}</b><small>Определяется устройством</small></span><span class="tagx ${online() ? 'ok' : 'warn'}">${online() ? 'online' : 'offline'}</span></div></div>
    <div class="grp"><span class="eyebrow">Репутация</span>
      <div class="pstats"><div><b>${done}</b><small>завершённых заявок ${tagK('real')}</small></div><div><b>${u.demoStats ? `★ ${u.demoStats.rating}` : '—'}</b><small>рейтинг клиента ${tagK(u.demoStats ? 'demo' : 'na')}</small></div></div>
      <div class="note">${svg('Info', 14)}Отзывы — только по оплаченным и подтверждённым заказам (экраны 19–20, этап 6).</div></div>
    <div class="grp"><span class="eyebrow">Верификация</span>
      <div class="rowx"><span>${svg('Phone', 20)}</span><span><b>Телефон</b><small>${u.cc ? `Подтверждён кодом в демо-режиме · ${esc(fullPhone(u.cc, '•• ••• ' + u.phone.slice(-4)))}` : 'Не указан'}</small></span>${tagK('demo')}</div>
      <div class="rowx"><span>${svg('ShieldCheck', 20)}</span><span><b>Документ личности</b><small>Проверка документов</small></span>${tagK('na')}</div>
      ${prow(ms === 'verified' ? 'data-go="s40"' : 'data-go="s37"', 'BadgeCheck', 'Квалификация механика', ms === 'verified' ? 'Верифицирован (демо) · экран 40' : ms === 'none' ? 'Не активирована · анкета и верификация 37–40' : `${(typeof MST !== 'undefined' && MST[ms]) || ms} · 37–40`, `<span class="tagx">${ms === 'verified' ? 'есть' : 'нет'}</span>`)}</div>
    <div class="grp"><span class="eyebrow">Приватность ${tagK('real')}</span>
      <span class="eyebrow" style="font-size:10px">Видимость местоположения</span>
      <div class="seg pseg4">${[['all', 'Всем'], ['contacts', 'Контактам'], ['order', 'Во время заказа'], ['none', 'Скрыто']].map(([k, l]) => `<button class="${APP.privacy.loc === k ? 'on' : ''}" data-p="loc" data-v="${k}">${l}</button>`).join('')}</div>
      ${sw('privacy.hidePhone', APP.privacy.hidePhone, 'Скрывать номер телефона', 'Номер показан частично в профиле')}${sw('privacy.garage', APP.privacy.garage, 'Гараж виден исполнителям', 'Марка и сервисная история в SOS-заявке')}
      <div class="note">${svg('Info', 14)}<span>Точное место передаётся только выбранному исполнителю SOS-заявки — правило этапа 3.1. Серверное применение настроек ${tagK('na')}</span></div></div>
    <div class="grp"><span class="eyebrow">Безопасность аккаунта</span>
      <div class="rowx"><span>${svg('Monitor', 20)}</span><span><b>Активные сеансы</b><small>Список устройств и выход с них</small></span>${tagK('na')}</div>
      <div class="rowx"><span>${svg('Trash2', 20)}</span><span><b>Удаление аккаунта</b><small>Удаление данных по запросу</small></span>${tagK('na')}</div>
      <button class="btn secondary" data-act="logout">Выйти (демо)</button></div>
    ${legend()}
  </div>`;
}

/* ---------- 36 · Заказы и платежи ---------- */
function orderTotal(o) { const sum = (o.services || []).filter((s) => !s.cancelled && s.executor).reduce((a, s) => a + svcCur(s), 0); const c = calcOrder([{ kind: 'work', price: sum }]); return { sum, fee: c.fee, total: c.client }; }
function orderCard(o, live) {
  const sv = o.services || [], combined = sv.length > 1 || o.scenario === 'tow_workshop';
  const state = o.cancelled ? 'Отменена' : o.status === 'closed' ? 'Завершена' : 'Активна';
  const t = orderTotal(o), open = P_OPEN[o.sos];
  return `<div class="porder"><button class="porderh" data-p="toggleorder" data-v="${o.sos}" aria-expanded="${!!open}">
      <span><b>#${o.sos}</b><small>${dmy(o.sentAt)} · ${combined ? 'Комбинированная' : 'Одиночная'} · ${esc(XT.ru.cats ? '' : '')}${esc((ST.ru.cats || {})[(o.req || {}).cat] || '')} · ${esc(bikeName((o.req || {}).bike))}</small></span>
      <span class="tagx ${state === 'Активна' ? 'warn' : state === 'Завершена' ? 'ok' : ''}">${state}</span></button>
    <div class="porders">${sv.map((s) => `<div class="psvc"><span>${esc(XT.ru.svc[s.kind])}</span><span>${s.executor ? esc(exName(s.executor)) : '—'}</span><span>${esc(XT.ru.st[s.cancelled ? 'cancelled' : s.status])}${s.pay ? ' · оплачено' : ''}</span><span>${s.executor ? tg(svcCur(s)) : '—'}</span></div>`).join('')}</div>
    ${open ? `<div class="pdet">${sv.map((s) => `<div class="pdets"><b>${esc(XT.ru.svc[s.kind])}</b>
        ${s.accepted ? `<small>Предложение ${esc(exName(s.accepted.by))}: ${tg(s.accepted.price)}</small>` : ''}
        ${s.estimate ? `<small>Смета: ${tg(s.estimate.amount)}${s.estimate.v ? ` · версия ${s.estimate.v}` : ''} · ${['approved', 'inwork', 'done'].includes(s.status) ? 'согласована' : 'на согласовании'}${s.estApproved ? ` · действует согласованная ${tg(s.estApproved.amount)}` : ''}</small>` : ''}
        ${s.wo ? `<small>Заказ-наряд ${esc(s.wo.id)}</small>` : ''}${s.result ? `<small>Результат: ${esc(s.result.text.slice(0, 80))} · пробег ${fmtKmP(s.result.km)}</small>` : ''}${s.confirmed ? '<small>Выполнение подтверждено</small>' : ''}${s.pay ? `<small>Оплачено · ДЕМО · ${esc(s.pay.id)} · ${tg(s.pay.total)}</small>` : ''}${s.review ? `<small>Отзыв: ★ ${s.review.stars}</small>` : ''}
        ${s.history.map((h) => `<small>Заменён: ${esc(exName(h.by))}</small>`).join('')}
        ${(s.archive || []).map((x) => `<small>Архив назначения ${x.n}: ${esc(exName(x.executor))} · ${x.estV ? `смета v${x.estV.length} ${tg(x.estV[x.estV.length - 1].amount)} — ${x.estOk ? 'согласовывалась' : 'не согласована'}` : 'без сметы'} · сообщений ${(x.msgs || []).length}</small>`).join('')}
        <small>Статусы: ${s.log.map((l) => XT.ru.st[l.status] || l.status).filter((v, i, a) => a.indexOf(v) === i).join(' → ') || XT.ru.st[s.status]}</small></div>`).join('')}</div>` : ''}
    <div class="calc"><span>Стоимость услуг</span><span>${tg(t.sum)}</span><span>Сбор ${pct(RATES.riderFee)}</span><span>${tg(t.fee)}</span><span class="tot">Итого</span><span class="tot">${tg(t.total)}</span></div>
    ${live && isActiveOrder(o) ? `<button class="btn primary" data-go="${sosRoute()}">Открыть статус заявки</button>` : ''}
  </div>`;
}
function demoOrderCard(d) {
  const combined = d.services.length > 1;
  const sum = d.services.reduce((a, s) => a + (s.estimate || s.offer), 0), c = calcOrder([{ kind: 'work', price: sum }]);
  return `<div class="porder pdemo"><div class="porderh"><span><b>#${d.sos}</b><small>${d.date.split('-').reverse().join('.')} · ${combined ? 'Комбинированная' : 'Одиночная'} · ${esc(ST.ru.cats[d.cat])}</small></span>${tagK('demo')}</div>
    <div class="porders">${d.services.map((s) => `<div class="psvc"><span>${esc(XT.ru.svc[s.kind])}</span><span>${esc(s.by)}</span><span>${esc(XT.ru.st[s.status])}</span><span>${tg(s.estimate || s.offer)}</span></div>${s.estimate ? `<small class="sxmuted">оценка ${tg(s.offer)} → смета ${tg(s.estimate)}</small>` : ''}`).join('')}</div>
    <div class="calc"><span class="tot">Итого со сбором</span><span class="tot">${tg(c.client)}</span></div></div>`;
}
function payments36() {
  const ps = (typeof d6All === 'function' ? d6All() : []).filter((d) => d6Req(d) === APP.user && d.obj.pay);
  return ps.length ? `<span class="eyebrow">Демо-оплаты в прототипе · ${tagK('demo')}</span><div class="golist">${ps.map((d) => `<button class="go" data-go="s19" data-deal="${d.key}"><span class="nb">${esc(d.obj.pay.id.slice(-3))}</span><span><b>${esc(d6ExecName(d))} · ${esc(d6Title(d))}</b><small>${esc(d.obj.pay.id)} · смета ${tg(d.obj.pay.base)} + сбор ${tg(d.obj.pay.fee)}</small></span><span class="lk">${tg(d.obj.pay.total)}</span></button>`).join('')}</div>` : '';
}
function reqDeals36() {
  const rs = (typeof d6All === 'function' ? d6All() : []).filter((d) => d.t === 'req' && d6Req(d) === APP.user && !d.arch);
  return rs.length ? `<span class="eyebrow">Запросы стоимости (07)</span><div class="golist">${rs.map((d) => `<button class="go" data-go="s22" data-deal="${d.key}"><span class="nb">RQ</span><span><b>${esc(d6ExecName(d))}</b><small>${esc(d.q.deal)} · ${esc(d6StName(d))}${d.obj.wo ? ` · ${esc(d.obj.wo.id)}` : ''}</small></span><span class="lk">${d6Price(d) ? tg(d6Price(d)) : '—'}</span></button>`).join('')}</div>` : '';
}
function render36() {
  const u = me(), list = myOrders(), act = list.filter((x) => isActiveOrder(x.o)), hist = list.filter((x) => !isActiveOrder(x.o)), demo = DEMO_ORDERS[u.id] || [];
  const tab = P_TAB36;
  let body = '';
  if (tab === 'active') body = (act.length ? act.map((x) => orderCard(x.o, x.live)).join('') : `<div class="pstat">${svg('ClipboardList', 18)}<div>Активных заявок нет.</div></div><button class="btn secondary" data-go="s09">SOS: запросить помощь</button>`) + reqDeals36();
  else if (tab === 'history') body = (hist.length ? hist.map((x) => orderCard(x.o, x.live)).join('') : `<p class="note">${svg('Info', 14)}Завершённых и отменённых заявок в прототипе пока нет.</p>`) + (demo.length ? `<span class="eyebrow">Ранее · ${tagK('demo')}</span>${demo.map(demoOrderCard).join('')}` : '');
  else body = `<div class="pstat">${svg('Info', 18)}<div><b>Оплата не подключена.</b> Платёжная система ${tagK('na')}. Подтверждение и демо-оплата — экран 19. Реальных списаний нет.</div></div>
    ${payments36()}
    ${(DEMO_PAYMENTS[u.id] || []).length ? `<span class="eyebrow">История платежей · ${tagK('demo')}</span><div class="golist">${DEMO_PAYMENTS[u.id].map(([d, t, id, a]) => `<div class="go"><span class="nb">ДЕМО</span><span><b>${esc(t)}</b><small>${d.split('-').reverse().join('.')} · ${id}</small></span><span class="lk">${esc(a)}</span></div>`).join('')}</div>` : `<p class="note">${svg('Info', 14)}Платежей нет.</p>`}`;
  return pHead('Заказы и платежи', `ЭКРАН 36 · АКТИВНЫХ: ${act.length} · ВСЕГО: ${list.length}`, 's36') + `<div class="pbody aform">
    ${online() ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: показаны заказы и платежи, сохранённые в этой вкладке. Статусы могут быть устаревшими; оплата и действия по заказу недоступны.</div>`}
    <div class="seg" role="tablist">${[['active', `Активные · ${act.length}`], ['history', `История · ${hist.length + demo.length}`], ['pay', 'Платежи']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-p="tab36" data-v="${k}" role="tab" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
    ${body}
    <div class="note">${svg('Info', 14)}<span>Заявки — из единой модели заказа прототипа (этапы 3–3.1) ${tagK('real')}; суммы — по согласованным сметам или предложениям. Данные живут в этой вкладке.</span></div>
  </div>`;
}
Object.assign(SCREEN_RENDER, { '32': render32, '33': render33, '34': render34, '35': render35, '36': render36 });

/* ---------- действия ---------- */
function readForm() { const f = {}; page.querySelectorAll('[data-pf]').forEach((el) => { f[el.dataset.pf] = el.value; }); return f; }
function bikeError(f) {
  const y = +f.year;
  if (!f.brand) return 'Выберите марку.';
  if (!f.model || !f.model.trim() || f.model.trim().length > 40) return 'Укажите модель (до 40 символов).';
  if (!/^\d{4}$/.test(f.year || '') || y < 1970 || y > 2027) return 'Год — от 1970 до 2027.';
  if (f.km && !/^\d{1,6}$/.test(f.km)) return 'Пробег — число до 999 999.';
  if (f.plate && !/^[A-Za-zА-Яа-я0-9 -]{2,12}$/.test(f.plate)) return 'Госномер — буквы, цифры, пробел или дефис, до 12 символов.';
  if (f.vin && !/^[A-HJ-NPR-Z0-9]{17}$/i.test(f.vin)) return 'VIN — 17 символов, без I, O, Q.';
  return '';
}
const normBike = (f) => ({ brand: f.brand, model: f.model.trim(), year: +f.year, km: f.km ? +f.km : null, plate: (f.plate || '').trim().toUpperCase() || '—', vin: (f.vin || '').trim().toUpperCase(), cls: CLS_L[f.cls] && f.cls !== UNK ? f.cls : null, pwr: PWR_L[f.pwr] && f.pwr !== UNK ? f.pwr : null });
const bikeInActive = (id) => { const x = myOrders().find((y) => isActiveOrder(y.o)); return !!(x && x.o.req && x.o.req.bike && x.o.req.bike.id === id); };
page.addEventListener('input', (e) => { const k = e.target.dataset.pf; if (!k) return; FORM[k] = e.target.value; if ((k === 'year' || k === 'km') && /\D/.test(e.target.value)) { e.target.value = e.target.value.replace(/\D/g, ''); FORM[k] = e.target.value; } });
page.addEventListener('change', (e) => { const k = e.target.dataset.pf; if (k) FORM[k] = e.target.value; });
page.addEventListener('click', (e) => {
  const b = e.target.closest('[data-p]'); if (!b) return;
  const a = b.dataset.p, v = b.dataset.v, u = me(), g = ensureBikes(u);
  if (a === 'editname') { P_EDIT = 'name'; P_ERR = ''; rerenderP(); }
  else if (a === 'savename') { const n = (page.querySelector('#p-name').value || '').trim().replace(/\s+/g, ' '); if (!/^[\p{L}][\p{L} \-]{1,39}$/u.test(n)) { P_ERR = 'Имя: от 2 до 40 символов, только буквы, пробел и дефис.'; } else { u.name = n; u.ini = initials(n); P_EDIT = null; P_ERR = ''; renderTestChip(); toast('Имя сохранено'); } rerenderP(); }
  else if (a === 'canceledit') { P_EDIT = null; P_ERR = ''; FORM = {}; rerenderP(); }
  else if (a === 'addbike') { P_EDIT = 'add'; FORM = {}; P_ERR = ''; rerenderP(); }
  else if (a === 'addsave') { const f = { ...FORM, ...readForm() }; const err = bikeError(f); if (err) { P_ERR = err; } else { BIKE_SEQ += 1; const nb = { id: `B${BIKE_SEQ}`, ...normBike(f) }; g.push(nb); if (!u.primary) u.primary = nb.id; P_EDIT = null; P_ERR = ''; FORM = {}; toast(`Добавлен: ${bikeName(nb)}`); } rerenderP(); }
  else if (a === 'openbike') { APP.bikeSel = v; P_EDIT = null; go('s34'); }
  else if (a === 'primary') { u.primary = v; toast('Основной мотоцикл изменён'); rerenderP(); }
  else if (a === 'sosbike') { const i = g.findIndex((x) => x.id === v); DRAFT.bikeIdx = i; persistDraft(); go(activeReq() && ORDER.requester === APP.user ? sosRoute() : 's11'); }
  else if (a === 'editbike') { const bk = g.find((x) => x.id === APP.bikeSel); FORM = { ...bk, year: String(bk.year || ''), km: bk.km ?? '' }; P_EDIT = 'bike'; P_ERR = ''; rerenderP(); }
  else if (a === 'editsave') { const f = { ...FORM, ...readForm() }; const err = bikeError(f); if (err) P_ERR = err; else { const bk = g.find((x) => x.id === APP.bikeSel); Object.assign(bk, normBike(f)); P_EDIT = null; P_ERR = ''; toast('Изменения сохранены'); } rerenderP(); }
  else if (a === 'askdel') { const bk = g.find((x) => x.id === APP.bikeSel); P_MODAL = bikeInActive(bk.id) ? `<h3>Нельзя удалить</h3><p class="sxlead">${esc(bikeName(bk))} указан в активной SOS-заявке. Удалить можно после её завершения или отмены.</p><button class="btn secondary" data-p="closemodal">Понятно</button>`
    : `<h3>Удалить ${esc(bikeName(bk))}?</h3><p class="sxlead">Мотоцикл исчезнет из гаража. Заказы по нему останутся в истории.</p><button class="btn danger" data-p="dodel">Удалить</button><button class="btn secondary" data-p="closemodal">Отмена</button>`; rerenderP(); }
  else if (a === 'dodel') { const i = g.findIndex((x) => x.id === APP.bikeSel); const bk = g[i]; g.splice(i, 1); if (DRAFT.bikeIdx === i) DRAFT.bikeIdx = null; else if (DRAFT.bikeIdx > i) DRAFT.bikeIdx -= 1; if (u.primary === bk.id) u.primary = g[0] ? g[0].id : null; P_MODAL = null; APP.bikeSel = null; toast(`Удалён: ${bikeName(bk)}`); go('s33', { replace: true }); }
  else if (a === 'svcbike') { setBike(v); SF_INIT = true; go('s08'); }
  else if (a === 'closemodal') { P_MODAL = null; rerenderP(); }
  else if (a === 'toggle') { const [grp, key] = v.split('.'); APP[grp][key] = !APP[grp][key]; rerenderP(); }
  else if (a === 'loc') { APP.privacy.loc = v; rerenderP(); }
  else if (a === 'tab36') { P_TAB36 = v; rerenderP(); }
  else if (a === 'toggleorder') { P_OPEN[v] = !P_OPEN[v]; rerenderP(); }
  else if (a === 'openorder') { P_TAB36 = ORDER.sos === v && isActiveOrder(ORDER) ? 'active' : 'history'; P_OPEN[v] = true; go('s36'); }
});
/* язык меняется и на экране 35 */
page.addEventListener('click', (e) => { const b = e.target.closest('[data-a=lang]'); if (b && current === 's35') setTimeout(render, 0); });
Object.assign(window.__frame, { HISTORY, myOrders, DEMO_ORDERS, ensureBikes, newOrder: () => newOrder() });
