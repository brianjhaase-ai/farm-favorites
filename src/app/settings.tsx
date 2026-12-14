import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeBackup, makeBackupZip, readBackup } from '@/lib/backup';
import { pickedBytes, saveAndShareFile } from '@/lib/fileIo';
import { applyPlan, getIdentity, listRecipes, markBackedUp, restoreIdentity } from '@/lib/db';
import { planMerge } from '@/lib/family';
import { photoExists, photosSize, readPhotos, restorePhoto } from '@/lib/photos';
import { getApiKey, setApiKey } from '@/lib/secrets';
import { checkDetailed, currentVersion, downloadAndInstall } from '@/lib/updatesIo';
import { Button, Chip, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';
import { TEXT_SCALES, THEMES, THEME_IDS } from '@/ui/themes';

export default function Settings() {
  const { C, T, prefs, themeId, setPrefs } = useTheme();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    getApiKey().then((k) => setKey(k ?? '')).catch(() => {});
  }, []);

  const guard = (name: string, fn: () => Promise<void>) => async () => {
    setBusy(name);
    try { await fn(); } catch (e) { Alert.alert('Something went wrong', (e as Error).message); } finally { setBusy(null); }
  };

  const saveKey = guard('key', async () => { await setApiKey(key); Alert.alert('Saved', key.trim() ? 'Your key is stored securely on this phone.' : 'Key removed.'); });

  const stamp = () => new Date().toISOString().slice(0, 10);
  const writeAndShare = async (name: string, data: string | Uint8Array, mimeType: string) => {
    await saveAndShareFile(name, data, mimeType, 'Save your recipe backup');
    // The share sheet gives no sign of whether you saved or cancelled, so ask before resetting the reminder.
    Alert.alert('Did the backup save?', 'Only tap Yes if you saved it to Drive, Files, email or somewhere safe.', [
      { text: 'No, not yet', style: 'cancel' },
      { text: 'Yes, saved', onPress: () => void markBackedUp().catch(() => {}) },
    ]);
  };
  const backupTextOnly = guard('backup', async () => {
    await writeAndShare(`farm-favorites-backup-${stamp()}.json`, makeBackup(await listRecipes(), undefined, await getIdentity()), 'application/json');
  });
  const backupWithPhotos = guard('backup', async () => {
    const recipes = await listRecipes();
    const names = recipes.flatMap((r) => r.photos);
    const photos = await readPhotos(names);
    const zip = makeBackupZip(recipes, photos, undefined, await getIdentity());
    await writeAndShare(`farm-favorites-backup-${stamp()}.zip`, zip, 'application/zip');
  });
  const backup = guard('backup', async () => {
    const recipes = await listRecipes();
    const names = recipes.flatMap((r) => r.photos);
    if (!names.length) { setBusy(null); await backupTextOnly(); return; }
    const mb = Math.max(1, Math.round(photosSize(names) / 1_000_000));
    Alert.alert('Back up your recipes', `You have ${names.length} saved photo${names.length === 1 ? '' : 's'} (about ${mb} MB). A backup with photos is bigger and may be too big to email; Drive or Files is best.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Recipes only', onPress: () => void backupTextOnly() },
      { text: 'With photos', onPress: () => void backupWithPhotos() },
    ]);
  });

  const restore = guard('restore', async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed', 'application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (res.canceled) return;
    const { recipes, skipped, photos, identity } = readBackup(await pickedBytes(res.assets[0]));
    const nameBack = await restoreIdentity(identity);
    const plan = planMerge(await listRecipes(), recipes, 'restore');
    let photosBack = 0;
    for (const [name, bytes] of photos) if (restorePhoto(name, bytes)) photosBack++;
    const fix = (r: (typeof recipes)[number]) => ({ ...r, photos: r.photos.filter((n) => photoExists(n)) });
    await applyPlan({ ...plan, add: plan.add.map(fix), update: plan.update.map(fix) }); // all or nothing, each keeps its own edit date
    Alert.alert('Restored', `${plan.add.length} recipes added${plan.update.length ? `, ${plan.update.length} updated to the newer copy` : ''}${plan.unchanged ? `, ${plan.unchanged} already up to date` : ''}${photosBack ? `, ${photosBack} photos restored` : ''}${skipped ? `, ${skipped} unreadable skipped` : ''}${nameBack ? `. Your family name (${identity.member?.name}) was restored too` : ''}.`);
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
      <Text style={[T.h2, { marginBottom: 6 }]}>Look</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Only changes how the app looks on this device. Your recipes and what you share stay the same.</Text>
      {THEME_IDS.map((id) => {
        const th = THEMES[id]; const on = id === themeId;
        return (
          <Pressable key={id} accessibilityRole="radio" accessibilityLabel={`${th.label}. ${th.blurb}`} accessibilityState={{ selected: on }} onPress={() => setPrefs({ theme: id, followSystem: false })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, padding: 10, marginBottom: 8, borderRadius: S.radius, borderWidth: on ? 3 : 1.5, borderColor: on ? C.accent : C.border, backgroundColor: C.surface }}>
            <View style={{ flexDirection: 'row', borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: C.border }}>
              {[th.tokens.page, th.tokens.accent, th.tokens.soft].map((c, i) => <View key={i} style={{ width: 18, height: 34, backgroundColor: c }} />)}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: C.text }}>{th.label}</Text>
              <Text style={T.small}>{th.blurb}</Text>
            </View>
            {on ? <Ionicons name="checkmark-circle" size={26} color={C.accent} /> : null}
          </Pressable>
        );
      })}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, marginBottom: 14 }}>
        <Text style={[T.body, { flex: 1 }]}>Match my phone&apos;s light or dark setting</Text>
        <Switch accessibilityLabel="Match my phone's light or dark setting" value={prefs.followSystem} onValueChange={(v) => setPrefs({ followSystem: v })} trackColor={{ true: C.accent, false: C.border }} thumbColor={C.surface} />
      </View>
      <Text style={[T.eyebrow, { marginBottom: 8 }]}>Text size</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TEXT_SCALES.map((sc) => <Chip key={sc} label={`${Math.round(sc * 100)}%`} active={prefs.textScale === sc} onPress={() => setPrefs({ textScale: sc })} />)}
      </View>
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>Reading handwriting</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>
        Photos of recipes are sent to Anthropic (Claude) to be read. Your key stays on this phone and is sent only to Anthropic. Set a spend limit in the Claude Console. Everything else works without a key.
      </Text>
      <Field label="Anthropic API key" value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="sk-ant-…" />
      <Button label="Save key" onPress={saveKey} busy={busy === 'key'} />
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>Our family</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Invite family to the app, and swap recipes with them.</Text>
      <Button label="Invite and share with family" icon="people-outline" onPress={() => router.push('/family')} />
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>Backup</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Save a copy of all your recipes, with your handwriting photos if you like, to Drive, Files or email. Do this once in a while, and before changing phones.</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Back up" icon="cloud-upload-outline" style={{ flex: 1 }} onPress={backup} busy={busy === 'backup'} />
        <Button label="Restore" icon="cloud-download-outline" kind="ghost" style={{ flex: 1 }} onPress={restore} busy={busy === 'restore'} />
      </View>
      <View style={{ height: 28 }} />
      <Text style={[T.h2, { marginBottom: 6 }]}>About</Text>
      <Text style={[T.small, { marginBottom: 12 }]}>Family Favorites {currentVersion()}</Text>
      <Text style={[T.eyebrow, { marginBottom: 12, letterSpacing: 1.5 }]}>THE HAASE FAMILY COLLECTION</Text>
      <Button label="Check for updates" icon="refresh-outline" kind="ghost" onPress={update} busy={busy === 'update'} />
    </ScrollView>
  );
}
