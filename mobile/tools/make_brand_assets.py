#!/usr/bin/env python3
"""#22: иконки и экран запуска из утверждённой эмблемы NOMAD (assets/brand/emblem-original.png — копия dev/logo_t.png).
Знак не перерисовывается: только масштаб (Lanczos) и размещение на холсте; фон — Carbon Black #080808.
Эмблема почти круглая (описанная окружность ≈ половина высоты), поэтому размер задаётся диаметром описанной окружности.
Запуск: python3 tools/make_brand_assets.py (из mobile/). Исходник 392×402 — для 1024-иконок увеличение ≈2×."""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
A = ROOT / 'assets'
BG = (8, 8, 8, 255)
src = Image.open(A / 'brand' / 'emblem-original.png').convert('RGBA')
al = np.array(src)[:, :, 3]
ys, xs = np.nonzero(al > 24)
cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
R = float(np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2).max())  # радиус описанной окружности знака, px исходника


def place(size, diameter_frac, bg=None, mono=False):
    """Знак с центром описанной окружности в центре холста; диаметр окружности = diameter_frac * size."""
    k = diameter_frac * size / (2 * R)
    em = src.resize((round(src.width * k), round(src.height * k)), Image.LANCZOS)
    if mono:  # монохромный слой Android: важна только альфа; знак — белый силуэт с исходной альфой
        a = em.split()[3]
        em = Image.merge('RGBA', (a.point(lambda _: 255),) * 3 + (a,))
    canvas = Image.new('RGBA', (size, size), bg or (0, 0, 0, 0))
    canvas.alpha_composite(em, (round(size / 2 - cx * k), round(size / 2 - cy * k)))
    return canvas


# iOS (и общий icon): маска iOS — скруглённый квадрат; знак-круг 78% ширины не задевает углы
place(1024, 0.78, BG).convert('RGB').save(A / 'icon.png')
# Android adaptive: безопасная зона — круг 66/108 холста; знак 94% этого круга
SAFE = 66 / 108
place(1024, SAFE * 0.94).save(A / 'android-icon-foreground.png')
place(1024, SAFE * 0.94, mono=True).save(A / 'android-icon-monochrome.png')
Image.new('RGBA', (1024, 1024), BG).save(A / 'android-icon-background.png')
# Экран запуска: на Android 12+ значок — 240 dp с круглой маской 160 dp (2/3); знак 62% холста — внутри круга
place(1024, 0.62).save(A / 'splash-icon.png')
place(48, 0.92, BG).save(A / 'favicon.png')
print(f'R={R:.1f}px, центр=({cx:.1f},{cy:.1f}); готово')
