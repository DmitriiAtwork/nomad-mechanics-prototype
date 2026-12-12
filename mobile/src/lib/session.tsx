// Сессия: адрес API, токен, аккаунт, активная роль. Восстанавливается после перезапуска приложения;
// статусы заявок после перезапуска всегда читаются с сервера (локально хранятся только токен, роль и черновики).
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { Api, ApiError, NetworkError } from '@/core/api';
import { defaultApiUrl } from '@/core/config';
import { errorText } from '@/core/labels';
import { Outbox } from '@/core/outbox';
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
  const api = useMemo(() => new Api({ baseUrl: apiUrl, token }), [apiUrl, token]);
  const outbox = useMemo(() => new Outbox(kv, uuid), []);

  useEffect(() => {
    (async () => {
      const base = (await kv.get('apiUrl')) || apiUrl;
      setUrl(base);
      const tok = await secure.get('access_token');
      const r = (await kv.get('role')) as Role | null;
      if (tok) {
        try {
          setMe(await new Api({ baseUrl: base, token: tok }).me());
          setToken(tok);
          setRoleState(r);
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) await secure.remove('access_token');
          else { setToken(tok); setRoleState(r); } // нет сети: сессия сохраняется, данные загрузятся позже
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
    setToken(tok);
    setMe(m);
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
