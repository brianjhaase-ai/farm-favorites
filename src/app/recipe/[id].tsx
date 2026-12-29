import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useCallback, useRef, useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, View } from 'react-native';
import { onSynced } from '@/lib/changes';
import { copyToMine, deleteRecipe, getMember, getRecipe, hideRecipe, saveRecipe, setFavorite } from '@/lib/db';
import { getSyncKey } from '@/lib/sync';
import { canEdit, isMine, type Member } from '@/lib/family';
import { deletePhotos, keepPhoto, photoUri, prepareImage } from '@/lib/photos';
import { SCALES, scaleRecipe } from '@/lib/scale';
import { printCard, sharePdf, shareImage, shareText } from '@/lib/shareIo';
import type { Recipe } from '@/lib/types';
import { Button, Chip } from '@/ui/components';
import { SubstituteSheet } from '@/ui/SubstituteSheet';
import { ScaleToHaveSheet } from '@/ui/ScaleToHaveSheet';
import { ShareSheet, type ShareKind } from '@/ui/ShareSheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RecipeCard, type CardHandle } from '@/ui/RecipeCard';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';

export default function RecipeScreen() {
  const { C, T } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [r, setR] = useState<Recipe | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const cardRef = useRef<CardHandle>(null);
  const [sharing, setSharing] = useState(false);
  const [factor, setFactor] = useState(1);
  const [because, setBecause] = useState<string | undefined>(undefined); // set when scaled to fit an ingredient I have
  const [fitting, setFitting] = useState(false);
  const [subLine, setSubLine] = useState<string | null>(null);
  const [withHw, setWithHw] = useState(false);
  const [hw, setHw] = useState<{ uri: string; aspect: number } | null>(null);
  const hwLoaded = useRef<(() => void) | null>(null);
  const [me, setMe] = useState<Member | null>(null);
  const insets = useSafeAreaInsets();

  const [shared, setShared] = useState(false);
  const refresh = useCallback(() => { getRecipe(id).then(setR).catch(() => setR(null)); getMember().then(setMe).catch(() => {}); getSyncKey().then((k) => setShared(!!k)).catch(() => {}); }, [id]);
  useFocusEffect(refresh);
  useEffect(() => onSynced(() => { getRecipe(id).then((x) => { if (x) setR(x); }).catch(() => {}); }), [id]);

  if (r === undefined) return null;
  if (r === null) return <Text style={[T.body, { padding: 24 }]}>This recipe could not be found.</Text>;
  const shown = scaleRecipe(r, factor, because); // what the card, share and print all use

  const exec = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e) { Alert.alert(key === 'photo' ? 'Could not add the photo' : 'Could not share', (e as Error).message); } finally { setBusy(null); }
  };
  const safe = (fn: () => Promise<void>) => () => { fn().catch((e) => Alert.alert('Something went wrong', (e as Error).message)); };
  const addPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (res.canceled) return;
    const img = await prepareImage(res.assets[0].uri, 1568, false);
    // Re-read first: a sync may have brought someone's newer edit since this screen opened, and only the photos should change.
    const fresh = (await getRecipe(r.id)) ?? r;
    const saved = await saveRecipe({ ...fresh, photos: [...fresh.photos, keepPhoto(img.uri)] });
    setR(saved);
  };
  const mineToEdit = canEdit(r, me);
  const makeCopy = async () => {
    const mine = await copyToMine(r);
    router.replace({ pathname: '/edit', params: { id: mine.id } });
  };
  const removePhoto = (name: string) =>
    Alert.alert('Remove this photo?', 'It will be removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: safe(async () => { const fresh = (await getRecipe(r.id)) ?? r; const saved = await saveRecipe({ ...fresh, photos: fresh.photos.filter((x) => x !== name) }); deletePhotos([name]); setR(saved); }) },
    ]);
  const handwritingName = withHw ? r.photos[0] : undefined;
  const sendImage = async () => {
    if (!cardRef.current) return;
    if (handwritingName) {
      // Show the handwriting inside the card, wait until it has drawn, then take the picture.
      const uri = photoUri(handwritingName);
      const aspect = await new Promise<number>((res) => Image.getSize(uri, (w, h) => res(w > 0 ? h / w : 0.75), () => res(0.75)));
      await new Promise<void>((done) => { hwLoaded.current = done; setHw({ uri, aspect }); setTimeout(done, 4000); });
      await new Promise((res) => setTimeout(res, 150));
    }
    try { await shareImage(cardRef.current, r.title); } finally { setHw(null); }
  };
  const share = (k: ShareKind) => {
    if (k === 'image') void exec('img', sendImage);
    else if (k === 'pdf') void exec('pdf', () => sharePdf(shown, handwritingName));
    else void exec('txt', () => shareText(shown));
  };
  const hide = () =>
    Alert.alert('Hide this recipe on this phone?', `"${r.title}" stays with the family. It just won't show up here. Only the person who posted it (or someone they allowed) can delete it for everyone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Hide', onPress: safe(async () => { await hideRecipe(r.id); router.back(); }) },
    ]);
  const remove = () =>
    Alert.alert('Delete this recipe?', shared ? `"${r.title}" will be removed from everyone's phones in the family, not just yours.` : `"${r.title}" and its photos will be removed from this phone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: safe(async () => { await deleteRecipe(r.id); deletePhotos(r.photos); router.back(); }) },
    ]);

  return (
    <>
      <Stack.Screen options={{
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, marginRight: Platform.OS === 'web' ? 14 : 0 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Share this recipe" hitSlop={12} onPress={() => setSharing(true)}>
            <Ionicons name="share-social" size={26} color={C.accent} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={r.favorite ? 'Remove favorite' : 'Mark favorite'} hitSlop={12}
            onPress={safe(async () => { await setFavorite(r.id, !r.favorite); setR({ ...r, favorite: !r.favorite }); })}>
            <Ionicons name={r.favorite ? 'heart' : 'heart-outline'} size={26} color={C.accent} />
          </Pressable>
          </View>
        ),
      }} />
      <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 24, gap: 14 }}>
        {r.authorName ? (
          <Text style={{ color: C.accent, fontWeight: '700', fontSize: 16 }}>Posted by {r.authorId === me?.id ? 'me' : r.authorName}{r.copiedFrom ? ' (my copy of a family recipe)' : ''}</Text>
        ) : null}
        {r.tags.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {r.tags.map((t) => <Text key={t} style={{ color: C.accent, fontWeight: '600', fontSize: 13, backgroundColor: C.soft, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' }}># {t}</Text>)}
          </View>
        ) : null}
        <View style={{ gap: 8 }}>
          <Text style={T.eyebrow}>Make more or less</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {SCALES.map((s) => <Chip key={s.label} label={s.label} active={!because && factor === s.value} onPress={() => { setBecause(undefined); setFactor(s.value); }} />)}
            <Chip label={because ? `Using ${because}` : 'Use what I have'} active={!!because} onPress={() => setFitting(true)} />
          </ScrollView>
          <Text style={T.small}>{because ? `Scaled to use ${because}. Tap 1× to go back.` : 'Tap any ingredient to see substitutes, or "Use what I have" to scale to the one you are short on.'}</Text>
        </View>
        <RecipeCard ref={cardRef} recipe={shown} onIngredientPress={setSubLine} handwriting={hw ? { ...hw, onLoad: () => hwLoaded.current?.() } : undefined} />
        <View style={{ gap: 8 }}>
          <Text style={T.eyebrow}>Photos</Text>
          <ScrollView horizontal contentContainerStyle={{ gap: 10, alignItems: 'center' }}>
            {r.photos.map((p) => (
              <Pressable key={p} accessibilityRole="button" accessibilityLabel={`Photo of ${r.title}. Tap to see it full size. Press and hold to remove.`} onPress={() => router.push({ pathname: '/photo', params: { name: p } })} onLongPress={mineToEdit ? () => removePhoto(p) : undefined}
                accessibilityActions={mineToEdit ? [{ name: 'delete', label: 'Remove photo' }] : undefined} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'delete') removePhoto(p); }}>
                <Image source={{ uri: photoUri(p) }} style={{ width: 150, height: 200, borderRadius: 12 }} />
              </Pressable>
            ))}
            {mineToEdit ? <Button label="Add photo" icon="add-circle-outline" kind="ghost" onPress={() => void exec('photo', addPhoto)} busy={busy === 'photo'} /> : null}
          </ScrollView>
          {r.photos.length ? <Text style={T.small}>Tap a photo to see it full size and zoom in.{mineToEdit ? ' Press and hold to remove it.' : ''}</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <Button label="Cook mode" icon="restaurant-outline" kind="ghost" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/cook/[id]', params: { id: r.id, scale: String(factor) } })} />
          <Button label="Print" icon="print-outline" kind="ghost" onPress={() => void exec('print', () => printCard(shown, r.photos[0] && withHw ? r.photos[0] : undefined))} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {mineToEdit
            ? <Button label={shared ? 'Delete for everyone' : 'Delete'} icon="trash-outline" kind="danger" style={{ flex: 1 }} onPress={remove} />
            : <Button label="Hide on this phone" icon="eye-off-outline" kind="ghost" style={{ flex: 1 }} onPress={hide} />}
        </View>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 10, padding: S.pad, paddingBottom: insets.bottom + S.pad, backgroundColor: C.page, borderTopWidth: 1, borderTopColor: C.decoration }}>
        <Button label="Share" icon="share-social" busy={busy === 'img' || busy === 'pdf' || busy === 'txt'} style={{ flex: 2 }} onPress={() => setSharing(true)} />
        {mineToEdit
          ? <Button label="Edit" icon="create-outline" kind="ghost" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/edit', params: { id: r.id } })} />
          : null}
        {!isMine(r, me) ? <Button label="Make my copy" icon="copy-outline" kind="ghost" style={{ flex: 1 }} onPress={safe(makeCopy)} /> : null}
      </View>
      </View>
      <ScaleToHaveSheet visible={fitting} ingredients={r.ingredients} onClose={() => setFitting(false)} onScale={(f, label) => { setFactor(f); setBecause(label); }} />
      <SubstituteSheet line={subLine} recipeTitle={r.title} ingredients={r.ingredients} onClose={() => setSubLine(null)} />
      <ShareSheet visible={sharing} onClose={() => setSharing(false)} onPick={share} hasHandwriting={r.photos.length > 0} withHandwriting={withHw} onToggleHandwriting={setWithHw} />
    </>
  );
}
