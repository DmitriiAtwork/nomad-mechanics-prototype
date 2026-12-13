// Web-рендер карты NOMAD (для проверок в браузере): maplibre-gl 5 с тем же стилем и теми же слоями,
// что и нативная карта. Не замена нативной проверки на телефоне.
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl, { type GeoJSONSource as GLSource, type Map as GLMap } from 'maplibre-gl';
import { createElement, forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

import type { LngLat } from '@/core/mapdata';
import { registerWebProtocols } from './webProtocols';
import { CLUSTER_PAINT, CLUSTER_TEXT_LAYOUT, LINE_LAYOUT, ME_PAINT, PIN_CORE_PAINT, PIN_DOT_PAINT, ROUTE_CASING, ROUTE_END_FILTER, ROUTE_END_PAINT, ROUTE_LINE_FILTER, ROUTE_PAINT, pinPaint, type FC, type NomadMapProps, type NomadMapRef } from './types';

const EMPTY: FC = { type: 'FeatureCollection', features: [] };

export const NomadMap = forwardRef<NomadMapRef, NomadMapProps>(function NomadMap(p, ref) {
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<GLMap | null>(null);
  const ready = useRef(false);
  const latest = useRef(p);
  latest.current = p;

  useImperativeHandle(ref, () => ({
    fitBounds: (b, padding = 60) => map.current?.fitBounds(b as any, { padding: { top: padding + 150, bottom: padding + 230, left: padding, right: padding + 40 }, duration: 600 }),
    flyTo: (center: LngLat, zoom?: number) => map.current?.flyTo({ center, ...(zoom ? { zoom } : {}), duration: 600 }),
  }));

  useEffect(() => {
    if (!el.current) return;
    registerWebProtocols();
    const m = new maplibregl.Map({ container: el.current, style: p.mapStyle as any, center: p.initial.center, zoom: p.initial.zoom, attributionControl: { compact: true } });
    map.current = m;
    (window as any).__nomadMap = m; // для проверок в браузере
    m.on('error', (e: any) => { if (!ready.current && /style|Failed to fetch|NetworkError/i.test(String(e?.error?.message ?? e?.error ?? ''))) latest.current.onStyle('failed'); });
    let handlersBound = false;
    m.on('style.load', () => {
      ready.current = true;
      m.addSource('route', { type: 'geojson', data: latest.current.route as any });
      m.addLayer({ id: 'route-casing', type: 'line', source: 'route', filter: ROUTE_LINE_FILTER as any, paint: ROUTE_CASING as any, layout: LINE_LAYOUT as any });
      m.addLayer({ id: 'route-line', type: 'line', source: 'route', filter: ROUTE_LINE_FILTER as any, paint: ROUTE_PAINT as any, layout: LINE_LAYOUT as any });
      m.addLayer({ id: 'route-ends', type: 'circle', source: 'route', filter: ROUTE_END_FILTER as any, paint: ROUTE_END_PAINT as any });
      m.addSource('mechanics', { type: 'geojson', data: latest.current.markers as any, cluster: true, clusterRadius: 44, clusterMaxZoom: 14 });
      m.addLayer({ id: 'clusters', type: 'circle', source: 'mechanics', filter: ['has', 'point_count'], paint: CLUSTER_PAINT as any });
      if ((m.getStyle() as any).glyphs) m.addLayer({ id: 'cluster-count', type: 'symbol', source: 'mechanics', filter: ['has', 'point_count'], layout: CLUSTER_TEXT_LAYOUT as any, paint: { 'text-color': '#E8E6E1' } });
      m.addLayer({ id: 'pins', type: 'circle', source: 'mechanics', filter: ['!', ['has', 'point_count']], paint: pinPaint(latest.current.selectedId) });
      m.addLayer({ id: 'pins-core', type: 'circle', source: 'mechanics', filter: ['!', ['has', 'point_count']], paint: PIN_CORE_PAINT as any });
      m.addLayer({ id: 'pins-dot', type: 'circle', source: 'mechanics', filter: ['!', ['has', 'point_count']], paint: PIN_DOT_PAINT as any });
      m.addSource('me', { type: 'geojson', data: EMPTY as any });
      m.addLayer({ id: 'me-dot', type: 'circle', source: 'me', paint: ME_PAINT as any });
      if (handlersBound) { latest.current.onStyle('loaded'); sync(); return; }
      handlersBound = true;
      m.on('click', 'clusters', async (e: any) => {
        const f = e.features?.[0]; if (!f) return;
        const z = await (m.getSource('mechanics') as GLSource).getClusterExpansionZoom(f.properties.cluster_id);
        m.easeTo({ center: f.geometry.coordinates, zoom: z + 0.5, duration: 400 });
      });
      m.on('click', 'pins', (e: any) => { const id = e.features?.[0]?.properties?.id; if (id) latest.current.onMarker(String(id)); });
      m.on('click', (e: any) => { if (!m.queryRenderedFeatures(e.point, { layers: ['pins', 'clusters'] }).length) latest.current.onMapPress?.(); });
      for (const l of ['pins', 'clusters']) {
        m.on('mouseenter', l, () => { m.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', l, () => { m.getCanvas().style.cursor = ''; });
      }
      latest.current.onStyle('loaded');
      sync();
    });
    m.on('moveend', () => { const c = m.getCenter(); latest.current.onCamera({ center: [c.lng, c.lat], zoom: m.getZoom() }); });
    return () => { ready.current = false; m.remove(); map.current = null; };
    // карта создаётся один раз; данные синхронизируются отдельным эффектом
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function sync() {
    const m = map.current; if (!m || !ready.current) return;
    const q = latest.current;
    (m.getSource('mechanics') as GLSource | undefined)?.setData(q.markers as any);
    (m.getSource('route') as GLSource | undefined)?.setData(q.route as any);
    (m.getSource('me') as GLSource | undefined)?.setData((q.me ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: q.me } }] } : EMPTY) as any);
    const sel = pinPaint(q.selectedId);
    for (const k of Object.keys(sel)) m.setPaintProperty('pins', k, sel[k]);
  }
  useEffect(sync, [p.markers, p.route, p.me, p.selectedId]);

  // смена источника подложки (онлайн ↔ офлайн-регион): камера сохраняется, свои слои добавляются заново на style.load
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const m = map.current; if (!m) return;
    ready.current = false;
    m.setStyle(p.mapStyle as any, { diff: false });
  }, [p.mapStyle]);

  return createElement('div', { ref: el, 'data-testid': 'nomad-map', style: { position: 'absolute', inset: 0, background: '#0d0e0f' } });
});
