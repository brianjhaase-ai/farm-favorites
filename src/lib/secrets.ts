import * as SecureStore from 'expo-secure-store';

/** The Anthropic key lives in the phone's secure store only. It is used to read handwritten recipes. */
const KEY = 'apikey_anthropic';
let mem: string | null | undefined;

export async function getApiKey(): Promise<string | null> {
  if (mem !== undefined) return mem;
  mem = await SecureStore.getItemAsync(KEY);
  return mem;
}

export async function setApiKey(value: string | null): Promise<void> {
  const v = value?.trim() || null;
  if (v) await SecureStore.setItemAsync(KEY, v);
  else await SecureStore.deleteItemAsync(KEY);
  mem = v;
}
