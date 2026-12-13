/**
 * On the web the key is kept in this browser only (localStorage). That is less private than a phone's secure store:
 * anyone using this browser profile could read it, so use a key with a spend limit.
 */
const KEY = 'ff:apikey_anthropic';

export async function getApiKey(): Promise<string | null> {
  return globalThis.localStorage.getItem(KEY);
}

export async function setApiKey(value: string | null): Promise<void> {
  const v = value?.trim() || null;
  if (v) globalThis.localStorage.setItem(KEY, v);
  else globalThis.localStorage.removeItem(KEY);
}
