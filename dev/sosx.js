/* =====================================================================
   Этап 3.1 · маркетплейс срочной мотопомощи внутри экранов 14–16.
   Одна родительская SOS-заявка → несколько связанных услуг.
   У каждой услуги свои исполнитель, предложения, цена, комиссия, статус и время.
   Платформа уведомляет подходящих исполнителей; они сами присылают предложения;
   каждый выбор подтверждает заказчик. Автоматических назначений нет.
   ===================================================================== */

/* ---------- 1. Исполнители (демо-каталог; отдельные пользователи) ---------- */
const ALL_SPECS = ['engine', 'electric', 'fuel', 'wheels', 'chain', 'crash', 'nostart', 'supplies', 'other'];
const PROV = {
  askar: { name: 'Askar Nurlanov', ini: 'AN', kindLabel: 'mech', mobile: true, workshop: true, tow: false, radius: 15, dist: 1.5, specs: ['engine', 'electric', 'fuel', 'nostart', 'chain', 'crash', 'other'], brands: ['BMW', 'KTM', 'Yamaha', 'Honda'], rating: 4.9, reviews: 212, avail: true, verified: true },
  ruslan: { name: 'Ruslan Kim', ini: 'RK', kindLabel: 'mobile', mobile: true, workshop: false, tow: false, radius: 20, dist: 1.7, specs: ['chain', 'wheels', 'electric', 'nostart', 'fuel', 'supplies', 'other'], brands: ['Honda', 'Yamaha', 'Suzuki', 'Kawasaki'], rating: 4.8, reviews: 156, avail: true, verified: true },
  steppe: { name: 'Steppe Moto Works', ini: 'SW', kindLabel: 'service', mobile: false, workshop: true, tow: false, radius: 0, dist: 4.0, specs: ALL_SPECS, brands: ['*'], rating: 4.7, reviews: 431, avail: true, verified: true },
  alatau: { name: 'Alatau Moto Tow', ini: 'AT', kindLabel: 'tow', mobile: false, workshop: false, tow: true, radius: 40, dist: 6.1, specs: [], brands: ['*'], rating: 4.8, reviews: 98, avail: true, verified: true },
  kaskelen: { name: 'Kaskelen Riders Tow', ini: 'KT', kindLabel: 'tow', mobile: false, workshop: false, tow: true, radius: 60, dist: 22.4, specs: [], brands: ['*'], rating: 4.5, reviews: 41, avail: true, verified: true },
  bekzat: { name: 'Bekzat M.', ini: 'BM', kindLabel: 'mobile', mobile: true, workshop: false, tow: false, radius: 15, dist: 3.1, specs: ALL_SPECS, brands: ['*'], rating: 4.6, reviews: 12, avail: true, verified: false },
  night: { name: 'Night Moto Service', ini: 'NM', kindLabel: 'mobile', mobile: true, workshop: false, tow: false, radius: 15, dist: 2.2, specs: ALL_SPECS, brands: ['*'], rating: 4.7, reviews: 77, avail: false, verified: true },
};
Object.entries(PROV).forEach(([id, p]) => {
  if (!USERS[id]) USERS[id] = { id, name: p.name, ini: p.ini, test: true, note: 'Тестовый исполнитель', role: 'mechanic', mechVerified: p.verified, avail: p.avail, pro: id === 'ruslan', garage: [] };
  else Object.assign(USERS[id], { mechVerified: p.verified });
});

/* ---------- 2. Тексты 3.1: RU / EN / KZ ---------- */
const XT = {
  ru: {
    scenario: 'Какая помощь нужна', sc: { mobile: 'Выездной механик', tow: 'Только эвакуатор', tow_workshop: 'Эвакуатор + механик или мотосервис' },
    scd: { mobile: 'Ремонт на месте. Если подходящий мастер работает только в мастерской — предложим эвакуатор до него.', tow: 'Доставка мотоцикла туда, куда укажете.', tow_workshop: 'Сначала выберите сервис, затем — эвакуатор до него. Ремонт — после доставки и согласования сметы.' },
    soon: 'Позже', other: { parts: 'Доставка запчастей', rider: 'Помощь райдера рядом', consult: 'Консультация онлайн' }, otherNote: 'Будет в следующих этапах',
    destQ: 'Куда доставить мотоцикл', destPh: 'Адрес, гараж, отель или сервис', eDest: 'Укажите, куда доставить мотоцикл.',
    noAuto: 'Исполнители не назначаются автоматически: платформа уведомляет подходящих, они присылают предложения, каждый выбор подтверждаете вы.',
    demoBadge: 'ДЕМО', demoReq: 'Демо-заявка: исполнители и их ответы имитируются, реальные исполнители не уведомляются.',
    svc: { mobile: 'Выездной механик', tow: 'Эвакуатор', workshop: 'Мастерская / мотосервис' },
    notified: (n, r) => `Уведомлено исполнителей: ${n} · радиус ${r} км`, excluded: 'Не уведомлены', why: { kind: 'не оказывает эту услугу', spec: 'нет нужной специализации', dist: 'дальше радиуса поиска', avail: 'не принимает заказы', verified: 'не верифицирован', self: 'это вы' },
    noOffers: 'Пока никто не откликнулся', noOffersLead: 'Помощь не гарантирована, пока исполнитель не принял заявку. При угрозе жизни звоните в экстренные службы.',
    expand: (r) => `Расширить радиус до ${r} км`, maxRadius: 'Достигнут максимальный радиус поиска (50 км).',
    sort: 'Сортировка', sorts: { dist: 'Ближе', price: 'Дешевле', eta: 'Быстрее', rating: 'Рейтинг' },
    verified: 'Верифицирован', dist: (k) => `${k} км (демо)`, rating: (r, n) => `★ ${r} · ${n} отзывов`, specOk: 'Профиль подходит', brandOk: (b) => `Опыт с ${b}`, brandNo: (b) => `Нет данных о ${b}`,
    price: 'Предварительно', fee: (p) => `Сервисный сбор ${p}`, total: 'Итого', eta: (m) => `Прибытие ~${m} мин`, slot: 'Готовы принять',
    choose: 'Выбрать', confirmChoose: (n) => `Выбрать ${n}?`, confirmLead: 'Исполнитель получит подтверждение. Остальные предложения по этой услуге будут закрыты.', yes: 'Подтвердить выбор', no: 'Отмена',
    workshopOnly: 'Ремонт только в мастерской', workshopOnlyLead: 'Эти исполнители не выезжают. Можно выбрать мастерскую — и подобрать эвакуатор до неё.', chooseWs: 'Выбрать мастерскую и найти эвакуатор',
    confirmWs: (n) => `${n} работает только в мастерской`, confirmWsLead: 'Подтвердите сервис — затем мы уведомим эвакуаторы о доставке до него. Эвакуатор вы тоже выберете сами.',
    waitDest: 'Ждёт выбора сервиса — поиск эвакуатора начнётся после него', toDest: (d) => `Доставка: ${d}`,
    totals: 'Предварительная стоимость заявки', totalsNote: 'Сумма выбранных услуг. Окончательная цена — по согласованным сметам.',
    st: { waiting: 'Ожидает', searching: 'Поиск исполнителей', offered: 'Есть предложения', accepted: 'Исполнитель выбран', enroute: 'В пути', onsite: 'На месте', loaded: 'Мотоцикл погружен', delivered: 'Доставлен в сервис', received: 'Сервис принял мотоцикл', estimate: 'Смета на согласовании', approved: 'Смета согласована', inwork: 'Ремонт', done: 'Выполнено', cancelled: 'Отменено' },
    done: 'Выполнено', left: 'Осталось', write: 'Написать', cancelSvc: 'Отменить услугу', replace: 'Заменить исполнителя', cancelAll: 'Отменить всю заявку',
    confirmCancelSvc: (s) => `Отменить услугу «${s}»?`, confirmReplace: (n) => `Заменить ${n}?`, replaceLead: 'Текущий исполнитель будет снят с услуги. Остальные услуги заявки не изменятся.',
    cancelLead: 'Остальные услуги заявки продолжатся.', wsLocked: 'Сервис нельзя просто отменить, пока эвакуатор везёт мотоцикл к нему: замените сервис или отмените всю заявку.',
    approveEst: (s) => `Согласовать смету ${s}`, estFrom: (n) => `Смета от ${n}`, gateRepair: 'Ремонт начнётся только после подтверждения доставки сервисом и согласования сметы.',
    needDelivery: 'Сервис подтвердит приём после доставки эвакуатором.', replaced: (n) => `Заменён: ${n}`, cancelledBy: 'Отменено заказчиком',
    test: 'ТЕСТ · действия исполнителей', testLead: 'Имитация действий тестовых исполнителей. Каждое действие разрешено только назначенному исполнителю.',
    tOffer: (n) => `${n}: отправить предложение`, tAct: { depart: 'выехал', arrive: 'на месте', load: 'мотоцикл погружен', deliver: 'доставил в сервис', receive: 'подтверждает приём', estimate: 'отправляет смету', start: 'начинает ремонт', complete: 'завершил работы' },
    towAgain: 'Подобрать эвакуатор снова', towAgainLead: 'Эвакуатор отменён. Мастерская сохранена в заявке и ждёт мотоцикл: подберите эвакуатор снова. Приём, смета и ремонт начнутся только после доставки.',
    byEstimate: 'По согласованной смете', initialEst: (p, t) => `В истории: первоначальная оценка ${p} (итого с сбором ${t})`,
    allClosed: 'Все услуги заявки завершены или отменены', orderStatus: 'Статус заявки', svcList: 'Услуги заявки',
    demoCoords: 'ДЕМО-координаты — это не ваше местоположение', eLandmark: 'Местоположение не определено (демо): опишите ориентир или разрешите геолокацию.',
    unconfirmed: 'Работа номера не подтверждена официальным источником', unconfirmedList: 'Номера не подтверждены официальным источником — работа не гарантирована',
    notYourLoc: 'Не диктуйте эти координаты диспетчеру: это демо-точка, а не ваше местоположение. Опишите место словами или разрешите геолокацию.', locate: 'Определить местоположение',
  },
  en: {
    scenario: 'What help do you need', sc: { mobile: 'Mobile mechanic', tow: 'Tow truck only', tow_workshop: 'Tow truck + mechanic or workshop' },
    scd: { mobile: 'Repair on the spot. If a suitable mechanic works only in a workshop, we will offer a tow to it.', tow: 'Transport the bike to the place you specify.', tow_workshop: 'Choose a workshop first, then a tow truck to it. Repair starts after delivery and estimate approval.' },
    soon: 'Later', other: { parts: 'Parts delivery', rider: 'Help from a nearby rider', consult: 'Online consultation' }, otherNote: 'Coming in later stages',
    destQ: 'Where to deliver the bike', destPh: 'Address, garage, hotel or workshop', eDest: 'Specify where to deliver the bike.',
    noAuto: 'Nobody is assigned automatically: the platform notifies suitable providers, they send offers, and you confirm every choice.',
    demoBadge: 'DEMO', demoReq: 'Demo request: providers and their replies are simulated; no real providers are notified.',
    svc: { mobile: 'Mobile mechanic', tow: 'Tow truck', workshop: 'Workshop' },
    notified: (n, r) => `Providers notified: ${n} · radius ${r} km`, excluded: 'Not notified', why: { kind: 'does not offer this service', spec: 'no matching skills', dist: 'outside the search radius', avail: 'not taking jobs', verified: 'not verified', self: 'that is you' },
    noOffers: 'No responses yet', noOffersLead: 'Help is not guaranteed until a provider accepts. If life is at risk, call the emergency services.',
    expand: (r) => `Widen radius to ${r} km`, maxRadius: 'Maximum search radius reached (50 km).',
    sort: 'Sort', sorts: { dist: 'Nearest', price: 'Cheapest', eta: 'Fastest', rating: 'Rating' },
    verified: 'Verified', dist: (k) => `${k} km (demo)`, rating: (r, n) => `★ ${r} · ${n} reviews`, specOk: 'Profile matches', brandOk: (b) => `Works with ${b}`, brandNo: (b) => `No data on ${b}`,
    price: 'Preliminary', fee: (p) => `Service fee ${p}`, total: 'Total', eta: (m) => `Arrival ~${m} min`, slot: 'Can take the bike',
    choose: 'Choose', confirmChoose: (n) => `Choose ${n}?`, confirmLead: 'The provider will be notified. Other offers for this service will be closed.', yes: 'Confirm choice', no: 'Cancel',
    workshopOnly: 'Workshop repair only', workshopOnlyLead: 'These providers do not come out. You can choose a workshop and find a tow truck to it.', chooseWs: 'Choose workshop and find a tow',
    confirmWs: (n) => `${n} works only in its workshop`, confirmWsLead: 'Confirm the workshop — then tow trucks will be notified about delivery to it. You will choose the tow yourself too.',
    waitDest: 'Waiting for a workshop — tow search starts after that', toDest: (d) => `Delivery to: ${d}`,
    totals: 'Preliminary request cost', totalsNote: 'Sum of chosen services. Final prices follow approved estimates.',
    st: { waiting: 'Waiting', searching: 'Searching providers', offered: 'Offers received', accepted: 'Provider chosen', enroute: 'On the way', onsite: 'On site', loaded: 'Bike loaded', delivered: 'Delivered to workshop', received: 'Workshop received the bike', estimate: 'Estimate to approve', approved: 'Estimate approved', inwork: 'Repair', done: 'Done', cancelled: 'Cancelled' },
    done: 'Done', left: 'Remaining', write: 'Message', cancelSvc: 'Cancel service', replace: 'Replace provider', cancelAll: 'Cancel the whole request',
    confirmCancelSvc: (s) => `Cancel “${s}”?`, confirmReplace: (n) => `Replace ${n}?`, replaceLead: 'The current provider will be removed from this service. Other services stay as they are.',
    cancelLead: 'Other services of the request continue.', wsLocked: 'The workshop cannot simply be cancelled while the tow is heading to it: replace the workshop or cancel the whole request.',
    approveEst: (s) => `Approve estimate ${s}`, estFrom: (n) => `Estimate from ${n}`, gateRepair: 'Repair starts only after the workshop confirms delivery and the estimate is approved.',
    needDelivery: 'The workshop confirms receipt after the tow delivers the bike.', replaced: (n) => `Replaced: ${n}`, cancelledBy: 'Cancelled by customer',
    test: 'TEST · provider actions', testLead: 'Simulated actions of test providers. Each action is allowed only to the assigned provider.',
    tOffer: (n) => `${n}: send an offer`, tAct: { depart: 'on the way', arrive: 'arrived', load: 'bike loaded', deliver: 'delivered to workshop', receive: 'confirms receipt', estimate: 'sends estimate', start: 'starts repair', complete: 'work done' },
    towAgain: 'Find a tow truck again', towAgainLead: 'The tow was cancelled. The workshop stays in the request and waits for the bike: find a tow truck again. Intake, estimate and repair start only after delivery.',
    byEstimate: 'Per approved estimate', initialEst: (p, t) => `History: initial quote ${p} (${t} incl. fee)`,
    allClosed: 'All services are done or cancelled', orderStatus: 'Request status', svcList: 'Services',
    demoCoords: 'DEMO coordinates — not your location', eLandmark: 'Location unknown (demo): describe a landmark or allow location access.',
    unconfirmed: 'This number is not confirmed by an official source', unconfirmedList: 'Numbers are not confirmed by an official source — not guaranteed to work',
    notYourLoc: 'Do not read these coordinates to the dispatcher: this is a demo point, not your location. Describe the place in words or allow location access.', locate: 'Find my location',
  },
  kk: {
    scenario: 'Қандай көмек керек', sc: { mobile: 'Шығатын механик', tow: 'Тек эвакуатор', tow_workshop: 'Эвакуатор + механик немесе мотосервис' },
    scd: { mobile: 'Орнында жөндеу. Лайықты шебер тек шеберханада жұмыс істесе — оған дейін эвакуатор ұсынамыз.', tow: 'Мотоциклді сіз көрсеткен жерге жеткізу.', tow_workshop: 'Алдымен сервисті, содан кейін оған дейін эвакуаторды таңдаңыз. Жөндеу — жеткізу мен сметаны келіскеннен кейін.' },
    soon: 'Кейін', other: { parts: 'Бөлшек жеткізу', rider: 'Жақын райдердің көмегі', consult: 'Онлайн кеңес' }, otherNote: 'Келесі кезеңдерде болады',
    destQ: 'Мотоциклді қайда жеткізу', destPh: 'Мекенжай, гараж, қонақүй немесе сервис', eDest: 'Мотоциклді қайда жеткізу керектігін көрсетіңіз.',
    noAuto: 'Орындаушылар автоматты тағайындалмайды: платформа лайықтыларына хабарлайды, олар ұсыныс жібереді, әр таңдауды сіз растайсыз.',
    demoBadge: 'ДЕМО', demoReq: 'Демо өтінім: орындаушылар мен жауаптары имитацияланады, нақты орындаушыларға хабар жіберілмейді.',
    svc: { mobile: 'Шығатын механик', tow: 'Эвакуатор', workshop: 'Шеберхана / мотосервис' },
    notified: (n, r) => `Хабарланған орындаушылар: ${n} · радиус ${r} км`, excluded: 'Хабарланбады', why: { kind: 'бұл қызметті көрсетпейді', spec: 'қажетті мамандану жоқ', dist: 'іздеу радиусынан тыс', avail: 'тапсырыс қабылдамайды', verified: 'верификациядан өтпеген', self: 'бұл сізсіз' },
    noOffers: 'Әзірге ешкім жауап бермеді', noOffersLead: 'Орындаушы өтінімді қабылдағанға дейін көмекке кепілдік жоқ. Өмірге қауіп болса, шұғыл қызметтерге қоңырау шалыңыз.',
    expand: (r) => `Радиусты ${r} км-ге дейін кеңейту`, maxRadius: 'Іздеудің ең үлкен радиусына жетті (50 км).',
    sort: 'Сұрыптау', sorts: { dist: 'Жақын', price: 'Арзан', eta: 'Жылдам', rating: 'Рейтинг' },
    verified: 'Верификацияланған', dist: (k) => `${k} км (демо)`, rating: (r, n) => `★ ${r} · ${n} пікір`, specOk: 'Профиль сәйкес', brandOk: (b) => `${b} бойынша тәжірибе бар`, brandNo: (b) => `${b} туралы дерек жоқ`,
    price: 'Алдын ала', fee: (p) => `Сервистік алым ${p}`, total: 'Барлығы', eta: (m) => `Келуі ~${m} мин`, slot: 'Қабылдауға дайын',
    choose: 'Таңдау', confirmChoose: (n) => `${n} таңдайсыз ба?`, confirmLead: 'Орындаушы растау алады. Бұл қызмет бойынша басқа ұсыныстар жабылады.', yes: 'Таңдауды растау', no: 'Болдырмау',
    workshopOnly: 'Тек шеберханада жөндеу', workshopOnlyLead: 'Бұл орындаушылар шықпайды. Шеберхананы таңдап, оған дейін эвакуатор табуға болады.', chooseWs: 'Шеберхананы таңдап, эвакуатор табу',
    confirmWs: (n) => `${n} тек шеберханада жұмыс істейді`, confirmWsLead: 'Сервисті растаңыз — содан кейін эвакуаторларға оған дейін жеткізу туралы хабарлаймыз. Эвакуаторды да өзіңіз таңдайсыз.',
    waitDest: 'Сервисті таңдауды күтуде — эвакуатор іздеу содан кейін басталады', toDest: (d) => `Жеткізу: ${d}`,
    totals: 'Өтінімнің алдын ала құны', totalsNote: 'Таңдалған қызметтердің сомасы. Түпкілікті баға — келісілген сметалар бойынша.',
    st: { waiting: 'Күтуде', searching: 'Орындаушыларды іздеу', offered: 'Ұсыныстар бар', accepted: 'Орындаушы таңдалды', enroute: 'Жолда', onsite: 'Орнында', loaded: 'Мотоцикл тиелді', delivered: 'Сервиске жеткізілді', received: 'Сервис мотоциклді қабылдады', estimate: 'Смета келісуде', approved: 'Смета келісілді', inwork: 'Жөндеу', done: 'Орындалды', cancelled: 'Болдырылмады' },
    done: 'Орындалды', left: 'Қалды', write: 'Жазу', cancelSvc: 'Қызметтен бас тарту', replace: 'Орындаушыны ауыстыру', cancelAll: 'Бүкіл өтінімнен бас тарту',
    confirmCancelSvc: (s) => `«${s}» қызметінен бас тартасыз ба?`, confirmReplace: (n) => `${n} ауыстырасыз ба?`, replaceLead: 'Қазіргі орындаушы қызметтен алынады. Өтінімнің басқа қызметтері өзгермейді.',
    cancelLead: 'Өтінімнің басқа қызметтері жалғасады.', wsLocked: 'Эвакуатор мотоциклді сервиске апара жатқанда сервистен жай бас тартуға болмайды: сервисті ауыстырыңыз немесе бүкіл өтінімнен бас тартыңыз.',
    approveEst: (s) => `${s} сметасын келісу`, estFrom: (n) => `${n} жіберген смета`, gateRepair: 'Жөндеу сервис жеткізуді растап, смета келісілгеннен кейін ғана басталады.',
    needDelivery: 'Сервис эвакуатор жеткізгеннен кейін қабылдауды растайды.', replaced: (n) => `Ауыстырылды: ${n}`, cancelledBy: 'Тапсырыс беруші бас тартты',
    test: 'ТЕСТ · орындаушылардың әрекеттері', testLead: 'Тест орындаушыларының әрекеттерін имитациялау. Әр әрекетке тек тағайындалған орындаушыға рұқсат бар.',
    tOffer: (n) => `${n}: ұсыныс жіберу`, tAct: { depart: 'шықты', arrive: 'орнында', load: 'мотоцикл тиелді', deliver: 'сервиске жеткізді', receive: 'қабылдауды растайды', estimate: 'смета жібереді', start: 'жөндеуді бастайды', complete: 'жұмысты аяқтады' },
    towAgain: 'Эвакуаторды қайта іздеу', towAgainLead: 'Эвакуатор болдырылмады. Шеберхана өтінімде сақталды және мотоциклді күтуде: эвакуаторды қайта іздеңіз. Қабылдау, смета және жөндеу тек жеткізілгеннен кейін басталады.',
    byEstimate: 'Келісілген смета бойынша', initialEst: (p, t) => `Тарихта: алғашқы баға ${p} (алыммен ${t})`,
    allClosed: 'Өтінімнің барлық қызметтері аяқталды немесе болдырылмады', orderStatus: 'Өтінім күйі', svcList: 'Өтінім қызметтері',
    demoCoords: 'ДЕМО координаттар — бұл сіздің орныңыз емес', eLandmark: 'Орын анықталмаған (демо): бағдарды сипаттаңыз немесе геолокацияға рұқсат беріңіз.',
    unconfirmed: 'Нөмірдің жұмысы ресми дереккөзбен расталмаған', unconfirmedList: 'Нөмірлер ресми дереккөзбен расталмаған — жұмысына кепілдік жоқ',
    notYourLoc: 'Бұл координаттарды диспетчерге айтпаңыз: бұл демо нүкте, сіздің орныңыз емес. Орынды сөзбен сипаттаңыз немесе геолокацияға рұқсат беріңіз.', locate: 'Орынды анықтау',
  },
};
const xt = (k, ...a) => { const L = XT[APP.lang] || XT.ru; let v = L[k]; if (v === undefined) v = XT.ru[k]; return typeof v === 'function' ? v(...a) : v; };
const xto = (k, sub, ...a) => { const o = (XT[APP.lang] || XT.ru)[k] || XT.ru[k]; const v = o[sub] !== undefined ? o[sub] : XT.ru[k][sub]; return typeof v === 'function' ? v(...a) : v; };

/* ---------- 3. Модель услуг и подбор ---------- */
const STEPS = {
  mobile: ['searching', 'offered', 'accepted', 'enroute', 'onsite', 'estimate', 'approved', 'inwork', 'done'],
  tow: ['waiting', 'searching', 'offered', 'accepted', 'enroute', 'loaded', 'delivered'],
  workshop: ['searching', 'offered', 'accepted', 'received', 'estimate', 'approved', 'inwork', 'done'],
};
const TERMINAL = (s) => s.cancelled || s.status === 'done' || (s.kind === 'tow' && s.status === 'delivered');
let SVC_SEQ = 0;
function newService(kind, extra = {}) { SVC_SEQ += 1; return { id: `S${SVC_SEQ}`, kind, status: 'searching', radius: 15, notified: [], excluded: [], offers: [], executor: null, accepted: null, estimate: null, history: [], cancelled: false, dest: null, log: [], ...extra }; }
const svcById = (id) => (ORDER.services || []).find((s) => s.id === id);
const svcOf = (kind) => (ORDER.services || []).find((s) => s.kind === kind && !s.cancelled);
const towSvc = () => svcOf('tow');
const wsSvc = () => svcOf('workshop');
function match(svc) {
  const req = ORDER.req || {}; const notified = [], excluded = [];
  Object.entries(PROV).forEach(([id, p]) => {
    let why = null;
    const kindOk = svc.kind === 'tow' ? p.tow : svc.kind === 'workshop' ? p.workshop : (p.mobile || p.workshop);
    if (id === ORDER.requester) why = 'self';
    else if (!kindOk) why = 'kind';
    else if (svc.kind !== 'tow' && req.cat && !p.specs.includes(req.cat)) why = 'spec';
    else if (p.dist > svc.radius || (svc.kind === 'mobile' && p.mobile && p.dist > p.radius)) why = 'dist';
    else if (!p.avail) why = 'avail';
    else if (!p.verified) why = 'verified';
    else if (svc.history.some((h) => h.by === id)) why = null;   // снятого исполнителя тоже уведомляем заново только по желанию — исключаем ниже
    if (svc.history.some((h) => h.by === id)) why = why || 'replacedX';
    if (why) excluded.push({ id, why }); else notified.push({ id, alt: svc.kind === 'mobile' && !p.mobile });
  });
  svc.notified = notified; svc.excluded = excluded.filter((x) => x.why !== 'replacedX');
}
function refreshParent() {
  const act = (ORDER.services || []).filter((s) => !s.cancelled);
  ORDER.updatedAt = new Date().toISOString();
  if (!act.length) { ORDER.cancelled = true; return; }
  if (act.every(TERMINAL)) ORDER.status = 'closed';
  const first = act.find((s) => s.executor); ORDER.executor = first ? first.executor : null;
}
const isNotified = (svc, id) => svc.notified.some((n) => n.id === id);
const exName = (id) => (PROV[id] ? PROV[id].name : uname(id));
/* действия исполнителя строго по типу услуги: у стационарной мастерской нет «Выехал», у эвакуатора нет сметы и ремонта */
const KIND_ACTS = { mobile: ['depart', 'arrive', 'estimate', 'start', 'complete'], tow: ['depart', 'load', 'deliver'], workshop: ['receive', 'estimate', 'start', 'complete'] };
const EXEC_ACTS = ['depart', 'arrive', 'load', 'deliver', 'receive', 'estimate', 'start', 'complete'];
function svcCan(svc, key, as = APP.user) {
  if (svc && EXEC_ACTS.includes(key) && !KIND_ACTS[svc.kind].includes(key)) return { ok: false, why: 'Действие не относится к этому типу услуги' };
  if (!svc || svc.cancelled) return { ok: false, why: 'Услуга отменена' };
  if (ORDER.cancelled) return { ok: false, why: 'Заявка отменена' };
  const reqSide = ['accept', 'approve', 'cancel', 'replace', 'expand'].includes(key);
  if (reqSide) { if (as !== ORDER.requester) return { ok: false, why: `Только заказчик (${uname(ORDER.requester)})` }; }
  else if (key === 'offer') {
    if (!isNotified(svc, as)) return { ok: false, why: 'Исполнитель не уведомлён об этой услуге' };
    if (svc.offers.some((o) => o.by === as)) return { ok: false, why: 'Предложение уже отправлено' };
    const u = USERS[as]; if (u.role !== 'mechanic' || !u.mechVerified) return { ok: false, why: 'Нужна роль исполнителя и верификация' };
  } else if (svc.executor !== as) return { ok: false, why: `Только исполнитель услуги (${exName(svc.executor) || '—'})` };
  const st = svc.status, tw = towSvc();
  const need = {
    offer: ['searching', 'offered'], accept: ['offered'], expand: ['searching'],
    depart: ['accepted'], arrive: ['enroute'], load: ['enroute'], deliver: ['loaded'],
    receive: ['accepted'], estimate: svc.kind === 'workshop' ? ['received'] : ['onsite'], approve: ['estimate'], start: ['approved'], complete: ['inwork'],
    cancel: ['waiting', 'searching', 'offered', 'accepted', 'enroute', 'onsite', 'estimate', 'received', 'approved'], replace: ['accepted', 'enroute', 'onsite', 'estimate', 'received'],
  }[key] || [];
  if (!need.includes(st)) return { ok: false, why: `Недоступно в статусе «${xto('st', st)}»` };
  if (key === 'arrive' && svc.kind !== 'mobile') return { ok: false, why: 'Только для выездного механика' };
  if (key === 'load' && svc.kind !== 'tow') return { ok: false, why: 'Только для эвакуатора' };
  if (key === 'receive' && svc.kind !== 'workshop') return { ok: false, why: 'Только для сервиса' };
  /* D-037: приём только после фактической доставки действующим эвакуатором; отмена или замена эвакуатора доставкой не считается */
  if (key === 'receive' && (tw || (ORDER.services || []).some((x) => x.kind === 'tow')) && !(tw && tw.status === 'delivered'))
    return { ok: false, why: tw ? 'Мотоцикл ещё не доставлен эвакуатором' : 'Эвакуатор отменён — мотоцикл не доставлен. Приём возможен после доставки новым эвакуатором' };
  if (key === 'deliver' && svc.dest && svc.dest.type === 'workshop' && !(wsSvc() && wsSvc().executor)) return { ok: false, why: 'Сервис для доставки не выбран' };
  if (key === 'cancel' && svc.kind === 'workshop' && tw && ['accepted', 'enroute', 'loaded'].includes(tw.status)) return { ok: false, why: xt('wsLocked') };
  if (key === 'expand' && (svc.offers.length || svc.radius >= 50)) return { ok: false, why: svc.radius >= 50 ? xt('maxRadius') : 'Уже есть предложения' };
  if (!online() && as === APP.user) return { ok: false, why: 'Нет интернета — действие недоступно, в очередь не ставится' };
  return { ok: true };
}
function svcDo(svc, key, as = APP.user, p = {}) {
  const c = svcCan(svc, key, as); if (!c.ok) { if (as === APP.user) toast(c.why); return false; }
  const now = new Date().toISOString(); const pr = PROV[as] || {};
  if (key === 'offer') {
    const base = svc.kind === 'tow' ? Math.round(18000 + pr.dist * 600) : svc.kind === 'workshop' ? 10000 : (USERS[as].pro ? 18000 : 15000);
    svc.offers.push({ by: as, price: p.price || base, eta: p.eta || Math.round(8 + pr.dist * 4), dist: pr.dist, note: p.note || '', at: now }); svc.status = 'offered';
  } else if (key === 'accept') { const o = svc.offers.find((x) => x.by === p.by); if (!o) return false; svc.executor = o.by; svc.accepted = o; svc.status = 'accepted'; }
  else if (key === 'expand') { svc.radius = Math.min(50, svc.radius + 15); match(svc); }
  else if (key === 'depart') svc.status = 'enroute';
  else if (key === 'arrive') svc.status = 'onsite';
  else if (key === 'load') svc.status = 'loaded';
  else if (key === 'deliver') svc.status = 'delivered';
  else if (key === 'receive') svc.status = 'received';
  else if (key === 'estimate') { svc.estimate = { amount: p.amount || (svc.accepted.price + 12000), by: as, at: now }; svc.status = 'estimate'; }
  else if (key === 'approve') { svc.status = 'approved'; svc.priceHistory = [...(svc.priceHistory || []), { kind: 'offer', amount: svc.accepted.price, at: svc.accepted.at }, { kind: 'estimate', amount: svc.estimate.amount, at: now }]; }
  else if (key === 'start') svc.status = 'inwork';
  else if (key === 'complete') svc.status = 'done';
  else if (key === 'cancel') { svc.cancelled = true; if (svc.kind === 'workshop') { const tw = towSvc(); if (tw && tw.status === 'waiting') { tw.cancelled = true; } } }
  else if (key === 'replace') {
    svc.history.push({ by: svc.executor, at: now, status: svc.status });
    svc.offers = svc.offers.filter((o) => o.by !== svc.executor); svc.executor = null; svc.accepted = null; svc.estimate = null;
    svc.status = svc.offers.length ? 'offered' : 'searching'; match(svc);
    if (svc.kind === 'workshop') { const tw = towSvc(); if (tw && tw.dest && tw.dest.type === 'workshop') tw.dest = { type: 'workshop', ref: null }; }
  }
  svc.log.push({ key, by: as, at: now, status: svc.status });
  /* эвакуатор до сервиса начинает поиск только после выбора сервиса */
  if (key === 'accept' && svc.kind === 'workshop') { const tw = towSvc(); if (tw) { tw.dest = { type: 'workshop', ref: svc.executor }; if (tw.status === 'waiting') { tw.status = 'searching'; match(tw); } } }
  refreshParent();
  return true;
}
/* выездной поиск → выбор мастерской, работающей только у себя: + эвакуатор до неё (с подтверждения заказчика) */
function chooseWorkshopFromMobile(svc, by) {
  if (!svcCan(svc, 'accept').ok) { toast(svcCan(svc, 'accept').why); return false; }
  svc.kind = 'workshop'; match(svc); svcDo(svc, 'accept', APP.user, { by });
  ORDER.scenario = 'tow_workshop';
  const tw = newService('tow', { status: 'searching', dest: { type: 'workshop', ref: by } }); ORDER.services.push(tw); match(tw);
  refreshParent(); return true;
}
/* комбинированная заявка без активного эвакуатора: заказчик может запросить эвакуатор снова */
function needTowAgain() { const ws = wsSvc(); return ORDER.scenario === 'tow_workshop' && ws && ws.executor && !towSvc() && ['accepted'].includes(ws.status) && ORDER.requester === APP.user; }
function sosRoute() { const sv = ORDER.services || []; return sv.some((s) => s.executor) ? 's16' : 's15'; }
const svcTitle = (s) => xto('svc', s.kind);
/* актуальная стоимость услуги: согласованная смета, иначе — предложение исполнителя */
/* при обновлённой смете на согласовании действует последняя согласованная версия (этап 6) */
const svcPrice = (s) => (s.status === 'estimate' && s.estApproved ? s.estApproved.amount : s.estimate && ['approved', 'inwork', 'done'].includes(s.status) ? s.estimate.amount : s.accepted ? s.accepted.price : 0);
const svcIsEstimated = (s) => !!((s.status === 'estimate' && s.estApproved) || (s.estimate && ['approved', 'inwork', 'done'].includes(s.status)));
const offerTotal = (o) => { const c = calcOrder([{ kind: 'work', price: o.price }]); return { fee: c.fee, total: c.client }; };
const orderTotals = () => {
  const act = (ORDER.services || []).filter((s) => !s.cancelled && s.accepted);
  const price = act.reduce((a, s) => a + svcPrice(s), 0);
  const c = calcOrder([{ kind: 'work', price }]); return { price, fee: c.fee, total: c.client, n: act.length };
};

/* ---------- 4. Экран 14: сценарий и отправка ---------- */
let SORT = 'dist', X_MODAL = null, X_TEST_OPEN = false;
DRAFT.scenario = DRAFT.scenario || ''; DRAFT.dest = DRAFT.dest || '';
function render14x() {
  const d = DRAFT, b = bikeOf();
  d.scenario = d.scenario || ''; d.dest = d.dest || '';
  const rows = [[1, sx('s1'), `${S.gps.mode === 'real' ? fmtLL(here()) : xt('demoCoords')}${d.landmark ? ` · ${d.landmark}` : ''} · ${bikeStr(b)}`], [2, sx('s2'), sxo('cats', d.cat) || '—'], [3, sx('s3'), [d.tags.map((t) => sxo('tags', t)).join(', '), d.desc.trim(), d.photos.length ? `${sx('photos')}: ${d.photos.length}` : ''].filter(Boolean).join(' · ') || '—']];
  const body = `<span class="eyebrow">${xt('scenario')}</span><div class="sxopts">${['mobile', 'tow', 'tow_workshop'].map((h) => `<button class="sxopt ${d.scenario === h ? 'on' : ''}" data-x="scenario" data-v="${h}" aria-pressed="${d.scenario === h}"><span class="r"></span><span><b>${esc(xto('sc', h))}</b><small>${esc(xto('scd', h))}</small></span></button>`).join('')}
      ${['parts', 'rider', 'consult'].map((h) => `<button class="sxopt" disabled><span class="r"></span><span><b>${esc(xto('other', h))}</b><small>${xt('otherNote')}</small></span></button>`).join('')}</div>
    ${d.scenario === 'tow' ? `<div class="afield"><label for="sx-dest">${xt('destQ')}</label><input id="sx-dest" data-xf="dest" maxlength="120" value="${esc(d.dest)}" placeholder="${xt('destPh')}"></div>` : ''}
    <div class="note">${svg('ShieldCheck', 14)}${xt('noAuto')}</div>
    <span class="eyebrow">${sx('summary')}</span><div class="golist">${rows.map(([n, l, v]) => `<button class="go" data-s="go" data-v="s${10 + n}"><span class="nb">${n}</span><span><b>${esc(l)}</b><small>${esc(v)}</small></span><span class="lk">${sx('edit')}</span></button>`).join('')}</div>
    <div class="note">${svg('Info', 14)}${xt('demoReq')}</div>
    ${online() ? `<button class="btn primary" data-x="send">${svg('Send', 18)}${sx('send')}</button>` : `<button class="btn primary" disabled>${svg('WifiOff', 18)}${sx('send')}</button>`}
    <button class="btn secondary" data-s="savedraft">${sx('saveDraft')}</button>`;
  return wiz(4, sx('s4'), body, '');
}
function sendX() {
  for (const n of [1, 2, 3]) { const e = stepError(n); if (e) { SOS_ERR = e; return rr(); } }
  if (!DRAFT.scenario) { SOS_ERR = sx('eHelp'); return rr(); }
  if (DRAFT.scenario === 'tow' && !DRAFT.dest.trim()) { SOS_ERR = xt('eDest'); return rr(); }
  if (!APP.auth) { SOS_ERR = sx('eAuth'); return rr(); }
  if (!online()) { SOS_ERR = sx('eOfflineSend'); return rr(); }
  const g = me().garage || []; const b = bikeOf();
  if ((DRAFT.bikeIdx === -1 || !g.length) && DRAFT.saveBike && b) me().garage = [...g, { brand: b.brand, model: b.model.trim(), year: b.year || null, km: null }];
  if (activeReq() || ORDER.cancelled || ORDER.status === 'closed' || ORDER.status !== 'draft') newOrder();
  const req = { ll: here().slice(), gps: S.gps.mode, acc: S.gps.acc, demoPoint: S.gps.mode !== 'real', landmark: DRAFT.landmark.trim(), bike: b, cat: DRAFT.cat, tags: DRAFT.tags.slice(), desc: DRAFT.desc.trim(), photos: DRAFT.photos.map((p) => p.name), help: DRAFT.scenario, dest: DRAFT.dest.trim(), country: cc(), demo: true };
  if (!doAction('send', APP.user, { req })) { SOS_ERR = canDo('send').why || ''; return rr(); }
  ORDER.kind = 'sos'; ORDER.scenario = DRAFT.scenario; SVC_SEQ = 0;
  ORDER.services = DRAFT.scenario === 'mobile' ? [newService('mobile')]
    : DRAFT.scenario === 'tow' ? [newService('tow', { dest: { type: 'text', text: DRAFT.dest.trim() } })]
      : [newService('workshop'), newService('tow', { status: 'waiting', dest: { type: 'workshop', ref: null } })];
  ORDER.services.filter((s) => s.status === 'searching').forEach(match);
  const id = ORDER.sos; deleteDraft(); SOS_ERR = ''; NAV_STACK.length = 0; go('s15', { replace: true }); toast(sx('sentOk', id));
}

/* ---------- 5. Экран 15: подбор и предложения по услугам ---------- */
const demoBadge = () => `<span class="sxdemo">${xt('demoBadge')}</span>`;
function provLine(id, svc) {
  const p = PROV[id], b = (ORDER.req || {}).bike;
  const brand = b && b.brand ? (p.brands.includes('*') || p.brands.includes(b.brand) ? xt('brandOk', b.brand) : xt('brandNo', b.brand)) : '';
  return `${xt('dist', p.dist)} · ${xt('rating', p.rating, p.reviews)}${svc.kind !== 'tow' ? ` · ${xt('specOk')}` : ''}${brand ? ` · ${brand}` : ''}`;
}
function offerCardX(svc, o, alt) {
  const p = PROV[o.by], t = offerTotal(o);
  const can = svcCan(svc, 'accept').ok;
  return `<div class="sxoffer"><div class="sxoh"><span class="avatar" style="width:44px;height:44px">${esc(p.ini)}</span><div><b>${esc(p.name)} ${p.verified ? `<span class="sxver">${svg('BadgeCheck', 14)}${xt('verified')}</span>` : ''}</b><small>${esc(provLine(o.by, svc))}</small></div></div>
    <div class="calc"><span>${xt('price')}</span><span>${tg(o.price)}</span><span>${xt('fee', pct(RATES.riderFee))}</span><span>${tg(t.fee)}</span><span class="tot">${xt('total')}</span><span class="tot">${tg(t.total)}</span>
      <span>${svc.kind === 'workshop' || alt ? xt('slot') : 'ETA'}</span><span>${svc.kind === 'workshop' || alt ? (APP.lang === 'en' ? 'today' : APP.lang === 'kk' ? 'бүгін' : 'сегодня') : xt('eta', o.eta)}</span></div>
    ${o.note ? `<p class="sxlead" style="margin:0">«${esc(o.note)}»</p>` : ''}
    ${alt ? `<button class="btn secondary" data-x="pickws" data-svc="${svc.id}" data-v="${o.by}" ${can ? '' : 'disabled'}>${xt('chooseWs')}</button>`
      : `<button class="btn primary" data-x="pick" data-svc="${svc.id}" data-v="${o.by}" ${can ? '' : 'disabled'}>${xt('choose')}</button>`}</div>`;
}
function sortOffers(list) {
  const k = { dist: (o) => o.dist, price: (o) => o.price, eta: (o) => o.eta, rating: (o) => -PROV[o.by].rating }[SORT];
  return list.slice().sort((a, b) => k(a) - k(b));
}
function svcSearchBlock(svc) {
  const head = `<div class="sxsvch"><span class="eyebrow">${esc(svcTitle(svc))}${svc.dest && svc.kind === 'tow' ? ` · ${esc(xt('toDest', svc.dest.type === 'workshop' ? (svc.dest.ref ? exName(svc.dest.ref) : '—') : svc.dest.text))}` : ''}</span><span class="tagx">${esc(xto('st', svc.status))}</span></div>`;
  if (svc.status === 'waiting') return `<section class="sxsvc">${head}<p class="sxlead">${xt('waitDest')}</p></section>`;
  if (svc.executor) return `<section class="sxsvc">${head}<p class="sxlead">${esc(exName(svc.executor))} · ${tg(svc.accepted.price)}</p></section>`;
  const offers = sortOffers(svc.offers.filter((o) => !(svc.notified.find((n) => n.id === o.by) || {}).alt));
  const alts = svc.offers.filter((o) => (svc.notified.find((n) => n.id === o.by) || {}).alt);
  return `<section class="sxsvc">${head}
    <div class="note">${svg('Radio', 14)}${xt('notified', svc.notified.length, svc.radius)}</div>
    ${svc.excluded.length ? `<details class="sxexc"><summary>${xt('excluded')}: ${svc.excluded.length}</summary>${svc.excluded.map((x) => `<div>${esc(exName(x.id))} — ${esc(xto('why', x.why))}</div>`).join('')}</details>` : ''}
    ${offers.length ? `<div class="sxchips" role="group" aria-label="${xt('sort')}">${['dist', 'price', 'eta', 'rating'].map((k) => `<button class="sxchip ${SORT === k ? 'on' : ''}" data-x="sort" data-v="${k}">${esc(xto('sorts', k))}</button>`).join('')}</div>${offers.map((o) => offerCardX(svc, o, false)).join('')}`
      : `<div class="pstat">${svg('Hourglass', 18)}<div><b>${xt('noOffers')}.</b> ${xt('noOffersLead')}</div></div>
         ${svc.radius < 50 ? `<button class="btn secondary" data-x="expand" data-svc="${svc.id}" ${svcCan(svc, 'expand').ok ? '' : 'disabled'}>${svg('Radio', 18)}${xt('expand', Math.min(50, svc.radius + 15))}</button>` : `<div class="note">${xt('maxRadius')}</div>`}
         <button class="btn secondary" data-s="go" data-v="s10">${svg('PhoneCall', 18)}${sx('life')}</button>`}
    ${alts.length ? `<div class="sxalt"><span class="eyebrow">${xt('workshopOnly')}</span><p class="sxlead">${xt('workshopOnlyLead')}</p>${alts.map((o) => offerCardX(svc, o, true)).join('')}</div>` : ''}
  </section>`;
}
function testToolsX() {
  const items = [];
  (ORDER.services || []).filter((s) => !s.cancelled).forEach((s) => {
    if (!s.executor) s.notified.forEach((n) => { const r = svcCan(s, 'offer', n.id); if (!s.offers.some((o) => o.by === n.id)) items.push([`${svcTitle(s)} · ${xt('tOffer', exName(n.id))}`, 'offer', s.id, n.id, r]); });
    else ['depart', 'arrive', 'load', 'deliver', 'receive', 'estimate', 'start', 'complete'].forEach((k) => { const r = svcCan(s, k, s.executor); if (r.ok) items.push([`${svcTitle(s)} · ${exName(s.executor)}: ${xto('tAct', k)}`, k, s.id, s.executor, r]); });
  });
  if (!items.length) return '';
  return `<details class="sxtest" ${X_TEST_OPEN ? 'open' : ''}><summary>${svg('Users', 14)}${xt('test')}</summary><div class="note">${xt('testLead')}</div><div class="oact">${items.map(([l, k, sid, by, r]) => `<button data-x="test" data-k="${k}" data-svc="${sid}" data-v="${by}" ${r.ok ? '' : 'disabled'}><span>${esc(l)}<small>${r.ok ? 'доступно' : esc(r.why)}</small></span></button>`).join('')}</div></details>`;
}
function render15x() {
  const g = ownerGate('s15');
  let body = g;
  if (!g) {
    if (ORDER.cancelled) body = `<div class="pstat">${svg('X', 18)}<div><b>${sx('cancelled')}</b> · #${ORDER.sos}</div></div><button class="btn primary" data-s="newreq">${sx('newReq')}</button>`;
    else {
      const open = (ORDER.services || []).filter((s) => !s.cancelled);
      body = `${online() ? '' : `<div class="aerr off">${svg('WifiOff', 18)}<div>${esc(sx('stale', hhmm(ORDER.updatedAt)))}</div></div>`}
        <div class="note">${svg('Info', 14)}${xt('demoReq')}</div>
        ${open.map(svcSearchBlock).join('')}
        ${open.some((s) => s.executor) ? `<button class="btn primary" data-s="go" data-v="s16">${sx('openStatus')}</button>` : ''}
        <button class="btn secondary" data-x="askcancelall">${xt('cancelAll')}</button>${testToolsX()}`;
    }
  }
  return sosHead(sx('offers'), `ЭКРАН 15 · #${ORDER.sos} · ${xt('demoBadge')}`, 's15', { back: 'back' }) + `<div class="pbody aform">${body}</div>${xmodal()}`;
}

/* ---------- 6. Экран 16: услуги, этапы, согласование, отмена, замена ---------- */
function svcStatusBlock(s) {
  const steps = STEPS[s.kind].filter((k) => !(k === 'waiting' && s.status !== 'waiting' && !s.log.length));
  const idx = steps.indexOf(s.status);
  const can = (k) => svcCan(s, k).ok;
  const hist = s.history.map((h) => `<div class="note">${svg('RefreshCw', 14)}${esc(xt('replaced', exName(h.by)))}</div>`).join('');
  if (s.cancelled) return `<section class="sxsvc off"><div class="sxsvch"><b>${esc(svcTitle(s))}</b><span class="tagx">${xto('st', 'cancelled')}</span></div><div class="note">${xt('cancelledBy')}</div>${hist}</section>`;
  const cur = s.executor ? calcOrder([{ kind: 'work', price: svcPrice(s) }]) : null;
  const exec = s.executor ? `<div class="sxoh"><span class="avatar" style="width:40px;height:40px">${esc(PROV[s.executor].ini)}</span><div><b>${esc(exName(s.executor))}</b><small>${s.kind === 'tow' && s.dest ? esc(xt('toDest', s.dest.type === 'workshop' ? (s.dest.ref ? exName(s.dest.ref) : '—') : s.dest.text)) : ''}</small></div></div>
    <div class="calc sxprice"><span>${svcIsEstimated(s) ? xt('byEstimate') : xt('price')}</span><span>${tg(svcPrice(s))}</span><span>${xt('fee', pct(RATES.riderFee))}</span><span>${tg(cur.fee)}</span><span class="tot">${xt('total')}</span><span class="tot">${tg(cur.client)}</span></div>
    ${svcIsEstimated(s) ? `<div class="note">${svg('Clock', 14)}${esc(xt('initialEst', tg(s.accepted.price), tg(offerTotal(s.accepted).total)))}</div>` : ''}` : `<p class="sxlead">${s.status === 'waiting' ? xt('waitDest') : xto('st', s.status)}</p>`;
  return `<section class="sxsvc"><div class="sxsvch"><b>${esc(svcTitle(s))}</b><span class="tagx ${TERMINAL(s) ? 'ok' : ''}">${esc(xto('st', s.status))}</span></div>${exec}
    <div class="otl">${steps.map((k, i) => `<div class="s ${i < idx ? 'done' : i === idx ? 'cur' : ''}"><i></i><span>${esc(xto('st', k))}</span><small>${i < idx ? xt('done') : ''}</small></div>`).join('')}</div>
    ${s.kind === 'workshop' && towSvc() ? `<div class="note">${svg('Info', 14)}${xt('gateRepair')}${s.status === 'accepted' ? ` ${xt('needDelivery')}` : ''}</div>` : ''}
    ${s.status === 'estimate' && s.estimate ? `<div class="pstat">${svg('ClipboardList', 18)}<div><b>${esc(xt('estFrom', exName(s.estimate.by)))}:</b> ${tg(s.estimate.amount)} + ${tg(calcOrder([{ kind: 'work', price: s.estimate.amount }]).fee)}</div></div><button class="btn primary" data-x="approve" data-svc="${s.id}" ${can('approve') ? '' : 'disabled'}>${esc(xt('approveEst', tg(s.estimate.amount)))}</button>` : ''}
    ${hist}
    <div class="sxrow3">${s.executor ? `<button class="btn secondary" data-s="go" data-v="s22" data-deal="sos:${ORDER.sos}:${s.id}">${svg('MessageCircle', 16)}${xt('write')}</button>` : ''}${s.executor && s.kind !== 'tow' ? `<button class="btn secondary" data-s="go" data-v="${s.wo ? 's18' : 's17'}" data-deal="sos:${ORDER.sos}:${s.id}">${svg('ClipboardList', 16)}${s.wo ? `${APP.lang === 'en' ? 'Work order' : APP.lang === 'kk' ? 'Жұмыс наряды' : 'Заказ-наряд'} ${s.wo.id}` : (APP.lang === 'en' ? 'Estimate (17)' : APP.lang === 'kk' ? 'Смета (17)' : 'Смета (17)')}</button>` : ''}${s.executor && TERMINAL(s) && !s.cancelled ? `<button class="btn secondary" data-s="go" data-v="s19" data-deal="sos:${ORDER.sos}:${s.id}">${s.pay ? 'Оплачено · ДЕМО' : 'Подтвердить и оплатить (19)'}</button>` : ''}
      ${can('replace') ? `<button class="btn secondary" data-x="askreplace" data-svc="${s.id}">${xt('replace')}</button>` : ''}
      ${!TERMINAL(s) && ['waiting', 'searching', 'offered', 'accepted', 'enroute', 'onsite', 'estimate', 'received', 'approved'].includes(s.status) ? `<button class="btn secondary" data-x="askcancel" data-svc="${s.id}" ${can('cancel') ? '' : 'disabled'} title="${esc(svcCan(s, 'cancel').why || '')}">${xt('cancelSvc')}</button>` : ''}
      ${!s.executor && !s.cancelled && s.status !== 'waiting' ? `<button class="btn secondary" data-s="go" data-v="s15">${sx('openOffers')}</button>` : ''}</div>
    ${s.kind === 'workshop' && !can('cancel') && towSvc() && ['accepted', 'enroute', 'loaded'].includes(towSvc().status) ? `<div class="note">${svg('Info', 14)}${xt('wsLocked')}</div>` : ''}
  </section>`;
}
function render16x() {
  const g = ownerGate('s16');
  let body = g;
  if (!g) {
    if (ORDER.cancelled) body = `<div class="pstat">${svg('X', 18)}<div><b>${sx('cancelled')}</b> · #${ORDER.sos}</div></div><button class="btn primary" data-s="newreq">${sx('newReq')}</button>`;
    else {
      const sv = ORDER.services || [], tot = orderTotals();
      const doneN = sv.filter((s) => !s.cancelled && TERMINAL(s)).length, leftN = sv.filter((s) => !s.cancelled && !TERMINAL(s)).length;
      body = `${online() ? '' : `<div class="aerr off">${svg('WifiOff', 18)}<div>${esc(sx('stale', hhmm(ORDER.updatedAt)))}</div></div>`}
        <div class="note">${svg('Info', 14)}${xt('demoReq')}</div>
        <div class="pcard"><span class="eyebrow">${xt('totals')} · ${xt('done')}: ${doneN} · ${xt('left')}: ${leftN}</span><div class="calc"><span>${xt('price')}</span><span>${tg(tot.price)}</span><span>${xt('fee', pct(RATES.riderFee))}</span><span>${tg(tot.fee)}</span><span class="tot">${xt('total')}</span><span class="tot">${tg(tot.total)}</span></div><small class="sxmuted">${xt('totalsNote')}</small></div>
        ${ORDER.status === 'closed' ? `<div class="pstat">${svg('CircleCheck', 18)}<div>${xt('allClosed')}</div></div><button class="btn primary" data-s="newreq">${sx('newReq')}</button>` : ''}
        <span class="eyebrow">${xt('svcList')}</span>${sv.map(svcStatusBlock).join('')}
        ${needTowAgain() ? `<div class="pstat">${svg('Truck', 18)}<div>${xt('towAgainLead')}</div></div><button class="btn primary" data-x="towagain" ${online() ? '' : 'disabled'}>${xt('towAgain')}</button>` : ''}
        <div class="note">${svg('Info', 14)}${sx('next17')}</div>
        ${ORDER.status !== 'closed' ? `<button class="btn secondary" data-x="askcancelall">${xt('cancelAll')}</button>` : ''}${testToolsX()}`;
    }
  }
  return sosHead(xt('orderStatus'), `ЭКРАН 16 · #${ORDER.sos} · ${xt('demoBadge')}`, 's16', { back: 'back' }) + `<div class="pbody aform">${body}</div>${xmodal()}`;
}
const xmodal = () => (X_MODAL ? `<div class="sxmodal" role="dialog" aria-modal="true"><div class="sxcard">${X_MODAL}</div></div>` : (SOS_MODAL ? modal() : ''));
Object.assign(SCREEN_RENDER, { '14': render14x, '15': render15x, '16': render16x });

/* ---------- 7. Действия ---------- */
page.addEventListener('input', (e) => { if (e.target.dataset.xf === 'dest') { DRAFT.dest = e.target.value; persistDraft(); } });
page.addEventListener('toggle', (e) => { if (e.target.classList && e.target.classList.contains('sxtest')) X_TEST_OPEN = e.target.open; }, true);
page.addEventListener('click', (e) => {
  const b = e.target.closest('[data-x]'); if (!b) return;
  const a = b.dataset.x, v = b.dataset.v, svc = svcById(b.dataset.svc);
  const close = () => { X_MODAL = null; };
  if (a === 'scenario') { DRAFT.scenario = v; persistDraft(); SOS_ERR = ''; rr(); }
  else if (a === 'send') sendX();
  else if (a === 'sort') { SORT = v; rr(); }
  else if (a === 'expand') { svcDo(svc, 'expand'); rr(); }
  else if (a === 'pick') { const o = svc.offers.find((x) => x.by === v), t = offerTotal(o); X_MODAL = `<h3>${esc(xt('confirmChoose', exName(v)))}</h3><div class="calc"><span>${xt('price')}</span><span>${tg(o.price)}</span><span>${xt('fee', pct(RATES.riderFee))}</span><span>${tg(t.fee)}</span><span class="tot">${xt('total')}</span><span class="tot">${tg(t.total)}</span></div><p class="sxlead">${xt('confirmLead')}</p><button class="btn primary" data-x="dopick" data-svc="${svc.id}" data-v="${v}">${xt('yes')}</button><button class="btn secondary" data-x="close">${xt('no')}</button>`; rr(); }
  else if (a === 'dopick') { close(); if (svcDo(svc, 'accept', APP.user, { by: v })) { const left = ORDER.services.some((s) => !s.cancelled && !s.executor && s.status !== 'waiting'); go(left ? 's15' : 's16', { replace: true }); } else rr(); }
  else if (a === 'pickws') { X_MODAL = `<h3>${esc(xt('confirmWs', exName(v)))}</h3><p class="sxlead">${xt('confirmWsLead')}</p><button class="btn primary" data-x="dopickws" data-svc="${svc.id}" data-v="${v}">${xt('yes')}</button><button class="btn secondary" data-x="close">${xt('no')}</button>`; rr(); }
  else if (a === 'dopickws') { close(); chooseWorkshopFromMobile(svc, v); rr(); }
  else if (a === 'approve') { svcDo(svc, 'approve'); rr(); }
  else if (a === 'askcancel') { X_MODAL = `<h3>${esc(xt('confirmCancelSvc', svcTitle(svc)))}</h3><p class="sxlead">${xt('cancelLead')}</p><button class="btn danger" data-x="docancel" data-svc="${svc.id}">${xt('cancelSvc')}</button><button class="btn secondary" data-x="close">${xt('no')}</button>`; rr(); }
  else if (a === 'docancel') { close(); svcDo(svc, 'cancel'); rr(); }
  else if (a === 'askreplace') { X_MODAL = `<h3>${esc(xt('confirmReplace', exName(svc.executor)))}</h3><p class="sxlead">${xt('replaceLead')}</p><button class="btn primary" data-x="doreplace" data-svc="${svc.id}">${xt('replace')}</button><button class="btn secondary" data-x="close">${xt('no')}</button>`; rr(); }
  else if (a === 'doreplace') { close(); if (svcDo(svc, 'replace')) go('s15'); else rr(); }
  else if (a === 'askcancelall') { X_MODAL = `<h3>${esc(sx('confirmCancel', ORDER.sos))}</h3><p class="sxlead">${sx('cancelLead')}</p><button class="btn danger" data-x="docancelall">${xt('cancelAll')}</button><button class="btn secondary" data-x="close">${xt('no')}</button>`; rr(); }
  else if (a === 'docancelall') { close(); if (!online()) { toast('Нет интернета — отмена не отправлена'); return rr(); } (ORDER.services || []).forEach((s) => { if (!TERMINAL(s)) s.cancelled = true; }); ORDER.cancelled = true; ORDER.log.push({ key: 'cancel', by: APP.user, at: new Date().toISOString() }); rr(); }
  else if (a === 'towagain') { if (needTowAgain() && online()) { const tw = newService('tow', { dest: { type: 'workshop', ref: wsSvc().executor } }); ORDER.services.push(tw); match(tw); refreshParent(); go('s15'); } }
  else if (a === 'close') { close(); rr(); }
  else if (a === 'test') { svcDo(svc, b.dataset.k, v); rr(); }
});
Object.assign(window.__frame, { svcPrice, KIND_ACTS, PROV, match, svcCan, svcDo, svcById, orderTotals, chooseWorkshopFromMobile, sosRoute });
