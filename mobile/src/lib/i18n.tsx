// Язык интерфейса (#29): RU / EN / KZ. Хранится на телефоне; при входе — из профиля (locale), при смене —
// сохраняется в профиле на сервере (PATCH /v1/me), без сети — только на телефоне.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { isLang, tr, type Key, type Lang } from '@/core/i18n';
import type { ServiceKind, ServiceStatus } from '@/core/types';
import { useSession } from './session';
import { kv } from './storage';

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => Promise<void>;
  t: (k: Key | string, p?: Record<string, string | number>) => string;
  status: (s: ServiceStatus | string) => string;
  kind: (k: ServiceKind | string) => string;
  problem: (p: string) => string;
  locale: string;   // для дат и чисел
};

const C = createContext<Ctx | null>(null);
const KEY = 'lang:v1';

export function I18nProvider({ children }: { children: ReactNode }) {
  const S = useSession();
  const [lang, setL] = useState<Lang>('ru');
  useEffect(() => {
    (async () => {
      const saved = await kv.get(KEY);
      if (isLang(saved)) setL(saved);
      else if (S.me && isLang(S.me.locale)) setL(S.me.locale);
    })();
  }, [S.me]);
  const setLang = useCallback(async (l: Lang) => {
    setL(l);
    await kv.set(KEY, l);
    if (S.me) { try { await S.api.updateMe({ locale: l }); } catch { /* без сети — только на телефоне */ } }
  }, [S.api, S.me]);
  const value = useMemo<Ctx>(() => {
    const t = (k: Key | string, p?: Record<string, string | number>) => tr(lang, k, p);
    return {
      lang, setLang, t,
      status: (s) => tr(lang, `status.${s}`),
      kind: (k) => tr(lang, `kind.${k}`),
      problem: (p) => { const s = tr(lang, `problem.${p}`); return s === `problem.${p}` ? p : s; },
      locale: lang === 'en' ? 'en-GB' : lang === 'kk' ? 'kk-KZ' : 'ru-RU',
    };
  }, [lang, setLang]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useT(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error('I18nProvider missing');
  return c;
}
