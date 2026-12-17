// Общие блоки заказа (#29): смета с итогами, заказ-наряд, оценка, код A3. Используются райдером и исполнителем.
import { Pressable, Text, View } from 'react-native';

import { fmtMoney } from '@/core/labels';
import type { Deal, Estimate, EstimateLine, Money } from '@/core/types';
import { useT } from '@/lib/i18n';
import { Card, Label, Mono, Row, Tag } from './kit';
import { T } from './theme';

export function EstimateView({ e, testID }: { e: Estimate; testID?: string }) {
  const { t } = useT();
  const tot = e.totals as Record<string, Money>;
  return (
    <Card>
      <Row k={t('est.title')} v={<Text testID={testID} style={{ color: T.ink }}>{t('est.version', { v: e.version })} {e.approved_at ? <Tag tone="ok">{t('est.approved')}</Tag> : null}</Text>} />
      {(e.lines as EstimateLine[]).map((l, i) => (
        <Row key={i} k={`${l.kind === 'part' ? t('est.part') : t('est.work')} · ${l.title}${l.qty > 1 ? ` × ${l.qty}` : ''}`} v={fmtMoney({ amount: l.qty * l.unit_price, currency: e.amount.currency })} />
      ))}
      <Row k={t('est.total')} v={<Text testID={testID ? `${testID}-total` : undefined} style={{ color: T.ink, fontWeight: '700' }}>{fmtMoney(e.amount)}</Text>} />
      {tot.rider_fee ? <Row k={t('est.fee')} v={fmtMoney(tot.rider_fee)} /> : null}
      {tot.total_for_rider ? <Row k={t('est.grand')} v={<>{fmtMoney(tot.total_for_rider)} <Tag tone="demo">{t('c.demo')}</Tag></>} /> : null}
    </Card>
  );
}

export function WorkOrder({ d }: { d: Deal }) {
  const { t } = useT();
  if (!d.work_order) return null;
  return <Text testID="work-order" style={{ color: T.ink2 }}>{t('est.wo', { n: d.work_order.number, v: d.work_order.base_version })}</Text>;
}

export function Stars({ value, onChange, testPrefix }: { value: number; onChange?: (n: number) => void; testPrefix?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} testID={testPrefix ? `${testPrefix}-${n}` : undefined} disabled={!onChange} onPress={() => onChange?.(n)} hitSlop={6}
          accessibilityRole="button" accessibilityLabel={`${n}`}>
          <Text style={{ fontSize: 28, color: n <= value ? T.busy : T.line2 }}>★</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function PayDemo() {
  const { t } = useT();
  return <Card><Label>{t('c.demo')}</Label><Mono>{t('sos.payDemo')}</Mono></Card>;
}
