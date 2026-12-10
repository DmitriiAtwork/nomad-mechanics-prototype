/* =====================================================================
   Этап A-P · четыре дополнения MVP в существующих экранах (DS 1.0.2, нумерация 01–55 без изменений).
   A1 добровольная помощь райдеров — 09, 14, 35 · A2 напоминания обслуживания — 33, 34, 35
   A3 одноразовый код прибытия / передачи — 16, 45, 49 · A4 публичный профиль райдера — 32, 35
   Только синтетические данные этой вкладки: без уведомлений, оплаты, звонков и отправки геоданных.
   Коммерческая заявка (ORDER) этим модулем не меняется. Правила экрана 54 механика не затрагиваются.
   ===================================================================== */
const AP = { err: '', modal: null, vol: { cat: '', note: '', loc: false }, rem: {}, code: {} };
const apErr = () => (AP.err ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(AP.err)}</div></div>` : '');
const apModal = () => (AP.modal ? `<div class="sxmodal" role="dialog" aria-modal="true"><div class="sxcard">${AP.modal}<button class="btn secondary" data-ap="mclose">Закрыть</button></div></div>` : '');
const injAfter = (html, marker, add, from) => { const i = html.indexOf(marker, from || 0); return i < 0 ? html : html.slice(0, i + marker.length) + add + html.slice(i + marker.length); };
const injBefore = (html, marker, add) => { const i = html.indexOf(marker); return i < 0 ? html : html.slice(0, i) + add + html.slice(i); };
/* экраны механика и профиля (32–35, 45, 49) остаются на русском, как и прочие экраны вне 01–02, 09–16 */
const ruOnly = (fn) => { const l = APP.lang; APP.lang = 'ru'; try { return fn(); } finally { APP.lang = l; } };
const wrapR = (n, fn) => { const orig = SCREEN_RENDER[n]; SCREEN_RENDER[n] = () => fn(orig()); };
const apL = (ru, en, kk) => (APP.lang === 'en' ? en : APP.lang === 'kk' ? kk || ru : ru);
/* D-040: тексты A1 (09) и A3 (16) на RU / EN / KZ — экраны 09–16 заявлены переведёнными */
const AT = {
  hidden: ['Райдер · профиль скрыт', 'Rider · profile hidden', 'Райдер · профиль жасырын'],
  vreq: ['добровольная помощь', 'voluntary help', 'ерікті көмек'], open: ['открыт', 'open', 'ашық'], closed: ['закрыт', 'closed', 'жабық'], withdrawn: ['отозван', 'withdrawn', 'кері алынды'],
  help: ['Помощь', 'Help', 'Көмек'], author: ['Автор', 'Author', 'Автор'], you: ['вы', 'you', 'сіз'],
  noGuar: ['отклик не гарантирован, сроки не обещаются, без оплаты', 'no guaranteed response, no promised time, no payment', 'жауап кепілдендірілмейді, мерзім уәде етілмейді, төлемсіз'],
  myLoc: ['Ваше местоположение для откликнувшихся', 'Your location for responders', 'Жауап бергендерге сіздің орныңыз'],
  authLoc: ['Местоположение автора', 'Author\'s location', 'Автордың орны'], respLoc: ['Местоположение откликнувшегося', 'Responder\'s location', 'Жауап бергеннің орны'],
  locNo: ['скрыто — согласие не дано', 'hidden — no consent given', 'жасырын — келісім берілмеген'], locClosed: ['скрыто — запрос закрыт', 'hidden — request closed', 'жасырын — сұрау жабық'], demoLL: ['демо-координаты', 'demo coordinates', 'демо-координаттар'],
  responded: ['Откликнулись добровольно', 'Responded voluntarily', 'Ерікті жауап бергендер'], none: ['Пока никто не откликнулся. Это нормально: отклик добровольный.', 'No one has responded yet. That is normal: responding is voluntary.', 'Әзірге ешкім жауап бермеді. Бұл қалыпты: жауап ерікті.'],
  shareMine: ['Передать моё местоположение по этому запросу', 'Share my location for this request', 'Осы сұрау бойынша орнымды беру'], shareMineS: ['Демо-координаты, только откликнувшимся; можно отозвать', 'Demo coordinates, to responders only; can be revoked', 'Демо-координаттар, тек жауап бергендерге; кері алуға болады'],
  close: ['Закрыть запрос', 'Close request', 'Сұрауды жабу'], joined: ['Вы откликнулись.', 'You responded.', 'Сіз жауап бердіңіз.'], joinedS: ['Это добровольно — вы можете отозвать отклик в любой момент.', 'It is voluntary — you can withdraw at any time.', 'Бұл ерікті — жауабыңызды кез келген уақытта кері ала аласыз.'],
  shareResp: ['Передать моё местоположение автору', 'Share my location with the author', 'Орнымды авторға беру'], shareRespS: ['Только по этому запросу; можно отозвать', 'For this request only; can be revoked', 'Тек осы сұрау бойынша; кері алуға болады'],
  leave: ['Отозвать отклик', 'Withdraw response', 'Жауапты кері алу'], join: ['Откликнуться добровольно', 'Respond voluntarily', 'Ерікті жауап беру'], noPenalty: ['Отказ или молчание ничем не наказываются; автоназначения нет.', 'Declining or silence has no consequences; no auto-assignment.', 'Бас тарту не үнсіздік жазаланбайды; автоматты тағайындау жоқ.'],
  closedBy: ['Запрос закрыт автором — местоположение больше не передаётся.', 'Closed by the author — location is no longer shared.', 'Сұрауды автор жапты — орын енді берілмейді.'],
  newReq: ['Новый запрос · добровольная помощь', 'New request · voluntary help', 'Жаңа сұрау · ерікті көмек'], what: ['Что случилось', 'What happened', 'Не болды'], whatPh: ['Например: проколото колесо, нужен насос', 'E.g.: flat tyre, need a pump', 'Мысалы: дөңгелек тесілді, сорғы керек'],
  shareForm: ['Передать моё местоположение откликнувшимся', 'Share my location with responders', 'Орнымды жауап бергендерге беру'], shareFormS: ['По умолчанию выключено · только для этого запроса · демо-координаты', 'Off by default · this request only · demo coordinates', 'Әдепкі бойынша өшірулі · тек осы сұрау · демо-координаттар'],
  send: ['Попросить райдеров рядом · ДЕМО', 'Ask nearby riders · DEMO', 'Жақын райдерлерден сұрау · ДЕМО'], offSend: ['Нет сети — запрос не отправляется и не уйдёт автоматически.', 'No network — the request is not sent and will not be sent automatically.', 'Желі жоқ — сұрау жіберілмейді және автоматты түрде кетпейді.'],
  cancel: ['Отмена', 'Cancel', 'Бас тарту'], notOrder: ['Это не коммерческая заявка: она не создаётся и не меняется. Для механика или эвакуатора —', 'This is not a paid request: none is created or changed. For a mechanic or tow truck —', 'Бұл ақылы өтінім емес: ол жасалмайды және өзгермейді. Механик немесе эвакуатор үшін —'],
  nearby: ['Запросы рядом · вы участвуете добровольно', 'Requests nearby · you take part voluntarily', 'Жақын сұраулар · сіз ерікті қатысасыз'], noneNear: ['Запросов рядом нет.', 'No requests nearby.', 'Жақын маңда сұрау жоқ.'],
  listenOff: ['Чужие запросы рядом не показываются: участие выключено в настройках (35).', 'Other riders\' requests are not shown: taking part is off in settings (35).', 'Басқалардың сұраулары көрсетілмейді: қатысу баптауларда өшірулі (35).'],
  demo: ['ДЕМО', 'DEMO', 'ДЕМО'], eCat: ['Выберите, что случилось.', 'Choose what happened.', 'Не болғанын таңдаңыз.'], eOff: ['Нет сети — действие недоступно.', 'No network — action unavailable.', 'Желі жоқ — әрекет қолжетімсіз.'], eDup: ['У вас уже есть открытый запрос.', 'You already have an open request.', 'Сізде ашық сұрау бар.'],
  evMobile: ['Прибытие исполнителя', 'Provider arrival', 'Орындаушының келуі'], evTow: ['Передача мотоцикла эвакуатору', 'Handover to the tow truck', 'Мотоциклді эвакуаторға беру'], evWs: ['Передача мотоцикла в мастерскую', 'Handover to the workshop', 'Мотоциклді шеберханаға беру'],
  byCode: ['подтверждено кодом', 'confirmed by code', 'кодпен расталды'], codeCard: ['код подтверждения · ДЕМО', 'confirmation code · DEMO', 'растау коды · ДЕМО'],
  until: ['действует до', 'valid until', 'дейін жарамды'], expired: ['срок истёк', 'expired', 'мерзімі өтті'], onlyFor: ['только для', 'only for', 'тек'], oneTime: ['одноразовый · демо-срок 10 мин', 'single-use · demo validity 10 min', 'бір реттік · демо-мерзім 10 мин'],
  newCode: ['Новый код (прежний перестанет действовать)', 'New code (the previous one stops working)', 'Жаңа код (алдыңғысы жарамсыз болады)'], showCode: ['Показать код для', 'Show code for', 'Кодты көрсету:'], offCode: ['Нет сети — новый код не выдаётся.', 'No network — no new code is issued.', 'Желі жоқ — жаңа код берілмейді.'],
  codeNote: ['Покажите код исполнителю при {0}. Подтверждение только добавляет событие в историю: оно не запускает работы, не согласует смету, не проводит оплату и не меняет статус. QR, серверная проверка, продуктовый срок и защита от подбора — этап 15.', 'Show the code to the provider on {0}. Confirmation only adds an event to the history: it does not start work, approve the estimate, take payment or change the status. QR, server-side check, product validity and brute-force protection — stage 15.', 'Кодты орындаушыға {0} көрсетіңіз. Растау тек тарихқа оқиға қосады: жұмысты бастамайды, сметаны келіспейді, төлем жүргізбейді және мәртебені өзгертпейді. QR, серверлік тексеру, өнім мерзімі және таңдаудан қорғау — 15-кезең.'],
  onArr: ['прибытии', 'arrival', 'келгенде'], onHand: ['передаче мотоцикла', 'handover', 'мотоциклді бергенде'], testExp: ['ТЕСТ: истечь срок текущего кода', 'TEST: expire the current code', 'ТЕСТ: ағымдағы кодтың мерзімін өткізу'], testExpS: ['для проверки просроченного кода', 'to check an expired code', 'мерзімі өткен кодты тексеру үшін'],
  a3Head: ['Подтверждение прибытия и передачи', 'Arrival and handover confirmation', 'Келуді және беруді растау'], localCheck: ['локальная ДЕМО-проверка', 'local DEMO check', 'жергілікті ДЕМО-тексеру'],
};
const at = (k, ...a) => { const v = AT[k]; let t = v ? (APP.lang === 'en' ? v[1] : APP.lang === 'kk' ? v[2] : v[0]) : k; a.forEach((x, i) => { t = t.replace(`{${i}}`, x); }); return t; };
USERS.dana && (USERS.dana.demoStats = USERS.dana.demoStats || null);

/* ================= A4 · публичный профиль райдера ================= */
const PUB0 = () => ({ on: false, nick: '', bikes: false, countries: false, trips: false, rating: false });
const pubOf = (uid) => { const u = USERS[uid]; return u.pub || (u.pub = PUB0()); };
const pubName = (uid) => { const p = pubOf(uid); return p.on && p.nick ? p.nick : at('hidden'); };
/* единственный источник публичных полей: здесь нет телефона, email, координат, VIN, госномера, документов и заказов */
function pubFields(uid) {
  const u = USERS[uid], p = pubOf(uid), st = u.demoStats, out = [];
  if (p.bikes) out.push(['Мотоциклы', (u.garage || []).map((b) => `${b.brand} ${b.model}`).join(', ') || 'нет']);
  if (p.countries) out.push(['Страны', st ? `${st.countries} · ДЕМО` : 'нет данных']);
  if (p.trips) out.push(['Поездки', st ? `${fmtKmP(st.km)} в пути · ДЕМО` : 'нет данных']);
  if (p.rating) out.push(['Рейтинг', st ? `★ ${st.rating} · ДЕМО` : 'нет оценок']);
  return out;
}
function pubCard(uid, mode) {
  const p = pubOf(uid), nick = p.nick || '—', ini = (p.nick || '?').trim().slice(0, 2).toUpperCase();
  if (mode === 'public' && !p.on) return `<div class="ap4card hidden"><span class="avatar" style="width:44px;height:44px">${svg('User', 18)}</span><div><b>Райдер</b><small>Профиль скрыт</small></div></div>`;
  const f = pubFields(uid);
  return `<div class="ap4card"><span class="avatar" style="width:44px;height:44px">${esc(ini)}</span><div><b>${esc(nick)}</b><small>${mode === 'preview' && !p.on ? 'Будет видно после публикации' : 'Публичный профиль райдера'}</small></div></div>
    ${f.length ? `<div class="calc ap4f">${f.map(([k, v]) => `<span>${esc(k)}</span><span>${esc(v)}</span>`).join('')}</div>` : `<small class="sxmuted">Дополнительные поля выключены — видны только ник и аватар (без фото).</small>`}`;
}
function pubPreview(uid) {
  const p = pubOf(uid);
  return `<div class="pcard ap4prev" aria-label="Как видят другие"><div class="sfhead"><span class="eyebrow">Как видят другие</span><span class="tagx ${p.on ? 'ok' : ''}">${p.on ? 'опубликован' : 'скрыт'}</span></div>
    ${p.on ? pubCard(uid, 'preview') : `${pubCard(uid, 'public')}<p class="note">${svg('Info', 14)}<span>Сейчас другие видят только «Райдер · профиль скрыт». После публикации:</span></p>${pubCard(uid, 'preview')}`}
    <small class="sxmuted">Никогда не публикуются: телефон, email, точное местоположение, VIN, госномер, документы и история заказов.</small></div>`;
}

/* ================= A1 · добровольная помощь ================= */
const VOL = { seq: 0, reqs: [] };
const volOn = (uid = APP.user) => !!USERS[uid].volListen;
const volMine = () => VOL.reqs.find((r) => r.by === APP.user && r.status === 'open');
const volOthers = () => VOL.reqs.filter((r) => r.by !== APP.user && (r.status === 'open' || r.resp.some((x) => x.by === APP.user)));
const VOL_LL = (uid) => { const h = here(); const k = Object.keys(USERS).indexOf(uid) + 1; return [h[0] + k * 0.0031, h[1] - k * 0.0017]; };
const llTxt = (uid) => `${fmtLL(VOL_LL(uid))} · ${at('demoLL')}`;
function volLocLine(r, uid, label) {
  const open = r.status === 'open', share = uid === r.by ? r.loc : (r.resp.find((x) => x.by === uid) || {}).loc;
  return `<div class="rowx apvl"><span>${svg('LocateFixed', 18)}</span><span><b>${esc(label)}</b><small>${open && share ? esc(llTxt(uid)) : open ? at('locNo') : at('locClosed')}</small></span></div>`;
}
function volReqCard(r) {
  const mine = r.by === APP.user, me1 = r.resp.find((x) => x.by === APP.user && x.status === 'active'), open = r.status === 'open';
  const act = r.resp.filter((x) => x.status === 'active');
  return `<div class="pcard apvol ${open ? '' : 'closed'}" data-vreq="${r.id}"><div class="sfhead"><span class="eyebrow">${esc(r.id)} · ${at('vreq')}</span><span class="tagx ${open ? 'warn' : ''}">${open ? at('open') : r.status === 'closed' ? at('closed') : at('withdrawn')}</span></div>
    <b>${esc(sxo('cats', r.cat) || at('help'))}</b>${r.note ? `<p class="w8text">${esc(r.note)}</p>` : ''}
    <small class="sxmuted">${at('author')}: <button class="alink" data-ap="pub" data-v="${r.by}">${esc(mine ? at('you') : pubName(r.by))}</button> · ${hm(r.at)} · ${at('noGuar')}</small>
    ${volLocLine(r, r.by, mine ? at('myLoc') : at('authLoc'))}
    ${mine ? `<span class="eyebrow">${at('responded')} · ${act.length}</span>${act.length ? act.map((x) => `<div class="apresp"><button class="alink" data-ap="pub" data-v="${x.by}">${esc(pubName(x.by))}</button><small>${hm(x.at)}</small>${volLocLine(r, x.by, at('respLoc'))}</div>`).join('') : `<small class="sxmuted">${at('none')}</small>`}
      ${open ? `<button class="rowx" data-ap="vloc" data-v="${r.id}" role="switch" aria-checked="${r.loc}" ${online() ? '' : 'disabled'}><span></span><span><b>${at('shareMine')}</b><small>${at('shareMineS')}</small></span><span class="tg ${r.loc ? 'on' : ''}"></span></button>
        <button class="btn secondary" data-ap="vclose" data-v="${r.id}" ${online() ? '' : 'disabled'}>${at('close')}</button>` : ''}`
      : open ? (me1 ? `<div class="pstat mok">${svg('CircleCheck', 18)}<div><b>${at('joined')}</b> ${at('joinedS')}</div></div>
          <button class="rowx" data-ap="rloc" data-v="${r.id}" role="switch" aria-checked="${me1.loc}" ${online() ? '' : 'disabled'}><span></span><span><b>${at('shareResp')}</b><small>${at('shareRespS')}</small></span><span class="tg ${me1.loc ? 'on' : ''}"></span></button>
          <button class="btn secondary" data-ap="vleave" data-v="${r.id}" ${online() ? '' : 'disabled'}>${at('leave')}</button>`
        : `<button class="btn primary" data-ap="vjoin" data-v="${r.id}" ${online() ? '' : 'disabled'}>${at('join')}</button><small class="sxmuted">${at('noPenalty')}</small>`)
        : `<small class="sxmuted">${at('closedBy')}</small>`}
  </div>`;
}
function volBlock() {
  const lead = apL('Райдеры рядом могут откликнуться добровольно. Отклик не гарантирован, сроки не обещаются, оплаты нет. При угрозе жизни звоните в экстренные службы — кнопка выше.',
    'Nearby riders may respond voluntarily. A response is not guaranteed, no time is promised, no payment. If life is at risk, call emergency services above.',
    'Жақын райдерлер өз еркімен жауап бере алады. Жауап кепілдендірілмейді, мерзім уәде етілмейді, төлем жоқ. Өмірге қауіп болса — жоғарыдағы шұғыл қызметтерге қоңырау шалыңыз.');
  let body;
  if (!APP.auth) body = `<p class="sxlead">${apL('Войдите, чтобы попросить райдеров рядом или откликнуться.', 'Sign in to ask nearby riders or to respond.', 'Жақын райдерлерден сұрау үшін кіріңіз.')}</p>`;
  else {
    const mine = volMine(), others = volOthers(), closedMine = VOL.reqs.filter((r) => r.by === APP.user && r.status !== 'open').slice(-1);
    body = `${mine ? volReqCard(mine) : AP.vol.form ? `<div class="pcard apvform"><span class="eyebrow">${at('newReq')}</span>
        <div class="sxchips">${CATS_SOS.map((c) => `<button class="sxchip ${AP.vol.cat === c ? 'on' : ''}" data-ap="vcat" data-v="${c}" aria-pressed="${AP.vol.cat === c}">${esc(sxo('cats', c))}</button>`).join('')}</div>
        <div class="afield"><label for="ap-vnote">${at('what')} · <span id="ap-vcnt">${AP.vol.note.length}</span>/300</label><textarea id="ap-vnote" data-apf="vnote" maxlength="300" placeholder="${at('whatPh')}">${esc(AP.vol.note)}</textarea></div>
        <button class="rowx" data-ap="vfloc" role="switch" aria-checked="${AP.vol.loc}"><span></span><span><b>${at('shareForm')}</b><small>${at('shareFormS')}</small></span><span class="tg ${AP.vol.loc ? 'on' : ''}"></span></button>
        ${apErr()}<button class="btn primary" data-ap="vsend" ${online() ? '' : 'disabled'}>${svg('Users', 18)}${at('send')}</button>${online() ? '' : `<small class="d6why">${at('offSend')}</small>`}
        <button class="btn secondary" data-ap="vcancel">${at('cancel')}</button>
        <p class="note">${svg('Info', 14)}<span>${at('notOrder')} «${esc(sx('techStart'))}».</span></p></div>`
      : `<button class="btn secondary apvstart" data-ap="vnew">${svg('Users', 18)}${apL('Попросить райдеров рядом · добровольно', 'Ask nearby riders · voluntary', 'Жақын райдерлерден сұрау · ерікті')}</button>`}
      ${closedMine.map(volReqCard).join('')}
      ${volOn() ? (others.length ? `<span class="eyebrow">${at('nearby')}</span>${others.map(volReqCard).join('')}` : `<small class="sxmuted">${at('noneNear')}</small>`)
        : `<small class="sxmuted">${at('listenOff')}</small>`}`;
  }
  return `<section class="sosblock vol" aria-label="Добровольная помощь райдеров"><h4>${apL('Помощь райдеров · добровольно', 'Rider help · voluntary', 'Райдерлер көмегі · ерікті')}</h4><p class="sxlead">${lead}</p>${body}<span class="pk demo">${at('demo')}</span></section>`;
}
function volDo(a, id) {
  const r = VOL.reqs.find((x) => x.id === id);
  if (!online() && a !== 'vfloc') { AP.err = at('eOff'); return; }
  if (a === 'vsend') {
    if (volMine()) { AP.err = at('eDup'); return; }
    if (!AP.vol.cat) { AP.err = at('eCat'); return; }
    VOL.seq += 1; VOL.reqs.push({ id: `VH-${String(VOL.seq).padStart(3, '0')}`, by: APP.user, at: nowIso(), cat: AP.vol.cat, note: AP.vol.note.trim(), loc: AP.vol.loc, status: 'open', resp: [] });
    AP.vol = { cat: '', note: '', loc: false }; toast('Запрос отправлен райдерам рядом (ДЕМО)');
  } else if (!r) return;
  else if (a === 'vclose' && r.by === APP.user) { r.status = 'closed'; r.loc = false; r.closedAt = nowIso(); r.resp.forEach((x) => { x.loc = false; }); }
  else if (a === 'vloc' && r.by === APP.user && r.status === 'open') r.loc = !r.loc;
  else if (a === 'vjoin' && r.by !== APP.user && r.status === 'open' && volOn()) { const x = r.resp.find((y) => y.by === APP.user); if (x) { x.status = 'active'; x.loc = false; } else r.resp.push({ by: APP.user, at: nowIso(), status: 'active', loc: false }); }
  else if (a === 'vleave') { const x = r.resp.find((y) => y.by === APP.user); if (x) { x.status = 'withdrawn'; x.loc = false; } }
  else if (a === 'rloc' && r.status === 'open') { const x = r.resp.find((y) => y.by === APP.user && y.status === 'active'); if (x) x.loc = !x.loc; }
}

/* ================= A2 · напоминания обслуживания ================= */
const REM_HINT = { ice: [6000, 12, 'Масло и фильтр'], ev: [10000, 12, 'Тормоза и высоковольтная система'], hybrid: [6000, 12, 'Масло, фильтр и тяговая батарея'] };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
if (APP.notif.maint === undefined) APP.notif.maint = true;
const remDue = (b) => { const r = b.rem; return !!(r && r.on && ((r.date && r.date <= todayIso()) || (r.km && b.km && +b.km >= +r.km))); };
/* локальное срабатывание: без сети и без push — при каждом показе экрана в этой вкладке */
function remCheck() {
  if (!APP.auth || !APP.notif.maint) return;
  (me().garage || []).forEach((b) => { if (remDue(b) && !b.rem.firedAt) { b.rem.firedAt = nowIso(); toast(`Напоминание: ${b.rem.title} — ${b.brand} ${b.model} (локально)`); } });
}
const remWhen = (r) => [r.date ? `${dmy(r.date)}` : '', r.km ? `при ${fmtKmP(r.km)}` : ''].filter(Boolean).join(' или ');
function remCard(b) {
  const r = b.rem, f = AP.rem[b.id], hint = b.pwr && REM_HINT[b.pwr];
  if (f) return `<div class="pcard aprem"><span class="eyebrow">Напоминание обслуживания · ${esc(b.brand)} ${esc(b.model)}</span>
    <div class="afield"><label for="ap-rt">Что сделать</label><input id="ap-rt" data-apr="title" maxlength="60" value="${esc(f.title)}"></div>
    <div class="arow2"><div class="afield"><label for="ap-rd">Дата</label><input id="ap-rd" type="date" data-apr="date" value="${esc(f.date)}"></div>
      <div class="afield"><label for="ap-rk">или пробег, км</label><input id="ap-rk" data-apr="km" inputmode="numeric" maxlength="6" value="${esc(f.km)}" placeholder="${b.km ? +b.km + (hint ? hint[0] : 5000) : ''}"></div></div>
    <span class="eyebrow">Интервал повтора</span>
    ${hint ? `<p class="note">${svg('Info', 14)}<span>Тип техники: ${esc(PWR_L[b.pwr])}${b.cls ? `, ${esc(CLS_L[b.cls])}` : ''}. Ориентир ДЕМО: «${esc(hint[2])}» каждые ${fmtKmP(hint[0])} или ${hint[1]} мес — не регламент производителя, можно изменить.</span></p>`
      : `<p class="note">${svg('Info', 14)}<span>Тип техники не указан — интервал задайте вручную (или укажите тип в карточке мотоцикла).</span></p>`}
    <div class="arow2"><div class="afield"><label for="ap-rek">каждые, км</label><input id="ap-rek" data-apr="ekm" inputmode="numeric" maxlength="6" value="${esc(f.ekm)}"></div>
      <div class="afield"><label for="ap-rem">или каждые, мес</label><input id="ap-rem" data-apr="emo" inputmode="numeric" maxlength="2" value="${esc(f.emo)}"></div></div>
    ${apErr()}<div class="sxrow"><button class="btn primary" data-ap="rsave" data-v="${b.id}">Сохранить</button><button class="btn secondary" data-ap="rcancel" data-v="${b.id}">Отмена</button></div>
    <small class="sxmuted">Напоминание работает локально на устройстве; push и телеметрия ${tagK('na')}.</small></div>`;
  if (!r) return `<div class="pcard aprem"><span class="eyebrow">Напоминание обслуживания</span><p class="note">${svg('Clock', 14)}<span>Не задано. Напоминание по дате и/или пробегу для этого мотоцикла.</span></p><button class="btn secondary" data-ap="redit" data-v="${b.id}">${svg('Plus', 18)}Задать напоминание</button></div>`;
  const due = remDue(b);
  return `<div class="pcard aprem ${due ? 'due' : ''}"><div class="sfhead"><span class="eyebrow">Напоминание обслуживания</span><span class="tagx ${due ? 'warn' : r.on ? 'ok' : ''}">${!r.on ? 'выключено' : due ? 'пора' : 'включено'}</span></div>
    <b>${esc(r.title)}</b><small class="sxmuted">${esc(remWhen(r))}${r.ekm || r.emo ? ` · повтор: ${[r.ekm ? `каждые ${fmtKmP(r.ekm)}` : '', r.emo ? `${r.emo} мес` : ''].filter(Boolean).join(' или ')}` : ''}${r.firedAt ? ` · сработало ${dmy(r.firedAt)} ${hm(r.firedAt)} локально` : ''}</small>
    ${!APP.notif.maint ? `<p class="note">${svg('Info', 14)}<span>Напоминания выключены в настройках уведомлений (35) — не срабатывают.</span></p>` : ''}
    ${due && APP.notif.maint ? `<button class="btn primary" data-ap="rquote" data-v="${b.id}">${svg('Search', 18)}Запросить стоимость: ${esc(r.title)} (08 → 07)</button><button class="btn secondary" data-ap="rdone" data-v="${b.id}">Выполнено — следующее по интервалу</button>` : ''}
    <div class="sxrow"><button class="btn secondary" data-ap="redit" data-v="${b.id}">Изменить</button><button class="btn secondary" data-ap="rtoggle" data-v="${b.id}">${r.on ? 'Выключить' : 'Включить'}</button><button class="btn secondary" data-ap="rdel" data-v="${b.id}">Удалить</button></div></div>`;
}
function remSave(b) {
  const f = AP.rem[b.id], t = f.title.trim();
  if (t.length < 2) return 'Укажите, что сделать.';
  if (!f.date && !f.km) return 'Задайте дату и/или пробег.';
  if (f.km && (!/^\d{1,6}$/.test(f.km) || (b.km && +f.km <= +b.km))) return `Пробег — целое число больше текущего (${fmtKmP(b.km)}).`;
  if (f.ekm && !/^\d{3,6}$/.test(f.ekm)) return 'Интервал, км — от 100 до 999 999.';
  if (f.emo && (!/^\d{1,2}$/.test(f.emo) || +f.emo < 1 || +f.emo > 60)) return 'Интервал, мес — от 1 до 60.';
  if (!b.pwr && !f.ekm && !f.emo) return 'Тип техники не указан — задайте интервал вручную (км или месяцы).';
  b.rem = { title: t, date: f.date, km: f.km ? +f.km : null, ekm: f.ekm ? +f.ekm : null, emo: f.emo ? +f.emo : null, on: true, firedAt: null };
  delete AP.rem[b.id]; return '';
}

/* ================= A3 · одноразовый код прибытия / передачи ================= */
const A3_TTL = 10 * 60 * 1000;                                   // ДЕМО-срок; продуктовый срок и защита от подбора — этап 15
const a3 = (s) => s.a3 || (s.a3 = { codes: [], events: [], drafts: [] });
const A3_EVK = { mobile: 'evMobile', tow: 'evTow', workshop: 'evWs' };
const A3_EVL = (k) => at(A3_EVK[k]);
const a3Can = (s) => s.executor && !s.cancelled && !TERMINAL(s) && !['done', 'delivered'].includes(s.status);
function a3Issue(s) {
  const A = a3(s); A.codes.forEach((c) => { if (!c.used && !c.void) c.void = true; });
  let code; do { code = String(Math.floor(100000 + Math.random() * 900000)); } while (ORDER.services.some((x) => (x.a3 && x.a3.codes || []).some((c) => c.code === code)));
  A.codes.push({ code, svc: s.id, for: s.executor, at: Date.now(), exp: Date.now() + A3_TTL, used: false, void: false });
}
function a3Check(s, code, by) {
  let hit = null, host = null;
  ORDER.services.forEach((x) => (x.a3 ? x.a3.codes : []).forEach((c) => { if (c.code === code) { hit = c; host = x; } }));
  if (!hit) return 'Код не найден. Проверьте цифры.';
  if (host !== s || hit.for !== by) return 'Код выдан для другого назначения — не для этой услуги или не вам.';
  if (hit.used) return 'Код уже использован — повторно не принимается.';
  if (hit.void) return 'Код заменён новым — попросите заказчика показать актуальный.';
  if (Date.now() > hit.exp) return 'Срок кода истёк (демо-срок 10 минут). Попросите новый код.';
  hit.used = true; a3(s).events.push({ type: s.kind, at: nowIso(), by, check: 'локальная ДЕМО-проверка' }); a3(s).drafts = [];
  return '';
}
const a3Events = (s) => (s.a3 && s.a3.events.length ? `<div class="golist a3ev">${s.a3.events.map((e) => `<div class="go"><span class="nb">${svg('ShieldCheck', 16)}</span><span><b>${esc(A3_EVL(e.type))} ${at('byCode')}</b><small>${dmy(e.at)} ${hm(e.at)} · ${esc(exName(e.by))} · ${at('localCheck')}</small></span></div>`).join('')}</div>` : '');
function a3Rider(s) {
  if (!s.executor || s.cancelled) return '';
  const A = a3(s), live = A.codes.find((c) => !c.used && !c.void), exp = live && Date.now() > live.exp;
  return `<div class="pcard a3card" data-a3svc="${s.id}"><span class="eyebrow">${esc(A3_EVL(s.kind))} · ${at('codeCard')}</span>
    ${a3Events(s)}
    ${a3Can(s) ? (live ? `<div class="a3code" aria-label="Код подтверждения"><b>${live.code.slice(0, 3)} ${live.code.slice(3)}</b><small>${exp ? at('expired') : `${at('until')} ${hm(new Date(live.exp).toISOString())}`} · ${at('onlyFor')} ${esc(exName(live.for))} · ${at('oneTime')}</small></div>
        <button class="btn secondary" data-ap="a3new" data-v="${s.id}" ${online() ? '' : 'disabled'}>${at('newCode')}</button>`
      : `<button class="btn secondary" data-ap="a3new" data-v="${s.id}" ${online() ? '' : 'disabled'}>${svg('ShieldCheck', 18)}${at('showCode')} ${esc(exName(s.executor))}</button>`)
      + (online() ? '' : `<small class="d6why">${at('offCode')}</small>`) : ''}
    <p class="note">${svg('Info', 14)}<span>${at('codeNote', s.kind === 'mobile' ? at('onArr') : at('onHand'))}</span></p>
    ${a3Can(s) && live ? `<details class="sxtest"><summary>${svg('Users', 14)}${sx('test')}</summary><div class="oact"><button data-ap="a3age" data-v="${s.id}"><span>${at('testExp')}<small>${at('testExpS')}</small></span></button></div></details>` : ''}</div>`;
}
function a3Mech(s) {
  if (!s || s.executor !== APP.user) return '';
  const A = a3(s), f = AP.code[s.id] || '';
  return `<div class="pcard a3card mech"><span class="eyebrow">${esc(A3_EVL(s.kind))} · код от заказчика · ДЕМО</span>${a3Events(s)}
    ${a3Can(s) ? `<div class="afield"><label for="ap-c${s.id}">Код из приложения заказчика</label><input id="ap-c${s.id}" data-apc="${s.id}" inputmode="numeric" maxlength="6" value="${esc(f)}" placeholder="6 цифр"></div>
      ${apErr()}<button class="btn secondary" data-ap="a3chk" data-v="${s.id}">${online() ? 'Подтвердить кодом · ДЕМО-проверка в прототипе' : 'Сохранить локально · не подтверждено'}</button>
      ${A.drafts.filter((x) => x.by === APP.user).map((x) => `<div class="pstat a3draft">${svg('WifiOff', 18)}<div><b>Не подтверждено.</b> Код ${esc(x.code)} сохранён на устройстве ${hm(x.at)} (${esc(x.where)}). Не отправляется автоматически и статус не меняет.</div></div>
        <button class="btn primary" data-ap="a3re" data-v="${s.id}" data-c="${esc(x.code)}" ${online() ? '' : 'disabled'}>Подтвердить повторно</button>`).join('')}` : ''}
    <small class="sxmuted">Сейчас проверка — локальная ДЕМО в этой вкладке; в продукте код проверяет сервер (этап 15). Статус услуги код не меняет — ${s.kind === 'mobile' ? 'прибытие на место' : s.kind === 'tow' ? 'погрузка и доставка' : 'приём мотоцикла'} отмечается отдельно.</small></div>`;
}

/* ================= встраивание в экраны ================= */
wrapR('09', (h) => { const i = h.indexOf('<section class="sosblock tech"'); const j = i < 0 ? -1 : h.indexOf('</section>', i); return j < 0 ? h + apModal() : h.slice(0, j + 10) + volBlock() + h.slice(j + 10) + apModal(); });
wrapR('14', (h) => h.replace(`<button class="sxopt" disabled><span class="r"></span><span><b>${esc(xto('other', 'rider'))}</b><small>${xt('otherNote')}</small></span></button>`,
  `<button class="sxopt apv14" data-ap="v14"><span class="r"></span><span><b>${esc(xto('other', 'rider'))}</b><small>${apL('Отдельно: добровольно, без гарантии и оплаты — на экране SOS', 'Separate: voluntary, no guarantee or payment — on the SOS screen', 'Бөлек: ерікті, кепілсіз және төлемсіз — SOS экранында')}</small></span></button>`));
wrapR('16', (h) => { if (!ORDER.services || ORDER.requester !== APP.user || ORDER.cancelled) return h; const add = ORDER.services.filter((s) => s.executor && !s.cancelled).map(a3Rider).join(''); return add ? injBefore(h, `<span class="eyebrow">${xt('svcList')}</span>`, `<span class="eyebrow">${at('a3Head')}</span>${add}`) : h; });
wrapR('45', (h) => { const s = wSvc(); return s ? injBefore(h, '<button class="btn secondary" data-go="s48"', ruOnly(() => a3Mech(s))) : h; });
wrapR('49', (h) => { const d = f9Ctx(); if (!d || d.t !== 'sos' || !d.s.a3 || !d.s.a3.events.length) return h; const i = h.indexOf('Завершение отмечает исполнитель (K13)'); const k = i < 0 ? -1 : h.lastIndexOf('<div class="note">', i); return k < 0 ? h : h.slice(0, k) + `<div class="grp"><span class="eyebrow">События подтверждения · не меняют статус</span>${ruOnly(() => a3Events(d.s))}</div>` + h.slice(k); });
wrapR('32', (h) => injBefore(h, '<div class="golist">', `<div class="grp ap4"><span class="eyebrow">Публичный профиль райдера · ${pubOf(APP.user).on ? 'опубликован' : 'скрыт'}</span>${pubPreview(APP.user)}<button class="btn secondary" data-go="s35">${pubOf(APP.user).on ? 'Настроить или скрыть (35)' : 'Настроить публикацию (35)'}</button></div>`));
wrapR('33', (h) => { const due = (me().garage || []).filter((b) => APP.notif.maint && remDue(b)); return injAfter(h, '<div class="pbody aform">', due.length ? `<div class="grp apdue"><span class="eyebrow">Напоминания · сработали локально</span><div class="golist">${due.map((b) => `<button class="go" data-p="openbike" data-v="${b.id}"><span class="nb">${svg('Clock', 16)}</span><span><b>${esc(b.rem.title)}</b><small>${esc(b.brand)} ${esc(b.model)} · ${esc(remWhen(b.rem))}</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>`).join('')}</div></div>` : (APP.notif.maint ? '' : `<p class="note">${svg('Info', 14)}<span>Напоминания обслуживания выключены в настройках (35).</span></p>`)); });
wrapR('34', (h) => { const u = me(), b = (u.garage || []).find((x) => x.id === APP.bikeSel); if (!b) return h; return injBefore(h.replace(`Регламент производителя и напоминания о ТО ${tagK('na')} — показаны демо-значения.`, `Регламент производителя ${tagK('na')} — показаны демо-значения. Напоминание — выше.`), '<div class="grp"><span class="eyebrow">Регламент обслуживания', remCard(b)); });
wrapR('35', (h) => {
  const u = me(), p = pubOf(u.id);
  h = injBefore(h, `<div class="note">${svg('Info', 14)}Экстренные службы не зависят от уведомлений приложения.</div>`, sw('notif.maint', APP.notif.maint, 'Напоминания обслуживания', 'По дате и пробегу из гаража · локально, без сети'));
  const a1 = `<div class="grp ap1set"><span class="eyebrow">Добровольная помощь райдеров</span>
    <button class="rowx" data-ap="vlisten" role="switch" aria-checked="${volOn()}"><span></span><span><b>Показывать запросы райдеров рядом</b><small>Участие добровольное; по умолчанию выключено</small></span><span class="tg ${volOn() ? 'on' : ''}"></span></button>
    <div class="note">${svg('Info', 14)}<span>Местоположение по умолчанию не передаётся никому. Согласие даётся отдельно на каждый запрос и прекращается при отзыве или закрытии запроса. Только демо-координаты.</span></div></div>`;
  const a4 = `<div class="grp ap4set"><span class="eyebrow">Публичный профиль райдера</span>
    ${pubPreview(u.id)}
    <div class="afield"><label for="ap-nick">Ник · 2–24 символа</label><input id="ap-nick" data-apn maxlength="24" value="${esc(p.nick)}" placeholder="Например, SteppeRider"></div>
    <small class="sxmuted">Аватар — первые буквы ника. Фото ${tagK('na')} — профиль без фото.</small>
    ${[['bikes', 'Мотоциклы', 'Марка и модель — без VIN и госномера'], ['countries', 'Страны', 'Количество стран · ДЕМО'], ['trips', 'Поездки', 'Километры в пути · ДЕМО'], ['rating', 'Рейтинг', 'Рейтинг райдера · ДЕМО']].map(([k, l, s]) => `<button class="rowx" data-ap="pf" data-v="${k}" role="switch" aria-checked="${p[k]}" ${p.on ? '' : 'disabled'}><span></span><span><b>${l}</b><small>${s}${p.on ? '' : ' · доступно после публикации'}</small></span><span class="tg ${p[k] ? 'on' : ''}"></span></button>`).join('')}
    ${apErr()}${p.on ? `<button class="btn secondary" data-ap="punpub">Скрыть профиль — отозвать согласие</button>` : `<button class="btn primary" data-ap="ppub">Опубликовать профиль: ник и аватар</button><small class="sxmuted">Публикация — только по этому явному действию. Дополнительные поля выключены и включаются по одному.</small>`}</div>`;
  return injBefore(h, '<div class="grp"><span class="eyebrow">Безопасность аккаунта</span>', a1 + a4) + apModal();
});

/* ================= действия ================= */
document.addEventListener('click', (e) => { if (e.target.closest('[data-go],[data-act="pback"],[data-s="back"],[data-s="go"]')) { AP.err = ''; } }, true);
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ap]'); if (!b) return;
  const a = b.dataset.ap, v = b.dataset.v; AP.err = '';
  const u = me(), g = u.garage || [], bike = g.find((x) => x.id === v);
  if (a === 'mclose') AP.modal = null;
  else if (a === 'pub') AP.modal = `<span class="eyebrow">Публичный профиль райдера</span>${pubCard(v, v === APP.user ? 'preview' : 'public')}`;
  else if (a === 'vnew') AP.vol.form = true;
  else if (a === 'vcancel') AP.vol = { cat: '', note: '', loc: false };
  else if (a === 'vcat') AP.vol.cat = v;
  else if (a === 'vfloc') AP.vol.loc = !AP.vol.loc;
  else if (a === 'v14') { AP.vol.form = true; if (DRAFT.cat) AP.vol.cat = DRAFT.cat; go('s09'); return; }
  else if (['vsend', 'vclose', 'vloc', 'vjoin', 'vleave', 'rloc'].includes(a)) volDo(a, v);
  else if (a === 'vlisten') u.volListen = !u.volListen;
  else if (a === 'ppub') { const n = (pubOf(u.id).nick || '').trim(); if (n.length < 2) AP.err = 'Укажите ник от 2 до 24 символов.'; else if (/\d{6,}|@/.test(n)) AP.err = 'Ник не должен содержать телефон или email.'; else pubOf(u.id).on = true; }
  else if (a === 'punpub') { const p = pubOf(u.id); Object.assign(p, { on: false, bikes: false, countries: false, trips: false, rating: false }); }
  else if (a === 'pf') { const p = pubOf(u.id); if (p.on) p[v] = !p[v]; }
  else if (a === 'redit' && bike) { const r = bike.rem || {}, hint = bike.pwr && REM_HINT[bike.pwr]; AP.rem[v] = { title: r.title || (hint ? hint[2] : ''), date: r.date || '', km: r.km ? String(r.km) : '', ekm: r.ekm ? String(r.ekm) : hint ? String(hint[0]) : '', emo: r.emo ? String(r.emo) : hint ? String(hint[1]) : '' }; }
  else if (a === 'rcancel') delete AP.rem[v];
  else if (a === 'rsave' && bike) AP.err = remSave(bike);
  else if (a === 'rtoggle' && bike && bike.rem) { bike.rem.on = !bike.rem.on; if (bike.rem.on) bike.rem.firedAt = null; }
  else if (a === 'rdel' && bike) delete bike.rem;
  else if (a === 'rdone' && bike && bike.rem) { const r = bike.rem; if (r.emo) { const d = new Date(); d.setMonth(d.getMonth() + r.emo); r.date = d.toISOString().slice(0, 10); } else r.date = ''; r.km = r.ekm && bike.km ? +bike.km + r.ekm : null; r.firedAt = null; if (!r.date && !r.km) r.on = false; }
  else if (a === 'rquote' && bike) { setBike(bike.id); SF_INIT = true; SF.svc = 'to'; go('s08'); return; }
  else if (a === 'a3new') { const s = ORDER.services.find((x) => x.id === v); if (s && online() && ORDER.requester === APP.user && a3Can(s)) a3Issue(s); }
  else if (a === 'a3age') { const s = ORDER.services.find((x) => x.id === v); const c = s && a3(s).codes.find((x) => !x.used && !x.void); if (c) c.exp = Date.now() - 1000; }
  else if (a === 'a3chk' || a === 'a3re') {
    const s = ORDER.services.find((x) => x.id === v); if (!s || s.executor !== APP.user) return;
    const code = a === 'a3re' ? b.dataset.c : (AP.code[v] || '').trim();
    if (!/^\d{6}$/.test(code)) AP.err = 'Код — 6 цифр.';
    else if (!online()) { if (a === 'a3chk') { a3(s).drafts.push({ code, at: nowIso(), by: APP.user, where: `${fmtLL(here())} · демо-координаты устройства` }); AP.code[v] = ''; } }
    else { const st = s.status; AP.err = a3Check(s, code, APP.user); if (!AP.err) { AP.code[v] = ''; toast(`${A3_EVL(s.kind)} подтверждено (ДЕМО)`); } if (s.status !== st) console.error('A3 changed status'); }
  } else return;
  render();
});
page.addEventListener('input', (e) => {
  const t = e.target;
  if (t.matches('[data-apf=vnote]')) { AP.vol.note = t.value.slice(0, 300); const n = page.querySelector('#ap-vcnt'); if (n) n.textContent = AP.vol.note.length; }
  else if (t.dataset.apr) { const id = APP.bikeSel, f = AP.rem[id]; if (!f) return; if (['km', 'ekm', 'emo'].includes(t.dataset.apr)) t.value = t.value.replace(/\D/g, ''); f[t.dataset.apr] = t.value; }
  else if (t.dataset.apc) { t.value = t.value.replace(/\D/g, ''); AP.code[t.dataset.apc] = t.value; }
  else if (t.matches('[data-apn]')) { pubOf(APP.user).nick = t.value.slice(0, 24); }
});
page.addEventListener('change', (e) => { const t = e.target; if (t.dataset.apr === 'date') { const f = AP.rem[APP.bikeSel]; if (f) f.date = t.value; } });
/* локальная проверка напоминаний при каждом показе — без сети и без push */
const _apRender = render; render = function () { remCheck(); return _apRender.apply(this, arguments); };
Object.assign(window.__frame, { VOL, pubOf, pubFields, a3: (sid) => { const s = ORDER.services.find((x) => x.id === sid); return s ? JSON.parse(JSON.stringify(a3(s))) : null; }, todayIso, remDue: (id) => { const b = me().garage.find((x) => x.id === id); return b ? remDue(b) : null; } });
