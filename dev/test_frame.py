import asyncio, json, sys, os
from playwright.async_api import async_playwright
exec(open('test102.py').read().split('async def page(')[0])   # STYLE, css fonts, OUT
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
CHECK=open('test102.py').read().split('CHECK="""')[1].split('"""')[0]
async def page(b,url,w,h,scale=2,touch=True):
  pg=await b.new_page(viewport={'width':w,'height':h},device_scale_factor=scale,has_touch=touch,is_mobile=touch and w<900)
  pg.errs=[]; pg.on('pageerror',lambda e:pg.errs.append(str(e)))
  async def handle(route):
    if 'styles/' in route.request.url: await route.fulfill(content_type='application/json',body=json.dumps(STYLE2 if 'liberty' in route.request.url else STYLE))
    else: await route.abort()
  await pg.route('**/tiles.openfreemap.org/**',handle); await pg.route('**/fonts.g*/**',lambda r:r.abort()); await pg.route('**/images.unsplash.com/**',lambda r:r.abort())
  await pg.add_init_script("""(()=>{const wrap=(ml)=>{if(!ml||ml.__wrapped)return;ml.__wrapped=1;const O=ml.Map;ml.Map=function(o){const m=new O(o);window.__map=m;return m};ml.Map.prototype=O.prototype;const OM=ml.Marker;const set=OM.prototype.setLngLat;OM.prototype.setLngLat=function(ll){this.getElement().__mk=this;return set.call(this,ll)}};
    let v;Object.defineProperty(window,'maplibregl',{configurable:true,get(){return v},set(x){v=x;wrap(x)}})})()""")
  await pg.goto(url); await pg.add_style_tag(content=css+'.toast{display:none!important}'); await pg.wait_for_function('!!window.__map',timeout=20000); await pg.wait_for_timeout(1800)
  return pg
U='file://'+os.path.abspath('../unified/index.html')
SCREENS_META=json.load(open('screens_meta.json')); D='file://'+os.path.abspath('../index.html')
R={}
def ok(name,cond,info=''):
  R[name]=(bool(cond),info); print(('PASS' if cond else 'FAIL'),name,info)
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    from PIL import Image, ImageChops
    # A. main screen identical to DS 1.0.2: pixels of the interface (markers hidden: sub-pixel AA noise), marker positions and element geometry
    GEO="""()=>{const q=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [s,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),getComputedStyle(e).visibility]};
      return {geo:['.brand','.search','.sheet','.sheet-h','.nav','.sosdock','.fab.right','.gpschip','.maplibregl-ctrl-scale','.expbtn'].map(q),nav:[...document.querySelectorAll('.nav button')].map(b=>b.innerText),
      mk:[...document.querySelectorAll('.mkw,.clw')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x*10)/10,Math.round(r.y*10)/10]}).sort((a,b)=>a[0]-b[0]||a[1]-b[1])}}"""
    SETTLE="async()=>{await document.fonts.ready;const m=window.__map;m.jumpTo({center:[76.93,43.24],zoom:12,bearing:0});await new Promise(r=>m.once('idle',r));m.fire('move');await new Promise(r=>setTimeout(r,500))}"
    for w,h,sc,t in [(320,568,2,True),(390,844,2,True),(1440,900,1,False)]:
      # D-019: рендер текста в этой среде (Chrome + SwiftShader) недетерминирован: даже DS 1.0.2 против
      # самой себя в 3 из 8 загрузок даёт 1412–1932 px отличий в подписях RIDER/MECHANIC и «Сеть».
      # Поэтому снимается до 4 кадров каждой страницы, и проверка проходит, если хотя бы одна пара
      # «DS / единый прототип» совпадает попиксельно (допуска нет). Иначе — ошибка с минимальным отличием.
      sh={'ds':[],'unified':[]}; best=None
      for attempt in range(4):
        st={}
        for name,url in (('ds',D),('unified',U)):
          pg_=await page(b,url,w,h,sc,t); await pg_.evaluate(SETTLE)
          st[name]=await pg_.evaluate(GEO)
          await pg_.add_style_tag(content='.mkw,.clw,.mew{visibility:hidden!important}*,*::before,*::after{transition:none!important;animation:none!important}'); await pg_.wait_for_timeout(400)
          fn=f'{OUT}/cmp_{name}_{w}_{attempt}.png'; await pg_.screenshot(path=fn); sh[name].append(Image.open(fn).convert('RGB')); await pg_.close()
        for A in sh['ds']:
          for Bi in sh['unified']:
            d=ImageChops.difference(A,Bi); n=sum(1 for v in d.convert('L').get_flattened_data() if v>0)
            if best is None or n<best[0]: best=(n,d)
        if best[0]==0: break
      px,d=best
      ok(f'main_identical_pixels_{w}',px==0,f'diff px={px} bbox={d.getbbox()} кадров={attempt+1}×2')
      ok(f'main_identical_geometry_{w}',st['ds']['geo']==st['unified']['geo'] and st['ds']['nav']==st['unified']['nav'],'' if st['ds']['geo']==st['unified']['geo'] else str([x for x in zip(st['ds']['geo'],st['unified']['geo']) if x[0]!=x[1]]))
      dm=max([abs(a[0]-c[0])+abs(a[1]-c[1]) for a,c in zip(st['ds']['mk'],st['unified']['mk'])] or [0]); ok(f'main_identical_markers_{w}',len(st['ds']['mk'])==len(st['unified']['mk']) and dm<0.6,f"{len(st['ds']['mk'])} маркеров, макс. расхождение {dm:.2f} px")
    pg=await page(b,U,390,844)
    F="window.__frame"
    ok('default_route_s03', await pg.evaluate(F+".current()")=='s03')
    # B. drift regression on unified
    r={}
    for k,js in [('zoom',"window.__map.zoomTo(13.5,{duration:0})"),('pan',"window.__map.panBy([100,-60],{duration:0})"),('rotate',"window.__map.rotateTo(35,{duration:0})")]:
      await pg.evaluate(js); await pg.wait_for_timeout(450); r[k]=await pg.evaluate(CHECK)
    ok('marker_drift_lt_1px', all(v['worst']<1 for v in r.values()), json.dumps({k:v['worst'] for k,v in r.items()}))
    # C. all 55 direct routes as Ilya / RIDER
    res=await pg.evaluate("""async()=>{const out=[];for(const s of window.__frame.SCREENS){location.hash='s'+s.n;await new Promise(r=>setTimeout(r,40));const pgEl=document.querySelector('.page');const guard=!!pgEl.querySelector('.guard');const title=(pgEl.querySelector('.phead h2')||{}).textContent||'';out.push({n:s.n,role:s.role,guard,title,map:!pgEl.classList.contains('on')})}return out}""")
    exp_open=[x for x in res if x['role'] in ('rider','any')]; exp_closed=[x for x in res if x['role'] in ('mechanic','guest')]
    ok('rider_routes_open', all(not x['guard'] for x in exp_open), f"{len(exp_open)} открыто")
    ok('mechanic_and_guest_routes_closed_for_rider', all(x['guard'] for x in exp_closed), f"{len(exp_closed)} закрыто: "+','.join(x['n'] for x in exp_closed if not x['guard']))
    ok('s03_s05_render_main', all(x['map'] for x in res if x['n'] in('03','05')))
    ok('titles_match_registry', all(x['map'] or x['title'] for x in res))
    # D. guards
    await pg.evaluate("location.hash='s41'"); await pg.wait_for_timeout(100)
    txt=await pg.inner_text('.page'); ok('guard_mech_screen_rider_role','Переключиться в MECHANIC' in txt)
    await pg.click('[data-guard="role:mechanic"]'); await pg.wait_for_timeout(300)
    ok('guard_switch_then_open', await pg.evaluate("document.querySelector('.page .guard')===null && "+F+".current()==='s41'"))
    await pg.evaluate("location.hash='s23'"); await pg.wait_for_timeout(100); ok('guard_rider_screen_mech_role','Переключиться в RIDER' in await pg.inner_text('.page'))
    await pg.evaluate(F+".S.mechVerified=false;"+F+".setRole('rider')"); await pg.wait_for_timeout(100)
    await pg.evaluate("location.hash='s45'"); await pg.wait_for_timeout(100); t=await pg.inner_text('.page')
    ok('guard_unverified','верификацию' in t and 'Стать механиком' in t)
    await pg.evaluate(F+".setRole('mechanic')"); await pg.wait_for_timeout(200)
    ok('unverified_cannot_switch_role', await pg.evaluate(F+".S.role")=='rider')
    await pg.evaluate("document.querySelector('[data-act=dclose]')&&document.querySelector('[data-act=dclose]').click();"+F+".S.mechVerified=true"); 
    # logout
    await pg.evaluate(F+".APP.auth=false;location.hash='s32'"); await pg.wait_for_timeout(100); ok('guard_logged_out','Нужно войти' in await pg.inner_text('.page'))
    await pg.evaluate("location.hash='s01'"); await pg.wait_for_timeout(100); ok('s01_open_logged_out', not await pg.evaluate("!!document.querySelector('.page .guard')"))
    await pg.evaluate(F+".APP.auth=true;location.hash='s02'"); await pg.wait_for_timeout(100); ok('guard_s02_logged_in','уже вошли' in await pg.inner_text('.page'))
    # E. tabs
    await pg.evaluate("location.hash='s03'"); await pg.wait_for_timeout(200)
    tabs=[]
    for i in range(4):
      await pg.click(f'.nav button >> nth={i}'); await pg.wait_for_timeout(150); tabs.append(await pg.evaluate(F+".current()"))
    ok('rider_tabs', tabs==['s03','s08','s21','s32'], str(tabs))
    labels=await pg.evaluate("[...document.querySelectorAll('.nav button')].map(b=>b.innerText.trim())"); ok('rider_tab_labels', labels==['КАРТА','ПОИСК','ЧАТ','ПРОФИЛЬ'] or labels==['Карта','Поиск','Чат','Профиль'], str(labels))
    await pg.evaluate(F+".setRole('mechanic')"); await pg.wait_for_timeout(200); tabs=[]
    for i in range(4):
      await pg.click(f'.nav button >> nth={i}'); await pg.wait_for_timeout(150); tabs.append(await pg.evaluate(F+".current()"))
    labels=await pg.evaluate("[...document.querySelectorAll('.nav button')].map(b=>b.innerText.trim().toLowerCase())")
    ok('mechanic_tabs', tabs==['s03','s41','s21','s54'] and labels==['заявки','работа','чат','профиль'], str(tabs)+str(labels))
    ok('profile_tab_mech_s54', tabs[3]=='s54')
    # ---- регресс 1.0.1: фактическая доступность, а не только URL ----
    OPENED="""()=>{const p=document.querySelector('.page');const g=!!(p.classList.contains('on')&&p.querySelector('.guard'));return {route:window.__frame.current(),guard:g,page:p.classList.contains('on'),title:(p.querySelector('.phead h2')||{}).textContent||'',role:window.__frame.S.role,activeTab:(document.querySelector('.nav button.on')||{}).innerText||''}}"""
    # P1: 41 -> переключиться в MECHANIC -> вкладка «Заявки» открывает карту без ограничения
    await pg.evaluate(F+".setRole('rider')"); await pg.evaluate("location.hash='s41'"); await pg.wait_for_timeout(150)
    await pg.click('[data-guard="role:mechanic"]'); await pg.wait_for_timeout(200)
    await pg.click('.nav button >> nth=0'); await pg.wait_for_timeout(300); st=await pg.evaluate(OPENED)
    mapmode=await pg.evaluate("(document.querySelector('.sheet-h .rolesw .on')||{}).innerText")
    ok('P1_mechanic_requests_tab_opens_map', st['route']=='s03' and not st['guard'] and not st['page'] and mapmode=='MECHANIC', json.dumps(st,ensure_ascii=False)+' режим панели='+str(mapmode))
    # P1: кнопка «К заявкам» на экране закрытого доступа
    await pg.evaluate("location.hash='s23'"); await pg.wait_for_timeout(150)
    await pg.click('[data-guard="home"]'); await pg.wait_for_timeout(300); st=await pg.evaluate(OPENED)
    ok('P1_guard_home_button_reaches_map', st['route']=='s03' and not st['guard'] and not st['page'], json.dumps(st,ensure_ascii=False))
    # P1: каждая вкладка обеих ролей реально открывает экран (нет «Нет доступа»)
    tabres={}
    for role in ('rider','mechanic'):
      await pg.evaluate(F+f".setRole('{role}')"); await pg.wait_for_timeout(150)
      for i in range(4):
        await pg.click(f'.nav button >> nth={i}'); await pg.wait_for_timeout(200); st=await pg.evaluate(OPENED)
        tabres[f'{role}:{i}']=(st['route'],st['guard'],st['activeTab'])
    bad={k:v for k,v in tabres.items() if v[1]}
    ok('P1_all_tabs_both_roles_accessible', not bad, json.dumps(tabres,ensure_ascii=False))
    # P2: «Чат» механика -> общая страница 21 -> конкретный чат 48; у райдера 21 -> 22
    await pg.evaluate(F+".setRole('mechanic')"); await pg.wait_for_timeout(150)
    await pg.click('.nav button >> nth=2'); await pg.wait_for_timeout(200); st=await pg.evaluate(OPENED)
    links=await pg.evaluate("[...document.querySelectorAll('.page [data-go]')].map(e=>e.dataset.go)")
    ok('P2_mechanic_chat_tab_opens_21', st['route']=='s21' and not st['guard'] and st['title']=='Сообщения', json.dumps(st,ensure_ascii=False))
    ok('P2_mechanic_21_links_to_48_only', links==['s48'], str(links))
    await pg.click('.page [data-go=s48]'); await pg.wait_for_timeout(200); st=await pg.evaluate(OPENED)
    ok('P2_mechanic_48_opens', st['route']=='s48' and not st['guard'] and st['title']=='Чат с клиентом' and st['activeTab'].lower()=='чат', json.dumps(st,ensure_ascii=False))
    await pg.click('[data-act=pback]'); await pg.wait_for_timeout(200); ok('P2_back_from_48_to_21', await pg.evaluate(F+".current()")=='s21')
    await pg.evaluate(F+".setRole('rider')"); await pg.wait_for_timeout(150)
    await pg.click('.nav button >> nth=2'); await pg.wait_for_timeout(200)
    links=await pg.evaluate("[...document.querySelectorAll('.page [data-go]')].map(e=>e.dataset.go)")
    # этап 6: 21 — реальный список диалогов; без заказов — пустое состояние, 22 без контекста не подменяет заказ
    await pg.evaluate("location.hash='s22'"); await pg.wait_for_timeout(200); st=await pg.evaluate(OPENED); t22=await pg.inner_text('.page')
    ok('P2_rider_21_to_22', links==['s08','s09'] and st['route']=='s22' and not st['guard'] and 'Заказ не выбран' in t22 and await pg.evaluate("!!document.querySelector('.page [data-go=s21]') && document.querySelector('.app').classList.contains('pagenonav')"), str(links)+json.dumps(st,ensure_ascii=False))
    # матрица фактического доступа ко всем 55 экранам для обеих ролей (верифицированный аккаунт)
    acc={}
    for role in ('rider','mechanic'):
      await pg.evaluate(F+f".setRole('{role}')"); await pg.wait_for_timeout(100)
      acc[role]=await pg.evaluate("""async()=>{const r={};for(const s of window.__frame.SCREENS){location.hash='s'+s.n;await new Promise(x=>setTimeout(x,30));const p=document.querySelector('.page');r[s.n]=!(p.classList.contains('on')&&p.querySelector('.guard'))}return r}""")
    exp=lambda role,n: {'guest':False,'any':True,'rider':role=='rider','mechanic':role=='mechanic'}[[x for x in SCREENS_META if x['n']==n][0]['role']]
    mism=[(r,n) for r in acc for n,v in acc[r].items() if v!=exp(r,n)]
    ok('access_matrix_55x2_actual', not mism and acc['rider']['03'] and acc['mechanic']['03'] and acc['mechanic']['21'], f"RIDER открыто {sum(acc['rider'].values())}, MECHANIC открыто {sum(acc['mechanic'].values())}; расхождения {mism}")
    await pg.evaluate(F+".setRole('mechanic')")
    # 52 reachable from 41 and 54
    await pg.evaluate("location.hash='s41'"); await pg.wait_for_timeout(100); a=await pg.evaluate("!!document.querySelector('.page [data-go=s52]')")
    await pg.evaluate("location.hash='s54'"); await pg.wait_for_timeout(100); c=await pg.evaluate("!!document.querySelector('.page [data-go=s52]')")
    ok('s52_from_41_and_54', a and c)
    await pg.click('.page [data-go=s52]'); await pg.wait_for_timeout(100); ok('s52_opens', await pg.evaluate(F+".current()")=='s52')
    await pg.evaluate(F+".setRole('rider')"); await pg.wait_for_timeout(100)
    # F. back stack
    await pg.evaluate("location.hash='s03'"); await pg.wait_for_timeout(100)
    await pg.click('.nav button >> nth=1'); await pg.wait_for_timeout(100)
    await pg.click('.page [data-go=s06]'); await pg.wait_for_timeout(100)
    await pg.click('.page [data-go=s07]'); await pg.wait_for_timeout(100)
    seq=[await pg.evaluate(F+".current()")]
    await pg.click('[data-act=pback]'); await pg.wait_for_timeout(150); seq.append(await pg.evaluate(F+".current()"))
    await pg.go_back(); await pg.wait_for_timeout(150); seq.append(await pg.evaluate(F+".current()"))
    await pg.go_forward(); await pg.wait_for_timeout(150); seq.append(await pg.evaluate(F+".current()"))
    ok('back_stack', seq==['s07','s06','s08','s06'], str(seq))
    # s10 no dead end
    await pg.evaluate("location.hash='s10'"); await pg.wait_for_timeout(100)
    ok('s10_not_dead_end', await pg.evaluate("!!document.querySelector('.page a[href^=\"tel:\"]') && !!document.querySelector('.page [data-s=go][data-v=s09]') && !!document.querySelector('.page [data-s=back]')"))
    await pg.evaluate("location.hash='s11'"); await pg.wait_for_timeout(100); t=await pg.inner_text('.page')
    await pg.evaluate("location.hash='s09'"); await pg.wait_for_timeout(100); t9=await pg.inner_text('.page')
    ok('s11_no_sms_promise', 'SMS' not in t and 'очеред' not in t.replace('не будет поставлен в очередь','') and 'SMS и спутниковая связь не реализованы' in t9)
    # G. order state machine with actors
    o=await pg.evaluate("""()=>{const f=window.__frame;const log=[];const tryA=(k)=>{const r=f.canDo(k);log.push([f.APP.user,f.S.role,k,r.ok,r.why||'']);if(r.ok)f.doAction(k);return r.ok};
      const res={};
      res.sendRider=tryA('send'); res.offerByRider=tryA('offer');
      f.switchParticipant('askar'); res.askarRole=f.S.role; res.offerByAskar=tryA('offer'); res.acceptByAskar=tryA('accept');
      f.switchParticipant('ilya'); res.acceptIlya=tryA('accept'); res.departIlya=tryA('depart');
      f.switchParticipant('askar'); res.depart=tryA('depart'); res.arrive=tryA('arrive'); res.estimate=tryA('estimate'); res.approveByAskar=tryA('approve');
      f.switchParticipant('ilya'); f.setRole('mechanic'); res.approveIlyaAsMech=tryA('approve'); f.setRole('rider'); res.approve=tryA('approve'); res.completeByRider=tryA('complete');
      f.switchParticipant('askar'); res.start=tryA('start'); res.complete=tryA('complete'); res.payByAskar=tryA('pay');
      f.switchParticipant('ilya'); f.S.netSim=true; res.payOffline=tryA('pay'); f.S.netSim=false; res.pay=tryA('pay'); res.rateR=tryA('rateR'); res.rateR2=tryA('rateR');
      f.switchParticipant('askar'); res.rateE=tryA('rateE'); res.final=f.ORDER.status; res.ids=[f.ORDER.sos,f.ORDER.est,f.ORDER.wo]; res.log=f.ORDER.log.map(x=>x.key+':'+x.by);
      f.switchParticipant('ilya'); return res}""")
    exp={'sendRider':True,'offerByRider':False,'askarRole':'mechanic','offerByAskar':True,'acceptByAskar':False,'acceptIlya':True,'departIlya':False,'depart':True,'arrive':True,'estimate':True,'approveByAskar':False,'approveIlyaAsMech':True,'approve':False,'completeByRider':False,'start':True,'complete':True,'payByAskar':False,'payOffline':False,'pay':True,'rateR':True,'rateR2':False,'rateE':True,'final':'closed'}
    bad={k:(o.get(k),v) for k,v in exp.items() if o.get(k)!=v}
    ok('order_actor_rules', not bad, json.dumps(bad,ensure_ascii=False) if bad else ' → '.join(o['log']))
    # calc
    cc=await pg.evaluate("""()=>{const f=window.__frame;const L=[{kind:'work',price:22000},{kind:'part',price:118000}];const a=f.calcOrder(L,false),b=f.calcOrder(L,true);f.RATES.riderFee=0.06;const c=f.calcOrder(L,false);f.RATES.riderFee=0.05;return {a,b,c}}""")
    a=cc['a']; ok('calc_consistent', a['base']==140000 and a['fee']==7000 and a['client']==147000 and a['commission']==14000 and a['payout']==126000 and cc['b']['commission']==9800 and cc['c']['fee']==8400, json.dumps(a))
    # P3: формат процентов
    await pg.evaluate("location.hash='s03'"); await pg.wait_for_timeout(200)
    await pg.click('.brand .avatar'); await pg.wait_for_timeout(200); await pg.click('[data-act=order]'); await pg.wait_for_timeout(200)
    txt=await pg.inner_text('.dpanel')
    import re as _re
    fp=_re.findall(r'\d+[.,]\d{3,}\s*%',txt)
    pcts=await pg.evaluate("[0.05,0.1,0.07,0.075,0.3].map(window.__frame.pct)")
    ok('P3_percent_format', not fp and 'Mechanic Pro 7%' in txt and 'сбор райдера 5%' in txt and 'комиссия 10%' in txt and pcts==['5%','10%','7%','7.5%','30%'], f"артефакты={fp} pct={pcts}")
    # исполнитель Pro: строка комиссии 7%
    await pg.evaluate("window.__frame.USERS.askar.pro=true;window.__frame.ORDER.executor='askar'"); await pg.click('[data-act=dclose]'); await pg.click('.brand .avatar'); await pg.wait_for_timeout(150); await pg.click('[data-act=order]'); await pg.wait_for_timeout(150); txt=await pg.inner_text('.dpanel')
    ok('P3_pro_commission_line', 'Комиссия 7% (Mechanic Pro)' in txt and not _re.findall(r'\d\.\d{4,}',txt))
    await pg.evaluate("window.__frame.USERS.askar.pro=false;window.__frame.ORDER.executor=null;document.querySelector('[data-act=dclose]').click()")
    # H participant != role
    t=await pg.evaluate("""()=>{const f=window.__frame;f.switchParticipant('askar');const r=[f.APP.user,f.S.role,document.querySelector('.testchip').classList.contains('on'),document.querySelector('.brand .avatar').textContent];f.switchParticipant('ilya');r.push(f.APP.user,f.S.role,document.querySelector('.testchip').classList.contains('on'));return r}""")
    ok('participant_switch_separate_from_role', t==['askar','mechanic',True,'AN','ilya','rider',False], str(t))
    ok('no_page_errors', not pg.errs, str(pg.errs[:3]))
    await pg.close()
    # K. widths: stub, guard, registry, settings drawer, order panel
    for w,h in [(320,568),(360,740),(390,844),(440,956)]:
      pg=await page(b,U+'#s17',w,h)
      await pg.screenshot(path=f'{OUT}/{w}_1_экран17_каркас.png')
      ov=await pg.evaluate("document.documentElement.scrollWidth>innerWidth || [...document.querySelectorAll('.page *')].some(e=>e.getBoundingClientRect().right>innerWidth+1)")
      await pg.evaluate("location.hash='registry'"); await pg.wait_for_timeout(150); await pg.screenshot(path=f'{OUT}/{w}_2_реестр.png')
      await pg.evaluate("location.hash='s44'"); await pg.wait_for_timeout(150); await pg.screenshot(path=f'{OUT}/{w}_3_доступ_закрыт.png')
      await pg.evaluate("location.hash='s03'"); await pg.wait_for_timeout(300); await pg.click('.brand .avatar'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{OUT}/{w}_4_настройки.png')
      await pg.click('[data-act=order]'); await pg.wait_for_timeout(200); await pg.screenshot(path=f'{OUT}/{w}_5_сквозной_заказ.png')
      ok(f'no_overflow_{w}', not ov); ok(f'no_errors_{w}', not pg.errs, str(pg.errs[:2]))
      await pg.close()
    d=await page(b,U+'#s41',1440,900,1,False)
    await d.evaluate("window.__frame.setRole('mechanic')"); await d.wait_for_timeout(300); await d.screenshot(path=f'{OUT}/desk_1_экран41.png')
    await d.evaluate("location.hash='s03'"); await d.wait_for_timeout(400); await d.screenshot(path=f'{OUT}/desk_2_карта_механик.png')
    ok('desktop_no_errors', not d.errs, str(d.errs[:2]))
    await b.close()
  json.dump(R,open(f'{OUT}/results.json','w'),ensure_ascii=False,indent=1)
  print('TOTAL',sum(1 for v in R.values() if v[0]),'/',len(R))
asyncio.run(m())
