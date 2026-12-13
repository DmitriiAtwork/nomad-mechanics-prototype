// Офлайн-регионы (этап 18, #25): каталог с нашего сервера, загрузка, повтор, удаление, состояние после перезапуска.
// Скачивание — только с нашего API (OFFLINE_DIR), не с публичных тайл-серверов.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  completeJob, failJob, hasSpace, OFFLINE_STATE_KEY, progressJob, recoverOnStart, removeRegion, startJob,
  type Installed, type OfflineState, type RegionManifest,
} from '@/core/offline';
import { safeDetail } from '@/core/offlineInstall';
import * as Files from './offlineFiles';
import { useSession } from './session';
import { kv } from './storage';

const apiBase = (u: string) => u.trim().replace(/\/+$/, '');

type Ctx = {
  ready: boolean;
  state: OfflineState;
  catalog: RegionManifest[] | null; catalogError: string | null; loadCatalog: () => Promise<void>;
  busy: string | null;
  download: (m: RegionManifest) => Promise<void>;
  remove: (id: string) => Promise<void>;
  installed: Installed[];
  styleOf: (id: string) => Promise<object | null>;
};

const C = createContext<Ctx | null>(null);

export function OfflineProvider({ children }: { children: ReactNode }) {
  const S = useSession();
  const [state, setState] = useState<OfflineState>({});
  const [ready, setReady] = useState(false);
  const [catalog, setCatalog] = useState<RegionManifest[] | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const ref = useRef(state);
  const styles = useRef(new Map<string, object>());

  const save = useCallback((next: OfflineState) => {
    ref.current = next; setState(next);
    kv.set(OFFLINE_STATE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  // перезапуск: висевшая загрузка → «прервано»; готовый регион — только если его папка действительно на месте
  useEffect(() => {
    (async () => {
      let s: OfflineState = {};
      try { s = JSON.parse((await kv.get(OFFLINE_STATE_KEY)) || '{}'); } catch { s = {}; }
      s = recoverOnStart(s, new Date().toISOString());
      let onDisk: string[] = [];
      try { onDisk = await Files.recoverFiles(); } catch { onDisk = []; }
      for (const [id, r] of Object.entries(s)) if (r.installed && !onDisk.includes(id)) s[id] = { ...r, installed: null };
      save(s);
      setReady(true);
    })();
  }, [save]);

  const loadCatalog = useCallback(async () => {
    setCatalogError(null);
    try {
      const r = await fetch(`${apiBase(S.apiUrl)}/v1/offline/regions`);
      if (!r.ok) throw new Error(String(r.status));
      setCatalog(await r.json());
    } catch {
      setCatalogError('Нет связи с сервером — список регионов недоступен. Скачанные регионы работают без сети.');
    }
  }, [S.apiUrl]);

  const download = useCallback(async (m: RegionManifest) => {
    if (busy) return;
    const now = () => new Date().toISOString();
    const free = await Files.freeBytes();
    let s = startJob(ref.current, m, now());
    if (!hasSpace(free, m)) { save(failJob(s, m.id, 'no_space', now())); return; }
    save(s);
    setBusy(m.id);
    let last = 0;
    try {
      const base = `${apiBase(S.apiUrl)}${m.files_url ?? `/v1/offline/files/${m.id}/`}`;
      await Files.download(m, base, (done) => {
        if (done - last < 256 * 1024 && done < m.total_bytes) return; // не чаще ~256 КБ
        last = done;
        s = progressJob(ref.current, m.id, done); ref.current = s; setState(s);
      });
      styles.current.delete(m.id);
      save(completeJob(ref.current, m, now()));
    } catch (e) {
      await Files.discardPartial(m.id).catch(() => {});
      // неизвестная ошибка — не «сеть»: показываем шаг и короткую причину (без адресов и токенов)
      save(e instanceof Files.OfflineError
        ? failJob(ref.current, m.id, e.code, now(), { stage: e.stage, file: e.file, detail: e.detail })
        : failJob(ref.current, m.id, 'unknown', now(), { detail: safeDetail(e) }));
    } finally { setBusy(null); }
  }, [busy, S.apiUrl, save]);

  const remove = useCallback(async (id: string) => {
    await Files.remove(id).catch(() => {});
    styles.current.delete(id);
    save(removeRegion(ref.current, id));
  }, [save]);

  const styleOf = useCallback(async (id: string) => {
    if (styles.current.has(id)) return styles.current.get(id)!;
    try { const st = await Files.styleFor(id); styles.current.set(id, st); return st; } catch { return null; }
  }, []);

  const installed = useMemo(() => Object.values(state).map((r) => r.installed).filter(Boolean) as Installed[], [state]);
  const v = useMemo<Ctx>(() => ({ ready, state, catalog, catalogError, loadCatalog, busy, download, remove, installed, styleOf }),
    [ready, state, catalog, catalogError, loadCatalog, busy, download, remove, installed, styleOf]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

export function useOffline(): Ctx {
  const v = useContext(C);
  if (!v) throw new Error('OfflineProvider is missing');
  return v;
}
