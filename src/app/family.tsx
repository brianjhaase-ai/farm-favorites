import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, View } from 'react-native';
import { getMember, getMyEditors, listRecipes, setMemberName, setMyEditors } from '@/lib/db';
import { EVERYONE } from '@/lib/family';
import { describeImport, importPack, sendPack } from '@/lib/familyIo';
import { inviteFamily } from '@/lib/shareIo';
import { BOX_URL, connect, getFamilyMembers, getSyncKey, setSyncKey, type FamilyMember } from '@/lib/sync';
import { decodeKey, encodeKey } from '@/lib/syncPlan';
import { getSyncStatus, onSyncStatus, runSync, type SyncStatus } from '@/lib/syncRunner';
import { Button, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';

export default function Family() {
  const { T } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [mine, setMine] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [joined, setJoined] = useState<string | null>(null); // the family code word, once connected
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());
  const [people, setPeople] = useState<FamilyMember[]>([]);
  const [editors, setEditors] = useState<string[]>([]);
  useEffect(() => {
    getFamilyMembers().then(setPeople).catch(() => {});
    getMyEditors().then(setEditors).catch(() => {});
  }, [status.state]);
  useEffect(() => onSyncStatus(setStatus), []);
  const toggleEditor = (id: string, on: boolean) => {
    const next = id === EVERYONE ? (on ? [EVERYONE] : []) : on ? [...editors.filter((x) => x !== EVERYONE), id] : editors.filter((x) => x !== id);
    setEditors(next);
    setMyEditors(next).catch((e) => Alert.alert('Something went wrong', (e as Error).message));
  };
  useEffect(() => { getSyncKey().then((k) => setJoined((k && decodeKey(k)?.code) || null)).catch(() => {}); }, []);
  useEffect(() => {
    getMember().then((m) => { setName(m?.name ?? ''); setMine(m?.name ?? null); }).catch(() => {});
  }, []);
  const guard = (id: string, fn: () => Promise<void>) => async () => {
    setBusy(id);
    try { await fn(); } catch (e) { Alert.alert('Something went wrong', (e as Error).message); } finally { setBusy(null); }
  };
  const saveName = guard('name', async () => {
    const me = await setMemberName(name);
    setName(me.name); setMine(me.name);
    Alert.alert('Saved', `Your recipes now say "Posted by ${me.name}".`);
  });
  const send = guard('send', async () => {
    const recipes = await listRecipes();
    const hasPhotos = recipes.some((r) => r.photos.length);
    if (!hasPhotos) { const n = await sendPack(false); Alert.alert('Ready', `${n} recipe${n === 1 ? '' : 's'} in the pack. Send it to your family and ask them to tap "Add recipes from family".`); return; }
    setBusy(null);
    Alert.alert('Send my recipes', 'Include your handwriting photos? They make the pack bigger.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Recipes only', onPress: () => void guard('send', async () => { await sendPack(false); })() },
      { text: 'With photos', onPress: () => void guard('send', async () => { await sendPack(true); })() },
    ]);
  });
  const receive = guard('receive', async () => {
    const r = await importPack();
    if (r) Alert.alert('Added', describeImport(r));
  });


  const invite = guard('invite', () => inviteFamily(mine, joined));
  const join = guard('join', async () => {
    const word = code.trim();
    if (word.length < 6) { Alert.alert('Pick a longer code word', 'Use at least 6 letters or numbers, like "purplebarn". Everyone in the family types the same word.'); return; }
    await connect(encodeKey(BOX_URL, word), true);
    setJoined(word); setCode('');
    await runSync();
  });
  const leave = () => Alert.alert('Disconnect from the shared box?', 'Your recipes stay on this phone. You just stop sharing with the family until you connect again.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Disconnect', style: 'destructive', onPress: () => void setSyncKey(null).then(() => setJoined(null)) },
  ]);

  return (
    <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={[T.h2, { marginBottom: 6 }]}>Shared recipe box</Text>
      {joined ? (
        <>
          <Text style={[T.small, { marginBottom: 12 }]}>Connected. Everyone&apos;s recipes show up here, and yours show up on their phones. Family code word: {joined}</Text>
          {status.message ? <Text style={[T.small, { marginBottom: 10 }]} accessibilityLiveRegion="polite">{status.message}</Text> : null}
          <Button label="Sync now" icon="sync-outline" onPress={() => void runSync()} busy={status.state === 'syncing'} />
          <View style={{ height: 10 }} />
          <Button label="Disconnect" kind="ghost" onPress={leave} />
        </>
      ) : (
        <>
          <Text style={[T.small, { marginBottom: 12 }]}>One code word for the whole family puts everyone&apos;s recipes in one place, on every phone. The first person picks the word; everyone else types the same one.</Text>
          <Field label="Family code word" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder="purplebarn" />
          <Button label="Connect" icon="link-outline" onPress={join} busy={busy === 'join'} disabled={code.trim().length < 6} />
        </>
      )}
      {joined ? (
        <>
          <View style={{ height: 28 }} />
          <Text style={[T.h2, { marginBottom: 6 }]}>Who can edit my recipes</Text>
          <Text style={[T.small, { marginBottom: 12 }]}>Everyone can see every recipe. Choose who may also change yours. Anyone else can still make their own copy. Recipes you post later follow this too.</Text>
          {!mine ? <Text style={[T.small, { marginBottom: 8 }]}>Save your name first.</Text> : (
            <>
              <EditorRow label="Everyone in the family" on={editors.includes(EVERYONE)} onChange={(v) => toggleEditor(EVERYONE, v)} />
              {people.filter((p) => p.name !== mine).map((p) => (
                <EditorRow key={p.id} label={p.name} on={editors.includes(EVERYONE) || editors.includes(p.id)} disabled={editors.includes(EVERYONE)} onChange={(v) => toggleEditor(p.id, v)} />
              ))}
              {!people.some((p) => p.name !== mine) ? <Text style={T.small}>Nobody else has joined yet. When they connect, they will show up here.</Text> : null}
            </>
          )}
        </>
      ) : null}
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>1. Invite family</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Sends a message with the download link. Pick Messages, email, WhatsApp or anything else on your phone.</Text>
      <Button label="Text or email an invite" icon="mail-outline" onPress={invite} busy={busy === 'invite'} />
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>2. Your name</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Your recipes show &quot;Posted by&quot; with this name.</Text>
      <Field label="Your name for the family" value={name} onChangeText={setName} placeholder="Grandma Sue" autoCapitalize="words" maxLength={30} />
      <Button label={mine ? 'Change my name' : 'Save my name'} icon="person-outline" kind="ghost" onPress={saveName} busy={busy === 'name'} disabled={!name.trim() || name.trim() === mine} />
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>3. Swap recipes</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Send your pack in the family group chat. When someone sends theirs, tap Add recipes from family and pick the file. Recipes you mark private are never sent.</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Send my recipes" icon="paper-plane-outline" style={{ flex: 1 }} onPress={send} busy={busy === 'send'} disabled={!mine} />
        <Button label="Add recipes from family" icon="download-outline" kind="ghost" style={{ flex: 1 }} onPress={receive} busy={busy === 'receive'} />
      </View>
      {!mine ? <Text style={[T.small, { marginTop: 8 }]}>Save your name first to send recipes.</Text> : null}
    </ScrollView>
  );
}

function EditorRow({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { C, T } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: 1, borderBottomColor: C.decoration }}>
      <Text style={[T.body, { flex: 1 }]}>{label}</Text>
      <Switch accessibilityLabel={`${label} can edit my recipes`} value={on} disabled={disabled} onValueChange={onChange} trackColor={{ true: C.accent, false: C.border }} thumbColor={C.surface} />
    </View>
  );
}
