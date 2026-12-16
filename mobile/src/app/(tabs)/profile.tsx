// Вкладка «Профиль» (этап 18): аккаунт тестового контура, роли, адрес API, переходы к SOS и кабинету механика.
import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { useNotify } from '@/lib/notify';
import { useSession } from '@/lib/session';
import { TabHeader } from '@/ui/Chrome';
import { Btn, Card, Label, Lead, Mono, Row, Screen } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function ProfileScreen() {
  const S = useSession();
  const N = useNotify();
  const isMech = !!S.me?.roles.includes('MECHANIC');
  return (
    <>
      <TabHeader title="Профиль" sub={`Тестовый контур · ${S.role === 'MECHANIC' ? 'mechanic' : 'rider'}`} />
      <Screen>
        <Card>
          <Row k="Имя" v={S.me?.name ?? '—'} />
          <Row k="Телефон" v={<Mono>{S.me?.phone ?? '—'}</Mono>} />
          <Row k="Роли" v={S.me?.roles.join(' · ') ?? '—'} />
          <Row k="Адрес API" v={<Mono>{S.apiUrl}</Mono>} />
        </Card>
        <Btn testID="profile-sos" title="Мои SOS-заявки" kind="danger" onPress={() => router.push('/rider')} />
        {isMech
          ? <Btn testID="profile-mechanic" title="Кабинет механика" kind="secondary" onPress={() => { S.setRole('MECHANIC'); router.push('/mechanic'); }} />
          : <Card><Label>Механик</Label><Lead>Анкета и проверка механика — отдельный этап. <Text style={s.tag}>НЕ ПОДКЛЮЧЕНО</Text></Lead></Card>}
        <Card>
          <Label>Уведомления в приложении</Label>
          <Lead>Сообщения и события заявок, пока приложение открыто. Внешних push и SMS нет. SOS работает и при выключенных уведомлениях.</Lead>
          <Btn testID="profile-notif-toggle" title={N.enabled ? 'Включены · выключить' : 'Выключены · включить'} kind="secondary" onPress={() => N.setEnabled(!N.enabled)} />
        </Card>
        <Btn testID="profile-offline" title="Офлайн-карты" kind="secondary" onPress={() => router.push('/offline')} />
        <Card>
          <Label>Карта и маршруты</Label>
          <Lead>Подложка онлайн — OpenFreeMap, без сети — скачанный офлайн-регион (Protomaps). Данные © участники OpenStreetMap.</Lead>
        </Card>
        <Btn testID="profile-account" title="Аккаунт и вход" kind="secondary" onPress={() => router.push('/')} />
      </Screen>
    </>
  );
}

const s = StyleSheet.create({ tag: { color: T.busy, fontSize: 11, fontWeight: '700' } });
