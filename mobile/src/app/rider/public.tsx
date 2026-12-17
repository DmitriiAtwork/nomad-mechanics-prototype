// A4 · расширенный публичный профиль райдера (#29): скрыт по умолчанию, каждое поле — отдельным переключателем.
// Сохраняется на этом телефоне; публикация на сервере и показ другим — после этапа 21 и модерации P-A.
// Телефон, точная геолокация, VIN и госномер не публикуются никогда.
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text } from 'react-native';

import type { Vehicle } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { kv } from '@/lib/storage';
import { Banner, Btn, Card, Field, Label, Lead, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

type Pub = { consent: boolean; name: boolean; bikes: boolean; countries: boolean; countryList: string };
const EMPTY: Pub = { consent: false, name: false, bikes: false, countries: false, countryList: '' };
const canon = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();

export default function RiderPublic() {
  const S = useSession();
  const { t } = useT();
  const key = useMemo(() => (S.me ? `pubprofile:v1:${encodeURIComponent(canon(S.apiUrl))}:${S.me.id}` : null), [S.me, S.apiUrl]);
  const [p, setP] = useState<Pub>(EMPTY);
  const [veh, setVeh] = useState<Vehicle[]>([]);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    (async () => {
      if (!key) return;
      try { setP({ ...EMPTY, ...JSON.parse((await kv.get(key)) || '{}') }); } catch { /* пусто */ }
      try { setVeh(await S.api.vehicles()); } catch { /* без сети */ }
    })();
  }, [key, S.api]);
  const toggle = (k: keyof Pub, testID: string, label: string) => (
    <Pressable testID={testID} accessibilityRole="switch" accessibilityState={{ checked: !!p[k] }} disabled={k !== 'consent' && !p.consent}
      onPress={() => { setSaved(false); setP({ ...p, [k]: !p[k] }); }} style={{ paddingVertical: 8, opacity: k !== 'consent' && !p.consent ? 0.4 : 1 }}>
      <Text style={{ color: T.ink, fontSize: 15 }}>{p[k] ? '☑' : '☐'}  {label}</Text>
    </Pressable>
  );
  const visible = p.consent && (p.name || p.bikes || p.countries);
  return (
    <Screen>
      <Lead>{t('a4.lead')}</Lead>
      <Card>
        {toggle('consent', 'pub-consent', t('a4.consent'))}
        {toggle('name', 'pub-name', t('a4.fieldName'))}
        {toggle('bikes', 'pub-bikes', t('a4.fieldBikes'))}
        {toggle('countries', 'pub-countries', t('a4.fieldCountries'))}
        {p.consent && p.countries ? <Field testID="pub-country-list" label={t('a4.countries')} value={p.countryList} onChangeText={(v) => setP({ ...p, countryList: v })} /> : null}
      </Card>
      <Card>
        <Label>{t('a4.preview')}</Label>
        {!visible ? <Text testID="pub-preview-hidden" style={{ color: T.mute }}>{t('a4.hidden')}</Text> : (
          <>
            {p.name ? <Text testID="pub-preview-name" style={{ color: T.ink, fontSize: 18, fontWeight: '700' }}>{S.me?.name}</Text> : null}
            {p.bikes ? <Text style={{ color: T.ink2 }}>{veh.map((v) => `${v.make} ${v.model}`).join(', ') || '—'}</Text> : null}
            {p.countries ? <Text style={{ color: T.ink2 }}>{p.countryList || '—'}</Text> : null}
          </>
        )}
      </Card>
      <Text><Tag tone="demo">{t('c.demo')}</Tag></Text>
      <Lead>{t('a4.local')}</Lead>
      {saved && <Banner tone="ok" testID="pub-saved">✓</Banner>}
      <Btn testID="pub-save" title={t('c.save')} onPress={async () => {
        const next = p.consent ? p : EMPTY;   // без согласия поля сбрасываются
        if (key) await kv.set(key, JSON.stringify(next)); setP(next); setSaved(true);
      }} />
    </Screen>
  );
}
