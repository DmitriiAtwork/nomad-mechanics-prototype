// Вход (тестовый контур этапа 16) и выбор роли. Адрес API настраивается здесь же — для телефона в локальной сети.
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Api } from '@/core/api';
import { normalizeApiUrl } from '@/core/config';
import { useSession, type Role } from '@/lib/session';
import { Banner, Btn, Card, Field, H1, Lead, Mono, Screen, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

export default function Index() {
  const S = useSession();
  const [urlEdit, setUrl] = useState<string | null>(null);
  const url = urlEdit ?? S.apiUrl; // пока пользователь не правит адрес — показываем сохранённый
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [testCode, setTestCode] = useState<string | null>(null);
  // #30: в закрытой бете (APP_ENV=beta) кода в ответе нет — его выдаёт владелец лично; поле ввода показывается всегда
  const [requested, setRequested] = useState(false);
  const [env, setEnv] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<string | null>(null);

  if (!S.ready) return <View style={{ flex: 1, backgroundColor: T.bg, justifyContent: 'center' }}><ActivityIndicator color={T.ink} /></View>;

  const go = (r: Role) => S.setRole(r).then(() => router.replace(r === 'RIDER' ? '/map' : '/mechanic'));

  if (S.me) {
    const isMech = S.me.roles.includes('MECHANIC');
    return (
      <Screen>
        <H1>{S.me.name || S.me.phone}</H1>
        <Lead>Один аккаунт, роль выбирается здесь. Права проверяет сервер.</Lead>
        <Btn testID="role-rider" title="Райдер" onPress={() => go('RIDER')} />
        <Btn testID="role-mechanic" title="Механик" kind="secondary" disabled={!isMech} onPress={() => go('MECHANIC')} />
        {!isMech && <Banner tone="info">Роль механика появится после одобрения верификации.</Banner>}
        <Btn testID="open-emergency" title="Экстренные службы · 112" kind="secondary" onPress={() => router.push('/emergency')} />
        <Btn title="Выйти" kind="secondary" onPress={() => S.signOut()} />
      </Screen>
    );
  }

  async function saveUrl() {
    const v = normalizeApiUrl(url);
    if (!v) { setMsg('Адрес вида http://192.168.1.20:8000'); return; }
    await S.setApiUrl(v);
    setMsg(null);
    try {
      const h = await new Api({ baseUrl: v, timeoutMs: 5000 }).health();
      setEnv(h.env ?? null);
      setHealth(`API доступен · БД ${h.db.replace('PostgreSQL ', 'PG ')} · PostGIS ${h.postgis} · миграция ${h.migration}`);
    } catch (e) { setHealth(null); setMsg(S.explain(e)); }
  }

  async function request() {
    setBusy(true); setMsg(null);
    try {
      const r = await S.api.requestCode(phone.trim());
      setTestCode(r.test_code);
      setRequested(true);
      if (r.test_code) setCode(r.test_code);
    } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }

  async function verify() {
    setBusy(true); setMsg(null);
    try {
      const t = await S.api.verify(phone.trim(), code.trim());
      await S.signIn(t.access_token);
    } catch (e) { setMsg(S.explain(e)); } finally { setBusy(false); }
  }

  return (
    <Screen>
      <H1>Вход</H1>
      <Card>
        <Field testID="api-url" label="Адрес тестового API" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Btn testID="api-save" title="Проверить и сохранить" kind="secondary" onPress={saveUrl} />
        {health && <Mono>{health}</Mono>}
      </Card>
      <Field testID="phone" label="Телефон" value={phone} onChangeText={(v) => { setPhone(v); setRequested(false); setTestCode(null); setCode(""); }} placeholder="+447700900001" keyboardType="phone-pad" autoCapitalize="none" />
      {!requested && <Btn testID="request-code" title="Получить код" busy={busy} disabled={!phone.trim()} onPress={request} />}
      {requested && (
        <>
          {testCode ? (
            <Banner tone="warn"><Text>
              <Tag tone="demo">ТЕСТОВЫЙ КОНТУР</Tag>{'  '}SMS не отправлялось: сервер этапа 16 вернул код в ответе ({testCode}). В рабочей версии код придёт по SMS.
            </Text></Banner>
          ) : (
            <Banner tone="warn" testID="beta-code-hint"><Text>
              <Tag tone="demo">ЗАКРЫТАЯ БЕТА</Tag>{'  '}SMS не отправляется. Введите одноразовый код, который вам лично передал владелец бета-теста.
              Если кода нет или он истёк — попросите новый.
            </Text></Banner>
          )}
          <Field testID="code" label="Код" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
          <Btn testID="verify" title="Войти" busy={busy} disabled={code.length !== 6} onPress={verify} />
        </>
      )}
      {msg && <Banner testID="error">{msg}</Banner>}
      <Btn testID="open-emergency" title="Экстренные службы · 112 (без входа)" kind="secondary" onPress={() => router.push('/emergency')} />
      {env !== 'beta' && <Lead>Тестовые аккаунты сервера (python -m app.seed): райдер +447700900001, механик +447700900011. Номера вымышленные.</Lead>}
    </Screen>
  );
}
