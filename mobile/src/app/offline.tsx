// «Офлайн-карты» (этап 18, #25, B-005): регионы с нашего сервера — размер до загрузки, прогресс, успех/ошибка,
// повтор и удаление. Регион доступен на карте только после полной загрузки и проверки файлов.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { fmtBytes, JOB_ERROR_RU, jobDiagText, needBytes, regionView, type RegionManifest } from '@/core/offline';
import { useMapState } from '@/lib/mapstate';
import { useOffline } from '@/lib/offline';
import { Banner, Btn, Card, Label, Lead, Screen } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function OfflineMaps() {
  const O = useOffline();
  const M = useMapState();
  const { loadCatalog } = O;
  useEffect(() => { loadCatalog(); }, [loadCatalog]);

  // в списке — регионы каталога и уже установленные (даже если каталог сейчас недоступен)
  const ids = new Set([...(O.catalog ?? []).map((m) => m.id), ...O.installed.map((r) => r.id)]);
  const rows = [...ids].map((id) => ({ id, m: O.catalog?.find((x) => x.id === id), r: O.state[id] }));

  return (
    <Screen onRefresh={loadCatalog}>
      <Lead>Скачанный регион показывает карту без сети: улицы и подписи. Поиск, карточки, маршрут и SOS без сети не работают — им нужен сервер.</Lead>
      {O.catalogError ? <Banner testID="offline-catalog-error">{O.catalogError}</Banner> : null}
      {!rows.length && !O.catalogError ? <Lead>{O.catalog ? 'На сервере нет подготовленных регионов.' : 'Загрузка списка…'}</Lead> : null}
      {rows.map(({ id, m, r }) => {
        const view = regionView(r, m);
        const inst = r?.installed;
        const job = r?.job;
        const pct = job && job.total ? Math.floor((job.done / job.total) * 100) : 0;
        return (
          <Card key={id}>
            <View testID={`region-${id}`} style={{ gap: 6 }}>
              <View style={s.row}>
                <Text style={s.name}>{m?.name ?? inst?.name ?? id}</Text>
                {(m?.test ?? inst?.test) ? <Text style={s.test}>ТЕСТ</Text> : null}
              </View>
              <Text style={s.sub}>
                {m ? `Размер: ${fmtBytes(m.total_bytes)} · масштабы ${m.minzoom}–${m.maxzoom}` : `Установлен: ${fmtBytes(inst!.total_bytes)}`}
              </Text>
              {m ? <Text style={s.sub}>{m.attribution}</Text> : null}
              <Text testID={`region-${id}-status`} style={[s.status, view === 'ready' && { color: T.ok }, (view === 'failed' || view === 'ready-failed-update') && { color: T.busy }]}>
                {view === 'available' && 'Не скачан'}
                {view === 'downloading' && `Загрузка… ${pct}% · ${fmtBytes(job!.done)} из ${fmtBytes(job!.total)}`}
                {view === 'failed' && 'Не скачан — загрузка не удалась'}
                {view === 'ready' && `Скачан — доступен без сети (${inst!.version})`}
                {view === 'ready-update' && `Скачан (${inst!.version}) — на сервере новая версия ${m?.version}`}
                {view === 'ready-failed-update' && `Скачан (${inst!.version}); обновление не завершилось — работает прежняя версия`}
              </Text>
              {job?.state === 'downloading' ? (
                <View style={s.bar}><View testID={`region-${id}-bar`} style={[s.fill, { width: `${pct}%` }]} /></View>
              ) : null}
              {job?.state === 'failed' && job.error ? <Banner testID={`region-${id}-error`}>{JOB_ERROR_RU[job.error] ?? JOB_ERROR_RU.unknown}</Banner> : null}
              {job?.state === 'failed' && (jobDiagText(job) || (job.error === 'unknown' && job.detail)) ? (
                <Text testID={`region-${id}-error-detail`} style={s.hint}>{jobDiagText(job) || job.detail}</Text>
              ) : null}
              {m && (view === 'available' || view === 'failed' || view === 'ready-update' || view === 'ready-failed-update') ? (
                <Btn testID={`region-${id}-download`} disabled={!!O.busy}
                  title={view === 'failed' || view === 'ready-failed-update' ? 'Повторить' : view === 'ready-update' ? `Обновить · ${fmtBytes(m.total_bytes)}` : `Скачать · ${fmtBytes(m.total_bytes)}`}
                  onPress={() => O.download(m as RegionManifest)} />
              ) : null}
              {m && view === 'available' ? <Text style={s.hint}>Нужно свободного места: около {fmtBytes(needBytes(m))}.</Text> : null}
              {inst ? <Btn testID={`region-${id}-show`} kind="secondary" title="Показать на карте" onPress={() => {
                M.requestFly([inst.center[0], inst.center[1]], inst.center[2]);
                if (router.canDismiss()) router.dismissAll();
                router.navigate('/map');
              }} /> : null}
              {inst ? <Btn testID={`region-${id}-delete`} kind="secondary" title="Удалить регион" disabled={O.busy === id} onPress={() => O.remove(id)} /> : null}
            </View>
          </Card>
        );
      })}
      <Card>
        <Label>Источник и лицензия</Label>
        <Lead>Данные © участники OpenStreetMap (ODbL), векторные тайлы — Protomaps (PMTiles), шрифты Noto (SIL OFL). Регионы готовятся заранее и раздаются нашим сервером. Дорожная офлайн-навигация и планировщик маршрутов — V1.1.</Lead>
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: T.ink, fontSize: 17, fontWeight: '700', flexShrink: 1 },
  test: { color: T.busy, borderColor: T.busy, borderWidth: 1, borderRadius: T.rS, fontSize: 10, paddingHorizontal: 5, fontWeight: '700' },
  sub: { color: T.ink2, fontSize: 13 },
  status: { color: T.ink, fontSize: 14, fontWeight: '600' },
  hint: { color: T.mute, fontSize: 12 },
  bar: { height: 6, borderRadius: 3, backgroundColor: T.line2, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: T.ink },
});
