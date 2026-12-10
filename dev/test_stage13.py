# Этап 13 (#13): итоговое QA прототипа MVP — матрица 44 экранов, роли и прямые ссылки, «Назад», офлайн (B-013),
# основной сквозной заказ в кабинетах обеих сторон, RU/EN/KZ, визуальный обход с данными, консоль и сеть.
import asyncio, json, sys, os, re
OUTDIR=sys.argv[1]
exec(open('test_stage9.py').read().split('\nasync def m():')[0])
OUT=OUTDIR; os.makedirs(OUT,exist_ok=True)
MVP=[f'{i:02d}' for i in list(range(1,23))+list(range(32,53))+[54]]
META={x['n']:x for x in json.load(open('screens_meta.json'))}
OFFRX=re.compile(r'Нет сети|нет сети|Нет интернета|OFFLINE|без сети|Без сети|офлайн|Офлайн|н/д|сотовую сеть',re.U)
def expect(n,who):
  """ожидаемый доступ по правилам каркаса: guest/rider(ilya)/mech(askar в MECHANIC)/unver(dana)/rider_as_mech(ilya в MECHANIC)"""
  s=META[n]
  if s.get('pub'): return True
  if who=='guest': return s['role']=='guest'
  if s['role']=='guest': return False
  if s['role']=='mechanic': return who in ('mech','ilya_mech')
  if s['role']=='rider': return who in ('rider','unver')
  return True
async def as_who(pg,who):
  if who=='guest':
    if await ev(pg,F+".APP.auth"):
      await hs(pg,'s03',80); await pg.evaluate("(()=>{const a=document.querySelector('.brand .avatar');a&&a.click()})()"); await pg.wait_for_timeout(150)
      await click(pg,'[data-act=logout]',200)
    return
  if not await ev(pg,F+".APP.auth"):
    await hs(pg,'s01',80); await pg.evaluate("document.querySelector('.aquick')&&document.querySelector('.aquick').setAttribute('open','')"); await click(pg,'[data-a=quick][data-v=ilya]',250)
  u,r={'rider':('ilya','rider'),'mech':('askar','mechanic'),'unver':('dana','rider'),'ilya_mech':('ilya','mechanic')}[who]
  await as_(pg,u,r)
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=await page(b,U,390,844); await pg.evaluate("localStorage.clear()")
    netfail=[]; cons=[]
    pg.on('requestfailed',lambda r: netfail.append(r.url[:90]))
    pg.on('console',lambda msg: cons.append(f'{msg.type}: {msg.text[:120]}') if msg.type in ('error','warning') else None)
    MATRIX={}
    # ================= M. Доступ по ролям (прямые ссылки) =================
    bad=[]
    for who in ['rider','mech','ilya_mech','unver','guest']:
      await as_who(pg,who)
      for n in MVP:
        await hs(pg,'s03',40); await hs(pg,f's{n}',90)
        g=await ev(pg,"!!document.querySelector('.page.on .guard')"); okk=not g
        why=await ev(pg,"(document.querySelector('.page.on .guard p')||{}).textContent||''") if g else ''
        MATRIX.setdefault(n,{})[who]='доступ' if okk else 'закрыт: '+why[:60]
        if okk!=expect(n,who): bad.append((n,who,okk,why[:60]))
    ok('M_access_matrix_44x5', not bad, json.dumps(bad,ensure_ascii=False))
    # «Назад» с прямой ссылки возвращает на предыдущий экран
    await as_who(pg,'rider'); backbad=[]
    for n in [x for x in MVP if expect(x,'rider') and x not in ('01','02')]:
      await hs(pg,'s32',40); await hs(pg,f's{n}',80)
      bb=await ev(pg,"(()=>{const b=document.querySelector('.page.on [data-act=pback], .page.on [data-s=back], .page.on .phead .ibtn');if(!b)return null;b.click();return true})()"); await pg.wait_for_timeout(120)
      c=await cur(pg)
      exp={'11':'s09','12':'s11','13':'s12','14':'s13'}.get(n,'s32')   # мастер SOS: «Назад» — предыдущий шаг
      if bb and c!=exp: backbad.append((n,c))
    await as_who(pg,'mech')
    for n in [x for x in MVP if META[x]['role']=='mechanic']:
      await hs(pg,'s41',40); await hs(pg,f's{n}',80)
      bb=await ev(pg,"(()=>{const b=document.querySelector('.page.on [data-act=pback], .page.on .phead .ibtn');if(!b)return null;b.click();return true})()"); await pg.wait_for_timeout(120)
      c=await cur(pg)
      if bb and c!='s41': backbad.append((n,c))
    ok('M_back_returns', not backbad, json.dumps(backbad))
    # ================= E. Основной заказ в кабинетах обеих сторон + регистрация, гость, A1–A4 =================
    await as_who(pg,'guest'); await hs(pg,'s02',150)
    await pg.fill('#reg-name','Aru Bekova'); await pg.fill('#reg-phone','7779990011'); await pg.check('.page .acheck input'); await click(pg,'[data-a=regsend]',150)
    await pg.fill('#reg-code','2468'); await click(pg,'[data-a=regverify]',150); await click(pg,'[data-a=regfinish][data-bike="0"]',300) if await ev(pg,"!!document.querySelector('[data-a=regfinish][data-bike=\"0\"]')") else await click(pg,'[data-a=regfinish]',300)
    ok('E_registration', await ev(pg,F+".APP.auth") and 'Aru' in await ev(pg,F+".USERS["+F+".APP.user].name"))
    await as_who(pg,'guest'); await hs(pg,'s09',150); t=await txt(pg)
    ok('E_guest_sos_no_call', await ev(pg,"!!document.querySelector('.callmain[href^=\"tel:\"]')") and await ev(pg,"!!document.querySelector('.sosblock.tech [data-s=login]')") and await cur(pg)=='s09')
    await as_who(pg,'rider'); await hs(pg,'s33',150); ok('E_garage', await ev(pg,"document.querySelectorAll('.page .pbike').length")>=2)
    await hs(pg,'s08',200); r=await ev(pg,F+".results()"); ok('E_compat_search', r['checked'] and len(r['ok'])>=1, json.dumps(r))
    await click(pg,'.page .sfrow >> nth=0',200); await click(pg,'.page [data-go=s07]',200)
    if not await ev(pg,"!!document.querySelector('[data-sf=rsvc].on')"): await click(pg,'[data-sf=rsvc] >> nth=0')
    await click(pg,'[data-sf=send]',300); rq=await ev(pg,F+".REQ5["+F+".mech()].deal"); rk=f'req:{rq}'; exq=(await dl(pg,rk))['exe']
    ok('E_quote_request_sent', (await dl(pg,rk))['st']=='sent')
    await as_(pg,exq,'mechanic'); await dsel(pg,rk); await go(pg,'s47'); await pg.fill('#f9-q','14000'); await click(pg,'[data-f9=quote]',200)
    ok('E_quote_answered_by_exec', (await dl(pg,rk))['st']=='quoted')
    # коммерческий SOS → отклик → выбор → чат → смета → заказ-наряд → завершение → подтверждение и оплата → 52
    s,k=await assign_mobile(pg)
    await dsel(pg,k); await go(pg,'s48'); await pg.fill('#f9-in','Еду, буду через 25 минут'); await click(pg,'[data-f9=send]',150)
    await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s22'); ok('E_chat_both_sides', 'Еду, буду через 25 минут' in await txt(pg))
    await pg.fill('#d6-in','Жду у заправки'); await click(pg,'[data-d6=send]',150)
    await as_(pg,'askar','mechanic'); await dsel(pg,k); await go(pg,'s47'); await lines(pg,[('work','Ремонт проводки','16000'),('part','Предохранитель','1500')]); await click(pg,'[data-f9=esend]',200)
    await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s17'); await click(pg,'[data-d6=approve]',200); d=await dl(pg,k)
    ok('E_estimate_version_wo', d['ok']==[1] and d['wo']=='WO-1202-045')
    await as_(pg,'askar','mechanic'); await dsel(pg,k); await go(pg,'s49'); await click(pg,'[data-f9=start]',200); await go(pg,'s50'); await pg.fill('#f9-rt','Заменён предохранитель, зачищен разъём'); await pg.fill('#f9-km','24650'); await click(pg,'[data-f9=done]',200)
    await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s19'); await click(pg,'[data-d6=confirm]',150); await click(pg,'[data-d6=pay]',200); pay=(await dl(pg,k))['pay']
    ok('E_confirm_pay', pay and pay['total']==18375 and pay['payout']==15750, json.dumps(pay))
    await as_(pg,'askar','mechanic'); await hs(pg,'s52',200); bz=await ev(pg,F+".b12()")
    ok('E_income_52', len(bz['ops'])==1 and bz['ops'][0]['pay']==pay['id'] and bz['sum']['payout']==15750)
    await as_(pg,'ruslan','mechanic'); await hs(pg,'s52',200); ok('E_isolation_income', (await ev(pg,F+".b12()"))['ops']==[])
    await dsel(pg,k); await go(pg,'s48'); ok('E_isolation_foreign_order', 'Нет доступа к заказу' in await txt(pg))
    await as_(pg,'askar','mechanic'); await hs(pg,'s54',200); t=await pg.inner_text('.page .b12pub')
    ok('E_54_privacy', 'Askar Nurlanov' in t and not any(x in t for x in ['Телефон аккаунта','P-DEMO','15 750']))
    # A4 у райдера
    await as_(pg,'ilya','rider'); await hs(pg,'s35',200); ok('E_A4_hidden_default', not (await ev(pg,F+".pubOf('ilya')"))['on'])
    # ================= O. Офлайн (B-013): все 44 экрана в своей роли =================
    OFF={}; offbad=[]
    for who,lst in [('rider',[n for n in MVP if expect(n,'rider')]),('mech',[n for n in MVP if META[n]['role']=='mechanic']),('guest',['01','02'])]:
      await as_who(pg,who)
      if who=='rider': await dsel(pg,k)
      if who=='mech': await dsel(pg,k)
      await net(pg,False)
      for n in lst:
        await hs(pg,'s03',40); await hs(pg,f's{n}',100)
        if who in ('rider','mech') and n in ('16','17','18','19','20','22','47','48','49','50','51'): await dsel(pg,k); await hs(pg,'s03',30); await hs(pg,f's{n}',100)
        t=await txt(pg) if n not in ('03','05') else await ev(pg,"document.body.innerText")
        mark=OFFRX.search(t); dis=await ev(pg,"[...document.querySelectorAll('.page.on .btn.primary')].filter(b=>b.disabled).length")
        snippet=(t[max(0,mark.start()-30):mark.end()+60].replace('\n',' ') if mark else '')
        OFF[n]={'who':who,'marker':bool(mark),'disabled_primary':dis,'text':snippet,'rule':META[n]['off']}
        if not mark and 'Работает' not in META[n]['off'] and 'Доступен офлайн' not in META[n]['off'] and n not in ('07','44'): offbad.append(n)
      await net(pg,True)
    ok('O_offline_marked_44', not offbad, json.dumps(offbad))
    # 07 и 44 в рабочем состоянии: без сети отправка недоступна и не имитируется
    await as_who(pg,'rider'); await hs(pg,'s08',150); await click(pg,'.page .sfrow >> nth=1',200); await click(pg,'.page [data-go=s07]',200); await net(pg,False); await hs(pg,'s03',40); await hs(pg,'s07',150); t7=await txt(pg)
    ok('O_07_offline_no_fake_send', OFFRX.search(t7) is not None and await ev(pg,"(()=>{const b=document.querySelector('[data-sf=send]');return !b||b.disabled})()"), t7[:300]); await net(pg,True)
    await as_who(pg,'rider'); await request(pg,'mobile','chain'); await as_(pg,'ruslan','mechanic'); await sel(pg,'mobile'); await net(pg,False); await go(pg,'s44'); t44=await txt(pg)
    ok('O_44_offline_send_disabled', OFFRX.search(t44) is not None and await ev(pg,"(()=>{const b=document.querySelector('[data-w8=send]');return !b||b.disabled})()"), t44[:300]); await net(pg,True)
    OFF['07']['context']=t7[:200]; OFF['44']['context']=t44[:200]
    # SOS-черновик переживает перезагрузку офлайн, без автоотправки
    await as_who(pg,'rider'); await pg.evaluate(F+".ORDER_RAW.status!=='draft'&&"+F+".newOrder()"); await hs(pg,'s09',150)
    if await ev(pg,"!!document.querySelector('[data-s=start]')"): await click(pg,'[data-s=start]',150)
    else: await click(pg,'.sxdraft [data-s=go]',150)
    await pg.context.set_offline(True); await net(pg,False)
    await click(pg,'[data-s=bike][data-v="0"]') if await ev(pg,"!!document.querySelector('[data-s=bike][data-v=\"0\"]')") else None
    await pg.fill('#sx-landmark','Офлайн: перевал'); await click(pg,'[data-s=next]'); await click(pg,'[data-s=cat][data-v=fuel]'); await click(pg,'[data-s=next]'); await click(pg,'[data-s=exit]'); await click(pg,'[data-s=exitsave]',200)
    await pg.reload(); await pg.add_style_tag(content=css+'.toast{display:none!important}'); await pg.wait_for_function('!!window.__frame',timeout=20000); await pg.wait_for_timeout(1200)
    await net(pg,False); await hs(pg,'s09',150); t=await txt(pg)
    ok('O_sos_draft_reload_offline', 'ЧЕРНОВИК ЗАЯВКИ' in t.upper() and await ev(pg,F+".ORDER.status")=='draft')
    await pg.context.set_offline(False); await net(pg,True); await pg.wait_for_timeout(500)
    ok('O_no_autosend', await ev(pg,F+".ORDER.status")=='draft')
    # ================= L. RU / EN / KZ (заявленные экраны 01–02, 09–16) =================
    LANG={}
    for lang in ['en','kk']:
      await hs(pg,'s09',120); await pg.evaluate(f"document.querySelector('.page.on [data-a=lang][data-v={lang}]').click()"); await pg.wait_for_timeout(150)
      for n in ['09','10','11','12','13','14']:
        await hs(pg,f's{n}',120); t=await ev(pg,"document.querySelector('.page.on .phead h2').textContent+' | '+[...document.querySelectorAll('.page.on .pbody button, .page.on .pbody h4, .page.on .pbody .eyebrow')].slice(0,6).map(e=>e.textContent.trim()).join(' / ')")
        cyr=len(re.findall(r'[А-Яа-яЁё]{4,}',t)) if lang=='en' else 0
        LANG[f'{lang}:{n}']=(t[:140],cyr)
      await hs(pg,'s09',120); await pg.evaluate("document.querySelector('.page.on [data-a=lang][data-v=ru]').click()"); await pg.wait_for_timeout(150)
    ok('L_en_headers_translated', all(v[1]==0 for k2,v in LANG.items() if k2.startswith('en')), json.dumps({k2:v for k2,v in LANG.items() if v[1]},ensure_ascii=False))
    json.dump({'matrix':MATRIX,'offline':OFF,'lang':LANG},open(f'{OUT}/m1_matrix.json','w'),ensure_ascii=False,indent=1)
    ok('E_no_page_errors', not pg.errs, str(pg.errs[:3]))
    ext=sorted(set(re.sub(r'https?://([^/]+)/.*',r'\1',u) for u in netfail))
    ok('N_network_failures_external_only', all(h in ('tiles.openfreemap.org','fonts.googleapis.com','fonts.gstatic.com','images.unsplash.com') for h in ext), json.dumps(ext))
    json.dump({'netfail_hosts':ext,'console':cons[:40]},open(f'{OUT}/m1_console_network.json','w'),ensure_ascii=False,indent=1)
    # ================= V. Визуальный обход 44 экранов с данными =================
    b2=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'],ignore_default_args=['--hide-scrollbars'])
    CLIP="""()=>[...document.querySelectorAll('.page.on .tagx,.page.on .eyebrow,.page.on .btn,.page.on .nb,.page.on .d6t')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow==='visible'}).slice(0,3).map(e=>e.className+': '+e.textContent.trim().slice(0,30))"""
    STRUCT="""()=>{const pg=document.querySelector('.page.on');if(!pg||!pg.classList.contains('on'))return [];return [...pg.children].filter(e=>!e.matches('.phead,.pbody,.sxmodal,.drawer')).map(e=>e.className||e.tagName)}"""
    for w,h in [(320,640),(360,740),(390,844),(440,956),(768,1024),(1440,900)]:
      for theme in ['dark','light']:
        pv=await page(b2,U,w,h,1 if w>700 else 2,w<700); pg=pv
        if theme=='light': await hs(pg,'s35',150); await click(pg,'.page [data-theme=light]',200)
        s,k=await assign_mobile(pg)
        await dsel(pg,k); await go(pg,'s47'); await lines(pg,[('work','Выезд, диагностика и ремонт электропроводки с заменой разъёмов','16000')]); await click(pg,'[data-f9=esend]',150)
        await go(pg,'s48'); await pg.fill('#f9-in','Длинное сообщение исполнителя о ходе работ: '+'проверил проводку, окисление на разъёме датчика. '*6); await click(pg,'[data-f9=send]',150)
        await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s17'); await click(pg,'[data-d6=approve]',150)
        await as_(pg,'askar','mechanic'); await dsel(pg,k); await go(pg,'s49'); await click(pg,'[data-f9=start]',150); await go(pg,'s50'); await pg.fill('#f9-rt','Заменён предохранитель цепи зажигания, зачищен разъём'); await pg.fill('#f9-km','24650'); await click(pg,'[data-f9=done]',150)
        await as_(pg,'ilya','rider'); await dsel(pg,k); await go(pg,'s19'); await click(pg,'[data-d6=confirm]',120); await click(pg,'[data-d6=pay]',150)
        bad={}
        async def sweep(who,lst):
          for n in lst:
            await dsel(pg,k); await hs(pg,'s03',30); await hs(pg,f's{n}',110)
            if n in ('03','05'): continue
            o=await ev(pg,OVF); o['clip']=await ev(pg,CLIP); o['struct']=await ev(pg,STRUCT)
            if o['doc']>0 or o['body']>0 or o['bad'] or o['clip'] or o['struct']: bad[f'{who}:{n}']=o
            if w in (320,1440) or n in ('09','16','19','47','51','52','54'): await pg.screenshot(path=f'{OUT}/v_{w}_{theme}_{n}.png')
        await sweep('rider',[n for n in MVP if expect(n,'rider')])
        await as_(pg,'askar','mechanic'); await sweep('mech',[n for n in MVP if META[n]['role']=='mechanic'])
        await as_who(pg,'guest'); await sweep('guest',['01','02'])
        ok(f'V_layout_44_{w}_{theme}', not bad, json.dumps(bad)[:600])
        ok(f'V_no_errors_{w}_{theme}', not pg.errs, str(pg.errs[:2]))
        await pg.close()
    await b2.close(); await b.close()
  json.dump(R,open(f'{OUT}/results.json','w'),ensure_ascii=False,indent=1)
  print('TOTAL',sum(1 for v in R.values() if v[0]),'/',len(R))
asyncio.run(m())
