// Мои заявки и запросы (#29): SOS-заявки (все услуги) и запросы стоимости читаются с сервера; неотправленный
// черновик SOS — локально, отправляется только вручную.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text } from 'react-native';

import type { Pending } from '@/core/outbox';
import type { Deal, Sos, SosIn } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, H1, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function RiderHome() {
  const S = useSession();
  const { t, kind, status, problem, locale } = useT();
  const [list, setList] = useState<Sos[] | null>(null);
  const [quotes, setQuotes] = useState<Deal[]>([]);
  const [draft, setDraft] = useState<Pending<SosIn> | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setMsg(null);
    setDraft(await S.outbox.get<SosIn>('sos-new'));
    try {
      const [l, d] = await Promise.all([S.api.mySos(), S.api.deals()]);
      setList(l);
      setQuotes(d.filter((x) => x.type === 'quote' && x.requester_id === S.me?.id));
    } catch (e) { setMsg(S.explain(e)); } finally { setLoading(false); }
  }, [S]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <Screen onRefresh={load} refreshing={loading}>
      <Btn testID="new-sos" title={t('sos.newBtn')} kind="danger" onPress={() => router.push('/rider/new')} />
      {draft && draft.state !== 'sent' && <Banner testID="draft-banner" tone="warn">{t('sos.draft')}</Banner>}
      {msg && <Banner testID="error">{msg}</Banner>}
      <H1>{t('sos.myList')}</H1>
      {list && list.length === 0 && <Lead>{t('sos.none')}</Lead>}
      {list?.map((x) => (
        <Pressable key={x.id} testID={`sos-${x.number}`} onPress={() => router.push({ pathname: '/rider/sos/[id]', params: { id: x.id } })}>
          <Card>
            <Row k={x.number} v={problem(x.problem)} />
            {x.services.map((s) => (
              <Text key={s.id} style={{ color: s.cancelled_at ? T.mute : T.ink2 }}>{kind(s.kind)} · <Tag tone={s.status === 'offers' ? 'busy' : 'mute'}>{status(s.status)}</Tag></Text>
            ))}
            <Mono>{new Date(x.created_at).toLocaleString(locale)}</Mono>
          </Card>
        </Pressable>
      ))}
      {quotes.length > 0 && <H1>{t('q.title')}</H1>}
      {quotes.map((d) => (
        <Pressable key={d.id} testID={`quote-${d.id.slice(0, 8)}`} onPress={() => router.push({ pathname: '/quote/[id]', params: { id: d.quote_request_id as string } })}>
          <Card><Row k={t('q.title')} v={t(`q.status.${d.status}`) === `q.status.${d.status}` ? status(d.status) : t(`q.status.${d.status}`)} /></Card>
        </Pressable>
      ))}
      <Btn testID="rider-emergency" title={t('p.gov')} kind="secondary" onPress={() => router.push('/emergency')} />
    </Screen>
  );
}
