/* =====================================================================
   Этап 2 · экраны 01 (приветствие и вход) и 02 (регистрация). DS 1.0.2.
   Демо-режим: SMS не отправляются, сервера нет, аккаунты живут в памяти вкладки.
   ===================================================================== */
const DEMO_CODE = '2468';
const CODE_TTL_RESEND = 30;                                   // секунд до повторной отправки (демо)
const PHONE_CC = {
  KZ: { dial: '+7', len: 10, ru: 'Казахстан', en: 'Kazakhstan', kk: 'Қазақстан' },
  RU: { dial: '+7', len: 10, ru: 'Россия', en: 'Russia', kk: 'Ресей' },
  KG: { dial: '+996', len: 9, ru: 'Кыргызстан', en: 'Kyrgyzstan', kk: 'Қырғызстан' },
  UZ: { dial: '+998', len: 9, ru: 'Узбекистан', en: 'Uzbekistan', kk: 'Өзбекстан' },
  TJ: { dial: '+992', len: 9, ru: 'Таджикистан', en: 'Tajikistan', kk: 'Тәжікстан' },
  MN: { dial: '+976', len: 8, ru: 'Монголия', en: 'Mongolia', kk: 'Моңғолия' },
  GE: { dial: '+995', len: 9, ru: 'Грузия', en: 'Georgia', kk: 'Грузия' },
};
const BRANDS = ['Honda', 'Suzuki', 'BMW', 'Yamaha', 'KTM', 'Kawasaki', 'Triumph', 'Ducati', 'Royal Enfield', 'Другая'];
/* учётные данные демо-пользователей (телефоны вымышленные) */
Object.assign(USERS.ilya, { cc: 'GE', phone: '555124107', garage: [{ brand: 'Honda', model: 'CRF1100L Africa Twin', year: 2022, km: 48620 }, { brand: 'KTM', model: '890 Adventure R', year: 2021, km: 31200 }] });
Object.assign(USERS.askar, { cc: 'KZ', phone: '7012345678', test: true, garage: [] });
Object.assign(USERS.ruslan, { cc: 'KZ', phone: '7027654321', test: true, garage: [] });
APP.lang = 'ru';
const fullPhone = (cc, p) => `${PHONE_CC[cc].dial} ${p}`;
const findByPhone = (cc, p) => Object.values(USERS).find((u) => u.cc && PHONE_CC[u.cc].dial === PHONE_CC[cc].dial && u.phone === p);
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
function fmtPhone(cc, p) {                                     // группировка цифр для читаемости
  const g = PHONE_CC[cc].len === 10 ? [3, 3, 2, 2] : PHONE_CC[cc].len === 9 ? [3, 2, 2, 2] : [4, 4];
  let i = 0; return g.map((n) => { const s = p.slice(i, i + n); i += n; return s; }).filter(Boolean).join(' ');
}

/* ---------- тексты 01–02: RU / EN / KZ ---------- */
const T = {
  ru: {
    welcome: 'Добро пожаловать', langLabel: 'Язык',
    tagline: 'Техпомощь в любой точке пути', lead: 'Механики, сервисы, запчасти, эвакуаторы и мотокемпинги рядом — на одной карте.',
    create: 'Создать аккаунт', login: 'Войти', demoTitle: 'Демо-режим', demoText: 'SMS не отправляются, сервер не подключён. Код подтверждения для всех номеров:',
    demoStore: 'Аккаунты хранятся только в этой вкладке браузера.', langNote: 'Остальные экраны пока на русском — перевод появится при их переносе.',
    loginTitle: 'Вход', phoneLabel: 'Номер телефона', country: 'Страна', getCode: 'Получить код', codeTitle: 'Код из SMS', codeLabel: 'Код подтверждения',
    codeSent: (p) => `Код для ${p} — в демо-режиме SMS не отправляется.`, confirm: 'Подтвердить', resend: 'Отправить код снова', resendIn: (s) => `Повторно через ${s} с`,
    changeNumber: 'Изменить номер', back: 'Назад',
    eOffline: 'Нет интернета. Вход и регистрация требуют соединения. Экстренный вызов работает через сотовую сеть — кнопка SOS.',
    ePhone: (n) => `Введите номер полностью: ${n} цифр после кода страны.`, eNotFound: 'Аккаунт с этим номером не найден.', eCode: (n) => `Неверный код. Осталось попыток: ${n}.`,
    eLocked: 'Слишком много неверных попыток. Запросите новый код.', eCodeLen: 'Введите 4 цифры кода.',
    eExists: 'Этот номер уже зарегистрирован.', eName: 'Укажите имя: от 2 до 40 символов, только буквы, пробел и дефис.', eAgree: 'Нужно принять условия сервиса.',
    eBike: 'Заполните марку, модель и год (1970–2027) или пропустите шаг.', eKm: 'Пробег — число от 0 до 999 999.',
    goCreate: 'Создать аккаунт с этим номером', goLogin: 'Войти с этим номером',
    regTitle: 'Регистрация', step: (a, b) => `Шаг ${a} из ${b}`, s1: 'Аккаунт', s2: 'Подтверждение', s3: 'Первый мотоцикл',
    name: 'Имя', namePh: 'Как к вам обращаться', agree: 'Принимаю условия сервиса и политику конфиденциальности (демо-текст)',
    oneAccount: 'Один аккаунт для всех ролей', riderOn: 'RIDER — включается сразу', mechLater: 'MECHANIC — позже в профиле: анкета и верификация (экраны 37–40)',
    bikeLead: 'Механики увидят марку и сервисную историю мотоцикла. Шаг можно пропустить и добавить мотоцикл позже в гараже.',
    brand: 'Марка', model: 'Модель', modelPh: 'Например, CRF1100L Africa Twin', year: 'Год', km: 'Пробег, км', addBike: 'Добавить и завершить', skip: 'Пропустить',
    finishOffline: 'Нет интернета — аккаунт не может быть создан. Данные формы сохранятся, пока открыта вкладка.',
    created: (n) => `Аккаунт создан: ${n}. Роль RIDER включена (демо).`, loggedIn: (n) => `Вход выполнен: ${n} (демо).`,
    quick: 'Быстрый вход для тестирования', quickNote: 'Тестовые участники — для проверки обеих сторон заказа.', select: 'Выбрать', other: 'Другая',
  },
  en: {
    welcome: 'Welcome', langLabel: 'Language',
    tagline: 'Roadside help anywhere on your route', lead: 'Mechanics, workshops, parts, tow trucks and moto camps nearby — on one map.',
    create: 'Create account', login: 'Log in', demoTitle: 'Demo mode', demoText: 'No SMS is sent and no server is connected. Verification code for any number:',
    demoStore: 'Accounts are stored only in this browser tab.', langNote: 'Other screens are still in Russian — translation comes as they are migrated.',
    loginTitle: 'Log in', phoneLabel: 'Phone number', country: 'Country', getCode: 'Get code', codeTitle: 'SMS code', codeLabel: 'Verification code',
    codeSent: (p) => `Code for ${p} — no SMS is sent in demo mode.`, confirm: 'Confirm', resend: 'Send code again', resendIn: (s) => `Resend in ${s} s`,
    changeNumber: 'Change number', back: 'Back',
    eOffline: 'No internet. Log in and sign up need a connection. Emergency calls go through the cellular network — use the SOS button.',
    ePhone: (n) => `Enter the full number: ${n} digits after the country code.`, eNotFound: 'No account with this number.', eCode: (n) => `Wrong code. Attempts left: ${n}.`,
    eLocked: 'Too many wrong attempts. Request a new code.', eCodeLen: 'Enter the 4-digit code.',
    eExists: 'This number is already registered.', eName: 'Enter a name: 2–40 characters, letters, space and hyphen only.', eAgree: 'Please accept the terms of service.',
    eBike: 'Fill in make, model and year (1970–2027) or skip this step.', eKm: 'Mileage must be a number from 0 to 999,999.',
    goCreate: 'Create an account with this number', goLogin: 'Log in with this number',
    regTitle: 'Sign up', step: (a, b) => `Step ${a} of ${b}`, s1: 'Account', s2: 'Verification', s3: 'First motorcycle',
    name: 'Name', namePh: 'How should we call you', agree: 'I accept the terms of service and privacy policy (demo text)',
    oneAccount: 'One account for every role', riderOn: 'RIDER — enabled right away', mechLater: 'MECHANIC — later in your profile: application and verification (screens 37–40)',
    bikeLead: 'Mechanics will see the make and service history. You can skip this and add a bike later in your garage.',
    brand: 'Make', model: 'Model', modelPh: 'e.g. CRF1100L Africa Twin', year: 'Year', km: 'Mileage, km', addBike: 'Add and finish', skip: 'Skip',
    finishOffline: 'No internet — the account cannot be created. Form data stays while this tab is open.',
    created: (n) => `Account created: ${n}. RIDER role enabled (demo).`, loggedIn: (n) => `Logged in: ${n} (demo).`,
    quick: 'Quick login for testing', quickNote: 'Test participants — to check both sides of an order.', select: 'Select', other: 'Other',
  },
  kk: {
    welcome: 'Қош келдіңіз', langLabel: 'Тіл',
    tagline: 'Жолдың кез келген нүктесінде техникалық көмек', lead: 'Механиктер, сервистер, қосалқы бөлшектер, эвакуаторлар мен мотокемпингтер — бір картада.',
    create: 'Аккаунт ашу', login: 'Кіру', demoTitle: 'Демо режимі', demoText: 'SMS жіберілмейді, сервер қосылмаған. Барлық нөмірге арналған растау коды:',
    demoStore: 'Аккаунттар тек осы браузер қойындысында сақталады.', langNote: 'Қалған экрандар әзірге орыс тілінде — аудармасы оларды көшіргенде қосылады.',
    loginTitle: 'Кіру', phoneLabel: 'Телефон нөмірі', country: 'Ел', getCode: 'Код алу', codeTitle: 'SMS коды', codeLabel: 'Растау коды',
    codeSent: (p) => `${p} нөміріне арналған код — демо режимінде SMS жіберілмейді.`, confirm: 'Растау', resend: 'Кодты қайта жіберу', resendIn: (s) => `${s} с кейін қайта жіберу`,
    changeNumber: 'Нөмірді өзгерту', back: 'Артқа',
    eOffline: 'Интернет жоқ. Кіру және тіркелу үшін байланыс қажет. Шұғыл қоңырау ұялы желі арқылы жүреді — SOS батырмасы.',
    ePhone: (n) => `Нөмірді толық енгізіңіз: ел кодынан кейін ${n} сан.`, eNotFound: 'Бұл нөмірмен аккаунт табылмады.', eCode: (n) => `Код қате. Қалған әрекет: ${n}.`,
    eLocked: 'Қате әрекеттер тым көп. Жаңа код сұраңыз.', eCodeLen: 'Кодтың 4 санын енгізіңіз.',
    eExists: 'Бұл нөмір тіркелген.', eName: 'Атыңызды енгізіңіз: 2–40 таңба, тек әріп, бос орын және дефис.', eAgree: 'Қызмет шарттарын қабылдау қажет.',
    eBike: 'Маркасын, моделін және жылын (1970–2027) толтырыңыз немесе қадамды өткізіп жіберіңіз.', eKm: 'Жүріс — 0-ден 999 999-ға дейінгі сан.',
    goCreate: 'Осы нөмірмен аккаунт ашу', goLogin: 'Осы нөмірмен кіру',
    regTitle: 'Тіркелу', step: (a, b) => `${b} қадамның ${a}-қадамы`, s1: 'Аккаунт', s2: 'Растау', s3: 'Алғашқы мотоцикл',
    name: 'Аты', namePh: 'Сізге қалай жүгінейік', agree: 'Қызмет шарттары мен құпиялық саясатын қабылдаймын (демо мәтін)',
    oneAccount: 'Барлық рөлге бір аккаунт', riderOn: 'RIDER — бірден қосылады', mechLater: 'MECHANIC — кейін профильде: сауалнама және верификация (37–40 экрандар)',
    bikeLead: 'Механиктер мотоциклдің маркасы мен сервис тарихын көреді. Қадамды өткізіп, мотоциклді кейін гаражға қосуға болады.',
    brand: 'Маркасы', model: 'Моделі', modelPh: 'Мысалы, CRF1100L Africa Twin', year: 'Жылы', km: 'Жүрісі, км', addBike: 'Қосу және аяқтау', skip: 'Өткізіп жіберу',
    finishOffline: 'Интернет жоқ — аккаунт ашылмайды. Қойынды ашық тұрғанда форма деректері сақталады.',
    created: (n) => `Аккаунт ашылды: ${n}. RIDER рөлі қосылды (демо).`, loggedIn: (n) => `Кіру орындалды: ${n} (демо).`,
    quick: 'Тестілеуге арналған жылдам кіру', quickNote: 'Тест қатысушылары — тапсырыстың екі жағын тексеру үшін.', select: 'Таңдау', other: 'Басқа',
  },
};
const t = (k, ...a) => { const v = (T[APP.lang] || T.ru)[k]; return typeof v === 'function' ? v(...a) : v; };
const ccName = (cc) => PHONE_CC[cc][APP.lang === 'kk' ? 'kk' : APP.lang === 'en' ? 'en' : 'ru'];

/* ---------- состояния форм ---------- */
const defaultCC = () => (PHONE_CC[countryCode()] ? countryCode() : 'KZ');
const AUTH = { mode: 'welcome', cc: null, phone: '', code: '', err: '', errAct: null, attempts: 3, resendAt: 0 };
const REG = { step: 1, name: '', cc: null, phone: '', agree: false, code: '', err: '', errAct: null, attempts: 3, resendAt: 0, bike: { brand: '', model: '', year: '', km: '' } };
const resetAuth = () => Object.assign(AUTH, { mode: 'welcome', cc: null, phone: '', code: '', err: '', errAct: null, attempts: 3, resendAt: 0 });
const resetReg = () => Object.assign(REG, { step: 1, name: '', cc: null, phone: '', agree: false, code: '', err: '', errAct: null, attempts: 3, resendAt: 0, bike: { brand: '', model: '', year: '', km: '' } });

/* ---------- общие элементы форм DS ---------- */
const errBox = (st) => (st.err ? `<div class="aerr" role="alert">${svg(st.err === t('eOffline') ? 'WifiOff' : 'CircleAlert', 18)}<div>${esc(st.err)}${st.errAct ? `<button class="alink" data-a="${st.errAct[0]}">${esc(st.errAct[1])}</button>` : ''}</div></div>` : '');
const offlineBox = () => (online() ? '' : `<div class="aerr off" role="status">${svg('WifiOff', 18)}<div>${esc(t('eOffline'))}</div></div>`);
const phoneField = (st, form) => `<div class="afield"><label for="${form}-phone">${t('phoneLabel')}</label>
  <div class="aphone"><select id="${form}-cc" data-f="${form}.cc" aria-label="${t('country')}">${Object.keys(PHONE_CC).map((k) => `<option value="${k}" ${k === (st.cc || defaultCC()) ? 'selected' : ''}>${ccName(k)} ${PHONE_CC[k].dial}</option>`).join('')}</select>
  <input id="${form}-phone" data-f="${form}.phone" inputmode="tel" autocomplete="tel-national" maxlength="14" value="${esc(fmtPhone(st.cc || defaultCC(), st.phone))}" placeholder="${'0'.repeat(PHONE_CC[st.cc || defaultCC()].len).replace(/0/g, '·')}"></div></div>`;
const codeField = (st, form) => `<div class="afield"><label for="${form}-code">${t('codeLabel')}</label>
  <input id="${form}-code" class="acode" data-f="${form}.code" inputmode="numeric" autocomplete="one-time-code" maxlength="4" value="${esc(st.code)}" placeholder="····" ${st.attempts <= 0 ? 'disabled' : ''}></div>`;
const demoBox = (withCode = true) => `<div class="ademo">${svg('Info', 16)}<div><b>${t('demoTitle')}.</b> ${t('demoText')} ${withCode ? `<span class="acodeval">${DEMO_CODE}</span>` : ''}<br><span>${t('demoStore')}</span></div></div>`;
function resendRow(st, act) {
  const left = Math.max(0, Math.ceil((st.resendAt - Date.now()) / 1000));
  return `<button class="btn secondary" data-a="${act}" ${left ? 'disabled' : ''} data-resend="${st.resendAt}">${left ? t('resendIn', left) : t('resend')}</button>`;
}
setInterval(() => {                                            // обратный отсчёт повторной отправки без перерисовки формы
  root.querySelectorAll('[data-resend]').forEach((b) => { const left = Math.max(0, Math.ceil((+b.dataset.resend - Date.now()) / 1000)); b.disabled = !!left; b.textContent = left ? t('resendIn', left) : t('resend'); });
}, 1000);

/* ---------- 01 · Приветствие и вход ---------- */
function langSeg() { return `<div class="seg alang" role="group" aria-label="Язык">${[['ru', 'RU'], ['en', 'EN'], ['kk', 'KZ']].map(([k, l]) => `<button class="${APP.lang === k ? 'on' : ''}" data-a="lang" data-v="${k}" aria-pressed="${APP.lang === k}">${l}</button>`).join('')}</div>`; }
function render01() {
  const m = AUTH.mode;
  const top = `<header class="phead ahead">${m === 'welcome' ? '<span style="width:6px"></span>' : `<button class="ibtn" data-a="authback" aria-label="${t('back')}">${svg('ArrowLeft')}</button>`}
    <div class="ttl"><h2>${m === 'welcome' ? t('welcome') : m === 'phone' ? t('loginTitle') : t('codeTitle')}</h2><span class="pn">ЭКРАН 01 · R01 · ${m === 'welcome' ? 'ГОСТЬ' : 'ВХОД · ДЕМО'}</span></div>
    <button class="sosbtn" data-act="sos" aria-label="SOS: экстренная помощь">SOS</button></header>`;
  let body = '';
  if (m === 'welcome') {
    body = `<div class="awelcome">
      <img class="alogo" src="${LOGO}" alt="Эмблема NOMAD MECHANICS">
      <div class="aword"><b>NOMAD MECHANICS</b><span>RIDE · REPAIR · ANYWHERE</span></div>
      <h1 class="atag">${t('tagline')}</h1><p class="alead">${t('lead')}</p></div>
      ${APP.lang !== 'ru' ? `<div class="note">${svg('Globe', 14)}${t('langNote')}</div>` : ''}
      <div class="aact"><button class="btn primary" data-a="tocreate">${t('create')}</button><button class="btn secondary" data-a="tologin">${t('login')}</button></div>
      ${demoBox()}
      <details class="aquick"><summary>${svg('Users', 14)}${t('quick')}</summary><div class="note">${t('quickNote')}</div>
        ${Object.values(USERS).filter((u) => u.cc && u.phone).map((u) => `<button class="rowx" data-a="quick" data-v="${u.id}"><span class="avatar" style="width:28px;height:28px;font-size:10px">${esc(u.ini)}</span><span><b>${esc(u.name)}</b><small>${esc(fullPhone(u.cc, fmtPhone(u.cc, u.phone)))}${u.test ? ' · ТЕСТ' : ''}</small></span><span class="tagx">${t('select')}</span></button>`).join('')}</details>`;
  } else if (m === 'phone') {
    body = `${offlineBox()}${phoneField(AUTH, 'login')}${errBox(AUTH)}
      <button class="btn primary" data-a="loginsend" ${online() ? '' : 'disabled'}>${t('getCode')}</button>${demoBox()}`;
  } else {
    const p = fullPhone(AUTH.cc, fmtPhone(AUTH.cc, AUTH.phone));
    body = `${offlineBox()}<p class="alead" style="margin:0">${esc(t('codeSent', p))}</p>${codeField(AUTH, 'login')}${errBox(AUTH)}
      <button class="btn primary" data-a="loginverify" ${online() && AUTH.attempts > 0 ? '' : 'disabled'}>${t('confirm')}</button>
      ${resendRow(AUTH, 'loginresend')}<button class="alink" data-a="authback">${t('changeNumber')}</button>${demoBox()}`;
  }
  return top + `<div class="pbody aform"><div class="alangrow"><span class="eyebrow">${svg('Globe', 14)}${t('langLabel')}</span>${langSeg()}</div>${body}</div>`;
}

/* ---------- 02 · Регистрация ---------- */
function render02() {
  const st = REG, step = st.step;
  const top = `<header class="phead ahead"><button class="ibtn" data-a="regback" aria-label="${t('back')}">${svg('ArrowLeft')}</button>
    <div class="ttl"><h2>${t('regTitle')}</h2><span class="pn">ЭКРАН 02 · R02 · ${t('step', step, 3).toUpperCase()}</span></div><button class="sosbtn" data-act="sos" aria-label="SOS: экстренная помощь">SOS</button></header>`;
  const prog = `<ol class="asteps">${[t('s1'), t('s2'), t('s3')].map((l, i) => `<li class="${i + 1 < step ? 'done' : i + 1 === step ? 'cur' : ''}"><i>${i + 1 < step ? svg('Check', 12) : i + 1}</i><span>${l}</span></li>`).join('')}</ol>`;
  let body = '';
  if (step === 1) {
    body = `${offlineBox()}<div class="afield"><label for="reg-name">${t('name')}</label><input id="reg-name" data-f="reg.name" autocomplete="name" maxlength="40" value="${esc(st.name)}" placeholder="${t('namePh')}"></div>
      ${phoneField(st, 'reg')}
      <label class="acheck"><input type="checkbox" data-f="reg.agree" ${st.agree ? 'checked' : ''}><span>${t('agree')}</span></label>
      <div class="aroles"><span class="eyebrow">${t('oneAccount')}</span>
        <div class="arole on">${svg('Bike', 18)}<span>${t('riderOn')}</span><span class="tagx ok">ON</span></div>
        <div class="arole">${svg('Lock', 18)}<span>${t('mechLater')}</span><span class="tagx">37–40</span></div></div>
      ${errBox(st)}<button class="btn primary" data-a="regsend" ${online() ? '' : 'disabled'}>${t('getCode')}</button>${demoBox()}`;
  } else if (step === 2) {
    const p = fullPhone(st.cc, fmtPhone(st.cc, st.phone));
    body = `${offlineBox()}<p class="alead" style="margin:0">${esc(t('codeSent', p))}</p>${codeField(st, 'reg')}${errBox(st)}
      <button class="btn primary" data-a="regverify" ${online() && st.attempts > 0 ? '' : 'disabled'}>${t('confirm')}</button>${resendRow(st, 'regresend')}
      <button class="alink" data-a="regback">${t('changeNumber')}</button>${demoBox()}`;
  } else {
    const b = st.bike;
    body = `${offlineBox()}<p class="alead" style="margin:0">${t('bikeLead')}</p>
      <div class="afield"><label for="reg-brand">${t('brand')}</label><select id="reg-brand" data-f="bike.brand"><option value="">—</option>${BRANDS.map((x) => `<option ${b.brand === x ? 'selected' : ''} value="${x}">${x === 'Другая' ? t('other') : x}</option>`).join('')}</select></div>
      <div class="afield"><label for="reg-model">${t('model')}</label><input id="reg-model" data-f="bike.model" maxlength="40" value="${esc(b.model)}" placeholder="${t('modelPh')}"></div>
      <div class="arow2"><div class="afield"><label for="reg-year">${t('year')}</label><input id="reg-year" data-f="bike.year" inputmode="numeric" maxlength="4" value="${esc(b.year)}" placeholder="2022"></div>
        <div class="afield"><label for="reg-km">${t('km')}</label><input id="reg-km" data-f="bike.km" inputmode="numeric" maxlength="7" value="${esc(b.km)}" placeholder="0"></div></div>
      ${errBox(st)}<button class="btn primary" data-a="regfinish" data-bike="1" ${online() ? '' : 'disabled'}>${t('addBike')}</button>
      <button class="btn secondary" data-a="regfinish" data-bike="0" ${online() ? '' : 'disabled'}>${t('skip')}</button>${online() ? '' : `<div class="note">${svg('Info', 14)}${t('finishOffline')}</div>`}`;
  }
  return top + `<div class="pbody aform"><div class="alangrow"><span class="eyebrow">${svg('Globe', 14)}${t('langLabel')}</span>${langSeg()}</div>${prog}${body}</div>`;
}
SCREEN_RENDER['01'] = render01; SCREEN_RENDER['02'] = render02;

/* ---------- логика ---------- */
function rerender(focusSel) { if (current === 's01' || current === 's02') { render(); if (focusSel) { const el = page.querySelector(focusSel); if (el) el.focus(); } } }
function validPhone(st) { const cc = st.cc || defaultCC(); st.cc = cc; return st.phone.length === PHONE_CC[cc].len; }
function signIn(u, msg) {
  if (u.id !== APP.user) { saveUserState(); APP.user = u.id; }
  APP.auth = true; loadUserState(); resetAuth(); resetReg();
  selected = null; listCtx = null; filter = 'all';
  NAV_STACK.length = 0; go('s03', { replace: true }); refresh(); renderTestChip(); toast(msg);
}
function checkCode(st, onOk) {
  st.errAct = null;
  if (!online()) { st.err = t('eOffline'); return; }
  if (st.attempts <= 0) { st.err = t('eLocked'); return; }
  if (!/^\d{4}$/.test(st.code)) { st.err = t('eCodeLen'); return; }
  if (st.code !== DEMO_CODE) { st.attempts -= 1; st.code = ''; st.err = st.attempts > 0 ? t('eCode', st.attempts) : t('eLocked'); return; }
  st.err = ''; onOk();
}
function sendCode(st) { st.code = ''; st.attempts = 3; st.resendAt = Date.now() + CODE_TTL_RESEND * 1000; }
function createAccount(withBike) {
  const st = REG, b = st.bike; st.errAct = null;
  if (!online()) { st.err = t('eOffline'); return; }
  if (withBike) {
    const y = +b.year;
    if (!b.brand || !b.model.trim() || !/^\d{4}$/.test(b.year) || y < 1970 || y > 2027) { st.err = t('eBike'); return; }
    if (b.km && !/^\d{1,6}$/.test(b.km)) { st.err = t('eKm'); return; }
  }
  const id = 'u' + Date.now().toString(36);
  const u = { id, name: st.name.trim().replace(/\s+/g, ' '), ini: initials(st.name), cc: st.cc, phone: st.phone, lang: APP.lang, createdAt: new Date().toISOString(),
    note: 'Зарегистрирован в демо-режиме', role: 'rider', mechVerified: false, mechStatus: 'none', avail: false, pro: false,
    garage: withBike ? [{ brand: b.brand, model: b.model.trim(), year: +b.year, km: b.km ? +b.km : null }] : [] };
  USERS[id] = u; signIn(u, t('created', u.name));
}
page.addEventListener('input', (e) => {
  const f = e.target.dataset.f; if (!f) return;
  const [form, key] = f.split('.'); const st = form === 'login' ? AUTH : REG;
  if (key === 'phone') { const cc = st.cc || defaultCC(); st.phone = e.target.value.replace(/\D/g, '').slice(0, PHONE_CC[cc].len); const pos = fmtPhone(cc, st.phone); if (e.target.value !== pos) e.target.value = pos; }
  else if (key === 'code') { st.code = e.target.value.replace(/\D/g, '').slice(0, 4); if (e.target.value !== st.code) e.target.value = st.code; }
  else if (key === 'name') st.name = e.target.value;
  else if (form === 'bike') REG.bike[key] = key === 'year' || key === 'km' ? e.target.value.replace(/\D/g, '') : e.target.value;
});
page.addEventListener('change', (e) => {
  const f = e.target.dataset.f; if (!f) return;
  const [form, key] = f.split('.'); const st = form === 'login' ? AUTH : REG;
  if (key === 'cc') { st.cc = e.target.value; st.phone = st.phone.slice(0, PHONE_CC[st.cc].len); rerender(`#${form}-phone`); }
  else if (key === 'agree') REG.agree = e.target.checked;
  else if (form === 'bike') REG.bike[key] = e.target.value;
});
page.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.dataset.f) return;
  const btn = page.querySelector('.btn.primary:not([disabled])'); if (btn) { e.preventDefault(); btn.click(); }
});
page.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'lang') { APP.lang = b.dataset.v; document.documentElement.lang = APP.lang === 'kk' ? 'kk' : APP.lang; render(); }
  else if (a === 'tocreate' || a === 'gocreate') { resetReg(); if (a === 'gocreate') { REG.cc = AUTH.cc; REG.phone = AUTH.phone; } go('s02'); }
  else if (a === 'tologin' || a === 'gologin') { resetAuth(); AUTH.mode = 'phone'; if (a === 'gologin') { AUTH.cc = REG.cc; AUTH.phone = REG.phone; } if (current !== 's01') go('s01'); else rerender('#login-phone'); }
  else if (a === 'authback') { if (AUTH.mode === 'code') { AUTH.mode = 'phone'; AUTH.err = ''; AUTH.errAct = null; } else resetAuth(); rerender(); }
  else if (a === 'loginsend' || a === 'loginresend') {
    AUTH.errAct = null;
    if (!online()) AUTH.err = t('eOffline');
    else if (!validPhone(AUTH)) AUTH.err = t('ePhone', PHONE_CC[AUTH.cc].len);
    else if (!findByPhone(AUTH.cc, AUTH.phone)) { AUTH.err = t('eNotFound'); AUTH.errAct = ['gocreate', t('goCreate')]; AUTH.mode = 'phone'; }
    else { AUTH.err = ''; sendCode(AUTH); AUTH.mode = 'code'; }
    rerender(AUTH.mode === 'code' ? '#login-code' : null);
  }
  else if (a === 'loginverify') { checkCode(AUTH, () => signIn(findByPhone(AUTH.cc, AUTH.phone), t('loggedIn', findByPhone(AUTH.cc, AUTH.phone).name))); if (APP.auth && current === 's03') return; rerender('#login-code'); }
  else if (a === 'quick') { const u = USERS[b.dataset.v]; if (u) signIn(u, t('loggedIn', u.name)); }
  else if (a === 'regback') { if (REG.step > 1) { REG.step -= 1; REG.err = ''; REG.errAct = null; rerender(); } else goBack(); }
  else if (a === 'regsend' || a === 'regresend') {
    REG.errAct = null; const nm = REG.name.trim();
    if (!online()) REG.err = t('eOffline');
    else if (!/^[\p{L}][\p{L} \-]{1,39}$/u.test(nm)) REG.err = t('eName');
    else if (!validPhone(REG)) REG.err = t('ePhone', PHONE_CC[REG.cc].len);
    else if (findByPhone(REG.cc, REG.phone)) { REG.err = t('eExists'); REG.errAct = ['gologin', t('goLogin')]; }
    else if (!REG.agree) REG.err = t('eAgree');
    else { REG.err = ''; sendCode(REG); REG.step = 2; }
    rerender(REG.step === 2 ? '#reg-code' : null);
  }
  else if (a === 'regverify') { checkCode(REG, () => { REG.step = 3; }); rerender(REG.step === 3 ? '#reg-brand' : '#reg-code'); }
  else if (a === 'regfinish') { createAccount(b.dataset.bike === '1'); if (!APP.auth) rerender(); }
});
/* SOS без входа: экстренный вызов работает, техпомощь требует аккаунта */
const _renderDrawer2 = renderDrawer;
renderDrawer = function () {
  _renderDrawer2();
  if (drawerView === 'sos' && !APP.auth) {
    const tech = dpanel.querySelector('.sosblock.tech');
    if (tech) tech.innerHTML = `<h4>Техническая помощь</h4><p style="color:var(--ink-2)">Запрос механикам и эвакуаторам доступен после входа в аккаунт. Экстренный вызов выше работает без входа.</p>
      <button class="btn primary" data-act="dclose" data-a2="tologin">Войти</button><button class="btn secondary" data-act="dclose" data-a2="tocreate">Создать аккаунт</button>`;
  }
};
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a2]'); if (!b) return;
  setTimeout(() => { if (b.dataset.a2 === 'tologin') { resetAuth(); AUTH.mode = 'phone'; go('s01'); rerender(); } else { resetReg(); go('s02'); } }, 0);
});
/* при смене соединения формы показывают актуальное состояние */
window.addEventListener('online', () => rerender()); window.addEventListener('offline', () => rerender());
Object.assign(window.__frame, { AUTH, REG, DEMO_CODE, PHONE_CC, resetAuth, resetReg });
