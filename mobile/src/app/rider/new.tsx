// Создание SOS «выездной механик». Отправка — только после явного подтверждения пользователя.
// Без сети: понятное сообщение, заявка остаётся «не отправлена», автоотправки после восстановления связи нет.
// Повторная отправка той же подтверждённой заявки идёт с тем же Idempotency-Key (сервер не создаст дубль).
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import type { Pending } from '@/core/outbox';
import type { SosIn, Vehicle } from '@/core/types';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, Chips, Field, Label, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';

const DRAFT = 'sos-new';
// ДЕМО: координаты тестового контура (Алматы). Геолокация устройства — следующим срезом этапа 17.
const TEST_POINT = { lat: 43.238, lon: 76.945 };
const PROBLEMS = [
  { v: 'chain', t: 'Цепь' }, { v: 'no_start', t: 'Не заводится' }, { v: 'flat', t: 'Прокол' }, { v: 'other', t: 'Другое' },
] as const;

export default function NewSos() {
  const S = useSession();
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
        setDescription(p.body.description ?? ''); setLandmark(p.body.landmark ?? '');
      }
      try {
        const v = await S.api.vehicles();
        setVeh(v);
        if (!p && v[0]) setVehicleId(v[0].id);
      } catch (e) { setMsg(S.explain(e)); }
    })();
  }, [S]);

  const body: SosIn = {
    vehicle_id: vehicleId || null, problem, description, landmark, point: TEST_POINT, services: ['mobile'], radius_km: 30,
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
        <Banner testID="unsent" tone="warn">Заявка НЕ отправлена{pending.reason === 'offline' ? ': нет связи с сервером' : ''}. Она сохранена на телефоне и сама не отправится. Нажмите «Отправить повторно», когда появится связь.</Banner>
        <Card>
          <Row k="Проблема" v={PROBLEMS.find((x) => x.v === pending.body.problem)?.t ?? pending.body.problem} />
          <Row k="Услуга" v="Выездной механик" />
          <Row k="Попыток" v={String(pending.attempts)} />
          <Mono>Подтверждено: {new Date(pending.confirmedAt).toLocaleString('ru-RU')}</Mono>
        </Card>
        {msg && <Banner testID="error">{msg}</Banner>}
        <Btn testID="resend" title="Отправить повторно" kind="danger" busy={busy} onPress={send} />
        <Btn title="Удалить черновик" kind="secondary" onPress={discard} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Lead>Исполнители рядом увидят заявку и пришлют цену и время прибытия. Выбираете вы — автоназначения нет.</Lead>
      <Label>Мотоцикл</Label>
      {veh.length ? <Chips items={veh.map((v) => ({ v: v.id, t: `${v.make} ${v.model}` }))} value={vehicleId} onChange={setVehicleId} />
        : <Lead>В гараже нет мотоциклов — заявка уйдёт без привязки к технике.</Lead>}
      <Label>Что случилось</Label>
      <Chips items={PROBLEMS.map((p) => ({ v: p.v, t: p.t }))} value={problem} onChange={setProblem} />
      <Field testID="description" label="Описание" value={description} onChangeText={setDescription} placeholder="Например: слетела цепь" multiline />
      <Field testID="landmark" label="Ориентир" value={landmark} onChangeText={setLandmark} placeholder="Трасса, километр, заправка" />
      <Card>
        <Text><Tag tone="demo">ДЕМО</Tag></Text>
        <Lead>Точка — тестовые координаты Алматы ({TEST_POINT.lat}, {TEST_POINT.lon}). Геолокация устройства — следующим срезом.</Lead>
      </Card>
      {msg && <Banner testID="error">{msg}</Banner>}
      {step === 'edit' ? (
        <Btn testID="sos-next" title="Далее" kind="danger" onPress={() => setStep('confirm')} />
      ) : (
        <Card>
          <Lead>Отправить заявку «выездной механик»? Это тестовый контур: реальные исполнители и службы не уведомляются.</Lead>
          <Btn testID="sos-confirm" title="Подтвердить и отправить" kind="danger" busy={busy} onPress={send} />
          <Btn title="Изменить" kind="secondary" onPress={() => setStep('edit')} />
        </Card>
      )}
    </Screen>
  );
}
