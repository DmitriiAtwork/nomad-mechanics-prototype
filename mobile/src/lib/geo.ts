// Геопозиция устройства (этап 18): только для своей точки на карте и центра поиска на нашем сервере.
// Поставщику маршрутов не передаётся, пока сервер не разрешит (RouteConfig.allow_device_origin) по решению владельца.
import * as Location from 'expo-location';

import type { LngLat } from '@/core/mapdata';

export type GeoResult = { ok: true; pos: LngLat } | { ok: false; reason: 'denied' | 'unavailable' };

export async function locateMe(): Promise<GeoResult> {
  try {
    const p = await Location.requestForegroundPermissionsAsync();
    if (p.status !== 'granted') return { ok: false, reason: 'denied' };
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { ok: true, pos: [pos.coords.longitude, pos.coords.latitude] };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

export const GEO_TEXT = {
  denied: 'Доступ к геопозиции не разрешён — карта и поиск остаются у тестовой точки. Разрешение можно дать в настройках телефона.',
  unavailable: 'Геопозиция сейчас недоступна (нет сигнала или служба выключена). Поиск — от центра карты.',
};
