import asyncio, json, sys, os, re
OUTDIR=sys.argv[1]
exec(open('test_stage31.py').read().split('\nasync def m():')[0])
OUT=OUTDIR; os.makedirs(OUT,exist_ok=True)
SFX=F+".setSF"
async def crit(pg,**kw): await pg.evaluate(f"{F}.sfReset();{SFX}({json.dumps(kw)})")
async def res(pg): return await ev(pg,F+".results()")
OVF="""()=>{const d=document.documentElement;const b=document.querySelector('.page.on .pbody');const W=d.clientWidth;
  const bad=[...document.querySelectorAll('.page.on *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>W+1&&!e.closest('.sfsec,.sfscroll')}).slice(0,3).map(e=>e.className||e.tagName);
  return {doc:d.scrollWidth-d.clientWidth,body:b?b.scrollWidth-b.clientWidth:0,bad}}"""
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=await page(b,U,390,844); await pg.evaluate("localStorage.clear()")
    # ---------- 1. 08: вкладка «Поиск», мотоцикл из гаража подставлен ----------
    await hs(pg,'s03'); await click(pg,'.nav button >> nth=1',250); t=await txt(pg)
    ok('s08_from_search_tab_K4', await cur(pg)=='s08' and 'Поиск услуг' in t)
    sf=await ev(pg,F+".SF()")
    ok('s08_prefill_from_garage', sf['bike']=='B1' and sf['cls']=='adv' and sf['pwr']=='ice' and 'Honda CRF1100L Africa Twin' in t, json.dumps(sf))
    ok('s08_demo_marked', 'ДЕМО' in await pg.inner_text('.page .phead') and 'анкета и проверка документов — этап 7' in t)
    r=await res(pg)
    ok('s08_default_results', [x[0] for x in r['ok']][:5]!=[] and dict(r['ok'])=={1:'ok',2:'ok',3:'ok',4:'unc',5:'ok',7:'ok'} and r['no']==[], json.dumps(r))
    ok('s08_unconfirmed_last_and_labelled', r['ok'][-1]==[4,'unc'] and 'не подтверждена' in t.lower() and 'Исполнитель не заявил классы' in t, json.dumps(r['ok'])+t[-300:])
    await pg.screenshot(path=f'{OUT}/390_08_поиск.png')
    # быстрый поиск по строке сохраняет фокус
    await pg.fill('#sf-q','электр'); await pg.wait_for_timeout(150)
    ok('s08_text_search', [x[0] for x in (await res(pg))['ok']]==[1,2,3,5] or set(x[0] for x in (await res(pg))['ok'])=={1,2,3,5}, json.dumps(await res(pg)))
    ok('s08_search_keeps_focus', await ev(pg,"document.activeElement&&document.activeElement.id")=='sf-q')
    await pg.fill('#sf-q',''); await pg.wait_for_timeout(150)
    # ---------- 2. Таблица сценариев совместимости ----------
    cases=[
      ('ICE_adv', dict(cls='adv',pwr='ice'), {1:'ok',2:'ok',3:'ok',4:'unc',5:'ok',7:'ok'}, []),
      ('EV_naked', dict(cls='naked',pwr='ev'), {4:'unc',5:'ok',7:'ok'}, [1,2,3]),
      ('hybrid_scooter', dict(cls='scooter',pwr='hybrid'), {2:'ok',4:'unc',5:'ok',7:'ok'}, [1,3]),
      ('unknown_both', dict(cls='unknown',pwr='unknown'), {1:'unc',2:'unc',3:'unc',4:'unc',5:'unc',7:'unc'}, []),
      ('unknown_cls_ice', dict(cls='unknown',pwr='ice'), {1:'unc',2:'unc',3:'unc',4:'unc',5:'unc',7:'unc'}, []),
      ('pwr_match_not_cls', dict(cls='scooter',pwr='ice'), {2:'ok',4:'unc',5:'ok',7:'ok'}, [1,3]),
      ('cls_match_not_pwr', dict(cls='adv',pwr='ev'), {4:'unc',5:'ok',7:'ok'}, [1,2,3]),
      ('incompatible_class_susp', dict(cls='cruiser',pwr='ice',svc='susp'), {3:'ok'}, [1]),
      ('evhv_only_qualified', dict(svc='evhv',cls='naked',pwr='ev'), {5:'ok'}, []),
      ('tow_kind', dict(kind='tow',cls='moped',pwr='ev'), {7:'ok'}, []),
      ('no_bike_no_check', dict(), {1:'none',2:'none',3:'none',4:'none',5:'none',7:'none'}, []),
    ]
    table=[]
    for name,c,exp_ok,exp_no in cases:
      await crit(pg,**c); r=await res(pg); got=dict((k,v) for k,v in r['ok'])
      good=got==exp_ok and sorted(r['no'])==sorted(exp_no); table.append((name,c,got,r['no'],good))
      ok(f'compat_{name}', good, json.dumps({'ok':got,'no':r['no']}))
    open(f'{OUT}/scenarios.md','w').write('| Сценарий | Критерии | Подходят / не подтверждено | Не подходят | Итог |\n|---|---|---|---|---|\n'+'\n'.join(f"| {n} | {json.dumps(c,ensure_ascii=False)} | {g} | {no} | {'PASS' if gd else 'FAIL'} |" for n,c,g,no,gd in table)+'\n')
    # причины видны, исключение не молчаливое
    await crit(pg,cls='naked',pwr='ev'); await hs(pg,'s03'); await hs(pg,'s08',200); t=await txt(pg)
    ok('excluded_listed_with_reason', 'Не подходят по технике: 3' in t and (await ev(pg,"document.querySelector('.sfno').innerText")).count('ДВС')==0)
    await ev(pg,"document.querySelector('.sfno summary').click()"); await pg.wait_for_timeout(100); t=await txt(pg)
    ok('excluded_reason_text', 'Askar Nurlanov — Электро — не заявлено' in t, t[-400:])
    # нет совместимых → понятное состояние и корректировка
    await crit(pg,svc='evhv',cls='cruiser',pwr='ev'); await hs(pg,'s03'); await hs(pg,'s08',200); t=await txt(pg)
    ok('no_matches_state', 'нет совместимых исполнителей' in t.lower() and 'Сбросить все' in t and 'Не подходят по технике: 1' in t, t[:600])
    await pg.screenshot(path=f'{OUT}/390_08_нет_совместимых.png')
    await click(pg,'.sfempty [data-sf=clr][data-v=cls]'); r=await res(pg)
    ok('no_matches_fix_by_reset_class', dict((k,v) for k,v in r['ok'])=={5:'ok'} and (await ev(pg,F+".SF()"))['cls']=='')
    # сброс одного и всех
    await crit(pg,svc='chain',cls='adv',pwr='ice',radius=3); await hs(pg,'s03'); await hs(pg,'s08',200)
    await click(pg,'.sfact [data-sf=clr][data-v=radius]'); s1=await ev(pg,F+".SF()")
    ok('reset_one_filter', s1['radius']==0 and s1['svc']=='chain' and s1['cls']=='adv')
    await click(pg,'.sfact [data-sf=clr][data-v=all]'); s2=await ev(pg,F+".SF()")
    ok('reset_all_filters', s2['svc']=='' and s2['cls']=='' and s2['pwr']=='' and s2['bike'] is None and s2['radius']==0 and '.sfact' and not await ev(pg,"!!document.querySelector('.sfact')"))
    # ---------- 3. 04: мотоцикл из гаража, старая запись без новых полей, ручная правка ----------
    await hs(pg,'s04',200); t=await txt(pg)
    ok('s04_opens', await cur(pg)=='s04' and 'класс / назначение' in t.lower() and 'силовая установка' in t.lower() and 'проверяются независимо' in t)
    await click(pg,'[data-sf=bike][data-v=B2]'); t=await txt(pg); s=await ev(pg,F+".SF()")
    ok('old_garage_record_no_new_fields', s['bike']=='B2' and s['cls']=='' and s['pwr']=='' and 'класс и силовая установка не указаны' in t and 'Заполнять не обязательно' in t)
    ok('old_garage_record_unchanged', 'cls' not in (await ev(pg,F+".USERS.ilya.garage[1]")) or (await ev(pg,F+".USERS.ilya.garage[1].cls")) in (None,''))
    await click(pg,'[data-sf=bike][data-v=B1]'); await click(pg,'[data-sf=pwr][data-v=hybrid]'); s=await ev(pg,F+".SF()"); t=await txt(pg)
    ok('garage_prefill_editable', s['cls']=='adv' and s['pwr']=='hybrid' and s['manual'] and 'гараж не меняется' in t and await ev(pg,F+".USERS.ilya.garage[0].pwr")=='ice')
    await pg.screenshot(path=f'{OUT}/390_04_фильтры.png')
    n=await ev(pg,"document.querySelector('[data-sf=apply]').innerText"); rr=await res(pg)
    ok('s04_live_count', n.split('\n')[0]==f"Подходят: {rr['conf']}" and (not rr['unc'] or f"ещё {rr['unc']} — не подтверждено" in n), n)
    await click(pg,'[data-sf=pwr][data-v=ice]')
    # ---------- 4. Сквозной сценарий 08 → 06 → 07 → ожидание → возврат с контекстом ----------
    await crit(pg,svc='chain',cls='adv',pwr='ice',bike='B1'); await hs(pg,'s03'); await hs(pg,'s08',200)
    ctx=await ev(pg,F+".SF()")
    await click(pg,'.page .sfrow >> nth=0',200); mech=await ev(pg,F+".mech()"); t=await txt(pg)
    ok('e2e_08_to_06', await cur(pg)=='s06' and mech in (1,2,3), str(mech))
    ok('s06_profile_content', all(x in t.lower() for x in ['типы помощи','классы техники','силовые установки','совместимость с вашим запросом','верифицирован · демо','не заменяет верификацию']), '')
    await pg.screenshot(path=f'{OUT}/390_06_профиль.png')
    await click(pg,'.page [data-go=s07]',200); t=await txt(pg)
    ok('e2e_06_to_07', await cur(pg)=='s07' and 'Отправить запрос · ДЕМО' in t)
    q=await ev(pg,F+f".REQ5[{mech}]")
    ok('s07_prefilled_from_search', q['svc']==['chain'] and q['crit']['bike']=='B1' and q['crit']['cls']=='adv', json.dumps(q))
    await click(pg,'[data-sf=rsvc][data-v=chain]'); await click(pg,'[data-sf=send]'); t=await txt(pg)
    ok('s07_validation', 'Выберите хотя бы одну услугу' in t and (await ev(pg,F+f".REQ5[{mech}].status"))=='draft')
    await click(pg,'[data-sf=rsvc][data-v=chain]'); await pg.fill('#sf-com','Цепь стучит на 3-й передаче'); await pg.wait_for_timeout(80)
    await pg.screenshot(path=f'{OUT}/390_07_запрос.png')
    await click(pg,'[data-sf=send]',200); t=await txt(pg)
    ok('s07_K12_waiting_state', await cur(pg)=='s07' and 'Запрос отправлен, ждём ответ.' in t and 'ДЕМО' in t and 'исполнителю ничего не отправлено' in t and 'Цепь стучит' in t)
    await pg.screenshot(path=f'{OUT}/390_07_ждём_ответ.png')
    await click(pg,'[data-sf=backsearch]',300)
    ok('e2e_back_to_search_context', await cur(pg)=='s08' and await ev(pg,F+".SF()")==ctx, json.dumps(await ev(pg,F+".SF()")))
    await pg.go_forward(); await pg.wait_for_timeout(200)
    ok('history_forward_to_06', await cur(pg)=='s06')
    await click(pg,'.page [data-go=s07]',200)
    ok('sent_state_kept', 'Запрос отправлен, ждём ответ.' in await txt(pg))
    await click(pg,'[data-sf=withdraw]'); ok('withdraw_demo', 'Предыдущий запрос отозван' in await txt(pg))
    await click(pg,'[data-act=pback]',200); await click(pg,'[data-act=pback]',200)
    ok('pback_returns_to_08_with_filters', await cur(pg)=='s08' and await ev(pg,F+".SF()")==ctx)
    # 04 → «Показать» возвращает в 08
    await click(pg,'.page [data-go=s04]',200); await click(pg,'[data-sf=svc][data-v=diag]'); await click(pg,'[data-sf=apply]',250)
    ok('s04_apply_back_to_08', await cur(pg)=='s08' and (await ev(pg,F+".SF()"))['svc']=='diag')
    # ---------- 5. Карта: результаты подбора на главном экране и обратно в 06 ----------
    await crit(pg,cls='naked',pwr='ev'); await hs(pg,'s03'); await hs(pg,'s08',200)
    await click(pg,'.page [data-sf=onmap]',700)
    ids=await ev(pg,F+".visibleIds()")
    ok('map_shows_matches', await cur(pg)=='s03' and sorted(ids)==[4,5,7] and 'Подходят: 2 · не подтверждено: 1' in await pg.inner_text('.sheet-b'), str(ids))
    await pg.screenshot(path=f'{OUT}/390_03_карта_подбор.png')
    await ev(pg,"document.querySelector('.sheet-b .li[data-id=\"5\"]').click()"); await pg.wait_for_timeout(400)
    ok('map_card_to_profile_button', await ev(pg,"!!document.querySelector('.sheet-b .sfprof')"))
    await ev(pg,"document.querySelector('.sheet-b .sfprof').click()"); await pg.wait_for_timeout(250)
    ok('map_card_opens_06', await cur(pg)=='s06' and await ev(pg,F+".mech()")==5 and 'EV: высоковольтная система · квалификация отмечена (ДЕМО)' in await txt(pg))
    await click(pg,'[data-act=pback]',400); await ev(pg,"document.querySelector('.sheet-b [data-act=back]')&&document.querySelector('.sheet-b [data-act=back]').click()"); await pg.wait_for_timeout(300)
    await ev(pg,"document.querySelector('.sheet-b [data-sf=mapoff]').click()"); await pg.wait_for_timeout(300)
    ok('map_reset_restores_all', len(await ev(pg,F+".visibleIds()"))==10 and not await ev(pg,F+".onMap()"))
    # ---------- R2. Замечания QA этапа 5, раунд 1 ----------
    # P1: ручные класс/установка доходят до 07 и состояния ожидания (сценарий ChatGPT)
    pgp=await page(b,U+'#s08',390,844)
    await click(pgp,'.page [data-go=s04]',200); await click(pgp,'[data-sf=cls][data-v=naked]'); await click(pgp,'[data-sf=pwr][data-v=ev]'); await click(pgp,'[data-sf=apply]',250)
    await click(pgp,'.page .sfrow[data-mech="5"]',200); t6=await txt(pgp)
    ok('R2_P1_06_compat_naked_ev', 'Нейкед — заявлено' in t6 and 'Электро — заявлено' in t6)
    await click(pgp,'.page [data-go=s07]',200); t7=await txt(pgp)
    crit7=await ev(pgp,"document.querySelector('.sfcrit').innerText")
    ok('R2_P1_07_shows_search_snapshot', 'Honda CRF1100L Africa Twin' in crit7 and 'Нейкед' in crit7 and 'Электро' in crit7 and 'изменены в поиске вручную' in crit7 and 'подходит' in crit7.lower(), crit7)
    await click(pgp,'[data-sf=rsvc][data-v=elec]'); await click(pgp,'[data-sf=send]',200)
    critS=await ev(pgp,"document.querySelector('.sfcrit').innerText")
    ok('R2_P1_waiting_shows_snapshot', 'Запрос отправлен, ждём ответ.' in await txt(pgp) and 'Нейкед' in critS and 'Электро' in critS and 'на момент отправки' in critS.lower(), critS)
    snap=await ev(pgp,F+".REQ5[5].crit")
    ok('R2_P1_snapshot_data', snap=={'bike':'B1','cls':'naked','pwr':'ev','manual':True}, json.dumps(snap))
    # новый поиск того же исполнителя: отправленный запрос сохраняет свой снимок
    await pgp.evaluate(F+".setSF({cls:'scooter',pwr:'hybrid',manual:true})"); await hs(pgp,'s08',150); await hs(pgp,'s07',200)
    critS2=await ev(pgp,"document.querySelector('.sfcrit').innerText")
    ok('R2_P1_sent_snapshot_kept_after_new_search', 'Нейкед' in critS2 and 'Электро' in critS2 and (await ev(pgp,F+".REQ5[5].crit.cls"))=='naked')
    # черновик при новом поиске обновляется явно, не молча
    await click(pgp,'[data-sf=withdraw]',150)
    await pgp.evaluate(F+".setSF({cls:'moped',pwr:'ev',manual:true})"); await hs(pgp,'s08',150); await hs(pgp,'s07',200); t7=await txt(pgp)
    ok('R2_P1_draft_resync_with_notice', 'Черновик обновлён по новому поиску' in t7 and 'Мопед / другое' in await ev(pgp,"document.querySelector('.sfcrit').innerText"))
    # смена мотоцикла в 07 → совместимость пересчитана и показано расхождение до отправки
    await pgp.select_option('#sf-bike','B2'); await pgp.wait_for_timeout(150); c2=await ev(pgp,"document.querySelector('.sfcrit').innerText")
    ok('R2_P1_bike_change_recomputes', 'KTM 890 Adventure R' in c2 and 'не подтверждена' in c2.lower() and 'не указан в гараже' in c2, c2)
    await pgp.select_option('#sf-bike','B1'); await pgp.wait_for_timeout(150); c3=await ev(pgp,"document.querySelector('.sfcrit').innerText")
    ok('R2_P1_bike_change_compat_ok', 'Adventure' in c3 and 'ДВС' in c3 and 'подходит' in c3.lower(), c3)
    # мотоцикл вне гаража: признаки из поиска
    await pgp.evaluate(F+".setSF({bike:null,cls:'scooter',pwr:'ev',manual:false})"); await hs(pgp,'s08',150); await hs(pgp,'s07',200)
    c4=await ev(pgp,"document.querySelector('.sfcrit').innerText")
    ok('R2_P1_bike_outside_garage', 'не из гаража' in c4 and 'Скутер' in c4 and 'Электро' in c4, c4)
    await pgp.screenshot(path=f'{OUT}/390_07_снимок_подбора.png')
    # P2: 0 подтверждённых → честное состояние, неподтверждённые отдельно
    await pgp.evaluate(F+".sfReset()"); await hs(pgp,'s08',150); await click(pgp,'.page [data-go=s04]',200)
    await click(pgp,'[data-sf=cls][data-v=scooter]'); await click(pgp,'[data-sf=pwr][data-v=hybrid]'); await click(pgp,'[data-sf=apply]',250)
    await click(pgp,'.page [data-sf=svc][data-v=engine]',200); t8=await txt(pgp); rr=await res(pgp)
    ok('R2_P2_counts_split', rr['conf']==0 and rr['unc']==1 and 'подходят: 0 · не подтверждено: 1' in t8.lower(), json.dumps(rr))
    ok('R2_P2_no_compatible_state', 'нет совместимых исполнителей' in t8.lower() and 'Подтверждённых совпадений: 0' in t8 and await ev(pgp,"!!document.querySelector('.sfempty [data-sf=clr]')"))
    ok('R2_P2_unconfirmed_separate_block', await ev(pgp,"document.querySelectorAll('.sfunc .sfrow').length")==1 and not await ev(pgp,"!!document.querySelector('.sfconf')") and 'совместимость не подтверждена: 1' in t8.lower())
    await pgp.screenshot(path=f'{OUT}/390_08_ноль_подтверждённых.png')
    # P3: старая запись выбрана — «мотоцикл выбран, признаки неизвестны»
    await pgp.evaluate(F+".sfReset()"); await hs(pgp,'s03',100); await hs(pgp,'s04',200); await click(pgp,'[data-sf=bike][data-v=B2]'); await click(pgp,'[data-sf=apply]',250)
    t8=await txt(pgp); rr=await res(pgp)
    ok('R2_P3_bike_selected_hint', 'Мотоцикл выбран: KTM 890 Adventure R' in t8 and 'Укажите мотоцикл в фильтрах' not in t8 and 'можно продолжить' in t8.lower())
    ok('R2_P3_unconfirmed_not_none', rr['checked'] and rr['conf']==0 and all(l=='unc' for _,l in rr['ok']) and 'не проверялась' not in t8.lower() and 'Класс мотоцикла не указан в гараже' in t8, json.dumps(rr))
    await click(pgp,'.page .sfrow >> nth=0',200)
    ok('R2_P3_continue_with_partial_data', await cur(pgp)=='s06' and 'не указан в гараже' in await txt(pgp))
    await pgp.screenshot(path=f'{OUT}/390_08_старая_запись.png')
    ok('R2_no_errors', not pgp.errs, str(pgp.errs[:2]))
    await pgp.close()
    # ---------- 6. Без сети ----------
    await crit(pg,cls='adv',pwr='ice',open=True); await net(pg,False); await hs(pg,'s08',200); t=await txt(pg)
    ok('offline_08_cache_note', 'Нет сети: поиск по сохранённым данным' in t and 'статус н/д' in t and 'без сети не применяется' in t)
    ok('offline_open_filter_not_applied', len((await res(pg))['ok'])==6)
    await click(pg,'.page .sfrow >> nth=0',200); await click(pg,'.page [data-go=s07]',200); t=await txt(pg)
    ok('offline_07_send_disabled_no_queue', await ev(pg,"document.querySelector('[data-sf=send]').disabled") and 'не ставится в очередь' in t)
    await pg.screenshot(path=f'{OUT}/390_07_без_сети.png')
    await net(pg,True)
    # ---------- 7. Роли и прямые ссылки ----------
    await pg.evaluate(F+".setRole('mechanic')")
    for r in ['s04','s06','s07','s08']:
      await hs(pg,r); ok(f'{r}_rider_only_guard', await ev(pg,"!!document.querySelector('.page .guard')") and 'Экран роли RIDER' in await txt(pg))
    await pg.evaluate(F+".setRole('rider')")
    pg2=await page(b,U+'#s06',390,844); t=await txt(pg2)
    ok('direct_link_06_without_selection', 'Исполнитель не выбран' in t and await ev(pg2,"!!document.querySelector('.page [data-go=s08]')"))
    pg3=await page(b,U+'#s07',390,844); ok('direct_link_07_without_selection', 'Исполнитель не выбран' in await txt(pg3))
    await pg2.close(); await pg3.close()
    # ---------- 8. Гараж: новые поля необязательны, отображаются ----------
    await hs(pg,'s33'); await click(pg,'[data-p=addbike]'); await pg.select_option('#nb-brand','Yamaha'); await pg.fill('#nb-model','NMAX'); await pg.fill('#nb-year','2024'); await click(pg,'[data-p=addsave]')
    g=await ev(pg,F+".USERS.ilya.garage"); nb=g[-1]
    ok('garage_add_without_new_fields', nb['model']=='NMAX' and nb.get('cls') is None and nb.get('pwr') is None, json.dumps(nb,ensure_ascii=False))
    await click(pg,f'[data-p=openbike][data-v={nb["id"]}]'); await click(pg,'[data-p=editbike]'); await pg.select_option('#eb-cls','scooter'); await pg.select_option('#eb-pwr','ev'); await click(pg,'[data-p=editsave]'); t=await txt(pg)
    ok('garage_edit_new_fields', 'Скутер / макси-скутер' in t and 'Электро' in t and await ev(pg,F+f".USERS.ilya.garage.find(b=>b.id==='{nb['id']}').pwr")=='ev')
    await click(pg,f'[data-p=svcbike]',250); s=await ev(pg,F+".SF()")
    ok('garage_34_to_08_with_bike', await cur(pg)=='s08' and s['bike']==nb['id'] and s['cls']=='scooter' and s['pwr']=='ev')
    ok('no_page_errors', not pg.errs, str(pg.errs[:3]))
    await pg.close()
    # ---------- 9. Ширины × темы: скриншоты и горизонтальная прокрутка (видимая полоса прокрутки) ----------
    b2=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'],ignore_default_args=['--hide-scrollbars'])
    for w,h in [(320,640),(360,740),(390,844),(440,956),(1440,900)]:
      for theme in ['dark','light']:
        pg=await page(b2,U,w,h,1 if w>900 else 2,w<900)
        if theme=='light': await hs(pg,'s35',150); await click(pg,'.page [data-theme=light]',200)
        bad={}
        for r,prep in [('s08',None),('s04',None),('s06',"document.querySelector('.page .sfrow')&&0"),('s07',None),('s08nm',None)]:
          if r=='s06': await hs(pg,'s08',150); await click(pg,'.page .sfrow >> nth=0',150)
          elif r=='s07': await click(pg,'.page [data-go=s07]',150)
          elif r=='s08nm': await crit(pg,svc='evhv',cls='cruiser',pwr='ev'); await hs(pg,'s03',100); await hs(pg,'s08',200)
          else: await hs(pg,r,200)
          o=await ev(pg,OVF)
          if o['doc']>0 or o['body']>0 or o['bad']: bad[r]=o
          await pg.screenshot(path=f'{OUT}/{w}_{theme}_{r}.png')
          if r=='s08nm': await ev(pg,F+".sfReset()")
        ok(f'no_overflow_{w}_{theme}', not bad, json.dumps(bad))
        ok(f'no_errors_{w}_{theme}', not pg.errs, str(pg.errs[:2]))
        await pg.close()
    await b2.close(); await b.close()
  json.dump(R,open(f'{OUT}/results.json','w'),ensure_ascii=False,indent=1)
  print('TOTAL',sum(1 for v in R.values() if v[0]),'/',len(R))
asyncio.run(m())
