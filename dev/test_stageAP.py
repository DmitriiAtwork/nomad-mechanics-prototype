# Этап A-P (#12): A1–A4 в существующих экранах. Только через интерфейс; синтетические данные.
import asyncio, json, sys, os, re
OUTDIR=sys.argv[1]
exec(open('test_stage9.py').read().split('\nasync def m():')[0])
OUT=OUTDIR; os.makedirs(OUT,exist_ok=True)
ORD="JSON.stringify(window.__frame.ORDER_RAW)"
async def vol(pg): return await ev(pg,F+".VOL.reqs")
async def to09(pg): await hs(pg,'s03',60); await hs(pg,'s09',200)
async def pubmodal(pg,uid):
  await click(pg,f'.apvol [data-ap=pub][data-v={uid}] >> nth=0',200); t=await pg.inner_text('.sxmodal'); await click(pg,'[data-ap=mclose]',120); return t
PRIV=['+995','4107','JH2SD','GE 7781','VBKTU','@','#SOS','P-DEMO','43.2','76.9','Ilya Sorokin']
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=await page(b,U,390,844); await pg.evaluate("localStorage.clear()")
    # ================= A1 =================
    await as_(pg,'ilya','rider'); await request(pg,'mobile','electric'); sos=await ev(pg,F+".ORDER_RAW.sos")
    await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s44'); await offer(pg,'16000','25')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'askar'); ord0=await ev(pg,ORD)
    await to09(pg); t=await txt(pg)
    ok('A1_entry_separate_emergency_visible', await ev(pg,"!!document.querySelector('.sosblock.emg .callmain')") and await ev(pg,"!!document.querySelector('.sosblock.vol [data-ap=vnew]')") and 'отклик не гарантирован' in t.lower().replace('отклик не гарантирован','отклик не гарантирован') or 'Отклик не гарантирован' in t)
    ok('A1_no_promise_no_payment', 'сроки не обещаются' in t and 'оплаты нет' in t)
    await click(pg,'[data-ap=vnew]',150); await click(pg,'[data-ap=vsend]',150); ok('A1_validation', 'Выберите, что случилось' in await txt(pg) and await vol(pg)==[])
    await click(pg,'[data-ap=vcat][data-v=wheels]'); await pg.fill('#ap-vnote','Прокол, нужен насос'); await click(pg,'[data-ap=vsend]',250)
    v=await vol(pg); t=await txt(pg)
    ok('A1_request_created_loc_hidden', len(v)==1 and v[0]['status']=='open' and v[0]['loc'] is False and 'скрыто — согласие не дано' in t and 'VH-001' in t)
    await pg.screenshot(path=f'{OUT}/390_A1_09_author.png', full_page=True)
    ok('A1_commercial_unchanged_after_create', await ev(pg,ORD)==ord0)
    await as_(pg,'dana','rider'); await to09(pg); t=await txt(pg)
    ok('A1_listen_off_by_default', 'Чужие запросы рядом не показываются' in t and 'VH-001' not in t)
    await hs(pg,'s35',200); await click(pg,'[data-ap=vlisten]',150); await to09(pg); t=await txt(pg)
    ok('A1_other_sees_request_hidden', 'VH-001' in t and 'Райдер · профиль скрыт' in t and 'Местоположение автора' in t and 'скрыто — согласие не дано' in t)
    await click(pg,'[data-ap=vjoin][data-v=VH-001]',200); v=await vol(pg); t=await txt(pg)
    ok('A1_voluntary_response', v[0]['resp'][0]['by']=='dana' and v[0]['resp'][0]['loc'] is False and 'Вы откликнулись' in t)
    await pg.screenshot(path=f'{OUT}/390_A1_09_responder.png', full_page=True)
    await as_(pg,'ilya','rider'); await to09(pg); t=await txt(pg)
    ok('A1_author_sees_responder_hidden_loc', 'Откликнулись добровольно · 1'.lower() in t.lower() and t.count('скрыто — согласие не дано')==2)
    await click(pg,'[data-ap=vloc][data-v=VH-001]',150)
    await as_(pg,'dana','rider'); await to09(pg); t=await txt(pg)
    ok('A1_consent_author_loc_shown_to_responder', 'демо-координаты' in t)
    await click(pg,'[data-ap=rloc][data-v=VH-001]',150)
    await as_(pg,'ilya','rider'); await to09(pg); t=await txt(pg)
    ok('A1_consent_responder_loc_shown_to_author', t.count('демо-координаты')>=2)
    await click(pg,'[data-ap=vloc][data-v=VH-001]',150)
    await as_(pg,'dana','rider'); await to09(pg); t=await txt(pg)
    ok('A1_revoke_hides_author_loc', 'Местоположение автора' in t and 'скрыто — согласие не дано' in t.split('Местоположение автора')[1][:80])
    await click(pg,'[data-ap=vleave][data-v=VH-001]',150); v=await vol(pg)
    ok('A1_withdraw_response', v[0]['resp'][0]['status']=='withdrawn' and v[0]['resp'][0]['loc'] is False)
    await click(pg,'[data-ap=vjoin][data-v=VH-001]',150); await click(pg,'[data-ap=rloc][data-v=VH-001]',150)
    await as_(pg,'ilya','rider'); await to09(pg); await click(pg,'[data-ap=vloc][data-v=VH-001]',150); await click(pg,'[data-ap=vclose][data-v=VH-001]',200); v=await vol(pg)
    ok('A1_close_stops_all_location', v[0]['status']=='closed' and v[0]['loc'] is False and all(x['loc'] is False for x in v[0]['resp']))
    await as_(pg,'dana','rider'); await to09(pg); t=await txt(pg)
    ok('A1_closed_visible_hidden', 'Запрос закрыт автором' in t and 'демо-координаты' not in t)
    await pg.screenshot(path=f'{OUT}/390_A1_09_closed.png', full_page=True)
    ok('A1_commercial_unchanged_after_all', await ev(pg,ORD)==ord0)
    # 14: отдельный вход в мастере
    await as_(pg,'dana','rider'); await hs(pg,'s09',150); await click(pg,'[data-s=start]',200)
    await click(pg,'[data-s=bike][data-v="0"]') if await ev(pg,"!!document.querySelector('[data-s=bike][data-v=\"0\"]')") else None
    await pg.fill('#sx-landmark','Трасса A-2'); await click(pg,'[data-s=next]'); await click(pg,'[data-s=cat][data-v=chain]'); await click(pg,'[data-s=next]'); await click(pg,'[data-s=tag][data-v=cantride]'); await click(pg,'[data-s=next]')
    ok('A1_14_option_enabled', await ev(pg,"!!document.querySelector('.sxopt.apv14:not([disabled])')"))
    await click(pg,'.sxopt.apv14',250); t=await txt(pg)
    ok('A1_14_to_09_form_prefilled', await cur(pg)=='s09' and await ev(pg,"!!document.querySelector('[data-ap=vcat][data-v=chain].on')") and await ev(pg,ORD)==ord0)
    await net(pg,False); await to09(pg); ok('A1_offline_send_disabled', await ev(pg,"document.querySelector('[data-ap=vsend]').disabled") and 'не уйдёт автоматически' in await txt(pg)); await net(pg,True)
    await click(pg,'[data-ap=vcancel]',120)
    # ================= A4 =================
    await as_(pg,'ilya','rider'); await hs(pg,'s32',200); t=await txt(pg)
    ok('A4_default_hidden_preview', 'ПУБЛИЧНЫЙ ПРОФИЛЬ РАЙДЕРА · СКРЫТ' in t.upper() and 'Сейчас другие видят только' in t)
    await hs(pg,'s35',200); ok('A4_fields_off_disabled_before_consent', await ev(pg,"[...document.querySelectorAll('[data-ap=pf]')].every(b=>b.disabled&&b.getAttribute('aria-checked')==='false')"))
    await click(pg,'[data-ap=ppub]',150); ok('A4_publish_needs_nick', 'Укажите ник' in await txt(pg) and not (await ev(pg,F+".pubOf('ilya')"))['on'])
    await pg.fill('#ap-nick','ilya@mail.kz'); await click(pg,'[data-ap=ppub]',150); ok('A4_nick_no_email', 'не должен содержать' in await txt(pg))
    await pg.fill('#ap-nick','SteppeRider'); await click(pg,'[data-ap=ppub]',200); pp=await ev(pg,F+".pubOf('ilya')")
    prev=await pg.inner_text('.ap4set .ap4prev')
    ok('A4_published_minimal', pp['on'] and not any(pp[k] for k in ['bikes','countries','trips','rating']) and 'SteppeRider' in prev and 'видны только ник и аватар' in prev)
    for k in ['bikes','countries','trips','rating']: await click(pg,f'[data-ap=pf][data-v={k}]',100)
    prev=await pg.inner_text('.ap4set .ap4prev')
    ok('A4_fields_each_toggle', all(x in prev for x in ['Honda CRF1100L Africa Twin','11 · ДЕМО','18 640 км','★ 4.9']))
    ok('A4_preview_never_private', not any(x in prev.replace('Никогда не публикуются: телефон, email, точное местоположение, VIN, госномер, документы и история заказов.','') for x in PRIV), prev)
    await pg.screenshot(path=f'{OUT}/390_A4_35_published.png', full_page=True)
    await click(pg,'[data-ap=pf][data-v=countries]',100); await click(pg,'[data-ap=pf][data-v=trips]',100)
    # второй участник видит только разрешённые поля
    await to09(pg); await click(pg,'[data-ap=vnew]',150); await click(pg,'[data-ap=vcat][data-v=fuel]'); await click(pg,'[data-ap=vsend]',200)
    await as_(pg,'dana','rider'); await to09(pg); t=await txt(pg); ok('A4_other_sees_nick', 'SteppeRider' in t)
    mt=await pubmodal(pg,'ilya')
    ok('A4_other_sees_allowed_only', 'SteppeRider' in mt and 'Honda CRF1100L Africa Twin' in mt and '★ 4.9' in mt and 'км в пути' not in mt and 'Страны' not in mt and not any(x in mt for x in PRIV), mt)
    await click(pg,'.apvol [data-ap=pub][data-v=ilya] >> nth=0',200); await pg.screenshot(path=f'{OUT}/390_A4_other_view.png'); await click(pg,'[data-ap=mclose]',120)
    await as_(pg,'ilya','rider'); await hs(pg,'s35',200); await click(pg,'[data-ap=punpub]',200); pp=await ev(pg,F+".pubOf('ilya')")
    ok('A4_revoke_hides_fully', not pp['on'] and not any(pp[k] for k in ['bikes','countries','trips','rating']))
    await as_(pg,'dana','rider'); await to09(pg); t=await txt(pg); mt=await pubmodal(pg,'ilya')
    ok('A4_other_after_revoke', 'SteppeRider' not in t and 'Райдер · профиль скрыт' in t and 'Профиль скрыт' in mt and 'Honda' not in mt)
    await as_(pg,'ilya','rider'); await to09(pg); await click(pg,'[data-ap=vclose] >> nth=0',150)
    # ================= A2 =================
    await hs(pg,'s33'); await click(pg,'[data-p=openbike][data-v=B1]',250); await click(pg,'[data-ap=redit][data-v=B1]',200)
    ok('A2_type_hint_prefill', 'Ориентир ДЕМО' in await txt(pg) and await ev(pg,"document.querySelector('#ap-rek').value")=='6000' and await ev(pg,"document.querySelector('#ap-rem').value")=='12')
    await click(pg,'[data-ap=rsave][data-v=B1]',150); ok('A2_needs_date_or_km', 'Задайте дату и/или пробег' in await txt(pg))
    today=await ev(pg,F+".todayIso()"); await pg.fill('#ap-rd',today); await pg.dispatch_event('#ap-rd','change'); await click(pg,'[data-ap=rsave][data-v=B1]',250)
    t=await txt(pg); ok('A2_saved_and_fired_locally', await ev(pg,F+".remDue('B1')") is True and 'пора' in t.lower() and 'сработало' in t)
    await pg.screenshot(path=f'{OUT}/390_A2_34_due.png', full_page=True)
    await hs(pg,'s33',200); t=await txt(pg); ok('A2_33_due_list', 'сработали локально' in t.lower() and await ev(pg,"!!document.querySelector('.apdue [data-p=openbike][data-v=B1]')"))
    await click(pg,'.apdue [data-p=openbike][data-v=B1]',250); ok('A2_opens_right_bike', await cur(pg)=='s34' and await ev(pg,F+".APP.bikeSel")=='B1')
    await click(pg,'[data-ap=rquote][data-v=B1]',300); ok('A2_to_quote_scenario_08', await cur(pg)=='s08' and await ev(pg,F+".SF().bike")=='B1' and await ev(pg,F+".SF().svc")=='to', json.dumps(await ev(pg,F+".SF()")))
    await click(pg,'.page .sfrow >> nth=0',250); await click(pg,'.page [data-go=s07]',250); ok('A2_08_06_07', await cur(pg)=='s07')
    # неизвестный тип: интервал вручную; без сети срабатывает по дате
    await hs(pg,'s33'); await click(pg,'[data-p=openbike][data-v=B2]',250); await click(pg,'[data-ap=redit][data-v=B2]',200)
    ok('A2_unknown_type_manual', 'Тип техники не указан' in await txt(pg) and await ev(pg,"document.querySelector('#ap-rek').value")=='')
    await pg.fill('#ap-rt','ТО-40 000'); await pg.fill('#ap-rd',today); await pg.dispatch_event('#ap-rd','change'); await click(pg,'[data-ap=rsave][data-v=B2]',150)
    ok('A2_unknown_requires_interval', 'задайте интервал вручную' in await txt(pg))
    await pg.fill('#ap-rem','6')
    await pg.context.set_offline(True); await net(pg,False)
    await click(pg,'[data-ap=rsave][data-v=B2]',250); t=await txt(pg)
    ok('A2_offline_date_fires_locally', await ev(pg,F+".remDue('B2')") is True and (await ev(pg,F+".USERS.ilya.garage.find(b=>b.id==='B2').rem"))['firedAt'] is not None and 'сработало' in t)
    await pg.context.set_offline(False); await net(pg,True)
    await hs(pg,'s35',200); await click(pg,'[data-p=toggle][data-v="notif.maint"]',150)
    await hs(pg,'s33',200); t=await txt(pg); ok('A2_settings_off', 'выключены в настройках' in t and not await ev(pg,"!!document.querySelector('.apdue')"))
    await click(pg,'[data-p=openbike][data-v=B1]',250); ok('A2_off_no_quote_button', not await ev(pg,"!!document.querySelector('[data-ap=rquote]')") and 'не срабатывают' in await txt(pg))
    await hs(pg,'s35',200); await click(pg,'[data-p=toggle][data-v="notif.maint"]',150); await hs(pg,'s33',200); ok('A2_settings_on_again', await ev(pg,"!!document.querySelector('.apdue')"))
    await click(pg,'[data-p=openbike][data-v=B1]',250); await click(pg,'[data-ap=rdone][data-v=B1]',200); r=await ev(pg,F+".USERS.ilya.garage.find(b=>b.id==='B1').rem")
    ok('A2_done_next_by_interval', r['date']>today and r['km']==48620+6000 and await ev(pg,F+".remDue('B1')") is False, json.dumps(r))
    # ================= A3 =================
    # сделка из начала теста (Ilya → Askar, выезд)
    sid=(await svc(pg,'mobile'))['id']; ksos=f"sos:{sos}:{sid}"
    await as_(pg,'ilya','rider'); await go(pg,'s16'); t=await txt(pg)
    ok('A3_16_card', 'код подтверждения' in t.lower() and await ev(pg,f"!!document.querySelector('[data-ap=a3new][data-v={sid}]')"))
    await click(pg,f'[data-ap=a3new][data-v={sid}]',200); A=await ev(pg,F+f".a3('{sid}')"); c1=A['codes'][0]['code']
    ok('A3_code_bound', len(c1)==6 and A['codes'][0]['for']=='askar' and A['codes'][0]['svc']==sid and 'демо-срок 10 мин' in await txt(pg))
    await pg.screenshot(path=f'{OUT}/390_A3_16_code.png', full_page=True)
    st0=(await svc(pg,'mobile'))['status']
    await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s45')
    await pg.fill(f'#ap-c{sid}','111111'); await click(pg,f'[data-ap=a3chk][data-v={sid}]',150); ok('A3_unknown_code', 'Код не найден' in await txt(pg))
    await pg.fill(f'#ap-c{sid}',c1); await click(pg,f'[data-ap=a3chk][data-v={sid}]',200); A=await ev(pg,F+f".a3('{sid}')"); s1=await svc(pg,'mobile')
    ok('A3_valid_event_no_status_change', len(A['events'])==1 and A['codes'][0]['used'] and s1['status']==st0 and 'Прибытие исполнителя подтверждено кодом' in await txt(pg), f'{st0}->{s1["status"]}')
    await pg.screenshot(path=f'{OUT}/390_A3_45_valid.png', full_page=True)
    await pg.fill(f'#ap-c{sid}',c1); await click(pg,f'[data-ap=a3chk][data-v={sid}]',150); ok('A3_reused_code', 'уже использован' in await txt(pg) and len((await ev(pg,F+f".a3('{sid}')"))['events'])==1)
    await as_(pg,'ilya','rider'); await go(pg,'s16'); ok('A3_16_event_visible', 'Прибытие исполнителя подтверждено кодом' in await txt(pg))
    await click(pg,f'[data-ap=a3new][data-v={sid}]',150); c2=(await ev(pg,F+f".a3('{sid}')"))['codes'][-1]['code']
    await click(pg,f'[data-ap=a3new][data-v={sid}]',150); c3=(await ev(pg,F+f".a3('{sid}')"))['codes'][-1]['code']
    await pg.evaluate("document.querySelector('.a3card details').open=true"); await click(pg,f'[data-ap=a3age][data-v={sid}]',150)
    await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s45')
    await pg.fill(f'#ap-c{sid}',c3); await click(pg,f'[data-ap=a3chk][data-v={sid}]',150); ok('A3_expired_code', 'Срок кода истёк' in await txt(pg))
    await pg.fill(f'#ap-c{sid}',c2); await click(pg,f'[data-ap=a3chk][data-v={sid}]',150); ok('A3_replaced_code', 'заменён новым' in await txt(pg))
    ok('A3_status_untouched_after_errors', (await svc(pg,'mobile'))['status']==st0 and len((await ev(pg,F+f".a3('{sid}')"))['events'])==1)
    # без сети — только черновик «не подтверждено»
    await as_(pg,'ilya','rider'); await go(pg,'s16'); await click(pg,f'[data-ap=a3new][data-v={sid}]',150); c4=(await ev(pg,F+f".a3('{sid}')"))['codes'][-1]['code']
    await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s45'); await net(pg,False); await go(pg,'s45')
    await pg.fill(f'#ap-c{sid}',c4); await click(pg,f'[data-ap=a3chk][data-v={sid}]',150); A=await ev(pg,F+f".a3('{sid}')"); t=await txt(pg)
    ok('A3_offline_local_draft', len(A['drafts'])==1 and len(A['events'])==1 and 'Не подтверждено' in t and 'Не отправляется автоматически' in t and await ev(pg,"document.querySelector('[data-ap=a3re]').disabled"))
    await pg.screenshot(path=f'{OUT}/390_A3_45_offline_draft.png', full_page=True)
    await net(pg,True); await go(pg,'s45'); A=await ev(pg,F+f".a3('{sid}')")
    ok('A3_no_autosend_after_reconnect', len(A['events'])==1 and len(A['drafts'])==1)
    await click(pg,'[data-ap=a3re]',200); A=await ev(pg,F+f".a3('{sid}')")
    ok('A3_explicit_reconfirm', len(A['events'])==2 and A['drafts']==[] and (await svc(pg,'mobile'))['status']==st0)
    # не запускает ремонт и не согласует смету; события видны на 49
    await click(pg,'[data-w8=act]',150) if (await svc(pg,'mobile'))['status']=='enroute' else None
    if (await svc(pg,'mobile'))['status']=='accepted':
      await click(pg,'[data-w8=act]',150); await click(pg,'[data-w8=act]',150)
    await dsel(pg,ksos); await go(pg,'s47'); await lines(pg,[('work','Ремонт проводки','16000')]); await click(pg,'[data-f9=esend]',200)
    ok('A3_does_not_approve_estimate', (await dl(pg,ksos))['st']=='estimate' and (await dl(pg,ksos))['wo'] is None)
    await as_(pg,'ilya','rider'); await dsel(pg,ksos); await go(pg,'s17'); await click(pg,'[data-d6=approve]',200)
    await as_(pg,'askar','mechanic'); await dsel(pg,ksos); await go(pg,'s49'); t=await txt(pg)
    ok('A3_49_events_history', 'события подтверждения' in t.lower() and t.count('Прибытие исполнителя подтверждено кодом')==2 and (await dl(pg,ksos))['st']=='approved')
    await pg.screenshot(path=f'{OUT}/390_A3_49_events.png', full_page=True)
    # чужое назначение: код эвакуатора у мастерской
    await as_(pg,'ilya','rider'); await request(pg,'tow_workshop','electric')
    await as_(pg,'steppe','mechanic'); await sel(pg,'workshop'); await go(pg,'s44'); await offer(pg,'9000','3')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'steppe')
    await as_(pg,'alatau','mechanic'); await sel(pg,'tow'); await go(pg,'s44'); await offer(pg,'22000','40')
    await as_(pg,'ilya','rider'); await go(pg,'s15'); await pick(pg,'alatau'); tid=(await svc(pg,'tow'))['id']; wid=(await svc(pg,'workshop'))['id']
    await go(pg,'s16'); await click(pg,f'[data-ap=a3new][data-v={tid}]',200); ct=(await ev(pg,F+f".a3('{tid}')"))['codes'][0]['code']
    await as_(pg,'steppe','mechanic'); await sel(pg,'workshop'); await go(pg,'s45')
    await pg.fill(f'#ap-c{wid}',ct); await click(pg,f'[data-ap=a3chk][data-v={wid}]',150)
    ok('A3_foreign_assignment', 'другого назначения' in await txt(pg) and (await ev(pg,F+f".a3('{tid}')"))['codes'][0]['used'] is False)
    await as_(pg,'alatau','mechanic'); await sel(pg,'tow'); await go(pg,'s45'); await pg.fill(f'#ap-c{tid}',ct); await click(pg,f'[data-ap=a3chk][data-v={tid}]',200)
    ok('A3_handover_tow_event', 'Передача мотоцикла эвакуатору подтверждено' in await txt(pg) and (await svc(pg,'tow'))['status']=='accepted')
    # замена исполнителя: старый код больше не действует
    await as_(pg,'ilya','rider'); await go(pg,'s16'); await click(pg,f'[data-ap=a3new][data-v={wid}]',200); cw=(await ev(pg,F+f".a3('{wid}')"))['codes'][0]['code']
    ok('A3_no_other_order_effect', (await svc(pg,'workshop'))['status']=='accepted')
    ok('no_page_errors', not pg.errs, str(pg.errs[:3])); await pg.close()
    # ================= Ширины × темы =================
    b2=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'],ignore_default_args=['--hide-scrollbars'])
    CLIP="""()=>[...document.querySelectorAll('.page.on .tagx,.page.on .eyebrow,.page.on .btn,.page.on .nb')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow==='visible'}).slice(0,3).map(e=>e.className+': '+e.textContent.trim().slice(0,30))"""
    STRUCT="""()=>{const pg=document.querySelector('.page.on');return [...pg.children].filter(e=>!e.matches('.phead,.pbody,.sxmodal')).map(e=>e.className||e.tagName)}"""
    for w,h in [(320,640),(360,740),(390,844),(440,956),(768,1024),(1440,900)]:
      for theme in ['dark','light']:
        pg=await page(b2,U,w,h,1 if w>700 else 2,w<700)
        if theme=='light': await hs(pg,'s35',150); await click(pg,'.page [data-theme=light]',200)
        bad={}
        async def chk(name):
          o=await ev(pg,OVF); o['clip']=await ev(pg,CLIP); o['struct']=await ev(pg,STRUCT)
          if o['doc']>0 or o['body']>0 or o['bad'] or o['clip'] or o['struct']: bad[name]=o
          await pg.screenshot(path=f'{OUT}/{w}_{theme}_{name}.png')
        await as_(pg,'ilya','rider'); await to09(pg); await click(pg,'[data-ap=vnew]',120); await click(pg,'[data-ap=vcat][data-v=wheels]'); await pg.fill('#ap-vnote','Прокол заднего колеса на перевале, нужен насос или жгуты для ремонта'); await click(pg,'[data-ap=vsend]',150); await click(pg,'[data-ap=vloc] >> nth=0',120); await chk('09_A1')
        await hs(pg,'s35',200); await pg.fill('#ap-nick','SteppeRiderFromAlmaty2026'); await click(pg,'[data-ap=ppub]',150)
        for k in ['bikes','countries','trips','rating']: await click(pg,f'[data-ap=pf][data-v={k}]',60)
        await chk('35_A1_A4'); await hs(pg,'s32',200); await chk('32_A4')
        await hs(pg,'s33'); await click(pg,'[data-p=openbike][data-v=B1]',200); await click(pg,'[data-ap=redit][data-v=B1]',150); await chk('34_A2_form')
        await pg.fill('#ap-rd',await ev(pg,F+".todayIso()")); await pg.dispatch_event('#ap-rd','change'); await click(pg,'[data-ap=rsave][data-v=B1]',200); await chk('34_A2_due')
        s,k=await assign_mobile(pg); sid=(await svc(pg,'mobile'))['id']
        await as_(pg,'ilya','rider'); await go(pg,'s16'); await click(pg,f'[data-ap=a3new][data-v={sid}]',150); await chk('16_A3'); c=(await ev(pg,F+f".a3('{sid}')"))['codes'][0]['code']
        await as_(pg,'askar','mechanic'); await sel(pg,'mobile'); await go(pg,'s45'); await pg.fill(f'#ap-c{sid}',c); await click(pg,f'[data-ap=a3chk][data-v={sid}]',150); await chk('45_A3')
        ok(f'G_layout_{w}_{theme}', not bad, json.dumps(bad))
        ok(f'G_no_errors_{w}_{theme}', not pg.errs, str(pg.errs[:2]))
        await pg.close()
    await b2.close(); await b.close()
  json.dump(R,open(f'{OUT}/results.json','w'),ensure_ascii=False,indent=1)
  print('TOTAL',sum(1 for v in R.values() if v[0]),'/',len(R))
asyncio.run(m())
