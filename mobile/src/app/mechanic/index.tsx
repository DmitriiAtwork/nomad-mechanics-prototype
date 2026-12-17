// Кабинет механика: лента открытых заявок рядом, предложение (цена и время прибытия), мои заказы и смена статуса.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';

import { KIND_RU, NEXT_MOBILE_ACTION, STATUS_RU, fmtMoney, problemText } from '@/core/labels';
import type { Deal, FeedItem, ServiceStatus } from '@/core/types';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, Field, H1, Label, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';

function OfferForm({ item, onDone }: { item: FeedItem; onDone: () => void }) {
  const S = useSession();
  const [price, setPrice] = useState('9000');
  const [eta, setEta] = useState('20');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const id = `offer:${item.service_id}`;

  async function send() {
    setBusy(true); setMsg(null);
    const body = { price: Math.round(Number(price) * 100), eta: Number(eta) };
    await S.outbox.confirm(id, 'offer', body);
    const r = await S.outbox.send<typeof body, { id: string }>(id, (b, key) => S.api.offer(item.service_id, b.price, b.eta, key));
    setBusy(false);
    if (r.result) { await S.outbox.clear(id); onDone(); }
    else {
      setMsg(S.explain(r.error));
      if (r.pending.reason !== 'offline') await S.outbox.clear(id);
    }
  }

  if (item.my_offer) {
    return <Banner tone="ok">Ваше предложение: {fmtMoney(item.my_offer.price)}, ≈ {item.my_offer.eta_min} мин. Ждём выбора заказчика.</Banner>;
  }
  const ok = Number(price) > 0 && Number(eta) > 0;
  return (
    <>
      <Field testID={`price-${item.sos_number}`} label="Цена, ₸" value={price} onChangeText={setPrice} keyboardType="number-pad" />
      <Field testID={`eta-${item.sos_number}`} label="Прибытие, мин" value={eta} onChangeText={setEta} keyboardType="number-pad" />
      {msg && <Banner testID="error">{msg}</Banner>}
      {!confirm ? <Btn testID={`offer-${item.sos_number}`} title="Предложить" disabled={!ok} onPress={() => setConfirm(true)} /> : (
        <>
          <Lead>Отправить {Number(price).toLocaleString('ru-RU')} ₸ и ≈ {eta} мин? Заказчик увидит цену и время и выберет сам.</Lead>
          <Btn testID={`offer-confirm-${item.sos_number}`} title="Подтвердить" busy={busy} onPress={send} />
          <Btn title="Изменить" kind="secondary" onPress={() => setConfirm(false)} />
        </>
      )}
    </>
  );
}

export default function MechanicHome() {
  const S = useSession();
  const { deal: focus } = useLocalSearchParams<{ deal?: string }>();  // переход из уведомления — этот заказ первым
  const [feed, setFeed] = useState<FeedItem[] | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setMsg(null);
    try {
      const [f, d] = await Promise.all([S.api.feed(), S.api.deals()]);
      setFeed(f);
      setDeals(d.filter((x) => x.type === 'sos_service' && !x.archived_at && x.executor_id === S.me?.id));
    } catch (e) { setMsg(S.explain(e)); } finally { setLoading(false); }
  }, [S]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function act(d: Deal) {
    const next = NEXT_MOBILE_ACTION[d.status as ServiceStatus];
    if (!next || !d.service_id) return;
    const id = `action:${d.service_id}:${d.status}`;
    setBusy(d.id); setMsg(null);
    await S.outbox.confirm(id, 'action', { action: next.action });
    const r = await S.outbox.send<{ action: 'depart' | 'arrive' }, { id: string }>(id, (b, key) => S.api.action(d.service_id as string, b.action, key));
    setBusy(null);
    if (r.result) { await S.outbox.clear(id); load(); }
    else { setMsg(S.explain(r.error)); if (r.pending.reason !== 'offline') await S.outbox.clear(id); }
  }

  async function openChat(dealId: string) {
    try { const c = await S.api.dealConversation(dealId); router.push(`/chat/${c.id}`); } catch (e) { setMsg(S.explain(e)); }
  }

  return (
    <Screen onRefresh={load} refreshing={loading}>
      {msg && <Banner testID="error">{msg}</Banner>}
      <H1>Мои заказы</H1>
      {deals.length === 0 && <Lead>Пока нет — выберите заявку в ленте и предложите цену.</Lead>}
      {[...deals].sort((a, b) => Number(b.id === focus) - Number(a.id === focus)).map((d) => {
        const next = NEXT_MOBILE_ACTION[d.status as ServiceStatus];
        return (
          <Card key={d.id}>
            {d.id === focus ? <Tag tone="busy"><Text testID="deal-focus">Заказ из уведомления</Text></Tag> : null}
            <Row k="Статус" v={<Tag tone="ok"><Text testID={`deal-status-${d.id}`}>{STATUS_RU[d.status as ServiceStatus] ?? d.status}</Text></Tag>} />
            <Mono>Сделка {d.id.slice(0, 8)} · статус в API: {d.status}</Mono>
            {next ? <Btn testID={`act-${next.action}`} title={next.label} busy={busy === d.id} onPress={() => act(d)} />
              : <Lead>Смета и дальнейшие шаги — следующими срезами.</Lead>}
            <Btn testID={`deal-chat-${d.id.slice(0, 8)}`} title="Чат с заказчиком" kind="secondary" onPress={() => openChat(d.id)} />
          </Card>
        );
      })}
      <H1>Лента заявок рядом</H1>
      {feed && feed.length === 0 && <Lead>Открытых заявок в вашем радиусе нет. Потяните вниз, чтобы обновить.</Lead>}
      {feed?.map((f) => (
        <Card key={f.service_id}>
          <Row k={f.sos_number} v={<Tag tone="busy">{STATUS_RU[f.status]}</Tag>} />
          <Row k="Услуга" v={KIND_RU[f.kind]} />
          <Row k="Проблема" v={problemText(f.problem)} />
          {f.vehicle && <Row k="Мотоцикл" v={`${f.vehicle.make} ${f.vehicle.model}`} />}
          <Row k="Расстояние" v={`${(f.distance_m / 1000).toFixed(1)} км`} />
          <Label>Точка огрублена до ~1 км; точный адрес — после выбора заказчиком</Label>
          <OfferForm item={f} onDone={load} />
        </Card>
      ))}
      <Btn testID="refresh" title="Обновить" kind="secondary" busy={loading} onPress={load} />
      <Btn title="Сменить роль" kind="secondary" onPress={() => router.replace('/')} />
    </Screen>
  );
}
