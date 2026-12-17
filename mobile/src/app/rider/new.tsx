// Создание SOS (экраны 11–13, #29): выездной механик, мастерская, эвакуатор или «эвакуатор + мастерская».
// Отправка — только после явного подтверждения пользователя.
// Без сети: понятное сообщение, заявка остаётся «не отправлена», автоотправки после восстановления связи нет.
// Повторная отправка той же подтверждённой заявки идёт с тем же Idempotency-Key (сервер не создаст дубль).
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import type { Pending } from '@/core/outbox';
import type { ServiceKind, SosIn, Vehicle } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, Chips, Field, Label, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';

const DRAFT = 'sos-new';
// ДЕМО: координаты тестового контура (Алматы). Геолокация устройства — следующим срезом этапа 17.
const TEST_POINT = { lat: 43.238, lon: 76.945 };
const PROBLEMS = ['chain', 'no_start', 'flat', 'crash', 'other'] as const;
type Want = 'mobile' | 'workshop' | 'tow' | 'tow_workshop';
const SERVICES: Record<Want, ServiceKind[]> = { mobile: ['mobile'], workshop: ['workshop'], tow: ['tow'], tow_workshop: ['tow', 'workshop'] };
const wantOf = (s: ServiceKind[]): Want => (s.includes('tow') && s.includes('workshop') ? 'tow_workshop' : (s[0] as Want) ?? 'mobile');

export default function NewSos() {
  const S = useSession();
  const { t, kind, problem: problemT, locale } = useT();
  const [want, setWant] = useState<Want>('mobile');
  const [veh, setVeh] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState<string>('');
  const [problem, setProblem] = useState<string>('chain');
  const [description, setDescription] = useState('');
  const [landmark, setLandmark] = useState('');
  const [step, setStep] = useState<'edit' | 'confirm'>('edit');
  const [pending, setPending] = useState<Pending<SosIn> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const p = await S.outbox.get<SosIn>(DRAFT);
      if (p && p.state !== 'sent') { // подтверждённая, но не отправленная заявка — показываем как есть
        setPending(p);
        setVehicleId(p.body.vehicle_id ?? ''); setProblem(p.body.problem);
        setDescription(p.body.description ?? ''); setLandmark(p.body.landmark ?? ''); setWant(wantOf(p.body.services));
      }
      try {
        const v = await S.api.vehicles();
        setVeh(v);
        if (!p && v[0]) setVehicleId(v[0].id);
      } catch (e) { setMsg(S.explain(e)); }
    })();
  }, [S]);

  const body: SosIn = {
    vehicle_id: vehicleId || null, problem, description, landmark, point: TEST_POINT, services: SERVICES[want], radius_km: 30,
  };

  async function send() {
    setBusy(true); setMsg(null);
    if (!pending) {
      const p = await S.outbox.confirm(DRAFT, 'sos', body);
      setPending(p);
    }
    const r = await S.outbox.send<SosIn, { id: string }>(DRAFT, (b, key) => S.api.createSos(b, key));
    setPending(r.pending); setBusy(false);
    if (r.result) {
      await S.outbox.clear(DRAFT);
      router.replace({ pathname: '/rider/sos/[id]', params: { id: r.result.id } });
    } else {
      setMsg(S.explain(r.error));
    }
  }

  async function discard() {
    await S.outbox.clear(DRAFT); setPending(null); setStep('edit'); setMsg(null);
  }

  if (pending && pending.state !== 'sent') {
    return (
      <Screen>
        <Banner testID="unsent" tone="warn">{t('sos.unsent', { r: pending.reason === 'offline' ? t('sos.noNet') : '' })}</Banner>
        <Card>
          <Row k={t('sos.problem')} v={problemT(pending.body.problem)} />
          <Row k={t('sos.service')} v={kind(wantOf(pending.body.services))} />
          <Row k={t('sos.attempts')} v={String(pending.attempts)} />
          <Mono>{new Date(pending.confirmedAt).toLocaleString(locale)}</Mono>
        </Card>
        {msg && <Banner testID="error">{msg}</Banner>}
        <Btn testID="resend" title={t('sos.resend')} kind="danger" busy={busy} onPress={send} />
        <Btn title={t('sos.discard')} kind="secondary" onPress={discard} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Lead>{t('sos.lead')}</Lead>
      <Label>{t('sos.what')}</Label>
      <Chips items={(['mobile', 'workshop', 'tow', 'tow_workshop'] as Want[]).map((w) => ({ v: w, t: kind(w) }))} value={want} onChange={setWant} testPrefix="want" />
      {want === 'tow_workshop' && <Lead>{t('sos.combo')}</Lead>}
      <Label>{t('sos.bike')}</Label>
      {veh.length ? <Chips items={veh.map((v) => ({ v: v.id, t: `${v.make} ${v.model}` }))} value={vehicleId} onChange={setVehicleId} />
        : <Lead>{t('sos.noBike')}</Lead>}
      <Label>{t('sos.problem')}</Label>
      <Chips items={PROBLEMS.map((p) => ({ v: p, t: problemT(p) }))} value={problem as typeof PROBLEMS[number]} onChange={setProblem} testPrefix="problem" />
      <Field testID="description" label={t('sos.desc')} value={description} onChangeText={setDescription} multiline />
      <Field testID="landmark" label={t('sos.landmark')} value={landmark} onChangeText={setLandmark} />
      <Card>
        <Text><Tag tone="demo">{t('c.demo')}</Tag></Text>
        <Lead>{t('sos.point', { c: `${TEST_POINT.lat}, ${TEST_POINT.lon}` })}</Lead>
        <Lead>{t('sos.offlineNote')}</Lead>
      </Card>
      {msg && <Banner testID="error">{msg}</Banner>}
      {step === 'edit' ? (
        <Btn testID="sos-next" title={t('sos.next')} kind="danger" onPress={() => setStep('confirm')} />
      ) : (
        <Card>
          <Lead>{t('sos.confirmQ', { k: kind(want) })}</Lead>
          <Btn testID="sos-confirm" title={t('sos.confirmSend')} kind="danger" busy={busy} onPress={send} />
          <Btn title={t('c.edit')} kind="secondary" onPress={() => setStep('edit')} />
        </Card>
      )}
    </Screen>
  );
}
