// Состояние карты и поиска (этап 18, #24) — общее для вкладок «Карта», «Поиск» и карточки исполнителя.
// При переходе в карточку и обратно камера, строка поиска, фильтры и выбранный объект сохраняются (в памяти сессии).
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

import { DEFAULT_ZOOM, TEST_CENTER, type LngLat } from '@/core/mapdata';
import type { RouteOut, SearchHit, ServiceKind } from '@/core/types';
import { useSession } from './session';

export type Camera = { center: LngLat; zoom: number };
export type Filters = { kind: ServiceKind; q: string; radiusKm: number; withPoint: boolean; vehicleId: string | null };
export type ActiveRoute = { mechanicId: string; name: string; route: RouteOut };

type Ctx = {
  camera: Camera; setCamera: (c: Camera) => void;
  filters: Filters; setFilters: (f: Partial<Filters>) => void;
  hits: SearchHit[] | null; searching: boolean; searchError: string | null;
  search: (center?: LngLat) => Promise<void>;
  selectedId: string | null; select: (id: string | null) => void;
  route: ActiveRoute | null; setRoute: (r: ActiveRoute | null) => void;
  myPos: LngLat | null; setMyPos: (p: LngLat | null) => void;
  geoDenied: boolean; setGeoDenied: (v: boolean) => void;
  // «В NOMAD» из карточки: запрос маршрута, который выполнит экран карты после возврата на него
  pendingRoute: { id: string; n: number } | null; requestRoute: (mechanicId: string) => void;
  // «Показать на карте» (офлайн-регион): перелёт камеры при следующем показе карты
  flyRequest: { center: LngLat; zoom: number; n: number } | null; requestFly: (center: LngLat, zoom: number) => void;
};

const C = createContext<Ctx | null>(null);

export function MapStateProvider({ children }: { children: ReactNode }) {
  const S = useSession();
  const [camera, setCameraState] = useState<Camera>({ center: [TEST_CENTER.lon, TEST_CENTER.lat], zoom: DEFAULT_ZOOM });
  const camRef = useRef(camera);
  const [filters, setF] = useState<Filters>({ kind: 'mobile', q: '', radiusKm: 30, withPoint: false, vehicleId: null });
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setErr] = useState<string | null>(null);
  const [selectedId, select] = useState<string | null>(null);
  const [route, setRoute] = useState<ActiveRoute | null>(null);
  const [myPos, setMyPos] = useState<LngLat | null>(null);
  const [geoDenied, setGeoDenied] = useState(false);
  const [pendingRoute, setPending] = useState<{ id: string; n: number } | null>(null);
  const [flyRequest, setFly] = useState<{ center: LngLat; zoom: number; n: number } | null>(null);
  const requestFly = useCallback((center: LngLat, zoom: number) => setFly((o) => ({ center, zoom, n: (o?.n ?? 0) + 1 })), []);
  const requestRoute = useCallback((id: string) => setPending((o) => ({ id, n: (o?.n ?? 0) + 1 })), []);
  const seq = useRef(0);

  const setCamera = useCallback((c: Camera) => { camRef.current = c; setCameraState(c); }, []);
  const setFilters = useCallback((f: Partial<Filters>) => setF((o) => ({ ...o, ...f })), []);

  const search = useCallback(async (center?: LngLat) => {
    const [lon, lat] = center ?? camRef.current.center;
    const my = ++seq.current;
    setSearching(true); setErr(null);
    try {
      const r = await S.api.search({
        lat, lon, radius_km: filters.radiusKm, kind: filters.kind, q: filters.q.trim() || undefined,
        with_point: filters.withPoint || undefined, vehicle_id: filters.vehicleId || undefined,
      });
      if (my === seq.current) setHits(r);
    } catch (e) {
      if (my === seq.current) setErr(S.explain(e));
    } finally {
      if (my === seq.current) setSearching(false);
    }
  }, [S, filters]);

  const v = useMemo<Ctx>(() => ({
    camera, setCamera, filters, setFilters, hits, searching, searchError, search, selectedId, select,
    route, setRoute, myPos, setMyPos, geoDenied, setGeoDenied, pendingRoute, requestRoute, flyRequest, requestFly,
  }), [requestRoute, requestFly, flyRequest, camera, setCamera, filters, setFilters, hits, searching, searchError, search, selectedId, route, myPos, geoDenied, pendingRoute]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

export function useMapState(): Ctx {
  const v = useContext(C);
  if (!v) throw new Error('MapStateProvider is missing');
  return v;
}
