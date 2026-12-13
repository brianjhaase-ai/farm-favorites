import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { makeBackup, makeBackupZip, readBackup } from '@/lib/backup';
import { getRecipe, listRecipes, markBackedUp, saveRecipe } from '@/lib/db';
import { photoExists, photosSize, readPhotos, restorePhoto } from '@/lib/photos';
import { getApiKey, setApiKey } from '@/lib/secrets';
import { checkDetailed, currentVersion, downloadAndInstall } from '@/lib/updatesIo';
import { Button, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, T } from '@/ui/theme';

export default function Settings() {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { getApiKey().then((k) => setKey(k ?? '')).catch(() => {}); }, []);

  const guard = (name: string, fn: () => Promise<void>) => async () => {
    setBusy(name);
    try { await fn(); } catch (e) { Alert.alert('Something went wrong', (e as Error).message); } finally { setBusy(null); }
  };

  const saveKey = guard('key', async () => { await setApiKey(key); Alert.alert('Saved', key.trim() ? 'Your key is stored securely on this phone.' : 'Key removed.'); });

  const stamp = () => new Date().toISOString().slice(0, 10);
  const writeAndShare = async (name: string, data: string | Uint8Array, mimeType: string) => {
    const f = new File(Paths.cache, name);
    if (f.exists) f.delete();
    f.create();
    f.write(data);
    await Sharing.shareAsync(f.uri, { mimeType, dialogTitle: 'Save your recipe backup' });
    await markBackedUp();
  };
  const backupTextOnly = guard('backup', async () => {
    await writeAndShare(`farm-favorites-backup-${stamp()}.json`, makeBackup(await listRecipes()), 'application/json');
  });
  const backupWithPhotos = guard('backup', async () => {
    const recipes = await listRecipes();
    const names = recipes.flatMap((r) => r.photos);
    const photos = await readPhotos(names);
    const zip = makeBackupZip(recipes, photos);
    await writeAndShare(`farm-favorites-backup-${stamp()}.zip`, zip, 'application/zip');
  });
  const backup = async () => {
    const recipes = await listRecipes();
    const names = recipes.flatMap((r) => r.photos);
    if (!names.length) { await backupTextOnly(); return; }
    const mb = Math.max(1, Math.round(photosSize(names) / 1_000_000));
    Alert.alert('Back up your recipes', `You have ${names.length} saved photo${names.length === 1 ? '' : 's'} (about ${mb} MB). A backup with photos is bigger and may be too big to email; Drive or Files is best.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Recipes only', onPress: () => void backupTextOnly() },
      { text: 'With photos', onPress: () => void backupWithPhotos() },
    ]);
  };

  const restore = guard('restore', async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed', 'application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (res.canceled) return;
    const { recipes, skipped, photos } = readBackup(await new File(res.assets[0].uri).bytes());
    const have = new Set((await listRecipes()).map((r) => r.id));
    let added = 0;
    let photosBack = 0;
    for (const [name, bytes] of photos) if (restorePhoto(name, bytes)) photosBack++;
    for (const r of recipes) {
      const kept = r.photos.filter((n) => photoExists(n));
      if (!have.has(r.id)) { await saveRecipe({ ...r, photos: kept }); added++; continue; }
      const cur = await getRecipe(r.id); // already here: only bring back photos it is missing
      if (cur && kept.some((n) => !cur.photos.includes(n))) await saveRecipe({ ...cur, photos: [...new Set([...cur.photos, ...kept])] });
    }
    Alert.alert('Restored', `${added} recipes added${recipes.length - added ? `, ${recipes.length - added} already here` : ''}${photosBack ? `, ${photosBack} photos restored` : ''}${skipped ? `, ${skipped} unreadable skipped` : ''}.`);
  });

  const update = guard('update', async () => {
    let r;
    try {
      r = await checkDetailed();
    } catch {
      Alert.alert("Couldn't check", 'Could not reach the update server. Check your internet connection and try again.');
      return;
    }
    if (!r.newer || !r.latest) {
      Alert.alert('You are up to date', `You have version ${r.current}. The newest published version is ${r.latest ? r.latest.version : 'not available yet'}.`);
      return;
    }
    const info = r.latest;
    Alert.alert('New version ready', `Version ${info.version} is available (you have ${r.current}).`, [
      { text: 'Later', style: 'cancel' },
      { text: 'Update now', onPress: () => guard('update', () => downloadAndInstall(info))() },
    ]);
  });

  return (
    <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={[T.h2, { marginBottom: 6 }]}>Reading handwriting</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>
        Photos of recipes are sent to Anthropic (Claude) to be read. Your key stays on this phone and is sent only to Anthropic. Set a spend limit in the Claude Console. Everything else works without a key.
      </Text>
      <Field label="Anthropic API key" value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="sk-ant-…" />
      <Button label="Save key" onPress={saveKey} busy={busy === 'key'} />
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>Backup</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Save a copy of all your recipes, with your handwriting photos if you like, to Drive, Files or email. Do this once in a while, and before changing phones.</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Back up" icon="cloud-upload-outline" style={{ flex: 1 }} onPress={backup} busy={busy === 'backup'} />
        <Button label="Restore" icon="cloud-download-outline" kind="ghost" style={{ flex: 1 }} onPress={restore} busy={busy === 'restore'} />
      </View>
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>About</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Farm Favorites {currentVersion()}. Made at Haasewald.</Text>
      <Button label="Check for updates" icon="refresh-outline" kind="ghost" onPress={update} busy={busy === 'update'} />
    </ScrollView>
  );
}
