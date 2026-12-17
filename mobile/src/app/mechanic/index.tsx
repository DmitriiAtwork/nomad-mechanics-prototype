// Кабинет механика (экраны 41–46, #29): заказы по всем видам услуг с действиями по статусу (выезд/погрузка/доставка/
// приём/работы), смета и новые версии, ожидание согласования, заказ-наряд, код A3, запросы стоимости, лента заявок и
// предложения (отзыв), снятые заказы. Работы начинаются только после согласованной сметы. Переходы проверяет сервер.
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';

import { NetworkError } from '@/core/api';
import { estimateAmount, executorNext } from '@/core/flow';
import { fmtMoney } from '@/core/labels';
import type { Deal, EstimateLine, ExecutorAction, FeedItem, ServiceKind, ServiceStatus } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, Chips, Field, H1, Label, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';
import { EstimateView, WorkOrder } from '@/ui/Order';
import { T } from '@/ui/theme';

function OfferForm({ item, onDone }: { item: FeedItem; onDone: () => void }) {
  const S = useSession();
  const { t } = useT();
  const [price, setPrice] = useState('9000');
  const [eta, setEta] = useState('20');
  const [comment, setComment] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const id = `offer:${item.service_id}`;

  async function send() {
    setBusy(true); setMsg(null);
    const body = { price: Math.round(Number(price) * 100), eta: Number(eta), comment };
    await S.outbox.confirm(id, 'offer', body);
    const r = await S.outbox.send<typeof body, { id: string }>(id, (b, key) => S.api.offer(item.service_id, b.price, b.eta, key, b.comment));
    setBusy(false);
    if (r.result) { await S.outbox.clear(id); onDone(); }
    else { setMsg(S.explain(r.error)); if (r.pending.reason !== 'offline') await S.outbox.clear(id); }
  }
  async function withdraw() {
    if (!item.my_offer) return;
    setBusy(true);
    try { await S.api.withdrawOffer(item.my_offer.id, Crypto.randomUUID()); onDone(); } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }

  if (item.my_offer) {
    return (
      <>
        <Banner tone="ok">{t('m.offerSent', { p: fmtMoney(item.my_offer.price), m: item.my_offer.eta_min })}</Banner>
        {msg && <Banner testID="error">{msg}</Banner>}
        <Btn testID={`withdraw-${item.sos_number}`} title={t('m.withdraw')} kind="secondary" busy={busy} onPress={withdraw} />
      </>
    );
  }
  const ok = Number(price) > 0 && Number(eta) > 0;
  return (
    <>
      <Field testID={`price-${item.sos_number}`} label={t('m.price')} value={price} onChangeText={setPrice} keyboardType="number-pad" />
      <Field testID={`eta-${item.sos_number}`} label={t('m.etaMin')} value={eta} onChangeText={setEta} keyboardType="number-pad" />
      <Field testID={`comment-${item.sos_number}`} label={t('m.comment')} value={comment} onChangeText={setComment} />
      {msg && <Banner testID="error">{msg}</Banner>}
      {!confirm ? <Btn testID={`offer-${item.sos_number}`} title={t('m.offer')} disabled={!ok} onPress={() => setConfirm(true)} /> : (
        <>
          <Lead>{fmtMoney({ amount: Math.round(Number(price) * 100), currency: 'KZT' })} · {t('sos.eta', { m: eta })}?</Lead>
          <Btn testID={`offer-confirm-${item.sos_number}`} title={t('c.confirm')} busy={busy} onPress={send} />
          <Btn title={t('c.edit')} kind="secondary" onPress={() => setConfirm(false)} />
        </>
      )}
    </>
  );
}

function EstimateForm({ deal, onDone }: { deal: Deal; onDone: () => void }) {
  const S = useSession();
  const { t } = useT();
  const [lines, setLines] = useState<{ kind: 'work' | 'part'; title: string; qty: string; price: string }[]>([{ kind: 'work', title: '', qty: '1', price: '' }]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const parsed: EstimateLine[] = lines.map((l) => ({ kind: l.kind, title: l.title.trim(), qty: Math.max(1, Number(l.qty) || 1), unit_price: Math.round(Number(l.price) * 100) || 0 }));
  const valid = parsed.every((l) => l.title && l.unit_price > 0);
  const set = (i: number, p: Partial<typeof lines[number]>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  async function send() {
    if (!valid) { setMsg(t('est.lineErr')); return; }
    setBusy(true); setMsg(null);
    try { await S.api.sendEstimate(deal.id, parsed, Crypto.randomUUID()); onDone(); } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }
  return (
    <Card>
      <Label>{deal.estimates?.length ? t('est.sendNew') : t('est.title')}</Label>
      {lines.map((l, i) => (
        <Card key={i}>
          <Chips items={[{ v: 'work' as const, t: t('est.work') }, { v: 'part' as const, t: t('est.part') }]} value={l.kind} onChange={(k) => set(i, { kind: k })} testPrefix={`est-kind-${i}`} />
          <Field testID={`est-title-${i}`} label={t('est.lineTitle')} value={l.title} onChangeText={(x) => set(i, { title: x })} />
          <Field testID={`est-qty-${i}`} label={t('est.qty')} value={l.qty} keyboardType="number-pad" onChangeText={(x) => set(i, { qty: x })} />
          <Field testID={`est-price-${i}`} label={t('est.price')} value={l.price} keyboardType="number-pad" onChangeText={(x) => set(i, { price: x })} />
        </Card>
      ))}
      <Btn testID="est-add-line" title={t('est.addLine')} kind="secondary" onPress={() => setLines([...lines, { kind: 'part', title: '', qty: '1', price: '' }])} />
      <Row k={t('est.total')} v={<Text testID="est-sum" style={{ color: T.ink, fontWeight: '700' }}>{fmtMoney({ amount: estimateAmount(parsed), currency: 'KZT' })}</Text>} />
      {msg && <Banner testID="est-error">{msg}</Banner>}
      <Btn testID="est-send" title={deal.estimates?.length ? t('est.sendNew') : t('est.send')} busy={busy} disabled={!valid} onPress={send} />
    </Card>
  );
}

function HandoverEntry({ deal }: { deal: Deal }) {
  const S = useSession();
  const { t } = useT();
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'ok' | 'bad' | 'offline'>('idle');
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    try { await S.api.confirmHandover(deal.id, code, Crypto.randomUUID()); setState('ok'); }
    catch (e) { setState(e instanceof NetworkError ? 'offline' : 'bad'); }
    finally { setBusy(false); }
  }
  return (
    <Card>
      <Label>{t('a3.title')}</Label>
      {state === 'ok' ? <Text testID="a3-ok" style={{ color: T.ok }}>✓ {t('a3.ok')}</Text> : (
        <>
          <Lead>{t('a3.execLead')}</Lead>
          <Field testID="a3-input" label={t('a3.enter')} value={code} onChangeText={(x) => setCode(x.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} />
          {state === 'bad' && <Banner testID="a3-bad">{t('a3.bad')}</Banner>}
          {state === 'offline' && <Banner testID="a3-offline">{t('a3.offline')}</Banner>}
          <Btn testID="a3-check" title={t('a3.check')} kind="secondary" busy={busy} disabled={code.length !== 6} onPress={check} />
        </>
      )}
    </Card>
  );
}

export default function MechanicHome() {
  const S = useSession();
  const { t, kind, status, problem } = useT();
  const { deal: focus } = useLocalSearchParams<{ deal?: string }>();  // переход из уведомления — этот заказ первым
  const [feed, setFeed] = useState<FeedItem[] | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [archived, setArchived] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ d: Deal; action: ExecutorAction } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setMsg(null);
    try {
      const [f, d] = await Promise.all([S.api.feed().catch(() => [] as FeedItem[]), S.api.deals()]);
      setFeed(f);
      const mine = d.filter((x) => x.executor_id === S.me?.id);
      const full = await Promise.all(mine.filter((x) => !x.archived_at).map((x) => S.api.deal(x.id).catch(() => x)));
      setDeals(full);
      setArchived(mine.filter((x) => x.archived_at).slice(0, 5));
    } catch (e) { setMsg(S.explain(e)); } finally { setLoading(false); }
  }, [S]);

  useFocusEffect(useCallback(() => { load(); const h = setInterval(load, 15000); return () => clearInterval(h); }, [load]));

  async function act(d: Deal, action: ExecutorAction) {
    if (!d.service_id) return;
    const id = `action:${d.service_id}:${d.status}`;
    setBusy(d.id); setMsg(null);
    await S.outbox.confirm(id, 'action', { action });
    const r = await S.outbox.send<{ action: ExecutorAction }, { id: string }>(id, (b, key) => S.api.action(d.service_id as string, b.action, key));
    setBusy(null); setAsk(null);
    if (r.result) { await S.outbox.clear(id); load(); }
    else { setMsg(S.explain(r.error)); if (r.pending.reason !== 'offline') await S.outbox.clear(id); }
  }
  async function openChat(dealId: string) {
    try { const c = await S.api.dealConversation(dealId); router.push(`/chat/${c.id}`); } catch (e) { setMsg(S.explain(e)); }
  }
  const verified = S.me?.mechanic_verification === 'approved';

  return (
    <Screen onRefresh={load} refreshing={loading}>
      {!verified && <Banner testID="not-verified">{t('m.notVerified')}</Banner>}
      {msg && <Banner testID="error">{msg}</Banner>}
      <H1>{t('m.orders')}</H1>
      {deals.length === 0 && <Lead>{t('m.ordersEmpty')}</Lead>}
      {[...deals].sort((a, b) => Number(b.id === focus) - Number(a.id === focus)).map((d) => {
        if (d.type === 'quote') {
          return (
            <Card key={d.id}>
              {d.id === focus ? <Tag tone="busy"><Text testID="deal-focus">{t('m.fromNotif')}</Text></Tag> : null}
              <Row k={t('m.quoteReq')} v={<Tag tone="busy"><Text testID={`deal-status-${d.id}`}>{t(`q.status.${d.status}`) === `q.status.${d.status}` ? status(d.status) : t(`q.status.${d.status}`)}</Text></Tag>} />
              <Btn testID={`quote-open-${d.id.slice(0, 8)}`} title={t('q.open')} kind="secondary" onPress={() => router.push({ pathname: '/quote/[id]', params: { id: d.quote_request_id as string } })} />
              <Btn testID={`deal-chat-${d.id.slice(0, 8)}`} title={t('m.chat')} kind="secondary" onPress={() => openChat(d.id)} />
            </Card>
          );
        }
        const k = (d.service_kind ?? 'mobile') as ServiceKind;
        const nx = executorNext(k, d.status as ServiceStatus);
        const last = d.estimates?.length ? d.estimates[d.estimates.length - 1] : null;
        return (
          <Card key={d.id}>
            {d.id === focus ? <Tag tone="busy"><Text testID="deal-focus">{t('m.fromNotif')}</Text></Tag> : null}
            <Row k={`${d.sos_number ?? ''} · ${kind(k)}`} v={<Tag tone="ok"><Text testID={`deal-status-${d.id}`}>{status(d.status)}</Text></Tag>} />
            {d.problem ? <Text style={{ color: T.ink2 }}>{problem(d.problem)}</Text> : null}
            <WorkOrder d={d} />
            {last ? <EstimateView e={last} testID={`deal-estimate-${d.id.slice(0, 8)}`} /> : null}
            {nx.waitApproval ? <Banner tone="info" testID="est-wait">{t('est.wait')}</Banner> : null}
            {nx.action ? (
              ask?.d.id === d.id ? (
                <Card>
                  <Lead>{t(`act.${nx.action}`)}?</Lead>
                  <Btn testID={`act-confirm-${nx.action}`} title={t('c.confirm')} busy={busy === d.id} onPress={() => act(d, nx.action as ExecutorAction)} />
                  <Btn title={t('c.cancel')} kind="secondary" onPress={() => setAsk(null)} />
                </Card>
              ) : <Btn testID={`act-${nx.action}`} title={t(`act.${nx.action}`)} busy={busy === d.id}
                onPress={() => (nx.action === 'depart' || nx.action === 'arrive' ? act(d, nx.action) : setAsk({ d, action: nx.action as ExecutorAction }))} />
            ) : null}
            {nx.estimate ? <EstimateForm deal={d} onDone={load} /> : null}
            {['on_way', 'arrived', 'assigned', 'received', 'picked_up'].includes(d.status) ? <HandoverEntry deal={d} /> : null}
            <Btn testID={`deal-chat-${d.id.slice(0, 8)}`} title={t('m.chat')} kind="secondary" onPress={() => openChat(d.id)} />
            <Mono>{t('sos.payDemo')}</Mono>
          </Card>
        );
      })}
      {archived.length > 0 && archived.map((d) => <Mono key={d.id}>{t('m.archived', { r: t(d.archive_reason === 'replaced' ? 'status.replaced' : 'status.cancelled') })} · {d.sos_number ?? d.id.slice(0, 8)}</Mono>)}
      <H1>{t('m.feed')}</H1>
      {feed && feed.length === 0 && <Lead>{t('m.feedEmpty')}</Lead>}
      {feed?.map((f) => (
        <Card key={f.service_id}>
          <Row k={f.sos_number} v={<Tag tone="busy">{status(f.status)}</Tag>} />
          <Row k={t('sos.service')} v={kind(f.kind)} />
          <Row k={t('sos.problem')} v={problem(f.problem)} />
          {f.vehicle && <Row k={t('sos.bike')} v={`${f.vehicle.make} ${f.vehicle.model}`} />}
          <Row k="km" v={(f.distance_m / 1000).toFixed(1)} />
          <OfferForm item={f} onDone={load} />
        </Card>
      ))}
      <Btn testID="refresh" title="↻" kind="secondary" busy={loading} onPress={load} />
      <Btn testID="mech-profile" title={t('p.verification')} kind="secondary" onPress={() => router.push('/mechanic/profile')} />
    </Screen>
  );
}
