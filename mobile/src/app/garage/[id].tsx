// Мотоцикл в гараже (экран 33, #29): добавление, редактирование, удаление и напоминания A2 (локальные).
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { isDue, loadReminders, saveReminders, validateReminder, type Reminder } from '@/core/reminders';
import type { Vehicle } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { kv } from '@/lib/storage';
import { Banner, Btn, Card, Chips, Field, Label, Lead, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

const CLASSES = ['unknown', 'adventure_touring', 'dual_sport_enduro', 'motocross', 'naked', 'sport', 'cruiser', 'touring', 'scooter', 'classic', 'moped_other'] as const;
const POWER = ['unknown', 'ice', 'ev', 'hybrid'] as const;

export default function VehicleEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const S = useSession();
  const { t } = useT();
  const owner = useMemo(() => (S.me ? { userId: S.me.id, apiUrl: S.apiUrl } : null), [S.me, S.apiUrl]);
  const [v, setV] = useState<Partial<Vehicle>>({ vclass: 'unknown', powertrain: 'unknown' });
  const [rem, setRem] = useState<Reminder[]>([]);
  const [what, setWhat] = useState(''); const [date, setDate] = useState(''); const [km, setKm] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  useEffect(() => {
    (async () => {
      if (!isNew) {
        try { const all = await S.api.vehicles(); const x = all.find((a) => a.id === id); if (x) setV(x); } catch (e) { setMsg(S.explain(e)); }
      }
      setRem((await loadReminders(kv, owner)).filter((r) => r.vehicle_id === id));
    })();
  }, [S, id, isNew, owner]);

  const num = (s: string) => (s.trim() ? Number(s.trim()) : null);
  async function save() {
    if (!v.make?.trim() || !v.model?.trim()) { setMsg(t('est.lineErr')); return; }
    setBusy(true); setMsg(null);
    const body = { make: v.make.trim(), model: v.model.trim(), year: v.year ?? null, mileage_km: v.mileage_km ?? null,
      vclass: v.vclass ?? 'unknown', powertrain: v.powertrain ?? 'unknown', vin: v.vin || null, plate: v.plate || null };
    try {
      if (isNew) await S.api.addVehicle(body, Crypto.randomUUID()); else await S.api.updateVehicle(id, body);
      router.back();
    } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }
  async function del() {
    setBusy(true);
    try { await S.api.deleteVehicle(id); router.back(); } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }
  async function addReminder() {
    const err = validateReminder(what, date, km);
    if (err) { setMsg(t('g.remindDate') + ' / ' + t('g.remindKm')); return; }
    if (!owner) return;
    const all = await loadReminders(kv, owner);
    const r: Reminder = { id: Crypto.randomUUID(), vehicle_id: id, what: what.trim(), due_date: date.trim() || null,
      due_km: km.trim() ? Number(km.trim()) : null, done_at: null, created_at: new Date().toISOString() };
    await saveReminders(kv, owner, [...all, r]);
    setRem([...rem, r]); setWhat(''); setDate(''); setKm(''); setMsg(null);
  }
  async function markDone(r: Reminder) {
    if (!owner) return;
    const all = (await loadReminders(kv, owner)).map((x) => (x.id === r.id ? { ...x, done_at: new Date().toISOString() } : x));
    await saveReminders(kv, owner, all);
    setRem(all.filter((x) => x.vehicle_id === id));
  }
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Screen>
      {msg && <Banner testID="vehicle-error">{msg}</Banner>}
      <Field testID="v-make" label={t('g.make')} value={v.make ?? ''} onChangeText={(x) => setV({ ...v, make: x })} />
      <Field testID="v-model" label={t('g.model')} value={v.model ?? ''} onChangeText={(x) => setV({ ...v, model: x })} />
      <Field testID="v-year" label={t('g.year')} value={v.year ? String(v.year) : ''} keyboardType="number-pad" onChangeText={(x) => setV({ ...v, year: num(x) })} />
      <Field testID="v-mileage" label={t('g.mileage')} value={v.mileage_km != null ? String(v.mileage_km) : ''} keyboardType="number-pad" onChangeText={(x) => setV({ ...v, mileage_km: num(x) })} />
      <Label>{t('g.class')}</Label>
      <Chips items={CLASSES.map((c) => ({ v: c, t: c }))} value={(v.vclass ?? 'unknown') as typeof CLASSES[number]} onChange={(c) => setV({ ...v, vclass: c })} testPrefix="v-class" />
      <Label>{t('g.power')}</Label>
      <Chips items={POWER.map((c) => ({ v: c, t: c }))} value={(v.powertrain ?? 'unknown') as typeof POWER[number]} onChange={(c) => setV({ ...v, powertrain: c })} testPrefix="v-power" />
      <Field testID="v-plate" label={t('g.plate')} value={v.plate ?? ''} autoCapitalize="characters" onChangeText={(x) => setV({ ...v, plate: x })} />
      <Field testID="v-vin" label={t('g.vin')} value={v.vin ?? ''} autoCapitalize="characters" maxLength={17} onChangeText={(x) => setV({ ...v, vin: x })} />
      <Btn testID="v-save" title={t('c.save')} busy={busy} onPress={save} />
      {!isNew && (
        <>
          <Card>
            <Label>{t('g.remind')}</Label>
            {rem.filter((r) => !r.done_at).map((r) => (
              <Card key={r.id}>
                <Text testID={`rem-${r.what}`} style={{ color: T.ink }}>{r.what} {isDue(r, v as Vehicle, today) ? <Tag tone="busy">!</Tag> : null}</Text>
                <Text style={{ color: T.mute }}>{[r.due_date, r.due_km != null ? `${r.due_km} km` : null].filter(Boolean).join(' · ')}</Text>
                <Pressable testID={`rem-done-${r.what}`} onPress={() => markDone(r)}><Text style={{ color: T.ink, textDecorationLine: 'underline' }}>{t('g.done')}</Text></Pressable>
              </Card>
            ))}
            <Field testID="rem-what" label={t('g.remindWhat')} value={what} onChangeText={setWhat} />
            <Field testID="rem-date" label={t('g.remindDate')} value={date} onChangeText={setDate} placeholder="2027-03-01" />
            <Field testID="rem-km" label={t('g.remindKm')} value={km} onChangeText={setKm} keyboardType="number-pad" />
            <Btn testID="rem-add" title={t('c.add')} kind="secondary" onPress={addReminder} />
            <Lead>{t('g.remindNote')}</Lead>
          </Card>
          {askDelete ? (
            <Card>
              <Lead>{t('g.deleteConfirm')}</Lead>
              <Btn testID="v-delete-yes" title={t('c.delete')} kind="danger" busy={busy} onPress={del} />
              <Btn title={t('c.cancel')} kind="secondary" onPress={() => setAskDelete(false)} />
            </Card>
          ) : <Btn testID="v-delete" title={t('c.delete')} kind="secondary" onPress={() => setAskDelete(true)} />}
        </>
      )}
    </Screen>
  );
}
