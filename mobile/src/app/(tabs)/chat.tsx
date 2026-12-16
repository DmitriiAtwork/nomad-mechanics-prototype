// Вкладка «Чат» (этап 19, #27): переписки по заказам. Доступ — только участникам сделки (проверяет сервер).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { conversationSub, conversationTitle } from '@/core/chat';
import type { Conversation } from '@/core/types';
import { useNotify } from '@/lib/notify';
import { useSession } from '@/lib/session';
import { TabHeader } from '@/ui/Chrome';
import { Banner, Btn, Lead, Screen } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function ChatScreen() {
  const S = useSession();
  const N = useNotify();
  const [list, setList] = useState<Conversation[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    if (!S.me) return;
    setLoading(true);
    try { setList(await S.api.conversations()); setMsg(null); } catch (e) { setMsg(S.explain(e)); } finally { setLoading(false); }
  }, [S]);

  useFocusEffect(useCallback(() => {
    load();
    timer.current = setInterval(load, 10000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [load]));

  const notifBtn = (
    <Pressable testID="chat-notifications" accessibilityRole="button" onPress={() => router.push('/notifications')} style={s.nb}>
      <Text style={s.nbT}>Уведомления{N.unread ? ` · ${N.unread}` : ''}</Text>
    </Pressable>
  );

  if (!S.me) {
    return (
      <View style={{ flex: 1, backgroundColor: T.bg }} testID="chat-screen">
        <TabHeader title="Чат" sub="Переписка по заказам" />
        <Screen><Lead>Войдите, чтобы видеть переписку по своим заявкам и заказам.</Lead>
          <Btn testID="chat-signin" title="Войти" onPress={() => router.push('/')} /></Screen>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: T.bg }} testID="chat-screen">
      <TabHeader title="Чат" sub="Переписка по заказам" right={notifBtn} />
      <Screen onRefresh={load} refreshing={loading}>
        {msg && <Banner testID="chat-error">{msg}</Banner>}
        {!N.enabled && <Banner tone="info" testID="chat-notif-off">Уведомления в приложении выключены (Профиль). Новые сообщения видны здесь после обновления; SOS работает как обычно.</Banner>}
        {N.missed > 0 && <Banner tone="info" testID="chat-missed">Пока приложение было закрыто: {N.missed} новых событий. Откройте «Уведомления».</Banner>}
        {list && list.length === 0 && <Lead>Переписок пока нет. Чат с исполнителем открывается после выбора предложения в заявке SOS или после запроса стоимости.</Lead>}
        {list?.map((c) => (
          <Pressable key={c.id} testID={`conv-${c.deal?.sos_number ?? c.id}`} accessibilityRole="button" style={s.row}
            onPress={() => router.push(`/chat/${c.id}`)}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.t} numberOfLines={1}>{conversationTitle(c)}</Text>
              <Text style={s.sub} numberOfLines={1}>{conversationSub(c)}</Text>
              <Text style={s.last} numberOfLines={1}>{c.last_message ? `${c.last_message.mine ? 'Вы: ' : ''}${c.last_message.text}` : 'Сообщений пока нет'}</Text>
            </View>
            {c.unread > 0 ? <Text testID={`conv-unread-${c.deal?.sos_number ?? c.id}`} style={s.badge}>{c.unread}</Text> : null}
          </Pressable>
        ))}
      </Screen>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: T.surface, borderColor: T.line, borderWidth: 1, borderRadius: T.rM, padding: 14 },
  t: { color: T.ink, fontSize: 16, fontWeight: '600' },
  sub: { color: T.mute, fontSize: 12 },
  last: { color: T.ink2, fontSize: 14 },
  badge: { minWidth: 24, textAlign: 'center', color: T.onInk, backgroundColor: T.red, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 2, fontWeight: '700', overflow: 'hidden' },
  nb: { borderColor: T.line2, borderWidth: 1, borderRadius: T.rS, paddingHorizontal: 10, paddingVertical: 8 },
  nbT: { color: T.ink, fontSize: 13, fontWeight: '600' },
});
