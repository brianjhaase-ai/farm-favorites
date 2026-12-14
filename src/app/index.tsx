import { onSynced } from '@/lib/changes';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setPendingPhoto } from '@/lib/draftStore';
import { backupReminderDue } from '@/lib/backup';
import { getBackupState, getMember, listVisible, snoozeBackupReminder } from '@/lib/db';
import { getSyncStatus, onSyncStatus, type SyncStatus } from '@/lib/syncRunner';
import { authorsOf, type Member } from '@/lib/family';
import { CATEGORIES, type Recipe } from '@/lib/types';
import { Button, Chip } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';

export default function Home() {
  const { C, T, scale } = useTheme();
  const insets = useSafeAreaInsets();
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [tag, setTag] = useState<string | null>(null);
  const [remind, setRemind] = useState(false);
  const [author, setAuthor] = useState<string | null>(null);
  const [me, setMe] = useState<Member | null>(null);
  const [sync, setSync] = useState<SyncStatus>(getSyncStatus());
  useEffect(() => onSyncStatus(setSync), []);

  const load = useCallback(() => {
    listVisible().then(async (r) => {
      setLoadError(false); setRecipes(r);
      getMember().then(setMe).catch(() => {});
      try { setRemind(backupReminderDue(await getBackupState(), r.length)); } catch { setRemind(false); }
    }).catch(() => { setLoadError(true); setRecipes([]); });
  }, []);
  useFocusEffect(load);
  useEffect(() => onSynced(load), [load]);

  // Android can close the app while the camera is open. If a photo is waiting, go finish reading it.
  useEffect(() => {
    ImagePicker.getPendingResultAsync().then((res) => {
      const r = res as ImagePicker.ImagePickerResult | null;
      if (r && 'assets' in r && r.assets?.[0]) {
        setPendingPhoto(r.assets[0].uri);
        router.push('/scan');
      }
    }).catch(() => {});
  }, []);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (recipes ?? []).filter((r) =>
      (!cat || r.category === cat) && (!favOnly || r.favorite) && (!tag || r.tags.includes(tag)) && (!author || r.authorId === author) &&
      (!s || r.title.toLowerCase().includes(s) || r.tags.some((t) => t.toLowerCase().includes(s)) || r.authorName.toLowerCase().includes(s) || r.ingredients.some((i) => i.toLowerCase().includes(s))));
  }, [recipes, q, cat, favOnly, tag, author]);
  const tags = useMemo(() => [...new Set((recipes ?? []).flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b)), [recipes]);
  const authors = useMemo(() => authorsOf(recipes ?? []), [recipes]);
  const used = useMemo(() => CATEGORIES.filter((c) => (recipes ?? []).some((r) => r.category === c)), [recipes]);

  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <View style={{ height: insets.top }} />
      <View style={{ height: 8 }} />
      <View style={{ paddingHorizontal: S.pad, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Image accessible={false} source={require('../../assets/brand/rabbit-mark.png')} style={{ width: 44, height: 24, tintColor: C.accent }} resizeMode="contain" />
        <View style={{ flex: 1 }}>
          <Text style={T.brand}>Family Favorites</Text>
          <Text style={[T.small, { marginTop: -2 }]}>Our family&apos;s recipe box</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Family: invite and share" onPress={() => router.push('/family')} hitSlop={12} style={{ padding: 6 }}>
          <Ionicons name="people-outline" size={28} color={C.accent} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} hitSlop={12} style={{ padding: 6 }}>
          <Ionicons name="settings-outline" size={26} color={C.accent} />
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: S.pad, paddingTop: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 999, borderWidth: 1, borderColor: C.border, paddingHorizontal: 16 }}>
          <Ionicons name="search" size={18} color={C.textSecondary} />
          <TextInput
            accessibilityLabel="Search recipes"
            value={q}
            onChangeText={setQ}
            placeholder="Search recipes"
            placeholderTextColor={C.textSecondary}
            style={{ flex: 1, color: C.text, fontSize: 18 * scale, paddingVertical: 12, paddingLeft: 8 }}
          />
        </View>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: S.pad }}>
          <Chip label="Favorites" active={favOnly} onPress={() => setFavOnly(!favOnly)} />
          {used.map((c) => <Chip key={c} label={c} active={cat === c} onPress={() => setCat(cat === c ? null : c)} />)}
        </ScrollView>
      </View>
      {tags.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: S.pad, paddingBottom: 10 }}>
          {tags.map((t) => <Chip key={t} label={`# ${t}`} active={tag === t} onPress={() => setTag(tag === t ? null : t)} />)}
        </ScrollView>
      ) : null}
      {authors.length > 1 || (authors.length === 1 && authors[0].id !== me?.id) ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: S.pad, paddingBottom: 10 }}>
          {authors.map((a) => <Chip key={a.id} label={`Posted by ${a.id === me?.id ? 'me' : a.name}`} active={author === a.id} onPress={() => setAuthor(author === a.id ? null : a.id)} />)}
        </ScrollView>
      ) : null}
      {sync.state === 'error' ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Sharing with the family has a problem. Tap for details." onPress={() => router.push('/family')}
          style={{ marginHorizontal: S.pad, marginBottom: 10, backgroundColor: C.soft, borderWidth: 1.5, borderColor: C.danger, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="alert-circle" size={24} color={C.danger} />
          <Text style={[T.small, { flex: 1, color: C.text }]}>Not syncing with the family: {sync.message} Tap for details.</Text>
        </Pressable>
      ) : null}
      {remind ? (
        <View style={{ marginHorizontal: S.pad, marginBottom: 10, backgroundColor: C.soft, borderRadius: 14, padding: 12, gap: 8 }}>
          <Text style={T.body}>It has been a while since your last backup. Save a copy so your recipes are safe if you lose or change your phone.</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Back up now" icon="cloud-upload-outline" style={{ flex: 1 }} onPress={() => router.push('/settings')} />
            <Button label="Later" kind="ghost" onPress={() => { setRemind(false); void snoozeBackupReminder(Date.now() + 7 * 86_400_000).catch(() => {}); }} />
          </View>
        </View>
      ) : null}
      {recipes === null ? null : recipes.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
          <View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="heart" size={86} color={C.accent} />
          </View>
          <Text style={T.h2}>{loadError ? 'Could not open your recipes' : 'Your recipe box is empty'}</Text>
          <Text style={[T.body, { textAlign: 'center', color: C.textSecondary }]}>{loadError ? 'Your recipes are safe. Close and reopen the app to try again.' : 'Snap a photo of a handwritten card, paste a recipe, or type one in.'}</Text>
        </View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: S.pad, paddingBottom: insets.bottom + 120, gap: 12 }}
          ListEmptyComponent={<Text style={[T.body, { textAlign: 'center', marginTop: 40, color: C.textSecondary }]}>No recipes match.</Text>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: item.id } })}
              style={({ pressed }) => ({ backgroundColor: C.surface, borderRadius: S.radius, borderWidth: 1, borderColor: C.decoration, padding: 18, opacity: pressed ? 0.85 : 1 })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[T.h2, { flex: 1 }]} numberOfLines={2}>{item.title || 'Untitled'}</Text>
                {item.favorite ? <Ionicons name="heart" size={20} color={C.accent} /> : null}
              </View>
              <Text style={[T.small, { marginTop: 4 }]} numberOfLines={1}>
                {[item.category, item.servings && `Serves ${item.servings}`, item.cookTime].filter(Boolean).join('  ·  ') || `${item.ingredients.length} ingredients`}
              </Text>
              {item.authorName ? <Text style={[T.small, { marginTop: 2, color: C.accent, fontWeight: '600' }]}>Posted by {item.authorId === me?.id ? 'me' : item.authorName}</Text> : null}
            </Pressable>
          )}
        />
      )}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: S.pad, paddingBottom: insets.bottom + S.pad, backgroundColor: C.page, flexDirection: 'row', gap: 10, borderTopWidth: 1, borderTopColor: C.decoration }}>
        <Button label="Scan or paste" icon="camera-outline" onPress={() => router.push('/scan')} style={{ flex: 1 }} />
        <Button label="Type" icon="create-outline" kind="ghost" onPress={() => router.push('/edit')} />
      </View>
    </View>
  );
}
