// Уведомления внутри приложения (этап 19, #27): список с сервера, переход к переписке или заявке.
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { notificationHref, notificationText } from '@/core/chat';
import { useNotify } from '@/lib/notify';
import { useSession } from '@/lib/session';
import { Banner, Btn, Lead, Screen } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function NotificationsScreen() {
  const S = useSession();
  const N = useNotify();
  useFocusEffect(useCallback(() => { N.refresh(); }, [N]));
  return (
    <Screen onRefresh={N.refresh}>
      {!N.enabled && <Banner tone="info" testID="notif-off">Уведомления выключены в профиле: список не обновляется сам, баннеров нет. Статусы заявок и переписка — на своих экранах.</Banner>}
      <Lead>Только внутри приложения, пока оно открыто. Внешних push и SMS нет. SOS от уведомлений не зависит.</Lead>
      {N.items.length === 0 && <Lead>Уведомлений пока нет.</Lead>}
      {N.items.map((n) => {
        const t = notificationText(n);
        return (
          <Pressable key={n.id} testID={`notif-${n.id}`} accessibilityRole="button" style={[s.row, !n.read_at && s.unread]}
            onPress={() => router.push(notificationHref(n, S.role) as never)}>
            <View style={{ flex: 1 }}>
              <Text style={s.t}>{t.title}</Text>
              <Text style={s.b} numberOfLines={2}>{t.body}</Text>
              <Text style={s.at}>{new Date(n.created_at).toLocaleString('ru-RU')}</Text>
            </View>
          </Pressable>
        );
      })}
      {N.unread > 0 && <Btn testID="notif-read-all" title="Отметить все прочитанными" kind="secondary" onPress={N.markAllRead} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { backgroundColor: T.surface, borderColor: T.line, borderWidth: 1, borderRadius: T.rM, padding: 12 },
  unread: { borderColor: T.line2, borderLeftColor: T.red, borderLeftWidth: 3 },
  t: { color: T.ink, fontWeight: '700' },
  b: { color: T.ink2, marginTop: 2 },
  at: { color: T.mute, fontSize: 11, marginTop: 4 },
});
