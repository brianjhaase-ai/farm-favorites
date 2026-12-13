import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useCallback, useRef, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { deleteRecipe, getRecipe, saveRecipe, setFavorite } from '@/lib/db';
import { deletePhotos, keepPhoto, photoUri, prepareImage } from '@/lib/photos';
import { printCard, sharePdf, shareImage, shareText } from '@/lib/shareIo';
import type { Recipe } from '@/lib/types';
import { Button } from '@/ui/components';
import { RecipeCard, type CardHandle } from '@/ui/RecipeCard';
import { Text } from '@/ui/Text';
import { C, S, T } from '@/ui/theme';

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [r, setR] = useState<Recipe | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const cardRef = useRef<CardHandle>(null);
  const [cooking, setCooking] = useState(false);

  useFocusEffect(useCallback(() => { getRecipe(id).then(setR).catch(() => setR(null)); }, [id]));

  if (r === undefined) return null;
  if (r === null) return <Text style={[T.body, { padding: 24 }]}>This recipe could not be found.</Text>;

  const exec = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e) { Alert.alert(key === 'photo' ? 'Could not add the photo' : 'Could not share', (e as Error).message); } finally { setBusy(null); }
  };
  const safe = (fn: () => Promise<void>) => () => { fn().catch((e) => Alert.alert('Something went wrong', (e as Error).message)); };
  const addPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (res.canceled) return;
    const img = await prepareImage(res.assets[0].uri, 1568, false);
    const saved = await saveRecipe({ ...r, photos: [...r.photos, keepPhoto(img.uri)] });
    setR(saved);
  };
  const removePhoto = (name: string) =>
    Alert.alert('Remove this photo?', 'It will be removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: safe(async () => { const saved = await saveRecipe({ ...r, photos: r.photos.filter((x) => x !== name) }); deletePhotos([name]); setR(saved); }) },
    ]);
  const sendImage = async () => {
    if (cardRef.current) await shareImage(cardRef.current, r.title);
  };
  const remove = () =>
    Alert.alert('Delete this recipe?', `"${r.title}" and its photos will be removed from this phone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: safe(async () => { await deleteRecipe(r.id); deletePhotos(r.photos); router.back(); }) },
    ]);

  return (
    <>
      <Stack.Screen options={{
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel={r.favorite ? 'Remove favorite' : 'Mark favorite'} hitSlop={12}
            onPress={safe(async () => { await setFavorite(r.id, !r.favorite); setR({ ...r, favorite: !r.favorite }); })}>
            <Ionicons name={r.favorite ? 'heart' : 'heart-outline'} size={26} color={C.accent} />
          </Pressable>
        ),
      }} />
      <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 40, gap: 14 }}>
        {cooking ? <KeepAwake /> : null}
        <RecipeCard ref={cardRef} recipe={r} />
        <View style={{ gap: 8 }}>
          <Text style={T.eyebrow}>Photos</Text>
          <ScrollView horizontal contentContainerStyle={{ gap: 10, alignItems: 'center' }}>
            {r.photos.map((p) => (
              <Pressable key={p} accessibilityRole="button" accessibilityLabel={`Photo of ${r.title}. Press and hold to remove.`} onLongPress={() => removePhoto(p)}>
                <Image source={{ uri: photoUri(p) }} style={{ width: 150, height: 200, borderRadius: 12 }} />
              </Pressable>
            ))}
            <Button label="Add photo" icon="add-circle-outline" kind="ghost" onPress={() => void exec('photo', addPhoto)} busy={busy === 'photo'} />
          </ScrollView>
          {r.photos.length ? <Text style={T.small}>Press and hold a photo to remove it.</Text> : null}
        </View>
        <Text style={[T.eyebrow, { marginTop: 6 }]}>Share</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Picture" icon="image-outline" busy={busy === 'img'} style={{ flex: 1 }} onPress={() => void exec('img', sendImage)} />
          <Button label="PDF" icon="document-outline" busy={busy === 'pdf'} style={{ flex: 1 }} onPress={() => void exec('pdf', () => sharePdf(r))} />
          <Button label="Text" icon="chatbubble-outline" kind="ghost" style={{ flex: 1 }} onPress={() => void exec('txt', () => shareText(r))} />
        </View>
        <Text style={T.small}>Picture works best in a text message. PDF is good for email and printing.</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <Button label={cooking ? 'Screen on' : 'Keep screen on'} icon="sunny-outline" kind="ghost" style={{ flex: 1 }} onPress={() => setCooking(!cooking)} />
          <Button label="Print" icon="print-outline" kind="ghost" onPress={() => void exec('print', () => printCard(r))} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Edit" icon="create-outline" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/edit', params: { id: r.id } })} />
          <Button label="Delete" icon="trash-outline" kind="danger" onPress={remove} />
        </View>
      </ScrollView>
    </>
  );
}

function KeepAwake() {
  useKeepAwake();
  return null;
}
