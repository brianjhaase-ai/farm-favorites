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

export type SyncResult = { sent: number; got: number; removed: number; photosSent: number; photosGot: number; photosFailed: number; unreadable: number; total: number };

export const getSyncKey = () => getMeta('sync_key');
export async function setSyncKey(key: string | null): Promise<void> {
  await setMeta('sync_key', key ?? '');
  await setMeta('sync_seq', '0');
  await setMeta('sync_push', '0'); // joining (or leaving) means everything is sent again once; the box ignores copies it already has
}

type Conn = { url: string; code: string };
async function call<T>(c: Conn, path: string, init: { method?: string; body?: string; init?: boolean } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(c.url + path, { method: init.method ?? 'GET', body: init.body, headers: { 'x-family-code': c.code, ...(init.init ? { 'x-family-init': '1' } : {}) } });
  } catch {
    throw new Error('Could not reach the shared box. Check your internet connection.');
  }
  if (!res.ok) {
    let msg = '';
    try { msg = ((await res.json()) as { error?: string }).error ?? ''; } catch { /* not json */ }
    throw new Error(msg || `The shared box answered with an error (${res.status}).`);
  }
  return (path.startsWith('/photo/') && !init.method ? ((await res.text()) as unknown) : await res.json()) as T;
}

/** Check a family key against the box. The first phone to use a new box sets its code; later phones must match. */
export async function connect(rawKey: string, firstPhone: boolean): Promise<void> {
  const c = decodeKey(rawKey);
  if (!c) throw new Error('That does not look like a family key. It starts with FF1.');
  await call(c, '/sync', { method: 'POST', body: JSON.stringify({ since: 0, recipes: [] }), init: firstPhone });
  await setSyncKey(rawKey.trim());
}

export { encodeKey };

let running: Promise<SyncResult | null> | null = null;

/** Send my changes, bring everyone else's. Returns null if no box is set up. One at a time. */
export function syncNow(): Promise<SyncResult | null> {
  running ??= run().finally(() => { running = null; });
  return running;
}

async function run(): Promise<SyncResult | null> {
  const raw = await getSyncKey();
  const c = raw ? decodeKey(raw) : null;
  if (!c) return null;
  const started = Date.now();
  const lastPush = Number((await getMeta('sync_push')) ?? 0) || 0;
  let since = Number((await getMeta('sync_seq')) ?? 0) || 0;
  const res: SyncResult = { sent: 0, got: 0, removed: 0, photosSent: 0, photosGot: 0, photosFailed: 0, unreadable: 0, total: 0 };

  const me = await getMember();
  const recipes = await listRecipes();
  const deletes = await getDeletes();
  let queue: Wire[] = outgoing(recipes, deletes, lastPush);

  // Pictures go first, so a recipe never shows up on another phone without them.
  const names = [...new Set(queue.filter((w) => !w.deleted).flatMap((w) => (JSON.parse(w.json) as { photos?: string[] }).photos ?? []))].filter(photoExists);
  if (names.length) {
    try {
      const { missing } = await call<{ missing: string[] }>(c, '/photos/missing', { method: 'POST', body: JSON.stringify({ names }) });
      const bytes = await readPhotos(missing);
      for (const [name, b] of bytes) {
        try {
          await call(c, `/photo/${encodeURIComponent(name)}`, { method: 'PUT', body: bytesToBase64(b) });
          res.photosSent++;
        } catch { res.photosFailed++; } // one bad picture must never keep the recipes from being shared
      }
    } catch { res.photosFailed++; }
  }

  const incomingAll: Wire[] = [];
  for (let guard = 0; guard < 50; guard++) {
    const batch = queue.slice(0, 200);
    queue = queue.slice(200);
    const r = await call<{ recipes: Wire[]; seq: number; more: boolean; members?: FamilyMember[]; total?: number }>(c, '/sync', { method: 'POST', body: JSON.stringify({ since, recipes: batch, member: me }) });
    if (typeof r.total === 'number') res.total = r.total;
    if (r.members) await setMeta('family_members', JSON.stringify(r.members));
    res.sent += batch.length;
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

  // Fetch any picture this phone is missing (new arrivals, and ones that failed last time). A few at a time.
  let tries = 0;
  for (const rec of await listRecipes()) {
    for (const n of rec.photos) {
      if (photoExists(n) || tries >= 30) continue;
      tries++;
      try {
        const b64 = await call<string>(c, `/photo/${encodeURIComponent(n)}`);
        if (restorePhoto(n, base64ToBytes(b64))) res.photosGot++;
      } catch { /* the recipe is here; the picture can follow */ }
    }
  }
  await setMeta('sync_seq', String(since));
  await setMeta('sync_push', String(started));
  await setMeta('sync_last', String(Date.now()));
  return res;
}
