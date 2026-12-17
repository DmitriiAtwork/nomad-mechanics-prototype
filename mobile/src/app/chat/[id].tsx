// Переписка по заказу (этап 19, #27). История и порядок — с сервера (курсор after); отправка — явная,
// неудачная остаётся «Не отправлено» с кнопкой «Повторить» (тот же client_msg_id — без дубля).
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { appendMessages, ChatDrafts, conversationSub, conversationTitle, mergeThread, PENDING_RU, recoverPending,
  sendChatMessage, type PendingMessage } from '@/core/chat';
import { errorText } from '@/core/labels';
import type { ChatMessage, Conversation } from '@/core/types';
import { useSession } from '@/lib/session';
import { kv } from '@/lib/storage';
import { Banner, KEYBOARD_BEHAVIOR } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function ChatThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const S = useSession();
  const nav = useNavigation();
  const ins = useSafeAreaInsets();
  const drafts = useMemo(() => new ChatDrafts(kv, S.me ? { userId: S.me.id, apiUrl: S.apiUrl } : null), [S.me, S.apiUrl]);
  const [conv, setConv] = useState<Conversation | null>(null);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const shown = useRef(0);

  useEffect(() => { last.current = msgs.length ? msgs[msgs.length - 1].id : 0; }, [msgs]);

  const markRead = useCallback(async (upTo: number) => {
    if (upTo > 0) { try { setConv(await S.api.readConversation(id, upTo)); } catch { /* позже */ } }
  }, [S.api, id]);

  const load = useCallback(async (full = false) => {
    try {
      const [c, page] = await Promise.all([
        S.api.conversation(id),
        full || !last.current ? S.api.messages(id, { limit: 100 }) : S.api.messages(id, { after: last.current, limit: 100 }),
      ]);
      setConv(c); setErr(null);
      if (page.length || full) {
        setMsgs((cur) => (full ? appendMessages([], page) : appendMessages(cur, page)));
        // черновик, который сервер уже принял (ответ был потерян), снимается по данным сервера — без повторной отправки
        const accepted = new Set(page.filter((m) => m.mine).map((m) => m.client_msg_id));
        const stale = (await drafts.list(id)).filter((p) => p.state === 'failed' && accepted.has(p.client_msg_id));
        if (stale.length) { for (const p of stale) await drafts.drop(id, p.client_msg_id); setPending(await drafts.list(id)); }
        const top = page.length ? page[page.length - 1].id : 0;
        if (top > c.last_read_id) await markRead(top);
      }
    } catch (e) { setErr(S.explain(e)); }
  }, [S, id, markRead, drafts]);

  useEffect(() => {
    drafts.list(id).then((l) => { const r = recoverPending(l); setPending(r); r.forEach((p) => drafts.put(id, p)); });
  }, [drafts, id]);

  useEffect(() => { if (conv) nav.setOptions({ title: conversationTitle(conv) }); }, [conv, nav]);

  useFocusEffect(useCallback(() => {
    load(true);
    const t = setInterval(() => load(false), 5000);
    return () => clearInterval(t);
  }, [load]));

  async function send(cmid: string, body: string) {
    setBusy(true);
    const r = await sendChatMessage(S.api, drafts, id, cmid, body, undefined,
      (p) => setPending((cur) => [...cur.filter((x) => x.client_msg_id !== p.client_msg_id), p]));
    setBusy(false);
    setPending(await drafts.list(id));
    if (r.ok) { setMsgs((cur) => appendMessages(cur, [r.message])); setErr(null); }
  }

  async function onSend() {
    const body = text.trim();
    if (!body) return;
    setText('');
    await send(Crypto.randomUUID(), body);
  }

  async function discard(p: PendingMessage) { await drafts.drop(id, p.client_msg_id); setPending(await drafts.list(id)); }

  const items = mergeThread(msgs, pending);
  const closed = conv && !conv.open;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: T.bg }} behavior={KEYBOARD_BEHAVIOR} keyboardVerticalOffset={90}>
      {conv && (
        <View style={s.ctx}>
          <Text testID="thread-sub" style={s.ctxT} numberOfLines={2}>{conversationSub(conv)}</Text>
          {conv.deal?.sos_id && S.role !== 'MECHANIC' ? <Pressable testID="thread-open-sos" onPress={() => router.push(`/rider/sos/${conv.deal?.sos_id}`)}><Text style={s.link}>Заявка</Text></Pressable> : null}
          {conv.deal?.sos_id && S.role === 'MECHANIC' ? <Pressable testID="thread-open-orders" onPress={() => router.push('/mechanic')}><Text style={s.link}>Заказы</Text></Pressable> : null}
        </View>
      )}
      {err && <View style={{ padding: 10 }}><Banner testID="thread-error">{err}</Banner></View>}
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8 }}
        onContentSizeChange={() => {
          // прокрутка вниз — только когда добавилось сообщение: не сдвигать кнопку «Повторить» под пальцем при опросе
          if (items.length !== shown.current) { shown.current = items.length; scroll.current?.scrollToEnd({ animated: false }); }
        }}>
        {items.length === 0 && conv ? <Text style={s.empty}>Сообщений пока нет. Договоритесь о деталях: где вы стоите, что случилось.</Text> : null}
        {items.map((m) => (
          <View key={m.key} testID={m.pending ? `msg-pending-${m.pending.client_msg_id}` : `msg-${m.id}`}
            style={[s.bub, m.mine ? s.mine : s.their, m.pending && s.pend]}>
            <Text style={s.txt}>{m.text}</Text>
            {m.pending ? (
              m.pending.state === 'sending' ? <Text testID="msg-sending" style={s.meta}>Отправляется…</Text> : (
                <>
                  <Text testID="msg-failed" style={s.fail}>{PENDING_RU[m.pending.reason ?? ''] ?? `Не отправлено: ${errorText(m.pending.reason)}`}</Text>
                  <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
                    <Pressable testID="msg-retry" disabled={busy} onPress={() => send(m.pending!.client_msg_id, m.pending!.text)}><Text style={[s.link, busy && { opacity: 0.4 }]}>Повторить</Text></Pressable>
                    <Pressable testID="msg-discard" onPress={() => discard(m.pending!)}><Text style={s.linkMute}>Удалить</Text></Pressable>
                  </View>
                </>
              )
            ) : <Text style={s.meta}>{new Date(m.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</Text>}
          </View>
        ))}
      </ScrollView>
      {closed ? (
        <View style={[s.bar, { paddingBottom: ins.bottom + 10 }]}><Text testID="thread-closed" style={s.closed}>Переписка закрыта: исполнитель заменён или заказ отменён. История — только для чтения.</Text></View>
      ) : (
        <View style={[s.bar, { paddingBottom: ins.bottom + 10 }]}>
          <TextInput testID="chat-input" value={text} onChangeText={setText} placeholder="Сообщение" placeholderTextColor={T.mute}
            style={s.inp} multiline maxLength={2000} />
          <Pressable testID="chat-send" accessibilityRole="button" disabled={!text.trim() || busy} onPress={onSend}
            style={[s.send, (!text.trim() || busy) && { opacity: 0.4 }]}><Text style={s.sendT}>Отправить</Text></Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  ctx: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 8, borderBottomColor: T.line, borderBottomWidth: 1 },
  ctxT: { flex: 1, color: T.mute, fontSize: 12 },
  link: { color: T.ink, fontWeight: '700', textDecorationLine: 'underline' },
  linkMute: { color: T.mute },
  empty: { color: T.mute, textAlign: 'center', marginTop: 24 },
  bub: { maxWidth: '84%', borderRadius: T.rL, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1 },
  mine: { alignSelf: 'flex-end', backgroundColor: T.surface2, borderColor: T.line2 },
  their: { alignSelf: 'flex-start', backgroundColor: T.surface, borderColor: T.line },
  pend: { borderColor: T.busy, borderStyle: 'dashed' },
  txt: { color: T.ink, fontSize: 15, lineHeight: 20 },
  meta: { color: T.mute, fontSize: 11, marginTop: 4, alignSelf: 'flex-end' },
  fail: { color: T.busy, fontSize: 12, marginTop: 4 },
  bar: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', paddingHorizontal: 10, paddingTop: 10, borderTopColor: T.line, borderTopWidth: 1, backgroundColor: T.bg },
  inp: { flex: 1, minHeight: 44, maxHeight: 120, color: T.ink, backgroundColor: T.surface, borderColor: T.line2, borderWidth: 1, borderRadius: T.rM, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  send: { height: 44, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: T.ink, borderRadius: T.rM },
  sendT: { color: T.onInk, fontWeight: '700' },
  closed: { color: T.mute, fontSize: 13, flex: 1 },
});
