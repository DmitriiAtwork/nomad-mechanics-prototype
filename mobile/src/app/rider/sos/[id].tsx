// Заявка райдера: статус и предложения читаются с сервера; выбор исполнителя — явный, с подтверждением.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';

import { KIND_RU, STATUS_RU, fmtMoney } from '@/core/labels';
import { confirmAndPick, pickDraftId } from '@/core/pick';
import type { Offer, Sos } from '@/core/types';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, H1, Label, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function SosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const S = useSession();
  const [sos, setSos] = useState<Sos | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ask, setAsk] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setSos(await S.api.sos(id)); setAt(new Date()); setMsg(null); } catch (e) { setMsg(S.explain(e)); } finally { setLoading(false); }
  }, [S, id]);

  // только чтение: периодическое обновление статуса, пока экран открыт (никаких отправок)
  useFocusEffect(useCallback(() => {
    load();
    timer.current = setInterval(load, 10000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [load]));

  const svc = sos?.services.find((s) => s.kind === 'mobile') ?? sos?.services[0];
  const pickId = svc ? pickDraftId(svc.id) : '';

  useEffect(() => {
    if (!pickId) return;
    S.outbox.get(pickId).then((p) => { if (p && p.state !== 'sent') setMsg('Выбор исполнителя НЕ подтверждён сервером (не было связи). Нажмите «Выбрать» у нужного предложения ещё раз: то же предложение уйдёт с прежним ключом, другое — только после сверки с сервером.'); });
  }, [S, pickId]);

  async function pick(o: Offer) {
    if (!svc || !sos) return;
    setBusy(true); setMsg(null);
    const r = await confirmAndPick(S.outbox, S.api, sos.id, svc.id, o.id);
    setBusy(false);
    if (r.kind === 'picked') { setSos(r.sos); setAsk(null); setAt(new Date()); }
    else if (r.kind === 'already_assigned') {
      setSos(r.sos); setAsk(null); setAt(new Date());
      setMsg(`Исполнитель уже назначен: ${r.executor}. Прежний выбор дошёл до сервера, новый выбор не отправлялся.`);
    } else setMsg(S.explain(r.error));
  }

  async function openChat(dealId: string) {
    try { const c = await S.api.dealConversation(dealId); router.push(`/chat/${c.id}`); } catch (e) { setMsg(S.explain(e)); }
  }

  if (!sos || !svc) {
    return <Screen onRefresh={load} refreshing={loading}>{msg ? <Banner testID="error">{msg}</Banner> : <Lead>Загрузка…</Lead>}</Screen>;
  }
  const offers = (svc.offers ?? []).filter((o) => o.status === 'active' || o.status === 'accepted');

  return (
    <Screen onRefresh={load} refreshing={loading}>
      <H1>{sos.number}</H1>
      <Card>
        <Row k="Услуга" v={KIND_RU[svc.kind]} />
        <Row k="Статус" v={<Tag tone={svc.status === 'offers' ? 'busy' : svc.status === 'cancelled' ? 'red' : 'ok'}><Text testID="status">{STATUS_RU[svc.status]}</Text></Tag>} />
        {svc.assignment && <Row k="Исполнитель" v={svc.assignment.executor_name} />}
        <Mono>ID: {sos.id}</Mono>
        <Mono>Статус в API: {svc.status}{at ? ` · обновлено ${at.toLocaleTimeString('ru-RU')}` : ''}</Mono>
      </Card>
      {msg && <Banner testID="error">{msg}</Banner>}
      {svc.status === 'searching' && <Lead>Ждём предложения исполнителей. Экран обновляется сам; потяните вниз, чтобы обновить сейчас.</Lead>}
      {(svc.status === 'offers' || svc.status === 'searching') && offers.length > 0 && <Label>Предложения</Label>}
      {(svc.status === 'offers') && offers.map((o) => (
        <Card key={o.id}>
          <Row k={o.mechanic.display_name} v={o.mechanic.verified ? <Tag tone="ok">проверен</Tag> : ''} />
          <Row k="Цена" v={<Text testID={`price-${o.mechanic.display_name}`}>{fmtMoney(o.price)}</Text>} />
          <Row k="Прибытие" v={`≈ ${o.eta_min} мин`} />
          {o.comment ? <Lead>{o.comment}</Lead> : null}
          {ask?.id === o.id ? (
            <>
              <Lead>Выбрать {o.mechanic.display_name} за {fmtMoney(o.price)}? Остальные предложения останутся в истории.</Lead>
              <Btn testID="pick-confirm" title="Подтвердить выбор" busy={busy} onPress={() => pick(o)} />
              <Btn title="Отмена" kind="secondary" onPress={() => setAsk(null)} />
            </>
          ) : <Btn testID={`pick-${o.mechanic.display_name}`} title="Выбрать" onPress={() => setAsk(o)} />}
        </Card>
      ))}
      {svc.assignment?.deal_id && <Btn testID="open-chat" title="Чат с исполнителем" kind="secondary" onPress={() => openChat(svc.assignment!.deal_id as string)} />}
      {svc.assignment && <Lead>Статус меняет исполнитель. Экран обновляется каждые 10 секунд — и без уведомлений.</Lead>}
      <Btn testID="refresh" title="Обновить" kind="secondary" busy={loading} onPress={load} />
      <Text style={{ color: T.mute, fontSize: 12 }}>Сметы и оплата — следующими срезами. Переписка — в чате по заказу.</Text>
    </Screen>
  );
}
