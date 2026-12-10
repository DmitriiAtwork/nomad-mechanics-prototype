/* =====================================================================
   Этап 3 · блок SOS, экраны 09–16 на DS 1.0.2.
   09 хаб · 10 экстренные службы · 11–14 мастер (4 шага) · 15 предложения · 16 статус.
   Экстренная помощь (бесплатные госслужбы) и коммерческая техпомощь разделены.
   Без интернета ничего не отправляется и не ставится в очередь; черновик — только локально.
   ===================================================================== */

/* ---------- 1. Экстренные номера (проверено 02.12.2026 по источникам в поле src) ---------- */
const EMERG = {
  KZ: { main: '112', list: [['112', 'unified'], ['101', 'fire'], ['102', 'police'], ['103', 'ambulance'], ['104', 'gas']], src: ['egov.kz', 'https://egov.kz/cms/ru/articles/emergency_situations/emergency_number_112'], ok: true },
  RU: { main: '112', list: [['112', 'unified'], ['101', 'fire'], ['102', 'police'], ['103', 'ambulance'], ['104', 'gas']], src: ['МЧС России', 'https://mchs.gov.ru/deyatelnost/press-centr/novosti/1431843'], ok: true },
  KG: { main: '112', list: [['112', 'unified'], ['101', 'fire'], ['102', 'police'], ['103', 'ambulance']], src: ['ООН / МЧС КР', 'https://kyrgyzstan.un.org/en/node/35934'], ok: true },
  UZ: { main: '112', list: [['112', 'unified'], ['101', 'fire'], ['102', 'police'], ['1173', 'touristPolice'], ['103', 'ambulance'], ['104', 'gas'], ['1050', 'rescue']], src: ['my.gov.uz · Минцифры РУз', 'https://oldmy.gov.uz/ru/life-situations/14'], ok: true },
  TJ: { main: '112', list: [['112', 'unified'], ['101', 'fire'], ['102', 'police'], ['103', 'ambulance']], src: ['Asia-Plus, 2017', 'https://www.asiaplustj.info/en/news/tajikistan/incidents/20170518/239982'], ok: false, note: 'tjNote' },
  MN: { main: '105', list: [['105', 'emergency'], ['101', 'fire'], ['102', 'police'], ['103', 'ambulance'], ['100', 'infectious']], src: ['CRC Mongolia', 'https://crc.gov.mn/list/harilcaa-holboony-jlchilgee/en?show=196'], ok: true, note: 'mnNote' },
  GE: { main: '112', list: [['112', 'unified']], src: ['112.gov.ge', 'https://112.gov.ge/?p=1715'], ok: true, note: 'geNote' },
  XX: { main: '112', list: [['112', 'unified']], src: null, ok: false, note: 'xxNote' },
};
const COUNTRY_NAMES = { XX: { ru: 'Другая страна', en: 'Other country', kk: 'Басқа ел' } };
const cName = (cc) => (PHONE_CC[cc] ? PHONE_CC[cc][APP.lang === 'en' ? 'en' : APP.lang === 'kk' ? 'kk' : 'ru'] : COUNTRY_NAMES.XX[APP.lang] || COUNTRY_NAMES.XX.ru);

/* ---------- 2. Тексты SOS: RU / EN / KZ ---------- */
const ST = {
  ru: {
    sosTitle: 'SOS', hub: 'Экстренная и техническая помощь', life: 'Угроза жизни', lifeLead: 'Травма, ДТП, пожар — звоните в официальные экстренные службы. Бесплатно.',
    callMain: 'Позвонить', allServices: 'Все службы и координаты', tech: 'Техническая помощь', techLead: 'Механик, выезд, эвакуатор, запчасти. Коммерческая услуга: цену называет исполнитель до начала работ.',
    techStart: 'Запросить техпомощь', quick: 'Что случилось', guestNeed: 'Запрос техпомощи доступен после входа. Экстренный вызов выше работает без входа.',
    guestOffline: 'Сейчас нет интернета: вход и регистрация недоступны. Экстренный вызов выше работает через сотовую сеть.', login: 'Войти', create: 'Создать аккаунт',
    offline: 'Нет интернета', offlineLead: 'Звонок в экстренную службу — через сотовую сеть, если она есть. Запрос техпомощи не отправится и не будет поставлен в очередь.',
    noSms: 'SMS и спутниковая связь не реализованы', draftTitle: 'Черновик заявки', draftSaved: (t) => `Сохранён на этом устройстве · ${t} · не отправлен`, cont: 'Продолжить', del: 'Удалить черновик',
    active: 'Активная заявка', openStatus: 'Открыть статус', openOffers: 'Предложения', mechRole: 'Вы в роли MECHANIC. Запрос уйдёт от вашего аккаунта как от заказчика; ваши заявки как механика не изменятся.',
    country: 'Страна', byGps: 'по координатам — проверьте', manual: 'выбрана вручную', coords: 'Координаты для диктовки', demoCoords: 'ДЕМО-координаты', copy: 'Скопировать координаты', copied: 'Координаты скопированы',
    say: 'Что сообщить диспетчеру', say1: 'Что случилось и сколько пострадавших', say2: 'Где вы: координаты, дорога, ориентир', say3: 'Ваше имя и номер телефона', say4: 'Не кладите трубку первым',
    source: 'Источник', checked: 'проверено 02.12.2026', cellNote: 'Голосовой вызов идёт через сотовую сеть. Если покрытия нет совсем, позвонить не получится — приложение не может это обойти.',
    unified: 'Единая служба', fire: 'Пожарные', police: 'Полиция', ambulance: 'Скорая', gas: 'Газовая служба', rescue: 'Спасатели', emergency: 'Служба экстренного реагирования', infectious: 'Инфекционные заболевания', touristPolice: 'Полиция для туристов',
    tjNote: 'Номер 112 утверждён правительством в 2017 году; подтверждения его работы на официальном сайте не найдено. Если 112 не отвечает — 101, 102, 103.',
    mnNote: 'Основной номер — 105. Переход на 112 готовится (постановление правительства № 67 от 05.02.2025), пока звоните по 101–105.',
    geNote: '112 — единый номер: полиция, скорая и пожарные.', xxNote: '112 доступен в большинстве GSM-сетей и часто переадресуется на местную службу. Уточните местные номера.',
    step: (a) => `Шаг ${a} из 4`, s1: 'Место и мотоцикл', s2: 'Неисправность', s3: 'Описание и фото', s4: 'Помощь и отправка', next: 'Далее', back: 'Назад', cancelW: 'Выйти',
    wOffline: 'Нет интернета. Заполнение работает, черновик сохраняется на этом устройстве. Отправить заявку можно только при подключении — автоматически она не уйдёт.',
    loc: 'Где вы', gpsReal: (a) => `Фактическая позиция · ±${a} м`, gpsDemo: 'ДЕМО-координаты: разрешите геолокацию для точной позиции', gpsBtn: 'Уточнить GPS', landmark: 'Ориентир', landmarkPh: 'Трасса, километр, заправка, мост…',
    pinNA: 'Выбор точки на карте — не реализовано', bike: 'Мотоцикл', fromGarage: 'Из гаража', other: 'Другой мотоцикл', emptyGarage: 'В гараже пока нет мотоциклов. Укажите мотоцикл — механик поймёт, что брать с собой.',
    brand: 'Марка', model: 'Модель', year: 'Год', saveGarage: 'Сохранить в гараж', historyNote: 'Механик увидит марку и сервисную историю выбранного мотоцикла.',
    catQ: 'Что случилось?', tagsQ: 'Состояние', desc: 'Описание', descPh: 'Что произошло, какие симптомы, что уже пробовали', photos: 'Фото', photoAdd: 'Добавить фото', photoNote: 'Фото остаются в этой вкладке; в черновик после перезагрузки не сохраняются.', trNA: 'Автоперевод для исполнителя — не реализовано',
    helpQ: 'Какая помощь нужна', radius: 'Запрос получат проверенные исполнители в радиусе 15 км. Точное место — только выбранному исполнителю.', summary: 'Проверка', edit: 'Изменить',
    send: 'Отправить запрос', saveDraft: 'Сохранить черновик', draftOk: 'Черновик сохранён на этом устройстве. Заявка не отправлена.', sentOk: (id) => `Запрос #${id} отправлен (демо): исполнители рядом получат его`,
    eLoc: 'Шаг 1: укажите мотоцикл (марка и модель) или выберите из гаража.', eCat: 'Шаг 2: выберите неисправность.', eDesc: 'Шаг 3: опишите ситуацию (от 10 символов) или выберите состояние.', eHelp: 'Выберите вид помощи.',
    eOfflineSend: 'Нет интернета — запрос не отправлен и не поставлен в очередь. Сохраните черновик и отправьте вручную, когда появится связь.', eAuth: 'Нужно войти в аккаунт.',
    confirmExit: 'Выйти из заявки?', exitSave: 'Сохранить черновик и выйти', exitDel: 'Удалить черновик', exitStay: 'Продолжить заполнение',
    offers: 'Предложения', waiting: 'Ищем исполнителей рядом…', waitingLead: 'Исполнители отвечают сами. Цены и время — от них; сервис не назначает исполнителя автоматически.',
    choose: 'Выбрать', prelim: 'Предварительно', fee: (p) => `+ сбор ${p}`, eta: (m) => `через ${m} мин`, noReq: 'Нет отправленной заявки', toHub: 'К SOS',
    status: 'Статус заявки', executor: 'Исполнитель', write: 'Написать', callNA: 'Звонок исполнителю через платформу — не реализовано', cancelReq: 'Отменить заявку',
    confirmCancel: (id) => `Отменить заявку #${id}?`, cancelLead: 'Исполнители увидят отмену (демо). Отменить можно до начала работ.', yesCancel: 'Отменить заявку', noCancel: 'Не отменять',
    cancelled: 'Заявка отменена', newReq: 'Новая заявка', stale: (t) => `Нет сети: статус мог измениться. Последнее обновление ${t}.`,
    next17: 'Чат — экран 22, смета с версиями — 17, заказ-наряд — 18, подтверждение и демо-оплата — 19, оценка — 20', notOwner: 'Это экран заказчика заявки. Вы не являетесь её заказчиком.',
    test: 'ТЕСТ · действия другой стороны', testLead: 'Имитация ответов тестовых участников. В реальном сервисе эти действия выполняют сами исполнители.', testOffer: (n) => `${n} отправляет предложение`, testDepart: (n) => `${n}: «Выехал»`, testArrive: (n) => `${n}: «На месте»`,
    helpT: { mech_site: 'Механик на место', tow: 'Эвакуация в сервис', parts: 'Доставка запчастей', rider: 'Помощь райдера рядом', consult: 'Консультация онлайн' },
    helpD: { mech_site: 'Диагностика и ремонт на месте', tow: 'Мотоплатформа до сервиса', parts: 'Привезут нужную деталь', rider: 'Бесплатно, по договорённости', consult: 'Видео или чат с механиком' },
    cats: { engine: 'Двигатель', electric: 'Электрика', fuel: 'Топливная система', wheels: 'Колёса и шины', chain: 'Трансмиссия и цепь', crash: 'После падения', nostart: 'Не заводится', supplies: 'Топливо и расходники', other: 'Другое' },
    tags: { cantride: 'Не могу ехать', slow: 'Могу ехать медленно', roadside: 'Стою на обочине', parts: 'Нужны запчасти' },
    steps: { sent: 'Запрос отправлен', offered: 'Есть предложения', accepted: 'Исполнитель выбран', enroute: 'В пути', onsite: 'На месте', estimate: 'Смета', approved: 'Смета согласована', inwork: 'Ремонт', done: 'Работы завершены', paid: 'Оплачено', closed: 'Закрыто' },
  },
  en: {
    sosTitle: 'SOS', hub: 'Emergency and roadside help', life: 'Life threat', lifeLead: 'Injury, crash, fire — call the official emergency services. Free of charge.',
    callMain: 'Call', allServices: 'All services and coordinates', tech: 'Roadside help', techLead: 'Mechanic, call-out, tow truck, parts. A paid service: the provider quotes the price before any work.',
    techStart: 'Request roadside help', quick: 'What happened', guestNeed: 'Roadside help requests need an account. The emergency call above works without logging in.',
    guestOffline: 'No internet right now: log in and sign up are unavailable. The emergency call above works over the cellular network.', login: 'Log in', create: 'Create account',
    offline: 'No internet', offlineLead: 'Emergency calls go through the cellular network, if there is coverage. A roadside help request will not be sent and will not be queued.',
    noSms: 'SMS and satellite messaging are not implemented', draftTitle: 'Request draft', draftSaved: (t) => `Saved on this device · ${t} · not sent`, cont: 'Continue', del: 'Delete draft',
    active: 'Active request', openStatus: 'Open status', openOffers: 'Offers', mechRole: 'You are in MECHANIC mode. The request is sent from your account as the customer; your mechanic jobs are not affected.',
    country: 'Country', byGps: 'by coordinates — please check', manual: 'chosen manually', coords: 'Coordinates to read out', demoCoords: 'DEMO coordinates', copy: 'Copy coordinates', copied: 'Coordinates copied',
    say: 'What to tell the dispatcher', say1: 'What happened and how many are injured', say2: 'Where you are: coordinates, road, landmark', say3: 'Your name and phone number', say4: 'Do not hang up first',
    source: 'Source', checked: 'checked 02.12.2026', cellNote: 'Voice calls use the cellular network. With no coverage at all the call is impossible — the app cannot work around that.',
    unified: 'Single emergency number', fire: 'Fire', police: 'Police', ambulance: 'Ambulance', gas: 'Gas emergency', rescue: 'Rescue', emergency: 'Emergency response', infectious: 'Infectious diseases', touristPolice: 'Tourist police',
    tjNote: '112 was approved by the government in 2017; no official confirmation of its operation was found. If 112 does not answer, call 101, 102, 103.',
    mnNote: 'Main number — 105. The switch to 112 is being prepared (Government Resolution No. 67 of 05.02.2025); for now call 101–105.',
    geNote: '112 is the single number for police, ambulance and fire.', xxNote: '112 works on most GSM networks and is often forwarded to local services. Check the local numbers.',
    step: (a) => `Step ${a} of 4`, s1: 'Location and bike', s2: 'Problem', s3: 'Description and photos', s4: 'Help and send', next: 'Next', back: 'Back', cancelW: 'Exit',
    wOffline: 'No internet. You can fill in the form; the draft is saved on this device. The request can only be sent when online — it will not be sent automatically.',
    loc: 'Where you are', gpsReal: (a) => `Actual position · ±${a} m`, gpsDemo: 'DEMO coordinates: allow location access for an accurate position', gpsBtn: 'Refine GPS', landmark: 'Landmark', landmarkPh: 'Road, km marker, fuel station, bridge…',
    pinNA: 'Picking a point on the map — not implemented', bike: 'Motorcycle', fromGarage: 'From garage', other: 'Another bike', emptyGarage: 'Your garage is empty. Tell us the bike so the mechanic knows what to bring.',
    brand: 'Make', model: 'Model', year: 'Year', saveGarage: 'Save to garage', historyNote: 'The mechanic will see the make and service history of the selected bike.',
    catQ: 'What happened?', tagsQ: 'Condition', desc: 'Description', descPh: 'What happened, symptoms, what you already tried', photos: 'Photos', photoAdd: 'Add photo', photoNote: 'Photos stay in this tab; they are not kept in the draft after reload.', trNA: 'Auto-translation for the provider — not implemented',
    helpQ: 'What help do you need', radius: 'Verified providers within 15 km will get the request. The exact spot is shared only with the chosen provider.', summary: 'Review', edit: 'Edit',
    send: 'Send request', saveDraft: 'Save draft', draftOk: 'Draft saved on this device. The request was not sent.', sentOk: (id) => `Request #${id} sent (demo): nearby providers will receive it`,
    eLoc: 'Step 1: enter the bike (make and model) or pick one from your garage.', eCat: 'Step 2: choose the problem.', eDesc: 'Step 3: describe the situation (10+ characters) or pick a condition.', eHelp: 'Choose the type of help.',
    eOfflineSend: 'No internet — the request was not sent and not queued. Save the draft and send it manually when you are online.', eAuth: 'Please log in.',
    confirmExit: 'Leave the request?', exitSave: 'Save draft and leave', exitDel: 'Delete draft', exitStay: 'Keep filling in',
    offers: 'Offers', waiting: 'Looking for providers nearby…', waitingLead: 'Providers respond themselves. Prices and times come from them; the service does not assign anyone automatically.',
    choose: 'Choose', prelim: 'Preliminary', fee: (p) => `+ ${p} fee`, eta: (m) => `in ${m} min`, noReq: 'No request sent', toHub: 'To SOS',
    status: 'Request status', executor: 'Provider', write: 'Message', callNA: 'Calling the provider through the platform — not implemented', cancelReq: 'Cancel request',
    confirmCancel: (id) => `Cancel request #${id}?`, cancelLead: 'Providers will see the cancellation (demo). You can cancel before work starts.', yesCancel: 'Cancel request', noCancel: 'Keep it',
    cancelled: 'Request cancelled', newReq: 'New request', stale: (t) => `No connection: the status may have changed. Last update ${t}.`,
    next17: 'Chat — screen 22, versioned estimate — 17, work order — 18, confirmation and demo payment — 19, rating — 20', notOwner: 'This is the customer screen of the request. You are not its customer.',
    test: 'TEST · other side’s actions', testLead: 'Simulated replies of test participants. In the real service providers do this themselves.', testOffer: (n) => `${n} sends an offer`, testDepart: (n) => `${n}: “On my way”`, testArrive: (n) => `${n}: “Arrived”`,
    helpT: { mech_site: 'Mechanic on site', tow: 'Tow to a workshop', parts: 'Parts delivery', rider: 'Help from a nearby rider', consult: 'Online consultation' },
    helpD: { mech_site: 'Diagnosis and repair on the spot', tow: 'Moto trailer to a workshop', parts: 'They bring the part', rider: 'Free, by agreement', consult: 'Video or chat with a mechanic' },
    cats: { engine: 'Engine', electric: 'Electrics', fuel: 'Fuel system', wheels: 'Wheels and tyres', chain: 'Drivetrain and chain', crash: 'After a fall', nostart: 'Will not start', supplies: 'Fuel and consumables', other: 'Other' },
    tags: { cantride: 'Cannot ride', slow: 'Can ride slowly', roadside: 'Stopped at the roadside', parts: 'Need parts' },
    steps: { sent: 'Request sent', offered: 'Offers received', accepted: 'Provider chosen', enroute: 'On the way', onsite: 'On site', estimate: 'Estimate', approved: 'Estimate approved', inwork: 'Repair', done: 'Work done', paid: 'Paid', closed: 'Closed' },
  },
  kk: {
    sosTitle: 'SOS', hub: 'Шұғыл және техникалық көмек', life: 'Өмірге қауіп', lifeLead: 'Жарақат, жол апаты, өрт — ресми шұғыл қызметтерге қоңырау шалыңыз. Тегін.',
    callMain: 'Қоңырау шалу', allServices: 'Барлық қызметтер және координаттар', tech: 'Техникалық көмек', techLead: 'Механик, шығу, эвакуатор, бөлшектер. Ақылы қызмет: бағаны жұмыс басталғанға дейін орындаушы айтады.',
    techStart: 'Техникалық көмек сұрау', quick: 'Не болды', guestNeed: 'Техникалық көмек сұрауы кіргеннен кейін қолжетімді. Жоғарыдағы шұғыл қоңырау кірусіз жұмыс істейді.',
    guestOffline: 'Қазір интернет жоқ: кіру және тіркелу қолжетімсіз. Жоғарыдағы шұғыл қоңырау ұялы желі арқылы жұмыс істейді.', login: 'Кіру', create: 'Аккаунт ашу',
    offline: 'Интернет жоқ', offlineLead: 'Шұғыл қызметке қоңырау — ұялы желі арқылы, егер қамту болса. Техникалық көмек сұрауы жіберілмейді және кезекке қойылмайды.',
    noSms: 'SMS және спутниктік байланыс іске асырылмаған', draftTitle: 'Өтінім жобасы', draftSaved: (t) => `Осы құрылғыда сақталды · ${t} · жіберілмеген`, cont: 'Жалғастыру', del: 'Жобаны жою',
    active: 'Белсенді өтінім', openStatus: 'Күйін ашу', openOffers: 'Ұсыныстар', mechRole: 'Сіз MECHANIC рөліндесіз. Сұрау сіздің аккаунтыңыздан тапсырыс беруші ретінде жіберіледі; механик ретіндегі тапсырыстарыңыз өзгермейді.',
    country: 'Ел', byGps: 'координаттар бойынша — тексеріңіз', manual: 'қолмен таңдалды', coords: 'Диспетчерге айтатын координаттар', demoCoords: 'ДЕМО координаттар', copy: 'Координаттарды көшіру', copied: 'Координаттар көшірілді',
    say: 'Диспетчерге не айту керек', say1: 'Не болды және қанша адам зардап шекті', say2: 'Қай жердесіз: координаттар, жол, бағдар', say3: 'Атыңыз және телефон нөміріңіз', say4: 'Бірінші болып тұтқаны қоймаңыз',
    source: 'Дереккөз', checked: '02.12.2026 тексерілді', cellNote: 'Дауыстық қоңырау ұялы желі арқылы жүреді. Қамту мүлде болмаса, қоңырау шалу мүмкін емес — қосымша мұны айналып өте алмайды.',
    unified: 'Бірыңғай қызмет', fire: 'Өрт сөндірушілер', police: 'Полиция', ambulance: 'Жедел жәрдем', gas: 'Газ қызметі', rescue: 'Құтқарушылар', emergency: 'Шұғыл ден қою қызметі', infectious: 'Жұқпалы аурулар', touristPolice: 'Туристерге арналған полиция',
    tjNote: '112 нөмірін үкімет 2017 жылы бекіткен; оның жұмысын растайтын ресми дерек табылмады. 112 жауап бермесе — 101, 102, 103.',
    mnNote: 'Негізгі нөмір — 105. 112-ге көшу дайындалуда (үкіметтің 05.02.2025 № 67 қаулысы), әзірге 101–105 нөмірлеріне қоңырау шалыңыз.',
    geNote: '112 — полиция, жедел жәрдем және өрт сөндірушілердің бірыңғай нөмірі.', xxNote: '112 көптеген GSM желілерінде жұмыс істейді және жергілікті қызметке жиі бағытталады. Жергілікті нөмірлерді нақтылаңыз.',
    step: (a) => `4 қадамның ${a}-қадамы`, s1: 'Орын және мотоцикл', s2: 'Ақау', s3: 'Сипаттама және фото', s4: 'Көмек және жіберу', next: 'Әрі қарай', back: 'Артқа', cancelW: 'Шығу',
    wOffline: 'Интернет жоқ. Толтыруға болады, жоба осы құрылғыда сақталады. Өтінімді тек байланыс болғанда жіберуге болады — ол автоматты түрде жіберілмейді.',
    loc: 'Қай жердесіз', gpsReal: (a) => `Нақты орын · ±${a} м`, gpsDemo: 'ДЕМО координаттар: нақты орын үшін геолокацияға рұқсат беріңіз', gpsBtn: 'GPS нақтылау', landmark: 'Бағдар', landmarkPh: 'Жол, километр, жанармай бекеті, көпір…',
    pinNA: 'Картадан нүкте таңдау — іске асырылмаған', bike: 'Мотоцикл', fromGarage: 'Гараждан', other: 'Басқа мотоцикл', emptyGarage: 'Гаражда әзірге мотоцикл жоқ. Мотоциклді көрсетіңіз — механик не алатынын білсін.',
    brand: 'Маркасы', model: 'Моделі', year: 'Жылы', saveGarage: 'Гаражға сақтау', historyNote: 'Механик таңдалған мотоциклдің маркасы мен сервис тарихын көреді.',
    catQ: 'Не болды?', tagsQ: 'Жағдайы', desc: 'Сипаттама', descPh: 'Не болды, белгілері, не істеп көрдіңіз', photos: 'Фото', photoAdd: 'Фото қосу', photoNote: 'Фото осы қойындыда қалады; қайта жүктегеннен кейін жобада сақталмайды.', trNA: 'Орындаушыға автоаударма — іске асырылмаған',
    helpQ: 'Қандай көмек керек', radius: 'Сұрауды 15 км радиустағы тексерілген орындаушылар алады. Нақты орын тек таңдалған орындаушыға беріледі.', summary: 'Тексеру', edit: 'Өзгерту',
    send: 'Сұрау жіберу', saveDraft: 'Жобаны сақтау', draftOk: 'Жоба осы құрылғыда сақталды. Өтінім жіберілмеді.', sentOk: (id) => `#${id} сұрауы жіберілді (демо): жақын орындаушылар оны алады`,
    eLoc: '1-қадам: мотоциклді (маркасы мен моделі) көрсетіңіз немесе гараждан таңдаңыз.', eCat: '2-қадам: ақауды таңдаңыз.', eDesc: '3-қадам: жағдайды сипаттаңыз (10 таңбадан) немесе жағдайын таңдаңыз.', eHelp: 'Көмек түрін таңдаңыз.',
    eOfflineSend: 'Интернет жоқ — сұрау жіберілмеді және кезекке қойылмады. Жобаны сақтап, байланыс болғанда қолмен жіберіңіз.', eAuth: 'Аккаунтқа кіру қажет.',
    confirmExit: 'Өтінімнен шығасыз ба?', exitSave: 'Жобаны сақтап шығу', exitDel: 'Жобаны жою', exitStay: 'Толтыруды жалғастыру',
    offers: 'Ұсыныстар', waiting: 'Жақын орындаушыларды іздеп жатырмыз…', waitingLead: 'Орындаушылар өздері жауап береді. Баға мен уақытты олар айтады; сервис орындаушыны автоматты тағайындамайды.',
    choose: 'Таңдау', prelim: 'Алдын ала', fee: (p) => `+ ${p} алым`, eta: (m) => `${m} мин кейін`, noReq: 'Жіберілген өтінім жоқ', toHub: 'SOS-қа',
    status: 'Өтінім күйі', executor: 'Орындаушы', write: 'Жазу', callNA: 'Платформа арқылы орындаушыға қоңырау — іске асырылмаған', cancelReq: 'Өтінімнен бас тарту',
    confirmCancel: (id) => `#${id} өтінімінен бас тартасыз ба?`, cancelLead: 'Орындаушылар бас тартуды көреді (демо). Жұмыс басталғанға дейін бас тартуға болады.', yesCancel: 'Бас тарту', noCancel: 'Бас тартпау',
    cancelled: 'Өтінімнен бас тартылды', newReq: 'Жаңа өтінім', stale: (t) => `Байланыс жоқ: күйі өзгеруі мүмкін. Соңғы жаңарту ${t}.`,
    next17: 'Чат — 22-экран, смета — 17, жұмыс наряды — 18, растау және демо-төлем — 19, бағалау — 20', notOwner: 'Бұл өтінім берушінің экраны. Сіз бұл өтінімнің берушісі емессіз.',
    test: 'ТЕСТ · екінші тараптың әрекеттері', testLead: 'Тест қатысушыларының жауаптарын имитациялау. Нақты сервисте мұны орындаушылар өздері жасайды.', testOffer: (n) => `${n} ұсыныс жібереді`, testDepart: (n) => `${n}: «Шықтым»`, testArrive: (n) => `${n}: «Келдім»`,
    helpT: { mech_site: 'Механик орнына', tow: 'Сервиске эвакуация', parts: 'Бөлшек жеткізу', rider: 'Жақын райдердің көмегі', consult: 'Онлайн кеңес' },
    helpD: { mech_site: 'Орнында диагностика және жөндеу', tow: 'Мотоплатформамен сервиске', parts: 'Қажетті бөлшекті әкеледі', rider: 'Тегін, келісім бойынша', consult: 'Механикпен бейне немесе чат' },
    cats: { engine: 'Қозғалтқыш', electric: 'Электрика', fuel: 'Отын жүйесі', wheels: 'Дөңгелектер мен шиналар', chain: 'Трансмиссия және шынжыр', crash: 'Құлағаннан кейін', nostart: 'От алмайды', supplies: 'Жанармай және шығын материалдары', other: 'Басқа' },
    tags: { cantride: 'Жүре алмаймын', slow: 'Баяу жүре аламын', roadside: 'Жол жиегінде тұрмын', parts: 'Бөлшек керек' },
    steps: { sent: 'Сұрау жіберілді', offered: 'Ұсыныстар бар', accepted: 'Орындаушы таңдалды', enroute: 'Жолда', onsite: 'Орнында', estimate: 'Смета', approved: 'Смета келісілді', inwork: 'Жөндеу', done: 'Жұмыс аяқталды', paid: 'Төленді', closed: 'Жабылды' },
  },
};
const sx = (k, ...a) => { const L = ST[APP.lang] || ST.ru; let v = L[k]; if (v === undefined) v = ST.ru[k]; return typeof v === 'function' ? v(...a) : v; };
const sxo = (k, sub) => ((ST[APP.lang] || ST.ru)[k] || ST.ru[k])[sub] || ST.ru[k][sub];
/* главный экран DS использует COUNTRIES (панели GPS и М6) — приводим к проверенным номерам */
Object.entries(EMERG).forEach(([k, v]) => { if (COUNTRIES[k]) { COUNTRIES[k].main = v.main; COUNTRIES[k].more = v.list.filter(([n]) => n !== v.main).map(([n, s]) => [n, ST.ru[s]]); } });
const CATS_SOS = ['engine', 'electric', 'fuel', 'wheels', 'chain', 'crash', 'nostart', 'supplies', 'other'];
const HELP = ['mech_site', 'tow', 'parts', 'rider', 'consult'];
const TAGS = ['cantride', 'slow', 'roadside', 'parts'];

/* ---------- 3. Черновик: только локально, без автоматической отправки ---------- */
const blankDraft = () => ({ landmark: '', bikeIdx: null, bike: { brand: '', model: '', year: '' }, saveBike: true, cat: '', tags: [], desc: '', help: '', photos: [], updatedAt: null });
let DRAFT = blankDraft();
const dkey = () => `nm_sos_draft_${APP.user}`;
const hasDraftData = (d = DRAFT) => !!(d.cat || d.desc.trim() || d.tags.length || d.help || d.landmark.trim() || d.bike.model.trim() || d.bikeIdx !== null);
function persistDraft() {
  DRAFT.updatedAt = new Date().toISOString();
  try { localStorage.setItem(dkey(), JSON.stringify({ ...DRAFT, photos: [] })); } catch (e) { /* хранилище может быть недоступно — черновик остаётся в памяти */ }
}
function loadDraft() {
  DRAFT = blankDraft();
  try { const v = JSON.parse(localStorage.getItem(dkey()) || 'null'); if (v) DRAFT = { ...blankDraft(), ...v, photos: [] }; } catch (e) { /* нет сохранённого черновика */ }
}
function deleteDraft() { DRAFT.photos.forEach((p) => URL.revokeObjectURL(p.url)); DRAFT = blankDraft(); try { localStorage.removeItem(dkey()); } catch (e) { /* ничего */ } }
loadDraft();
const hhmm = (iso) => (iso ? new Date(iso).toLocaleTimeString(APP.lang === 'en' ? 'en-GB' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }) : '—');
const activeReq = () => !ORDER.cancelled && ORDER.status !== 'draft' && ORDER.status !== 'closed';
const myReq = () => activeReq() && ORDER.requester === APP.user;

/* ---------- 4. Общие элементы ---------- */
let SOS_ERR = '', SOS_MODAL = null, SOS_TEST_OPEN = false;
const sosHead = (title, sub, route, opts = {}) => `<header class="phead">${opts.noBack ? '<span style="width:6px"></span>' : `<button class="ibtn" data-s="${opts.back || 'back'}" aria-label="${sx('back')}">${svg('ArrowLeft')}</button>`}
  <div class="ttl"><h2>${esc(title)}</h2><span class="pn">${esc(sub)}</span></div>
  ${opts.exit ? `<button class="sxexit" data-s="exit">${sx('cancelW')}</button>` : ''}${route === 's09' ? '' : '<button class="sosbtn" data-act="sos" aria-label="SOS">SOS</button>'}</header>`;
const netBox = (txt) => (online() ? '' : `<div class="aerr off" role="status">${svg('WifiOff', 18)}<div><b>${sx('offline')}.</b> ${esc(txt)}</div></div>`);
const errLine = () => (SOS_ERR ? `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(SOS_ERR)}</div></div>` : '');
const wizSteps = (n) => `<ol class="asteps sx4">${[sx('s1'), sx('s2'), sx('s3'), sx('s4')].map((l, i) => `<li class="${i + 1 < n ? 'done' : i + 1 === n ? 'cur' : ''}"><i>${i + 1 < n ? svg('Check', 12) : i + 1}</i><span>${l}</span></li>`).join('')}</ol>`;
const modal = () => (SOS_MODAL ? `<div class="sxmodal" role="dialog" aria-modal="true"><div class="sxcard">${SOS_MODAL}</div></div>` : '');
const gpsLine = () => (S.gps.mode === 'real' ? sx('gpsReal', S.gps.acc) : sx('gpsDemo'));
const cc = () => (EMERG[countryCode()] ? countryCode() : 'XX');
function bikeOf(d = DRAFT) { const g = me().garage || []; if (d.bikeIdx !== null && g[d.bikeIdx]) return g[d.bikeIdx]; return d.bike.brand || d.bike.model ? { ...d.bike, year: d.bike.year ? +d.bike.year : null } : null; }
const bikeStr = (b) => (b ? `${b.brand} ${b.model}${b.year ? ` · ${b.year}` : ''}` : '—');

/* ---------- 09 · SOS ---------- */
function render09() {
  const C = EMERG[cc()], on = online(), d = DRAFT;
  const role = APP.auth ? (S.role === 'mechanic' ? 'MECHANIC' : 'RIDER') : (APP.lang === 'en' ? 'GUEST' : APP.lang === 'kk' ? 'ҚОНАҚ' : 'ГОСТЬ');
  let tech = '';
  if (!APP.auth) tech = `<p class="sxlead">${on ? sx('guestNeed') : sx('guestOffline')}</p>${on ? `<button class="btn primary" data-s="login">${sx('login')}</button><button class="btn secondary" data-s="create">${sx('create')}</button>` : ''}`;
  else if (myReq()) tech = `<div class="sxactive"><span class="eyebrow">${sx('active')} · #${ORDER.sos}</span><b>${esc((ORDER.services || []).filter((x) => !x.cancelled).map((x) => `${xto('svc', x.kind)}: ${xto('st', x.status)}`).join(' · ') || sxo('steps', ORDER.status))}</b><small>${esc(sxo('cats', (ORDER.req || {}).cat) || '')} · ${xt('demoBadge')}</small></div>
      <button class="btn primary" data-s="go" data-v="${sosRoute()}">${sosRoute() === 's15' ? sx('openOffers') : sx('openStatus')}</button>`;
  else {
    tech = `${S.role === 'mechanic' ? `<div class="note">${svg('Info', 14)}${sx('mechRole')}</div>` : ''}
      ${hasDraftData() ? `<div class="sxdraft"><span class="eyebrow">${sx('draftTitle')}</span><b>${esc(sxo('cats', d.cat) || '—')}</b><small>${esc(sx('draftSaved', hhmm(d.updatedAt)))}</small>
        <div class="sxrow"><button class="btn primary" data-s="go" data-v="s11">${sx('cont')}</button><button class="btn secondary" data-s="deldraft">${sx('del')}</button></div></div>`
        : `<button class="btn primary" data-s="start">${svg('Wrench', 18)}${sx('techStart')}</button>`}
      <span class="eyebrow">${sx('quick')}</span><div class="sxchips">${CATS_SOS.filter((c) => c !== 'other').map((c) => `<button class="sxchip ${d.cat === c ? 'on' : ''}" data-s="quickcat" data-v="${c}">${esc(sxo('cats', c))}</button>`).join('')}</div>
      ${on ? '' : `<div class="note">${svg('WifiOff', 14)}${sx('offlineLead')}</div>`}`;
  }
  return sosHead(sx('sosTitle'), `ЭКРАН 09 · ${role} · ${on ? 'ONLINE' : 'OFFLINE'}`, 's09', { back: 'back' }) + `<div class="pbody aform">
    <div class="alangrow"><span class="eyebrow">${svg('Globe', 14)}${APP.lang === 'en' ? 'Language' : APP.lang === 'kk' ? 'Тіл' : 'Язык'}</span>${langSeg()}</div>
    <section class="sosblock emg" aria-label="${sx('life')}">
      <div class="sxtop"><h4>${sx('life')}</h4>${countrySel()}</div>
      <p>${sx('lifeLead')}</p>
      ${C.ok ? '' : `<div class="sxwarn">${svg('CircleAlert', 16)}${xt('unconfirmed')}</div>`}
      <a class="callmain ${C.ok ? '' : 'unconf'}" href="tel:${C.main}" data-call="${C.main}"><span>${sx('callMain')} · ${esc(sx(C.list.find((x) => x[0] === C.main)[1]))}</span><b>${C.main}</b></a>
      ${C.note ? `<p class="sxnote">${esc(sx(C.note))}</p>` : ''}
      <button class="btn sxwhite" data-s="go" data-v="s10">${sx('allServices')}</button>
      <p class="sxsmall">${sx('cellNote')}</p>
    </section>
    <section class="sosblock tech" aria-label="${sx('tech')}"><h4>${sx('tech')}</h4><p class="sxlead">${sx('techLead')}</p>${tech}
      <div class="note">${svg('MessageSquareOff', 14)}${sx('noSms')}</div></section>
  </div>`;
}
function countrySel() {
  return `<select data-s="country" aria-label="${sx('country')}">${Object.keys(EMERG).map((k) => `<option value="${k}" ${k === cc() ? 'selected' : ''}>${esc(cName(k))}</option>`).join('')}</select>`;
}

/* ---------- 10 · Экстренные службы ---------- */
function render10() {
  const k = cc(), C = EMERG[k];
  return sosHead(sx('life'), `ЭКРАН 10 · ${esc(cName(k)).toUpperCase()} · ${k}`, 's10', { back: 'back' }) + `<div class="pbody aform">
    <div class="afield"><label>${sx('country')} · ${S.country ? sx('manual') : sx('byGps')}</label>${countrySel()}</div>
    ${C.ok ? '' : `<div class="aerr" role="alert">${svg('CircleAlert', 18)}<div>${esc(xt('unconfirmedList'))}</div></div>`}
    <div class="sxnums">${C.list.map(([n, s]) => `<a class="sxnum ${n === C.main ? 'main' : ''} ${C.ok ? '' : 'unconf'}" href="tel:${n}" data-call="${n}"><b>${n}</b><span>${esc(sx(s))}${C.ok ? '' : `<small class="sxunc">${APP.lang === 'en' ? 'not confirmed' : APP.lang === 'kk' ? 'расталмаған' : 'не подтверждён'}</small>`}</span>${svg('PhoneCall', 18)}</a>`).join('')}</div>
    ${C.note ? `<div class="pstat">${svg('Info', 18)}<div>${esc(sx(C.note))}</div></div>` : ''}
    <div class="pcard"><span class="eyebrow">${sx('coords')}</span>${S.gps.mode === 'real' ? `<b class="sxcoord">${fmtLL(here())}</b><small class="sxmuted">${sx('gpsReal', S.gps.acc)}</small>
      <button class="btn secondary" data-s="copy">${sx('copy')}</button>` : `<div class="sxwarn dark">${svg('CircleAlert', 16)}${esc(xt('notYourLoc'))}</div><b class="sxcoord demo">${fmtLL(here())}</b><small class="sxmuted">${xt('demoCoords')}</small>
      <button class="btn primary" data-act="gpsinfo">${svg('LocateFixed', 18)}${xt('locate')}</button>`}</div>
    <div class="pcard"><span class="eyebrow">${sx('say')}</span><ol class="sxsay"><li>${sx('say1')}</li><li>${sx('say2')}</li><li>${sx('say3')}</li><li>${sx('say4')}</li></ol></div>
    <div class="note">${svg('Info', 14)}${sx('cellNote')}</div>
    <div class="note">${svg('ShieldCheck', 14)}${C.src ? `${sx('source')}: <a href="${C.src[1]}" target="_blank" rel="noopener">${esc(C.src[0])}</a> · ${sx('checked')}` : sx('xxNote')}</div>
    <button class="btn secondary" data-s="go" data-v="s09">${svg('ArrowLeft', 18)}SOS</button>
  </div>`;
}

/* ---------- 11–14 · мастер ---------- */
function wizardGuard(n) {
  if (!APP.auth) return null;                                   // доступ закрывает каркас
  if (activeReq() && ORDER.requester === APP.user) return `<div class="pstat">${svg('Info', 18)}<div><b>${sx('active')} #${ORDER.sos}.</b> ${esc(sxo('steps', ORDER.status))}</div></div><button class="btn primary" data-s="go" data-v="${sosRoute()}">${sx('openStatus')}</button>`;
  return null;
}
function wiz(n, title, body, nextLabel) {
  const blocked = wizardGuard(n);
  return sosHead(sx(`s${n}`), `ЭКРАН ${String(10 + n).padStart(2, '0')} · ${sx('step', n).toUpperCase()}`, `s${10 + n}`, { back: 'prev', exit: true }) + `<div class="pbody aform">
    ${wizSteps(n)}${blocked || `${netBox(sx('wOffline'))}${body}${errLine()}
    ${nextLabel ? `<button class="btn primary" data-s="next" data-v="${n}">${nextLabel}</button>` : ''}`}</div>${modal()}`;
}
function render11() {
  const g = me().garage || [], d = DRAFT, b = d.bike;
  const bikes = g.length ? `<div class="sxopts">${g.map((x, i) => `<button class="sxopt ${d.bikeIdx === i ? 'on' : ''}" data-s="bike" data-v="${i}" aria-pressed="${d.bikeIdx === i}"><span class="r"></span><span><b>${esc(x.brand)} ${esc(x.model)}</b><small>${x.year || ''}${x.km ? ` · ${x.km.toLocaleString('ru-RU').replace(/\s/g, ' ')} ${APP.lang === 'en' ? 'km' : 'км'}` : ''}</small></span></button>`).join('')}
      <button class="sxopt ${d.bikeIdx === -1 ? 'on' : ''}" data-s="bike" data-v="-1" aria-pressed="${d.bikeIdx === -1}"><span class="r"></span><span><b>${sx('other')}</b></span></button></div>` : `<div class="pstat">${svg('Bike', 18)}<div>${sx('emptyGarage')}</div></div>`;
  const manual = !g.length || d.bikeIdx === -1;
  return wiz(1, sx('s1'), `<div class="pcard"><span class="eyebrow">${sx('loc')}</span>${S.gps.mode === 'real' ? `<b class="sxcoord">${fmtLL(here())}</b><small class="sxmuted">${esc(gpsLine())}</small>` : `<div class="sxwarn dark">${svg('CircleAlert', 16)}${xt('demoCoords')}</div><b class="sxcoord demo">${fmtLL(here())}</b><small class="sxmuted">${esc(xt('eLandmark'))}</small>`}
      <button class="btn secondary" data-act="gpsinfo">${svg('LocateFixed', 18)}${sx('gpsBtn')}</button><small class="sxmuted">${sx('pinNA')}</small></div>
    <div class="afield"><label for="sx-landmark">${sx('landmark')}</label><input id="sx-landmark" data-sf="landmark" maxlength="120" value="${esc(d.landmark)}" placeholder="${sx('landmarkPh')}"></div>
    <span class="eyebrow">${sx('bike')}${g.length ? ` · ${sx('fromGarage')}` : ''}</span>${bikes}
    ${manual ? `<div class="afield"><label for="sx-brand">${sx('brand')}</label><select id="sx-brand" data-sf="bike.brand"><option value="">—</option>${BRANDS.map((x) => `<option ${b.brand === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="arow2"><div class="afield"><label for="sx-model">${sx('model')}</label><input id="sx-model" data-sf="bike.model" maxlength="40" value="${esc(b.model)}"></div><div class="afield"><label for="sx-year">${sx('year')}</label><input id="sx-year" data-sf="bike.year" inputmode="numeric" maxlength="4" value="${esc(b.year)}"></div></div>
      <label class="acheck"><input type="checkbox" data-sf="saveBike" ${d.saveBike ? 'checked' : ''}><span>${sx('saveGarage')}</span></label>` : `<div class="note">${svg('Info', 14)}${sx('historyNote')}</div>`}`, sx('next'));
}
function render12() {
  return wiz(2, sx('s2'), `<span class="eyebrow">${sx('catQ')}</span><div class="sxgrid">${CATS_SOS.map((c) => `<button class="sxcat ${DRAFT.cat === c ? 'on' : ''}" data-s="cat" data-v="${c}" aria-pressed="${DRAFT.cat === c}">${esc(sxo('cats', c))}</button>`).join('')}</div>`, sx('next'));
}
function render13() {
  const d = DRAFT;
  return wiz(3, sx('s3'), `<span class="eyebrow">${sx('tagsQ')}</span><div class="sxchips">${TAGS.map((t) => `<button class="sxchip ${d.tags.includes(t) ? 'on' : ''}" data-s="tag" data-v="${t}" aria-pressed="${d.tags.includes(t)}">${esc(sxo('tags', t))}</button>`).join('')}</div>
    <div class="afield"><label for="sx-desc">${sx('desc')}</label><textarea id="sx-desc" data-sf="desc" maxlength="500" rows="4" placeholder="${sx('descPh')}">${esc(d.desc)}</textarea><small class="sxmuted">${d.desc.length}/500 · ${sx('trNA')}</small></div>
    <span class="eyebrow">${sx('photos')} · ${d.photos.length}/6</span>
    <div class="sxphotos">${d.photos.map((p, i) => `<span class="sxph"><img src="${p.url}" alt="${esc(p.name)}"><button data-s="delphoto" data-v="${i}" aria-label="Удалить фото">${svg('X', 14)}</button></span>`).join('')}
      ${d.photos.length < 6 ? `<label class="sxadd">${svg('Plus', 20)}<span>${sx('photoAdd')}</span><input type="file" accept="image/*" multiple data-sf="photos" hidden></label>` : ''}</div>
    <div class="note">${svg('Info', 14)}${sx('photoNote')}</div>`, sx('next'));
}
function render14() {
  const d = DRAFT, b = bikeOf();
  const rows = [[1, sx('s1'), `${fmtLL(here())}${d.landmark ? ` · ${d.landmark}` : ''} · ${bikeStr(b)}`], [2, sx('s2'), sxo('cats', d.cat) || '—'], [3, sx('s3'), [d.tags.map((t) => sxo('tags', t)).join(', '), d.desc.trim(), d.photos.length ? `${sx('photos')}: ${d.photos.length}` : ''].filter(Boolean).join(' · ') || '—']];
  return wiz(4, sx('s4'), `<span class="eyebrow">${sx('helpQ')}</span><div class="sxopts">${HELP.map((h) => `<button class="sxopt ${d.help === h ? 'on' : ''}" data-s="help" data-v="${h}" aria-pressed="${d.help === h}"><span class="r"></span><span><b>${esc(sxo('helpT', h))}</b><small>${esc(sxo('helpD', h))}</small></span></button>`).join('')}</div>
    <div class="note">${svg('ShieldCheck', 14)}${sx('radius')}</div>
    <span class="eyebrow">${sx('summary')}</span><div class="golist">${rows.map(([n, l, v]) => `<button class="go" data-s="go" data-v="s${10 + n}"><span class="nb">${n}</span><span><b>${esc(l)}</b><small>${esc(v)}</small></span><span class="lk">${sx('edit')}</span></button>`).join('')}</div>
    ${online() ? `<button class="btn primary" data-s="send">${svg('Send', 18)}${sx('send')}</button>` : `<button class="btn primary" disabled>${svg('WifiOff', 18)}${sx('send')}</button>`}
    <button class="btn secondary" data-s="savedraft">${sx('saveDraft')}</button>`, '');
}

/* ---------- 15 · Предложения ---------- */
function offerCard(o, canChoose) {
  const u = USERS[o.by], c = calcOrder([{ kind: 'work', price: o.price }]);
  return `<div class="sxoffer"><div class="sxoh"><span class="avatar" style="width:44px;height:44px">${esc(u.ini)}</span><div><b>${esc(u.name)}</b><small>${esc(sxo('helpT', o.type))}${u.pro ? ' · Mechanic Pro' : ''} · ★ 4.8 (демо)</small></div></div>
    <div class="calc"><span>${sx('prelim')}</span><span>${tg(o.price)}</span><span>${sx('fee', pct(RATES.riderFee))}</span><span>${tg(c.fee)}</span><span class="tot">ETA</span><span class="tot">${sx('eta', o.eta)}</span></div>
    ${o.note ? `<p class="sxlead" style="margin:0">«${esc(o.note)}»</p>` : ''}
    ${canChoose ? `<button class="btn primary" data-s="accept" data-v="${o.by}" ${online() ? '' : 'disabled'}>${sx('choose')}</button>` : ''}</div>`;
}
const TESTERS = () => Object.values(USERS).filter((u) => u.test);
function testTools(kind) {
  let btns = '';
  if (kind === 'offer') btns = TESTERS().map((u) => { const r = canDo('offer', u.id); return `<button data-s="testoffer" data-v="${u.id}" ${r.ok ? '' : 'disabled'}><span>${esc(sx('testOffer', u.name))}<small>${r.ok ? 'доступно' : esc(r.why)}</small></span></button>`; }).join('');
  else if (ORDER.executor) { const n = uname(ORDER.executor); btns = [['depart', sx('testDepart', n)], ['arrive', sx('testArrive', n)]].map(([k, l]) => { const r = canDo(k, ORDER.executor); return `<button data-s="testact" data-v="${k}" ${r.ok ? '' : 'disabled'}><span>${esc(l)}<small>${r.ok ? 'доступно' : esc(r.why)}</small></span></button>`; }).join(''); }
  return btns ? `<details class="sxtest" ${SOS_TEST_OPEN ? 'open' : ''}><summary>${svg('Users', 14)}${sx('test')}</summary><div class="note">${sx('testLead')}</div><div class="oact">${btns}</div></details>` : '';
}
function ownerGate(route) {
  if (!activeReq() && !ORDER.cancelled && !(ORDER.status === 'closed' && ORDER.requester === APP.user)) return `<div class="pstat">${svg('Info', 18)}<div>${sx('noReq')}</div></div><button class="btn primary" data-s="go" data-v="s09">${sx('toHub')}</button>`;
  if (ORDER.requester !== APP.user) return `<div class="pstat">${svg('Lock', 18)}<div>${sx('notOwner')} #${ORDER.sos}</div></div><button class="btn secondary" data-s="go" data-v="s09">${sx('toHub')}</button>${testTools(route === 's15' ? 'offer' : 'exec')}`;
  return null;
}
function render15() {
  const g = ownerGate('s15');
  const body = g || (ORDER.cancelled ? `<div class="pstat">${svg('X', 18)}<div><b>${sx('cancelled')}</b> · #${ORDER.sos}</div></div><button class="btn primary" data-s="newreq">${sx('newReq')}</button>`
    : ORDER.status !== 'sent' && ORDER.status !== 'offered' ? `<div class="pstat">${svg('CircleCheck', 18)}<div>${esc(sxo('steps', ORDER.status))}</div></div><button class="btn primary" data-s="go" data-v="s16">${sx('openStatus')}</button>`
      : `${online() ? '' : `<div class="aerr off">${svg('WifiOff', 18)}<div>${esc(sx('stale', hhmm(ORDER.updatedAt)))}</div></div>`}
      <div class="pstat">${svg('Hourglass', 18)}<div><b>${ORDER.offers.length ? `${sx('offers')}: ${ORDER.offers.length}` : sx('waiting')}</b> ${sx('waitingLead')}</div></div>
      ${ORDER.offers.map((o) => offerCard(o, true)).join('')}
      <button class="btn secondary" data-s="askcancel">${sx('cancelReq')}</button>${testTools('offer')}`);
  return sosHead(sx('offers'), `ЭКРАН 15 · #${ORDER.sos}`, 's15', { back: 'back' }) + `<div class="pbody aform">${body}</div>${modal()}`;
}

/* ---------- 16 · Статус ---------- */
function render16() {
  const g = ownerGate('s16');
  let body = g;
  if (!g) {
    if (ORDER.cancelled) body = `<div class="pstat">${svg('X', 18)}<div><b>${sx('cancelled')}</b> · #${ORDER.sos}</div></div><button class="btn primary" data-s="newreq">${sx('newReq')}</button>`;
    else if (!ORDER.executor) body = `<div class="pstat">${svg('Hourglass', 18)}<div>${esc(sxo('steps', ORDER.status))}</div></div><button class="btn primary" data-s="go" data-v="s15">${sx('openOffers')}</button>`;
    else {
      const o = ORDER.accepted || ORDER.offers[0], u = USERS[ORDER.executor];
      const order = ['sent', 'offered', 'accepted', 'enroute', 'onsite', 'estimate', 'approved', 'inwork', 'done', 'paid', 'closed'];
      const idx = order.indexOf(ORDER.status);
      body = `${online() ? '' : `<div class="aerr off">${svg('WifiOff', 18)}<div>${esc(sx('stale', hhmm(ORDER.updatedAt)))}</div></div>`}
        <div class="sxoffer"><div class="sxoh"><span class="avatar" style="width:44px;height:44px">${esc(u.ini)}</span><div><span class="eyebrow">${sx('executor')}</span><b>${esc(u.name)}</b><small>${esc(sxo('helpT', o.type))} · ${tg(o.price)} · ${sx('eta', o.eta)}</small></div></div>
          <div class="sxrow"><button class="btn secondary" data-s="go" data-v="s22">${svg('MessageCircle', 18)}${sx('write')}</button></div><small class="sxmuted">${sx('callNA')}</small></div>
        <div class="otl">${order.slice(0, 8).map((k, i) => `<div class="s ${i < idx ? 'done' : i === idx ? 'cur' : ''}"><i></i><span>${esc(sxo('steps', k))}</span><small>${i === idx ? hhmm(ORDER.updatedAt) : ''}</small></div>`).join('')}</div>
        <div class="note">${svg('Info', 14)}${sx('next17')}</div>
        ${['accepted', 'enroute', 'onsite', 'estimate'].includes(ORDER.status) ? `<button class="btn secondary" data-s="askcancel">${sx('cancelReq')}</button>` : ''}${testTools('exec')}`;
    }
  }
  return sosHead(sx('status'), `ЭКРАН 16 · #${ORDER.sos}${ORDER.wo && ORDER.executor ? '' : ''}`, 's16', { back: 'back' }) + `<div class="pbody aform">${body}</div>${modal()}`;
}
Object.assign(SCREEN_RENDER, { '09': render09, '10': render10, '11': render11, '12': render12, '13': render13, '14': render14, '15': render15, '16': render16 });

/* ---------- 5. Проверки шагов и действия ---------- */
function stepError(n) {
  const d = DRAFT;
  if (n === 1) { const g = me().garage || []; const fromG = d.bikeIdx !== null && d.bikeIdx >= 0 && g[d.bikeIdx]; if (!fromG && !(d.bike.brand && d.bike.model.trim())) return sx('eLoc'); }
  if (n === 1 && S.gps.mode !== 'real' && !d.landmark.trim()) return xt('eLandmark');
  if (n === 2 && !d.cat) return sx('eCat');
  if (n === 3 && d.desc.trim().length < 10 && !d.tags.length) return sx('eDesc');
  if (n === 4 && !d.help) return sx('eHelp');
  return '';
}
const rr = (focus) => { render(); if (focus) { const el = page.querySelector(focus); if (el) el.focus(); } };
function wizardNav(route, replace) {
  if (NAV_STACK.length > 1 && NAV_STACK[NAV_STACK.length - 2] === route) history.back(); else go(route, replace ? { replace: true } : {});
}
function sendRequest() {
  for (const n of [1, 2, 3, 4]) { const e = stepError(n); if (e) { SOS_ERR = e; return rr(); } }
  if (!APP.auth) { SOS_ERR = sx('eAuth'); return rr(); }
  if (!online()) { SOS_ERR = sx('eOfflineSend'); return rr(); }
  const g = me().garage || []; const b = bikeOf();
  if ((d => d.bikeIdx === -1 || !g.length)(DRAFT) && DRAFT.saveBike && b) { me().garage = [...g, { brand: b.brand, model: b.model.trim(), year: b.year || null, km: null }]; }
  if (activeReq() || ORDER.cancelled || ORDER.status === 'closed') newOrder();
  const req = { ll: here().slice(), gps: S.gps.mode, acc: S.gps.acc, landmark: DRAFT.landmark.trim(), bike: b, cat: DRAFT.cat, tags: DRAFT.tags.slice(), desc: DRAFT.desc.trim(), photos: DRAFT.photos.map((p) => p.name), help: DRAFT.help, radiusKm: 15, country: cc() };
  if (!doAction('send', APP.user, { req })) { SOS_ERR = canDo('send').why || ''; return rr(); }
  const id = ORDER.sos; deleteDraft(); SOS_ERR = ''; NAV_STACK.length = 0; go('s15', { replace: true }); toast(sx('sentOk', id));
}
page.addEventListener('input', (e) => {
  const f = e.target.dataset.sf; if (!f) return;
  if (f === 'landmark') DRAFT.landmark = e.target.value;
  else if (f === 'desc') { DRAFT.desc = e.target.value; const c = e.target.parentElement.querySelector('small'); if (c) c.textContent = `${DRAFT.desc.length}/500 · ${sx('trNA')}`; }
  else if (f === 'bike.model') DRAFT.bike.model = e.target.value;
  else if (f === 'bike.year') { DRAFT.bike.year = e.target.value.replace(/\D/g, '').slice(0, 4); e.target.value = DRAFT.bike.year; }
  else return;
  persistDraft();
});
page.addEventListener('change', (e) => {
  const f = e.target.dataset.sf;
  if (e.target.dataset.s === 'country') { S.country = e.target.value === countryOf(here()) ? null : e.target.value; rr(); return; }
  if (!f) return;
  if (f === 'bike.brand') DRAFT.bike.brand = e.target.value;
  else if (f === 'saveBike') DRAFT.saveBike = e.target.checked;
  else if (f === 'photos') {
    const files = [...e.target.files].filter((x) => x.type.startsWith('image/')).slice(0, 6 - DRAFT.photos.length);
    files.forEach((x) => DRAFT.photos.push({ name: x.name, url: URL.createObjectURL(x) })); rr();
  }
  persistDraft();
});
page.addEventListener('click', (e) => {
  const b = e.target.closest('[data-s]'); if (!b || b.tagName === 'SELECT') return;
  const a = b.dataset.s, v = b.dataset.v; const n = +(current || 's00').slice(1) - 10;
  if (a === 'back') { SOS_ERR = ''; goBack(); }
  else if (a === 'prev') { SOS_ERR = ''; if (n <= 1) wizardNav('s09'); else wizardNav(`s${10 + n - 1}`); }
  else if (a === 'go') { SOS_ERR = ''; go(v); }
  else if (a === 'login') { if (window.__frame.resetAuth) window.__frame.resetAuth(); AUTH.mode = 'phone'; go('s01'); }
  else if (a === 'create') { if (window.__frame.resetReg) window.__frame.resetReg(); go('s02'); }
  else if (a === 'start') { SOS_ERR = ''; go('s11'); }
  else if (a === 'quickcat') { DRAFT.cat = v; persistDraft(); go('s11'); }
  else if (a === 'deldraft') { deleteDraft(); rr(); }
  else if (a === 'copy') { const txt = fmtLL(here()); const done = () => toast(sx('copied')); try { navigator.clipboard.writeText(txt).then(done, () => toast(txt)); } catch (err) { toast(txt); } }
  else if (a === 'bike') { DRAFT.bikeIdx = +v; persistDraft(); SOS_ERR = ''; rr(); }
  else if (a === 'cat') { DRAFT.cat = v; persistDraft(); SOS_ERR = ''; rr(); }
  else if (a === 'tag') { DRAFT.tags = DRAFT.tags.includes(v) ? DRAFT.tags.filter((x) => x !== v) : [...DRAFT.tags, v]; persistDraft(); SOS_ERR = ''; rr(); }
  else if (a === 'help') { DRAFT.help = v; persistDraft(); SOS_ERR = ''; rr(); }
  else if (a === 'delphoto') { const p = DRAFT.photos.splice(+v, 1)[0]; if (p) URL.revokeObjectURL(p.url); rr(); }
  else if (a === 'next') { const err = stepError(+v); SOS_ERR = err; if (err) rr(); else go(`s${10 + +v + 1}`); }
  else if (a === 'send') sendRequest();
  else if (a === 'savedraft') { persistDraft(); SOS_ERR = ''; toast(sx('draftOk')); NAV_STACK.length = 0; go('s09', { replace: true }); }
  else if (a === 'exit') { SOS_MODAL = `<h3>${sx('confirmExit')}</h3><button class="btn primary" data-s="exitsave">${sx('exitSave')}</button><button class="btn secondary" data-s="exitdel">${sx('exitDel')}</button><button class="btn secondary" data-s="closemodal">${sx('exitStay')}</button>`; rr(); }
  else if (a === 'exitsave') { SOS_MODAL = null; persistDraft(); toast(sx('draftOk')); NAV_STACK.length = 0; go('s09', { replace: true }); }
  else if (a === 'exitdel') { SOS_MODAL = null; deleteDraft(); NAV_STACK.length = 0; go('s09', { replace: true }); }
  else if (a === 'closemodal') { SOS_MODAL = null; rr(); }
  else if (a === 'accept') { if (doAction('accept', APP.user, { by: v })) go('s16', { replace: true }); else rr(); }
  else if (a === 'askcancel') { SOS_MODAL = `<h3>${sx('confirmCancel', ORDER.sos)}</h3><p class="sxlead">${sx('cancelLead')}</p><button class="btn danger" data-s="docancel">${sx('yesCancel')}</button><button class="btn secondary" data-s="closemodal">${sx('noCancel')}</button>`; rr(); }
  else if (a === 'docancel') { SOS_MODAL = null; doAction('cancel'); rr(); }
  else if (a === 'newreq') { newOrder(); NAV_STACK.length = 0; go('s09', { replace: true }); }
  else if (a === 'testoffer') { const u = USERS[v]; doAction('offer', v, { price: u.pro ? 18000 : 15000, eta: u.pro ? 18 : 25, type: 'mech_site', note: u.pro ? 'Фургон с инструментом, замки цепи 520/525.' : 'Продиагностирую на месте, есть Tuneecu.' }); rr(); }
  else if (a === 'testact') { doAction(v, ORDER.executor); rr(); }
});
page.addEventListener('toggle', (e) => { if (e.target.classList && e.target.classList.contains('sxtest')) SOS_TEST_OPEN = e.target.open; }, true);
/* смена пользователя или выход: свой черновик; при восстановлении связи — напоминание без отправки */
const _switch = switchParticipant;
window.addEventListener('online', () => { if (APP.auth && hasDraftData() && !myReq()) toast(sx('draftSaved', hhmm(DRAFT.updatedAt))); if (current && /^s(09|1[0-6])$/.test(current)) render(); });
window.addEventListener('offline', () => { if (current && /^s(09|1[0-6])$/.test(current)) render(); });
const _signIn = signIn;
signIn = function (u, msg) { _signIn(u, msg); loadDraft(); };
switchParticipant = function (id) { _switch(id); loadDraft(); };
Object.assign(window.__frame, { EMERG, DRAFT: () => DRAFT, loadDraft, deleteDraft, ORDER_RAW: ORDER, switchParticipant: (id) => switchParticipant(id) });
