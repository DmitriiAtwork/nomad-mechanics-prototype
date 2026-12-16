// Уведомления внутри приложения (этап 19, #27): опрос /v1/notifications по курсору, баннер и счётчики.
// • Источник правды — сервер: после пропуска уведомления или перезапуска события дочитываются с сохранённого курсора.
// • Выключенные уведомления (Профиль) отключают только опрос и баннеры. SOS от них не зависит: экран заявки
//   читает статус из API сам, отправка SOS — только явным действием (K6).
// • Внешних push/SMS нет — только пока приложение открыто.
import { router, usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { notifCursorKey, notificationHref, notificationText, notifPrefKey } from '@/core/chat';
import type { AppNotification } from '@/core/types';
import { useSession } from './session';
import { kv } from './storage';
import { T } from '@/ui/theme';

const POLL_MS = 10000;

type Ctx = {
  enabled: boolean;
  setEnabled: (v: boolean) => Promise<void>;
  unread: number;
  unreadMessages: number;
  items: AppNotification[];
  missed: number;                 // пришло, пока приложение было закрыто (с прошлого курсора)
  refresh: () => Promise<void>;
  markAllRead: () => Promise<void>;
};

const C = createContext<Ctx | null>(null);

export function NotifyProvider({ children }: { children: ReactNode }) {
  const S = useSession();
  const owner = useMemo(() => (S.me ? { userId: S.me.id, apiUrl: S.apiUrl } : null), [S.me, S.apiUrl]);
  const [enabled, setEn] = useState(true);
  const [unread, setUnread] = useState(0);
  const [unreadMessages, setUM] = useState(0);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [missed, setMissed] = useState(0);
  const [banner, setBanner] = useState<AppNotification | null>(null);
  const cursor = useRef<number | null>(null);
  const [loaded, setLoaded] = useState(false);   // курсор и настройка прочитаны — только тогда опрашиваем
  const path = usePathname();
  const pathRef = useRef(path);
  useEffect(() => { pathRef.current = path; }, [path]);

  // настройка и курсор — свои у каждой пары «аккаунт + адрес API»
  useEffect(() => {
    cursor.current = null;
    let alive = true;
    (async () => {
      await Promise.resolve(); // сброс — после рендера (новая пара «аккаунт + API»)
      setLoaded(false);
      setItems([]); setUnread(0); setUM(0); setMissed(0); setBanner(null);
      if (!owner) return;
      const en = (await kv.get(notifPrefKey(owner))) !== '0';
      const c = await kv.get(notifCursorKey(owner));
      if (!alive) return;
      cursor.current = c === null ? null : Number(c);
      setEn(en);
      setLoaded(true);
    })();
    return () => { alive = false; };
  }, [owner]);

  const poll = useCallback(async (first = false) => {
    if (!owner || !S.me) return;
    try {
      const after = cursor.current;
      // при запуске — последние события для списка; новые после курсора — для «пропущено» и баннера
      const recent = first || after === null ? await S.api.notifications(undefined, 50) : null;
      const r = after === null ? (recent as NonNullable<typeof recent>) : await S.api.notifications(after, 50);
      setUnread(r.unread); setUM(r.unread_messages);
      if (recent) setItems(recent.items);
      else if (r.items.length) setItems((cur) => [...[...r.items].reverse(), ...cur].slice(0, 100));
      if (after !== null && r.items.length) {
        if (first) setMissed(r.items.filter((n) => !n.read_at).length);
        const fresh = r.items.filter((n) => !n.read_at && !(n.kind === 'message' && pathRef.current === `/chat/${n.data.conversation_id}`));
        if (fresh.length) setBanner(fresh[fresh.length - 1]);
      }
      cursor.current = r.cursor;
      await kv.set(notifCursorKey(owner), String(r.cursor));
    } catch { /* нет связи — попробуем в следующий раз; SOS это не затрагивает */ }
  }, [S.api, S.me, owner]);

  useEffect(() => {
    if (!owner || !enabled || !loaded) return;
    let first = true;
    const tick = () => { poll(first); first = false; };
    tick();
    const t = setInterval(tick, POLL_MS);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') tick(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [owner, enabled, loaded, poll]);

  const value: Ctx = {
    enabled, unread, unreadMessages, items, missed,
    setEnabled: async (v) => {
      if (owner) await kv.set(notifPrefKey(owner), v ? '1' : '0');
      setEn(v);
      if (!v) setBanner(null);
    },
    refresh: () => poll(false),
    markAllRead: async () => {
      if (!cursor.current) return;
      try { const r = await S.api.readNotifications(cursor.current); setUnread(r.unread); setUM(r.unread_messages); setMissed(0); } catch { /* без сети — позже */ }
      setItems((cur) => cur.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
    },
  };
  return (
    <C.Provider value={value}>
      {children}
      {enabled && banner ? <Banner n={banner} role={S.role} onClose={() => setBanner(null)} /> : null}
    </C.Provider>
  );
}

function Banner({ n, role, onClose }: { n: AppNotification; role: 'RIDER' | 'MECHANIC' | null; onClose: () => void }) {
  const ins = useSafeAreaInsets();
  const t = notificationText(n);
  useEffect(() => { const h = setTimeout(onClose, 8000); return () => clearTimeout(h); }, [n, onClose]);
  return (
    <View pointerEvents="box-none" style={[s.wrap, { top: ins.top + 6 }]}>
      <Pressable testID="notif-banner" accessibilityRole="button" style={s.b}
        onPress={() => { onClose(); router.push(notificationHref(n, role) as never); }}>
        <View style={{ flex: 1 }}>
          <Text testID="notif-banner-title" style={s.t} numberOfLines={1}>{t.title}</Text>
          <Text testID="notif-banner-body" style={s.d} numberOfLines={2}>{t.body}</Text>
        </View>
        <Pressable testID="notif-banner-close" accessibilityLabel="Закрыть" hitSlop={12} onPress={onClose}><Text style={s.x}>✕</Text></Pressable>
      </Pressable>
    </View>
  );
}

export function useNotify(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error('NotifyProvider missing');
  return c;
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 10, right: 10, zIndex: 50 },
  b: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: T.surface2, borderColor: T.line2, borderWidth: 1, borderRadius: T.rM, padding: 12 },
  t: { color: T.ink, fontWeight: '700', fontSize: 14 },
  d: { color: T.ink2, fontSize: 13, marginTop: 2 },
  x: { color: T.mute, fontSize: 16, paddingHorizontal: 4 },
});
