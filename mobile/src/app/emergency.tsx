// Экстренные службы (экраны 09–10): отдельно от коммерческого SOS, без входа и без сети (статичный экран).
// Звонок НЕ совершается: в тестовой сборке номера только показаны (CLAUDE.md: никаких реальных экстренных звонков).
// Номера Казахстана: 112 — единый номер экстренных служб; 101 пожарная, 102 полиция, 103 скорая, 104 газовая.
import { StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { Banner, Card, Label, Lead, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

const TEST_POINT = '43.23800, 76.94500';
const NUMBERS = [
  { n: '112', k: 'e.single' }, { n: '102', k: 'e.police' }, { n: '101', k: 'e.fire' }, { n: '103', k: 'e.ambulance' }, { n: '104', k: 'e.gas' },
] as const;

export default function Emergency() {
  const { t } = useT();
  return (
    <Screen>
      <Lead>{t('e.lead')}</Lead>
      <Banner tone="warn" testID="emergency-nocall">{t('e.noCall')}</Banner>
      {NUMBERS.map((x) => (
        <View key={x.n} testID={`emergency-${x.n}`} style={s.row} accessibilityRole="text" accessibilityLabel={t('e.tap', { n: x.n })}>
          <Text style={[s.num, x.n === '112' && s.main]}>{x.n}</Text>
          <Text style={s.what}>{t(x.k)}</Text>
        </View>
      ))}
      <Card>
        <Label>{t('e.where')}</Label>
        <Lead>{t('e.whereText')}</Lead>
        <Text style={s.coords} testID="emergency-coords">{t('e.coords', { c: TEST_POINT })}</Text>
        <Text><Tag tone="demo">{t('c.test')}</Tag></Text>
      </Card>
      <Lead>{t('e.offline')}</Lead>
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: T.surface, borderColor: T.line, borderWidth: 1, borderRadius: T.rM, padding: 14 },
  num: { color: T.ink, fontSize: 28, fontWeight: '800', minWidth: 70 },
  main: { color: T.red },
  what: { color: T.ink2, fontSize: 16, flex: 1 },
  coords: { color: T.ink, fontFamily: 'monospace', marginTop: 6 },
});
