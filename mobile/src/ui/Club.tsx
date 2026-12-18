// #23 Бета-клуб: сообщение, скриншот (только с токеном участника), поле отправки с неотправленным.
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError, type Api } from '@/core/api';
import { errorText } from '@/core/labels';
import { CLUB_MAX_BYTES, CLUB_MAX_FILES, ClubOutbox, sendClub, type ClubAttachment, type ClubPending } from '@/core/club';
import type { ClubFile, ClubMessage } from '@/core/types';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { kv } from '@/lib/storage';
import { Btn, Tag } from '@/ui/kit';
import { T } from '@/ui/theme';

/** Скриншот запрашивается с токеном (прямой адрес без доступа сервер не отдаёт) и показывается как data URI. */
async function loadImage(api: Api, url: string): Promise<string> {
  const r = await globalThis.fetch(api.baseUrl + url, { headers: api.token ? { Authorization: `Bearer ${api.token}` } : {} });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const blob = await r.blob();
  return await new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}

export function ClubImage({ file, testID }: { file: ClubFile; testID?: string }) {
  const S = useSession();
  const { t } = useT();
  const [src, setSrc] = useState<string | null>(null);
  const [fail, setFail] = useState(false);
  const [big, setBig] = useState(false);
  useEffect(() => {
    let live = true;
    loadImage(S.api, file.url).then((d) => { if (live) setSrc(d); }).catch(() => { if (live) setFail(true); });
    return () => { live = false; };
  }, [S.api, file.url]);
  if (fail) return <Text testID={testID ? `${testID}-fail` : undefined} style={st.fail}>{t('club.imgFail')}</Text>;
  return (
    <>
      <Pressable testID={testID} onPress={() => src && setBig(true)} accessibilityLabel={t('club.attach')}>
        {src ? <Image source={{ uri: src }} style={st.thumb} testID={testID ? `${testID}-loaded` : undefined} />
          : <View style={[st.thumb, st.thumbWait]} />}
      </Pressable>
      <Modal visible={big} transparent animationType="fade" onRequestClose={() => setBig(false)}>
        <Pressable style={st.full} onPress={() => setBig(false)} testID="club-image-close">
          {src ? <Image source={{ uri: src }} style={st.fullImg} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
    </>
  );
}

export function ClubMsg({ m, owner, onReview, onOpen, compact, focused }: {
  m: ClubMessage; owner: boolean; onReview?: (m: ClubMessage) => void; onOpen?: (m: ClubMessage) => void; compact?: boolean; focused?: boolean;
}) {
  const { t, locale } = useT();
  const decision = m.kind === 'decision';
  return (
    <View testID={`club-msg-${m.id}`} style={[st.msg, decision && st.decision, m.mine && !decision && st.mine, focused && st.focused]}>
      <View style={st.head}>
        <Text style={st.author}>{decision ? t('club.decision') : m.author_name}</Text>
        {!decision && m.author_badges.map((b) => (
          <Tag key={b} tone={b === 'OWNER' ? 'demo' : 'mute'}>{b === 'OWNER' ? t('club.owner') : b === 'MECHANIC' ? t('p.mechanic') : t('p.rider')}</Tag>
        ))}
        <Text style={st.time}>{new Date(m.created_at).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</Text>
      </View>
      {m.text ? <Text style={st.text} testID={`club-text-${m.id}`}>{decision ? m.text.replace(/^Решение владельца:\s*/, '') : m.text}</Text> : null}
      {m.attachments.length ? (
        <View style={st.files}>
          {m.attachments.map((f, i) => <ClubImage key={f.id} file={f} testID={`club-img-${m.id}-${i}`} />)}
        </View>
      ) : null}
      {m.review && !decision ? (
        <View style={st.row}><Tag tone="busy">{t('club.inQueue', { s: t(`club.st.${m.review.status}`) })}</Tag></View>
      ) : null}
      {!compact && (onOpen || (owner && onReview && !decision && !m.review)) ? (
        <View style={st.actions}>
          {onOpen ? <Btn testID={`club-open-${m.id}`} kind="secondary" title={m.replies ? t('club.replies', { n: m.replies }) : t('club.openThread')} onPress={() => onOpen(m)} /> : null}
          {owner && onReview && !decision && !m.review ? <Btn testID={`club-review-${m.id}`} kind="secondary" title={t('club.toReview')} onPress={() => onReview(m)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const fetchBlob = async (uri: string) => (await globalThis.fetch(uri)).blob();

/** Поле отправки и черновики этой ленты (replyTo=null) или обсуждения. Отправка — только по нажатию. */
export function ClubComposer({ replyTo, onSent, serverMine }: { replyTo: number | null; onSent: (m: ClubMessage) => void; serverMine: ClubMessage[] }) {
  const S = useSession();
  const { t } = useT();
  const box = useMemo(() => new ClubOutbox(kv, S.me ? { userId: S.me.id, apiUrl: S.apiUrl } : null), [S.me, S.apiUrl]);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<ClubAttachment[]>([]);
  const [pending, setPending] = useState<ClubPending[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const mine = useCallback((l: ClubPending[]) => l.filter((p) => p.reply_to === replyTo), [replyTo]);

  useEffect(() => { box.recover().then((l) => setPending(mine(l))); }, [box, mine]);
  // сервер уже принял (ответ потерян) — снять черновик по данным сервера, без повторной отправки
  useEffect(() => {
    if (!serverMine.length) return;
    box.dropAccepted(serverMine).then((changed) => { if (changed) box.list().then((l) => setPending(mine(l))); });
  }, [box, serverMine, mine]);

  const pick = async () => {
    setMsg(null);
    if (files.length >= CLUB_MAX_FILES) { setMsg(t('club.maxFiles')); return; }
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: CLUB_MAX_FILES - files.length, quality: 1,
    });
    if (r.canceled) return;
    const add: ClubAttachment[] = [];
    for (const a of r.assets) {
      const mime = (a.mimeType || (a.uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg')).toLowerCase();
      if (mime !== 'image/png' && mime !== 'image/jpeg') { setMsg(errorText('unsupported_file')); continue; }
      if (a.fileSize && a.fileSize > CLUB_MAX_BYTES) { setMsg(t('club.tooBig')); continue; }
      add.push({ uri: a.uri, mime, name: a.fileName || 'screenshot', bytes: a.fileSize ?? undefined });
    }
    setFiles((cur) => [...cur, ...add].slice(0, CLUB_MAX_FILES));
  };

  const run = async (p: Pick<ClubPending, 'client_msg_id' | 'text' | 'reply_to' | 'files'>) => {
    setMsg(null);
    const upd = (x: ClubPending) => setPending((cur) => [...cur.filter((y) => y.client_msg_id !== x.client_msg_id), x]);
    const r = await sendClub(S.api, box, p, fetchBlob, upd);
    if (r.ok) {
      setPending((cur) => cur.filter((y) => y.client_msg_id !== p.client_msg_id));
      onSent(r.message);
    } else if (r.error instanceof ApiError && (r.error.code === 'club_access_revoked' || r.error.code === 'club_access_denied')) {
      setMsg(errorText(r.error.code));
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body && !files.length) return;
    const p = { client_msg_id: Crypto.randomUUID(), text: body, reply_to: replyTo, files };
    setText(''); setFiles([]);
    await run(p);
  };

  const discard = async (cid: string) => { await box.drop(cid); setPending((cur) => cur.filter((y) => y.client_msg_id !== cid)); };

  return (
    <View style={st.composer}>
      {pending.map((p) => (
        <View key={p.client_msg_id} style={st.pending} testID={`club-unsent-${p.state}`}>
          <Text style={st.pendingHead}>{p.state === 'sending' ? t('club.sending') : t('club.unsent')}</Text>
          {p.text ? <Text style={st.text}>{p.text}</Text> : null}
          {p.files.length ? <Text style={st.sub}>{t('club.attach')}: {p.files.length}</Text> : null}
          {p.state === 'failed' ? (
            <>
              <Text style={st.sub} testID="club-unsent-what">
                {p.step?.kind === 'upload'
                  ? t('club.unsentUpload', { i: p.step.index, n: p.files.length, u: p.files.filter((f) => f.file_id).length })
                  : p.files.length ? t('club.unsentMsg', { u: p.files.filter((f) => f.file_id).length, n: p.files.length }) : t('club.unsentText')}
              </Text>
              <Text style={st.sub}>{p.reason ? errorText(p.reason === 'timeout' || p.reason === 'interrupted' ? 'offline' : p.reason) : ''}</Text>
              <Text style={st.sub}>{t('club.retryHint')}</Text>
              <View style={st.actions}>
                <Btn testID="club-retry" title={t('club.retry')} onPress={() => run(p)} />
                <Btn testID="club-discard" kind="secondary" title={t('club.discard')} onPress={() => discard(p.client_msg_id)} />
              </View>
            </>
          ) : null}
        </View>
      ))}
      {files.length ? (
        <View style={st.files}>
          {files.map((f, i) => (
            <View key={`${f.uri}-${i}`} style={st.pick}>
              <Image source={{ uri: f.uri }} style={st.thumb} testID={`club-att-${i}`} />
              <Pressable testID={`club-att-remove-${i}`} onPress={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>
                <Text style={st.remove}>{t('club.remove')}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {msg ? <Text style={st.err} testID="club-composer-msg">{msg}</Text> : null}
      <TextInput testID="club-input" style={st.input} multiline maxLength={2000} value={text} onChangeText={setText}
        placeholder={replyTo ? t('club.reply') : t('club.write')} placeholderTextColor={T.mute} />
      <View style={st.actions}>
        <Btn testID="club-attach" kind="secondary" title={`+ ${t('club.attach')}`} onPress={pick} />
        <Btn testID="club-send" title={t('club.send')} onPress={send} disabled={!text.trim() && !files.length} />
      </View>
    </View>
  );
}

export const openThread = (id: number, focus?: number) =>
  router.push({ pathname: '/club/thread/[id]', params: focus ? { id: String(id), focus: String(focus) } : { id: String(id) } });

const st = StyleSheet.create({
  msg: { backgroundColor: T.surface, borderRadius: T.rM, borderWidth: 1, borderColor: T.line, padding: 12, marginBottom: 10, gap: 6 },
  mine: { borderColor: T.line2 },
  focused: { borderColor: T.ink, borderWidth: 2 },
  decision: { backgroundColor: T.surface2, borderColor: T.busy },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  author: { color: T.ink, fontWeight: '600', fontSize: 14 },
  time: { color: T.mute, fontSize: 12, marginLeft: 'auto' },
  text: { color: T.ink2, fontSize: 15, lineHeight: 21 },
  sub: { color: T.mute, fontSize: 13, lineHeight: 18 },
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 96, height: 96, borderRadius: T.rS, backgroundColor: T.surface2 },
  thumbWait: { borderWidth: 1, borderColor: T.line },
  full: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center' },
  fullImg: { width: '100%', height: '80%' },
  fail: { color: T.busy, fontSize: 13 },
  row: { flexDirection: 'row' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  composer: { gap: 8, marginTop: 6 },
  pending: { borderWidth: 1, borderColor: T.red, borderRadius: T.rM, padding: 10, gap: 4 },
  pendingHead: { color: T.red, fontWeight: '700', fontSize: 13, letterSpacing: 0.5 },
  pick: { alignItems: 'center', gap: 2 },
  remove: { color: T.mute, fontSize: 12, textDecorationLine: 'underline' },
  err: { color: T.busy, fontSize: 13 },
  input: { minHeight: 64, color: T.ink, backgroundColor: T.surface, borderWidth: 1, borderColor: T.line2, borderRadius: T.rM, padding: 10, fontSize: 15, textAlignVertical: 'top' },
});
