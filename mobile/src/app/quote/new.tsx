// Запрос стоимости (экран 07, #29): райдер выбирает виды работ и пишет комментарий; исполнитель называет цену.
// Отправка — по явному подтверждению, с Idempotency-Key. После отправки — экран запроса и чат сделки.
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import type { Vehicle } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, Chips, Field, H1, Label, Lead, MultiChips, Screen } from '@/ui/kit';

const SERVICES = ['diagnostics', 'maintenance', 'tyres', 'repair'] as const;

export default function NewQuote() {
  const { mechanic, name } = useLocalSearchParams<{ mechanic: string; name?: string }>();
  const S = useSession();
  const { t } = useT();
  const [svc, setSvc] = useState<string[]>(['diagnostics']);
  const [comment, setComment] = useState('');
  const [veh, setVeh] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [key] = useState(() => Crypto.randomUUID());   // один ключ на подтверждённый запрос: повтор без дубля

  useEffect(() => { S.api.vehicles().then((v) => { setVeh(v); if (v[0]) setVehicleId(v[0].id); }, () => {}); }, [S.api]);

  async function send() {
    setBusy(true); setMsg(null);
    try {
      const q = await S.api.createQuote(mechanic, svc, comment.trim(), vehicleId || null, key);
      router.replace({ pathname: '/quote/[id]', params: { id: q.id } });
    } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }
  if (!S.me) return <Screen><Lead>{t('p.notSigned')}</Lead></Screen>;
  return (
    <Screen>
      {name ? <H1>{name}</H1> : null}
      <Lead>{t('q.lead')}</Lead>
      <Label>{t('q.services')}</Label>
      <MultiChips items={SERVICES.map((x) => ({ v: x, t: t(`q.svc.${x}`) }))} value={svc} onChange={setSvc} testPrefix="q-svc" />
      {veh.length ? <><Label>{t('sos.bike')}</Label><Chips items={veh.map((v) => ({ v: v.id, t: `${v.make} ${v.model}` }))} value={vehicleId} onChange={setVehicleId} /></> : null}
      <Field testID="q-comment" label={t('m.comment')} value={comment} onChangeText={setComment} multiline />
      {msg && <Banner testID="q-error">{msg}</Banner>}
      {!confirm ? <Btn testID="q-next" title={t('sos.next')} disabled={!svc.length} onPress={() => setConfirm(true)} /> : (
        <Card>
          <Lead>{t('q.btn')}?</Lead>
          <Btn testID="q-send" title={t('c.send')} busy={busy} onPress={send} />
          <Btn title={t('c.edit')} kind="secondary" onPress={() => setConfirm(false)} />
        </Card>
      )}
    </Screen>
  );
}
