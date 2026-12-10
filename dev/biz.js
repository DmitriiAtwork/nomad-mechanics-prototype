/* =====================================================================
   Этап 12 (MVP-часть) · экраны 52 и 54 на DS 1.0.2.
   52 «Доход и выплаты»: только собственные оплаченные услуги механика из общей модели сделок (этап 6) и демо-оплат 19/51.
      Доход = сумма услуги (база) − комиссия 10% = выплата; сбор 5% платит клиент, в доход не входит. Перевод средств не реализован.
   54 «Публичный профиль»: тот же профиль исполнителя, что видит райдер на 05/06 (каталог COMP/PLACES + PROV), и анкета 38–40.
      Явно разделено: что видит райдер и что видите только вы. Набор публичных полей не расширяется.
   53 (расписание) и 55 (подписки) — заглушки V1.2.
   ===================================================================== */
const B12 = { per: 'all' };
/* собственные оплаченные операции: одна запись на платёж (дубли по id платежа исключены) */
function b12Ops(uid = APP.user) {
  const seen = new Set(), ops = [];
  d6All().forEach((d) => {
    const p = d.obj.pay; if (!p || d6Exec(d) !== uid || d6Req(d) === uid || seen.has(p.id)) return;
    seen.add(p.id);
    const id = d6Ids(d).id; ops.push({ key: d.key, pay: p, id, wo: d.obj.wo ? d.obj.wo.id : null, title: d6Title(d).replace(` · ${id}`, ''), client: uname(d6Req(d)), kind: d6Kind(d) });
  });
  return ops.sort((a, b) => (a.pay.at < b.pay.at ? 1 : -1));
}
/* завершённые, но ещё не оплаченные — доходом не считаются */
const b12Wait = (uid = APP.user) => d6All().filter((d) => d6Exec(d) === uid && d6Req(d) !== uid && !d.arch && D6_DONE(d6Status(d)) && !d.obj.pay);
const b12Sum = (ops) => ops.reduce((a, o) => ({ base: a.base + o.pay.base, commission: a.commission + o.pay.commission, payout: a.payout + o.pay.payout }), { base: 0, commission: 0, payout: 0 });
/* публичная репутация по заказам: оценки райдеров на экране 20 по сделкам, где исполнитель — этот аккаунт */
function b12Rep(uid) {
  const rs = d6All().filter((d) => d6Exec(d) === uid && d.obj.review).map((d) => d.obj.review.stars);
  return { n: rs.length, avg: rs.length ? rs.reduce((a, x) => a + x, 0) / rs.length : 0 };
}
const b12Place = (uid) => PLACES.find((p) => COMP[p.id] && COMP[p.id].prov === uid) || null;

/* ---------- 52 · Доход и выплаты ---------- */
function render52() {
  const ops = b12Ops(), wait = b12Wait(), all = b12Sum(ops);
  const row = (o) => `<button class="go b12op" data-go="s51" data-deal="${o.key}"><span class="nb">${svg(o.kind === 'tow' ? 'Truck' : 'Wrench', 16)}</span><span><b>${esc(o.id)} · ${esc(o.title)}</b><small>${esc(o.pay.id)} · ${dmy(o.pay.at)} ${hm(o.pay.at)} · ${esc(o.client)}</small>
    <small class="b12nums">Услуга ${tg(o.pay.base)} · комиссия −${tg(o.pay.commission)} · <b>выплата ${tg(o.pay.payout)}</b></small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>`;
  return pageHead('Доход и выплаты', `ЭКРАН 52 · ${ops.length ? `ОПЛАЧЕНО: ${ops.length}` : 'ПОКА НЕТ ОПЛАТ'} · ДЕМО`, 's52') + `<div class="pbody aform w8 b12">
    ${online() ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: показаны данные, сохранённые в этой вкладке.</div>`}
    <div class="pstat" role="note">${svg('Info', 18)}<div><b>ДЕМО-расчёт.</b> Перевод средств не реализован: деньги не поступают, банковские реквизиты не запрашиваются.</div></div>
    <div class="pcard b12tot"><span class="eyebrow">Итого по оплаченным заказам · ${ops.length}</span>
      <div class="calc"><span>Стоимость услуг</span><span>${tg(all.base)}</span><span>Комиссия платформы ${pct(RATES.mechCommission)}</span><span>${all.commission ? '−' : ''}${tg(all.commission)}</span><span class="tot">Выплата вам (расчёт)</span><span class="tot">${tg(all.payout)}</span></div>
      <p class="note">${svg('Info', 14)}<span>Сбор ${pct(RATES.riderFee)} оплачивает клиент — он не входит в ваш доход. Формула та же, что на 51. Mechanic Pro — V1.2, здесь не применяется.</span></p></div>
    ${ops.length ? `<div class="grp"><span class="eyebrow">Оплаченные заказы</span><div class="golist">${ops.map(row).join('')}</div></div>`
      : `<div class="pstat b12empty">${svg('Gauge', 18)}<div><b>Оплаченных заказов пока нет.</b> Доход появится после того, как заказчик подтвердит результат и выполнит демо-оплату на экране 19.</div></div>`}
    ${wait.length ? `<div class="grp"><span class="eyebrow">Ждут оплаты заказчиком · не начислено</span><div class="golist">${wait.map((d) => { const c = calcOrder([{ kind: 'work', price: d6Price(d) }]); return `<button class="go" data-go="s51" data-deal="${d.key}"><span class="nb">${svg('Hourglass', 16)}</span><span><b>${esc(d6Ids(d).id)} · ${esc(d6Title(d).replace(` · ${d6Ids(d).id}`, ''))}</b><small>${d.obj.confirmed ? 'Результат подтверждён · ждём демо-оплату' : 'Ждём подтверждения результата'} · ожидаемая выплата ${tg(c.payout)}</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>`; }).join('')}</div></div>` : ''}
    <p class="note">${svg('Info', 14)}<span>Учитываются только ваши услуги с зарегистрированной демо-оплатой — одна запись на платёж. Отменённые, неоплаченные и чужие услуги, а также соседняя услуга в комбинированной заявке в доход не входят. График, выгрузка и вывод средств ${tagK('na')}.</span></p>
    <div class="sxrow"><button class="btn secondary" data-go="s41">Работа (41)</button><button class="btn secondary" data-go="s54">Профиль (54)</button></div>
  </div>`;
}

/* ---------- 54 · Публичный профиль механика ---------- */
function render54() {
  const u = me(), p = b12Place(u.id), c = p ? COMP[p.id] : null, pv = PROV[u.id], a = u.mechApp, rep = b12Rep(u.id);
  const name = p ? p.name : u.name;
  const svcs = c ? c.svc.filter((s) => s !== 'evhv' || c.hv).map((s) => SVC5_L[s]) : a && a.svc ? [...a.svc.map((s) => SVC5_L[s]), ...(a.fmt || []).map((f) => (MF.find((x) => x[0] === f) || [0, f])[1])] : [];
  const spec = p ? `${kindName(p)} · ${p.sub}` : a && a.fmt && a.fmt.length ? a.fmt.map((f) => (MF.find((x) => x[0] === f) || [0, f])[1]).join(', ') : '';
  const cls = c ? c.cls : a && a.cls && a.cls.length ? a.cls : null, pwr = c ? c.pwr : a && a.pwr && a.pwr.length ? a.pwr : null;
  const chips = (arr, L) => `<div class="sxchips">${arr.map((k) => `<span class="sxchip sfstat">${esc(L ? L[k] || k : k)}</span>`).join('')}</div>`;
  const emptyP = (t) => `<p class="note b12none">${svg('Info', 14)}<span>${t}</span></p>`;
  const pub = `<div class="pcard b12pub" aria-label="Так профиль видит райдер">
      <div class="sfhead"><span class="eyebrow">Видит райдер · карточка 05 и профиль 06</span>${tagK('demo')}</div>
      <div class="d-head sfdh"><span class="avatar" style="width:56px;height:56px;font-size:18px">${esc(p ? p.ini : u.ini)}</span><div><h3>${esc(name)}</h3><p>${spec ? esc(spec) : 'Специализация не указана'}</p><div class="sfver"><span class="tagx ok">Проверка пройдена · ДЕМО</span></div></div></div>
      <div class="calc b12rep"><span>Оценки после заказов</span><span>${rep.n ? `★ ${rep.avg.toFixed(1)} · ${rep.n}` : 'пока нет'}</span>${p ? `<span>Рейтинг каталога</span><span>${p.rating.toFixed(1)} · ${p.rev} отзывов · ДЕМО</span>` : ''}</div>
      <span class="eyebrow">Виды услуг</span>${svcs.length ? chips(svcs) : emptyP('Услуги не указаны.')}
      <span class="eyebrow">Классы техники</span>${cls ? chips(cls, CLS_L) : emptyP('Не заявлено — райдер видит «совместимость не подтверждена».')}
      <span class="eyebrow">Силовые установки</span>${pwr ? chips(pwr, PWR_L) : emptyP('Не заявлено.')}
      ${c ? `<div class="calc">${c.prices.map(([n, v]) => `<span>${esc(n)}</span><span>${esc(v)}</span>`).join('')}<span>Языки</span><span>${esc(c.langs)}</span></div>` : a && a.langs && a.langs.length ? `<div class="calc"><span>Языки</span><span>${esc(a.langs.join(', '))}</span></div>` : ''}
      ${p ? `<p class="note">${svg('Map', 14)}<span>На карте — точка объекта каталога и расстояние «по прямой» от райдера. Рабочий контакт объекта на карточке 05 — из каталога ДЕМО.</span></p>` : ''}
    </div>`;
  const priv = `<div class="pcard b12priv"><div class="sfhead"><span class="eyebrow">Видите только вы</span>${svg('Lock', 16)}</div>
      <ul class="b12plist"><li><b>Телефон аккаунта</b><span>не публикуется</span></li><li><b>Документы проверки</b><span>не публикуются · загрузка ${tagK('na')}</span></li><li><b>Личные координаты</b><span>не публикуются</span></li><li><b>Доход и история платежей</b><span>только на экране 52</span></li><li><b>«Принимаю заказы»</b><span>${S.avail ? 'включено' : 'выключено'} · экран 41</span></li><li><b>Анкета 38–40</b><span>${esc(MST[mStatus(u)] || '—')}</span></li></ul></div>`;
  const listed = p ? `<p class="note">${svg('Users', 14)}<span>Райдер открывает этот профиль на карте (05) и в поиске (06). Набор полей тот же, что выше.</span></p>`
    : `<div class="pstat b12nolist">${svg('Info', 18)}<div><b>В поиске райдеров пока не показывается.</b> Каталог исполнителей прототипа фиксированный (ДЕМО); публикация новых профилей ${tagK('na')}. Выше — как профиль выглядел бы по данным анкеты.</div></div>`;
  return pageHead('Публичный профиль', `ЭКРАН 54 · ${esc(u.name).toUpperCase()} · ДЕМО`, 's54') + `<div class="pbody aform w8 b12">
    ${online() ? '' : `<div class="warnbox">${svg('WifiOff', 18)}Нет сети: профиль только для чтения.</div>`}
    ${pub}${listed}${priv}
    <div class="grp"><span class="eyebrow">Управление</span><div class="golist">
      <button class="go" data-go="s52"><span class="nb">52</span><span><b>Доход и выплаты</b><small>Только для вас · ДЕМО</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>
      <button class="go" data-go="s38"><span class="nb">38</span><span><b>Специализация и услуги</b><small>${p ? 'Профиль каталога ДЕМО · изменения через анкету' : 'Анкета'} · после проверки только чтение</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>
      <button class="go" data-go="s40"><span class="nb">40</span><span><b>Статус проверки</b><small>${esc(MST[mStatus(u)] || '—')}</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>
      <button class="go" data-go="s41"><span class="nb">41</span><span><b>Работа</b><small>Принимаю заказы, назначения</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>
      <button class="go" data-go="s32"><span class="nb">32</span><span><b>Аккаунт и роли</b><small>Переключение роли, выход</small></span><span class="lk">${svg('ChevronRight', 18)}</span></button>
    </div></div>
    <p class="note">${svg('Info', 14)}<span>Фото работ, сертификаты, отзывы с текстом и подписка (55) ${tagK('na')}. Расписание (53) — V1.2.</span></p>
  </div>`;
}
Object.assign(SCREEN_RENDER, { '52': render52, '54': render54 });
Object.assign(window.__frame, { b12: () => { const ops = b12Ops(); return { ops: ops.map((o) => ({ key: o.key, id: o.id, pay: o.pay.id, base: o.pay.base, commission: o.pay.commission, payout: o.pay.payout, total: o.pay.total })), sum: b12Sum(ops), wait: b12Wait().map((d) => d.key) }; }, b12Rep });
