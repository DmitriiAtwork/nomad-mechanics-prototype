// #23 Бета-клуб NOMAD: вход по приглашению, общая лента, отправка со скриншотами. Отдельно от чата сделки.
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, TextInput } from 'react-native';

import { mergeClub, normCode } from '@/core/club';
import type { ClubMessage, ClubState } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { ClubComposer, ClubMsg, openThread } from '@/ui/Club';
import { Banner, Btn, Card, H1, Lead, Mono, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function ClubFeed() {
  const S = useSession();
  const { t } = useT();
  const [club, setClub] = useState<ClubState | null>(null);
  const [msgs, setMsgs] = useState<ClubMessage[]>([]);
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const joinKey = useRef(Crypto.randomUUID());
  const [beta, setBeta] = useState(false);   // #30: на сервере закрытой беты пометка тестового контура не показывается
  useEffect(() => { S.api.health().then((h) => setBeta(h.env === 'beta')).catch(() => undefined); }, [S.api]);
  const last = useRef(0);

  const load = useCallback(async (full = false) => {
    if (!S.me) return;
    try {
      const c = await S.api.club();
      setClub(c); setErr(null);
      if (!c.member) { setMsgs([]); last.current = 0; return; }
      const page = await S.api.clubMessages(full || !last.current ? { limit: 100 } : { after: last.current, limit: 100 });
      if (full || !last.current) setMsgs(mergeClub([], page)); else if (page.length) setMsgs((cur) => mergeClub(cur, page));
      // обновлённые счётчики обсуждений и решения владельца по старым сообщениям — при полной перезагрузке
      if (page.length) last.current = Math.max(last.current, page[page.length - 1].id);
      if (c.last_id > 0 && c.unread > 0) setClub(await S.api.clubRead(c.last_id));
    } catch (e) { setErr(S.explain(e)); }
  }, [S]);

  useFocusEffect(useCallback(() => {
    load(true);
    const h = setInterval(() => load(true), 15000);
    return () => clearInterval(h);
  }, [load]));

  const join = async () => {
    setBusy(true); setErr(null);
    try {
      const c = await S.api.clubJoin(normCode(code), joinKey.current);
      joinKey.current = Crypto.randomUUID();
      setClub(c); setCode(''); setInfo(t('club.joined'));
      await load(true);
    } catch (e) { setErr(S.explain(e)); joinKey.current = Crypto.randomUUID(); } finally { setBusy(false); }
  };

  const toReview = async (m: ClubMessage) => {
    try { await S.api.clubToReview(m.id, `review:${m.id}`); await load(true); } catch (e) { setErr(S.explain(e)); }
  };

  if (!S.me) return <Screen><H1>{t('club.title')}</H1><Banner>{t('p.notSigned')}</Banner></Screen>;
  const owner = club?.role === 'owner';
  return (
    <Screen onRefresh={() => load(true)}>
      <H1>{t('club.title')}</H1>
      <Lead>{t('club.lead')}</Lead>
      {!beta ? <Mono>{t('club.demoNote')}</Mono> : null}
      {err ? <Banner testID="club-err">{err}</Banner> : null}
      {info ? <Banner tone="ok" testID="club-info">{info}</Banner> : null}
      {club && !club.member ? (
        <Card>
          {club.revoked ? <Banner testID="club-revoked">{t('club.revoked')}</Banner> : <Text testID="club-invonly" style={{ color: T.ink2 }}>{t('club.invOnly')}</Text>}
          <TextInput testID="club-code" value={code} onChangeText={(v) => setCode(normCode(v))} autoCapitalize="characters"
            placeholder="NMC-XXXX-XXXX" placeholderTextColor={T.mute} accessibilityLabel={t('club.code')}
            style={{ color: T.ink, borderWidth: 1, borderColor: T.line2, borderRadius: T.rM, padding: 10, fontSize: 18, letterSpacing: 2, marginVertical: 8 }} />
          <Btn testID="club-join" title={t('club.join')} onPress={join} busy={busy} disabled={normCode(code).length < 8} />
        </Card>
      ) : null}
      {club?.member ? (
        <>
          {owner ? <><Tag tone="demo">{t('club.owner')}</Tag><Btn testID="club-admin" kind="secondary" title={t('club.admin')} onPress={() => router.push('/club/admin')} /></> : null}
          <ClubComposer replyTo={null} serverMine={msgs.filter((m) => m.mine)} onSent={(m) => setMsgs((cur) => mergeClub(cur, [m]))} />
          {msgs.length === 0 ? <Text style={{ color: T.mute, marginTop: 12 }} testID="club-empty">{t('club.empty')}</Text> : null}
          {[...msgs].reverse().map((m) => (
            <ClubMsg key={m.id} m={m} owner={owner} onReview={toReview} onOpen={(x) => openThread(x.id)} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}
