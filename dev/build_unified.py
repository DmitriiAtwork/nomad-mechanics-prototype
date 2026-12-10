import json,base64,re,shutil,os
s=open('ds_app.html').read()
def rep(a,b):
    global s
    assert s.count(a)==1,(a,s.count(a)); s=s.replace(a,b)
rep("<title>NOMAD MECHANICS — DS 1.0.2 · главный экран</title>","<title>NOMAD MECHANICS — единый прототип · этап A-P · четыре дополнения MVP</title>")
rep("const VERSION = 'Design System 1.0';","const VERSION = 'Единый прототип · этап A-P (A1–A4) · DS 1.0.2';")
css=open('frame.css').read()
rep("</style>\n</head>", css+"\n</style>\n</head>")
meta=open('screens_meta.json').read()
# этап 3: роль механика — только через экраны 37–40; демо-верификация — только в инструментах тестирования
rep('<button class="btn primary" data-act="verifygate">Пройти регистрацию (демо)</button>','<button class="btn primary" data-act="verifygate">Стать механиком: анкета и верификация (37)</button>')
rep('Не реализовано технически: проверка документов. В прототипе роль включается демо-переключателем.','Не реализовано технически: проверка документов. Демо-верификация есть только в «Инструментах тестирования» в настройках.')
rep('<div class="grp"><div class="eyebrow">Демо-управление прототипом</div>','<div class="grp"><div class="eyebrow">Инструменты тестирования · ТЕСТ</div>')
rep('<span><b>Верификация механика</b><small>','<span><b>ТЕСТ: верификация механика</b><small>')
js=open('frame.js').read().replace('__SCREENS__',meta)+'\n'+open('auth.js').read()+'\n'+open('sos.js').read()+'\n'+open('sosx.js').read()+'\n'+open('profile.js').read()+'\n'+open('search.js').read()+'\n'+open('order.js').read()+'\n'+open('mech.js').read()+'\n'+open('work.js').read()+'\n'+open('fin.js').read()+'\n'+open('biz.js').read()+'\n'+open('ap.js').read()
rep("\nrefresh(); setDetent(0);\n}", "\n"+js+"\nrefresh(); setDetent(0);\nonRoute();\n}")
os.makedirs('out',exist_ok=True); open('out/unified_app.html','w').write(s)
# embed maplibre/logo/icons like build_ds
h=s
js=open('node_modules/maplibre-gl/dist/maplibre-gl.js').read().replace('</script','<\\/script')
css=open('node_modules/maplibre-gl/dist/maplibre-gl.css').read()
logo='data:image/png;base64,'+base64.b64encode(open('logo_t.png','rb').read()).decode()
h=h.replace('/*MAPLIBRE_CSS*/',css)
i=h.index('/*MAPLIBRE_JS*/'); h=h[:i]+js+h[i+len('/*MAPLIBRE_JS*/'):]
h=h.replace("'__LOGO__'","'"+logo+"'").replace('__ICONS__',open('icons.json').read())
open('../unified/index.html','w').write(h); print(len(h)//1024,'KB')
# Эталонные изображения 01–55 уже лежат в ../unified/ref (из исходного холста) и сборкой не меняются.
