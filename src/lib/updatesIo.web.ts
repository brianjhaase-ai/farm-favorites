import Constants from 'expo-constants';
import type { UpdateInfo } from './updates';

/** The web app is always the newest version when you open it, so there is nothing to install. */
export const currentVersion = (): string => Constants.expoConfig?.version ?? '0.0.0';
export const checkNow = async (): Promise<UpdateInfo | null> => null;
export const checkDetailed = async (): Promise<{ current: string; latest: UpdateInfo | null; newer: boolean }> => ({ current: currentVersion(), latest: null, newer: false });
export async function downloadAndInstall(): Promise<void> {
  throw new Error('The web app updates itself. Just reload the page.');
}
