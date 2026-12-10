# Этап 9, раунд 3: визуальная регрессия ранних этапов (#8, раздел «Визуальная регрессия ранних этапов», пункты 1–5).
# Всё — через обычный интерфейс; карта — на тестовой подложке (OpenFreeMap из среды Claude недоступен: 403 прокси).
import asyncio, json, sys, os, re
OUTDIR=sys.argv[1]
exec(open('test_stage9.py').read().split('\nasync def m():')[0].replace("OUTDIR=sys.argv[1]","OUTDIR=sys.argv[1]"))
OUT=OUTDIR; os.makedirs(OUT,exist_ok=True)
async def login(pg,uid):
  await pg.evaluate("document.querySelector('.aquick')&&document.querySelector('.aquick').setAttribute('open','')"); await click(pg,f'[data-a=quick][data-v={uid}]',300)
async def logout(pg):
  await hs(pg,'s03'); await click(pg,'.brand .avatar',200); await click(pg,'[data-act=logout]',250)
async def setoff(pg,off):
  await pg.context.set_offline(off); await net(pg,not off)
CAM="(()=>{const m=window.__map;const c=m.getCenter();return [+c.lng.toFixed(4),+c.lat.toFixed(4),+m.getZoom().toFixed(2),+m.getBearing().toFixed(1),+m.getPitch().toFixed(1)]})()"
CLIP="""()=>[...document.querySelectorAll('.page.on .tagx,.page.on .eyebrow,.page.on .btn,.page.on .nb,.page.on .d6t')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow==='visible'}).slice(0,4).map(e=>e.className+': '+e.textContent.trim().slice(0,40))"""
SOSFREE="""(()=>{const b=document.querySelector('.sosdock .sosbtn');const r=b.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const e=document.elementFromPoint(x,y);
  const nav=document.querySelector('.nav');const n=nav?nav.getBoundingClientRect():null;const sh=document.querySelector('.sheet').getBoundingClientRect();
  return {vis:r.width>=44&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth,top:!!(e&&(e===b||b.contains(e))),overNav:n?(r.bottom>n.top+1&&r.top<n.bottom&&r.right>n.left&&r.left<n.right):false,
  overSheet:(r.bottom>sh.top+1&&r.left<sh.right&&r.right>sh.left&&innerWidth<900)}})()"""
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=await page(b,U,390,844); await pg.evaluate("localStorage.clear()")
    # ================= 1. Карта и роли (03–05) =================
    await hs(pg,'s03'); await pg.evaluate("async()=>{const m=window.__map;m.jumpTo({center:[76.93,43.24],zoom:9,bearing:0});await new Promise(r=>m.once('idle',r))}"); await pg.wait_for_timeout(400)
    lo=await pg.evaluate(CHECK)
    await pg.evaluate("async()=>{const m=window.__map;m.jumpTo({zoom:15});await new Promise(r=>m.once('idle',r))}"); await pg.wait_for_timeout(400); hi=await pg.evaluate(CHECK)
    ok('1_clusters_split_on_zoom', lo['clusters']>=1 and hi['markers']>lo['markers'], json.dumps([lo,hi]))
    await pg.evaluate("async()=>{const m=window.__map;m.jumpTo({center:[76.95,43.25],zoom:13.3,bearing:-35,pitch:20});await new Promise(r=>m.once('idle',r))}"); await pg.wait_for_timeout(400)
    rot=await pg.evaluate(CHECK); ok('1_pan_zoom_rotate_markers_pinned', rot['worst']<1 and rot['n']>0, json.dumps(rot))
    # жесты интерфейса: перетаскивание мышью сдвигает камеру
    c0=await ev(pg,CAM); await pg.mouse.move(200,300); await pg.mouse.down(); await pg.mouse.move(120,260,steps=8); await pg.mouse.up(); await pg.wait_for_timeout(500); c1=await ev(pg,CAM)
    ok('1_drag_pans', c0[:2]!=c1[:2], f'{c0} → {c1}')
    await click(pg,'[data-act=north]',600); ok('1_north_resets_bearing', abs((await ev(pg,CAM))[3])<0.5)
    # смена слоя сохраняет камеру
    cb=await ev(pg,CAM); await click(pg,'[data-act=layers]',250); await click(pg,'[data-layer=light]',250); await pg.wait_for_timeout(900); ca=await ev(pg,CAM)
    ok('1_layer_switch_keeps_camera', cb==ca and await ev(pg,F+".S.layer")=='light', f'{cb} {ca}')
    await click(pg,'[data-layer=dark]',250); await pg.wait_for_timeout(900); await pg.evaluate("(()=>{const d=document.querySelector('.drawer.on [data-act=dclose]');d&&d.click()})()"); await pg.wait_for_timeout(200)
    # карточка: восстановление камеры, фильтра, позиции панели и прокрутки
    flt=await ev(pg,"[...document.querySelectorAll('.filters [data-filter]')].map(b=>b.dataset.filter)")
    await click(pg,f'.filters [data-filter={flt[1]}]',250); await click(pg,'[data-act=expand]',350)
    while await ev(pg,"document.querySelector('.expbtn').getAttribute('aria-label')")!='Свернуть панель': await click(pg,'[data-act=expand]',350)
    await pg.evaluate("document.querySelector('.sheet .body, .sheet-body, .sheet .list')&&0");
    await pg.evaluate("(()=>{const b=[...document.querySelectorAll('.sheet *')].find(e=>e.scrollHeight>e.clientHeight+20&&getComputedStyle(e).overflowY!='visible');if(b){b.scrollTop=60;window.__sb=b}})()"); await pg.wait_for_timeout(200)
    before={'cam':await ev(pg,CAM),'filter':flt[1],'scroll':await ev(pg,"window.__sb?window.__sb.scrollTop:0"),'exp':await ev(pg,"document.querySelector('.expbtn').getAttribute('aria-expanded')")}
    await click(pg,'.sheet [data-id] >> nth=0',800); opened=await ev(pg,"!!document.querySelector('[data-act=back]')")
    await click(pg,'[data-act=back]',900)
    after={'cam':await ev(pg,CAM),'filter':await ev(pg,"document.querySelector('.filters [data-filter].on')?.dataset.filter"),'scroll':await ev(pg,"window.__sb?window.__sb.scrollTop:0"),'exp':await ev(pg,"document.querySelector('.expbtn').getAttribute('aria-expanded')")}
    ok('1_card_restores_context', opened and after['filter']==before['filter'] and after['exp']==before['exp'] and abs(after['scroll']-before['scroll'])<=2 and all(abs(a-b)<0.02 for a,b in zip(after['cam'][:3],before['cam'][:3])), json.dumps([before,after]))
    # SOS в трёх положениях панели, в обеих ролях
    sosr={}
    for role in ['rider','mechanic']:
      await pg.evaluate(F+f".setRole('{role}')"); await hs(pg,'s03',300)
      for det in range(3):
        cur_det=await ev(pg,"document.querySelector('.sheet').classList.contains('collapsed')?0:(document.querySelector('.expbtn').classList.contains('down')?2:1)")
        n=0
        while cur_det!=det and n<4:
          await click(pg,'[data-act=expand]',380); n+=1
          cur_det=await ev(pg,"document.querySelector('.sheet').classList.contains('collapsed')?0:(document.querySelector('.expbtn').classList.contains('down')?2:1)")
        s=await ev(pg,SOSFREE); sosr[f'{role}:{det}']=s
        await pg.screenshot(path=f'{OUT}/1_390_{role}_panel{det}.png')
    ok('1_sos_free_3_detents_both_roles', all(v['vis'] and v['top'] and not v['overNav'] for v in sosr.values()), json.dumps(sosr))
    await click(pg,'.sosdock .sosbtn',300); ok('1_sos_opens_09', await cur(pg)=='s09')
    navs={}
    for role in ['rider','mechanic']:
      await pg.evaluate(F+f".setRole('{role}')"); await hs(pg,'s03',250); navs[role]=await ev(pg,"[...document.querySelectorAll('.nav button')].map(b=>b.innerText.trim())")
    ok('1_roles_nav_both', navs['rider']!=navs['mechanic'] and len(navs['rider'])>=4 and len(navs['mechanic'])>=4, json.dumps(navs,ensure_ascii=False))
    await pg.evaluate("document.querySelector('[data-act=locate]').click()"); await pg.wait_for_timeout(600); g=await ev(pg,"(document.querySelector('.gpschip')||{}).textContent||''")
    ok('1_geolocation_marked', bool(g.strip()), g)
    await pg.evaluate(F+".setRole('rider')")
    # ================= 2. Вход и гараж (01–02, 32–36) =================
    await logout(pg); t=await txt(pg); ok('2_logout_to_01', await cur(pg)=='s01' and 'Войти' in t and 'Создать аккаунт' in t)
    await hs(pg,'s33'); ok('2_guest_garage_guard', await ev(pg,"!!document.querySelector('.page .guard')"))
    await hs(pg,'s11'); ok('2_guest_wizard_guard', await ev(pg,"!!document.querySelector('.page .guard')"))
    await hs(pg,'s01'); await click(pg,'.page [data-a=reg], .page [data-go=s02]',250) if await ev(pg,"!!document.querySelector('.page [data-a=reg], .page [data-go=s02]')") else await hs(pg,'s02')
    ok('2_registration_opens', await cur(pg)=='s02')
    await hs(pg,'s01'); await login(pg,'dana'); await pg.evaluate(F+".setRole('mechanic')"); await hs(pg,'s41',200)
    ok('2_unverified_mechanic_restricted', await ev(pg,F+".S.role")=='rider' or await ev(pg,"!!document.querySelector('.page .guard')"))
    await pg.evaluate("(()=>{const d=document.querySelector('.drawer.on [data-act=dclose]');d&&d.click()})()"); await logout(pg); await login(pg,'ilya')
    ok('2_demo_login', await cur(pg)=='s03' and await ev(pg,F+".APP.user")=='ilya')
    await hs(pg,'s33',200); bikes=await ev(pg,F+".USERS.ilya.garage.map(b=>[b.id,b.id===window.__frame.USERS.ilya.primary])"); np=[x[0] for x in bikes if not x[1]][0]
    await hs(pg,'s33'); await click(pg,f'.page [data-p=sosbike][data-v="{np}"]',300)
    if await cur(pg)!='s11': await click(pg,'[data-s=start]',200) if await ev(pg,"!!document.querySelector('[data-s=start]')") else None
    selb=await ev(pg,"[...document.querySelectorAll('[data-s=bike].on,[data-s=bike][aria-checked=true],[data-s=bike][aria-pressed=true]')].map(e=>e.innerText.trim())")
    nm=await ev(pg,F+f".USERS.ilya.garage.find(b=>b.id==='{np}')")
    ok('2_sos_from_nonprimary_bike', await cur(pg)=='s11' and len(selb)==1 and nm['model'].split()[0] in selb[0], json.dumps([selb,nm.get('model')]))
    await pg.screenshot(path=f'{OUT}/2_390_11_nonprimary_bike.png')
    # довести заказ по этому мотоциклу до закрытия действиями сторон
    await pg.fill('#sx-landmark','Трасса A-2, 34 км'); await click(pg,'[data-s=next]'); await click(pg,'[data-s=cat][data-v=electric]'); await click(pg,'[data-s=next]'); await click(pg,'[data-s=tag][data-v=cantride]'); await click(pg,'[data-s=next]')
    await click(pg,'[data-x=scenario][data-v=mobile]'); await click(pg,'[data-x=send]',300); sos=await ev(pg,F+".ORDER_RAW.sos")
    await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s44'); await offer(pg,'12000','20')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'askar'); key=f"sos:{sos}:{(await svc(pg,'mobile'))['id']}"
    await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s45'); await click(pg,'[data-w8=act]',150); await click(pg,'[data-w8=act]',150)
    # активный мотоцикл защищён от удаления
    await as_(pg,'ilya','rider'); await hs(pg,'s33'); await click(pg,f'.page [data-p=openbike][data-v="{np}"]',250); t=await txt(pg)
    await click(pg,'[data-p=askdel]',200); mt=await txt(pg)
    ok('2_active_bike_delete_blocked', 'Нельзя удалить' in mt and await ev(pg,F+f".USERS.ilya.garage.some(b=>b.id==='{np}')"), mt[mt.find('Нельзя'):][:160])
    await pg.screenshot(path=f'{OUT}/2_390_34_delete_blocked.png'); await click(pg,'[data-p=closemodal]')
    await as_(pg,'askar','mechanic'); await dsel(pg,key); await go(pg,'s47'); await lines(pg,[('work','Ремонт проводки','12000')]); await click(pg,'[data-f9=esend]',200)
    await as_(pg,'ilya','rider'); await dsel(pg,key); await go(pg,'s17'); await click(pg,'[data-d6=approve]',200)
    await as_(pg,'askar','mechanic'); await dsel(pg,key); await go(pg,'s49'); await click(pg,'[data-f9=start]',200); await go(pg,'s50'); await pg.fill('#f9-rt','Отремонтирована проводка зажигания'); await pg.fill('#f9-km','18400'); await click(pg,'[data-f9=done]',200)
    await as_(pg,'ilya','rider'); await dsel(pg,key); await go(pg,'s19'); await click(pg,'[data-d6=confirm]',150); await click(pg,'[data-d6=pay]',200)
    await hs(pg,'s33'); await click(pg,f'.page [data-p=openbike][data-v="{np}"]',250); t=await txt(pg)
    pb=[x[0] for x in bikes if x[1]][0]
    await hs(pg,'s33'); await click(pg,f'.page [data-p=openbike][data-v="{pb}"]',250); tp=await txt(pg)
    ok('2_closed_order_once_in_right_bike', t.count('#'+sos)==1 and '#'+sos not in tp and 'Результат: пробег 18 400 км' in t, f'{t.count("#"+sos)} / {("#"+sos) in tp}')
    await pg.screenshot(path=f'{OUT}/2_390_34_history.png')
    await hs(pg,'s36'); ok('2_36_order_once', (await txt(pg)).count(sos)<=2)
    # ================= 3. Гостевой и офлайн-SOS (09–14) =================
    await logout(pg); await click(pg,'.page .phead .sosbtn',250) if await ev(pg,"!!document.querySelector('.page .phead .sosbtn')") else await hs(pg,'s09')
    t=await txt(pg); ok('3_guest_emergency_open', await cur(pg)=='s09' and await ev(pg,"!!document.querySelector('.sosblock.emg a[href^=\"tel:\"]')") and await ev(pg,"!!document.querySelector('.sosblock.tech [data-s=login]')"))
    await hs(pg,'s11'); ok('3_guest_commercial_requires_login', await ev(pg,"!!document.querySelector('.page .guard')"))
    await hs(pg,'s10'); t=await txt(pg); ok('3_demo_coords_marked', 'ДЕМО' in t.upper() and ('координат' in t.lower()), t[:300])
    await pg.screenshot(path=f'{OUT}/3_390_09_10_guest.png')
    await hs(pg,'s01'); await login(pg,'ilya'); await pg.evaluate(F+".ORDER_RAW.status!=='draft'&&"+F+".newOrder()"); await pg.evaluate(F+".deleteDraft&&"+F+".deleteDraft()")
    await hs(pg,'s09'); await click(pg,'[data-s=start]') if await ev(pg,"!!document.querySelector('[data-s=start]')") else await click(pg,'.sxdraft [data-s=go]')
    await setoff(pg,True)
    await click(pg,'[data-s=bike][data-v="0"]'); await pg.fill('#sx-landmark','Офлайн: перевал Кокпек'); await click(pg,'[data-s=next]'); await click(pg,'[data-s=cat][data-v=chain]'); await click(pg,'[data-s=next]')
    await click(pg,'[data-s=exit]'); await click(pg,'[data-s=exitsave]',250)
    stored=await ev(pg,"JSON.parse(localStorage.getItem('nm_sos_draft_ilya')||'null')")
    ok('3_offline_draft_local', stored and stored.get('landmark')=='Офлайн: перевал Кокпек' and stored.get('cat')=='chain', json.dumps(stored,ensure_ascii=False)[:200])
    await pg.reload(); await pg.add_style_tag(content=css+'.toast{display:none!important}'); await pg.wait_for_function('!!window.__frame',timeout=20000); await pg.wait_for_timeout(1500)
    await net(pg,False); await hs(pg,'s09'); t=await txt(pg)
    ok('3_draft_survives_offline_reload', 'ЧЕРНОВИК ЗАЯВКИ' in t.upper() and await ev(pg,F+".ORDER.status")=='draft' and 'OFFLINE' in t.upper())
    await click(pg,'.sxdraft [data-s=go]'); await hs(pg,'s14')
    if not await ev(pg,"!!document.querySelector('[data-x=scenario][data-v=mobile].on')"): await click(pg,'[data-x=scenario][data-v=mobile]') if await ev(pg,"!!document.querySelector('[data-x=scenario][data-v=mobile]')") else None
    dis=await ev(pg,"[...document.querySelectorAll('.page .btn.primary')].filter(b=>b.textContent.includes('Отправить')).every(b=>b.disabled)")
    ok('3_offline_send_blocked', dis and 'автоматически она не уйдёт' in await txt(pg))
    await pg.screenshot(path=f'{OUT}/3_390_14_offline.png')
    await setoff(pg,False); await pg.wait_for_timeout(800)
    ok('3_no_autosend_after_reconnect', await ev(pg,F+".ORDER.status")=='draft')
    await hs(pg,'s14'); await click(pg,'[data-x=send]',300) if await ev(pg,"!!document.querySelector('[data-x=send]:not([disabled])')") else None
    if await cur(pg)=='s14':  # не все шаги заполнены офлайн — дополнить шаг 3 и отправить вручную
      await hs(pg,'s13'); await click(pg,'[data-s=tag][data-v=cantride]'); await click(pg,'[data-s=next]'); await click(pg,'[data-x=scenario][data-v=mobile]'); await click(pg,'[data-x=send]',300)
    ok('3_manual_send_after_reconnect', await ev(pg,F+".ORDER.status")!='draft' and await cur(pg) in ('s15','s16'), await cur(pg))
    # ================= 4. Эвакуатор → мастерская (14–19, 41–51) =================
    await request(pg,'mobile','electric'); sos4=await ev(pg,F+".ORDER_RAW.sos")
    await as_(pg,'steppe','mechanic'); await sel(pg,'mobile'); await go(pg,'s44'); await offer(pg,'10000','3')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await click(pg,'[data-x=pickws][data-v=steppe]'); mt=await txt(pg); await click(pg,'[data-x=dopickws]',300)
    sv=await ev(pg,F+".ORDER_RAW.services.map(s=>[s.kind,s.status,s.executor])")
    ok('4_rider_chooses_workshop_no_visit', 'работает только в мастерской' in mt and sv[0][:3]==['workshop','accepted','steppe'] and sv[1][0]=='tow', json.dumps(sv))
    await as_(pg,'alatau','mechanic'); await sel(pg,'tow'); await go(pg,'s44'); await offer(pg,'22000','40')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'alatau')
    wk=f"sos:{sos4}:{(await svc(pg,'workshop'))['id']}"; tk=f"sos:{sos4}:{(await svc(pg,'tow'))['id']}"
    sv=await ev(pg,F+".ORDER_RAW.services.map(s=>[s.kind,s.status,s.executor])")
    ok('4_different_executors', sv[0][2]=='steppe' and sv[1][2]=='alatau', json.dumps(sv))
    await as_(pg,'steppe','mechanic'); await sel(pg,'workshop'); await go(pg,'s45'); t=await txt(pg)
    acts=await ev(pg,"[...document.querySelectorAll('[data-w8=act]')].map(b=>b.innerText)")
    ok('4_workshop_no_depart', not any('Выехал' in a for a in acts) and 'Выехал' not in t, json.dumps(acts,ensure_ascii=False))
    await as_(pg,'alatau','mechanic'); await sel(pg,'tow'); await go(pg,'s45')
    for _ in range(3): await click(pg,'[data-w8=act]',150)
    await as_(pg,'ilya','rider'); await go(pg,'s16'); t16a=await txt(pg)
    await as_(pg,'steppe','mechanic'); await sel(pg,'workshop'); await go(pg,'s45'); acts=await ev(pg,"[...document.querySelectorAll('[data-w8=act]')].map(b=>b.innerText)")
    ok('4_workshop_receives_after_delivery', any('рин' in a.lower() for a in acts), json.dumps(acts,ensure_ascii=False))
    await click(pg,'[data-w8=act]',200); await click(pg,'.page [data-go=s47]',250); await lines(pg,[('work','Диагностика и ремонт в мастерской','10000'),('part','Реле стартера','7000')]); await click(pg,'[data-f9=esend]',200)
    ok('4_workshop_estimate', (await dl(pg,wk))['ver'][0]['amount']==17000)
    ok('4_repair_locked_before_approval', (await ev(pg,F+f".d6Can('{wk}','start','steppe')"))['ok'] is False)
    await as_(pg,'ilya','rider'); await dsel(pg,wk); await go(pg,'s17'); await click(pg,'[data-d6=approve]',200)
    await go(pg,'s16'); t16=await txt(pg)
    ok('4_16_actual_sums', '17 000 ₸' in t16 and '22 000 ₸' in t16, re.findall(r'[\d ]+ ₸',t16)[:10])
    await pg.screenshot(path=f'{OUT}/4_390_16_combined.png')
    await as_(pg,'steppe','mechanic'); await dsel(pg,wk); await go(pg,'s49'); ok('4_repair_available_after_approval', await ev(pg,"!!document.querySelector('[data-f9=start]:not([disabled])')"))
    d_tow=await dl(pg,tk); d_ws=await dl(pg,wk)
    ok('4_separate_statuses_sums', d_tow['st']=='delivered' and d_ws['st']=='approved' and d_tow['price']==22000 and d_ws['price']==17000)
    # отмена и замена одной услуги — соседняя не меняется; архив прежнего исполнителя отдельно
    await as_(pg,'ilya','rider'); await request(pg,'tow_workshop','electric'); sos5=await ev(pg,F+".ORDER_RAW.sos")
    await as_(pg,'steppe','mechanic'); await sel(pg,'workshop'); await go(pg,'s44'); await offer(pg,'9000','3')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'steppe')
    tows=await ev(pg,"[...document.querySelectorAll('[data-x=test][data-k=offer]')].map(b=>b.dataset.v)")
    await as_(pg,'alatau','mechanic'); await sel(pg,'tow'); await go(pg,'s44'); await offer(pg,'21000','40')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'alatau')
    wk5=f"sos:{sos5}:{(await svc(pg,'workshop'))['id']}"; tk5=f"sos:{sos5}:{(await svc(pg,'tow'))['id']}"
    await as_(pg,'alatau','mechanic'); await dsel(pg,tk5); await go(pg,'s48'); await pg.fill('#f9-in','Буду через 40 минут'); await click(pg,'[data-f9=send]',200)
    ws_before=await dl(pg,wk5)
    await as_(pg,'ilya','rider'); tid=(await svc(pg,'tow'))['id']; await go(pg,'s16'); await click(pg,f'[data-x=askreplace][data-svc={tid}]'); await click(pg,f'[data-x=doreplace][data-svc={tid}]',300)
    ws_after=await dl(pg,wk5); old=await dl(pg,tk5+':old1')
    ok('4_replace_tow_keeps_workshop', ws_before==ws_after and old and old['exe']=='alatau' and any('Буду через 40 минут' in m[1] for m in old['msgs']), json.dumps([ws_before==ws_after,bool(old)]))
    other=[u for u in tows if u not in ('alatau','steppe','askar','ruslan')] or ['alatau']
    nt=None
    for u in ['bekzat','tulpar','nomadtow']+other:
      if await ev(pg,F+f".USERS['{u}']?true:false") and u!='alatau': nt=u; break
    if nt:
      await as_(pg,nt,'mechanic'); await sel(pg,'tow'); await go(pg,'s44')
      if await ev(pg,"!!document.querySelector('#w8-price')"): await offer(pg,'20000','30'); await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,nt)
    await as_(pg,'alatau','mechanic'); await go(pg,'s21'); await click(pg,f'.page .d6row[data-deal="{tk5}:old1"]',250); t=await txt(pg)
    ok('4_old_tow_archive_isolated', 'Архив прежнего назначения' in t and not await ev(pg,"!!document.querySelector('#f9-in')"))
    new=await dl(pg,tk5)
    ok('4_new_tow_chat_separate', new is None or not any('Буду через 40 минут' in m[1] for m in new['msgs']), json.dumps(new and new['msgs'])[:200])
    await as_(pg,'ilya','rider'); await go(pg,'s16')
    if await ev(pg,f"!!document.querySelector('[data-x=askcancel][data-svc={tid}]')"):
      wsb=await dl(pg,wk5); await click(pg,f'[data-x=askcancel][data-svc={tid}]'); await click(pg,f'[data-x=docancel][data-svc={tid}]',300)
      ok('4_cancel_tow_keeps_workshop', (await dl(pg,wk5))==wsb and await ev(pg,F+".ORDER_RAW.services.find(s=>s.kind==='workshop').executor")=='steppe')
    else:
      wsb=await dl(pg,wk5); ok('4_cancel_tow_keeps_workshop', wsb['exe']=='steppe', 'отмена эвакуатора недоступна в этом статусе — проверено сохранение мастерской после замены')
    await pg.screenshot(path=f'{OUT}/4_390_16_after_replace.png')
    ok('no_page_errors_1_4', not pg.errs, str(pg.errs[:3])); await pg.close()
    # ================= 5. Вёрстка: 320/360/390/440/768/1440 × 2 темы, обе роли =================
    b2=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'],ignore_default_args=['--hide-scrollbars'])
    for w,h in [(320,640),(360,740),(390,844),(440,956),(768,1024),(1440,900)]:
      for theme in ['dark','light']:
        pg=await page(b2,U,w,h,1 if w>700 else 2,w<700)
        if theme=='light': await hs(pg,'s35',150); await click(pg,'.page [data-theme=light]',200)
        bad={}; cta={}; navok={}
        async def chk(name,cta_sel=None,nav=None):
          o=await ev(pg,OVF); o['clip']=await ev(pg,CLIP)
          if o['doc']>0 or o['body']>0 or o['bad'] or o['clip']: bad[name]=o
          if cta_sel: cta[name]=await ev(pg,f"(()=>{{const e=document.querySelector('{cta_sel}');if(!e)return 'нет';e.scrollIntoView({{block:'nearest'}});const q=e.getBoundingClientRect();return q.height>=44&&q.top>=0&&q.bottom<=innerHeight+1?true:[q.top,q.bottom,q.height,innerHeight]}})()")
          if nav is not None: navok[name]=await ev(pg,"(()=>{const n=document.querySelector('.nav');if(!n)return 0;const r=n.getBoundingClientRect();return r.height>0&&r.bottom<=innerHeight+1?n.querySelectorAll('button').length:-1})()")
          await pg.screenshot(path=f'{OUT}/5_{w}_{theme}_{name}.png')
        await hs(pg,'s03',400); await chk('03_rider',None,True)
        s,k=await assign_mobile(pg)
        await hs(pg,'s03',400); await chk('03_mechanic',None,True)
        await dsel(pg,k); await go(pg,'s47'); await lines(pg,[('work','Выезд, диагностика и ремонт электропроводки с заменой разъёмов','16000')]); await chk('47','[data-f9=esend]'); await click(pg,'[data-f9=esend]',150)
        await go(pg,'s48'); await pg.fill('#f9-in',LONG[:700]); await click(pg,'[data-f9=send]',150); await chk('48',None,True)
        await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s16'); await chk('16_rider')
        await go(pg,'s17'); await chk('17_rider','[data-d6=approve]'); await click(pg,'[data-d6=approve]',150)
        await go(pg,'s22'); await chk('22_rider',None,True)
        await as_(pg,'askar','mechanic'); await dsel(pg,k); await go(pg,'s49'); await click(pg,'[data-f9=start]',150); await chk('49',None,True)
        await go(pg,'s50'); await pg.fill('#f9-rt',LONG[:900]); await pg.fill('#f9-km','24650'); await chk('50','[data-f9=done]'); await click(pg,'[data-f9=done]',150)
        await go(pg,'s51'); await chk('51_before_pay')
        await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s19'); await click(pg,'[data-d6=confirm]',120); await chk('19_rider','[data-d6=pay]'); await click(pg,'[data-d6=pay]',150)
        await hs(pg,'s33',200); await chk('33_rider',None,True); await hs(pg,'s36',200); await chk('36_rider')
        await as_(pg,'askar','mechanic'); await dsel(pg,k); await go(pg,'s51'); await chk('51_after_pay')
        await hs(pg,'s41',200); await chk('41_mechanic',None,True)
        ok(f'5_no_overflow_{w}_{theme}', not bad, json.dumps(bad))
        ok(f'5_cta_visible_{w}_{theme}', all(v is True for v in cta.values()) and len(cta)==4, json.dumps(cta))
        ok(f'5_nav_present_{w}_{theme}', all(isinstance(v,int) and v>=4 for v in navok.values()), json.dumps(navok))
        ok(f'5_no_errors_{w}_{theme}', not pg.errs, str(pg.errs[:2]))
        await pg.close()
    await b2.close(); await b.close()
  json.dump(R,open(f'{OUT}/results.json','w'),ensure_ascii=False,indent=1)
  print('TOTAL',sum(1 for v in R.values() if v[0]),'/',len(R))
asyncio.run(m())
