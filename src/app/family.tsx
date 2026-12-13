import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { getMember, listRecipes, setMemberName } from '@/lib/db';
import { describeImport, importPack, sendPack } from '@/lib/familyIo';
import { inviteFamily } from '@/lib/shareIo';
import { Button, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';

export default function Family() {
  const { T } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [mine, setMine] = useState<string | null>(null);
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


  const invite = guard('invite', () => inviteFamily(mine));

  return (
    <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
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
