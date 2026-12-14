import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, Switch, View } from 'react-native';
import { adoptMember, claimRecipes, getMember, getMeta, getMyEditors, listRecipes, setMemberName, setMyEditors, unclaimedRecipes } from '@/lib/db';
import type { Recipe } from '@/lib/types';
import { EVERYONE } from '@/lib/family';
import { describeImport, importPack, sendPack } from '@/lib/familyIo';
import { inviteFamily } from '@/lib/shareIo';
import { connectWithWord, createBox, getFamilyMembers, getSyncKey, makeCode, normalizeCode, setSyncKey, type FamilyMember } from '@/lib/sync';
import { decodeKey } from '@/lib/syncPlan';
import { getSyncStatus, onSyncStatus, runSync, type SyncStatus } from '@/lib/syncRunner';
import { Button, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';

export default function Family() {
  const { C, T } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [mine, setMine] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [joined, setJoined] = useState<string | null>(null); // the family code word, once connected
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [unclaimed, setUnclaimed] = useState<Recipe[]>([]);
  const [people, setPeople] = useState<FamilyMember[]>([]);
  const [editors, setEditors] = useState<string[]>([]);
  const [myId, setMyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const editQueue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    getFamilyMembers().then(setPeople).catch(() => {});
    unclaimedRecipes().then(setUnclaimed).catch(() => {});
    getMeta('sync_last').then((v) => setLastSync(v ? Number(v) : null)).catch(() => {});
    getMyEditors().then(setEditors).catch(() => {});
  }, [status.state]);
  useEffect(() => onSyncStatus(setStatus), []);
  const toggleEditor = (id: string, on: boolean) => {
    const next = id === EVERYONE ? (on ? [EVERYONE] : []) : on ? [...editors.filter((x) => x !== EVERYONE), id] : editors.filter((x) => x !== id);
    setEditors(next);
    // One change at a time, in order, so two quick taps can never save out of order.
    setSaving(true);
    const job = editQueue.current.then(() => setMyEditors(next)).catch((e) => Alert.alert('Something went wrong', (e as Error).message));
    editQueue.current = job;
    void job.then(() => { if (editQueue.current === job) setSaving(false); });
  };
  useEffect(() => { getSyncKey().then((k) => setJoined((k && decodeKey(k)?.code) || null)).catch(() => {}); }, []);
  useEffect(() => {
    getMember().then((m) => { setName(m?.name ?? ''); setMine(m?.name ?? null); setMyId(m?.id ?? null); }).catch(() => {});
  }, []);
  const guard = (id: string, fn: () => Promise<void>) => async () => {
    setBusy(id);
    try { await fn(); } catch (e) { Alert.alert('Something went wrong', (e as Error).message); } finally { setBusy(null); }
  };
  const saveName = guard('name', async () => {
    const me = await setMemberName(name);
    setName(me.name); setMine(me.name); setMyId(me.id);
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
    if (normalizeCode(code).length < 6 && code.trim().length < 6) { Alert.alert('Pick a longer code word', 'Use at least 6 letters or numbers, like "purplebarn". Everyone in the family types the same word.'); return; }
    const used = await connectWithWord(code);
    setJoined(used); setCode('');
    await runSync();
  });
  const create = guard('create', async () => {
    const used = await createBox(code);
    setJoined(used); setCode(''); setCreating(false);
    Alert.alert('Your family box is ready', `The family code is "${used}". Write it down, then share it with your family so they can join. Use "Text or email an invite" below.`);
    await runSync();
  });
  const thatsMe = (p: FamilyMember) => Alert.alert(`Are you ${p.name}?`, `This phone will post as ${p.name}, the same person as on your other phone. Use this only for yourself.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: `Yes, I am ${p.name}`, onPress: () => void guard('adopt', async () => { const me = await adoptMember(p.id, p.name); setName(me.name); setMine(me.name); setMyId(me.id); setEditors(await getMyEditors()); })() },
  ]);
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
          {lastSync ? <Text style={[T.small, { marginBottom: 6 }]}>Last synced {new Date(lastSync).toLocaleString()}.</Text> : null}
          {status.message ? <Text style={[T.small, { marginBottom: 10 }]} accessibilityLiveRegion="polite">{status.message}</Text> : null}
          <Button label="Sync now" icon="sync-outline" onPress={() => void runSync()} busy={status.state === 'syncing'} />
          <View style={{ height: 10 }} />
          <Button label="Disconnect" kind="ghost" onPress={leave} />
        </>
      ) : (
        <>
          <Text style={[T.small, { marginBottom: 12 }]}>{creating ? 'Starting a new family box. Pick a code (8 or more letters or numbers) or let the app make one, write it down, and give it to your family.' : 'Someone in your family already started the box? Type the family code they gave you.'}</Text>
          <Field label="Family code word" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} placeholder={creating ? 'k7m2p-9xq4r' : 'the code your family gave you'} />
          {creating ? (
            <>
              <Button label="Make me a code" icon="sparkles-outline" kind="ghost" onPress={() => setCode(makeCode())} />
              <View style={{ height: 10 }} />
              <Button label="Start our family box" icon="home-outline" onPress={create} busy={busy === 'create'} disabled={normalizeCode(code).length < 8} />
              <View style={{ height: 10 }} />
              <Button label="Back: I have a code already" kind="ghost" onPress={() => { setCreating(false); setCode(''); }} />
            </>
          ) : (
            <>
              <Button label="Join the family" icon="link-outline" onPress={join} busy={busy === 'join'} disabled={code.trim().length < 6} />
              <View style={{ height: 10 }} />
              <Button label="We have no code yet: start the family box" kind="ghost" onPress={() => { setCreating(true); setCode(''); }} />
            </>
          )}
        </>
      )}
      {joined ? (
        <>
          <View style={{ height: 28 }} />
          <Text style={[T.h2, { marginBottom: 6 }]}>Who can edit my recipes</Text>
          <Text style={[T.small, { marginBottom: 12 }]}>Everyone can see every recipe. Choose who may also change yours. Anyone else can still make their own copy. Recipes you post later follow this too.</Text>
          {!mine ? <Text style={[T.small, { marginBottom: 8 }]}>Save your name first.</Text> : (
            <>
              <EditorRow label="Everyone in the family" on={editors.includes(EVERYONE)} disabled={saving} onChange={(v) => toggleEditor(EVERYONE, v)} />
              {people.filter((p) => p.id !== myId).map((p) => (
                <EditorRow key={p.id} label={p.name} on={editors.includes(EVERYONE) || editors.includes(p.id)} disabled={saving || editors.includes(EVERYONE)} onChange={(v) => toggleEditor(p.id, v)} />
              ))}
              {!people.some((p) => p.id !== myId) ? <Text style={T.small}>Nobody else has joined yet. When they connect, they will show up here.</Text> : null}
            </>
          )}
        </>
      ) : null}
      {joined && mine && unclaimed.length ? (
        <>
          <View style={{ height: 28 }} />
          <Text style={[T.h2, { marginBottom: 6 }]}>Which of these did you post?</Text>
          <Text style={[T.small, { marginBottom: 12 }]}>These recipes have no name on them. Tap the ones you posted and they will say &quot;Posted by {mine}&quot; for the whole family.</Text>
          {unclaimed.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: C.decoration }}>
              <Text style={[T.body, { flex: 1 }]} numberOfLines={2}>{r.title}</Text>
              <Button label="Mine" kind="ghost" onPress={() => { void claimRecipes([r.id]).then(() => setUnclaimed((u) => u.filter((x) => x.id !== r.id))).catch((e) => Alert.alert('Something went wrong', (e as Error).message)); }} />
            </View>
          ))}
          <View style={{ height: 10 }} />
          <Button label="All of these are mine" kind="ghost" onPress={() => { void claimRecipes(unclaimed.map((r) => r.id)).then(() => setUnclaimed([])).catch((e) => Alert.alert('Something went wrong', (e as Error).message)); }} />
        </>
      ) : null}
      {joined && people.some((p) => p.id !== myId) ? (
        <>
          <View style={{ height: 28 }} />
          <Text style={[T.h2, { marginBottom: 6 }]}>Is one of these also you?</Text>
          <Text style={[T.small, { marginBottom: 12 }]}>If you use more than one phone, or just got a new one, tap your own name so this phone posts as the same person.</Text>
          {people.filter((p) => p.id !== myId).map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: C.decoration }}>
              <Text style={[T.body, { flex: 1 }]}>{p.name}</Text>
              <Button label="That's me" kind="ghost" onPress={() => thatsMe(p)} />
            </View>
          ))}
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
