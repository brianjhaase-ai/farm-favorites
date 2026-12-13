import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { setDraftPhoto, setPendingDraft, takePendingPhoto } from '@/lib/draftStore';
import { parseRecipeText } from '@/lib/format';
import { prepareImage } from '@/lib/photos';
import { readRecipe } from '@/lib/scan';
import { getApiKey } from '@/lib/secrets';
import { Button, Field } from '@/ui/components';
import { Text } from '@/ui/Text';
import { S, useTheme } from '@/ui/theme';

export default function ScanScreen() {
  const { C, T } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [hasKey, setHasKey] = useState(true);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  useEffect(() => {
    getApiKey().then((k) => setHasKey(!!k)).catch(() => {});
    const waiting = takePendingPhoto();
    if (waiting) void handlePhoto(waiting);
  }, []);

  async function handlePhoto(uri: string, size?: { width: number; height: number }) {
    const key = await getApiKey();
    if (!key) { Alert.alert('Add your key first', 'Reading handwriting needs an Anthropic key. Add it in Settings, or paste the recipe text below.'); return; }
    setBusy('Reading your recipe…');
    try {
      const img = await prepareImage(uri, 1568, true, size);
      const draft = await readRecipe(key, { kind: 'image', base64: img.base64, mediaType: 'image/jpeg' });
      if (!alive.current) return; // you left the screen while it was reading
      setPendingDraft(draft);
      setDraftPhoto(img.uri); // copied to permanent storage only when the recipe is saved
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
    if (!res.canceled) await handlePhoto(res.assets[0].uri, res.assets[0]);
  };
  const library = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!res.canceled) await handlePhoto(res.assets[0].uri, res.assets[0]);
  };

  const usePaste = async () => {
    if (!text.trim()) return;
    const key = await getApiKey();
    setBusy('Organizing your recipe…');
    try {
      // A rejected key or a rate limit is worth telling about; only trouble reaching Claude falls back to the simple reader.
      const draft = key
        ? await readRecipe(key, { kind: 'text', text }).catch((e: Error) => {
            if (/key was rejected|Too many requests/.test(e.message)) throw e;
            return parseRecipeText(text);
          })
        : parseRecipeText(text);
      if (!alive.current) return;
      setPendingDraft(draft);
      router.replace('/edit');
    } catch (e) {
      Alert.alert('Could not read the text', (e as Error).message);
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
      {busy ? <Text style={[T.body, { color: C.accent, fontWeight: '600' }]}>{busy}</Text> : null}
      <View style={{ height: 1, backgroundColor: C.decoration, marginVertical: 14 }} />
      <Text style={T.h2}>Paste recipe text</Text>
      <Text style={T.small}>Tip: tap the microphone on your keyboard to dictate, or copy text out of a photo with Google Lens, then paste here.</Text>
      <Field label="Recipe text" multiline value={text} onChangeText={setText} style={{ minHeight: 180 }} placeholder="Paste or dictate here" />
      <Button label="Make a recipe card" icon="sparkles-outline" kind="ghost" onPress={usePaste} disabled={!text.trim() || !!busy} />
    </ScrollView>
  );
}
