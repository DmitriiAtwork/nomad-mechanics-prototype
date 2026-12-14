#!/usr/bin/env python3
"""Картинка-доказательство к osrm_check.py (#26): дороги из того же OSM-PBF (серым) и маршруты своего OSRM (цветом).
    python scripts/osrm_draw.py test-monaco ../docs/stage-18/osrm/route_test-monaco.jpg
Нужен osmium-tool. Подложки с тайл-серверов нет: рисуются только данные региона."""
import json
import math
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
region, out = sys.argv[1], Path(sys.argv[2])
d = ROOT / 'osrm_data'
routes = {k: json.loads((d / f'osrm_route_{region}_{k}.geojson').read_text()) for k in ('center', 'peripheral')}
pts = [c for r in routes.values() for c in r['geometry']['coordinates']]
pad = 0.004
x0, x1 = min(p[0] for p in pts) - pad, max(p[0] for p in pts) + pad
y0, y1 = min(p[1] for p in pts) - pad, max(p[1] for p in pts) + pad
roads = d / region / 'roads.geojsonseq'
src = d / region / f'{region}.osm.pbf'
subprocess.run(['osmium', 'tags-filter', '--overwrite', str(src), 'w/highway', '-o', str(d / region / 'roads.osm.pbf')], check=True)
subprocess.run(['osmium', 'export', '--overwrite', '-f', 'geojsonseq', '--geometry-types=linestring', str(d / region / 'roads.osm.pbf'), '-o', str(roads)], check=True)
W = 1000
k = math.cos(math.radians((y0 + y1) / 2))
H = int(W * (y1 - y0) / ((x1 - x0) * k))
im = Image.new('RGB', (W, H), (18, 20, 24))
dr = ImageDraw.Draw(im)
xy = lambda c: ((c[0] - x0) / (x1 - x0) * W, (y1 - c[1]) / (y1 - y0) * H)
for line in roads.read_text().splitlines():
    line = line.strip('\x1e \n')
    if not line:
        continue
    f = json.loads(line)
    c = f['geometry']['coordinates']
    if any(x0 <= p[0] <= x1 and y0 <= p[1] <= y1 for p in c):
        major = f['properties'].get('highway') in ('primary', 'secondary', 'tertiary', 'trunk', 'motorway')
        dr.line([xy(p) for p in c], fill=(95, 100, 110) if major else (60, 64, 72), width=2 if major else 1)
for key, col in (('center', (255, 140, 40)), ('peripheral', (80, 190, 255))):
    c = routes[key]['geometry']['coordinates']
    dr.line([xy(p) for p in c], fill=col, width=5)
    for p, r in ((c[0], 7), (c[-1], 9)):
        x, y = xy(p); dr.ellipse([x - r, y - r, x + r, y + r], outline=col, width=3)
try:
    font = ImageFont.truetype(subprocess.run(['fc-match', '-f', '%{file}', 'DejaVu Sans'], capture_output=True, text=True).stdout, 16)
except Exception:
    font = ImageFont.load_default()
for i, t in enumerate((f'ТЕСТ · {region}: маршруты своего OSRM v26.4.0 от синтетического старта (кружок)',
                       'оранжевый — до точки в центре, голубой — вне центра; серым — дороги OSM того же файла',
                       '© участники OpenStreetMap (ODbL)')):
    dr.text((12, 10 + i * 22), t, fill=(235, 235, 235), font=font)
out.parent.mkdir(parents=True, exist_ok=True)
im.save(out, quality=82)
print(out, im.size)
