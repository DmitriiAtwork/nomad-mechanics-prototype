#!/usr/bin/env python3
"""#22: расчётный эскиз микротизера (тот же тайминг и геометрия, что в src/ui/FirstRunTeaser.tsx) — MP4 (ffmpeg).
Не запись приложения: в web-рендере MaskedView не работает, блик по металлу виден только в нативной сборке.
Запуск из mobile/: python3 tools/teaser_preview.py <выход.mp4>"""
import math, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

A = Path(__file__).resolve().parent.parent / 'assets'
W, H, EM = 300, 560, 150                      # кадр (dp ≈ px), знак 150 dp — как EMBLEM_DP
TOTAL, SHEEN, SLOGAN_AT, SLOGAN_D, FADE = 1000, 560, 320, 240, 180
FPS = 25
src = Image.open(A / 'brand' / 'emblem-original.png').convert('RGBA')
eh = round(EM * src.height / src.width)
em = src.resize((EM, eh), Image.LANCZOS)
alpha = np.array(em)[:, :, 3].astype(np.float32) / 255
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13)
quad = lambda t: 2 * t * t if t < .5 else 1 - (-2 * t + 2) ** 2 / 2  # Easing.inOut(quad)
yy, xx = np.mgrid[0:eh, 0:EM].astype(np.float32)
frames = []
for i in range(int(TOTAL / 1000 * FPS) + 6):
    ms = i * 1000 / FPS
    img = Image.new('RGBA', (W, H), (8, 8, 8, 255))
    e = em.copy()
    p = quad(min(ms / SHEEN, 1))
    shift = -EM * 0.9 + p * EM * 1.8
    # полоса 45% ширины, повёрнута на 18°, центр смещён на shift; профиль — треугольный (0 → 0.55 → 0)
    ang = math.radians(18); cxb = EM / 2 + shift; cyb = eh / 2
    d = (xx - cxb) * math.cos(ang) + (yy - cyb) * math.sin(ang)
    band = np.clip(1 - np.abs(d) / (EM * 0.45 / 2), 0, 1) * 0.55 * alpha * (0 < ms < SHEEN + 40)
    arr = np.array(e).astype(np.float32)
    arr[:, :, :3] = arr[:, :, :3] * (1 - band[..., None]) + 255 * band[..., None]
    e = Image.fromarray(arr.clip(0, 255).astype(np.uint8))
    img.alpha_composite(e, ((W - EM) // 2, (H - eh) // 2 - 20))
    so = np.clip((ms - SLOGAN_AT) / SLOGAN_D, 0, 1)
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0)); dr = ImageDraw.Draw(layer); txt = 'RIDE. REPAIR. ANYWHERE.'; ls = 3.2  # letterSpacing как в приложении
    tw = sum(dr.textlength(c, font=font) + ls for c in txt) - ls
    x0 = (W - tw) / 2
    for c in txt:
        dr.text((x0, (H + eh) // 2 + 8), c, font=font, fill=(232, 230, 225, int(255 * so))); x0 += dr.textlength(c, font=font) + ls
    img.alpha_composite(layer)
    fo = 1 - np.clip((ms - (TOTAL - FADE)) / FADE, 0, 1)
    out = Image.blend(Image.new('RGBA', (W, H), (8, 8, 8, 255)), img, float(fo))
    frames.append(out.convert('RGB'))
with tempfile.TemporaryDirectory() as d:
    for k, f in enumerate(frames + [frames[-1]] * 12):  # +0,5 с тёмного кадра после ухода тизера
        f.save(f'{d}/{k:03d}.png')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', f'{d}/%03d.png', '-c:v', 'libx264',
                    '-preset', 'veryfast', '-pix_fmt', 'yuv420p', sys.argv[1]], check=True)
print('ok', len(frames), 'кадров')
