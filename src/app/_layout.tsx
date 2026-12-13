import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initPhotos } from '@/lib/photos';
import { startAutoSync } from '@/lib/syncRunner';
import { FONT_FILES } from '@/ui/fonts';
import { ThemeProvider as AppThemeProvider, useTheme, usePrefsLoader } from '@/ui/theme';
import { UpdatePrompt } from '@/ui/UpdatePrompt';
import { installWebAlert, WebAlertHost } from '@/ui/WebAlert';

SplashScreen.preventAutoHideAsync().catch(() => {});
installWebAlert();

function Shell() {
  const { C } = useTheme();
  const isDark = C.dark;
  const navTheme = {
    ...DefaultTheme, dark: isDark,
    colors: { ...DefaultTheme.colors, background: C.page, card: C.page, text: C.text, border: C.decoration, primary: C.accent },
  };
  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <UpdatePrompt />
      <WebAlertHost />
      <Stack screenOptions={{ headerStyle: { backgroundColor: C.page }, headerTintColor: C.accent, headerShadowVisible: false, contentStyle: { backgroundColor: C.page } }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="recipe/[id]" options={{ title: '' }} />
        <Stack.Screen name="edit" options={{ title: 'Recipe' }} />
        <Stack.Screen name="scan" options={{ title: 'Add a recipe' }} />
        <Stack.Screen name="family" options={{ title: 'Family' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="photo" options={{ title: 'Handwriting' }} />
        <Stack.Screen name="cook/[id]" options={{ title: 'Cooking' }} />
      </Stack>
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts(FONT_FILES);
  const [photosReady, setPhotosReady] = useState(false);
  const { prefs, loaded: prefsLoaded, update } = usePrefsLoader();
  useEffect(() => { initPhotos().finally(() => setPhotosReady(true)); }, []);
  const ready = (loaded || !!error) && photosReady && prefsLoaded; // never block the app on fonts
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  useEffect(() => (ready ? startAutoSync() : undefined), [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <AppThemeProvider prefs={prefs} update={update}>
        <Shell />
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
