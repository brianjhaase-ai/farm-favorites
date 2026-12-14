import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { checkForUpdate, compareVersions, fetchLatest, type UpdateInfo } from './updates';

export function currentVersion(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}

export function checkNow(): Promise<UpdateInfo | null> {
  // Test builds (0.0.N) are signed with a throwaway key; a real release could not install over them.
  if (currentVersion().startsWith('0.0.')) return Promise.resolve(null);
  return checkForUpdate(currentVersion());
}

/** For the manual button: says what you have and what is newest, so "no update" is never a mystery. */
export async function checkDetailed(): Promise<{ current: string; latest: UpdateInfo | null; newer: boolean }> {
  const current = currentVersion();
  const latest = await fetchLatest();
  return { current, latest, newer: !!latest && !current.startsWith('0.0.') && compareVersions(latest.version, current) > 0 };
}

/**
 * Download the APK into the app's cache and hand it to Android's installer.
 * Android then shows its own "Install update?" confirmation (required by the OS).
 */
export async function downloadAndInstall(info: UpdateInfo): Promise<void> {
  const target = new File(Paths.cache, info.apkName);
  if (target.exists) target.delete();
  // A phone's connection often drops for a moment (mobile data, changing towers), so try three times before giving up.
  let file: File | null = null;
  let lastError = '';
  for (let attempt = 0; attempt < 3 && !file; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, attempt * 3000));
    try {
      if (target.exists) target.delete();
      file = await File.downloadFileAsync(info.apkUrl, target);
    } catch (e) {
      lastError = (e as Error).message;
    }
  }
  if (!file) {
    throw new Error(/resolve host|UnknownHost|network|timeout|connect/i.test(lastError)
      ? 'Your phone could not reach the internet just now. Move to Wi-Fi or a spot with better signal and tap Try again.'
      : lastError);
  }
  const FLAG_GRANT_READ_URI_PERMISSION = 1;
  const FLAG_ACTIVITY_NEW_TASK = 0x10000000;
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: file.contentUri,
    type: 'application/vnd.android.package-archive',
    flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
  });
}
