#!/usr/bin/env python3
"""Иконки DS 1.0.2 для мобильного каркаса: подмножество dev/icons.json (Lucide, viewBox 24, обводка) → src/ui/icons.ts."""
import json
from pathlib import Path
R = Path(__file__).resolve().parent.parent
src = json.loads((R.parent / 'dev' / 'icons.json').read_text())
NEED = ['Map', 'Search', 'MessageCircle', 'User', 'Wrench', 'Warehouse', 'Truck', 'Layers', 'LocateFixed', 'Navigation',
        'Route', 'X', 'ArrowLeft', 'SlidersHorizontal', 'BadgeCheck', 'Clock', 'WifiOff', 'Wifi', 'CircleAlert', 'Star',
        'ChevronRight', 'Siren', 'Globe', 'MessageSquareOff', 'Plus', 'Minus']
out = ['// Сгенерировано tools/gen_icons.py из dev/icons.json (DS 1.0.2, Lucide). Не править вручную.',
       'export const ICONS = {']
for k in NEED:
    out.append(f'  {k}: {json.dumps(src[k], ensure_ascii=False)},')
out.append('} as const;\nexport type IconName = keyof typeof ICONS;\n')
(R / 'src' / 'ui' / 'icons.ts').write_text('\n'.join(out))
print('ok', len(NEED))
