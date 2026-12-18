// #23 Обсуждение в Бета-клубе: исходное сообщение, ответы и решения владельца. Ответ на ответ — в то же обсуждение.
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { mergeClub } from '@/core/club';
import type { ClubMessage, ClubState } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { ClubComposer, ClubMsg } from '@/ui/Club';
import { Banner, H1, Screen } from '@/ui/kit';

export default function ClubThread() {
  const { id, focus } = useLocalSearchParams<{ id: string; focus?: string }>();
  const S = useSession();
  const { t } = useT();
  const [msgs, setMsgs] = useState<ClubMessage[]>([]);
  const [club, setClub] = useState<ClubState | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, page] = await Promise.all([S.api.club(), S.api.clubMessages({ thread: Number(id), limit: 200 })]);
      setClub(c); setMsgs(mergeClub([], page)); setErr(null);
    } catch (e) { setErr(S.explain(e)); setMsgs([]); }
  }, [S, id]);

  useFocusEffect(useCallback(() => {
    load();
    const h = setInterval(load, 10000);
    return () => clearInterval(h);
  }, [load]));

  const toReview = async (m: ClubMessage) => {
    try { await S.api.clubToReview(m.id, `review:${m.id}`); await load(); } catch (e) { setErr(S.explain(e)); }
  };
  const owner = club?.role === 'owner';
  const root = msgs[0]?.id ?? Number(id);
  return (
    <Screen onRefresh={load}>
      <H1>{t('club.thread')}</H1>
      {err ? <Banner testID="thread-err">{err}</Banner> : null}
      {msgs.map((m) => (
        <ClubMsg key={m.id} m={m} owner={owner} onReview={toReview} focused={!!focus && Number(focus) === m.id} />
      ))}
      {club?.member && msgs.length ? (
        <ClubComposer replyTo={root} serverMine={msgs.filter((m) => m.mine)} onSent={(m) => setMsgs((cur) => mergeClub(cur, [m]))} />
      ) : null}
    </Screen>
  );
}
