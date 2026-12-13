import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { isSafePhotoName } from '@/lib/backup';
import { photoUri } from '@/lib/photos';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';

const ZOOMS = [1, 2, 3, 4];

/** The original handwriting, full screen. Zoom with the buttons, then drag to look around. */
export default function PhotoViewer() {
  const { C } = useTheme();
  const { name } = useLocalSearchParams<{ name: string }>();
  const { width, height } = useWindowDimensions();
  const [aspect, setAspect] = useState(0.75); // height / width, until the real size is known
  const [zoom, setZoom] = useState(0);
  const safe = isSafePhotoName(String(name));
  const uri = photoUri(safe ? String(name) : 'missing.jpg'); // a name with a path in it is never opened

  useEffect(() => {
    Image.getSize(uri, (w, h) => { if (w > 0) setAspect(h / w); }, () => {});
  }, [uri]);

  const fitW = Math.min(width, (height - 160) / aspect); // whole page fits on screen at 1x
  const w = fitW * ZOOMS[zoom];
  const btn = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void, disabled: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={8}
      style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}>
      <Ionicons name={icon} size={28} color="#fff" />
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: '#1d1612' }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center', justifyContent: 'center', flexGrow: 1 }} maximumZoomScale={1}>
        <ScrollView horizontal contentContainerStyle={{ alignItems: 'center', justifyContent: 'center', minWidth: width }}>
          <Image source={{ uri }} accessibilityLabel="Original handwritten recipe" style={{ width: w, height: w * aspect }} resizeMode="contain" />
        </ScrollView>
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, padding: 14, backgroundColor: '#1d1612' }}>
        {btn('Zoom out', 'remove', () => setZoom((z) => Math.max(0, z - 1)), zoom === 0)}
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600', minWidth: 48, textAlign: 'center' }}>{ZOOMS[zoom]}×</Text>
        {btn('Zoom in', 'add', () => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1)), zoom === ZOOMS.length - 1)}
      </View>
    </View>
  );
}
