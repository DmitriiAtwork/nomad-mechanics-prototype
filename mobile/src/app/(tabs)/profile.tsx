// Вкладка «Профиль» (экраны 32, 35; #29): аккаунт, роли и их переключение, гараж, заявки, кабинет механика, анкета,
// публичный профиль райдера (A4), настройки, помощь райдеров (A1), экстренные службы.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { dueList, loadReminders, type Reminder } from '@/core/reminders';
import type { Vehicle } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useNotify } from '@/lib/notify';
import { useSession } from '@/lib/session';
import { kv } from '@/lib/storage';
import { TabHeader } from '@/ui/Chrome';
import { Banner, Btn, Card, Label, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';

const VER = { draft: 'v.draft', review: 'v.review', approved: 'v.approved', rejected: 'v.rejected' } as const;

export default function ProfileScreen() {
  const S = useSession();
  const N = useNotify();
  const { t } = useT();
  const [due, setDue] = useState<Reminder[]>([]);
  const [veh, setVeh] = useState<Vehicle[]>([]);
  const owner = useMemo(() => (S.me ? { userId: S.me.id, apiUrl: S.apiUrl } : null), [S.me, S.apiUrl]);
  const isMech = !!S.me?.roles.includes('MECHANIC');
  const roleName = (r: 'RIDER' | 'MECHANIC') => t(r === 'MECHANIC' ? 'p.mechanic' : 'p.rider');

  useFocusEffect(useCallback(() => {
    (async () => {
      if (!S.me) return;
      const list = await loadReminders(kv, owner);
      let v: Vehicle[] = [];
      try { v = await S.api.vehicles(); } catch { /* без сети — без пробега */ }
      setVeh(v);
      setDue(dueList(list, v, new Date().toISOString().slice(0, 10)));
    })();
  }, [S.api, S.me, owner]));

  if (!S.me) {
    return (
      <>
        <TabHeader title={t('p.title')} sub={t('p.sub')} />
        <Screen>
          <Lead>{t('p.notSigned')}</Lead>
          <Btn testID="profile-signin" title={t('c.signin')} onPress={() => router.push('/')} />
          <Btn testID="profile-emergency" title={t('p.gov')} kind="secondary" onPress={() => router.push('/emergency')} />
        </Screen>
      </>
    );
  }
  const other = S.role === 'MECHANIC' ? 'RIDER' : 'MECHANIC';
  return (
    <>
      <TabHeader title={t('p.title')} sub={`${t('p.activeRole')}: ${roleName(S.role ?? 'RIDER')}`} />
      <Screen>
        {due.length > 0 && (
          <Banner testID="profile-due" tone="info">{due.map((r) => t('g.due', { w: `${r.what} · ${veh.find((v) => v.id === r.vehicle_id)?.model ?? ''}` })).join('\n')}</Banner>
        )}
        <Card>
          <Row k={t('p.name')} v={S.me.name || '—'} />
          <Row k={t('p.phone')} v={<Mono>{S.me.phone}</Mono>} />
          <Row k={t('p.roles')} v={S.me.roles.map(roleName).join(' · ')} />
          {isMech && S.me.mechanic_verification ? <Row k={t('v.status')} v={<Tag tone={S.me.mechanic_verification === 'approved' ? 'ok' : 'busy'}>{t(VER[S.me.mechanic_verification as keyof typeof VER] ?? 'v.draft')}</Tag>} /> : null}
        </Card>
        {isMech && (
          <Btn testID="profile-switch-role" title={t('p.switchTo', { r: roleName(other) })} kind="secondary"
            onPress={async () => { await S.setRole(other); router.push(other === 'MECHANIC' ? '/mechanic' : '/map'); }} />
        )}
        <Btn testID="profile-sos" title={t('p.myRequests')} kind="danger" onPress={() => router.push('/rider')} />
        <Btn testID="profile-garage" title={t('p.garage')} kind="secondary" onPress={() => router.push('/garage')} />
        {isMech
          ? <Btn testID="profile-mechanic" title={t('p.myOrders')} kind="secondary" onPress={() => { S.setRole('MECHANIC'); router.push('/mechanic'); }} />
          : null}
        <Btn testID="profile-verification" title={isMech ? t('p.verification') : t('p.becomeMechanic')} kind="secondary" onPress={() => router.push('/mechanic/profile')} />
        <Btn testID="profile-public" title={t('p.publicRider')} kind="secondary" onPress={() => router.push('/rider/public')} />
        <Card>
          <Label>{t('s.notif')}</Label>
          <Lead>Сообщения и события заявок, пока приложение открыто. Внешних push и SMS нет. SOS работает и при выключенных уведомлениях.</Lead>
          <Btn testID="profile-notif-toggle" title={N.enabled ? t('s.on') : t('s.off')} kind="secondary" onPress={() => N.setEnabled(!N.enabled)} />
        </Card>
        <Btn testID="profile-club" title={t('club.entry')} kind="secondary" onPress={() => router.push('/club')} />
        <Btn testID="profile-settings" title={t('p.settings')} kind="secondary" onPress={() => router.push('/settings')} />
        <Btn testID="profile-offline" title={t('s.offline')} kind="secondary" onPress={() => router.push('/offline')} />
        <Btn testID="profile-volunteer" title={t('p.volunteer')} kind="secondary" onPress={() => router.push('/volunteer')} />
        <Btn testID="profile-emergency" title={t('p.gov')} kind="secondary" onPress={() => router.push('/emergency')} />
        <Btn testID="profile-account" title="Аккаунт и вход" kind="secondary" onPress={() => router.push('/')} />
      </Screen>
    </>
  );
}
