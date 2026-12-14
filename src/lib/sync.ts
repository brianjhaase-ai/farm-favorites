/** Talks to the family's shared recipe box. The phone stays the main copy; this brings everyone's recipes together. */
import { applySynced, getDeletes, getMember, getMeta, listRecipes, setMeta } from './db';
import { photoExists, readPhotos, restorePhoto } from './photos';
import { base64ToBytes, bytesToBase64, decodeKey, encodeKey, outgoing, planPull, type Wire } from './syncPlan';

/** Where our family's shared box lives (a free Cloudflare Worker). */
export const BOX_URL = process.env.EXPO_PUBLIC_BOX_URL ?? 'https://family-favorites-sync.haase-family.workers.dev';

export type FamilyMember = { id: string; name: string };

/** Everyone who has joined the shared box, as last seen. */
export async function getFamilyMembers(): Promise<FamilyMember[]> {
  try {
    const v = JSON.parse((await getMeta('family_members')) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((m): m is FamilyMember => !!m && typeof m.id === 'string' && typeof m.name === 'string') : [];
  } catch {
    return [];
  }
}

export type SyncResult = { sent: number; got: number; removed: number; photosSent: number; photosGot: number; photosFailed: number; rejected: number; unreadable: number; total: number };

export const getSyncKey = () => getMeta('sync_key');
export async function setSyncKey(key: string | null): Promise<void> {
  await setMeta('sync_key', key ?? '');
  await setMeta('sync_seq', '0');
  await setMeta('sync_push', '0'); // joining (or leaving) means everything is sent again once; the box ignores copies it already has
  await setMeta('photo_pending_v1', ''); // ...and every picture is checked again
  await setMeta('box_id', '');
}

type Conn = { url: string; code: string };
const TIMEOUT = { quick: 20_000, photo: 60_000 };
async function call<T>(c: Conn, path: string, init: { method?: string; body?: string; init?: boolean; ms?: number } = {}): Promise<T> {
  let res: Response;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), init.ms ?? TIMEOUT.quick);
  try {
    res = await fetch(c.url + path, { method: init.method ?? 'GET', body: init.body, signal: ctl.signal, headers: { 'x-family-code': c.code, ...(init.init ? { 'x-family-init': '1' } : {}) } });
  } catch {
    throw new Error(ctl.signal.aborted ? 'The shared box did not answer in time. Try again in a minute.' : 'Could not reach the shared box. Check your internet connection.');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let msg = '';
    try { msg = ((await res.json()) as { error?: string }).error ?? ''; } catch { /* not json */ }
    throw new Error(msg || `The shared box answered with an error (${res.status}).`);
  }
  return (path.startsWith('/photo/') && !init.method ? ((await res.text()) as unknown) : await res.json()) as T;
}

/** Code words are lowercase letters and digits only, so every phone and browser sends exactly the same thing. */
export const normalizeCode = (raw: string) => raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

/** Check a family key against the box. The first phone to use a new box sets its code; later phones must match. */
export async function connect(rawKey: string, firstPhone: boolean): Promise<void> {
  const c = decodeKey(rawKey);
  if (!c) throw new Error('That does not look like a family key. It starts with FF1.');
  await call(c, '/sync', { method: 'POST', body: JSON.stringify({ since: 0, recipes: [] }), init: firstPhone });
  await setSyncKey(rawKey.trim());
}

/**
 * Connect with a typed code word. The tidy form (lowercase letters and digits) is tried first; if the box was set up with
 * the word typed some other way, that exact spelling is tried too, so nobody is locked out by capitals or spaces.
 */
export async function connectWithWord(word: string): Promise<string> {
  const tidy = normalizeCode(word);
  const exact = word.trim();
  const tries = [...new Set([tidy, exact])].filter((w) => w.length >= 6);
  if (!tries.length) throw new Error('Use at least 6 letters or numbers, like "purplebarn".');
  let lastError: Error | null = null;
  for (const w of tries) {
    try {
      await connect(encodeKey(BOX_URL, w), true);
      return w;
    } catch (e) {
      lastError = e as Error;
      if (!/wrong family code/i.test(lastError.message)) throw lastError;
    }
  }
  throw lastError ?? new Error('Wrong family code.');
}

export { encodeKey };

let running: Promise<SyncResult | null> | null = null;
let again = false;

/** Send my changes, bring everyone else's. Returns null if no box is set up. One at a time; a request made mid-sync runs once more after. */
export function syncNow(): Promise<SyncResult | null> {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      let r = await run(false);
      while (again) { again = false; r = (await run(false)) ?? r; }
      return r;
    } finally {
      running = null;
      again = false;
    }
  })();
  return running;
}

const readList = async (key: string): Promise<string[]> => {
  try {
    const v = JSON.parse((await getMeta(key)) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

async function run(boxReset: boolean): Promise<SyncResult | null> {
  const raw = await getSyncKey();
  const c = raw ? decodeKey(raw) : null;
  if (!c) return null;
  const started = Date.now();
  const lastPush = Number((await getMeta('sync_push')) ?? 0) || 0;
  let since = Number((await getMeta('sync_seq')) ?? 0) || 0;
  const res: SyncResult = { sent: 0, got: 0, removed: 0, photosSent: 0, photosGot: 0, photosFailed: 0, rejected: 0, unreadable: 0, total: 0 };

  const me = await getMember();
  const recipes = await listRecipes();
  const deletes = await getDeletes();
  let queue: Wire[] = outgoing(recipes, deletes, lastPush);

  // Pictures go first, so a recipe rarely shows up on another phone without them. They can never stop the recipes: failures are remembered and retried next time.
  const pending = new Set(await readList('photo_pending'));
  for (const w of queue) if (!w.deleted) for (const n of (JSON.parse(w.json) as { photos?: string[] }).photos ?? []) pending.add(n);
  if (!(await getMeta('photo_pending_v1'))) {
    for (const r of recipes) for (const n of r.photos) pending.add(n); // once after joining or upgrading: check every picture
    await setMeta('photo_pending_v1', '1');
  }
  try {
    const names = [...pending].filter(photoExists);
    for (const n of pending) if (!photoExists(n)) pending.delete(n);
    const missing: string[] = [];
    for (let i = 0; i < names.length; i += 500) {
      const r = await call<{ missing: string[] }>(c, '/photos/missing', { method: 'POST', body: JSON.stringify({ names: names.slice(i, i + 500) }) });
      missing.push(...r.missing);
    }
    const have = new Set(missing);
    for (const n of names) if (!have.has(n)) pending.delete(n); // the box already has it
    for (const name of missing) {
      try {
        const b = (await readPhotos([name])).get(name); // one at a time, so a big library never fills the phone's memory
        if (!b) { pending.delete(name); continue; }
        await call(c, `/photo/${encodeURIComponent(name)}`, { method: 'PUT', body: bytesToBase64(b), ms: TIMEOUT.photo });
        pending.delete(name);
        res.photosSent++;
      } catch (e) {
        res.photosFailed++;
        if (/too big/i.test((e as Error).message)) pending.delete(name); // retrying cannot help
      }
    }
  } catch {
    res.photosFailed++;
  }
  await setMeta('photo_pending', JSON.stringify([...pending].slice(0, 5000)));

  const incomingAll: Wire[] = [];
  for (let guard = 0; guard < 100; guard++) {
    const batch = queue.slice(0, 200);
    queue = queue.slice(200);
    const r = await call<{ recipes: Wire[]; seq: number; more: boolean; members?: FamilyMember[]; total?: number; box?: string; accepted?: number; rejected?: unknown[] }>(c, '/sync', { method: 'POST', body: JSON.stringify({ since, recipes: batch, member: me }) });
    if (typeof r.box === 'string') {
      const known = await getMeta('box_id');
      if (known && known !== r.box && !boxReset) {
        // The shared box was recreated or rolled back: forget what we thought it had and send everything again.
        await setMeta('box_id', r.box);
        await setMeta('sync_seq', '0');
        await setMeta('sync_push', '0');
        await setMeta('photo_pending_v1', '');
        return run(true);
      }
      if (!known) await setMeta('box_id', r.box);
    }
    res.sent += typeof r.accepted === 'number' ? r.accepted : batch.length;
    res.rejected += r.rejected?.length ?? 0;
    if (typeof r.total === 'number') res.total = r.total;
    if (r.members) await setMeta('family_members', JSON.stringify(r.members));
    incomingAll.push(...r.recipes);
    since = r.seq;
    if (!r.more && !queue.length) break;
  }

  const local = await listRecipes();
  const plan = planPull(local, incomingAll, deletes);
  res.unreadable = plan.unreadable;
  await applySynced(plan.upsert, plan.remove);
  res.got = plan.upsert.length;
  res.removed = plan.remove.length;

  // Fetch pictures this phone is missing (new arrivals, and ones that failed before). A few at a time; a picture that is not on the box is retried later, not every sync.
  let fails: Record<string, number> = {};
  try { fails = JSON.parse((await getMeta('photo_fail')) ?? '{}') as Record<string, number>; } catch { fails = {}; }
  const now = Date.now();
  let tries = 0;
  for (const rec of await listRecipes()) {
    for (const n of rec.photos) {
      if (photoExists(n) || tries >= 30 || (fails[n] ?? 0) > now) continue;
      tries++;
      try {
        const b64 = await call<string>(c, `/photo/${encodeURIComponent(n)}`, { ms: TIMEOUT.photo });
        if (restorePhoto(n, base64ToBytes(b64))) res.photosGot++;
        delete fails[n];
      } catch {
        fails[n] = now + 60 * 60 * 1000; // try again in an hour
      }
    }
  }
  await setMeta('photo_fail', JSON.stringify(Object.fromEntries(Object.entries(fails).filter(([, t]) => t > now))));
  await setMeta('sync_seq', String(since));
  await setMeta('sync_push', String(started));
  await setMeta('sync_last', String(Date.now()));
  return res;
}
