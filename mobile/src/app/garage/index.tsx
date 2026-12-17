// Гараж и сервисная история (экраны 33–34, #29) + напоминания A2 (локальные).
// История собирается из заказов NOMAD: подтверждённые/завершённые услуги SOS и запросы стоимости, с заказ-нарядом.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { fmtMoney } from '@/core/labels';
import { dueList, loadReminders, type Reminder } from '@/core/reminders';
import type { Deal, Sos, Vehicle } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { kv } from '@/lib/storage';
import { Banner, Btn, Card, H1, Label, Lead, Mono, Row, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

type HistoryItem = { key: string; title: string; sub: string; wo: string | null; amount: string | null; at: string };
const DONE = ['done', 'confirmed', 'paid'];

export default function Garage() {
  const S = useSession();
  const { t, status, kind, problem, locale } = useT();
  const owner = useMemo(() => (S.me ? { userId: S.me.id, apiUrl: S.apiUrl } : null), [S.me, S.apiUrl]);
  const [veh, setVeh] = useState<Vehicle[] | null>(null);
  const [hist, setHist] = useState<HistoryItem[] | null>(null);
  const [due, setDue] = useState<Reminder[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setMsg(null);
    try {
      const v = await S.api.vehicles();
      setVeh(v);
      setDue(dueList(await loadReminders(kv, owner), v, new Date().toISOString().slice(0, 10)));
      const [sos, deals] = await Promise.all([S.api.mySos(), S.api.deals()]);
      const mine = deals.filter((d) => d.requester_id === S.me?.id);
      const items: HistoryItem[] = [];
      for (const x of sos as Sos[]) {
        for (const s of x.services) {
          if (!DONE.includes(s.status) || !s.assignment?.deal_id) continue;
          let d: Deal | null = null;
          try { d = await S.api.deal(s.assignment.deal_id); } catch { /* без деталей */ }
          const est = d?.estimates?.filter((e) => e.approved_at).pop();
          items.push({ key: s.id, title: `${x.number} · ${kind(s.kind)} · ${status(s.status)}`,
            sub: `${x.vehicle ? `${x.vehicle.make} ${x.vehicle.model} · ` : ''}${problem(x.problem)} · ${s.assignment.executor_name}`,
            wo: d?.work_order?.number ?? null, amount: est ? fmtMoney(est.amount) : null, at: x.created_at });
        }
      }
      for (const d of mine.filter((x) => x.type === 'quote' && DONE.includes(x.status))) {
        let full: Deal | null = null;
        try { full = await S.api.deal(d.id); } catch { /* */ }
        const est = full?.estimates?.filter((e) => e.approved_at).pop();
        items.push({ key: d.id, title: `${t('q.title')} · ${status(d.status)}`, sub: '', wo: full?.work_order?.number ?? null,
          amount: est ? fmtMoney(est.amount) : null, at: full?.events?.[0]?.at ?? '' });
      }
      setHist(items.sort((a, b) => b.at.localeCompare(a.at)));
    } catch (e) { setMsg(S.explain(e)); } finally { setLoading(false); }
  }, [S, owner, kind, status, problem, t]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <Screen onRefresh={load} refreshing={loading}>
      {msg && <Banner testID="garage-error">{msg}</Banner>}
      {due.length > 0 && <Banner testID="garage-due" tone="info">{due.map((r) => t('g.due', { w: r.what })).join('\n')}</Banner>}
      <H1>{t('g.title')}</H1>
      {veh && veh.length === 0 && <Lead>{t('g.empty')}</Lead>}
      {veh?.map((v) => (
        <Pressable key={v.id} testID={`vehicle-${v.model}`} accessibilityRole="button" onPress={() => router.push({ pathname: '/garage/[id]', params: { id: v.id } })}>
          <Card>
            <Text style={{ color: T.ink, fontSize: 16, fontWeight: '600' }}>{v.make} {v.model}</Text>
            <Row k={t('g.year')} v={v.year ? String(v.year) : '—'} />
            <Row k={t('g.mileage')} v={v.mileage_km != null ? v.mileage_km.toLocaleString(locale) : '—'} />
          </Card>
        </Pressable>
      ))}
      <Btn testID="garage-add" title={t('g.add')} onPress={() => router.push({ pathname: '/garage/[id]', params: { id: 'new' } })} />
      <H1>{t('g.history')}</H1>
      <Lead>{t('g.historyNote')}</Lead>
      {hist && hist.length === 0 && <Text testID="history-empty" style={{ color: T.ink2 }}>{t('g.historyEmpty')}</Text>}
      {hist?.map((h) => (
        <Card key={h.key}>
          <Text testID={`history-${h.key}`} style={{ color: T.ink, fontWeight: '600' }}>{h.title}</Text>
          {h.sub ? <Text style={{ color: T.ink2 }}>{h.sub}</Text> : null}
          {h.wo ? <Row k="WO" v={<Mono>{h.wo}</Mono>} /> : null}
          {h.amount ? <Row k={t('est.total')} v={<>{h.amount} <Tag tone="demo">{t('c.demo')}</Tag></>} /> : null}
          {h.at ? <Mono>{new Date(h.at).toLocaleDateString(locale)}</Mono> : null}
        </Card>
      ))}
      <Label>{t('s.reminders')}</Label>
      <Lead>{t('g.remindNote')}</Lead>
    </Screen>
  );
}
