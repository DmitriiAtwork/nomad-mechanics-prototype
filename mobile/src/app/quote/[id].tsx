// Запрос стоимости (экран 07 и сделка quote, #29) для обеих сторон: цена исполнителя, смета и согласование,
// заказ-наряд, работы (после согласования), подтверждение, оценка, отзыв запроса, чат. Оплата — ДЕМО (этап 20).
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';

import { QUOTE_ESTIMATE_FROM } from '@/core/flow';
import { fmtMoney } from '@/core/labels';
import type { Deal, Quote } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, Field, H1, Label, Lead, Row, Screen, Tag } from '@/ui/kit';
import { EstimateView, PayDemo, Stars, WorkOrder } from '@/ui/Order';
import { T } from '@/ui/theme';

export default function QuoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const S = useSession();
  const { t, status } = useT();
  const [q, setQ] = useState<Quote | null>(null);
  const [d, setD] = useState<Deal | null>(null);
  const [price, setPrice] = useState('');
  const [lines, setLines] = useState({ title: '', price: '' });
  const [stars, setStars] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { const x = await S.api.quote(id); setQ(x); setD(await S.api.deal(x.deal_id)); } catch (e) { setMsg(S.explain(e)); }
  }, [S, id]);
  useFocusEffect(useCallback(() => { load(); const h = setInterval(load, 10000); return () => clearInterval(h); }, [load]));

  async function run(f: () => Promise<unknown>) {
    setBusy(true); setMsg(null);
    try { await f(); await load(); } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }
  if (!q) return <Screen>{msg ? <Banner testID="q-error">{msg}</Banner> : <Lead>…</Lead>}</Screen>;
  const mine = q.requester_id === S.me?.id;
  const st = q.status;
  const stText = t(`q.status.${st}`) === `q.status.${st}` ? status(st) : t(`q.status.${st}`);
  const last = d?.estimates?.length ? d.estimates[d.estimates.length - 1] : null;
  const k = () => Crypto.randomUUID();
  return (
    <Screen onRefresh={load}>
      <H1>{t('q.title')} {q.number}</H1>
      <Card>
        <Row k={t('v.status')} v={<Text testID="q-status" style={{ color: T.ink, fontWeight: '700' }}>{stText}</Text>} />
        <Row k={t('q.services')} v={q.services.map((x) => t(`q.svc.${x}`)).join(', ')} />
        {q.comment ? <Lead>{q.comment}</Lead> : null}
        <Text testID="q-price" style={{ color: T.ink }}>{q.quote_price ? t('q.price', { p: fmtMoney(q.quote_price) }) : t('q.noPrice')}</Text>
      </Card>
      {msg && <Banner testID="q-error">{msg}</Banner>}
      <Btn testID="q-chat" title={mine ? t('sos.chat') : t('m.chat')} kind="secondary" onPress={async () => {
        try { const c = await S.api.dealConversation(q.deal_id); router.push(`/chat/${c.id}`); } catch (e) { setMsg(S.explain(e)); }
      }} />
      {d && <WorkOrder d={d} />}
      {last ? <EstimateView e={last} testID="q-estimate" /> : null}
      {/* исполнитель */}
      {!mine && st === 'sent' && (
        <Card>
          <Field testID="q-price-input" label={t('m.price')} value={price} keyboardType="number-pad" onChangeText={setPrice} />
          <Btn testID="q-price-send" title={t('m.quoteAnswer')} busy={busy} disabled={!(Number(price) > 0)} onPress={() => run(() => S.api.priceQuote(q.id, Math.round(Number(price) * 100), k()))} />
        </Card>
      )}
      {!mine && QUOTE_ESTIMATE_FROM.includes(st) && st !== 'approved' && (
        <Card>
          <Label>{last ? t('est.sendNew') : t('est.title')}</Label>
          <Field testID="q-est-title" label={t('est.lineTitle')} value={lines.title} onChangeText={(x) => setLines({ ...lines, title: x })} />
          <Field testID="q-est-price" label={t('est.price')} value={lines.price} keyboardType="number-pad" onChangeText={(x) => setLines({ ...lines, price: x })} />
          <Btn testID="q-est-send" title={t('est.send')} busy={busy} disabled={!lines.title.trim() || !(Number(lines.price) > 0)}
            onPress={() => run(() => S.api.sendEstimate(q.deal_id, [{ kind: 'work', title: lines.title.trim(), qty: 1, unit_price: Math.round(Number(lines.price) * 100) }], k()))} />
        </Card>
      )}
      {!mine && st === 'estimate' && <Banner tone="info">{t('est.wait')}</Banner>}
      {!mine && st === 'approved' && <Btn testID="q-start" title={t('act.start')} busy={busy} onPress={() => run(() => S.api.quoteAction(q.id, 'start', k()))} />}
      {!mine && st === 'in_work' && <Btn testID="q-complete" title={t('act.complete')} busy={busy} onPress={() => run(() => S.api.quoteAction(q.id, 'complete', k()))} />}
      {/* заказчик */}
      {mine && st === 'estimate' && last && !last.approved_at && (
        <Btn testID="q-approve" title={t('est.approve')} busy={busy} onPress={() => run(() => S.api.approveEstimate(q.deal_id, last.version, k()))} />
      )}
      {mine && st === 'done' && <Btn testID="q-confirm" title={t('sos.confirmDone')} busy={busy} onPress={() => run(() => S.api.confirmQuote(q.id, k()))} />}
      {mine && ['sent', 'quoted'].includes(st) && <Btn testID="q-withdraw" title={t('q.withdraw')} kind="secondary" busy={busy} onPress={() => run(() => S.api.withdrawQuote(q.id, k()))} />}
      {['confirmed', 'paid'].includes(st) && <PayDemo />}
      {mine && d && ['confirmed', 'paid'].includes(st) && (d.rating ? <Text testID="q-rated" style={{ color: T.ink }}>{t('r.done', { s: d.rating.stars })}</Text> : (
        <Card>
          <Label>{t('r.title')}</Label>
          <Stars value={stars} onChange={setStars} testPrefix="q-rate" />
          <Btn testID="q-rate-send" title={t('r.send')} disabled={!stars} busy={busy} onPress={() => run(() => S.api.rate(q.deal_id, stars, '', k()))} />
        </Card>
      ))}
      <Text><Tag tone="demo">{t('c.demo')}</Tag></Text>
    </Screen>
  );
}
