import type { ExpoConfig } from 'expo/config';

// Version comes from the release tag in CI (APP_VERSION=1.2.3, VERSION_CODE=1002003).
const version = process.env.APP_VERSION ?? require('./package.json').version;
const [maj, min, pat] = version.split('.').map((n: string) => parseInt(n, 10) || 0);
const versionCode = parseInt(process.env.VERSION_CODE ?? '', 10) || maj * 1000000 + min * 1000 + pat;

const config: ExpoConfig = {
  name: 'Family Favorites',
  slug: 'farm-favorites',
  version,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'farmfavorites',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#f4f1e4',
  android: {
    package: 'com.haasewald.farmfavorites',
    versionCode,
    adaptiveIcon: { backgroundColor: '#3f6b3a', foregroundImage: './assets/images/android-icon-foreground.png', monochromeImage: './assets/images/android-icon-monochrome.png' },
    predictiveBackGestureEnabled: false,
    // Lets the app hand a downloaded update to Android's installer (you still confirm it).
    permissions: ['android.permission.REQUEST_INSTALL_PACKAGES', 'android.permission.CAMERA', 'android.permission.POST_NOTIFICATIONS', 'android.permission.VIBRATE', 'android.permission.USE_EXACT_ALARM'],
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-secure-store',
    ['expo-notifications', { defaultChannel: 'timers' }],
    ['expo-image-picker', { cameraPermission: 'Family Favorites uses the camera to photograph recipe cards.', photosPermission: false }],
    ['expo-splash-screen', { backgroundColor: '#f4f1e4', image: './assets/images/splash-icon.png', imageWidth: 160 }],
  ],
  web: { bundler: 'metro', output: 'single', favicon: './assets/images/favicon.png', name: 'Family Favorites', shortName: 'Family Favorites', backgroundColor: '#f4f1e4', themeColor: '#3f6b3a' },
  // The web app lives under /farm-favorites on GitHub Pages; the build sets EXPO_BASE_URL.
  experiments: { typedRoutes: false, baseUrl: process.env.EXPO_BASE_URL || undefined },
};

export default config;
