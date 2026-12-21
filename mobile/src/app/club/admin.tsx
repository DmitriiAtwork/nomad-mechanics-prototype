// #23 Владелец Бета-клуба: очередь замечаний со статусами, приглашения, участники и отзыв доступа.
// Задачи в GitHub приложение не создаёт: ссылку на созданную вручную задачу владелец вписывает сам.
import * as Crypto from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { REVIEW_STATUSES, threadRoute } from '@/core/club';
import type { ClubInvite, ClubMember, ClubReview, ClubReviewStatus } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { ClubMsg, openThread } from '@/ui/Club';
import { Banner, Btn, Card, Chips, Field, H1, Lead, Mono, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

type Tab = 'queue' | 'invites' | 'members';

function ReviewItem({ r, onSaved }: { r: ClubReview; onSaved: () => void }) {
  const S = useSession();
  const { t } = useT();
  const [status, setStatus] = useState<ClubReviewStatus>(r.status);
  const [note, setNote] = useState(r.note);
  const [issue, setIssue] = useState(r.issue_url ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      await S.api.clubSetStatus(r.id, status, note.trim(), issue.trim() || null, Crypto.randomUUID());
      onSaved();
    } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  };
  const link = threadRoute(r.thread);
  return (
    <Card>
      <View testID={`q-item-${r.message.id}`} style={{ gap: 6 }}>
        <Tag tone="busy">{t(`club.st.${r.status}`)}</Tag>
        <ClubMsg m={{ ...r.message, review: null }} owner={false} compact />
        {link ? <Btn testID={`q-open-${r.message.id}`} kind="secondary" title={t('club.openThread')} onPress={() => openThread(link.root, link.focus ?? undefined)} /> : null}
        <Chips testPrefix={`q-st-${r.message.id}`} items={REVIEW_STATUSES.map((v) => ({ v, t: t(`club.st.${v}`) }))} value={status} onChange={setStatus} />
        <Field label={t('club.note')} testID={`q-note-${r.message.id}`} value={note} onChangeText={setNote} maxLength={500} />
        <Field label={t('club.issue')} testID={`q-issue-${r.message.id}`} value={issue} onChangeText={setIssue} autoCapitalize="none"
          placeholder="https://github.com/…/issues/N" />
        <Mono>{t('club.issueHint')}</Mono>
        {msg ? <Banner>{msg}</Banner> : null}
        <Btn testID={`q-save-${r.message.id}`} title={t('club.saveDecision')} onPress={save} busy={busy} />
      </View>
    </Card>
  );
}

export default function ClubAdmin() {
  const S = useSession();
  const { t, locale } = useT();
  const [tab, setTab] = useState<Tab>('queue');
  const [filter, setFilter] = useState<'all' | ClubReviewStatus>('all');
  const [reviews, setReviews] = useState<ClubReview[]>([]);
  const [invites, setInvites] = useState<ClubInvite[]>([]);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [role, setRole] = useState<ClubInvite['role_hint']>('rider');
  const [ttl, setTtl] = useState('72');
  const [fresh, setFresh] = useState<ClubInvite | null>(null);
  const [ask, setAsk] = useState<ClubMember | null>(null);
  const invKey = useRef(Crypto.randomUUID());
  const [beta, setBeta] = useState(false);
  useEffect(() => { S.api.health().then((h) => setBeta(h.env === 'beta')).catch(() => undefined); }, [S.api]);

  const load = useCallback(async () => {
    try {
      const [r, i, m] = await Promise.all([S.api.clubReviews(filter === 'all' ? undefined : filter), S.api.clubInvites(), S.api.clubMembers()]);
      setReviews(r); setInvites(i); setMembers(m); setErr(null);
    } catch (e) { setErr(S.explain(e)); }
  }, [S, filter]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const create = async () => {
    setErr(null);
    try {
      const inv = await S.api.clubCreateInvite(label.trim(), role, Math.min(720, Math.max(1, Number(ttl) || 72)), invKey.current);
      invKey.current = Crypto.randomUUID();
      setFresh(inv); setLabel('');
      await load();
    } catch (e) { setErr(S.explain(e)); }
  };
  const fmt = (s: string) => new Date(s).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  return (
    <Screen onRefresh={load}>
      <H1>{t('club.admin')}</H1>
      {!beta ? <Lead>{t('club.demoNote')}</Lead> : null}
      {err ? <Banner testID="admin-err">{err}</Banner> : null}
      <Chips testPrefix="admin-tab" items={[{ v: 'queue', t: t('club.queue') }, { v: 'invites', t: t('club.invites') }, { v: 'members', t: t('club.members') }]}
        value={tab} onChange={setTab} />
      {tab === 'queue' ? (
        <>
          <Chips testPrefix="q-filter" items={[{ v: 'all' as const, t: t('club.all') }, ...REVIEW_STATUSES.map((v) => ({ v, t: t(`club.st.${v}`) }))]}
            value={filter} onChange={setFilter} />
          {reviews.length === 0 ? <Text style={{ color: T.mute }} testID="q-empty">{t('club.queueEmpty')}</Text> : null}
          {reviews.map((r) => <ReviewItem key={`${r.id}:${r.updated_at}`} r={r} onSaved={load} />)}
        </>
      ) : null}
      {tab === 'invites' ? (
        <>
          <Card>
            <Field label={t('club.invLabel')} testID="inv-label" value={label} onChangeText={setLabel} maxLength={80} />
            <Text style={{ color: T.ink2 }}>{t('club.invRole')}</Text>
            <Chips testPrefix="inv-role" items={(['rider', 'mechanic', 'any'] as const).map((v) => ({ v, t: t(`club.role.${v}`) }))} value={role} onChange={setRole} />
            <Field label={t('club.ttl')} testID="inv-ttl" value={ttl} onChangeText={setTtl} keyboardType="number-pad" />
            <Btn testID="inv-create" title={t('club.create')} onPress={create} />
          </Card>
          {fresh?.code ? (
            <Card>
              <Text testID="inv-code" selectable style={{ color: T.ink, fontSize: 24, letterSpacing: 3, fontFamily: T.mono }}>{fresh.code}</Text>
              <Mono>{t('club.codeOnce')}</Mono>
            </Card>
          ) : null}
          {invites.map((i) => (
            <Card key={i.id}>
              <View testID={`inv-${i.state}`} style={{ gap: 4 }}>
                <Text style={{ color: T.ink }}>{i.label || '—'} · {t(`club.role.${i.role_hint}`)}</Text>
                <Tag tone={i.state === 'active' ? 'ok' : 'mute'}>{t(`club.inv.${i.state}`)}</Tag>
                <Mono>{i.state === 'used' ? i.used_by_name ?? '' : t('club.until', { t: fmt(i.expires_at) })}</Mono>
                {i.state === 'active' ? (
                  <Btn testID={`inv-revoke-${i.label}`} kind="secondary" title={t('club.revoke')}
                    onPress={async () => { try { await S.api.clubRevokeInvite(i.id, Crypto.randomUUID()); await load(); } catch (e) { setErr(S.explain(e)); } }} />
                ) : null}
              </View>
            </Card>
          ))}
        </>
      ) : null}
      {tab === 'members' ? members.map((m) => (
        <Card key={m.account_id}>
          <View testID={`member-${m.name}`} style={{ gap: 4 }}>
            <Text style={{ color: T.ink }}>{m.name}</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {m.role === 'owner' ? <Tag tone="demo">{t('club.owner')}</Tag> : null}
              {m.badges.map((b) => <Tag key={b}>{b === 'MECHANIC' ? t('p.mechanic') : t('p.rider')}</Tag>)}
              {m.revoked_at ? <Tag tone="red">{t('club.revokedAt')}</Tag> : null}
            </View>
            {m.role !== 'owner' && !m.revoked_at ? (
              ask?.account_id === m.account_id ? (
                <>
                  <Banner>{t('club.revokeAsk', { n: m.name })}</Banner>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Btn testID="member-revoke-yes" title={t('club.revoke')}
                      onPress={async () => { try { await S.api.clubRevokeMember(m.account_id, Crypto.randomUUID()); setAsk(null); await load(); } catch (e) { setErr(S.explain(e)); } }} />
                    <Btn testID="member-revoke-no" kind="secondary" title="✕" onPress={() => setAsk(null)} />
                  </View>
                </>
              ) : <Btn testID={`member-revoke-${m.name}`} kind="secondary" title={t('club.revoke')} onPress={() => setAsk(m)} />
            ) : null}
          </View>
        </Card>
      )) : null}
    </Screen>
  );
}
