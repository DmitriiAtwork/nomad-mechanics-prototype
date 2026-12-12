#!/usr/bin/env python3
"""#22: сравнение иконки в системных масках (иллюстрация, не скриншот устройства).
Android adaptive: слои 108 dp, видимая область 72 dp (центр 2/3) под маской формы; iOS — скруглённый квадрат.
Запуск из mobile/: python3 tools/icon_mask_sheet.py <выходной.png>"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

A = Path(__file__).resolve().parent.parent / 'assets'
S = 216  # размер ячейки
fg = Image.open(A / 'android-icon-foreground.png').convert('RGBA')
bg = Image.open(A / 'android-icon-background.png').convert('RGBA')
mono = Image.open(A / 'android-icon-monochrome.png').convert('RGBA')
ios = Image.open(A / 'icon.png').convert('RGBA')


def adaptive(layer_fg, layer_bg):
    full = layer_bg.copy(); full.alpha_composite(layer_fg)
    c = full.width * 18 // 108  # обрезка 108 → 72 dp
    return full.crop((c, c, full.width - c, full.height - c)).resize((S, S), Image.LANCZOS)


def mask(shape):
    m = Image.new('L', (S * 4, S * 4), 0); d = ImageDraw.Draw(m); W = S * 4
    if shape == 'circle': d.ellipse((0, 0, W - 1, W - 1), fill=255)
    elif shape == 'squircle': d.rounded_rectangle((0, 0, W - 1, W - 1), radius=int(W * 0.30), fill=255)
    elif shape == 'rounded': d.rounded_rectangle((0, 0, W - 1, W - 1), radius=int(W * 0.12), fill=255)
    elif shape == 'teardrop':
        d.ellipse((0, 0, W - 1, W - 1), fill=255); d.rectangle((W // 2, W // 2, W - 1, W - 1), fill=255)
    elif shape == 'ios': d.rounded_rectangle((0, 0, W - 1, W - 1), radius=int(W * 0.2237), fill=255)
    return m.resize((S, S), Image.LANCZOS)


def masked(img, shape):
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0)); out.paste(img, (0, 0), mask(shape)); return out


def themed(color_bg, color_fg):
    a = mono.split()[3]
    tint = Image.new('RGBA', mono.size, color_fg); tint.putalpha(a)
    layer_bg = Image.new('RGBA', mono.size, color_bg)
    return adaptive(tint, layer_bg)


cells = [
    ('Android · круг', masked(adaptive(fg, bg), 'circle')),
    ('Android · сквиркл', masked(adaptive(fg, bg), 'squircle')),
    ('Android · скругл. квадрат', masked(adaptive(fg, bg), 'rounded')),
    ('Android · капля', masked(adaptive(fg, bg), 'teardrop')),
    ('iOS · маска', masked(ios.resize((S, S), Image.LANCZOS), 'ios')),
    ('Тематическая (светлая)', masked(themed((214, 227, 255, 255), (40, 60, 110, 255)), 'circle')),
    ('Тематическая (тёмная)', masked(themed((40, 48, 64, 255), (200, 215, 245, 255)), 'circle')),
    ('48 px · рабочий стол', None),
]
pad, lab = 24, 40
W = 4 * (S + pad) + pad; H = 2 * (S + lab + pad) + pad
sheet = Image.new('RGBA', (W, H), (40, 40, 44, 255))  # «обои» рабочего стола
d = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15)
except OSError: font = ImageFont.load_default()
for i, (t, img) in enumerate(cells):
    x = pad + (i % 4) * (S + pad); y = pad + (i // 4) * (S + lab + pad)
    if img is None:
        small = masked(adaptive(fg, bg), 'circle').resize((48, 48), Image.LANCZOS)
        for j in range(3):
            sheet.alpha_composite(small.resize((48 + j * 24,) * 2, Image.LANCZOS), (x + j * 60, y + 60))
    else:
        sheet.alpha_composite(img, (x, y))
    d.text((x, y + S + 10), t, fill=(232, 230, 225, 255), font=font)
sheet.convert('RGB').save(sys.argv[1], quality=90)
print('ok', sys.argv[1])
