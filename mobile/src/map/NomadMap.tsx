// Нативная карта NOMAD: MapLibre Native (@maplibre/maplibre-react-native 11) + стиль OpenFreeMap.
// Кластеризация — в источнике GeoJSON; касание кластера приближает, касание маркера открывает объект.
import { Camera, GeoJSONSource, Layer, Map, type CameraRef, type GeoJSONSourceRef } from '@maplibre/maplibre-react-native';
import { forwardRef, useImperativeHandle, useRef } from 'react';

import type { LngLat } from '@/core/mapdata';
import { CLUSTER_PAINT, CLUSTER_TEXT_LAYOUT, LINE_LAYOUT, ME_PAINT, PIN_CORE_PAINT, PIN_DOT_PAINT, ROUTE_CASING, ROUTE_END_FILTER, ROUTE_END_PAINT, ROUTE_LINE_FILTER, ROUTE_PAINT, pinPaint, type NomadMapProps, type NomadMapRef } from './types';

export const NomadMap = forwardRef<NomadMapRef, NomadMapProps>(function NomadMap(p, ref) {
  const cam = useRef<CameraRef>(null);
  const src = useRef<GeoJSONSourceRef>(null);
  useImperativeHandle(ref, () => ({
    fitBounds: (b, padding = 60) => cam.current?.fitBounds([b[0][0], b[0][1], b[1][0], b[1][1]] as any, { padding: { top: padding + 150, bottom: padding + 230, left: padding, right: padding + 40 }, duration: 600 } as any),
    flyTo: (center: LngLat, zoom?: number) => cam.current?.flyTo({ center, ...(zoom ? { zoom } : {}), duration: 600 } as any),
  }));
  const me = p.me ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p.me } }] } : null;
  return (
    <Map style={{ flex: 1 }} mapStyle={p.mapStyle as any} logo={false} compass={false} attribution attributionPosition={{ bottom: 6, left: 6 } as any}
      onPress={() => p.onMapPress?.()}
      onRegionDidChange={(e: any) => { const v = e.nativeEvent; p.onCamera({ center: v.center as LngLat, zoom: v.zoom }); }}
      onDidFinishLoadingStyle={() => p.onStyle('loaded')} onDidFailLoadingMap={() => p.onStyle('failed')}>
      <Camera ref={cam} initialViewState={{ center: p.initial.center, zoom: p.initial.zoom } as any} />
      <GeoJSONSource id="route" data={p.route as any}>
        <Layer id="route-casing" type="line" filter={ROUTE_LINE_FILTER as any} paint={ROUTE_CASING as any} layout={LINE_LAYOUT as any} />
        <Layer id="route-line" type="line" filter={ROUTE_LINE_FILTER as any} paint={ROUTE_PAINT as any} layout={LINE_LAYOUT as any} />
        <Layer id="route-ends" type="circle" filter={ROUTE_END_FILTER as any} paint={ROUTE_END_PAINT as any} />
      </GeoJSONSource>
      <GeoJSONSource ref={src} id="mechanics" data={p.markers as any} cluster clusterRadius={44} clusterMaxZoom={14}
        onPress={async (e: any) => {
          e.stopPropagation?.();
          const f = e.nativeEvent.features?.[0];
          if (!f) return;
          if (f.properties?.cluster) {
            const z = await src.current?.getClusterExpansionZoom(f.properties.cluster_id);
            cam.current?.easeTo({ center: f.geometry.coordinates, zoom: (z ?? 12) + 0.5, duration: 400 } as any);
          } else if (f.properties?.id) p.onMarker(String(f.properties.id));
        }}>
        <Layer id="clusters" type="circle" filter={['has', 'point_count'] as any} paint={CLUSTER_PAINT as any} />
        <Layer id="cluster-count" type="symbol" filter={['has', 'point_count'] as any} layout={CLUSTER_TEXT_LAYOUT as any} paint={{ 'text-color': '#E8E6E1' } as any} />
        <Layer id="pins" type="circle" filter={['!', ['has', 'point_count']] as any} paint={pinPaint(p.selectedId)} />
        <Layer id="pins-core" type="circle" filter={['!', ['has', 'point_count']] as any} paint={PIN_CORE_PAINT as any} />
        <Layer id="pins-dot" type="circle" filter={['!', ['has', 'point_count']] as any} paint={PIN_DOT_PAINT as any} />
      </GeoJSONSource>
      {me ? (
        <GeoJSONSource id="me" data={me as any}>
          <Layer id="me-dot" type="circle" paint={ME_PAINT as any} />
        </GeoJSONSource>
      ) : null}
    </Map>
  );
});
