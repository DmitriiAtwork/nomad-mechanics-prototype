/* =====================================================================
   Этап 7 · экраны 37–40 на DS 1.0.2: подключение роли механика, анкета, демо-верификация.
   Анкета и статус проверки хранятся на аккаунте (USERS[id].mechApp) — у каждого аккаунта свои.
   Справочники техники — те же, что в этапе 5 (CLS, PWR): класс и силовая установка независимы;
   EV-высоковольтные работы — отдельная самоотметка, квалификацию она не подтверждает.
   Роль MECHANIC открывается только после явного тестового решения «одобрить» в блоке «ТЕСТ» на экране 40.
   Проверка документов и серверное хранение — НЕ РЕАЛИЗОВАНО; реальные документы не запрашиваются.
   ===================================================================== */
const MF = [['mobile', 'Выезд к клиенту'], ['workshop', 'Своя мастерская'], ['tow', 'Эвакуация']];
const MSVC = SVC5.filter(([k]) => !['mobile', 'tow', 'evhv'].includes(k));
const MEXP = [['lt1', 'до 1 года'], ['1-3', '1–3 года'], ['3-5', '3–5 лет'], ['5-10', '5–10 лет'], ['10+', 'более 10 лет']];
const MLANG = ['RU', 'KZ', 'EN', 'UZ', 'KG', 'TR'];
const MEQ = ['Диагностический сканер', 'Подъёмник', 'Шиномонтаж', 'Балансировка', 'Набор для цепей', 'Сварка', 'Зарядка EV (Type 2)', 'Компрессор'];
const MST = { none: 'Не начата', draft: 'Анкета: черновик', pending: 'На проверке', returned: 'Возвращена на исправление', verified: 'Проверка пройдена · ДЕМО' };
const MRET = 'Цены указаны не для всех заявленных услуг; уточните опыт работы с электро (тестовая причина)';
/* демо-пользователь без роли механика — для проверки подключения роли с нуля */
if (!USERS.dana) { USERS.dana = { id: 'dana', name: 'Dana Seitkali', ini: 'DS', test: true, note: 'Тестовый райдер без роли механика (этап 7)', role: 'rider', mechVerified: false, mechStatus: 'none', avail: false, pro: false, cc: 'KZ', phone: '7071112233', garage: [{ brand: 'Yamaha', model: 'MT-07', year: 2021, km: 21400, cls: 'naked', pwr: 'ice' }] }; ensureBikes(USERS.dana); USERS.dana.primary = USERS.dana.garage[0].id; }

const MA0 = () => ({ fmt: [], svc: [], exp: '', brands: [], langs: [], cls: [], pwr: [], hv: false, prices: {}, equip: [], radius: '', step: 38, history: [] });
const mApp = (u = me()) => u.mechApp || (u.mechApp = MA0());
const mStatus = (u = me()) => (u.id === APP.user && S.mechVerified ? 'verified' : u.mechStatus || 'none');
let M_ERR = '';
function mErr38(a) {
  if (!a.fmt.length) return 'Выберите хотя бы один формат работы.';
  if (!a.svc.length && !a.fmt.includes('tow')) return 'Выберите хотя бы одну услугу.';
  if (!a.exp) return 'Укажите опыт.';
  if (!a.langs.length) return 'Выберите хотя бы один язык.';
  return '';
}
const priced = (a) => [...a.svc, ...(a.fmt.includes('tow') ? ['tow'] : [])];
function mErr39(a) {
  for (const k of priced(a)) { const v = a.prices[k]; if (!/^\d{3,7}$/.test(String(v || '')) || +v < 1000 || +v > 1000000) return `Цена «${SVC5_L[k]}»: от 1\u00a0000 до 1\u00a0000\u00a0000\u00a0₸, целым числом.`; }
  if (a.fmt.includes('mobile') && (!/^\d{1,3}$/.test(String(a.radius)) || +a.radius < 1 || +a.radius > 100)) return 'Радиус выезда: от 1 до 100 км.';
  return '';
}
const mValid = (a) => !mErr38(a) && !mErr39(a);
const mEditable = (st) => ['none', 'draft', 'returned'].includes(st);
function mTouch(u) { if ((u.mechStatus || 'none') === 'none') u.mechStatus = 'draft'; }
const chipM = (act, v, on, label) => `<button class="sxchip ${on ? 'on' : ''}" data-m="${act}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
const mSteps = (cur) => `<ol class="msteps">${[['s38', 'Навыки'], ['s39', 'Цены'], ['s40', 'Проверка']].map(([r, l], i) => `<li class="${r === cur ? 'on' : ''}"><span>${i + 1}</span>${l}</li>`).join('')}</ol>`;
const mOffline = () => (online() ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: анкету можно читать и править — черновик хранится в этой вкладке. Отправка на проверку и смена статуса недоступны и не уйдут автоматически.</div>`);
const mLocked = (st) => (mEditable(st) ? '' : `<div class="pstat">${svg('Lock', 18)}<div><b>${esc(MST[st])}.</b> ${st === 'pending' ? 'Анкета отправлена — изменения недоступны до решения проверки.' : 'Роль подтверждена; анкета только для чтения.'} <button class="alink" data-go="s40">Статус (40)</button></div></div>`);
const mErrBox = () => (M_ERR ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(M_ERR)}</div></div>` : '');

/* ---------- 37 · Подключение роли ---------- */
function render37() {
  const u = me(), st = mStatus(u), a = mApp(u);
  const cta = st === 'verified' ? `<button class="btn primary" data-go="s40">Статус: проверка пройдена · ДЕМО (40)</button>`
    : st === 'pending' ? `<button class="btn primary" data-go="s40">Анкета на проверке — статус (40)</button>`
      : st === 'returned' ? `<button class="btn primary" data-go="s38">Исправить анкету (38)</button><button class="btn secondary" data-go="s40">Причина возврата (40)</button>`
        : st === 'draft' ? `<button class="btn primary" data-go="s${a.step}">Продолжить черновик · шаг ${a.step - 37} из 3</button>` : `<button class="btn primary" data-go="s38" data-m="start">Начать анкету</button>`;
  return pageHead('Стать механиком', `ЭКРАН 37 · ${st === 'verified' ? 'ДЕМО · ПРОВЕРКА ПРОЙДЕНА' : esc(MST[st]).toUpperCase()}`, 's37') + `<div class="pbody aform mech">
    <div class="pcard"><span class="eyebrow">Как подключить роль</span><ol class="mlist"><li><b>Специализация</b> — формат, услуги, опыт, техника (38)</li><li><b>Оборудование и цены</b> — ориентиры цен, радиус выезда (39)</li><li><b>Проверка</b> — отправка анкеты и решение (40)</li></ol></div>
    <div class="pcard"><span class="eyebrow">Что откроется после проверки</span><ul><li>Роль MECHANIC в том же аккаунте и переключение ролей</li><li>Заявки помощи рядом, предложения и сметы — этапы 8–9</li><li>Кабинет механика (41) — этап 8</li></ul></div>
    <div class="pcard"><span class="eyebrow">Условия</span><div class="calc"><span>Комиссия платформы с работ</span><span>${pct(RATES.mechCommission)}</span><span>Сбор с клиента (не с вас)</span><span>${pct(RATES.riderFee)}</span></div>
      <p class="note">${svg('Info', 14)}<span>Единая формула для обеих сторон (решение K15). Mechanic Pro (7%) — V1.2. Демо-условия, договор и выплаты ${tagK('na')}</span></p></div>
    <div class="note">${svg('ShieldAlert', 14)}<span>Заполнение и отправка анкеты роль не активируют. Роль открывается только после проверки. Проверка документов ${tagK('na')}; в прототипе решение принимается тестовым действием.</span></div>
    ${mOffline()}${cta}
  </div>`;
}

/* ---------- 38 · Специализация ---------- */
function render38() {
  const u = me(), st = mStatus(u), a = mApp(u), ed = mEditable(st), dis = ed ? '' : 'disabled';
  const grp = (title, body, note = '') => `<div class="grp"><span class="eyebrow">${title}</span><div class="sxchips" ${ed ? '' : 'aria-disabled="true"'}>${body}</div>${note}</div>`;
  return pageHead('Специализация', 'ЭКРАН 38 · АНКЕТА · ШАГ 1 ИЗ 3', 's38') + `<div class="pbody aform mech ${ed ? '' : 'ro'}">${mSteps('s38')}${mLocked(st)}${mOffline()}
    ${grp('Формат работы', MF.map(([k, l]) => chipM('fmt', k, a.fmt.includes(k), l)).join(''))}
    ${grp('Услуги', MSVC.map(([k, l]) => chipM('svc', k, a.svc.includes(k), l)).join(''))}
    <div class="afield"><label for="m-exp">Опыт</label><select id="m-exp" data-mf="exp" ${dis}><option value="">—</option>${MEXP.map(([k, l]) => `<option value="${k}" ${a.exp === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${grp('Марки', BRANDS.map((b) => chipM('brands', b, a.brands.includes(b), b)).join(''), '<p class="note">Необязательно. Без марок — «любые марки не заявлены».</p>')}
    ${grp('Языки', MLANG.map((l) => chipM('langs', l, a.langs.includes(l), l)).join(''))}
    ${grp('Классы техники', CLS.map(([k, l]) => chipM('cls', k, a.cls.includes(k), l)).join(''), `<p class="note">${svg('Info', 14)}<span>${a.cls.length ? `Заявлено: ${a.cls.length}` : 'Не заявлено — в подборе совместимость по классу будет «не подтверждена».'}</span></p>`)}
    ${grp('Силовые установки', PWR.map(([k, l]) => chipM('pwr', k, a.pwr.includes(k), l)).join(''), `<p class="note">${svg('Info', 14)}<span>${a.pwr.length ? `Заявлено: ${a.pwr.map((k) => PWR_L[k]).join(', ')}` : 'Не заявлено — совместимость по силовой установке не подтверждается.'} Класс и силовая установка независимы.</span></p>`)}
    <div class="grp"><span class="eyebrow">EV: высоковольтная система</span>
      <button class="rowx" data-m="hv" role="switch" aria-checked="${a.hv}" ${dis}><span>${svg('ShieldAlert', 20)}</span><span><b>Работаю с высоковольтной системой EV</b><small>Отдельно от общей работы с электро. Самоотметка не подтверждает квалификацию</small></span><span class="tg ${a.hv ? 'on' : ''}"></span></button>
      ${a.hv && !a.pwr.includes('ev') && !a.pwr.includes('hybrid') ? `<p class="note">${svg('Info', 14)}<span>Отмечена работа с высоковольтной системой, но электро и гибрид не заявлены.</span></p>` : ''}</div>
    ${mErrBox()}
    <div class="sxrow"><button class="btn secondary" data-go="s37">Назад к условиям</button><button class="btn primary" data-m="next38">Далее: цены (39)</button></div>
  </div>`;
}

/* ---------- 39 · Оборудование и цены ---------- */
function render39() {
  const u = me(), st = mStatus(u), a = mApp(u), ed = mEditable(st), dis = ed ? '' : 'disabled';
  const ps = priced(a);
  return pageHead('Цены и оснащение', 'ЭКРАН 39 · АНКЕТА · ШАГ 2 ИЗ 3', 's39') + `<div class="pbody aform mech ${ed ? '' : 'ro'}">${mSteps('s39')}${mLocked(st)}${mOffline()}
    <div class="grp"><span class="eyebrow">Цены — ориентир, ₸</span>${ps.length ? ps.map((k) => `<div class="afield mprice"><label for="m-p-${k}">${esc(SVC5_L[k])}</label><input id="m-p-${k}" data-mf="price" data-k="${k}" inputmode="numeric" maxlength="7" placeholder="например, 10000" value="${esc(a.prices[k] || '')}" ${dis}></div>`).join('') : `<p class="note">${svg('Info', 14)}<span>Сначала выберите услуги на шаге 1.</span></p>`}
      <p class="note">${svg('Info', 14)}<span>Ориентир для клиента. Итоговая цена — по согласованной смете (этап 6).</span></p></div>
    <div class="grp"><span class="eyebrow">Оборудование</span><div class="sxchips">${MEQ.map((e) => chipM('equip', e, a.equip.includes(e), e)).join('')}</div></div>
    ${a.fmt.includes('mobile') ? `<div class="afield"><label for="m-r">Радиус выезда, км</label><input id="m-r" data-mf="radius" inputmode="numeric" maxlength="3" value="${esc(a.radius)}" ${dis}></div>`
      : `<p class="note">${svg('Info', 14)}<span>Выезд не выбран — радиус выезда не задаётся${a.fmt.includes('workshop') ? '; клиенты приезжают в мастерскую' : ''}.</span></p>`}
    <div class="grp"><span class="eyebrow">Фото работ</span><p class="note">${svg('Info', 14)}<span>Загрузка фото ${tagK('na')} — сервисы хранения не подключены.</span></p></div>
    ${mErrBox()}
    <div class="sxrow"><button class="btn secondary" data-go="s38">Назад (38)</button><button class="btn primary" data-m="next39">Далее: проверка (40)</button></div>
  </div>`;
}

/* ---------- 40 · Верификация ---------- */
function mSummary(a) {
  const L = (arr, map) => (arr.length ? arr.map((k) => map[k] || k).join(', ') : 'не заявлено');
  return `<div class="calc msum"><span>Формат</span><span>${esc(L(a.fmt, Object.fromEntries(MF)))}</span><span>Услуги</span><span>${esc(L(a.svc, SVC5_L))}</span><span>Опыт</span><span>${esc((MEXP.find((x) => x[0] === a.exp) || [0, '—'])[1])}</span><span>Марки</span><span>${esc(a.brands.join(', ') || 'не заявлено')}</span><span>Языки</span><span>${esc(a.langs.join(', ') || '—')}</span><span>Классы</span><span>${esc(L(a.cls, CLS_L))}</span><span>Силовые установки</span><span>${esc(L(a.pwr, PWR_L))}</span><span>EV высоковольтная</span><span>${a.hv ? 'заявлено, не подтверждено' : 'не заявлено'}</span>${a.fmt.includes('mobile') ? `<span>Радиус выезда</span><span>${esc(a.radius || '—')} км</span>` : ''}</div>`;
}
function render40() {
  const u = me(), st = mStatus(u), a = mApp(u), demoVer = st === 'verified' && !(a.history || []).some((h) => h.k === 'approve');
  const e38 = mErr38(a), e39 = mErr39(a), can = online() && mEditable(st) && !e38 && !e39;
  let body;
  if (demoVer) body = `<div class="pstat mok">${svg('BadgeCheck', 18)}<div><b>Верифицирован · ДЕМО.</b> Статус задан демо-данными прототипа (тестовый аккаунт), анкета через 37–39 не проходилась.</div></div>`;
  else if (st === 'verified') body = `<div class="pstat mok" role="status">${svg('BadgeCheck', 18)}<div><b>Проверка пройдена · ДЕМО.</b> Роль MECHANIC доступна в этом аккаунте. Решение принято тестовым действием, документы не проверялись. Кабинет механика (41) — этап 8.</div></div>
    <div class="sxrow"><button class="btn primary" data-m="tomech">Переключиться в MECHANIC</button><button class="btn secondary" data-go="s32">Профиль (32)</button></div>`;
  else if (st === 'pending') body = `<div class="pstat" role="status">${svg('Hourglass', 18)}<div><b>Анкета на проверке · ДЕМО.</b> Отправлена ${esc(a.sentAt || '')}. Роль MECHANIC пока закрыта.</div></div>`;
  else body = `${st === 'returned' ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div><b>Возвращена на исправление.</b> ${esc(a.reason || '')}</div></div>` : ''}
    <div class="pcard"><span class="eyebrow">Готовность анкеты</span><div class="mchk"><span class="${e38 ? '' : 'ok'}">${svg(e38 ? 'CircleAlert' : 'CircleCheck', 16)}Специализация${e38 ? ` — ${esc(e38)}` : ''}</span><span class="${e39 ? '' : 'ok'}">${svg(e39 ? 'CircleAlert' : 'CircleCheck', 16)}Цены и радиус${e39 ? ` — ${esc(e39)}` : ''}</span><span>${svg('Info', 16)}Документы — проверка ${tagK('na')}</span></div>
      ${e38 || e39 ? `<button class="btn secondary" data-go="${e38 ? 's38' : 's39'}">Заполнить (${e38 ? '38' : '39'})</button>` : ''}</div>
    ${mErrBox()}<button class="btn primary" data-m="submit" ${can ? '' : 'disabled'}>${st === 'returned' ? 'Отправить повторно · ДЕМО' : 'Отправить на проверку · ДЕМО'}</button>
    ${!online() ? '<small class="d6why">Нет сети — отправка недоступна и не уйдёт автоматически.</small>' : ''}`;
  const test = st === 'pending' ? `<details class="sxtest mtest" open><summary>${svg('Users', 14)}ТЕСТ · решение проверяющего</summary><div class="note">Только для демонстрации. Настоящей проверки документов нет.</div>
    <div class="oact"><button data-m="approve" ${online() ? '' : 'disabled'}><span>Одобрить (демо)<small>${online() ? 'откроет роль MECHANIC' : 'нет сети'}</small></span></button><button data-m="return" ${online() ? '' : 'disabled'}><span>Вернуть на исправление (демо)<small>с причиной</small></span></button></div></details>` : '';
  return pageHead('Верификация', `ЭКРАН 40 · ${st === 'verified' ? 'ДЕМО · ПРОВЕРКА ПРОЙДЕНА' : esc(MST[st]).toUpperCase()}`, 's40') + `<div class="pbody aform mech">${demoVer ? '' : mSteps('s40')}${mOffline()}${body}${test}
    <div class="pcard"><span class="eyebrow">Анкета · заявлено исполнителем</span>${mSummary(a)}
      <p class="note">${svg('ShieldAlert', 14)}<span>Проверено: ${st === 'verified' && !demoVer ? 'анкета одобрена тестовым решением; документы, сертификаты и EV-квалификация не проверялись' : 'ничего'}. Заявленные сведения не делают аккаунт проверенным исполнителем и не добавляют его в выдачу поиска (05–08).</span></p></div>
    <div class="note">${svg('Info', 14)}<span>Загрузка документов, удостоверений и сертификатов, серверное хранение и проверка ${tagK('na')}. Реальные документы не запрашиваются.</span></div>
    ${(a.history || []).length ? `<div class="grp"><span class="eyebrow">История</span><div class="d6hist">${a.history.map((h) => `<small>${esc(h.at)} · ${esc(h.t)}</small>`).join('')}</div></div>` : ''}
  </div>`;
}
Object.assign(SCREEN_RENDER, { '37': render37, '38': render38, '39': render39, '40': render40 });

/* ---------- действия ---------- */
document.addEventListener('click', (e) => { if (e.target.closest('[data-m="start"]')) mTouch(me()); M_ERR = e.target.closest('[data-go]') ? '' : M_ERR; }, true);
/* ошибка проверки — сразу в зоне видимости */
function mShowErr() { render(); const e = page.querySelector('.aerr'); if (e) e.scrollIntoView({ block: 'center' }); }
function mLog(a, k, t) { (a.history || (a.history = [])).push({ k, t, at: nowStamp() }); }
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  const k = b.dataset.m, v = b.dataset.v, u = me(), a = mApp(u), st = mStatus(u);
  const list = ['fmt', 'svc', 'brands', 'langs', 'cls', 'pwr', 'equip'];
  if (list.includes(k)) { if (!mEditable(st)) return; a[k] = a[k].includes(v) ? a[k].filter((x) => x !== v) : [...a[k], v]; if (k === 'fmt' && !a.fmt.includes('mobile')) a.radius = ''; mTouch(u); M_ERR = ''; }
  else if (k === 'hv') { if (!mEditable(st)) return; a.hv = !a.hv; mTouch(u); }
  else if (k === 'next38') { if (mEditable(st)) { M_ERR = mErr38(a); if (M_ERR) return mShowErr(); a.step = 39; mTouch(u); } M_ERR = ''; go('s39'); return; }
  else if (k === 'next39') { if (mEditable(st)) { M_ERR = mErr39(a); if (M_ERR) return mShowErr(); a.step = 40; } M_ERR = ''; go('s40'); return; }
  else if (k === 'submit') {
    if (!online()) { M_ERR = 'Нет сети — отправка недоступна и не уйдёт автоматически.'; }
    else if (!mEditable(st)) { M_ERR = 'Анкета уже отправлена.'; }
    else if (!mValid(a)) { M_ERR = mErr38(a) || mErr39(a); return mShowErr(); }
    else { u.mechStatus = 'pending'; a.sentAt = nowStamp(); a.reason = ''; mLog(a, 'submit', st === 'returned' ? 'Анкета отправлена повторно' : 'Анкета отправлена на проверку'); M_ERR = ''; toast('Анкета отправлена (ДЕМО)'); }
  }
  else if (k === 'approve' || k === 'return') {
    if (!online() || u.mechStatus !== 'pending') return;
    if (k === 'approve') { u.mechStatus = 'verified'; u.mechVerified = true; S.mechVerified = true; mLog(a, 'approve', 'ТЕСТ: анкета одобрена (демо)'); refresh(); }
    else { u.mechStatus = 'returned'; a.reason = MRET; mLog(a, 'return', `ТЕСТ: возвращена на исправление — ${MRET}`); }
  }
  else if (k === 'tomech') { if (S.mechVerified) { setRole('mechanic'); go('s32'); } return; }
  render();
});
page.addEventListener('input', (e) => {
  const f = e.target.dataset.mf; if (!f) return; const u = me(), a = mApp(u); if (!mEditable(mStatus(u))) return;
  const val = e.target.value.replace(/\D/g, '');
  if (f === 'price') { e.target.value = val; a.prices[e.target.dataset.k] = val; }
  else if (f === 'radius') { e.target.value = val; a.radius = val; }
  mTouch(u);
});
page.addEventListener('change', (e) => { if (e.target.dataset.mf === 'exp') { const u = me(); if (!mEditable(mStatus(u))) return; mApp(u).exp = e.target.value; mTouch(u); } });
Object.assign(window.__frame, { mApp: (id) => mApp(id ? USERS[id] : me()), mStatus: (id) => mStatus(id ? USERS[id] : me()) });
