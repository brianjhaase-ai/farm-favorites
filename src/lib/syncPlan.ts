/** The rules of the shared recipe box, with no network in them so they can be tested. */
import { isSeedId } from './family';
import { RecipeSchema, type Recipe } from './types';

export type Wire = { id: string; json: string; updatedAt: number; deleted: boolean };
export const KEY_PREFIX = 'FF1.';

const b64url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));

/** One string that holds the box's address and the family code, so it can be texted around and pasted once. */
export function encodeKey(url: string, code: string): string {
  return KEY_PREFIX + b64url(JSON.stringify({ u: url.replace(/\/+$/, ''), c: code }));
}

export function decodeKey(raw: string): { url: string; code: string } | null {
  try {
    const t = raw.trim();
    if (!t.startsWith(KEY_PREFIX)) return null;
    const v = JSON.parse(unb64url(t.slice(KEY_PREFIX.length))) as { u?: unknown; c?: unknown };
    if (typeof v.u !== 'string' || typeof v.c !== 'string' || !/^(https:\/\/|http:\/\/localhost)/.test(v.u) || v.c.length < 6) return null;
    return { url: v.u, code: v.c };
  } catch {
    return null;
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** A starter recipe nobody has edited stays off the box: every phone already has it. */
const untouchedSeed = (r: Recipe) => isSeedId(r.id) && r.createdAt === r.updatedAt;

/** What this phone has changed since the last time it synced: edited recipes and deletions. */
export function outgoing(recipes: Recipe[], deletes: Record<string, number>, lastPush: number): Wire[] {
  const out: Wire[] = [];
  for (const r of recipes) {
    if (r.updatedAt <= lastPush || untouchedSeed(r)) continue;
    // A private recipe never goes to the family. If it was shared before it was made private, tell the box to drop it.
    if (r.private) out.push({ id: r.id, json: '{}', updatedAt: r.updatedAt, deleted: true });
    else out.push({ id: r.id, json: JSON.stringify({ ...r, favorite: false }), updatedAt: r.updatedAt, deleted: false });
  }
  for (const [id, at] of Object.entries(deletes)) if (at > lastPush) out.push({ id, json: '{}', updatedAt: at, deleted: true });
  return out;
}

export type PullPlan = { upsert: Recipe[]; remove: string[]; unreadable: number };

/**
 * Apply what the box sent. The newer edit wins. Your own heart (favorite) never travels, so it stays as you left it.
 * A recipe you deleted does not come back unless someone edited it after you deleted it.
 */
export function planPull(local: Recipe[], incoming: Wire[], deletes: Record<string, number>): PullPlan {
  const byId = new Map(local.map((r) => [r.id, r]));
  const plan: PullPlan = { upsert: [], remove: [], unreadable: 0 };
  // If one pull holds several records for the same recipe, only the newest one counts (the later one if they tie).
  const latest = new Map<string, Wire>();
  for (const w of incoming) if (w.updatedAt >= (latest.get(w.id)?.updatedAt ?? -1)) latest.set(w.id, w);
  for (const w of latest.values()) {
    const cur = byId.get(w.id);
    if (w.deleted) {
      if (cur && w.updatedAt > cur.updatedAt) plan.remove.push(w.id);
      continue;
    }
    let rec: Recipe;
    try {
      const p = RecipeSchema.safeParse(JSON.parse(w.json));
      if (!p.success) { plan.unreadable++; continue; }
      rec = p.data;
    } catch {
      plan.unreadable++;
      continue;
    }
    if (rec.id !== w.id) { plan.unreadable++; continue; }
    if ((deletes[w.id] ?? 0) >= w.updatedAt) continue;
    if (!cur) plan.upsert.push({ ...rec, favorite: false });
    else if (w.updatedAt > cur.updatedAt) plan.upsert.push({ ...rec, favorite: cur.favorite });
  }
  return plan;
}
