/* =====================================================================
   Этап 5 · экраны 04, 06, 07, 08 на DS 1.0.2.
   08 поиск услуг · 04 фильтры · 06 профиль механика · 07 запрос стоимости (K12).
   Подбор: услуга + два независимых признака техники — класс/назначение и силовая установка
   (решение владельца 08.12.2026, D-ST5-2). Компетенции исполнителей — ДЕМО-данные этапа 5;
   анкета и верификация механика — этап 7. Совместимость не заменяет верификацию.
   Реальных запросов, звонков и платежей нет: отправка запроса — ДЕМО.
   ===================================================================== */
const CLS = [['adv', 'Adventure / туринг-эндуро'], ['enduro', 'Dual-sport / эндуро'], ['mx', 'Мотокросс'], ['naked', 'Нейкед'], ['sport', 'Спорт'], ['cruiser', 'Круизер'], ['touring', 'Туринг'], ['scooter', 'Скутер / макси-скутер'], ['classic', 'Классика'], ['moped', 'Мопед / другое']];
const PWR = [['ice', 'ДВС'], ['ev', 'Электро'], ['hybrid', 'Гибрид']];
const UNK = 'unknown';
const CLS_L = Object.fromEntries([...CLS, [UNK, 'Не знаю']]);
const PWR_L = Object.fromEntries([...PWR, [UNK, 'Не знаю']]);
const SVC5 = [['diag', 'Диагностика'], ['to', 'ТО и масло'], ['engine', 'Двигатель (ДВС)'], ['chain', 'Цепь и звёзды'], ['susp', 'Подвеска'], ['tyres', 'Шины и колёса'], ['elec', 'Электрика'], ['evhv', 'EV: высоковольтная система'], ['mobile', 'Выезд на место'], ['tow', 'Эвакуация']];
const SVC5_L = Object.fromEntries(SVC5);
const KIND5 = [['all', 'Все'], ['mech', 'Механики'], ['mobile', 'Выездные'], ['service', 'Мотосервисы'], ['tow', 'Эвакуаторы']];
const ALL_CLS = CLS.map((c) => c[0]);
/* ДЕМО-компетенции исполнителей с карты (id объекта карты). null — исполнитель признак не заявил. */
const COMP = {
  1: { prov: 'askar', svc: ['diag', 'to', 'engine', 'chain', 'susp', 'elec', 'mobile'], cls: ['adv', 'enduro', 'naked', 'sport', 'touring'], pwr: ['ice'], workshop: true, langs: 'RU, KZ, EN', exp: 'с 2012 года', prices: [['Диагностика', 'от 10 000 ₸'], ['Цепь и звёзды', 'от 15 000 ₸'], ['Выезд в черте города', '8 000 ₸']] },
  2: { prov: 'ruslan', svc: ['diag', 'chain', 'tyres', 'elec', 'mobile'], cls: ['adv', 'enduro', 'naked', 'sport', 'scooter', 'classic'], pwr: ['ice', 'hybrid'], workshop: false, langs: 'RU, KO', exp: 'с 2016 года', prices: [['Выезд 24/7', '8 000 ₸'], ['Шиномонтаж на месте', 'от 6 000 ₸']] },
  3: { prov: 'steppe', svc: ['diag', 'to', 'engine', 'chain', 'susp', 'tyres', 'elec'], cls: ['adv', 'enduro', 'mx', 'naked', 'sport', 'cruiser', 'touring', 'classic'], pwr: ['ice'], workshop: true, langs: 'RU, KZ', exp: '6 постов', prices: [['ТО-1', 'от 15 000 ₸'], ['Диагностика на стенде', 'от 12 000 ₸']] },
  4: { prov: null, svc: ['to', 'engine', 'tyres'], cls: null, pwr: null, workshop: true, langs: 'RU', exp: '—', prices: [['Замена масла', 'от 8 000 ₸']] },
  5: { prov: null, svc: ['diag', 'elec', 'evhv'], cls: ['adv', 'naked', 'scooter', 'classic', 'moped'], pwr: ['ice', 'ev', 'hybrid'], hv: true, workshop: true, ver: true, langs: 'RU, EN', exp: 'с 2018 года', prices: [['Диагностика электрики', 'от 6 000 ₸'], ['EV: проверка высоковольтной системы', 'от 20 000 ₸']] },
  7: { prov: 'alatau', svc: ['tow'], cls: ALL_CLS, pwr: ['ice', 'ev', 'hybrid'], workshop: false, maxKg: 350, langs: 'RU, KZ', exp: 'город и горы', prices: [['Эвакуация по городу', 'от 20 000 ₸'], ['Межгород', 'по договорённости']] },
};
const provOf = (p) => (COMP[p.id] ? COMP[p.id].prov : null);
const isVer = (p) => { const c = COMP[p.id]; if (!c) return false; if (c.prov && typeof PROV !== 'undefined' && PROV[c.prov]) return !!PROV[c.prov].verified; return !!c.ver; };
const PROVS = () => PLACES.filter((p) => COMP[p.id]);
const offers = (p, s) => { const c = COMP[p.id]; return !!c && c.svc.includes(s) && (s !== 'evhv' || !!c.hv); };

/* ---------- состояние подбора (общее для 08, 04, 06, 07 и карты) ---------- */
const SF0 = () => ({ q: '', kind: 'all', svc: '', bike: null, cls: '', pwr: '', manual: false, open: false, radius: 0, rating: 0, sort: 'match' });
let SF = SF0(), SF_INIT = false, SF_ON_MAP = false, SF_MECH = null, SF_ERR = '';
const REQ5 = {};                                                  // запросы стоимости по исполнителю (ДЕМО)
function sfInit() {
  if (SF_INIT) return; SF_INIT = true;
  const u = me(), g = ensureBikes(u), b = g.find((x) => x.id === u.primary) || g[0];
  if (b) setBike(b.id);
}
function setBike(id) {
  const b = id && ensureBikes(me()).find((x) => x.id === id);
  if (!b) { SF.bike = null; SF.manual = false; return; }
  SF.bike = b.id; SF.cls = b.cls || ''; SF.pwr = b.pwr || ''; SF.manual = false;
}
const sfBike = () => (SF.bike ? ensureBikes(me()).find((x) => x.id === SF.bike) : null);

/* ---------- совместимость: два независимых признака ---------- */
function compat(p, f = SF) {
  const c = COMP[p.id], why = []; let any = false, no = false, unc = false;
  for (const [k, L, nm, nmPl] of [['cls', CLS_L, 'Класс', 'классы'], ['pwr', PWR_L, 'Силовая установка', 'силовые установки']]) {
    const v = f[k] || (f.bike ? UNK : ''); if (!v) continue; any = true;
    if (v === UNK) { unc = true; why.push(f[k] ? `${nm}: «не знаю» — уточните` : `${nm} мотоцикла не ${k === 'pwr' ? 'указана' : 'указан'} в гараже — уточните`); continue; }
    if (!c[k]) { unc = true; why.push(`Исполнитель не заявил ${nmPl}`); continue; }
    if (c[k].includes(v)) why.push(`${L[v]} — заявлено`);
    else { no = true; why.push(`${L[v]} — не заявлено`); }
  }
  if (f.svc === 'tow' && c.maxKg) why.push(`Масса до ${c.maxKg} кг — подтверждается вручную`);
  return { lvl: no ? 'no' : unc ? 'unc' : any ? 'ok' : 'none', why };
}
const CMP_TAG = { ok: ['Подходит', 'ok'], unc: ['Не подтверждена', 'warn'], no: ['Не подходит', ''], none: ['Не проверялась', ''] };
function pool(f = SF) {
  const q = f.q.trim().toLowerCase();
  return PROVS().filter((p) => {
    const c = COMP[p.id];
    if (f.kind !== 'all' && !(f.kind === 'mobile' ? c.svc.includes('mobile') : p.cat === f.kind)) return false;
    if (f.svc && !offers(p, f.svc)) return false;
    if (q && !`${p.name} ${p.sub} ${c.svc.map((s) => SVC5_L[s]).join(' ')}`.toLowerCase().includes(q)) return false;
    if (f.open && online() && p.st !== 'open') return false;
    if (f.radius && km(here(), p.ll) > f.radius) return false;
    if (f.rating && p.rating < f.rating) return false;
    return true;
  });
}
function results(f = SF) {
  const all = pool(f).map((p) => ({ p, c: compat(p, f), d: km(here(), p.ll) }));
  const rank = (x) => (x.c.lvl === 'unc' ? 1 : 0);
  const ok = all.filter((x) => x.c.lvl !== 'no').sort((a, b) => (f.sort === 'rating' ? b.p.rating - a.p.rating || a.d - b.d : f.sort === 'dist' ? a.d - b.d : rank(a) - rank(b) || a.d - b.d));
  return { ok, no: all.filter((x) => x.c.lvl === 'no'), conf: ok.filter((x) => x.c.lvl === 'ok'), unc: ok.filter((x) => x.c.lvl === 'unc'), checked: all.some((x) => x.c.lvl !== 'none') };
}
/* активные фильтры: [ключ, подпись] */
function sfChips(f = SF) {
  const b = sfBike(), out = [];
  if (f.q.trim()) out.push(['q', `«${f.q.trim()}»`]);
  if (f.kind !== 'all') out.push(['kind', KIND5.find((k) => k[0] === f.kind)[1]]);
  if (f.svc) out.push(['svc', SVC5_L[f.svc]]);
  if (b) out.push(['bike', bikeName(b)]);
  if (f.cls) out.push(['cls', `Класс: ${CLS_L[f.cls]}`]);
  if (f.pwr) out.push(['pwr', `Установка: ${PWR_L[f.pwr]}`]);
  if (f.open) out.push(['open', online() ? 'Открыто сейчас' : 'Открыто сейчас (без сети не применяется)']);
  if (f.radius) out.push(['radius', `До ${f.radius} км`]);
  if (f.rating) out.push(['rating', `★ ${f.rating}+`]);
  return out;
}
function sfClear(k) {
  if (k === 'all') { SF = { ...SF0(), sort: SF.sort }; return; }
  if (k === 'bike') { SF.bike = null; SF.cls = ''; SF.pwr = ''; SF.manual = false; return; }
  if (k === 'cls' || k === 'pwr') { SF[k] = ''; SF.manual = true; return; }
  SF[k] = SF0()[k];
}

/* ---------- общие элементы ---------- */
const chip = (act, v, on, label, extra = '') => `<button class="sxchip ${on ? 'on' : ''}" data-sf="${act}" data-v="${v}" aria-pressed="${on}" ${extra}>${esc(label)}</button>`;
const KIND1 = { mech: 'Механик', mobile: 'Выездной механик', service: 'Мотосервис', tow: 'Эвакуатор' };
const kindName = (p) => KIND1[p.cat] || CATS[p.cat].name;
const statusTxt = (p) => (online() ? stText(p.st) : 'статус н/д');
const verTag = (p) => (isVer(p) ? `<span class="tagx ok">Верифицирован · ДЕМО</span>` : `<span class="tagx">Не верифицирован</span>`);
function activeChips() {
  const ch = sfChips();
  return ch.length ? `<div class="sfact"><div class="sxchips">${ch.map(([k, l]) => `<button class="sxchip on sfx" data-sf="clr" data-v="${k}" aria-label="Сбросить фильтр: ${esc(l)}">${esc(l)}${svg('X', 14)}</button>`).join('')}</div><button class="alink" data-sf="clr" data-v="all">Сбросить все</button></div>` : '';
}
function resRow(x) {
  const [t, cl] = CMP_TAG[x.c.lvl];
  const sub = `${kindName(x.p)} · ${fmtKm(x.d)} · ★ ${x.p.rating.toFixed(1)} · ${statusTxt(x.p)}`;
  return `<button class="go sfrow" data-go="s06" data-mech="${x.p.id}"><span class="nb">${esc(x.p.ini)}</span><span><b>${esc(x.p.name)}</b><small>${esc(sub)}</small>${x.c.lvl === 'unc' ? `<small class="sfwhy">${esc(x.c.why.filter((w) => !/заявлено$/.test(w)).join(' · '))}</small>` : ''}</span><span class="tagx ${cl}">${t}</span></button>`;
}
function emptyState(r) {
  const tips = [];
  if (SF.cls || SF.pwr) tips.push(chip('clr', SF.cls ? 'cls' : 'pwr', false, SF.cls ? 'Без класса' : 'Без силовой установки'));
  if (SF.cls && SF.pwr) tips.push(chip('clr', 'pwr', false, 'Без силовой установки'));
  if (SF.svc) tips.push(chip('clr', 'svc', false, 'Любая услуга'));
  if (SF.kind !== 'all') tips.push(chip('clr', 'kind', false, 'Все исполнители'));
  if (SF.radius || SF.rating || SF.open) tips.push(chip('clr', SF.radius ? 'radius' : SF.rating ? 'rating' : 'open', false, SF.radius ? 'Любое расстояние' : SF.rating ? 'Любой рейтинг' : 'Не только открытые'));
  return `<div class="pcard sfempty" role="status"><span class="eyebrow">Нет совместимых исполнителей</span>
    <p>Подтверждённых совпадений: 0.${r.unc.length ? ` У ${r.unc.length === 1 ? 'одного исполнителя' : `${r.unc.length} исполнителей`} совместимость не подтверждена — они ниже отдельно.` : ''}${r.no.length ? ` По заявленным данным ${r.no.length === 1 ? 'один исполнитель не работает' : `${r.no.length} исполнителя не работают`} с выбранной техникой.` : ''}${!r.unc.length && !r.no.length ? ' По выбранным условиям никого не найдено.' : ''} Измените поиск или уточните мотоцикл.</p>
    <div class="sxchips">${tips.join('')}${chip('clr', 'all', false, 'Сбросить все')}</div></div>`;
}
function noList(r) {
  return r.no.length ? `<details class="sxexc sfno"><summary>Не подходят по технике: ${r.no.length}</summary>${r.no.map((x) => `<div><button class="alink" data-go="s06" data-mech="${x.p.id}">${esc(x.p.name)}</button> — ${esc(x.c.why.filter((w) => /не заявлено$/.test(w)).join(', '))}</div>`).join('')}</details>` : '';
}
const offlineNote = () => (online() ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: поиск по сохранённым данным, статусы «открыто» недоступны, запрос стоимости не отправляется.</div>`);

function bikeHint() {
  const b = sfBike();
  if (b && (!SF.cls || !SF.pwr)) return `<div class="note sfbikehint">${svg('Info', 14)}<span>Мотоцикл выбран: ${esc(bikeName(b))}. ${!SF.cls && !SF.pwr ? 'Класс и силовая установка' : !SF.cls ? 'Класс' : 'Силовая установка'} не ${!SF.cls && !SF.pwr ? 'указаны' : 'указан' + (SF.cls ? 'а' : '')} — совместимость по ${!SF.cls && !SF.pwr ? 'ним' : 'этому признаку'} не подтверждена. Можно продолжить или <button class="alink" data-go="s04">уточнить в фильтрах (04)</button>.</span></div>`;
  if (!SF.cls && !SF.pwr) return `<div class="note">${svg('Info', 14)}<span>Укажите мотоцикл в фильтрах — проверим совместимость по классу и силовой установке.</span></div>`;
  return '';
}
/* ---------- 08 · Поиск услуг ---------- */
function render08() {
  sfInit();
  const r = results(), nF = sfChips().filter((c) => c[0] !== 'q').length;
  return pageHead('Поиск услуг', 'ЭКРАН 08 · R08 · RIDER · ДЕМО-ДАННЫЕ', 's08') + `<div class="pbody aform sf">
    <label class="afield sfq"><input type="search" id="sf-q" data-sfq aria-label="Поиск исполнителя или услуги" placeholder="Механик, сервис или услуга" value="${esc(SF.q)}" autocomplete="off"></label>
    <div class="sxchips sfsec" role="tablist" aria-label="Разделы поиска"><button class="sxchip on" role="tab" aria-selected="true">Услуги</button>
      <button class="sxchip" data-go="s23">Запчасти · этап 10</button><button class="sxchip" data-go="s27">Ночлег · этап 11</button><button class="sxchip" data-go="s30">Маршруты · этап 11</button></div>
    <div class="grp"><span class="eyebrow">Услуга</span><div class="sxchips sfscroll">${chip('svc', '', !SF.svc, 'Любая')}${SVC5.map(([k, l]) => chip('svc', k, SF.svc === k, l)).join('')}</div></div>
    <div class="sxrow"><button class="btn secondary" data-go="s04" data-sf04>${svg('SlidersHorizontal', 18)}Фильтры${nF ? ` · ${nF}` : ''}</button><button class="btn secondary" data-sf="onmap">${svg('Map', 18)}На карте</button></div>
    ${activeChips()}${offlineNote()}
    ${bikeHint()}
    <div class="grp"><div class="sfhead"><span class="eyebrow sfcount">${r.checked ? `Подходят: ${r.conf.length} · не подтверждено: ${r.unc.length}` : `Найдено: ${r.ok.length} · совместимость не проверялась`}</span><div class="sxchips sfsort">${[['match', 'Совместимость'], ['dist', 'Ближе'], ['rating', 'Рейтинг']].map(([k, l]) => chip('sort', k, SF.sort === k, l)).join('')}</div></div>
      ${!r.checked ? (r.ok.length ? `<div class="golist">${r.ok.map(resRow).join('')}</div>` : emptyState(r))
        : `${r.conf.length ? `<div class="golist sfconf">${r.conf.map(resRow).join('')}</div>` : emptyState(r)}
          ${r.unc.length ? `<span class="eyebrow">Совместимость не подтверждена: ${r.unc.length}</span><div class="golist sfunc">${r.unc.map(resRow).join('')}</div>` : ''}`}${noList(r)}</div>
    <div class="note">${svg('Info', 14)}<span>Исполнители и их компетенции ${tagK('demo')}. Подтверждение совместимости не заменяет верификацию механика: анкета и проверка документов — этап 7 ${tagK('na')}</span></div>
  </div>`;
}

/* ---------- 04 · Фильтры ---------- */
function render04() {
  sfInit();
  const g = ensureBikes(me()), b = sfBike(), r = results();
  const bikeSub = (x) => (x.cls || x.pwr ? `${x.cls ? CLS_L[x.cls] : 'класс не указан'} · ${x.pwr ? PWR_L[x.pwr] : 'установка не указана'}` : 'класс и силовая установка не указаны');
  return pageHead('Фильтры', 'ЭКРАН 04 · R04 · RIDER', 's04') + `<div class="pbody aform sf">
    <div class="grp"><span class="eyebrow">Исполнитель</span><div class="sxchips">${KIND5.map(([k, l]) => chip('kind', k, SF.kind === k, l)).join('')}</div></div>
    <div class="grp"><span class="eyebrow">Услуга</span><div class="sxchips">${chip('svc', '', !SF.svc, 'Любая')}${SVC5.map(([k, l]) => chip('svc', k, SF.svc === k, l)).join('')}</div></div>
    <div class="grp"><span class="eyebrow">Мотоцикл</span><div class="sxopts">
      ${g.map((x) => `<button class="sxopt ${SF.bike === x.id ? 'on' : ''}" data-sf="bike" data-v="${x.id}" aria-pressed="${SF.bike === x.id}"><span class="r"></span><span><b>${esc(bikeName(x))}</b><small>${esc(bikeSub(x))}</small></span></button>`).join('')}
      <button class="sxopt ${SF.bike ? '' : 'on'}" data-sf="bike" data-v="" aria-pressed="${!SF.bike}"><span class="r"></span><span><b>Не из гаража</b><small>Укажите признаки ниже или оставьте пустыми</small></span></button></div>
      ${b && !b.cls && !b.pwr ? `<div class="note">${svg('Info', 14)}<span>В гараже для ${esc(bikeName(b))} класс и силовая установка не указаны. Заполнять не обязательно: выберите ниже для этого поиска или добавьте в гараже.</span></div>` : ''}
      ${b && SF.manual ? `<div class="note">${svg('Info', 14)}<span>Признаки изменены для этого поиска; гараж не меняется.</span></div>` : ''}</div>
    <div class="grp"><span class="eyebrow">Класс / назначение</span><div class="sxchips">${CLS.map(([k, l]) => chip('cls', k, SF.cls === k, l)).join('')}${chip('cls', UNK, SF.cls === UNK, 'Не знаю')}</div></div>
    <div class="grp"><span class="eyebrow">Силовая установка</span><div class="sxchips">${PWR.map(([k, l]) => chip('pwr', k, SF.pwr === k, l)).join('')}${chip('pwr', UNK, SF.pwr === UNK, 'Не знаю')}</div>
      <div class="note">${svg('Info', 14)}<span>Класс и силовая установка проверяются независимо: совпадение одного признака не делает исполнителя подходящим по другому. Тип не угадывается по модели.</span></div></div>
    <div class="grp"><span class="eyebrow">Ещё</span>
      <button class="rowx" data-sf="open" role="switch" aria-checked="${SF.open}" ${online() ? '' : 'disabled'}><span>${svg('Clock', 20)}</span><span><b>Открыто сейчас</b><small>${online() ? 'По статусу исполнителя' : 'Без сети статусы недоступны — фильтр не применяется'}</small></span><span class="tg ${SF.open ? 'on' : ''}"></span></button>
      <span class="eyebrow">Расстояние</span><div class="sxchips">${[[0, 'Любое'], [3, 'до 3 км'], [10, 'до 10 км'], [25, 'до 25 км']].map(([k, l]) => chip('radius', k, SF.radius === k, l)).join('')}</div>
      <span class="eyebrow">Рейтинг</span><div class="sxchips">${[[0, 'Любой'], [4.7, '★ 4.7+'], [4.8, '★ 4.8+']].map(([k, l]) => chip('rating', k, SF.rating === k, l)).join('')}</div></div>
    ${activeChips()}
    <div class="sfbar"><button class="btn primary" data-sf="apply">${r.checked ? `<span>Подходят: ${r.conf.length}</span>${r.unc.length ? `<small>ещё ${r.unc.length} — не подтверждено</small>` : ''}` : `Показать: ${r.ok.length}`}</button><button class="btn secondary" data-sf="onmap">${svg('Map', 18)}На карте</button></div>
  </div>`;
}

/* ---------- 06 · Профиль механика ---------- */
const pickMech = (route) => pageHead(route === 's07' ? 'Запрос стоимости' : 'Профиль механика', `ЭКРАН ${route.slice(1)} · RIDER`, route) + `<div class="pbody aform"><div class="pstat">${svg('Search', 18)}<div><b>Исполнитель не выбран.</b> Найдите механика или сервис в поиске.</div></div><button class="btn primary" data-go="s08">Открыть поиск (08)</button></div>`;
const curMech = () => PLACES.find((p) => p.id === SF_MECH && COMP[p.id]);
function render06() {
  sfInit();
  const p = curMech(); if (!p) return pickMech('s06');
  const c = COMP[p.id], cp = compat(p), d = km(here(), p.ll);
  const help = c.svc.filter((s) => s !== 'evhv' || c.hv);
  const list = (arr, L, what) => (arr ? `<div class="sxchips">${arr.map((k) => `<span class="sxchip sfstat">${esc(L[k])}</span>`).join('')}</div>` : `<p class="note">${svg('Info', 14)}<span>Исполнитель не заявил ${what}. Совместимость по этому признаку не подтверждена.</span></p>`);
  const [ct, ccl] = CMP_TAG[cp.lvl];
  return pageHead(p.name, `ЭКРАН 06 · R06 · ${esc(kindName(p).toUpperCase())} · ДЕМО`, 's06') + `<div class="pbody aform sf">
    <div class="d-head sfdh">${thumb(p, 56)}<div><h3>${esc(p.name)}</h3><p>${esc(p.sub)}</p><div class="sfver">${verTag(p)}${tagK('demo')}</div></div></div>
    <div class="metrics"><div><b>${p.rating.toFixed(1)}</b><small>${p.rev} отзывов</small></div><div><b>${fmtKm(d)}</b><small>по прямой</small></div><div><b>${c.workshop ? 'Есть' : 'Нет'}</b><small>мастерская</small></div><div><b style="font-size:13px;line-height:24px;color:${online() ? stColor(p.st) : 'var(--mute)'}">${online() ? stText(p.st) : 'н/д'}</b><small>${online() ? 'статус' : 'нет сети'}</small></div></div>
    ${offlineNote()}
    <div class="pcard sfcmp ${cp.lvl}"><div class="sfhead"><span class="eyebrow">Совместимость с вашим запросом</span><span class="tagx ${ccl}">${ct}</span></div>
      ${cp.why.length ? `<ul>${cp.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : `<p>Мотоцикл в поиске не указан — совместимость не проверялась.</p>`}
      ${cp.lvl === 'no' ? `<p>По заявленным данным исполнитель не работает с такой техникой. Выбор остаётся за вами — уточните у исполнителя в запросе.</p>` : ''}
      ${cp.lvl === 'unc' ? `<button class="alink" data-go="s04">Уточнить мотоцикл в фильтрах (04)</button>` : ''}
      <p class="note">${svg('ShieldAlert', 14)}<span>Совместимость — по данным, которые заявил исполнитель. Она не заменяет верификацию механика (этап 7).</span></p></div>
    <div class="grp"><span class="eyebrow">Типы помощи · заявлено ${tagK('demo')}</span><div class="sxchips">${help.map((s) => `<span class="sxchip sfstat">${esc(SVC5_L[s])}${s === 'evhv' ? ' · квалификация отмечена (ДЕМО)' : ''}</span>`).join('')}</div>
      ${c.svc.includes('mobile') ? '' : `<p class="note">${svg('Info', 14)}<span>Выезд на место не заявлен.</span></p>`}${c.svc.includes('tow') ? `<p class="note">${svg('Info', 14)}<span>Эвакуация: масса до ${c.maxKg} кг; при неизвестной массе исполнитель подтверждает вручную.</span></p>` : ''}</div>
    <div class="grp"><span class="eyebrow">Классы техники</span>${list(c.cls, CLS_L, 'классы техники')}</div>
    <div class="grp"><span class="eyebrow">Силовые установки</span>${list(c.pwr, PWR_L, 'силовые установки')}</div>
    <div class="grp"><span class="eyebrow">Цены · ориентир ${tagK('demo')}</span><div class="pcard"><div class="calc">${c.prices.map(([n, v]) => `<span>${esc(n)}</span><span>${esc(v)}</span>`).join('')}<span>Языки</span><span>${esc(c.langs)}</span><span>Опыт</span><span>${esc(c.exp)}</span></div></div></div>
    <div class="grp"><span class="eyebrow">Оценки по заказам</span>${(() => { const r = c.prov ? b12Rep(c.prov) : { n: 0 }; return r.n ? `<p class="note">${svg('Star', 14)}<span>★ ${r.avg.toFixed(1)} · оценок после заказов: ${r.n} (экран 20, в этой вкладке). Рейтинг выше — каталог ДЕМО.</span></p>` : `<p class="note">${svg('Info', 14)}<span>Оценок по заказам пока нет. Рейтинг выше — каталог ДЕМО. Тексты отзывов ${tagK('na')}</span></p>`; })()}</div>
    <button class="btn primary" data-go="s07" data-mech="${p.id}">${svg('Send', 18)}Запросить стоимость</button>
    <div class="sxrow"><button class="btn secondary" data-sf="showmap" data-v="${p.id}">${svg('Map', 18)}На карте</button><button class="btn secondary" data-go="s22">${svg('MessageCircle', 18)}Чат · этап 6</button></div>
  </div>`;
}

/* ---------- 07 · Запрос стоимости (K12: «Запрос отправлен, ждём ответ» внутри 07) ---------- */
const ctxKey = () => JSON.stringify([SF.bike, SF.cls, SF.pwr, SF.manual, SF.svc]);
const critNow = () => ({ bike: SF.bike || '', cls: SF.cls, pwr: SF.pwr, manual: SF.manual });
const svcFromSF = (p) => (SF.svc && offers(p, SF.svc) && SF.svc !== 'mobile' ? [SF.svc] : []);
/* черновик хранит снимок параметров подбора; новый поиск обновляет черновик явно (с уведомлением), отправленный запрос не меняется */
function req5(p) {
  const c = COMP[p.id];
  if (!REQ5[p.id]) REQ5[p.id] = { status: 'draft', svc: svcFromSF(p), crit: critNow(), ctx: ctxKey(), place: c.workshop ? 'workshop' : c.svc.includes('mobile') ? 'mobile' : c.svc.includes('tow') ? 'tow' : 'workshop', time: 'asap', comment: '', notice: '' };
  const q = REQ5[p.id];
  if (q.status !== 'sent' && q.ctx !== ctxKey()) { q.crit = critNow(); q.svc = svcFromSF(p).length ? svcFromSF(p) : q.svc; q.ctx = ctxKey(); q.notice = 'Черновик обновлён по новому поиску: мотоцикл, признаки и услуга взяты из текущих фильтров.'; }
  return q;
}
const qBike = (q) => (q.crit.bike ? ensureBikes(me()).find((x) => x.id === q.crit.bike) : null);
function critCard(p, q, sent) {
  const b = qBike(q), cp = compat(p, { ...SF0(), ...q.crit, bike: q.crit.bike || null }), [ct, ccl] = CMP_TAG[cp.lvl];
  const v = (k, L) => (q.crit[k] ? L[q.crit[k]] : 'не указан' + (k === 'pwr' ? 'а' : ''));
  return `<div class="pcard sfcrit"><div class="sfhead"><span class="eyebrow">Мотоцикл в запросе</span><span class="tagx ${ccl}">${sent ? 'на момент отправки: ' : ''}${ct}</span></div>
    <div class="calc"><span>Мотоцикл</span><span>${b ? esc(bikeName(b)) : 'не из гаража'}</span><span>Класс</span><span>${esc(v('cls', CLS_L))}</span><span>Силовая установка</span><span>${esc(v('pwr', PWR_L))}</span></div>
    ${q.crit.manual ? `<p class="note">${svg('Info', 14)}<span>Признаки изменены в поиске вручную; гараж не менялся.</span></p>` : ''}
    ${cp.lvl === 'no' ? `<div class="warnbox">${svg('ShieldAlert', 18)}По заявленным данным исполнитель не работает с такой техникой: ${esc(cp.why.filter((w) => /не заявлено$/.test(w)).join(', '))}. Отправить можно — уточните у исполнителя.</div>` : ''}
    ${cp.lvl === 'unc' ? `<p class="note">${svg('Info', 14)}<span>Совместимость не подтверждена: ${esc(cp.why.filter((w) => !/заявлено$/.test(w)).join('; '))}.</span></p>` : ''}</div>`;
}
const TIME5 = [['asap', 'Как можно скорее'], ['today', 'Сегодня'], ['tomorrow', 'Завтра'], ['agree', 'Согласовать']];
const PLACE5 = { workshop: 'В мастерской', mobile: 'Выезд ко мне', tow: 'Эвакуация' };
function render07() {
  sfInit();
  const p = curMech(); if (!p) return pickMech('s07');
  const c = COMP[p.id], q = req5(p), g = ensureBikes(me()), on = online();
  const places = Object.keys(PLACE5).filter((k) => (k === 'workshop' ? c.workshop : c.svc.includes(k)));
  if (q.status === 'sent') {
    return pageHead('Запрос стоимости', 'ЭКРАН 07 · R07 · ЖДЁМ ОТВЕТ · ДЕМО', 's07') + `<div class="pbody aform sf">
      <div class="pstat sfsent" role="status">${svg('Hourglass', 18)}<div>${q.dst && q.dst !== 'sent' ? `<b>Исполнитель ответил.</b> ${tagK('demo')} Статус: ${esc((typeof D6_ST !== 'undefined' && D6_ST[q.dst]) || q.dst)} — продолжение в чате (22) и смете (17).` : `<b>Запрос отправлен, ждём ответ.</b> ${tagK('demo')} ${esc(p.name)} ответит ценой или уточняющим вопросом.`}</div></div>
      <div class="pcard"><div class="calc"><span>Исполнитель</span><span>${esc(p.name)}</span><span>Услуги</span><span>${esc(q.svc.map((s) => SVC5_L[s]).join(', '))}</span><span>Где</span><span>${PLACE5[q.place]}</span><span>Когда</span><span>${TIME5.find((t) => t[0] === q.time)[1]}</span><span>Отправлено</span><span>${esc(q.at)}</span></div>${q.comment ? `<p>${esc(q.comment)}</p>` : ''}</div>
      ${critCard(p, q, true)}
      <div class="note">${svg('Info', 14)}<span>${!q.dst || q.dst === 'sent'
        ? `Это демонстрация: исполнителю ничего не отправлено, реального уведомления нет ${tagK('demo')}. Локальный демоответ можно получить из кабинета тестового участника: меню → «Тестирование · участник сценария» → ${esc(p.name)} → Сообщения (21) → запрос ${esc(q.deal || '')} (48) → «Смета» → отправить предварительную цену. Затем вернитесь в свой аккаунт — ответ появится в чате (21 → 22). Оплата в этом сценарии не выполняется.`
        : `Ответ получен из кабинета тестового участника — реальных уведомлений нет ${tagK('demo')}. Оплата в этом сценарии не выполняется.`}</span></div>
      ${q.deal ? `<button class="btn primary" data-go="s22" data-deal="req:${q.deal}">${svg('MessageCircle', 18)}Открыть чат по запросу ${q.deal} (22)</button>` : ''}
      <button class="btn secondary" data-sf="backsearch">${svg('ArrowLeft', 18)}К результатам поиска</button>
      ${!q.dst || q.dst === 'sent' ? '<button class="btn secondary" data-sf="withdraw">Отозвать запрос (ДЕМО)</button>' : '<p class="note">Исполнитель уже ответил — запрос нельзя отозвать, обсудите в чате.</p>'}
    </div>`;
  }
  return pageHead('Запрос стоимости', 'ЭКРАН 07 · R07 · RIDER', 's07') + `<div class="pbody aform sf">
    <div class="d-head sfdh">${thumb(p, 44)}<div><h3>${esc(p.name)}</h3><p>${esc(p.sub)}</p></div></div>
    ${q.notice ? `<div class="pstat sfnotice" role="status">${svg('RefreshCw', 18)}<div>${esc(q.notice)}</div></div>` : ''}
    ${q.status === 'withdrawn' ? `<div class="note">${svg('Info', 14)}<span>Предыдущий запрос отозван. Можно отправить новый.</span></div>` : ''}
    <div class="grp"><span class="eyebrow">Что нужно сделать</span><div class="sxchips">${c.svc.filter((s) => s !== 'mobile' && (s !== 'evhv' || c.hv)).map((s) => chip('rsvc', s, q.svc.includes(s), SVC5_L[s])).join('')}</div></div>
    <div class="afield"><label for="sf-bike">Мотоцикл</label><select id="sf-bike" data-sfr="bike"><option value="">Не из гаража (признаки ниже)</option>${g.map((x) => `<option value="${x.id}" ${q.crit.bike === x.id ? 'selected' : ''}>${esc(bikeName(x))}</option>`).join('')}</select></div>
    ${critCard(p, q, false)}
    ${SF.svc && !q.svc.includes(SF.svc) ? `<p class="note">${svg('Info', 14)}<span>В поиске выбрана услуга «${esc(SVC5_L[SF.svc])}»; в запросе — другая.</span></p>` : ''}
    <div class="grp"><span class="eyebrow">Где</span><div class="sxchips">${places.map((k) => chip('rplace', k, q.place === k, PLACE5[k])).join('')}</div>
      ${places.length === 1 ? `<p class="note">${svg('Info', 14)}<span>Исполнитель заявил только этот вариант.</span></p>` : ''}</div>
    <div class="grp"><span class="eyebrow">Когда</span><div class="sxchips">${TIME5.map(([k, l]) => chip('rtime', k, q.time === k, l)).join('')}</div></div>
    <div class="afield"><label for="sf-com">Комментарий · <span id="sf-cnt">${q.comment.length}</span>/300</label><textarea id="sf-com" data-sfr="comment" maxlength="300" placeholder="Симптомы, пожелания по времени">${esc(q.comment)}</textarea></div>
    ${SF_ERR ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(SF_ERR)}</div></div>` : ''}
    ${on ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: отправка недоступна. Запрос не ставится в очередь и не уйдёт автоматически — отправьте, когда появится связь.</div>`}
    <button class="btn primary" data-sf="send" ${on ? '' : 'disabled'}>${svg('Send', 18)}Отправить запрос · ДЕМО</button>
    <div class="note">${svg('Info', 14)}<span>Запрос не обязывает к заказу. Цена приходит от исполнителя; сметы и оплата — этап 6. В прототипе отправка ${tagK('demo')}</span></div>
  </div>`;
}
Object.assign(SCREEN_RENDER, { '04': render04, '06': render06, '07': render07, '08': render08 });

/* ---------- действия ---------- */
const keepFocus = (sel) => { const el = page.querySelector(sel); if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) {} } };
document.addEventListener('click', (e) => {                       // до обработчика переходов: запомнить исполнителя
  const m = e.target.closest('[data-mech]'); if (m) { SF_MECH = +m.dataset.mech; SF_ERR = ''; }
}, true);
root.addEventListener('click', (e) => {
  const t = e.target.closest('[data-sf]'); if (!t) return;
  e.stopPropagation();
  const a = t.dataset.sf, v = t.dataset.v;
  if (a === 'svc') SF.svc = SF.svc === v ? '' : v;
  else if (a === 'kind') SF.kind = v;
  else if (a === 'bike') setBike(v || null);
  else if (a === 'cls' || a === 'pwr') { SF[a] = SF[a] === v ? '' : v; SF.manual = !!SF.bike; }
  else if (a === 'open') { if (online()) SF.open = !SF.open; }
  else if (a === 'radius') SF.radius = +v;
  else if (a === 'rating') SF.rating = +v;
  else if (a === 'sort') SF.sort = v;
  else if (a === 'clr') sfClear(v);
  else if (a === 'apply') { if (NAV_STACK.length > 1 && NAV_STACK[NAV_STACK.length - 2] === 's08') goBack(); else go('s08'); return; }
  else if (a === 'onmap' || a === 'showmap') {
    SF_ON_MAP = a === 'onmap'; filter = 'all'; query = '';
    if (a === 'showmap') { go('s05'); select(+v); } else { if (selected != null) select(null); go('s03'); syncMarkers(); renderSheetHead(); renderList(); if (typeof fitPlaces === 'function') fitPlaces(400); if (detent === 0) setDetent(1); }
    return;
  }
  else if (a === 'mapoff') { SF_ON_MAP = false; syncMarkers(); renderList(); return; }
  else if (a === 'mapedit') { go('s04'); return; }
  else if (a === 'rsvc' || a === 'rplace' || a === 'rtime') { const p = curMech(); if (!p) return; const q = req5(p); if (a === 'rsvc') q.svc = q.svc.includes(v) ? q.svc.filter((x) => x !== v) : [...q.svc, v]; else q[a.slice(1)] = v; SF_ERR = ''; }
  else if (a === 'send') {
    const p = curMech(); if (!p || !online()) return; const q = req5(p);
    const com = page.querySelector('#sf-com'); if (com) q.comment = com.value.slice(0, 300);
    if (!q.svc.length) SF_ERR = 'Выберите хотя бы одну услугу.';
    else { q.status = 'sent'; q.at = nowStamp(); q.crit = { ...q.crit }; q.notice = ''; SF_ERR = ''; toast('Запрос отправлен (ДЕМО)'); }
  }
  else if (a === 'withdraw') { const p = curMech(); if (p) { Object.assign(REQ5[p.id], { status: 'withdrawn', crit: critNow(), ctx: ctxKey(), svc: svcFromSF(p).length ? svcFromSF(p) : REQ5[p.id].svc, notice: '' }); toast('Запрос отозван (ДЕМО)'); } }
  else if (a === 'backsearch') { let k = 0; for (let i = NAV_STACK.length - 1; i >= 0; i--, k++) if (['s08', 's04', 's03', 's05'].includes(NAV_STACK[i])) break; if (k > 0 && k < NAV_STACK.length) history.go(-k); else go('s08'); return; }
  render();
});
page.addEventListener('input', (e) => {
  if (e.target.matches('[data-sfq]')) { SF.q = e.target.value.slice(0, 60); render(); keepFocus('#sf-q'); return; }
  const k = e.target.dataset.sfr; if (!k) return; const p = curMech(); if (!p) return;
  const q = req5(p); q[k] = k === 'comment' ? e.target.value.slice(0, 300) : e.target.value;
  if (k === 'comment') { const n = page.querySelector('#sf-cnt'); if (n) n.textContent = q.comment.length; }
});
page.addEventListener('change', (e) => {
  const k = e.target.dataset.sfr; if (k !== 'bike') return; const p = curMech(); if (!p) return;
  const q = req5(p), id = e.target.value, b = id && ensureBikes(me()).find((x) => x.id === id);
  q.crit = b ? { bike: b.id, cls: b.cls || '', pwr: b.pwr || '', manual: false } : { ...q.crit, bike: '' };
  q.notice = ''; render();
});

/* ---------- связь с картой: результаты подбора на главном экране (только после «На карте») ---------- */
const _visible5 = visible;
visible = function () {
  const v = _visible5(); if (!SF_ON_MAP || S.role !== 'rider') return v;
  const okIds = new Set(results().ok.map((x) => x.p.id)); return v.filter((p) => okIds.has(p.id));
};
const _renderList5 = renderList;
renderList = function () {
  _renderList5();
  if (!SF_ON_MAP || S.role !== 'rider' || selected != null) return;
  const ch = sfChips(), rr = results();
  body.insertAdjacentHTML('afterbegin', `<div class="sfmap" role="status"><div><b>${rr.checked ? `Подходят: ${rr.conf.length}${rr.unc.length ? ` · не подтверждено: ${rr.unc.length}` : ''}` : `Подбор: ${rr.ok.length}`}</b><small>${esc(ch.map((c) => c[1]).join(' · ') || 'без фильтров')}</small></div><button class="alink" data-sf="mapedit">Изменить</button><button class="alink" data-sf="mapoff">Сбросить</button></div>`);
};
const _renderDetail5 = renderDetail;
renderDetail = function (p) {
  _renderDetail5(p);
  if (p.role || !COMP[p.id] || S.role !== 'rider') return;
  const act = body.querySelector('.detail .actions');
  if (act) act.insertAdjacentHTML('afterend', `<button class="btn secondary sfprof" data-go="s06" data-mech="${p.id}">${svg('User', 18)}Профиль и запрос стоимости</button>`);
};
Object.assign(window.__frame, { SF: () => SF, setSF: (o) => Object.assign(SF, o), sfReset: () => { SF = SF0(); SF_INIT = true; SF_ON_MAP = false; }, compat: (id) => compat(PLACES.find((p) => p.id === id)), results: () => { const r = results(); return { ok: r.ok.map((x) => [x.p.id, x.c.lvl]), no: r.no.map((x) => x.p.id), conf: r.conf.length, unc: r.unc.length, checked: r.checked }; }, REQ5, COMP, mech: () => SF_MECH, onMap: () => SF_ON_MAP, visibleIds: () => visible().map((p) => p.id) });
