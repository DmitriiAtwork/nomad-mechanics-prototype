# Общие константы тестов: стиль карты-заглушки, локальные шрифты, проверка вёрстки CHECK.
import asyncio, json, sys, os
from playwright.async_api import async_playwright
STYLE={"version":8,"sources":{},"layers":[{"id":"background","type":"background","paint":{"background-color":"#0A0A0A"}}]}
STYLE2={"version":8,"sources":{},"layers":[{"id":"background","type":"background","paint":{"background-color":"#EDECE8"}}]}
F=os.path.abspath('node_modules/@fontsource')
css=''.join(f"@font-face{{font-family:'Inter';font-weight:{w};src:url(file://{F}/inter/files/inter-{s}-{w}-normal.woff2)}}" for w in (400,500,600) for s in ('cyrillic','latin'))+''.join(f"@font-face{{font-family:'IBM Plex Mono';font-weight:{w};src:url(file://{F}/ibm-plex-mono/files/ibm-plex-mono-{s}-{w}-normal.woff2)}}" for w in (400,500,600) for s in ('cyrillic','latin'))+'.toast{display:none!important}'
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
DRIFT="""() => { const m=window.__map; if(!m) return 'nomap';
  const r=m.getContainer().getBoundingClientRect(); let worst=0, n=0;
  document.querySelectorAll('.mkw,.clw,.mew').forEach(el=>{ const mk=el.__ll; });
  return null }"""
CHECK="""() => { const m=window.__map; if(!m) return {err:'nomap'}; const r=m.getContainer().getBoundingClientRect(); let worst=0,n=0;
 document.querySelectorAll('.mkw,.clw,.mew').forEach(el=>{ const mk=el.__mk; if(!mk||!el.isConnected) return; const p=m.project(mk.getLngLat()); const b=el.getBoundingClientRect(); const dx=b.left+b.width/2-(r.left+p.x), dy=b.top+b.height/2-(r.top+p.y); worst=Math.max(worst,Math.hypot(dx,dy)); n++; });
 return {n,worst:Math.round(worst*100)/100,zoom:+m.getZoom().toFixed(2),markers:document.querySelectorAll('.mkw').length,clusters:document.querySelectorAll('.clw').length} }"""
