import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setPendingPhoto } from '@/lib/draftStore';
import { backupReminderDue } from '@/lib/backup';
import { getBackupState, getMember, listRecipes, snoozeBackupReminder } from '@/lib/db';
import { authorsOf, type Member } from '@/lib/family';
import { CATEGORIES, type Recipe } from '@/lib/types';
import { Button, Chip } from '@/ui/components';
import { Gingham } from '@/ui/Gingham';
import { Text } from '@/ui/Text';
import { C, S, T } from '@/ui/theme';

export default function Home() {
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

  useFocusEffect(useCallback(() => {
    listRecipes().then(async (r) => {
      setLoadError(false); setRecipes(r);
      getMember().then(setMe).catch(() => {});
      try { setRemind(backupReminderDue(await getBackupState(), r.length)); } catch { setRemind(false); }
    }).catch(() => { setLoadError(true); setRecipes([]); });
  }, []));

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
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Gingham height={Math.ceil((insets.top + 8) / 8) + 1} />
      <View style={{ height: 8 }} />
      <View style={{ paddingHorizontal: S.pad, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ionicons name="heart" size={30} color={C.primary} />
        <View style={{ flex: 1 }}>
          <Text style={T.brand}>Family Favorites</Text>
          <Text style={[T.small, { marginTop: -2 }]}>Our family&apos;s recipe box</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} hitSlop={12} style={{ padding: 6 }}>
          <Ionicons name="settings-outline" size={26} color={C.primary} />
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: S.pad, paddingTop: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.white, borderRadius: 999, borderWidth: 1, borderColor: C.edge, paddingHorizontal: 16 }}>
          <Ionicons name="search" size={18} color={C.muted} />
          <TextInput
            accessibilityLabel="Search recipes"
            value={q}
            onChangeText={setQ}
            placeholder="Search by name, ingredient or person"
            placeholderTextColor={C.muted}
            style={{ flex: 1, color: C.ink, fontSize: 18, paddingVertical: 12, paddingLeft: 8 }}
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
      {remind ? (
        <View style={{ marginHorizontal: S.pad, marginBottom: 10, backgroundColor: C.sage, borderRadius: 14, padding: 12, gap: 8 }}>
          <Text style={T.body}>It has been a while since your last backup. Save a copy so your recipes are safe if you lose or change your phone.</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Back up now" icon="cloud-upload-outline" style={{ flex: 1 }} onPress={() => router.push('/settings')} />
            <Button label="Later" kind="ghost" onPress={() => { setRemind(false); void snoozeBackupReminder(Date.now() + 7 * 86_400_000).catch(() => {}); }} />
          </View>
        </View>
      ) : null}
      {recipes === null ? null : recipes.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
          <View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: C.sage, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="heart" size={86} color={C.primary} />
          </View>
          <Text style={T.h2}>{loadError ? 'Could not open your recipes' : 'Your recipe box is empty'}</Text>
          <Text style={[T.body, { textAlign: 'center', color: C.muted }]}>{loadError ? 'Your recipes are safe. Close and reopen the app to try again.' : 'Snap a photo of a handwritten card, paste a recipe, or type one in.'}</Text>
        </View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: S.pad, paddingBottom: insets.bottom + 120, gap: 12 }}
          ListEmptyComponent={<Text style={[T.body, { textAlign: 'center', marginTop: 40, color: C.muted }]}>No recipes match.</Text>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: item.id } })}
              style={({ pressed }) => ({ backgroundColor: C.white, borderRadius: S.radius, borderWidth: 1, borderColor: C.line, padding: 18, opacity: pressed ? 0.85 : 1 })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[T.h2, { flex: 1 }]} numberOfLines={2}>{item.title || 'Untitled'}</Text>
                {item.favorite ? <Ionicons name="heart" size={20} color={C.accent} /> : null}
              </View>
              <Text style={[T.small, { marginTop: 4 }]} numberOfLines={1}>
                {[item.category, item.servings && `Serves ${item.servings}`, item.cookTime].filter(Boolean).join('  ·  ') || `${item.ingredients.length} ingredients`}
              </Text>
              {item.authorName ? <Text style={[T.small, { marginTop: 2, color: C.primary, fontWeight: '600' }]}>Posted by {item.authorId === me?.id ? 'me' : item.authorName}</Text> : null}
            </Pressable>
          )}
        />
      )}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: S.pad, paddingBottom: insets.bottom + S.pad, backgroundColor: C.bg, flexDirection: 'row', gap: 10, borderTopWidth: 1, borderTopColor: C.line }}>
        <Button label="Scan or paste" icon="camera-outline" onPress={() => router.push('/scan')} style={{ flex: 1 }} />
        <Button label="Type" icon="create-outline" kind="ghost" onPress={() => router.push('/edit')} />
      </View>
    </View>
  );
}
