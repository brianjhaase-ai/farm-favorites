import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initPhotos } from '@/lib/photos';
import { FONT_FILES } from '@/ui/fonts';
import { C } from '@/ui/theme';
import { UpdatePrompt } from '@/ui/UpdatePrompt';
import { installWebAlert, WebAlertHost } from '@/ui/WebAlert';

SplashScreen.preventAutoHideAsync().catch(() => {});
installWebAlert();

const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C.bg, card: C.bg, text: C.ink, border: C.line, primary: C.primary } };

export default function RootLayout() {
  const [loaded, error] = useFonts(FONT_FILES);
  const [photosReady, setPhotosReady] = useState(false);
  useEffect(() => { initPhotos().finally(() => setPhotosReady(true)); }, []);
  const ready = (loaded || !!error) && photosReady; // never block the app on fonts
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <StatusBar style="dark" />
        <UpdatePrompt />
        <WebAlertHost />
        <Stack screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTintColor: C.primary, headerShadowVisible: false, contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="recipe/[id]" options={{ title: '' }} />
          <Stack.Screen name="edit" options={{ title: 'Recipe' }} />
          <Stack.Screen name="scan" options={{ title: 'Add a recipe' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="photo" options={{ title: 'Handwriting' }} />
          <Stack.Screen name="cook/[id]" options={{ title: 'Cooking' }} />
        </Stack>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
