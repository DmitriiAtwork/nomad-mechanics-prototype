/* =====================================================================
   Этап 9 · экраны 47–51 на DS 1.0.2: сквозной заказ со стороны исполнителя.
   47 конструктор сметы · 48 чат с клиентом · 49 заказ-наряд в работе · 50 завершение · 51 оплата получена.
   Та же сделка этапа 6 (SOS-услуга или запрос стоимости): те же сообщения, версии сметы, заказ-наряд, подтверждение и демо-оплата.
   Действует только назначенный исполнитель; заказчик согласует и платит на 17/19. Реальных платежей, выплат и отправки нет.
   ===================================================================== */
const F9 = { err: '', stars: 0, text: '' };
const F9_TITLE = (r) => (r === 's51' ? 'Оплата по заказу' : SCR[r.slice(1)].t);   // 51: «Оплата получена» — только после зарегистрированной демо-оплаты (D-034)
/* фактическая стадия оплаты для заголовка 51 */
function f9PayStage(d) {
  const o = d.obj;
  if (!D6_DONE(d6Status(d))) return ['Ожидание завершения работ', 'РАБОТЫ НЕ ЗАВЕРШЕНЫ'];
  if (!o.confirmed) return ['Ожидание подтверждения', 'ЖДЁМ ПОДТВЕРЖДЕНИЯ ЗАКАЗЧИКА'];
  if (!o.pay) return ['Ожидание демо-оплаты', 'ЖДЁМ ДЕМО-ОПЛАТУ'];
  return ['Оплата получена', 'ОПЛАЧЕНО'];
}
const F9_PAIR = { s47: ['s17', 'Предложение и смета (17)'], s48: ['s22', 'Чат с исполнителем (22)'], s49: ['s18', 'Заказ-наряд (18)'], s50: ['s18', 'Заказ-наряд (18)'], s51: ['s19', 'Подтверждение и оплата (19)'] };
const F9_MAX = 1000000;
const f9Key = (svc) => `sos:${ORDER.sos}:${svc.id}`;                 // ключ сделки SOS-услуги — тот же, что в 21/22 (этап 6)
const f9Mine = () => d6All().filter((d) => d6Exec(d) === APP.user && d6Req(d) !== APP.user);
const f9Err = () => (F9.err ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(F9.err)}</div></div>` : '');
const f9Client = (d) => uname(d6Req(d));
const f9Ini = (d) => (USERS[d6Req(d)] || {}).ini || '—';
const f9Off = () => (online() ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: показаны сохранённые в этой вкладке данные. Черновики можно править; сообщения, отправка сметы, смена статусов и оценка недоступны и не уйдут автоматически после восстановления связи.</div>`);
function f9Ctx() {                                                    // контекст: выбранная сделка; из 45/46 — назначение кабинета
  let d = D6.sel ? d6Find(D6.sel) : null;
  if (!d && W8.sel && wLive()) { const [sos, id] = W8.sel.split(':'); if (sos === ORDER.sos) d = d6Find(`sos:${sos}:${id}`); }
  return d;
}
function f9Gate(route) {
  const d = f9Ctx(), t = F9_TITLE(route), n = route.slice(1);
  const back = `<div class="sxrow"><button class="btn secondary" data-go="s41">Работа (41)</button><button class="btn secondary" data-go="s21">Сообщения (21)</button></div>`;
  if (!d) {
    const mine = f9Mine().filter((x) => !x.arch && (route !== 's49' || x.obj.wo) && (route !== 's51' || D6_DONE(d6Status(x))));
    return pageHead(t, `ЭКРАН ${n} · ВЫБЕРИТЕ ЗАКАЗ`, route) + `<div class="pbody aform w8">${f9Off()}
      <div class="pstat">${svg('Info', 18)}<div><b>Заказ не выбран.</b> Откройте экран из назначения (45), диалога или списка ниже. Прямая ссылка не открывает чужие и несуществующие заказы.</div></div>
      ${mine.length ? `<div class="grp"><span class="eyebrow">Ваши заказы как исполнителя</span><div class="golist">${mine.map((x) => `<button class="go d6row" data-go="${route}" data-deal="${x.key}"><span class="nb">${esc(f9Ini(x))}</span><span><b>${esc(f9Client(x))}</b><small>${esc(d6Title(x))} · ${esc(d6StName(x))}${x.obj.wo ? ` · ${esc(x.obj.wo.id)}` : ''}</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>`).join('')}</div></div>`
        : `<p class="note">${svg('Info', 14)}<span>${route === 's49' ? 'Заказ-нарядов в работе нет: он появляется после согласования сметы заказчиком.' : route === 's51' ? 'Завершённых заказов нет.' : 'Заказов, где вы исполнитель, пока нет.'}</span></p>`}${back}</div>`;
  }
  if (d6Req(d) === APP.user) return pageHead(t, `ЭКРАН ${n} · ВЫ ЗАКАЗЧИК`, route) + `<div class="pbody aform"><div class="pstat">${svg('Info', 18)}<div><b>Это ваш заказ ${esc(d6Ids(d).id)}.</b> Экран ${n} — сторона исполнителя. Ваша сторона — экран ${F9_PAIR[route][0].slice(1)}.</div></div><button class="btn primary" data-go="${F9_PAIR[route][0]}" data-deal="${d.key}">${F9_PAIR[route][1]}</button>${back}</div>`;
  if (d6Exec(d) !== APP.user) return pageHead(t, `ЭКРАН ${n} · ДОСТУП ОГРАНИЧЕН`, route) + `<div class="pbody aform guard"><span style="color:var(--mute)">${svg('Lock', 28)}</span><h3>Нет доступа к заказу</h3><p>Вы не исполнитель заказа ${esc(d6Ids(d).id)}. Доступ определяется назначением, а не адресом экрана.</p>${back}</div>`;
  if (d.arch && route !== 's48') return pageHead(t, `ЭКРАН ${n} · АРХИВ`, route) + `<div class="pbody aform"><div class="pstat">${svg('RefreshCw', 18)}<div><b>${d.t === 'sos' ? 'Заказчик заменил исполнителя.' : 'Запрос отозван заказчиком.'}</b> Действия по этому назначению недоступны. Переписка и сметы сохранены в архиве — только для чтения.</div></div><button class="btn primary" data-go="s48" data-deal="${d.key}">Архив переписки (48)</button>${back}</div>`;
  return null;
}
function f9Head(d) {
  const ids = d6Ids(d), sn = d6Snap(d), cur = d6CurV(d), ok = d6OkV(d);
  return `<div class="pcard d6head"><div class="sfhead"><div class="d6who"><span class="avatar" style="width:40px;height:40px">${esc(f9Ini(d))}</span><span><b>${esc(f9Client(d))}</b><small>Заказчик · ${esc(d6Title(d))}</small></span></div>${d6Tag(d)}</div>
    <div class="calc"><span>Заказ</span><span>${esc(ids.id)}</span><span>Мотоцикл</span><span>${esc(sn.bike)}</span>${d6Kind(d) !== 'tow' ? `<span>Смета</span><span>${esc(ids.est)}${cur ? ` · v${cur.v}${ok && ok.v !== cur.v ? ` (действует v${ok.v})` : ''}` : ' · нет'}</span>` : ''}${ids.wo ? `<span>Заказ-наряд</span><span>${esc(ids.wo)}</span>` : ''}</div></div>`;
}
const f9Nav = (d, here) => `<div class="sxrow3 d6nav">${[['s48', 'Чат', 'MessageCircle'], ['s47', 'Смета', 'ClipboardList'], ['s49', 'Заказ-наряд', 'Wrench'], ['s51', 'Оплата', 'CircleCheck']].filter((x) => x[0] !== here && !(d6Kind(d) === 'tow' && ['s47', 's49'].includes(x[0]))).map(([r, l, i]) => `<button class="btn secondary" data-go="${r}" data-deal="${d.key}">${svg(i, 16)}${l}</button>`).join('')}</div>`;
const f9Calc = (base) => { const c = calcOrder([{ kind: 'work', price: base }]); return `<div class="calc"><span>Смета</span><span>${tg(base)}</span><span>Сбор ${pct(RATES.riderFee)} (платит заказчик)</span><span>${tg(c.fee)}</span><span class="tot">Стоимость для заказчика</span><span class="tot">${tg(c.client)}</span><span>Комиссия платформы ${pct(RATES.mechCommission)}</span><span>−${tg(c.commission)}</span><span class="tot">Выплата вам</span><span class="tot">${tg(c.payout)}</span></div>`; };
/* результат работ (50) — общий блок для 18/19 у заказчика и 50 у исполнителя */
function f9ResultCard(d) {
  const r = d.obj.result; if (!r) return '';
  return `<div class="pcard f9res"><span class="eyebrow">Результат работ · ${esc(d.obj.wo ? d.obj.wo.id : d6Ids(d).id)}</span>
    <div class="calc w8calc"><span>Исполнитель</span><span>${esc(d6ExecName(d))}</span><span>Пробег</span><span>${fmtKmP(r.km)}</span><span>Завершено</span><span>${dmy(r.at)} ${hm(r.at)}</span></div>
    <p class="w8text">${esc(r.text)}</p>${r.recs ? `<p class="note">${svg('Info', 14)}<span>Рекомендации: ${esc(r.recs)}</span></p>` : ''}
    <small class="sxmuted">Фото и видео «после» ${tagK('na')}.</small></div>`;
}

/* ---------- 47 · Конструктор сметы ---------- */
function f9EstMode(d) {
  const st = d6Status(d);
  if (d.t === 'req' && st === 'sent') return 'quote';
  if (st === 'estimate') return 'pending';
  if ((d.t === 'req' ? ['quoted'] : svc6EstFrom(d)).includes(st)) return 'new';
  if (['approved', 'inwork'].includes(st)) return 're';
  return 'closed';
}
function f9Draft(d) {
  const o = d.obj;
  if (o.estDraft && o.estDraft.by === APP.user) return o.estDraft;
  const cur = d6CurV(d), base = d.t === 'sos' ? (d.s.accepted ? d.s.accepted.price : 0) : d.q.quote ? d.q.quote.price : 0;
  const lines = cur ? cur.lines.map((l) => ({ kind: l.kind, name: l.name, price: String(l.price) }))
    : [{ kind: 'work', name: d6Kind(d) === 'workshop' ? 'Диагностика и ремонт в мастерской' : 'Выезд, диагностика и ремонт', price: base ? String(base) : '' }];
  o.estDraft = { by: APP.user, lines, at: null }; return o.estDraft;
}
function f9Valid(lines) {
  if (!lines.length) return 'Добавьте хотя бы одну позицию.';
  if (!lines.some((l) => l.kind === 'work')) return 'В смете должна быть хотя бы одна позиция работ.';
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], nm = l.name.trim();
    if (nm.length < 2) return `Позиция ${i + 1}: укажите название (от 2 символов).`;
    if (!/^\d{1,7}$/.test(l.price) || +l.price < 1 || +l.price > F9_MAX) return `Позиция ${i + 1} «${nm.slice(0, 30)}»: цена — целое число от 1 до 1 000 000 ₸.`;
  }
  const sum = lines.reduce((a, l) => a + +l.price, 0);
  if (sum < 1000 || sum > F9_MAX) return 'Сумма сметы — от 1 000 до 1 000 000 ₸.';
  return '';
}
function render47() {
  const g = f9Gate('s47'); if (g) return g;
  const d = f9Ctx(); d6Init(d);
  const mode = f9EstMode(d), cur = d6CurV(d), ok = d6OkV(d), ids = d6Ids(d);
  const head = pageHead('Конструктор сметы', `ЭКРАН 47 · ${esc(ids.est)}${cur ? ` · ВЕРСИЯ ${cur.v}` : ''} · ДЕМО`, 's47');
  const hist = (d.obj.estV || []).length ? `<div class="grp"><span class="eyebrow">Версии сметы</span><div class="golist">${d.obj.estV.slice().reverse().map((x) => { const a = (d.obj.estOk || []).find((y) => y.v === x.v); return `<div class="go"><span class="nb">v${x.v}</span><span><b>${tg(x.amount)}</b><small>${dmy(x.at)} ${hm(x.at)} · ${a ? `согласована заказчиком ${hm(a.at)}` : x.v === cur.v && mode === 'pending' ? 'ждёт согласия заказчика (17)' : 'не согласовывалась'}</small></span><span class="lk">${a ? 'OK' : ''}</span></div>`; }).join('')}</div></div>` : '';
  if (d6Kind(d) === 'tow') return head + `<div class="pbody aform w8">${f9Head(d)}<div class="pstat">${svg('Truck', 18)}<div><b>У эвакуации нет ремонтной сметы и заказ-наряда.</b> Оплата — по цене принятого предложения ${tg(d6Price(d))} после доставки.</div></div>${f9Calc(d6Price(d))}${f9Nav(d, 's47')}</div>`;
  let body;
  if (mode === 'quote') {
    const v = (d.obj.quoteDraft && d.obj.quoteDraft.by === APP.user) ? d.obj.quoteDraft.price : '';
    body = `<div class="pcard"><span class="eyebrow">Ответ на запрос стоимости</span><p>Сначала ответьте предварительной ценой — смету можно выставить после неё.</p>
      <div class="afield"><label for="f9-q">Предварительная цена, ₸</label><input id="f9-q" data-f9q inputmode="numeric" maxlength="7" value="${esc(v)}" placeholder="14000"></div>
      ${f9Err()}<button class="btn primary" data-f9="quote" ${online() ? '' : 'disabled'}>${svg('Send', 18)}Отправить цену · ДЕМО</button></div>`;
  } else if (mode === 'pending') {
    body = `<div class="pcard d6est pending"><div class="sfhead"><span class="eyebrow">${esc(ids.est)} · версия ${cur.v}</span><span class="tagx warn">на согласовании</span></div>
      <div class="calc d6lines">${cur.lines.map((l) => `<span>${esc(l.name)}<small>${l.kind === 'part' ? 'материалы' : 'работы'}</small></span><span>${tg(l.price)}</span>`).join('')}</div>${f9Calc(cur.amount)}
      <div class="pstat" role="status">${svg('Hourglass', 18)}<div><b>Ждём согласия заказчика на экране 17.</b> ${ok ? `До согласия действует версия ${ok.v} (${tg(ok.amount)}); начать или завершить работы по новой версии нельзя.` : 'До согласия работы не начинаются, заказ-наряда нет (K11).'}</div></div></div>`;
  } else if (mode === 'closed') {
    const st = d6Status(d);
    body = `<div class="pstat">${svg(D6_DONE(st) ? 'CircleCheck' : 'Hourglass', 18)}<div>${D6_DONE(st) ? '<b>Работы завершены.</b> Смета больше не меняется.' : d.t === 'sos' ? (d.s.kind === 'workshop' ? '<b>Смета — после приёмки мотоцикла.</b> Отметьте приёмку на экране 45, когда эвакуатор доставит мотоцикл.' : '<b>Смета — после прибытия.</b> Отметьте «Выехал» и «Я на месте» на экране 45.') : `Сейчас: ${esc(d6StName(d))}.`}</div></div>${cur ? `<div class="calc d6lines">${cur.lines.map((l) => `<span>${esc(l.name)}</span><span>${tg(l.price)}</span>`).join('')}</div>` : ''}
      ${d.t === 'sos' && !D6_DONE(st) ? `<button class="btn secondary" data-go="s45" data-w8sel="${ORDER.sos}:${d.s.id}">Назначение (45)</button>` : ''}`;
  } else {
    const dr = f9Draft(d), L = dr.lines, valid = L.filter((l) => /^\d{1,7}$/.test(l.price));
    const c = calcOrder(valid.map((l) => ({ kind: l.kind, price: +l.price })));
    body = `${mode === 're' ? `<div class="pstat">${svg('Info', 18)}<div><b>Дополнительные работы — новая версия ${(d.obj.estV || []).length + 1}.</b> Действует согласованная версия ${ok.v} (${tg(ok.amount)}). Новая сумма применится только после согласия заказчика; заказ-наряд ${esc(ids.wo || '')} не пересоздаётся.</div></div>` : ''}
      ${d.t === 'sos' && d.s.diag && d.s.diag.fixedAt ? `<p class="note">${svg('ClipboardList', 14)}<span>Диагностика (46): ${esc(d.s.diag.text.slice(0, 140))}</span></p>` : ''}
      <div class="grp f9lines"><span class="eyebrow">Позиции · ${L.length}</span>
      ${L.map((l, i) => `<div class="f9line"><div class="f9top"><div class="seg f9kind" role="radiogroup" aria-label="Тип позиции ${i + 1}">${[['work', 'Работа'], ['part', 'Материал']].map(([k, t]) => `<button class="${l.kind === k ? 'on' : ''}" data-f9="lkind" data-i="${i}" data-v="${k}" role="radio" aria-checked="${l.kind === k}">${t}</button>`).join('')}</div>
        <button class="ibtn f9del" data-f9="ldel" data-i="${i}" aria-label="Удалить позицию ${i + 1}" ${L.length > 1 ? '' : 'disabled'}>${svg('X', 18)}</button></div>
        <label class="sr6" for="f9-n${i}">Название позиции ${i + 1}</label><input id="f9-n${i}" class="f9in" data-f9l="name" data-i="${i}" maxlength="60" value="${esc(l.name)}" placeholder="${l.kind === 'part' ? 'Например, свеча зажигания' : 'Например, замена цепи'}">
        <div class="f9prow"><label for="f9-p${i}">Цена, ₸</label><input id="f9-p${i}" class="f9in f9price" data-f9l="price" data-i="${i}" inputmode="numeric" maxlength="7" value="${esc(l.price)}" placeholder="0"></div></div>`).join('')}
      <div class="sxrow"><button class="btn secondary" data-f9="ladd" data-v="work" ${L.length >= 12 ? 'disabled' : ''}>+ Работа</button><button class="btn secondary" data-f9="ladd" data-v="part" ${L.length >= 12 ? 'disabled' : ''}>+ Материал</button></div></div>
      <div class="pcard"><span class="eyebrow">Расчёт · та же формула, что у заказчика (17/19)</span><div class="calc"><span>Работы</span><span>${tg(c.works)}</span><span>Материалы</span><span>${tg(c.parts)}</span></div>${f9Calc(c.base)}
        <p class="note">${svg('Info', 14)}<span>Mechanic Pro (${pct(RATES.mechProCommission)}) — V1.2, здесь не применяется. Материалы — позиции сметы; подбор и заказ запчастей (23) ${tagK('na')}.</span></p></div>
      <p class="note">${svg('Info', 14)}<span>Черновик хранится в этой вкладке${dr.at ? `, изменён ${hm(dr.at)}` : ''}; без сети его можно править.</span></p>
      ${f9Err()}<button class="btn primary" data-f9="esend" ${online() ? '' : 'disabled'}>${svg('Send', 18)}Отправить версию ${(d.obj.estV || []).length + 1} на согласование · ДЕМО</button>${!online() ? '<small class="d6why">Нет сети — отправка недоступна и не уйдёт автоматически.</small>' : ''}`;
  }
  return head + `<div class="pbody aform w8">${f9Head(d)}${f9Off()}${body}${hist}${f9Nav(d, 's47')}</div>`;
}

/* ---------- 48 · Чат с клиентом ---------- */
function render48() {
  const g = f9Gate('s48');
  if (g) return g;
  const d = f9Ctx(); d6Init(d); d.obj.readE = d.obj.msgs.length;
  const can = d6Can(d, 'reply'), dr = d.obj.draftE || '', ro = !!d.arch;
  const bub = (m) => m.by === 'sys' ? `<div class="d6sys">${esc(m.text)}<small>${hm(m.at)}</small></div>`
    : `<div class="d6msg ${m.by === 'exe' ? 'mine' : ''}">${m.by === 'req' ? `<span class="d6t">${esc(f9Client(d))}</span>` : m.test ? '<span class="d6t">ТЕСТ · событие исполнителя</span>' : ''}<p>${esc(m.text)}</p><small>${hm(m.at)}</small></div>`;
  return pageHead('Чат с клиентом', `ЭКРАН 48 · ${esc(d6Ids(d).id)}${ro ? ' · АРХИВ' : ''} · ДЕМО`, 's48') + `<div class="pbody aform d6 d6chat">
    ${ro ? `<div class="pstat d6arch">${svg('RefreshCw', 18)}<div><b>Архив прежнего назначения.</b> ${d.t === 'sos' ? 'Заказчик выбрал другого исполнителя' : 'Запрос отозван'}. Переписка только для чтения и не смешивается с новым диалогом.</div></div>` : ''}
    ${f9Head(ro && d.t === 'sos' ? { ...d, arch: false } : d)}${ro ? '' : f9Nav(d, 's48')}${f9Off()}
    <div class="d6log" role="log" aria-label="Сообщения">${d.obj.msgs.map(bub).join('')}</div>
    ${ro ? '' : `${f9Err()}<div class="d6in"><label class="sr6" for="f9-in">Сообщение</label><textarea id="f9-in" data-f9in maxlength="1000" rows="2" placeholder="Сообщение заказчику">${esc(dr)}</textarea>
      <div class="d6inrow"><small><span id="f9-cnt">${dr.length}</span>/1000${dr ? ' · черновик только в этой вкладке' : ''}</small><button class="btn primary" data-f9="send" ${can.ok ? '' : 'disabled'} title="${esc(can.why || '')}">${svg('Send', 18)}Отправить</button></div>
      ${!can.ok ? `<small class="d6why">${esc(can.why)}</small>` : ''}</div>`}
    <div class="note">${svg('Info', 14)}<span>Заказчик видит этот же диалог на экране 22. Фото, голосовые сообщения и автоперевод ${tagK('na')}. Сообщения хранятся в этой вкладке ${tagK('demo')}.</span></div>
  </div>`;
}

/* ---------- 49 · Заказ-наряд в работе ---------- */
function render49() {
  const g = f9Gate('s49'); if (g) return g;
  const d = f9Ctx(); d6Init(d);
  const wo = d.obj.wo, ok = d6OkV(d), cur = d6CurV(d), st = d6Status(d);
  const head = pageHead('Заказ-наряд в работе', `ЭКРАН 49 · ${esc(wo ? wo.id : d6Ids(d).id)} · ДЕМО`, 's49');
  if (d6Kind(d) === 'tow') return head + `<div class="pbody aform w8">${f9Head(d)}<div class="pstat">${svg('Truck', 18)}<div>Для эвакуации заказ-наряд не оформляется: работа завершается доставкой (45), оплата — по принятому предложению.</div></div>${f9Nav(d, 's49')}</div>`;
  if (!wo) return head + `<div class="pbody aform w8">${f9Head(d)}<div class="pstat">${svg('Hourglass', 18)}<div><b>Заказ-наряда пока нет.</b> Он создаётся после согласования сметы заказчиком (K11). Сейчас: ${esc(d6StName(d))}.</div></div><button class="btn primary" data-go="s47" data-deal="${d.key}">Конструктор сметы (47)</button>${f9Nav(d, 's49')}</div>`;
  const okL = (d.obj.estV || []).find((x) => x.v === ok.v), chk = d.obj.woCheck || (d.obj.woCheck = {});
  const idx = d.obj.pay ? 4 : d.obj.confirmed ? 3 : D6_DONE(st) ? 2 : st === 'inwork' || (st === 'estimate' && (d.t === 'sos' ? d.s.resumeTo : d.q.resumeTo) === 'inwork') ? 1 : 0;
  const started = (d.obj.msgs || []).filter((m) => m.by === 'sys' && m.text === 'Исполнитель начал работы').slice(-1)[0];
  const cs = d6Can(d, 'start'), done = D6_DONE(st), nDone = okL.lines.filter((_, i) => chk[i]).length, re = d6Can(d, 'reestimate');
  return head + `<div class="pbody aform w8">${f9Head(d)}${f9Off()}
    <div class="pcard"><div class="sfhead"><span class="eyebrow">${esc(wo.id)} · по смете v${ok.v}</span>${st === 'estimate' ? `<span class="tagx warn">v${cur.v} на согласовании</span>` : ''}</div>
      <div class="calc d6lines">${okL.lines.map((l) => `<span>${esc(l.name)}<small>${l.kind === 'part' ? 'материалы' : 'работы'}</small></span><span>${tg(l.price)}</span>`).join('')}<span class="tot">Согласовано</span><span class="tot">${tg(ok.amount)}</span></div>
      <small class="sxmuted">Создан ${dmy(wo.at)} ${hm(wo.at)} · тот же документ, что у заказчика на экране 18.</small></div>
    ${st === 'estimate' ? `<div class="warnbox">${svg('ShieldAlert', 18)}Дополнительные работы: версия ${cur.v} (${tg(cur.amount)}) ждёт согласия заказчика. Цена не меняется до согласия; начать или завершить работы сейчас нельзя.</div>` : ''}
    <div class="otl">${WO_STEPS.map(([k, l], i) => `<div class="s ${i < idx ? 'done' : i === idx ? 'cur' : ''}"><i></i><span>${esc(l)}</span></div>`).join('')}</div>
    <div class="grp"><span class="eyebrow">Чек-лист работ · ${nDone}/${okL.lines.length}</span>${okL.lines.map((l, i) => `<button class="go f9chk ${chk[i] ? 'on' : ''}" data-f9="chk" data-i="${i}" role="checkbox" aria-checked="${!!chk[i]}" ${done || st === 'approved' ? 'disabled' : ''}><span class="nb">${chk[i] ? svg('Check', 16) : i + 1}</span><span><b>${esc(l.name)}</b><small>${chk[i] ? 'отмечено' : st === 'approved' ? 'после начала работ' : 'не отмечено'}</small></span></button>`).join('')}
      <p class="note">${svg('Info', 14)}<span>Чек-лист — локальная отметка исполнителя в этой вкладке, работает без сети; заказчику не отправляется.${started ? ` Работы начаты ${hm(started.at)}.` : ''} Таймер работ ${tagK('na')}.</span></p></div>
    ${f9Err()}
    ${st === 'approved' ? `<button class="btn primary" data-f9="start" ${cs.ok ? '' : 'disabled'}>Начать работы · ДЕМО</button>${!cs.ok ? `<small class="d6why">${esc(cs.why)}</small>` : ''}` : ''}
    ${st === 'inwork' ? `<button class="btn primary" data-go="s50" data-deal="${d.key}">Завершить работы (50)</button>` : ''}
    ${['approved', 'inwork'].includes(st) ? `<button class="btn secondary" data-go="s47" data-deal="${d.key}" ${re.ok || !online() ? '' : 'disabled'}>${svg('ClipboardList', 18)}Доп. работы — новая версия сметы (47)</button>` : ''}
    ${done ? `<button class="btn ${d.obj.pay ? 'primary' : 'secondary'}" data-go="s51" data-deal="${d.key}">Оплата (51)</button>` : ''}
    <div class="note">${svg('Info', 14)}<span>Завершение отмечает исполнитель (K13), результат подтверждает заказчик на экране 19.</span></div>
    ${f9Nav(d, 's49')}</div>`;
}

/* ---------- 50 · Завершение работ ---------- */
function render50() {
  const g = f9Gate('s50'); if (g) return g;
  const d = f9Ctx(); d6Init(d);
  const st = d6Status(d), o = d.obj, head = pageHead('Завершение работ', `ЭКРАН 50 · ${esc(o.wo ? o.wo.id : d6Ids(d).id)} · ДЕМО`, 's50');
  if (d6Kind(d) === 'tow') return head + `<div class="pbody aform w8">${f9Head(d)}<div class="pstat">${svg('Truck', 18)}<div>Эвакуация завершается отметкой «Доставлен» на экране 45. Ремонтного заключения нет.</div></div>${f9Nav(d, 's50')}</div>`;
  if (D6_DONE(st)) return head + `<div class="pbody aform w8">${f9Head(d)}${f9Off()}
    <div class="pstat mok" role="status">${svg('CircleCheck', 18)}<div><b>Работы завершены.</b> ${o.confirmed ? 'Заказчик подтвердил результат.' : 'Ждём подтверждения результата заказчиком на экране 19.'}</div></div>
    ${o.result ? f9ResultCard(d) : `<p class="note">${svg('Info', 14)}<span>Завершение отмечено тестовым событием — заключения нет.</span></p>`}
    <button class="btn primary" data-go="s51" data-deal="${d.key}">Оплата (51)</button>${f9Nav(d, 's50')}</div>`;
  if (st !== 'inwork') return head + `<div class="pbody aform w8">${f9Head(d)}<div class="pstat">${svg('Hourglass', 18)}<div><b>Завершение — после начала работ.</b> Сейчас: ${esc(d6StName(d))}.${st === 'estimate' ? ' Новая версия сметы ждёт согласия заказчика.' : ''}</div></div>${o.wo ? `<button class="btn secondary" data-go="s49" data-deal="${d.key}">Заказ-наряд (49)</button>` : ''}${f9Nav(d, 's50')}</div>`;
  const dr = o.resDraft && o.resDraft.by === APP.user ? o.resDraft : (o.resDraft = { by: APP.user, text: d.t === 'sos' && d.s.diag && d.s.diag.text ? d.s.diag.text : '', km: '', recs: '', at: null });
  const okL = (o.estV || []).find((x) => x.v === d6OkV(d).v), chk = o.woCheck || {}, left = okL.lines.filter((_, i) => !chk[i]).length;
  return head + `<div class="pbody aform w8">${f9Head(d)}${f9Off()}
    ${left ? `<div class="warnbox">${svg('ShieldAlert', 18)}В чек-листе (49) не отмечено позиций: ${left}. Завершение возможно — проверьте, что всё выполнено.</div>` : ''}
    <div class="afield"><label for="f9-rt">Заключение · <span id="f9-rtc">${dr.text.length}</span>/1000</label><textarea id="f9-rt" data-f9r="text" maxlength="1000" placeholder="Что сделано, состояние мотоцикла">${esc(dr.text)}</textarea></div>
    <div class="afield"><label for="f9-km">Пробег, км</label><input id="f9-km" data-f9r="km" inputmode="numeric" maxlength="6" value="${esc(dr.km)}" placeholder="например, 24 650"></div>
    <div class="afield"><label for="f9-rr">Рекомендации · <span id="f9-rrc">${dr.recs.length}</span>/500</label><textarea id="f9-rr" data-f9r="recs" maxlength="500" placeholder="Что проверить или заменить позже (необязательно)">${esc(dr.recs)}</textarea></div>
    <p class="note">${svg('Info', 14)}<span>Фото и видео «после» ${tagK('na')}. Черновик хранится в этой вкладке${dr.at ? `, изменён ${hm(dr.at)}` : ''}; без сети его можно править.</span></p>
    ${f9Err()}<button class="btn primary" data-f9="done" ${online() ? '' : 'disabled'}>Отметить работы выполненными · ДЕМО</button>${!online() ? '<small class="d6why">Нет сети — завершение недоступно и не уйдёт автоматически.</small>' : ''}
    <p class="note">${svg('Info', 14)}<span>Результат привязывается к этому назначению и заказ-наряду, виден заказчику на 18/19 и в сервисной истории мотоцикла (34). Оплату механик не создаёт: заказчик подтверждает результат и оплачивает на экране 19.</span></p>
    ${f9Nav(d, 's50')}</div>`;
}

/* ---------- 51 · Оплата получена ---------- */
function render51() {
  const g = f9Gate('s51'); if (g) return g;
  const d = f9Ctx(); d6Init(d);
  const st = d6Status(d), o = d.obj, p = o.pay;
  const [ttl, stg] = f9PayStage(d), head = pageHead(ttl, `ЭКРАН 51 · ${esc(d6Ids(d).id)} · ${stg}${p ? ` · ${esc(p.id)}` : ''} · ДЕМО`, 's51');
  if (!D6_DONE(st)) return head + `<div class="pbody aform w8">${f9Head(d)}<div class="pstat">${svg('Hourglass', 18)}<div><b>Работы ещё не завершены.</b> Сейчас: ${esc(d6StName(d))}. Оплата появится после ${d6Kind(d) === 'tow' ? 'доставки' : 'завершения (50)'} и действий заказчика на экране 19.</div></div>${f9Nav(d, 's51')}</div>`;
  const steps = [[d6Kind(d) === 'tow' ? 'Мотоцикл доставлен' : 'Работы завершены (вы)', true], ['Заказчик подтвердил результат (19)', !!o.confirmed], ['Демо-оплата заказчика (19)', !!p]];
  const tl = `<div class="otl">${steps.map(([l, x], i) => `<div class="s ${x ? 'done' : steps.findIndex((y) => !y[1]) === i ? 'cur' : ''}"><i></i><span>${esc(l)}</span></div>`).join('')}</div>`;
  if (!p) {
    const c = calcOrder([{ kind: 'work', price: d6Price(d) }]);
    return head + `<div class="pbody aform w8">${f9Head(d)}${f9Off()}${tl}
      <div class="pstat" role="status">${svg('Hourglass', 18)}<div><b>Ждём ${o.confirmed ? 'демо-оплату' : 'подтверждения результата и демо-оплаты'} заказчиком.</b> Механик оплату не создаёт и за заказчика не подтверждает.</div></div>
      <div class="pcard"><span class="eyebrow">Ожидаемый расчёт · ${d6Kind(d) === 'tow' || (d.t === 'sos' && !svcIsEstimated(d.s)) ? 'по принятому предложению' : `по смете v${d6OkV(d) ? d6OkV(d).v : '—'}`}</span>${f9Calc(d6Price(d))}<small class="sxmuted">Заказчик заплатит ${tg(c.client)}.</small></div>
      ${f9Nav(d, 's51')}</div>`;
  }
  const re = d6Can(d, 'reviewE'), rv = o.reviewE;
  return head + `<div class="pbody aform w8">${f9Head(d)}${f9Off()}${tl}
    <div class="pstat mok d6paid" role="status">${svg('CircleCheck', 18)}<div><b>Оплачено заказчиком · ДЕМО · ${esc(p.id)}</b> ${dmy(p.at)} ${hm(p.at)}. Реального списания и перевода не было.</div></div>
    <div class="pcard"><span class="eyebrow">Расчёт по платежу ${esc(p.id)}</span>
      <div class="calc"><span>Принято от заказчика</span><span>${tg(p.total)}</span><span>Сбор ${pct(RATES.riderFee)} (платит заказчик)</span><span>${tg(p.fee)}</span><span>Сумма заказа</span><span>${tg(p.base)}</span><span>Комиссия платформы ${pct(RATES.mechCommission)}</span><span>−${tg(p.commission)}</span><span class="tot">Выплата вам (расчёт)</span><span class="tot">${tg(p.payout)}</span></div>
      <p class="note">${svg('Info', 14)}<span>Статус выплаты: рассчитана · ДЕМО. Перевод на счёт и платёжная система ${tagK('na')} — деньги не поступают. Доход и выплаты (52) — этап 12.</span></p></div>
    ${o.result ? f9ResultCard(d) : ''}
    <div class="pcard"><span class="eyebrow">Взаимная оценка · ДЕМО</span>
      ${o.review ? `<p class="note">${svg('Star', 14)}<span>Заказчик оценил вас: ★ ${o.review.stars}${o.review.text ? ` · ${esc(o.review.text)}` : ''}</span></p>` : `<p class="note">${svg('Info', 14)}<span>Заказчик ещё не оставил отзыв.</span></p>`}
      ${rv ? `<div class="pstat mok" role="status">${svg('CircleCheck', 18)}<div><b>Вы оценили клиента: ★ ${rv.stars}.</b>${rv.text ? ` ${esc(rv.text)}` : ''} Повторно оценить нельзя.</div></div>`
        : `<div class="d6stars" role="radiogroup" aria-label="Оценка клиента">${[1, 2, 3, 4, 5].map((n) => `<button data-f9="star" data-v="${n}" role="radio" aria-checked="${F9.stars === n}" aria-label="${n} из 5" class="${F9.stars >= n ? 'on' : ''}">★</button>`).join('')}</div>
        <div class="afield"><label for="f9-rv">Комментарий · <span id="f9-rvc">${F9.text.length}</span>/300</label><textarea id="f9-rv" data-f9rv maxlength="300">${esc(F9.text)}</textarea></div>
        ${f9Err()}<button class="btn primary" data-f9="rate" ${re.ok && F9.stars ? '' : 'disabled'}>Оценить клиента · ДЕМО</button>${!re.ok ? `<small class="d6why">${esc(re.why)}</small>` : !F9.stars ? '<small class="d6why">Поставьте оценку от 1 до 5</small>' : ''}`}
      <small class="sxmuted">Оценка хранится локально в этой вкладке и не публикуется.</small></div>
    <div class="sxrow"><button class="btn secondary" data-go="s41">Работа (41)</button><button class="btn secondary" data-go="s48" data-deal="${d.key}">Чат (48)</button></div></div>`;
}
Object.assign(SCREEN_RENDER, { '47': render47, '48': render48, '49': render49, '50': render50, '51': render51 });
['47', '49', '50', '51'].forEach((n) => { TAB_OF[n] = 'work'; });   // 48 остаётся во вкладке «Чат» (как 22)

/* ---------- действия ---------- */
document.addEventListener('click', (e) => { const t = e.target.closest('[data-go],[data-act="pback"]'); if (!t) return; F9.err = ''; if (t.hasAttribute('data-f9list')) { D6.sel = null; W8.sel = null; } }, true);
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-f9]'); if (!b) return;
  const a = b.dataset.f9, d = f9Ctx(); if (!d || d6Exec(d) !== APP.user || d.arch) return;
  const i = +b.dataset.i, o = d.obj; F9.err = '';
  const fail = (m) => { F9.err = m; render(); const er = page.querySelector('.aerr'); if (er) er.scrollIntoView({ block: 'center' }); };
  if (a === 'lkind' || a === 'ldel' || a === 'ladd') {
    const dr = f9Draft(d); dr.at = nowIso();
    if (a === 'lkind') dr.lines[i].kind = b.dataset.v;
    else if (a === 'ldel' && dr.lines.length > 1) dr.lines.splice(i, 1);
    else if (a === 'ladd' && dr.lines.length < 12) dr.lines.push({ kind: b.dataset.v, name: '', price: '' });
    render(); if (a === 'ladd') { const n = page.querySelector(`#f9-n${dr.lines.length - 1}`); if (n) n.focus(); } return;
  }
  if (a === 'esend') {
    const dr = f9Draft(d), mode = f9EstMode(d);
    if (!online()) return fail('Нет сети — отправка недоступна.');
    const err = f9Valid(dr.lines); if (err) return fail(err);
    const lines = dr.lines.map((l) => ({ kind: l.kind, name: l.name.trim(), price: +l.price })), cur = d6CurV(d);
    if (mode === 're' && cur && JSON.stringify(cur.lines) === JSON.stringify(lines)) return fail('Позиции не изменились — новая версия не нужна.');
    const okDo = mode === 'new' ? d6Do(d, 'estimate', APP.user, { lines }) : mode === 're' ? d6Do(d, 'reestimate', APP.user, { lines }) : false;
    if (!okDo) return fail(D6.err || (mode === 'new' ? d6Can(d, 'estimate').why : d6Can(d, 'reestimate').why) || 'Недоступно в текущем статусе');
    o.estDraft = null; toast(`Смета, версия ${d6CurV(d).v}, отправлена заказчику (ДЕМО)`);
  } else if (a === 'quote') {
    const v = (o.quoteDraft || {}).price || '';
    if (!/^\d{4,7}$/.test(v) || +v < 1000 || +v > F9_MAX) return fail('Цена: целое число от 1 000 до 1 000 000 ₸.');
    if (!d6Do(d, 'quote', APP.user, { price: +v })) return fail(D6.err || 'Недоступно');
    o.quoteDraft = null;
  } else if (a === 'send') {
    const el = page.querySelector('#f9-in'); const text = (el ? el.value : '').trim();
    if (!text) return fail('Введите сообщение');
    if (!d6Do(d, 'reply', APP.user, { text: text.slice(0, 1000) })) return fail(D6.err);
    o.draftE = ''; render(); const n = page.querySelector('#f9-in'); if (n) n.focus(); return;
  } else if (a === 'chk') { if (d6Status(d) === 'inwork' || d6Status(d) === 'estimate') { const c = o.woCheck || (o.woCheck = {}); c[i] = !c[i]; } }
  else if (a === 'start') { if (!d6Do(d, 'start')) return fail(D6.err || d6Can(d, 'start').why); toast('Работы начаты (ДЕМО)'); }
  else if (a === 'done') {
    const dr = o.resDraft;
    if (!online()) return fail('Нет сети — завершение недоступно.');
    if (!dr || dr.text.trim().length < 10) return fail('Заключение: минимум 10 символов.');
    if (!/^\d{1,6}$/.test(dr.km) || +dr.km < 1) return fail('Пробег: целое число от 1 до 999 999 км.');
    const c = d6Can(d, 'complete'); if (!c.ok) return fail(c.why);
    if (!d6Do(d, 'complete')) return fail(D6.err || 'Недоступно');
    o.result = { by: APP.user, text: dr.text.trim(), km: +dr.km, recs: dr.recs.trim(), at: nowIso(), wo: o.wo ? o.wo.id : null };
    o.resDraft = null; d6Msg(d, 'sys', `Заключение исполнителя сохранено в заказе: пробег ${fmtKmP(o.result.km)}`);
    toast('Работы отмечены выполненными (ДЕМО)');
  } else if (a === 'star') F9.stars = +b.dataset.v;
  else if (a === 'rate') {
    if (!F9.stars) return fail('Поставьте оценку от 1 до 5');
    if (!d6Do(d, 'reviewE', APP.user, { stars: F9.stars, text: F9.text.trim().slice(0, 300) })) return fail(D6.err || d6Can(d, 'reviewE').why);
    F9.stars = 0; F9.text = '';
  }
  render();
});
page.addEventListener('input', (e) => {
  const t = e.target, d = f9Ctx(); if (!d || d6Exec(d) !== APP.user || d.arch) return;
  if (t.dataset.f9l) { const dr = f9Draft(d), l = dr.lines[+t.dataset.i]; if (!l) return; dr.at = nowIso(); if (t.dataset.f9l === 'price') { t.value = t.value.replace(/\D/g, ''); l.price = t.value; render(); const n = page.querySelector(`#f9-p${t.dataset.i}`); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } } else l.name = t.value.slice(0, 60); return; }
  if (t.matches('[data-f9q]')) { t.value = t.value.replace(/\D/g, ''); d.obj.quoteDraft = { by: APP.user, price: t.value }; return; }
  if (t.matches('[data-f9in]')) { d.obj.draftE = t.value.slice(0, 1000); const n = page.querySelector('#f9-cnt'); if (n) n.textContent = t.value.length; return; }
  if (t.dataset.f9r) { const dr = d.obj.resDraft; if (!dr) return; const k = t.dataset.f9r; if (k === 'km') t.value = t.value.replace(/\D/g, ''); dr[k] = t.value; dr.at = nowIso(); const n = page.querySelector(k === 'text' ? '#f9-rtc' : k === 'recs' ? '#f9-rrc' : null); if (n) n.textContent = t.value.length; return; }
  if (t.matches('[data-f9rv]')) { F9.text = t.value.slice(0, 300); const n = page.querySelector('#f9-rvc'); if (n) n.textContent = F9.text.length; }
});
Object.assign(window.__frame, { F9, f9Ctx: () => { const d = f9Ctx(); return d ? d.key : null; }, f9Deal: (key) => { const d = d6Find(key); return d ? { st: d6Status(d), ver: (d.obj.estV || []).map((v) => ({ v: v.v, amount: v.amount, lines: v.lines })), ok: (d.obj.estOk || []).map((x) => x.v), wo: d.obj.wo ? d.obj.wo.id : null, result: d.obj.result || null, pay: d.obj.pay || null, reviewE: d.obj.reviewE || null, review: d.obj.review || null, confirmed: !!d.obj.confirmed, msgs: (d.obj.msgs || []).map((m) => [m.by, m.text]), price: d6Price(d), exe: d6Exec(d), req: d6Req(d) } : null; } });
