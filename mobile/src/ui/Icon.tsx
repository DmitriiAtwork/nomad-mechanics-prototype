// Иконка DS 1.0.2 (Lucide: viewBox 24, обводка 2) — пути из dev/icons.json (src/ui/icons.ts).
import Svg, { Path } from 'react-native-svg';

import { ICONS, type IconName } from './icons';
import { T } from './theme';

export function Icon({ name, size = 22, color = T.ink, stroke = 2 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <Path d={ICONS[name]} />
    </Svg>
  );
}
