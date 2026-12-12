// Райдер: заявки читаются с сервера (после перезапуска тоже), неотправленный черновик — локально.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { KIND_RU, STATUS_RU, problemText } from '@/core/labels';
import type { Pending } from '@/core/outbox';
import type { Sos, SosIn } from '@/core/types';
import { useSession } from '@/lib/session';
import { Banner, Btn, Card, H1, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function RiderHome() {
  const S = useSession();
  const [list, setList] = useState<Sos[] | null>(null);
  const [draft, setDraft] = useState<Pending<SosIn> | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setMsg(null);
    setDraft(await S.outbox.get<SosIn>('sos-new'));
    try { setList(await S.api.mySos()); } catch (e) { setMsg(S.explain(e)); } finally { setLoading(false); }
  }, [S]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <Screen onRefresh={load} refreshing={loading}>
      <Btn testID="new-sos" title="SOS · выездной механик" kind="danger" onPress={() => router.push('/rider/new')} />
      {draft && draft.state !== 'sent' && (
        <Banner testID="draft-banner" tone="warn">Есть НЕ отправленная заявка ({draft.reason === 'offline' ? 'не было связи' : 'ошибка'}). Откройте её и отправьте вручную.</Banner>
      )}
      {msg && <Banner testID="error">{msg}</Banner>}
      <H1>Мои заявки</H1>
      {list && list.length === 0 && <Lead>Заявок пока нет.</Lead>}
      {list?.map((x) => {
        const s = x.services[0];
        return (
          <Pressable key={x.id} testID={`sos-${x.number}`} onPress={() => router.push({ pathname: '/rider/sos/[id]', params: { id: x.id } })}>
            <Card>
              <Row k={x.number} v={<Tag tone={s?.status === 'offers' ? 'busy' : 'mute'}>{s ? STATUS_RU[s.status] : '—'}</Tag>} />
              <Text style={{ color: T.ink2 }}>{s ? KIND_RU[s.kind] : ''} · {problemText(x.problem)}</Text>
              <Mono>{new Date(x.created_at).toLocaleString('ru-RU')}</Mono>
            </Card>
          </Pressable>
        );
      })}
      <Btn title="Сменить роль" kind="secondary" onPress={() => router.replace('/')} />
    </Screen>
  );
}
