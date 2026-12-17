// Анкета и верификация механика (экраны 37–40, #29) в локальном контуре: черновик → «на проверке» → решение.
// Документы не загружаются (НЕ РЕАЛИЗОВАНО: настоящие документы в локальном контуре запрещены); решение в тестовом
// контуре — серверный тестовый маршрут, в продукте — модерация P-A. Роль MECHANIC выдаётся только после одобрения.
import * as Crypto from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';

import { ApiError } from '@/core/api';
import type { MechanicOwn, ServiceKind } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, Field, Label, Lead, MultiChips, Row, Screen, Tag } from '@/ui/kit';

const TEST_BASE = { lat: 43.24, lon: 76.95 };
type Power = 'ice' | 'ev' | 'hybrid';

export default function MechanicProfile() {
  const S = useSession();
  const { t, kind } = useT();
  const [own, setOwn] = useState<MechanicOwn | null>(null);
  const [name, setName] = useState(''); const [about, setAbout] = useState('');
  const [formats, setFormats] = useState<ServiceKind[]>(['mobile']);
  const [power, setPower] = useState<Power[]>(['ice']);
  const [radius, setRadius] = useState('20'); const [price, setPrice] = useState('');
  const [msg, setMsg] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const p = await S.api.mechanicProfile();
      setOwn(p); setName(p.display_name); setAbout(p.about); setFormats(p.formats as ServiceKind[]);
      setPower(p.powertrains as Power[]); setRadius(String(p.radius_km)); setPrice(p.price_from ? String(Math.round(p.price_from.amount / 100)) : '');
    } catch (e) { if (!(e instanceof ApiError && e.status === 404)) setMsg(S.explain(e)); }
  }, [S]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const ver = own?.verification ?? 'none';
  const locked = ver === 'review';
  async function save(): Promise<boolean> {
    setMsg(null); setOk(null);
    if (name.trim().length < 2 || !formats.length || !power.length) { setMsg(t('est.lineErr')); return false; }
    setBusy(true);
    try {
      const p = await S.api.saveMechanicProfile({ display_name: name.trim(), about: about.trim(), formats, classes: [], powertrains: power,
        base: own?.base ?? TEST_BASE, radius_km: Math.max(1, Math.min(300, Number(radius) || 20)),
        price_from: price.trim() ? Math.round(Number(price) * 100) : null });
      setOwn(p); setOk('✓'); return true;
    } catch (e) { setMsg(S.explain(e)); return false; } finally { setBusy(false); }
  }
  async function submit() {
    if (!(await save())) return;
    setBusy(true);
    try { setOwn(await S.api.submitMechanicProfile(Crypto.randomUUID())); setOk(t('v.review')); } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }
  async function toggleAvailable() {
    setBusy(true);
    try { setOwn(await S.api.setAvailability(!own?.available)); } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }
  const VER: Record<string, string> = { draft: t('v.draft'), review: t('v.review'), approved: t('v.approved'), rejected: t('v.rejected'), none: t('v.draft') };
  return (
    <Screen>
      <Card>
        <Row k={t('v.status')} v={<Tag tone={ver === 'approved' ? 'ok' : ver === 'rejected' ? 'red' : 'busy'}>{VER[ver]}</Tag>} />
        <Text testID="verification-status" style={{ display: 'none' }}>{ver}</Text>
        {ver === 'approved' && <Btn testID="mp-available" title={own?.available ? t('v.available') : t('v.unavailable')} kind="secondary" busy={busy} onPress={toggleAvailable} />}
      </Card>
      {msg && <Banner testID="mp-error">{msg}</Banner>}
      {ok && <Banner tone="ok" testID="mp-ok">{ok}</Banner>}
      <Field testID="mp-name" label={t('v.displayName')} value={name} editable={!locked} onChangeText={setName} />
      <Field testID="mp-about" label={t('v.about')} value={about} editable={!locked} onChangeText={setAbout} multiline />
      <Label>{t('v.formats')}</Label>
      <MultiChips items={(['mobile', 'workshop', 'tow'] as ServiceKind[]).map((k) => ({ v: k, t: kind(k) }))} value={formats} onChange={locked ? () => {} : setFormats} testPrefix="mp-format" />
      <Label>{t('v.power')}</Label>
      <MultiChips items={(['ice', 'ev', 'hybrid'] as Power[]).map((k) => ({ v: k, t: k.toUpperCase() }))} value={power} onChange={locked ? () => {} : setPower} testPrefix="mp-power" />
      <Field testID="mp-radius" label={t('v.radius')} value={radius} editable={!locked} keyboardType="number-pad" onChangeText={setRadius} />
      <Field testID="mp-price" label={t('v.priceFrom')} value={price} editable={!locked} keyboardType="number-pad" onChangeText={setPrice} />
      <Card><Text><Tag tone="demo">{t('c.test')}</Tag></Text><Lead>{t('v.base')}</Lead></Card>
      <Card><Text><Tag tone="demo">{t('c.notImpl')}</Tag></Text><Lead>{t('v.docs')}</Lead></Card>
      {!locked && ver !== 'approved' && <Btn testID="mp-save" title={t('v.saveDraft')} kind="secondary" busy={busy} onPress={save} />}
      {(ver === 'none' || ver === 'draft' || ver === 'rejected') && <Btn testID="mp-submit" title={t('v.submit')} busy={busy} onPress={submit} />}
      {ver === 'approved' && <Btn testID="mp-save" title={t('c.save')} kind="secondary" busy={busy} onPress={save} />}
      <Lead>{t('v.testDecision')}</Lead>
    </Screen>
  );
}
