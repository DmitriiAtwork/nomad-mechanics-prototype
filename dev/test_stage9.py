import asyncio, json, sys, os, re
OUTDIR=sys.argv[1]
exec(open('test_stage31.py').read().split('\nasync def m():')[0])
OUT=OUTDIR; os.makedirs(OUT,exist_ok=True)
async def as_(pg,u,role=None):
  await pg.evaluate(F+f".switchParticipant('{u}')"); await pg.wait_for_timeout(200)
  if role: await pg.evaluate(F+f".setRole('{role}')"); await pg.wait_for_timeout(150)
  await pg.evaluate("(()=>{const d=document.querySelector('.drawer.on [data-act=dclose]');d&&d.click()})()"); await pg.wait_for_timeout(60)
async def svc(pg,kind): return await ev(pg,F+f".ORDER_RAW.services.find(s=>s.kind==='{kind}')")
async def sel(pg,kind):
  sos=await ev(pg,F+".ORDER_RAW.sos"); sid=(await svc(pg,kind))['id']; await ev(pg,F+f".w8Sel('{sos}:{sid}')"); return f'sos:{sos}:{sid}'
async def offer(pg,price='16000',eta='25',item_idx=0):
  await pg.fill('#w8-price',price); await pg.fill('#w8-eta',eta); await click(pg,f'[data-w8=item] >> nth={item_idx}'); await click(pg,'[data-w8=send]',200)
async def go(pg,r): await hs(pg,'s03',60); await hs(pg,r,150)
async def dl(pg,key): return await ev(pg,F+f".f9Deal('{key}')")
async def dsel(pg,key): await ev(pg,F+f".d6Sel('{key}')")
async def lines(pg,L):
  """заполнить конструктор: L — список (kind,name,price); первая позиция уже есть"""
  n=await ev(pg,"document.querySelectorAll('.f9line').length")
  for i,(k,nm,pr) in enumerate(L):
    if i>=n: await click(pg,f'[data-f9=ladd][data-v={k}]',120)
    await click(pg,f'[data-f9=lkind][data-i="{i}"][data-v={k}]',60)
    await pg.fill(f'#f9-n{i}',nm); await pg.fill(f'#f9-p{i}',str(pr)); await pg.wait_for_timeout(40)
OVF="""()=>{const d=document.documentElement;const b=document.querySelector('.page.on .pbody');const W=d.clientWidth;
  const bad=[...document.querySelectorAll('.page.on *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>W+1&&!e.closest('.sxchips')}).slice(0,3).map(e=>e.className||e.tagName);
  return {doc:d.scrollWidth-d.clientWidth,body:b?b.scrollWidth-b.clientWidth:0,bad}}"""
TESTBTN="(()=>[...document.querySelectorAll('[data-d6=ex],[data-x=test]')].length)()"
async def assign_mobile(pg,cat='electric',price='16000'):
  """райдер создаёт SOS, Askar откликается через 42–44, райдер выбирает на 15, Askar: выехал, на месте — всё действиями своих сторон"""
  await as_(pg,'ilya','rider'); await request(pg,'mobile',cat); sos=await ev(pg,F+".ORDER_RAW.sos")
  await as_(pg,'askar','mechanic'); await go(pg,'s42'); await click(pg,'.page .w8row',200); await click(pg,'.page [data-go=s44]',200); await offer(pg,price,'25')
  await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'askar')
  await as_(pg,'askar','mechanic'); await go(pg,'s41'); await click(pg,'.page .w8row[data-go=s45]',200); await click(pg,'[data-w8=act]',150); await click(pg,'[data-w8=act]',150)
  return sos, f"sos:{sos}:{(await svc(pg,'mobile'))['id']}"
LONG='Проверил проводку от замка до блока: окисление на разъёме датчика, предохранитель цепи зажигания перегорел, изоляция жгута под баком перетёрта. '*3
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=await page(b,U,390,844); await pg.evaluate("localStorage.clear()")
    # ---------- A. Сквозной путь без кнопок от имени другой стороны ----------
    sos,key=await assign_mobile(pg)
    ok('A_demo_ids', sos=='SOS-45210', sos)
    await go(pg,'s45'); ok('A_45_to_47_48', await ev(pg,f"!!document.querySelector('.page [data-go=s47][data-deal=\"{key}\"]')") and await ev(pg,f"!!document.querySelector('.page [data-go=s48][data-deal=\"{key}\"]')"))
    await go(pg,'s46'); await click(pg,'[data-w8=dg][data-k=elec][data-v=bad]'); await pg.fill('#w8-text','Окисление разъёма датчика, перегорел предохранитель'); await click(pg,'[data-w8=fix]',200)
    await click(pg,'.page [data-go=s47]',200); t=await txt(pg)
    ok('A_47_opens_from_46', await cur(pg)=='s47' and await ev(pg,F+".f9Ctx()")==key and 'EST-45210-1' in t and 'Ilya Sorokin' in t and 'Диагностика (46): Окисление' in t, t[:300])
    ok('A_47_tab_work', await ev(pg,"document.querySelector('.nav button.on')?.dataset.tab") in (None,'work'))
    ok('A_47_prefill_offer_price', await ev(pg,"document.querySelector('#f9-p0').value")=='16000')
    await click(pg,'[data-f9=ladd][data-v=work]',120); await click(pg,'[data-f9=esend]',150)
    ok('A_47_validation_name', 'Позиция 2: укажите название' in await txt(pg) and (await dl(pg,key))['ver']==[])
    await pg.fill('#f9-n1','Замена предохранителя и зачистка разъёма'); await pg.fill('#f9-p1','0'); await click(pg,'[data-f9=esend]',150)
    ok('A_47_validation_price', 'цена — целое число от 1 до 1 000 000' in await txt(pg))
    await pg.fill('#f9-p1','8a000'); ok('A_47_numeric_only', await ev(pg,"document.querySelector('#f9-p1').value")=='8000')
    await click(pg,'[data-f9=ladd][data-v=part]',120); await pg.fill('#f9-n2','Предохранитель 15 А, контакт-спрей'); await pg.fill('#f9-p2','1500')
    t=await txt(pg)
    ok('A_47_live_calc', '25 500 ₸' in t and '1 275 ₸' in t and '26 775 ₸' in t and '2 550 ₸' in t and '22 950 ₸' in t and 'V1.2' in t, re.findall(r'[\d ]+ ₸',t)[:12])
    await go(pg,'s45'); await go(pg,'s47'); ok('A_47_draft_kept', await ev(pg,"document.querySelectorAll('.f9line').length")==3 and await ev(pg,"document.querySelector('#f9-n2').value")=='Предохранитель 15 А, контакт-спрей')
    await pg.screenshot(path=f'{OUT}/390_47_constructor.png', full_page=True)
    await click(pg,'[data-f9=esend]',200); d=await dl(pg,key); t=await txt(pg)
    ok('A_47_sent_v1', d['st']=='estimate' and len(d['ver'])==1 and d['ver'][0]['amount']==25500 and [l['kind'] for l in d['ver'][0]['lines']]==['work','work','part'] and 'Ждём согласия заказчика' in t, json.dumps(d['ver']))
    ok('A_47_no_start_before_approve', (await ev(pg,F+f".d6Can('{key}','start','askar')"))['ok'] is False)
    # 48 ↔ 22
    await click(pg,'.page [data-go=s48]',200); await pg.fill('#f9-in','Смету отправил, после согласования начну'); await click(pg,'[data-f9=send]',200)
    ok('A_48_sent', (await dl(pg,key))['msgs'][-1]==['exe','Смету отправил, после согласования начну'] and await ev(pg,"document.querySelector('#f9-in').value")=='')
    ok('A_48_tab_chat', await ev(pg,"document.querySelector('.nav button.on')?.dataset.tab")=='chat')
    await pg.screenshot(path=f'{OUT}/390_48_chat.png', full_page=True)
    await as_(pg,'ilya','rider'); await dsel(pg,key); await go(pg,'s22'); t=await txt(pg)
    ok('A_22_same_dialog_real_sender', 'Смету отправил, после согласования начну' in t and 'Askar Nurlanov' in t.split('Смету отправил')[0][-40:] and 'ТЕСТ · исполнитель' not in t and 'EST-45210-1, версия 1: 25 500 ₸' in t)
    await pg.fill('#d6-in','Согласую, приступайте'); await click(pg,'[data-d6=send]',200)
    await as_(pg,'askar','mechanic'); await go(pg,'s21'); t=await txt(pg)
    ok('A_21_exec_unread', await ev(pg,f"document.querySelector('.page .d6row[data-deal=\"{key}\"] .d6badge')?.textContent")=='1' and 'вы исполнитель → 48' in t)
    await click(pg,f'.page .d6row[data-deal="{key}"]',200); ok('A_21_to_48', await cur(pg)=='s48' and 'Согласую, приступайте' in await txt(pg))
    await click(pg,'[data-act=pback]',200); ok('A_48_back_to_21', await cur(pg)=='s21' and not await ev(pg,f"document.querySelector('.page .d6row[data-deal=\"{key}\"] .d6badge')"))
    # 17: заказчик согласует ту же версию
    await as_(pg,'ilya','rider'); await dsel(pg,key); await go(pg,'s17'); t=await txt(pg)
    ok('A_17_same_lines_total', 'Замена предохранителя и зачистка разъёма' in t and 'Предохранитель 15 А, контакт-спрей' in t and '26 775 ₸' in t and 'ВЕРСИЯ 1' in t)
    await click(pg,'[data-d6=approve]',200); d=await dl(pg,key)
    ok('A_17_approved_wo', d['st']=='approved' and d['ok']==[1] and d['wo']=='WO-1202-045', json.dumps(d)[:200])
    # 49: тот же заказ-наряд, старт, чек-лист
    await as_(pg,'askar','mechanic'); await go(pg,'s45'); await click(pg,'.page [data-go=s49]',200); t=await txt(pg)
    ok('A_49_same_wo', await cur(pg)=='s49' and 'WO-1202-045' in t and 'по смете v1' in t.lower() and '25 500 ₸' in t and 'чек-лист работ · 0/3' in t.lower(), t[:500])
    ok('A_49_checklist_locked_before_start', await ev(pg,"document.querySelector('[data-f9=chk]').disabled"))
    await click(pg,'[data-f9=start]',200); d=await dl(pg,key); ok('A_49_started', d['st']=='inwork')
    await click(pg,'[data-f9=chk][data-i="0"]',100); await click(pg,'[data-f9=chk][data-i="1"]',100)
    ok('A_49_checklist', 'чек-лист работ · 2/3' in (await txt(pg)).lower())
    await pg.screenshot(path=f'{OUT}/390_49_wo.png', full_page=True)
    # доп. работы: новая версия, цена не меняется до согласия, заказ-наряд тот же
    await click(pg,'.page [data-go=s47]',200); t=await txt(pg)
    ok('A_47_re_mode', 'новая версия 2' in t.lower() and 'WO-1202-045 не пересоздаётся' in t and await ev(pg,"document.querySelectorAll('.f9line').length")==3)
    await click(pg,'[data-f9=esend]',150); ok('A_47_re_unchanged_refused', 'Позиции не изменились' in await txt(pg) and len((await dl(pg,key))['ver'])==1)
    await click(pg,'[data-f9=ladd][data-v=part]',120); await pg.fill('#f9-n3','Участок жгута проводки'); await pg.fill('#f9-p3','6000'); await click(pg,'[data-f9=esend]',200)
    d=await dl(pg,key); ok('A_47_v2_pending_price_kept', d['st']=='estimate' and len(d['ver'])==2 and d['ver'][1]['amount']==31500 and d['price']==25500 and d['wo']=='WO-1202-045', json.dumps(d)[:300])
    await go(pg,'s49'); t=await txt(pg)
    ok('A_49_v2_blocks_work', 'v2 на согласовании' in t.lower() and 'начать или завершить работы сейчас нельзя' in t and not await ev(pg,"!!document.querySelector('.page [data-go=s50]')"))
    await dsel(pg,key); await go(pg,'s50'); ok('A_50_blocked_while_pending', 'Завершение — после начала работ' in await txt(pg) and not await ev(pg,"!!document.querySelector('[data-f9=done]')"))
    r=await ev(pg,F+f".d6Can('{key}','complete','askar')"); ok('A_complete_refused_unapproved', r['ok'] is False)
    await as_(pg,'ilya','rider'); await dsel(pg,key); await go(pg,'s17'); t=await txt(pg)
    ok('A_17_shows_update', 'было 25 500 ₸ (v1), стало 31 500 ₸ (v2)' in t)
    await click(pg,'[data-d6=approve]',200); d=await dl(pg,key)
    ok('A_17_v2_resume_inwork', d['st']=='inwork' and d['ok']==[1,2] and d['price']==31500 and d['wo']=='WO-1202-045')
    await go(pg,'s16'); t=await txt(pg); ok('A_16_consistent', 'ремонт' in t.lower() or 'выполня' in t.lower(), t[:600])
    # 50: завершение исполнителем
    await as_(pg,'askar','mechanic'); await dsel(pg,key); await go(pg,'s49'); await click(pg,'.page [data-go=s50]',200)
    ok('A_50_prefill_diag', (await ev(pg,"document.querySelector('#f9-rt').value")).startswith('Окисление разъёма') and 'не отмечено позиций: 2' in await txt(pg))
    await pg.fill('#f9-rt','ok'); await click(pg,'[data-f9=done]',150); ok('A_50_validation_text', 'Заключение: минимум 10 символов' in await txt(pg))
    await pg.fill('#f9-rt','Заменён предохранитель, зачищен разъём датчика, восстановлен участок жгута. Двигатель запускается.'); await click(pg,'[data-f9=done]',150)
    ok('A_50_validation_km', 'Пробег: целое число' in await txt(pg) and (await dl(pg,key))['st']=='inwork')
    await pg.fill('#f9-km','24 650'); ok('A_50_km_digits', await ev(pg,"document.querySelector('#f9-km').value")=='24650')
    await pg.fill('#f9-rr','Через 1 000 км проверить зарядку')
    await pg.screenshot(path=f'{OUT}/390_50_completion.png', full_page=True)
    await click(pg,'[data-f9=done]',200); d=await dl(pg,key); t=await txt(pg)
    ok('A_50_done_result', d['st']=='done' and d['result']['km']==24650 and d['result']['wo']=='WO-1202-045' and 'Ждём подтверждения результата заказчиком' in t and 'Через 1 000 км' in t)
    await click(pg,'.page [data-go=s51]',200); t=await txt(pg)
    ok('A_51_waiting', 'Ждём подтверждения результата и демо-оплаты' in t and 'Механик оплату не создаёт' in t and '33 075 ₸' in t and not await ev(pg,"!!document.querySelector('[data-f9=rate]')"))
    r=await ev(pg,F+f".d6Do('{key}','pay','askar')"); ok('A_exec_cannot_pay', r is False and (await dl(pg,key))['pay'] is None)
    await pg.screenshot(path=f'{OUT}/390_51_waiting.png', full_page=True)
    # 18/19: заказчик видит результат, подтверждает и платит
    await as_(pg,'ilya','rider'); await dsel(pg,key); await go(pg,'s18'); t=await txt(pg)
    ok('A_18_result', 'результат работ · wo-1202-045' in t.lower() and '24 650 км' in t and 'Через 1 000 км проверить зарядку' in t)
    await go(pg,'s19'); await click(pg,'[data-d6=confirm]',200); await click(pg,'[data-d6=pay]',250); d=await dl(pg,key)
    ok('A_19_paid', d['confirmed'] and d['pay']['total']==33075 and d['pay']['payout']==28350 and d['pay']['commission']==3150, json.dumps(d['pay']))
    pid=d['pay']['id']
    await go(pg,'s20'); await click(pg,'[data-d6=star][data-v="5"]',80); await click(pg,'[data-d6=review]',200)
    await go(pg,'s36'); await click(pg,'[data-p=tab36][data-v=pay]',150); t=await txt(pg); ok('A_36_payment', pid in t and '33 075 ₸' in t)
    await click(pg,'[data-p=tab36][data-v=history]',150); t=await txt(pg)
    await go(pg,'s34'); t=await txt(pg)
    ok('A_34_history_result_once', t.count('Результат: пробег 24 650 км')==1, t[t.lower().find('сервисная история'):][:500])
    # 51: тот же платёж, комиссия, выплата, оценка клиента
    await as_(pg,'askar','mechanic'); await dsel(pg,key); await go(pg,'s51'); t=await txt(pg)
    ok('A_51_same_payment', pid in t and '33 075 ₸' in t and '1 575 ₸' in t and '31 500 ₸' in t and '−3 150 ₸' in t and '28 350 ₸' in t and 'деньги не поступают' in t and 'Заказчик оценил вас: ★ 5' in t, t[:900])
    ok('A_51_rate_needs_stars', await ev(pg,"document.querySelector('[data-f9=rate]').disabled") and 'Поставьте оценку от 1 до 5' in await txt(pg))
    await click(pg,'[data-f9=star][data-v="4"]',80); await pg.fill('#f9-rv','Чётко описал проблему'); await click(pg,'[data-f9=rate]',200)
    d=await dl(pg,key); ok('A_51_rated_once', d['reviewE']['stars']==4 and 'Вы оценили клиента: ★ 4' in await txt(pg) and not await ev(pg,"!!document.querySelector('[data-f9=rate]')"))
    r=await ev(pg,F+f".d6Do('{key}','reviewE','askar',{{stars:1}})"); ok('A_51_no_duplicate_rating', r is False and (await dl(pg,key))['reviewE']['stars']==4)
    await pg.screenshot(path=f'{OUT}/390_51_paid.png', full_page=True)
    ok('A_no_test_events_used', not [m for m in (await dl(pg,key))['msgs'] if 'ТЕСТ' in m[1]] and await ev(pg,F+f".d6All().find(x=>x.key==='{key}').msgs")>0)
    await go(pg,'s41'); ok('A_41_link_49_list', await ev(pg,"!!document.querySelector('.page .w8fut[data-go=s49]')"))
    await click(pg,'.page .w8fut[data-go=s49]',200); t=await txt(pg)
    ok('A_49_from_41_list', await cur(pg)=='s49' and 'ВЫБЕРИТЕ ЗАКАЗ' in t and await ev(pg,f"!!document.querySelector('.page .d6row[data-deal=\"{key}\"]')"))
    # ---------- B. Права и прямые ссылки ----------
    for r in ['s47','s48','s49','s50','s51']:
      pg2=await page(b,U+'#'+r,390,844); await pg2.evaluate(F+".setRole('mechanic')"); await go(pg2,r); t=await txt(pg2)
      ok(f'B_direct_{r}_no_context', 'Заказ не выбран' in t and 'Прямая ссылка не открывает чужие' in t and await pg2.inner_text('.page .phead h2')==await ev(pg2,F+f".SCREENS.find(s=>s.n==='{r[1:]}').t"), t[:200]); await pg2.close()
    await as_(pg,'ruslan','mechanic'); await dsel(pg,key)
    for r in ['s47','s48','s49','s50','s51']:
      await go(pg,r); ok(f'B_{r}_not_participant', 'Нет доступа к заказу' in await txt(pg))
    await as_(pg,'ilya','mechanic'); await dsel(pg,key)
    for r,pair in [('s47','s17'),('s48','s22'),('s49','s18'),('s51','s19')]:
      await go(pg,r); ok(f'B_{r}_requester_redirect', 'ВЫ ЗАКАЗЧИК' in await txt(pg) and await ev(pg,f"!!document.querySelector('.page [data-go={pair}][data-deal=\"{key}\"]')"))
    await as_(pg,'askar','rider'); await dsel(pg,key); await go(pg,'s47'); ok('B_rider_role_guard', 'Экран роли MECHANIC' in await txt(pg))
    # ---------- C. Мастерская + эвакуатор: соседняя услуга изолирована, эвакуация без сметы ----------
    await as_(pg,'ilya','rider'); await request(pg,'tow_workshop','electric')
    await as_(pg,'steppe','mechanic'); await sel(pg,'workshop'); await go(pg,'s44'); await offer(pg,'10000','3')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'steppe')
    await as_(pg,'alatau','mechanic'); await sel(pg,'tow'); await go(pg,'s44'); await offer(pg,'22000','40')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'alatau')
    sos2=await ev(pg,F+".ORDER_RAW.sos"); wk=f"sos:{sos2}:{(await svc(pg,'workshop'))['id']}"; tk=f"sos:{sos2}:{(await svc(pg,'tow'))['id']}"
    await as_(pg,'steppe','mechanic'); await dsel(pg,wk); await go(pg,'s47'); t=await txt(pg)
    ok('C_ws_estimate_after_receive', 'Смета — после приёмки мотоцикла' in t and not await ev(pg,"!!document.querySelector('[data-f9=esend]')"))
    await as_(pg,'alatau','mechanic'); await dsel(pg,tk); await go(pg,'s47'); ok('C_tow_no_estimate', 'У эвакуации нет ремонтной сметы' in await txt(pg) and not await ev(pg,"!!document.querySelector('.page [data-go=s49]')"))
    await sel(pg,'tow'); await go(pg,'s45')
    for _ in range(3): await click(pg,'[data-w8=act]',150)
    ok('C_45_tow_to_51', await ev(pg,f"!!document.querySelector('.page [data-go=s51][data-deal=\"{tk}\"]')"))
    await click(pg,'.page [data-go=s51]',200); t=await txt(pg); ok('C_tow_51_waiting', 'Мотоцикл доставлен' in t and 'по принятому предложению' in t.lower() and '23 100 ₸' in t)
    await as_(pg,'steppe','mechanic'); await sel(pg,'workshop'); await go(pg,'s45'); await click(pg,'[data-w8=act]',150); await click(pg,'.page [data-go=s47]',200)
    ok('C_ws_prefill', await ev(pg,"document.querySelector('#f9-n0').value")=='Диагностика и ремонт в мастерской')
    tb=await dl(pg,tk); await lines(pg,[('work','Диагностика и ремонт в мастерской','10000'),('part','Реле стартера','7000')]); await click(pg,'[data-f9=esend]',200)
    ta=await dl(pg,tk); w=await dl(pg,wk)
    ok('C_neighbor_isolated', w['ver'][0]['amount']==17000 and ta['ver']==[] and ta['msgs']==tb['msgs'] and ta['price']==22000, json.dumps([w['ver'],ta['price']]))
    await as_(pg,'ilya','rider'); await dsel(pg,tk); await go(pg,'s19'); await click(pg,'[data-d6=confirm]',150); await click(pg,'[data-d6=pay]',200)
    await as_(pg,'alatau','mechanic'); await dsel(pg,tk); await go(pg,'s51'); t=await txt(pg); tp=(await dl(pg,tk))['pay']
    ok('C_tow_51_paid', tp['id'] in t and '23 100 ₸' in t and '19 800 ₸' in t and (await dl(pg,wk))['pay'] is None)
    # ---------- D. Замена исполнителя: архив отдельно от нового назначения ----------
    await as_(pg,'ilya','rider'); await request(pg,'mobile','chain'); sos3=await ev(pg,F+".ORDER_RAW.sos")
    await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s44'); await offer(pg,'15000','20')
    await as_(pg,'ruslan','mechanic'); await sel(pg,'mobile'); await go(pg,'s44'); await offer(pg,'14000','15')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'askar')
    k3=f"sos:{sos3}:{(await svc(pg,'mobile'))['id']}"
    await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s45'); await click(pg,'[data-w8=act]',150); await click(pg,'[data-w8=act]',150)
    await dsel(pg,k3); await go(pg,'s47'); await lines(pg,[('work','Замена цепи','15000'),('part','Цепь 520','30000')]); await click(pg,'[data-f9=esend]',200)
    await go(pg,'s48'); await pg.fill('#f9-in','Цепь есть в наличии'); await click(pg,'[data-f9=send]',200)
    await as_(pg,'ilya','rider'); sid=(await svc(pg,'mobile'))['id']; await go(pg,'s16'); await click(pg,f'[data-x=askreplace][data-svc={sid}]'); await click(pg,f'[data-x=doreplace][data-svc={sid}]',250); await pick(pg,'ruslan')
    old=await dl(pg,k3+':old1'); new=await dl(pg,k3)
    ok('D_archive_split', old and old['exe']=='askar' and len(old['ver'])==1 and any('Цепь есть в наличии' in m[1] for m in old['msgs']) and new['exe']=='ruslan' and new['ver']==[] and not any('Цепь есть' in m[1] for m in new['msgs']), json.dumps([old and old['ver'],new['msgs']])[:300])
    await as_(pg,'askar','mechanic'); await go(pg,'s21'); await click(pg,f'.page .d6row[data-deal="{k3}:old1"]',200); t=await txt(pg)
    ok('D_old_exec_48_archive_readonly', await cur(pg)=='s48' and 'Архив прежнего назначения' in t and 'Цепь есть в наличии' in t and not await ev(pg,"!!document.querySelector('#f9-in')"))
    await dsel(pg,k3+':old1'); await go(pg,'s47'); ok('D_old_exec_47_archive', 'АРХИВ' in await txt(pg) and not await ev(pg,"!!document.querySelector('[data-f9=esend]')"))
    await dsel(pg,k3); await go(pg,'s47'); ok('D_old_exec_new_deal_blocked', 'Нет доступа к заказу' in await txt(pg))
    await as_(pg,'ruslan','mechanic'); await sel(pg,'mobile'); await go(pg,'s45'); await click(pg,'[data-w8=act]',150); await click(pg,'[data-w8=act]',150)
    await dsel(pg,k3); await go(pg,'s47')
    ok('D_new_exec_clean_draft', await ev(pg,"document.querySelectorAll('.f9line').length")==1 and await ev(pg,"document.querySelector('#f9-p0').value")=='14000' and 'Версии сметы' not in await txt(pg))
    # ---------- E. Без сети ----------
    await net(pg,False); await go(pg,'s47'); await pg.fill('#f9-n0','Офлайн: замена цепи'); t=await txt(pg)
    ok('E_offline_47_draft_send_disabled', await ev(pg,"document.querySelector('[data-f9=esend]').disabled") and 'не уйдёт автоматически' in t and (await dl(pg,k3))['ver']==[])
    await go(pg,'s48'); await pg.fill('#f9-in','офлайн-черновик'); ok('E_offline_48_send_disabled', await ev(pg,"document.querySelector('[data-f9=send]').disabled") and 'Нет интернета' in await txt(pg))
    await net(pg,True); await dsel(pg,k3); await go(pg,'s47')
    ok('E_no_autosend', (await dl(pg,k3))['ver']==[] and await ev(pg,"document.querySelector('#f9-n0').value")=='Офлайн: замена цепи' and not any(m[1]=='офлайн-черновик' for m in (await dl(pg,k3))['msgs']))
    # офлайн на 49/50/51 — по сделке A
    s4,k4=await assign_mobile(pg)
    await dsel(pg,k4); await go(pg,'s47'); await lines(pg,[('work','Ремонт проводки','16000')]); await click(pg,'[data-f9=esend]',200)
    await as_(pg,'ilya','rider'); await dsel(pg,k4); await go(pg,'s17'); await click(pg,'[data-d6=approve]',200)
    await as_(pg,'askar','mechanic'); await net(pg,False); await dsel(pg,k4); await go(pg,'s49')
    ok('E_offline_49_start_disabled', await ev(pg,"document.querySelector('[data-f9=start]').disabled") and (await dl(pg,k4))['st']=='approved')
    await net(pg,True); await click(pg,'[data-f9=start]',200); await net(pg,False); await dsel(pg,k4); await go(pg,'s49'); await click(pg,'[data-f9=chk][data-i="0"]',100)
    ok('E_offline_49_checklist_local', 'чек-лист работ · 1/1' in (await txt(pg)).lower())
    await go(pg,'s50'); await pg.fill('#f9-rt','Офлайн-черновик заключения по ремонту'); await pg.fill('#f9-km','1200')
    ok('E_offline_50_draft_done_disabled', await ev(pg,"document.querySelector('[data-f9=done]').disabled"))
    await net(pg,True); await dsel(pg,k4); await go(pg,'s50')
    ok('E_50_draft_kept_no_autocomplete', (await dl(pg,k4))['st']=='inwork' and await ev(pg,"document.querySelector('#f9-km').value")=='1200')
    await click(pg,'[data-f9=done]',200)
    await as_(pg,'ilya','rider'); await dsel(pg,k4); await go(pg,'s19'); await click(pg,'[data-d6=confirm]',150); await click(pg,'[data-d6=pay]',200)
    await as_(pg,'askar','mechanic'); await net(pg,False); await dsel(pg,k4); await go(pg,'s51'); await click(pg,'[data-f9=star][data-v="5"]',80)
    ok('E_offline_51_rate_disabled', await ev(pg,"document.querySelector('[data-f9=rate]').disabled") and 'Нет интернета' in await txt(pg))
    await net(pg,True)
    # ---------- F. Регрессия связей ранее принятых этапов ----------
    await as_(pg,'ilya','rider'); await go(pg,'s21'); ok('F_rider_21_lists', await ev(pg,"document.querySelectorAll('.page .d6row').length")>=4)
    await as_(pg,'askar','mechanic'); await go(pg,'s21'); t=await txt(pg)
    ok('F_mech_21_exec_section', 'работа исполнителя' in t.lower() and await ev(pg,"[...document.querySelectorAll('.page [data-go]')].map(e=>e.dataset.go)[0]")=='s48')
    ok('no_page_errors', not pg.errs, str(pg.errs[:3])); await pg.close()
    # ---------- G. Ширины × темы ----------
    b2=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'],ignore_default_args=['--hide-scrollbars'])
    for w,h in [(320,640),(360,740),(390,844),(440,956),(1440,900)]:
      for theme in ['dark','light']:
        pg=await page(b2,U,w,h,1 if w>900 else 2,w<900)
        if theme=='light': await hs(pg,'s35',150); await click(pg,'.page [data-theme=light]',200)
        s,k=await assign_mobile(pg); bad={}; vis={}
        await dsel(pg,k); await go(pg,'s47'); await lines(pg,[('work','Выезд, диагностика и ремонт электропроводки с заменой разъёмов','16000'),('part','Комплект предохранителей и термоусадки разных диаметров','2500')])
        o=await ev(pg,OVF)
        if o['doc']>0 or o['body']>0 or o['bad']: bad['s47']=o
        vis['s47']=await ev(pg,"(()=>{const e=document.querySelector('[data-f9=esend]');e.scrollIntoView({block:'nearest'});const q=e.getBoundingClientRect();return q.height>=44&&q.top>=0&&q.bottom<=innerHeight+1?true:[q.top,q.bottom,q.height,innerHeight]})()")
        await pg.screenshot(path=f'{OUT}/{w}_{theme}_s47.png')
        await click(pg,'[data-f9=esend]',150)
        await go(pg,'s48'); await pg.fill('#f9-in',LONG[:900]); await click(pg,'[data-f9=send]',150)
        o=await ev(pg,OVF)
        if o['doc']>0 or o['body']>0 or o['bad']: bad['s48']=o
        await pg.screenshot(path=f'{OUT}/{w}_{theme}_s48.png')
        await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s17'); await click(pg,'[data-d6=approve]',150)
        await as_(pg,'askar','mechanic'); await dsel(pg,k)
        for r in ['s49','s50','s51']:
          if r=='s50': await click(pg,'[data-f9=start]',150) if await ev(pg,"!!document.querySelector('[data-f9=start]')") else None
          await dsel(pg,k); await go(pg,r)
          if r=='s50':
            await pg.fill('#f9-rt',LONG[:900]); await pg.fill('#f9-km','24650')
            vis['s50']=await ev(pg,"(()=>{const e=document.querySelector('[data-f9=done]');e.scrollIntoView({block:'nearest'});const q=e.getBoundingClientRect();return q.height>=44&&q.top>=0&&q.bottom<=innerHeight+1?true:[q.top,q.bottom,q.height,innerHeight]})()")
          o=await ev(pg,OVF)
          if o['doc']>0 or o['body']>0 or o['bad']: bad[r]=o
          await pg.screenshot(path=f'{OUT}/{w}_{theme}_{r}.png')
          if r=='s50':
            await click(pg,'[data-f9=done]',150); await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s19'); await click(pg,'[data-d6=confirm]',120); await click(pg,'[data-d6=pay]',150); await as_(pg,'askar','mechanic')
        o=await ev(pg,OVF)
        if o['doc']>0 or o['body']>0 or o['bad']: bad['s51paid']=o
        await pg.screenshot(path=f'{OUT}/{w}_{theme}_s51_paid.png')
        await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s18'); o=await ev(pg,OVF)
        if o['doc']>0 or o['body']>0 or o['bad']: bad['s18']=o
        await pg.screenshot(path=f'{OUT}/{w}_{theme}_s18_rider.png')
        ok(f'no_overflow_{w}_{theme}', not bad, json.dumps(bad))
        ok(f'cta_visible_{w}_{theme}', all(v is True for v in vis.values()) and len(vis)==2, json.dumps(vis))
        ok(f'no_errors_{w}_{theme}', not pg.errs, str(pg.errs[:2]))
        await pg.close()
    await b2.close(); await b.close()
  json.dump(R,open(f'{OUT}/results.json','w'),ensure_ascii=False,indent=1)
  print('TOTAL',sum(1 for v in R.values() if v[0]),'/',len(R))
asyncio.run(m())
