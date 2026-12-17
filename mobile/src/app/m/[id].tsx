// Экраны 05/06: публичная карточка исполнителя (этап 18, #24). Только открытые поля API; отсутствие адреса/точки —
// явным текстом. «Маршрут» (R-ROUTE-2): выбор «В NOMAD» (первым), затем доступные внешние карты — только по явному выбору.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { fmtMoney } from '@/core/labels';
import { externalMaps, fmtDistance, KIND_TITLE, publicPlace, type ExternalMap } from '@/core/mapdata';
import type { MechanicPublic, ServiceKind } from '@/core/types';
import { useMapState } from '@/lib/mapstate';
import { useSession } from '@/lib/session';
import { DemoTag, initials } from '@/ui/Chrome';
import { Icon } from '@/ui/Icon';
import { Banner, Btn, Card, Label, Lead, Row, Screen } from '@/ui/kit';
import { T } from '@/ui/theme';

const CLASS_RU: Record<string, string> = {
  adventure_touring: 'Adventure / туринг-эндуро', dual_sport_enduro: 'Эндуро', naked: 'Нейкед', sport: 'Спорт', cruiser: 'Круизер',
  touring: 'Туринг', scooter: 'Скутер', unknown: 'Не указан',
};
const POWER_RU: Record<string, string> = { ice: 'ДВС', ev: 'Электро', hybrid: 'Гибрид' };

export default function MechanicCard() {
  const S = useSession();
  const M = useMapState();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [m, setM] = useState<MechanicPublic | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [choose, setChoose] = useState(false);
  const hit = M.hits?.find((h) => h.id === id);
  const [cached] = useState(() => hit ?? null); // снимок на момент открытия карточки

  useEffect(() => {
    let alive = true;
    S.api.mechanic(String(id)).then((x) => { if (alive) setM(x); }, (e) => {
      if (!alive) return;
      if (cached) { // нет связи: публичные данные из последнего поиска, с явной пометкой
        setM(cached);
        setErr('Нет связи с сервером — показаны данные из последнего поиска; статус может быть устаревшим.');
      } else setErr(S.explain(e));
    });
    return () => { alive = false; };
  }, [S, id, cached]);

  const place = m ? publicPlace(m) : null;
  // доступность на устройстве: Android — Google Maps по https (приложение или браузер), Apple Maps нет;
  // iOS — Apple Maps всегда, Google Maps — приложение по схеме или веб-версия, если приложения нет
  const ext = place?.point ? externalMaps(place.point, Platform.OS) : [];

  async function openExternal(x: ExternalMap) {
    setChoose(false);
    try {
      if (await Linking.canOpenURL(x.url).catch(() => false)) await Linking.openURL(x.url);
      else await Linking.openURL(x.fallbackUrl ?? x.url);
    } catch { setErr(`Не удалось открыть ${x.title} на этом устройстве.`); }
  }

  if (!m) return <Screen>{err ? <Banner testID="card-error">{err}</Banner> : <Lead>Загрузка…</Lead>}</Screen>;

  return (
    <Screen>
      <View style={s.head} testID="mechanic-card">
        <View style={s.ava}><Text style={s.avaT}>{initials(m.display_name)}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{m.display_name}</Text>
          <Text style={s.sub}>{m.formats.map((f) => KIND_TITLE[f as ServiceKind] ?? f).join(' · ')}{m.verified ? ' · проверен' : ''}</Text>
        </View>
        <DemoTag>ДЕМО</DemoTag>
      </View>
      <View style={s.stats}>
        <Stat v={hit ? fmtDistance(hit.distance_m) : '—'} k="по прямой" />
        <Stat v={`${m.radius_km} км`} k="радиус выезда" />
        <Stat v={m.available ? 'Доступен' : 'Недоступен'} k="статус" tone={m.available ? T.ok : T.mute} />
      </View>
      <Card>
        <Label>Адрес / точка</Label>
        <Text testID="card-place" style={[s.place, !place?.point && { color: T.busy }]}>{place?.text}</Text>
      </Card>
      {m.about ? <Lead>{m.about}</Lead> : null}
      <Card>
        <Row k="Классы" v={m.classes.length ? m.classes.map((c) => CLASS_RU[c] ?? c).join(', ') : 'Все классы'} />
        <Row k="Силовая установка" v={m.powertrains.map((p) => POWER_RU[p] ?? p).join(', ')} />
        <Row k="Стоимость" v={m.price_from ? `от ${fmtMoney(m.price_from)}` : 'не указана'} />
        <Row k="Рейтинг" v={<Text testID="card-rating">{m.rating ? `★ ${m.rating.avg} · ${m.rating.count}` : 'оценок пока нет'}</Text>} />
        {hit ? <Row k="Совместимость" v={hit.compatibility === 'match' ? 'Подходит по данным профиля' : 'Не подтверждена'} /> : null}
      </Card>
      {err ? <Banner testID="card-error">{err}</Banner> : null}
      <Btn testID="route-btn" title="Маршрут" disabled={!place?.point} onPress={() => setChoose(true)} />
      {!place?.point ? <Text style={s.hint}>Маршрут недоступен: исполнитель не опубликовал точку. Можно оформить заявку SOS — исполнитель приедет сам.</Text> : null}
      <Btn testID="card-quote" title="Запросить стоимость" kind="secondary" onPress={() => router.push({ pathname: '/quote/new', params: { mechanic: m.id, name: m.display_name } })} />
      <Btn testID="card-sos" title="SOS · вызвать помощь" kind="danger" onPress={() => router.push('/rider/new')} />
      <Text style={s.hint}>Публичные сведения из профиля исполнителя. Телефон, документы и точный адрес базы не раскрываются.</Text>

      <Modal visible={choose} transparent animationType="fade" onRequestClose={() => setChoose(false)}>
        <Pressable style={s.backdrop} onPress={() => setChoose(false)}>
          <Pressable style={s.sheet} testID="route-chooser" onPress={() => {}}>
            <Text style={s.label}>МАРШРУТ ДО: {m.display_name.toUpperCase()}</Text>
            <Pressable testID="route-nomad" style={[s.opt, s.optMain]} onPress={() => {
              setChoose(false);
              M.requestRoute(m.id);
              if (router.canDismiss()) router.dismissAll(); // назад к вкладкам — без второй копии карты
              router.navigate('/map');
            }}>
              <Icon name="Navigation" color={T.onInk} />
              <View style={{ flex: 1 }}><Text style={[s.optT, { color: T.onInk }]}>В NOMAD</Text>
                <Text style={[s.optS, { color: T.onInk }]}>Линия по дорогам на карте приложения</Text></View>
            </Pressable>
            {ext.map((x) => (
              <Pressable key={x.id} testID={`route-${x.id}`} style={s.opt} onPress={() => openExternal(x)}>
                <Icon name="Globe" />
                <View style={{ flex: 1 }}><Text style={s.optT}>{x.title}</Text><Text style={s.optS}>Передаётся только точка назначения</Text></View>
              </Pressable>
            ))}
            <Pressable testID="route-cancel" style={[s.opt, { justifyContent: 'center' }]} onPress={() => setChoose(false)}><Text style={s.optT}>Отмена</Text></Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function Stat({ v, k, tone }: { v: string; k: string; tone?: string }) {
  return <View style={s.stat}><Text style={[s.statV, tone ? { color: tone } : null]}>{v}</Text><Text style={s.statK}>{k}</Text></View>;
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  ava: { width: 52, height: 52, borderRadius: T.rM, borderWidth: 1, borderColor: T.line2, alignItems: 'center', justifyContent: 'center' },
  avaT: { color: T.ink2, fontWeight: '700' },
  name: { color: T.ink, fontSize: 22, fontWeight: '700' },
  sub: { color: T.ink2, fontSize: 14, marginTop: 2 },
  stats: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: T.line },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 10, gap: 2 },
  statV: { color: T.ink, fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] },
  statK: { color: T.mute, fontSize: 11 },
  place: { color: T.ink, fontSize: 15, lineHeight: 21 },
  hint: { color: T.mute, fontSize: 12, lineHeight: 17 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: T.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, gap: 8, paddingBottom: 28 },
  label: { color: T.mute, fontSize: 11, letterSpacing: 1.2, marginBottom: 4 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, borderRadius: T.rM, borderWidth: 1, borderColor: T.line2 },
  optMain: { backgroundColor: T.ink, borderColor: T.ink },
  optT: { color: T.ink, fontSize: 16, fontWeight: '700' },
  optS: { color: T.mute, fontSize: 12 },
});
