/* =====================================================================
   Этап 8 · экраны 41–46 на DS 1.0.2: рабочий кабинет механика.
   Сторона исполнителя для той же модели SOS-услуг (этапы 3–3.1) и сделки (этап 6): те же ORDER.services,
   те же предложения (svc.offers → экран 15 у заказчика), назначения и правила подбора (match, svcCan, svcDo).
   Механик видит только услуги, о которых он уведомлён по правилам подбора; сам себя не назначает.
   Точное место — только назначенному исполнителю. Навигация, трансляция геопозиции, фото и перевод — НЕ РЕАЛИЗОВАНО.
   ===================================================================== */
const W8 = { sel: null, kind: 'all', skip: [], err: '' };
const WD = {};                                                      // локальные черновики предложений: `${sos}:${svc}:${user}`
const W8_ITEMS = { mobile: ['Диагностика на месте', 'Ремонт на месте', 'Запчасти с собой', 'Буксировка до сервиса — нет'], tow: ['Погрузка и крепление', 'Перевозка', 'Ремни и колодки свои'], workshop: ['Приёмка мотоцикла', 'Диагностика на стенде', 'Ремонт в мастерской'] };
const W8_KIND = { mobile: 'Выезд', tow: 'Эвакуация', workshop: 'Мастерская' };
const W8_DIAG = [['engine', 'Двигатель'], ['elec', 'Электрика'], ['fuel', 'Топливная система'], ['chain', 'Цепь и звёзды'], ['brakes', 'Тормоза'], ['tyres', 'Шины и колёса'], ['susp', 'Подвеска'], ['leaks', 'Утечки жидкостей']];
const W8_DS = [['ok', 'Норма'], ['bad', 'Проблема'], ['na', 'Не проверял']];
const meId = () => APP.user;
const wKey = (svc) => `${ORDER.sos}:${svc.id}:${meId()}`;
const wLive = () => !!ORDER.requester && !ORDER.cancelled && ORDER.status !== 'draft';
const wSvc = () => { if (!W8.sel || !wLive()) return null; const [sos, id] = W8.sel.split(':'); return sos === ORDER.sos ? svcById(id) || null : null; };
const inPool = () => !!PROV[meId()];
/* заявки, видимые этому исполнителю: уведомлён по правилам подбора, услуга ещё без исполнителя, не своя заявка */
function wOpen() {
  if (!wLive() || ORDER.requester === meId()) return [];
  return (ORDER.services || []).filter((s) => !s.cancelled && !s.executor && ['searching', 'offered'].includes(s.status) && isNotified(s, meId()));
}
const wMine = () => (wLive() ? (ORDER.services || []).filter((s) => s.executor === meId() && !s.cancelled) : []);
const wWaiting = () => wOpen().filter((s) => s.offers.some((o) => o.by === meId()));
const wLost = () => (wLive() ? (ORDER.services || []).filter((s) => s.executor !== meId() && ((s.history || []).some((h) => h.by === meId()) || (s.cancelled && s.log.some((l) => l.by === meId() && l.key === 'offer')))) : []);
const wDist = (svc) => (PROV[meId()] ? PROV[meId()].dist : null);
const wBike = () => { const b = (ORDER.req || {}).bike; return b ? bikeName(b) : 'не указан'; };
const wCat = () => { const c = (ORDER.req || {}).cat; return c ? ((ST.ru.cats || {})[c] || c) : 'не указана'; };
const wDesc = () => ((ORDER.req || {}).desc || '').trim();
const wStatus = (svc) => xto('st', svc.cancelled ? 'cancelled' : svc.status);
const wOffline = () => (online() ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: показана последняя полученная информация (сохранено в этой вкладке). Отправка предложения и результатов, смена статуса и передача позиции недоступны и не уйдут автоматически.</div>`);
const wErr = () => (W8.err ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(W8.err)}</div></div>` : '');
const wTag = (svc) => `<span class="tagx ${svc.executor === meId() ? 'ok' : svc.offers.some((o) => o.by === meId()) ? 'warn' : ''}">${svc.executor === meId() ? 'вы исполнитель' : svc.offers.some((o) => o.by === meId()) ? 'ждёт выбора' : esc(W8_KIND[svc.kind])}</span>`;
function wRow(svc, to) {
  const d = wDist(svc), desc = wDesc();
  return `<button class="go w8row" data-go="${to}" data-w8sel="${ORDER.sos}:${svc.id}"><span class="nb">${esc(W8_KIND[svc.kind].slice(0, 2).toUpperCase())}</span><span><b>${esc(W8_KIND[svc.kind])} · ${esc(wBike())}</b><small>#${esc(ORDER.sos)} · ${esc(wCat())}${d != null ? ` · ~${String(d).replace('.', ',')} км` : ''} · ${esc(wStatus(svc))}</small>${desc ? `<small class="w8desc">${esc(desc)}</small>` : ''}</span>${wTag(svc)}</button>`;
}
function wGate(route) {
  const titles = { s43: 'Детали заявки', s44: 'Предложение', s45: 'Назначение', s46: 'Диагностика' };
  const back = `<button class="btn primary" data-go="s42">Заявки рядом (42)</button><button class="btn secondary" data-go="s41">Работа (41)</button>`;
  const svc = wSvc();
  if (!svc) return pageHead(titles[route], `ЭКРАН ${route.slice(1)} · НЕТ КОНТЕКСТА`, route) + `<div class="pbody aform"><div class="pstat">${svg('Info', 18)}<div><b>Заявка не выбрана или больше не существует.</b> Откройте её из списка — прямая ссылка не открывает чужие и несуществующие заявки.</div></div>${back}</div>`;
  if (ORDER.requester === meId()) return pageHead(titles[route], `ЭКРАН ${route.slice(1)} · СВОЯ ЗАЯВКА`, route) + `<div class="pbody aform guard"><span style="color:var(--mute)">${svg('Lock', 28)}</span><h3>Это ваша собственная заявка</h3><p>Заказчик не может откликаться на свою заявку и назначать себя исполнителем.</p>${back}</div>`;
  const mine = svc.executor === meId(), notified = isNotified(svc, meId()) || svc.offers.some((o) => o.by === meId());
  if (['s45', 's46'].includes(route) && !mine) {
    const lost = (svc.history || []).some((h) => h.by === meId());
    return pageHead(titles[route], `ЭКРАН ${route.slice(1)} · ${lost ? 'НАЗНАЧЕНИЕ СНЯТО' : 'НЕТ НАЗНАЧЕНИЯ'}`, route) + `<div class="pbody aform"><div class="pstat">${svg(lost ? 'RefreshCw' : 'Lock', 18)}<div><b>${lost ? 'Заказчик заменил исполнителя.' : svc.cancelled ? 'Услуга отменена заказчиком.' : 'Вы не назначены на эту услугу.'}</b> ${lost ? 'Ваша прежняя переписка и смета сохранены в архиве назначения (21 → 48), действия по услуге недоступны.' : 'Действия доступны только назначенному исполнителю.'}</div></div>${back}</div>`;
  }
  if (['s43', 's44'].includes(route) && !mine && !notified) return pageHead(titles[route], `ЭКРАН ${route.slice(1)} · НЕДОСТУПНО`, route) + `<div class="pbody aform guard"><span style="color:var(--mute)">${svg('Lock', 28)}</span><h3>Заявка вам недоступна</h3><p>Вы не входите в подбор по этой услуге: вид помощи, специализация, радиус, доступность или проверка не подходят.</p>${back}</div>`;
  return null;
}

/* ---------- 41 · Работа ---------- */
function render41() {
  const mine = wMine(), open = wOpen(), wait = wWaiting(), lost = wLost(), avail = S.avail, fresh = open.filter((s) => !s.offers.some((o) => o.by === meId()) && !W8.skip.includes(`${ORDER.sos}:${s.id}`));
  /* подпись перехода берётся из реестра экранов — совпадает с заголовком открывающегося экрана */
  const fut = (to, sub) => { const sc = SCR[to.slice(1)]; return `<button class="go w8fut" data-go="${to}"><span class="nb">${to.slice(1)}</span><span><b>${esc(sc.t)}</b><small>Экран ${to.slice(1)} · этап ${sc.stage} · ${sub}</small></span><span class="lk">${tagK('na')}</span></button>`; };
  return pageHead('Работа', `ЭКРАН 41 · MECHANIC · ${avail ? 'ПРИНИМАЮ ЗАКАЗЫ' : 'НЕ ПРИНИМАЮ ЗАКАЗЫ'}`, 's41') + `<div class="pbody aform w8">
    <div class="availrow"><div><b>${avail ? 'Принимаю заказы' : 'Не принимаю заказы'}</b><small>${avail ? 'Новые подходящие заявки видны в списке 42' : 'Новые заявки скрыты. Текущие назначения остаются'}${online() ? '' : ' · без сети статус не обновится'}</small></div><button class="tg ok ${avail ? 'on' : ''}" data-w8="avail" role="switch" aria-checked="${avail}" aria-label="Принимаю заказы" ${online() ? '' : 'disabled'}></button></div>
    ${wOffline()}
    <div class="metrics"><div><b>${mine.filter((s) => !TERMINAL(s)).length}</b><small>в работе</small></div><div><b>${wait.length}</b><small>ждут выбора</small></div><div><b>${avail ? fresh.length : '—'}</b><small>новых рядом</small></div><div><b>${mine.filter(TERMINAL).length}</b><small>завершено</small></div></div>
    <div class="grp"><span class="eyebrow">Активные назначения</span>${mine.filter((s) => !TERMINAL(s)).length ? `<div class="golist">${mine.filter((s) => !TERMINAL(s)).map((s) => wRow(s, 's45')).join('')}</div>` : `<p class="note">${svg('Info', 14)}<span>Активных назначений нет.</span></p>`}</div>
    ${wait.length ? `<div class="grp"><span class="eyebrow">Предложения ждут выбора заказчика</span><div class="golist">${wait.map((s) => wRow(s, 's44')).join('')}</div></div>` : ''}
    <div class="grp"><span class="eyebrow">Новые заявки рядом</span>${!inPool() ? `<p class="note">${svg('Info', 14)}<span>Ваш аккаунт не участвует в демо-подборе заявок: подтверждение роли не добавляет его в публичную выдачу.</span></p>` : !avail ? `<p class="note">${svg('Info', 14)}<span>Включите «Принимаю заказы», чтобы видеть новые заявки.</span></p>` : fresh.length ? `<div class="golist">${fresh.map((s) => wRow(s, 's43')).join('')}</div>` : `<p class="note">${svg('Info', 14)}<span>Подходящих заявок сейчас нет.</span></p>`}
      <button class="btn secondary" data-go="s42">${svg('ClipboardList', 18)}Все заявки рядом (42)</button></div>
    ${lost.length ? `<div class="grp"><span class="eyebrow">Сняты с назначения</span>${lost.map((s) => `<div class="go"><span class="nb">—</span><span><b>${esc(W8_KIND[s.kind])} · #${esc(ORDER.sos)}</b><small>${s.cancelled ? 'Услуга отменена' : 'Заказчик выбрал другого исполнителя'} · архив переписки — в сообщениях (21)</small></span></div>`).join('')}</div>` : ''}
    <div class="grp"><span class="eyebrow">Дальше</span><div class="golist"><button class="go w8fut" data-go="s49" data-f9list><span class="nb">49</span><span><b>${esc(SCR['49'].t)}</b><small>Экран 49 · ваши заказ-наряды · ${mine.filter((s) => s.wo).length}</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button><button class="go w8fut" data-go="s52"><span class="nb">52</span><span><b>${esc(SCR['52'].t)}</b><small>Экран 52 · оплаченные заказы · ДЕМО</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>${fut('s53', 'в этом этапе не развивается')}</div></div>
  </div>`;
}

/* ---------- 42 · Заявки рядом ---------- */
function render42() {
  const open = wOpen(), K = [['all', 'Все'], ['mobile', 'Выезд'], ['tow', 'Эвакуация'], ['workshop', 'Мастерская']];
  const list = open.filter((s) => W8.kind === 'all' || s.kind === W8.kind);
  let body;
  if (!inPool()) body = `<div class="pstat">${svg('Info', 18)}<div><b>Заявок для вас нет.</b> Ваш аккаунт не участвует в демо-подборе: подтверждение роли (этап 7) не добавляет его в публичную выдачу и в подбор SOS.</div></div>`;
  else if (!S.avail) body = `<div class="pstat">${svg('Radio', 18)}<div><b>Вы не принимаете заказы.</b> Новые заявки скрыты. Текущие назначения — в «Работе» (41).</div></div><button class="btn primary" data-w8="avail">Включить приём заказов</button>`;
  else if (!list.length) body = `<div class="pstat">${svg('ClipboardList', 18)}<div><b>${open.length ? 'По фильтру заявок нет.' : 'Подходящих заявок сейчас нет.'}</b> Показываются только заявки, в подбор которых вы входите по виду помощи, специализации, радиусу и доступности.</div></div>`;
  else body = `<div class="golist">${list.map((s) => wRow(s, 's43')).join('')}</div>`;
  return pageHead('Заявки рядом', `ЭКРАН 42 · MECHANIC · ${inPool() && S.avail ? `ДОСТУПНО: ${open.length}` : 'НЕТ ДОСТУПНЫХ'}`, 's42') + `<div class="pbody aform w8">
    <div class="sxchips" role="tablist">${K.map(([k, l]) => `<button class="sxchip ${W8.kind === k ? 'on' : ''}" data-w8="kind" data-v="${k}" role="tab" aria-selected="${W8.kind === k}">${l}${k !== 'all' ? ` · ${open.filter((s) => s.kind === k).length}` : ''}</button>`).join('')}</div>
    ${wOffline()}${body}
    <div class="note">${svg('Info', 14)}<span>Заявки SOS прототипа ${tagK('demo')}. Подбор учитывает вид помощи, заявленную специализацию, радиус, доступность и проверку; незаявленное не считается подтверждённым. Метки заявок на карте «Заявки» — отдельные демо-данные DS.</span></div>
  </div>`;
}

/* ---------- 43 · Детали заявки ---------- */
function render43() {
  const g = wGate('s43'); if (g) return g;
  const svc = wSvc(), r = ORDER.req || {}, mine = svc.executor === meId(), sent = svc.offers.find((o) => o.by === meId()), can = svcCan(svc, 'offer', meId()), d = wDist(svc);
  return pageHead('Детали заявки', `ЭКРАН 43 · #${esc(ORDER.sos)} · ${esc(W8_KIND[svc.kind]).toUpperCase()}`, 's43') + `<div class="pbody aform w8">${wOffline()}
    <div class="pcard"><div class="sfhead"><span class="eyebrow">${esc(W8_KIND[svc.kind])} · услуга ${esc(svc.id)} заявки #${esc(ORDER.sos)}</span>${wTag(svc)}</div>
      <div class="calc w8calc"><span>Мотоцикл</span><span>${esc(wBike())}</span><span>Проблема</span><span>${esc(wCat())}</span>${(r.tags || []).length ? `<span>Признаки</span><span>${esc(r.tags.map((x) => (ST.ru.tags || {})[x] || x).join(', '))}</span>` : ''}<span>Расстояние</span><span>${d != null ? `~${String(d).replace('.', ',')} км (ориентировочно)` : '—'}</span><span>Место</span><span>${mine ? 'см. «Назначение» (45)' : `район${r.landmark ? `, ориентир: ${esc(r.landmark)}` : ''}`}</span>${svc.kind === 'tow' && svc.dest ? `<span>Куда</span><span>${svc.dest.type === 'workshop' ? (svc.dest.ref ? esc(exName(svc.dest.ref)) : 'сервис ещё не выбран') : esc(r.dest || 'по договорённости')}</span>` : ''}</div>
      ${wDesc() ? `<p class="w8text">${esc(wDesc())}</p>` : '<p class="note">Описание не заполнено.</p>'}
      <p class="note">${svg('ShieldAlert', 14)}<span>Точное место показывается только назначенному исполнителю (правило SOS). Перевод описания ${tagK('na')}; фото ${(r.photos || []).length ? `(${r.photos.length})` : ''} ${tagK('na')}.</span></p></div>
    <div class="pcard"><span class="eyebrow">Сервисная история</span><p class="note">${svg('Info', 14)}<span>${mine ? 'Доступна заказчику в его гараже (34); исполнителю — заключения по этому заказу (50). Полная история мотоцикла для исполнителя ' + tagK('na') + '.' : 'Недоступна до назначения: заказчик не делится историей с кандидатами.'}</span></p></div>
    ${svc.kind !== 'tow' && towSvc() && svc.kind === 'workshop' ? `<p class="note">${svg('Info', 14)}<span>Комбинированная заявка: мотоцикл привезёт эвакуатор, приём — после доставки.</span></p>` : ''}
    ${mine ? `<button class="btn primary" data-go="s45">Моё назначение (45)</button>` : sent ? `<div class="pstat">${svg('Hourglass', 18)}<div><b>Предложение отправлено · ${tg(sent.price)}.</b> Ждём выбора заказчика.</div></div><button class="btn secondary" data-go="s44">Моё предложение (44)</button>`
      : `<button class="btn primary" data-go="s44" ${can.ok || !online() ? '' : 'disabled'}>${svg('Send', 18)}Сделать предложение (44)</button>${!can.ok && online() ? `<small class="d6why">${esc(can.why)}</small>` : ''}<button class="btn secondary" data-w8="skip">Пропустить</button>`}
    ${mine ? `<button class="btn secondary" data-go="s48" data-deal="${f9Key(svc)}">${svg('MessageCircle', 18)}Чат с заказчиком (48)</button>` : `<p class="note">${svg('MessageCircle', 14)}<span>Чат с заказчиком (48) открывается после того, как он выберет ваше предложение. Вопросы до назначения ${tagK('na')}.</span></p>`}
  </div>`;
}

/* ---------- 44 · Предложение ---------- */
function render44() {
  const g = wGate('s44'); if (g) return g;
  const svc = wSvc(), sent = svc.offers.find((o) => o.by === meId()), k = wKey(svc);
  const dr = WD[k] || (WD[k] = { price: '', eta: '', items: [], note: '' });
  const etaL = svc.kind === 'workshop' ? 'Можем принять через, ч' : 'Прибытие через, мин';
  if (svc.executor === meId()) return pageHead('Предложение', `ЭКРАН 44 · ПРИНЯТО`, 's44') + `<div class="pbody aform w8"><div class="pstat mok">${svg('CircleCheck', 18)}<div><b>Заказчик выбрал ваше предложение.</b></div></div><button class="btn primary" data-go="s45">Назначение (45)</button></div>`;
  if (sent) return pageHead('Предложение', `ЭКРАН 44 · ОТПРАВЛЕНО · ДЕМО`, 's44') + `<div class="pbody aform w8">${wOffline()}
    <div class="pstat" role="status">${svg('Hourglass', 18)}<div><b>Предложение отправлено · ждём выбора заказчика.</b> ${tagK('demo')} Повторная отправка не создаёт второе предложение.</div></div>
    <div class="pcard"><div class="calc w8calc"><span>Цена</span><span>${tg(sent.price)}</span><span>${svc.kind === 'workshop' ? 'Приём через' : 'Прибытие'}</span><span>${svc.kind === 'workshop' ? `${Math.round(sent.eta / 60)} ч` : `~${sent.eta} мин`}</span>${(sent.items || []).length ? `<span>Состав</span><span>${esc(sent.items.join(', '))}</span>` : ''}</div>${sent.note ? `<p class="w8text">${esc(sent.note)}</p>` : ''}</div>
    <p class="note">${svg('Info', 14)}<span>Заказчик видит это предложение на экране 15. Назначение — только после его выбора; механик не может назначить себя сам.</span></p>
    <button class="btn secondary" data-go="s41">Работа (41)</button></div>`;
  const can = svcCan(svc, 'offer', meId());
  return pageHead('Предложение', `ЭКРАН 44 · ${esc(W8_KIND[svc.kind]).toUpperCase()} · #${esc(ORDER.sos)}`, 's44') + `<div class="pbody aform w8">${wOffline()}
    <div class="arow2"><div class="afield"><label for="w8-price">Цена, ₸</label><input id="w8-price" data-w8f="price" inputmode="numeric" maxlength="7" placeholder="15000" value="${esc(dr.price)}"></div>
      <div class="afield"><label for="w8-eta">${etaL}</label><input id="w8-eta" data-w8f="eta" inputmode="numeric" maxlength="3" placeholder="${svc.kind === 'workshop' ? '2' : '30'}" value="${esc(dr.eta)}"></div></div>
    <div class="grp"><span class="eyebrow">Что входит</span><div class="sxchips">${W8_ITEMS[svc.kind].map((x) => `<button class="sxchip ${dr.items.includes(x) ? 'on' : ''}" data-w8="item" data-v="${esc(x)}" aria-pressed="${dr.items.includes(x)}">${esc(x)}</button>`).join('')}</div></div>
    <div class="afield"><label for="w8-note">Сообщение заказчику · <span id="w8-cnt">${dr.note.length}</span>/300</label><textarea id="w8-note" data-w8f="note" maxlength="300" placeholder="Что сделаю и что нужно от вас">${esc(dr.note)}</textarea></div>
    <p class="note">${svg('Info', 14)}<span>Перевод сообщения ${tagK('na')}. Черновик хранится в этой вкладке.</span></p>
    ${wErr()}<button class="btn primary" data-w8="send" ${online() && can.ok ? '' : 'disabled'}>${svg('Send', 18)}Отправить предложение · ДЕМО</button>${!online() ? '<small class="d6why">Нет сети — отправка недоступна и не уйдёт автоматически.</small>' : !can.ok ? `<small class="d6why">${esc(can.why)}</small>` : ''}
  </div>`;
}

/* ---------- 45 · Назначение ---------- */
const W8_ACT = { mobile: [['depart', 'Выехал'], ['arrive', 'Я на месте']], tow: [['depart', 'Выехал'], ['load', 'Погрузка'], ['deliver', 'Доставлен']], workshop: [['receive', 'Принял мотоцикл']] };
function render45() {
  const g = wGate('s45'); if (g) return g;
  const svc = wSvc(), r = ORDER.req || {}, steps = STEPS[svc.kind].slice(STEPS[svc.kind].indexOf('accepted')), cur = steps.indexOf(svc.status);
  const acts = W8_ACT[svc.kind].map(([k, l]) => [k, l, svcCan(svc, k, meId())]).filter(([k, , c]) => c.ok || (!online() && STEPS[svc.kind].indexOf(svc.status) < STEPS[svc.kind].indexOf({ depart: 'enroute', arrive: 'onsite', load: 'loaded', deliver: 'delivered', receive: 'received' }[k])));
  const next = acts[0];
  const diagOk = (svc.kind === 'mobile' && STEPS.mobile.indexOf(svc.status) >= STEPS.mobile.indexOf('onsite')) || (svc.kind === 'workshop' && STEPS.workshop.indexOf(svc.status) >= STEPS.workshop.indexOf('received'));
  const tw = towSvc();
  return pageHead('Назначение', `ЭКРАН 45 · ${esc(W8_KIND[svc.kind]).toUpperCase()} · ${esc(wStatus(svc)).toUpperCase()}`, 's45') + `<div class="pbody aform w8">${wOffline()}
    <div class="pcard"><div class="sfhead"><span class="eyebrow">Вы исполнитель · #${esc(ORDER.sos)} · ${esc(svc.id)}</span><span class="tagx ok">${esc(wStatus(svc))}</span></div>
      <div class="calc w8calc"><span>Заказчик</span><span>${esc(uname(ORDER.requester))}</span><span>Мотоцикл</span><span>${esc(wBike())}</span><span>Цена предложения</span><span>${tg(svc.accepted.price)}</span>${svc.kind !== 'workshop' ? `<span>Место</span><span>${fmtLL(r.ll || here())}${r.demoPoint !== false ? ' · ДЕМО' : ''}${r.landmark ? `, ${esc(r.landmark)}` : ''}</span>` : `<span>Привезёт</span><span>${tw ? `${esc(exName(tw.executor) || 'эвакуатор ещё не выбран')} · ${esc(xto('st', tw.status))}` : (ORDER.services || []).some((x) => x.kind === 'tow') ? 'эвакуатор отменён · ждём новый' : 'заказчик сам'}</span>`}${svc.kind === 'tow' && svc.dest ? `<span>Доставить</span><span>${svc.dest.type === 'workshop' ? esc(svc.dest.ref ? exName(svc.dest.ref) : 'сервис не выбран') : esc(r.dest || '—')}</span>` : ''}</div></div>
    <div class="otl">${steps.map((s, i) => `<div class="s ${i < cur ? 'done' : i === cur ? 'cur' : ''}"><i></i><span>${esc(xto('st', s))}</span></div>`).join('')}</div>
    ${wErr()}
    ${next ? `<button class="btn primary" data-w8="act" data-k="${next[0]}" ${next[2].ok ? '' : 'disabled'}>${esc(next[1])}</button>${!next[2].ok ? `<small class="d6why">${esc(next[2].why)}</small>` : ''}`
      : svc.kind === 'workshop' && svc.status === 'accepted' ? `<div class="pstat">${svg('Truck', 18)}<div>${tw && tw.status !== 'delivered' ? 'Мотоцикл ещё не доставлен эвакуатором — приём станет доступен после доставки.' : !tw && (ORDER.services || []).some((x) => x.kind === 'tow') ? '<b>Эвакуатор отменён заказчиком — мотоцикл не доставлен.</b> Мастерская сохранена в заявке; заказчик может подобрать эвакуатор снова. Приём, смета и ремонт недоступны, пока новый эвакуатор не доставит мотоцикл.' : 'Ожидаем мотоцикл.'}</div></div>` : ''}
    ${diagOk ? `<button class="btn ${svc.diag && svc.diag.fixedAt ? 'secondary' : 'primary'}" data-go="s46">${svg('ClipboardList', 18)}Диагностика (46)${svc.diag && svc.diag.fixedAt ? ' · зафиксирована' : ''}</button>` : svc.kind === 'tow' ? `<p class="note">${svg('Info', 14)}<span>У эвакуации нет ремонтной диагностики и сметы.</span></p>` : ''}
    ${svc.kind !== 'tow' ? `<div class="sxrow3">${svcIsEstimated(svc) || svc.status === 'estimate' || diagOk ? `<button class="btn ${svc.wo ? 'secondary' : 'primary'}" data-go="s47" data-deal="${f9Key(svc)}">${svg('ClipboardList', 16)}Смета (47)</button>` : ''}${svc.wo ? `<button class="btn primary" data-go="s49" data-deal="${f9Key(svc)}">${svg('Wrench', 16)}Заказ-наряд (49)</button>` : ''}</div>` : ['delivered'].includes(svc.status) ? `<button class="btn primary" data-go="s51" data-deal="${f9Key(svc)}">${svg('CircleCheck', 18)}Оплата (51)</button>` : ''}
    <p class="note">${svg('Info', 14)}<span>Пошаговая навигация и трансляция геопозиции заказчику ${tagK('na')}.</span></p>
    <button class="btn secondary" data-go="s48" data-deal="${f9Key(svc)}">${svg('MessageCircle', 18)}Чат с заказчиком (48)</button>
  </div>`;
}

/* ---------- 46 · Диагностика ---------- */
function render46() {
  const g = wGate('s46'); if (g) return g;
  const svc = wSvc();
  if (svc.kind === 'tow') return pageHead('Диагностика', 'ЭКРАН 46 · ЭВАКУАЦИЯ', 's46') + `<div class="pbody aform"><div class="pstat">${svg('Truck', 18)}<div>У эвакуации нет ремонтной диагностики.</div></div><button class="btn secondary" data-go="s45">Назначение (45)</button></div>`;
  const ready = (svc.kind === 'mobile' && STEPS.mobile.indexOf(svc.status) >= STEPS.mobile.indexOf('onsite')) || (svc.kind === 'workshop' && STEPS.workshop.indexOf(svc.status) >= STEPS.workshop.indexOf('received'));
  if (!ready) return pageHead('Диагностика', 'ЭКРАН 46 · РАНО', 's46') + `<div class="pbody aform"><div class="pstat">${svg('Hourglass', 18)}<div>${svc.kind === 'mobile' ? 'Диагностика — после отметки «Я на месте».' : 'Диагностика — после приёмки мотоцикла.'}</div></div><button class="btn secondary" data-go="s45">Назначение (45)</button></div>`;
  const dg = svc.diag || (svc.diag = { by: meId(), items: {}, codes: '', text: '', savedAt: null, fixedAt: null }), ro = !!dg.fixedAt, dis = ro ? 'disabled' : '';
  return pageHead('Диагностика', `ЭКРАН 46 · ${ro ? 'ЗАФИКСИРОВАНО · ДЕМО' : 'ЧЕРНОВИК'}`, 's46') + `<div class="pbody aform w8">${wOffline()}
    ${ro ? `<div class="pstat mok" role="status">${svg('CircleCheck', 18)}<div><b>Результат зафиксирован · ДЕМО</b> ${hm(dg.fixedAt)}. Относится к услуге ${esc(svc.id)} заявки #${esc(ORDER.sos)}. Смету не согласует и работы не запускает.</div></div>` : ''}
    <div class="grp"><span class="eyebrow">Чек-лист</span>${W8_DIAG.map(([k, l]) => `<div class="w8chk"><span>${esc(l)}</span><div class="sxchips">${W8_DS.map(([v, t]) => `<button class="sxchip ${dg.items[k] === v ? 'on' : ''}" data-w8="dg" data-k="${k}" data-v="${v}" aria-pressed="${dg.items[k] === v}" ${dis}>${t}</button>`).join('')}</div></div>`).join('')}</div>
    <div class="afield"><label for="w8-codes">Коды ошибок</label><input id="w8-codes" data-w8d="codes" maxlength="60" value="${esc(dg.codes)}" placeholder="например, P0335" ${dis}></div>
    <div class="afield"><label for="w8-text">Заключение · <span id="w8-tc">${dg.text.length}</span>/1000</label><textarea id="w8-text" data-w8d="text" maxlength="1000" placeholder="Что обнаружено и что рекомендуете" ${dis}>${esc(dg.text)}</textarea></div>
    <p class="note">${svg('Info', 14)}<span>Фото и видео ${tagK('na')}. Черновик привязан к этой услуге и к вам${dg.savedAt ? `, сохранён ${hm(dg.savedAt)}` : ''}.</span></p>
    ${wErr()}${ro ? '' : `<button class="btn primary" data-w8="fix" ${online() ? '' : 'disabled'}>Зафиксировать результат · ДЕМО</button>${!online() ? '<small class="d6why">Нет сети — фиксация недоступна и не уйдёт автоматически.</small>' : ''}`}
    ${ro ? `<button class="btn primary" data-go="s47" data-deal="${f9Key(svc)}">${svg('ClipboardList', 18)}Составить смету (47)</button>` : `<p class="note">${svg('Info', 14)}<span>Смету (47) можно составить и до фиксации; результат диагностики виден в конструкторе сметы.</span></p>`}
    <div class="sxrow"><button class="btn secondary" data-go="s45">Назначение (45)</button><button class="btn secondary" data-go="s48" data-deal="${f9Key(svc)}">Чат (48)</button></div>
  </div>`;
}
Object.assign(SCREEN_RENDER, { '41': render41, '42': render42, '43': render43, '44': render44, '45': render45, '46': render46 });

/* ---------- действия ---------- */
document.addEventListener('click', (e) => { const t = e.target.closest('[data-w8sel],[data-go]'); if (!t) return; W8.err = ''; if (t.dataset.w8sel) W8.sel = t.dataset.w8sel; }, true);
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-w8]'); if (!b) return;
  const a = b.dataset.w8, v = b.dataset.v, svc = wSvc(); W8.err = '';
  if (a === 'avail') { if (!online()) return; S.avail = !S.avail; refresh(); toast(S.avail ? 'Вы принимаете заказы' : 'Вы не принимаете заказы'); return; }
  if (a === 'kind') W8.kind = v;
  else if (a === 'skip') { if (svc) W8.skip.push(`${ORDER.sos}:${svc.id}`); go('s42'); return; }
  else if (a === 'item' && svc) { const dr = WD[wKey(svc)]; dr.items = dr.items.includes(v) ? dr.items.filter((x) => x !== v) : [...dr.items, v]; }
  else if (a === 'send' && svc) {
    const dr = WD[wKey(svc)], max = svc.kind === 'workshop' ? 72 : 600;
    if (!online()) W8.err = 'Нет сети — отправка недоступна.';
    else if (!/^\d{4,7}$/.test(dr.price) || +dr.price < 1000 || +dr.price > 1000000) W8.err = 'Цена: целое число от 1 000 до 1 000 000 ₸.';
    else if (!/^\d{1,3}$/.test(dr.eta) || +dr.eta < 1 || +dr.eta > max) W8.err = svc.kind === 'workshop' ? 'Срок приёма: от 1 до 72 часов.' : 'Время прибытия: от 1 до 600 минут.';
    else if (!dr.items.length) W8.err = 'Отметьте, что входит в помощь.';
    else if (svcDo(svc, 'offer', meId(), { price: +dr.price, eta: svc.kind === 'workshop' ? +dr.eta * 60 : +dr.eta, note: dr.note.trim() })) { const o = svc.offers.find((x) => x.by === meId()); o.items = dr.items.slice(); o.demo = true; W8.err = ''; toast('Предложение отправлено (ДЕМО)'); }
    else W8.err = svcCan(svc, 'offer', meId()).why;
    if (W8.err) { render(); const er = page.querySelector('.aerr'); if (er) er.scrollIntoView({ block: 'center' }); return; }
  } else if (a === 'act' && svc) { if (!svcDo(svc, b.dataset.k, meId())) W8.err = svcCan(svc, b.dataset.k, meId()).why; }
  else if (a === 'dg' && svc && svc.diag && !svc.diag.fixedAt) { svc.diag.items[b.dataset.k] = svc.diag.items[b.dataset.k] === v ? undefined : v; svc.diag.savedAt = new Date().toISOString(); }
  else if (a === 'fix' && svc && svc.diag && !svc.diag.fixedAt) {
    const dg = svc.diag;
    if (!online()) W8.err = 'Нет сети — фиксация недоступна.';
    else if (svc.executor !== meId()) W8.err = 'Только назначенный исполнитель.';
    else if (!Object.values(dg.items).some(Boolean)) W8.err = 'Отметьте хотя бы один пункт чек-листа.';
    else if (dg.text.trim().length < 10) W8.err = 'Заключение: минимум 10 символов.';
    else { dg.fixedAt = new Date().toISOString(); dg.by = meId(); svc.log.push({ key: 'diag', by: meId(), at: dg.fixedAt, status: svc.status }); const d = d6All().find((x) => x.t === 'sos' && x.s === svc); if (d) { d6Init(d); d6Msg(d, 'sys', 'Механик зафиксировал результат диагностики (ДЕМО)'); } toast('Диагностика зафиксирована (ДЕМО)'); }
    if (W8.err) { render(); const er = page.querySelector('.aerr'); if (er) er.scrollIntoView({ block: 'center' }); return; }
  }
  render();
});
page.addEventListener('input', (e) => {
  const svc = wSvc(); if (!svc) return;
  const f = e.target.dataset.w8f, dk = e.target.dataset.w8d;
  if (f) { const dr = WD[wKey(svc)]; if (f === 'note') { dr.note = e.target.value.slice(0, 300); const n = page.querySelector('#w8-cnt'); if (n) n.textContent = dr.note.length; } else { e.target.value = e.target.value.replace(/\D/g, ''); dr[f] = e.target.value; } }
  if (dk && svc.diag && !svc.diag.fixedAt) { svc.diag[dk] = e.target.value; svc.diag.savedAt = new Date().toISOString(); if (dk === 'text') { const n = page.querySelector('#w8-tc'); if (n) n.textContent = e.target.value.length; } }
});
/* карта «Заявки» в режиме механика: в карточке заявки — переход к списку 42 (главный экран в исходном состоянии не меняется) */
const _renderDetail8 = renderDetail;
renderDetail = function (p) {
  _renderDetail8(p);
  if (S.role !== 'mechanic' || !p.role) return;
  const act = body.querySelector('.detail .actions');
  if (act) act.insertAdjacentHTML('afterend', `<button class="btn secondary sfprof" data-go="s42">${svg('ClipboardList', 18)}Заявки SOS для вас (42)</button>`);
};
/* замена исполнителя: черновик диагностики уходит в архив прежнего назначения (D-030) */
D6_FIELDS.push('diag');
['42', '43', '44', '45', '46'].forEach((n) => { TAB_OF[n] = 'work'; });   // экраны кабинета подсвечивают вкладку «Работа»
Object.assign(window.__frame, { W8, WD, w8Sel: (k) => { W8.sel = k; }, w8Open: () => wOpen().map((s) => s.id), w8Mine: () => wMine().map((s) => [s.id, s.status]) });
