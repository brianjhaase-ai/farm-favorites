/** Talks to the family's shared recipe box. The phone stays the main copy; this brings everyone's recipes together. */
import { applySynced, clearDirty, getDeletes, getDirty, getMember, getMeta, listRecipes, saveRecipe, setDirty, setMeta } from './db';
import { keepPhoto, photoExists, photoUri, readPhotos, restorePhoto } from './photos';
import { base64ToBytes, bytesToBase64, decodeKey, encodeKey, legacyDirty, outgoing, planPull, type Wire } from './syncPlan';
import { compareVersions } from './updates';
import { currentVersion } from './updatesIo';
import type { Recipe } from './types';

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

export type SyncResult = { sent: number; got: number; removed: number; photosSent: number; photosGot: number; photosFailed: number; rejected: number; unreadable: number; total: number; kept: number; outdated: boolean };

export const getSyncKey = () => getMeta('sync_key');
export async function setSyncKey(key: string | null): Promise<void> {
  await setMeta('sync_key', key ?? '');
  await setMeta('sync_seq', '0');
  await setMeta('sync_push', '0'); // joining (or leaving) means everything is sent again once; the box ignores copies it already has
  await setMeta('sync_dirty', ''); // ...so the list of unsent changes is worked out afresh
  await setMeta('photo_want', '');
  await setMeta('photo_scan_v1', '');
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
    res = await fetch(c.url + path, { method: init.method ?? 'GET', body: init.body, signal: ctl.signal, headers: { 'x-family-code': c.code, 'x-app-version': currentVersion(), ...(init.init ? { 'x-family-init': '1' } : {}) } });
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

/** Check a family key against the box. Only "create" may claim a box that has no code yet; "join" never does. */
async function connect(rawKey: string, create: boolean): Promise<void> {
  const c = decodeKey(rawKey);
  if (!c) throw new Error('That does not look like a family key. It starts with FF1.');
  await call(c, '/sync', { method: 'POST', body: JSON.stringify({ since: 0, recipes: [] }), init: create });
  await setSyncKey(rawKey.trim());
}

/** Join with a pasted family key (FF1.…). */
export const joinWithKey = (rawKey: string) => connect(rawKey, false);

/** A fresh family code to hand around: ten letters and digits with no look-alikes, shown as two groups of five. */
export function makeCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(10);
  const g = globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } };
  if (g.crypto?.getRandomValues) g.crypto.getRandomValues(bytes); else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

/** Start a brand-new family box with this code (needs 8 or more letters or digits). Fails if the box already has a code. */
export async function createBox(word: string): Promise<string> {
  const w = normalizeCode(word);
  if (w.length < 8) throw new Error('A new family code needs at least 8 letters or numbers. Tap "Make me a code" for a good one.');
  await connect(encodeKey(BOX_URL, w), true);
  return w;
}

/**
 * Join the family's box with the code word they gave you. The tidy form (lowercase letters and digits) is tried first; if the box was set up
 * with the word typed some other way, that exact spelling is tried too, so nobody is locked out by capitals or spaces.
 */
export async function connectWithWord(word: string): Promise<string> {
  const tidy = normalizeCode(word);
  const exact = word.trim();
  const tries = [...new Set([tidy, exact])].filter((w) => w.length >= 6);
  if (!tries.length) throw new Error('Use at least 6 letters or numbers, like "purplebarn".');
  let lastError: Error | null = null;
  for (const w of tries) {
    try {
      await connect(encodeKey(BOX_URL, w), false);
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

type Page = { recipes: Wire[]; seq: number; more: boolean; members?: FamilyMember[]; total?: number; box?: string; accepted?: number; rejected?: { id: string }[]; minApp?: string };

async function run(boxReset: boolean): Promise<SyncResult | null> {
  const raw = await getSyncKey();
  const c = raw ? decodeKey(raw) : null;
  if (!c) return null;
  const started = Date.now();
  let since = Number((await getMeta('sync_seq')) ?? 0) || 0;
  const res: SyncResult = { sent: 0, got: 0, removed: 0, photosSent: 0, photosGot: 0, photosFailed: 0, rejected: 0, unreadable: 0, total: 0, kept: 0, outdated: false };

  const me = await getMember();
  const all = await listRecipes(); // read once; kept up to date below as pages arrive
  const local = new Map(all.map((r) => [r.id, r]));
  const deletes = await getDeletes();
  let dirty = await getDirty();
  if (!dirty) {
    // A phone from before changes were tracked by name: work out once what is newer than its last send.
    dirty = new Set(legacyDirty(all, deletes, Number((await getMeta('sync_push')) ?? 0) || 0));
    await setDirty([...dirty]);
  }
  if (!(await getMeta('dirty_all_v1'))) {
    // Once: older versions could mark a send as done after it failed, so send everything again. The box ignores copies it already has.
    for (const r of all) dirty.add(r.id);
    for (const id of Object.keys(deletes)) dirty.add(id);
    await setDirty([...dirty]);
    await setMeta('dirty_all_v1', '1');
  }
  let queue: Wire[] = outgoing(all, deletes, dirty);

  // Pictures go first, so a recipe rarely shows up on another phone without them. They can never stop the recipes: failures are remembered and retried next time.
  const pending = new Set(await readList('photo_pending'));
  for (const w of queue) if (!w.deleted) for (const n of (JSON.parse(w.json) as { photos?: string[] }).photos ?? []) pending.add(n);
  if (!(await getMeta('photo_pending_v1'))) {
    for (const r of all) for (const n of r.photos) pending.add(n); // once after joining or upgrading: check every picture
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

  const fresh = new Set<string>(); // recipes that arrived this time: their pictures are fetched below
  for (let guard = 0; guard < 100; guard++) {
    const batch = queue.slice(0, 200);
    queue = queue.slice(200);
    const r = await call<Page>(c, '/sync', { method: 'POST', body: JSON.stringify({ since, recipes: batch, member: me }) });
    if (typeof r.box === 'string') {
      const known = await getMeta('box_id');
      if (known && known !== r.box && !boxReset) {
        // The shared box was recreated or rolled back: forget what we thought it had and send everything again.
        await setMeta('box_id', r.box);
        await setMeta('sync_seq', '0');
        await setMeta('sync_push', '0');
        await setMeta('sync_dirty', '');
        await setMeta('photo_pending_v1', '');
        return run(true);
      }
      if (!known) await setMeta('box_id', r.box);
    }
    if (r.minApp && compareVersions(r.minApp, currentVersion()) > 0) res.outdated = true;
    res.sent += typeof r.accepted === 'number' ? r.accepted : batch.length;
    const bad = new Set((r.rejected ?? []).map((x) => x.id));
    res.rejected += bad.size;
    // The box has these now (or already had something newer), so they no longer need sending, unless changed again meanwhile.
    await clearDirty(Object.fromEntries(batch.filter((w) => !bad.has(w.id)).map((w) => [w.id, w.updatedAt])));
    if (typeof r.total === 'number') res.total = r.total;
    if (r.members) await setMeta('family_members', JSON.stringify(r.members));

    // Apply this page now, so a long first sync keeps its progress if it is cut short.
    const plan = planPull([...local.values()], r.recipes, deletes, dirty);
    res.unreadable += plan.unreadable;
    const expected: Record<string, number> = {};
    for (const rec of plan.upsert) expected[rec.id] = local.get(rec.id)?.updatedAt ?? 0;
    for (const id of plan.remove) expected[id] = local.get(id)?.updatedAt ?? 0;
    const { skipped } = await applySynced(plan.upsert, plan.remove, expected);
    if (!skipped) {
      for (const rec of plan.upsert) { local.set(rec.id, rec); fresh.add(rec.id); }
      for (const id of plan.remove) local.delete(id);
      res.got += plan.upsert.length;
      res.removed += plan.remove.length;
      for (const lost of plan.lost) res.kept += (await keepMine(lost, me?.id ?? '', me?.name ?? '')) ? 1 : 0;
      since = r.seq;
      await setMeta('sync_seq', String(since)); // saved page by page
    } else {
      // Something was edited here while this page was being applied: read the page again next time rather than skip a change.
      for (const rec of plan.upsert) if (!(rec.id in expected) || (local.get(rec.id)?.updatedAt ?? 0) === expected[rec.id]) fresh.add(rec.id);
      break;
    }
    if (!r.more && !queue.length) break;
  }
  await fetchMissingPhotos(c, [...local.values()], fresh, res);
  await setMeta('sync_push', String(started));
  await setMeta('sync_last', String(Date.now()));
  return res;
}

/** My unsent edit lost to someone's newer one: keep what I typed as a private copy, so nothing is silently thrown away. */
async function keepMine(lost: Recipe, myId: string, myName: string): Promise<boolean> {
  try {
    const photos = lost.photos.flatMap((n) => { try { return [keepPhoto(photoUri(n))]; } catch { return []; } });
    await saveRecipe({ ...lost, id: undefined, title: `${lost.title} (your version)`, photos, private: true, editors: [], favorite: false, copiedFrom: lost.id, authorId: myId, authorName: myName, permsAt: 0, createdAt: undefined, updatedAt: undefined });
    return true;
  } catch {
    return false;
  }
}

/** Fetch pictures this phone is missing: those of recipes that just arrived, ones wanted earlier, and (once) everything. A few per sync; a picture not on the box is retried later, not every time. */
async function fetchMissingPhotos(c: Conn, recipes: Recipe[], fresh: Set<string>, res: SyncResult): Promise<void> {
  const want = new Set(await readList('photo_want'));
  const fullScan = !(await getMeta('photo_scan_v1'));
  for (const rec of recipes) if (fullScan || fresh.has(rec.id)) for (const n of rec.photos) want.add(n);
  let fails: Record<string, number> = {};
  try { fails = JSON.parse((await getMeta('photo_fail')) ?? '{}') as Record<string, number>; } catch { fails = {}; }
  const now = Date.now();
  let tries = 0;
  for (const n of [...want]) {
    if (photoExists(n)) { want.delete(n); continue; }
    if (tries >= 30 || (fails[n] ?? 0) > now) continue;
    tries++;
    try {
      const b64 = await call<string>(c, `/photo/${encodeURIComponent(n)}`, { ms: TIMEOUT.photo });
      if (restorePhoto(n, base64ToBytes(b64))) res.photosGot++;
      want.delete(n);
      delete fails[n];
    } catch {
      fails[n] = now + 60 * 60 * 1000; // try again in an hour
    }
  }
  await setMeta('photo_want', JSON.stringify([...want].slice(0, 5000)));
  await setMeta('photo_fail', JSON.stringify(Object.fromEntries(Object.entries(fails).filter(([, t]) => t > now))));
  if (fullScan) await setMeta('photo_scan_v1', '1');
}
