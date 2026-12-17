// Заявка SOS райдера (экраны 13–20, #29): все услуги заявки (в т. ч. «эвакуатор + мастерская»), предложения и явный
// выбор, статусы, смета и её согласование, заказ-наряд, подтверждение завершения, отмена и замена исполнителя,
// повторный эвакуатор, код прибытия A3, оценка после подтверждения, чат. Оплата — ДЕМО (этап 20).
// Каждое действие — после явного подтверждения и с Idempotency-Key; сервер проверяет переходы (409 → понятная ошибка).
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';

import { riderOps } from '@/core/flow';
import { fmtMoney } from '@/core/labels';
import type { Deal, Offer, Service, Sos } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, Field, H1, Label, Lead, Mono, Row, Screen } from '@/ui/kit';
import { EstimateView, PayDemo, Stars, WorkOrder } from '@/ui/Order';
import { T } from '@/ui/theme';

type Ask = { key: string; text: string; run: () => Promise<unknown> };

export default function RiderSos() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const S = useSession();
  const { t, problem, locale } = useT();
  const [sos, setSos] = useState<Sos | null>(null);
  const [deals, setDeals] = useState<Record<string, Deal>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [at, setAt] = useState<Date | null>(null);   // время последнего успешного чтения с сервера

  const load = useCallback(async () => {
    try {
      const x = await S.api.sos(id);
      setSos(x);
      const ds: Record<string, Deal> = {};
      for (const s of x.services) {
        const did = s.assignment?.deal_id;
        if (did) { try { ds[did] = await S.api.deal(did); } catch { /* сделка недоступна */ } }
      }
      setDeals(ds);
      setAt(new Date());
    } catch (e) { setMsg(S.explain(e)); }
  }, [S, id]);

  useFocusEffect(useCallback(() => { load(); const h = setInterval(load, 10000); return () => clearInterval(h); }, [load]));

  async function run(a: Ask) {
    setBusy(true); setMsg(null);
    try { await a.run(); setAsk(null); await load(); } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }
  const key = () => Crypto.randomUUID();
  async function openChat(dealId: string) {
    try { const c = await S.api.dealConversation(dealId); router.push(`/chat/${c.id}`); } catch (e) { setMsg(S.explain(e)); }
  }

  if (!sos) return <Screen>{msg ? <Banner testID="error">{msg}</Banner> : <Lead>…</Lead>}</Screen>;
  const services = [...sos.services].sort((a, b) => (a.kind === 'tow' ? -1 : 0) - (b.kind === 'tow' ? -1 : 0));
  return (
    <Screen onRefresh={load}>
      <H1>{sos.number}</H1>
      <Card>
        <Row k={t('sos.problem')} v={problem(sos.problem)} />
        {sos.vehicle ? <Row k={t('sos.bike')} v={`${sos.vehicle.make} ${sos.vehicle.model}`} /> : null}
        {sos.landmark ? <Row k={t('sos.landmark')} v={sos.landmark} /> : null}
        <Mono>{new Date(sos.created_at).toLocaleString(locale)}</Mono>
      </Card>
      {msg && <Banner testID="error">{msg}</Banner>}
      {ask && (
        <Card>
          <Lead>{ask.text}</Lead>
          <Btn testID={ask.key === 'pick' ? 'pick-confirm' : 'ask-yes'} title={t('c.confirm')} kind="danger" busy={busy} onPress={() => run(ask)} />
          <Btn testID="ask-no" title={t('c.cancel')} kind="secondary" onPress={() => setAsk(null)} />
        </Card>
      )}
      {services.map((s) => (
        <ServiceBlock key={s.id} sosId={sos.id} s={s} all={sos.services} deal={s.assignment?.deal_id ? deals[s.assignment.deal_id] : null}
          setAsk={setAsk} keyFn={key} openChat={openChat} reload={load} setMsg={setMsg} at={at} />
      ))}
      <Btn testID="refresh" title="↻" kind="secondary" onPress={load} />
      <Lead>{t('sos.offlineNote')}</Lead>
    </Screen>
  );
}

function ServiceBlock({ sosId, s, all, deal, setAsk, keyFn, openChat, reload, setMsg, at }: {
  sosId: string; s: Service; all: Service[]; deal: Deal | null; setAsk: (a: Ask) => void; keyFn: () => string;
  openChat: (d: string) => void; reload: () => Promise<void>; setMsg: (m: string | null) => void; at: Date | null;
}) {
  const S = useSession();
  const { t, kind, status, locale } = useT();
  const ops = riderOps(s, all, deal);
  const last = deal?.estimates?.length ? deal.estimates[deal.estimates.length - 1] : null;
  const single = all.length === 1;   // прежние testID для заявки из одной услуги (проверки этапов 17–19)
  const tid = (x: string) => (single && (x === 'status' || x === 'chat') ? (x === 'chat' ? 'open-chat' : 'status') : `${s.kind}-${x}`);
  return (
    <Card>
      <Row k={kind(s.kind)} v={<Text testID={tid('status')} style={{ color: s.cancelled_at ? T.mute : T.ink, fontWeight: '700' }}>{status(s.status)}</Text>} />
      <Mono>{t('sos.apiStatus', { s: s.status })}{at ? ` · ${t('sos.updated', { t: at.toLocaleTimeString(locale) })}` : ''}</Mono>
      {s.status === 'waiting' && s.kind === 'tow' ? <Lead>{t('sos.towWaits')}</Lead> : null}
      {s.receive_blocked_reason ? <Lead>{t('sos.receiveBlocked')}</Lead> : null}
      {(s.status === 'searching' || s.status === 'offers') && !s.cancelled_at && (
        <>
          <Label>{t('sos.offers')}</Label>
          {!s.offers?.filter((o) => o.status === 'active').length && <Lead>{t('sos.noOffers')}</Lead>}
          {s.offers?.filter((o) => o.status === 'active').map((o: Offer) => (
            <Card key={o.id}>
              <Text testID={`offer-${o.mechanic.display_name}`} style={{ color: T.ink, fontWeight: '600' }}>{o.mechanic.display_name} {o.mechanic.verified ? '✓' : ''}</Text>
              <Text testID={`price-${o.mechanic.display_name}`} style={{ color: T.ink }}>{fmtMoney(o.price)} · {t('sos.eta', { m: o.eta_min })}</Text>
              {o.mechanic.rating ? <Mono>{t('r.public', { a: o.mechanic.rating.avg, n: o.mechanic.rating.count })}</Mono> : null}
              {o.comment ? <Lead>{o.comment}</Lead> : null}
              <Btn testID={`pick-${o.mechanic.display_name}`} title={t('sos.pick')} onPress={() => setAsk({ key: 'pick',
                text: t('sos.pickQ', { n: o.mechanic.display_name, p: fmtMoney(o.price) }), run: () => S.api.pick(s.id, o.id, keyFn()) })} />
            </Card>
          ))}
        </>
      )}
      {s.assignment && (
        <>
          <Row k={t('sos.executor')} v={<Text testID={tid('executor')} style={{ color: T.ink }}>{s.assignment.executor_name}</Text>} />
          {s.assignment.deal_id ? <Btn testID={tid('chat')} title={t('sos.chat')} kind="secondary" onPress={() => openChat(s.assignment!.deal_id as string)} /> : null}
          {s.assignment.deal_id && !['confirmed', 'paid', 'cancelled'].includes(s.status) ? <HandoverCode dealId={s.assignment.deal_id} testPrefix={tid('a3')} /> : null}
        </>
      )}
      {deal && <WorkOrder d={deal} />}
      {last ? <EstimateView e={last} testID={tid('estimate')} /> : null}
      {ops.approve && last && <Btn testID={tid('approve')} title={t('est.approve')} onPress={() => setAsk({ key: 'approve',
        text: t('est.approveQ', { v: last.version, a: fmtMoney(last.amount) }), run: () => S.api.approveEstimate(deal!.id, last.version, keyFn()) })} />}
      {ops.confirm && <Btn testID={tid('confirm')} title={t('sos.confirmDone')} onPress={() => setAsk({ key: 'confirm', text: t('sos.confirmDoneQ'), run: () => S.api.confirmService(s.id, keyFn()) })} />}
      {['confirmed', 'paid'].includes(s.status) && <PayDemo />}
      {deal && ['confirmed', 'paid'].includes(s.status) && <Rating deal={deal} testPrefix={tid('rate')} reload={reload} setMsg={setMsg} />}
      {ops.replace && <Btn testID={tid('replace')} title={t('sos.replace')} kind="secondary" onPress={() => setAsk({ key: 'replace', text: t('sos.replaceQ'), run: () => S.api.replaceExecutor(s.id, keyFn()) })} />}
      {ops.cancel && <Btn testID={tid('cancel')} title={t('sos.cancel')} kind="secondary" onPress={() => setAsk({ key: 'cancel', text: t('sos.cancelQ', { k: kind(s.kind) }), run: () => S.api.cancelService(s.id, keyFn()) })} />}
      {ops.cancelBlocked ? <Lead>{t('sos.towBlocked')}</Lead> : null}
      {ops.towAgain && <Btn testID="tow-again" title={t('sos.towAgain')} onPress={() => setAsk({ key: 'tow', text: t('sos.towAgain'), run: () => S.api.towAgain(sosId, keyFn()) })} />}
      {s.history.filter((a) => a.ended_at).length > 0 && (
        <>
          <Label>{t('sos.history')}</Label>
          {s.history.filter((a) => a.ended_at).map((a) => <Mono key={a.id}>{a.executor_name} · {t(a.end_reason === 'replaced' ? 'status.replaced' : 'status.cancelled')}</Mono>)}
        </>
      )}
    </Card>
  );
}

function Rating({ deal, testPrefix, reload, setMsg }: { deal: Deal; testPrefix: string; reload: () => Promise<void>; setMsg: (m: string | null) => void }) {
  const S = useSession();
  const { t } = useT();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  if (deal.rating) return <Text testID={`${testPrefix}-done`} style={{ color: T.ink }}>{t('r.done', { s: deal.rating.stars })}</Text>;
  return (
    <Card>
      <Label>{t('r.title')}</Label>
      <Stars value={stars} onChange={setStars} testPrefix={testPrefix} />
      <Field testID={`${testPrefix}-comment`} label={t('r.comment')} value={comment} onChangeText={setComment} />
      <Btn testID={`${testPrefix}-send`} title={t('r.send')} disabled={!stars} onPress={async () => {
        try { await S.api.rate(deal.id, stars, comment, Crypto.randomUUID()); await reload(); } catch (e) { setMsg(S.explain(e)); }
      }} />
      <Lead>{t('r.lead')}</Lead>
    </Card>
  );
}

function HandoverCode({ dealId, testPrefix }: { dealId: string; testPrefix: string }) {
  const S = useSession();
  const { t } = useT();
  const [h, setH] = useState<{ code: string | null; confirmed_at: string | null } | null>(null);
  useEffect(() => { S.api.handover(dealId).then(setH, () => setH(null)); }, [S.api, dealId]);
  if (!h) return null;
  return (
    <Card>
      <Label>{t('a3.title')}</Label>
      {h.confirmed_at ? <Text testID={`${testPrefix}-ok`} style={{ color: T.ok }}>✓ {t('a3.ok')}</Text>
        : <><Text testID={`${testPrefix}-code`} style={{ color: T.ink, fontSize: 28, fontWeight: '800', letterSpacing: 6 }}>{h.code}</Text><Lead>{t('a3.riderLead')}</Lead></>}
    </Card>
  );
}
