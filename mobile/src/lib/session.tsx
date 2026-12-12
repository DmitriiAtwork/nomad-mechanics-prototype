// Сессия: адрес API, токен, аккаунт, активная роль. Восстанавливается после перезапуска приложения;
// статусы заявок после перезапуска всегда читаются с сервера (локально хранятся только токен, роль и черновики).
// Черновики и неотправленные действия привязаны к паре «аккаунт + адрес API» (Outbox owner, #19 QA r1 P2).
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { Api, ApiError, NetworkError } from '@/core/api';
import { defaultApiUrl } from '@/core/config';
import { errorText } from '@/core/labels';
import { Outbox, sameOwner, type OutboxOwner } from '@/core/outbox';
import type { Me } from '@/core/types';
import { kv, secure } from './storage';

export type Role = 'RIDER' | 'MECHANIC';

type Ctx = {
  ready: boolean;
  apiUrl: string;
  setApiUrl: (u: string) => Promise<void>;
  api: Api;
  me: Me | null;
  role: Role | null;
  setRole: (r: Role) => Promise<void>;
  signIn: (token: string) => Promise<Me>;
  signOut: () => Promise<void>;
  outbox: Outbox;
  online: () => Promise<boolean>;
  explain: (e: unknown) => string;
};

const C = createContext<Ctx | null>(null);
const uuid = () => Crypto.randomUUID();

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [apiUrl, setUrl] = useState(defaultApiUrl(Platform.OS, process.env.EXPO_PUBLIC_API_URL));
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [role, setRoleState] = useState<Role | null>(null);
  // владелец локальных черновиков: id аккаунта и адрес API, в котором он вошёл
  const [owner, setOwner] = useState<OutboxOwner | null>(null);
  const api = useMemo(() => new Api({ baseUrl: apiUrl, token }), [apiUrl, token]);
  // при смене адреса API черновики другого контура не видны (owner.apiUrl ≠ apiUrl → Outbox без владельца)
  const outbox = useMemo(
    () => new Outbox(kv, uuid, owner && sameOwner(owner, { userId: owner.userId, apiUrl }) ? owner : null),
    [owner, apiUrl],
  );

  useEffect(() => {
    (async () => {
      await Outbox.dropLegacy(kv, ['sos-new']); // черновик раунда 1 без владельца — не восстанавливаем
      const base = (await kv.get('apiUrl')) || apiUrl;
      setUrl(base);
      const tok = await secure.get('access_token');
      const r = (await kv.get('role')) as Role | null;
      if (tok) {
        try {
          const m = await new Api({ baseUrl: base, token: tok }).me();
          const o = { userId: m.id, apiUrl: base };
          await kv.set('owner', JSON.stringify(o));
          setMe(m); setOwner(o);
          setToken(tok);
          setRoleState(r);
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) { await secure.remove('access_token'); await kv.remove('owner'); }
          else { // нет сети: сессия сохраняется, данные загрузятся позже; черновики — только этого аккаунта и этого API
            setToken(tok); setRoleState(r);
            try {
              const o = JSON.parse((await kv.get('owner')) || 'null') as OutboxOwner | null;
              if (o && sameOwner(o, { userId: o.userId, apiUrl: base })) setOwner(o);
            } catch { /* повреждённая запись — без владельца */ }
          }
        }
      }
      setReady(true);
    })();
    // только при запуске
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signIn = useCallback(async (tok: string) => {
    await secure.set('access_token', tok);
    const m = await new Api({ baseUrl: apiUrl, token: tok }).me();
    const o = { userId: m.id, apiUrl };
    await kv.set('owner', JSON.stringify(o));
    setToken(tok);
    setMe(m);
    setOwner(o);
    return m;
  }, [apiUrl]);

  const value: Ctx = {
    ready, apiUrl, api, me, role, outbox,
    setApiUrl: async (u) => { await kv.set('apiUrl', u); setUrl(u); },
    setRole: async (r) => { await kv.set('role', r); setRoleState(r); },
    signIn,
    signOut: async () => {
      await secure.remove('access_token');
      await kv.remove('role');
      await kv.remove('owner'); // черновики остаются за своим аккаунтом и вернутся только при его входе
      setOwner(null);
      setToken(null);
      setMe(null);
      setRoleState(null);
    },
    online: async () => (await NetInfo.fetch()).isConnected !== false,
    explain: (e) => (e instanceof NetworkError ? errorText('offline') : e instanceof ApiError ? errorText(e.code) : errorText(undefined)),
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useSession(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error('SessionProvider missing');
  return c;
}
