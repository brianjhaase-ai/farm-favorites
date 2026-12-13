import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { setPendingDraft } from '@/lib/draftStore';
import { parseRecipeText } from '@/lib/format';
import { keepPhoto, prepareImage } from '@/lib/photos';
import { readRecipe } from '@/lib/scan';
import { getApiKey } from '@/lib/secrets';
import { Button, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { C, S, T } from '@/ui/theme';

export default function ScanScreen() {
  const [busy, setBusy] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [hasKey, setHasKey] = useState(true);

  useEffect(() => {
    getApiKey().then((k) => setHasKey(!!k));
    // Android can kill the app while the camera is open; pick the photo back up if so.
    ImagePicker.getPendingResultAsync().then((res) => {
      const r = res as ImagePicker.ImagePickerResult | null;
      if (r && 'assets' in r && r.assets?.[0]) void handlePhoto(r.assets[0].uri);
    }).catch(() => {});
  }, []);

  async function handlePhoto(uri: string) {
    const key = await getApiKey();
    if (!key) { Alert.alert('Add your key first', 'Reading handwriting needs an Anthropic key. Add it in Settings, or paste the recipe text below.'); return; }
    setBusy('Reading your recipe…');
    try {
      const img = await prepareImage(uri);
      const draft = await readRecipe(key, { kind: 'image', base64: img.base64, mediaType: 'image/jpeg' });
      setPendingDraft({ ...draft, photos: [keepPhoto(img.uri)] });
      router.replace('/edit');
    } catch (e) {
      Alert.alert('Could not read the photo', (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const camera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert('Camera is off', 'Allow the camera in Android settings to photograph recipes, or choose a photo instead.'); return; }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!res.canceled) await handlePhoto(res.assets[0].uri);
  };
  const library = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!res.canceled) await handlePhoto(res.assets[0].uri);
  };

  const usePaste = async () => {
    if (!text.trim()) return;
    const key = await getApiKey();
    setBusy('Organizing your recipe…');
    try {
      const draft = key ? await readRecipe(key, { kind: 'text', text }).catch(() => parseRecipeText(text)) : parseRecipeText(text);
      setPendingDraft(draft);
      router.replace('/edit');
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: S.pad, paddingBottom: 60, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Text style={T.h2}>Photograph a recipe</Text>
      <Text style={T.body}>Works on handwritten cards, notebook pages and cookbook pages. You can review and fix everything before saving.</Text>
      {!hasKey ? <Text style={[T.small, { color: C.accent }]}>Add your Anthropic key in Settings to read photos.</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Take photo" icon="camera-outline" style={{ flex: 1 }} onPress={camera} disabled={!!busy} />
        <Button label="Choose photo" icon="images-outline" kind="ghost" style={{ flex: 1 }} onPress={library} disabled={!!busy} />
      </View>
      {busy ? <Text style={[T.body, { color: C.forest, fontWeight: '600' }]}>{busy}</Text> : null}
      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 14 }} />
      <Text style={T.h2}>Paste recipe text</Text>
      <Text style={T.small}>Tip: tap the microphone on your keyboard to dictate, or copy text out of a photo with Google Lens, then paste here.</Text>
      <Field label="Recipe text" multiline value={text} onChangeText={setText} style={{ minHeight: 180 }} placeholder="Paste or dictate here" />
      <Button label="Make a recipe card" icon="sparkles-outline" kind="ghost" onPress={usePaste} disabled={!text.trim() || !!busy} />
    </ScrollView>
  );
}
