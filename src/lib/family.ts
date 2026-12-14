/** Sharing recipes with family: who posted what, and how packs and backups merge into this phone. */
import type { Recipe } from './types';

export type Member = { id: string; name: string };

/** The two starter recipes (and any future ones) belong to the app, not to a person. */
export const isSeedId = (id: string) => id.startsWith('seed-');

/** A recipe is "mine" if I posted it, or it predates names (no author yet) and is not a starter recipe. */
export const isMine = (r: Pick<Recipe, 'id' | 'authorId'>, me: Member | null) =>
  r.authorId ? r.authorId === me?.id : !isSeedId(r.id);

/** Anyone who may be allowed to edit: "*" in a recipe's editors list means the whole family. */
export const EVERYONE = '*';

/**
 * Who may change a recipe: whoever posted it, and anyone the poster allowed (named, or everyone).
 * Everyone else gets "Make my copy". This is a family courtesy inside the app, not a lock: there are no logins.
 */
export const canEdit = (r: Pick<Recipe, 'id' | 'authorId' | 'editors'>, me: Member | null) =>
  !r.authorId || r.authorId === me?.id || (!!me && (r.editors.includes(EVERYONE) || r.editors.includes(me.id)));

/** Stamp my name on recipes I posted that do not have one yet. Returns only the ones that changed. */
export function stampMine(recipes: Recipe[], me: Member): Recipe[] {
  return recipes
    .filter((r) => !isSeedId(r.id) && (!r.authorId || (r.authorId === me.id && r.authorName !== me.name)))
    .map((r) => ({ ...r, authorId: me.id, authorName: me.name }));
}

/** What goes into a family pack: my own, non-private, non-starter recipes. */
export function packRecipes(recipes: Recipe[], me: Member): Recipe[] {
  const stamped = new Map(stampMine(recipes, me).map((r) => [r.id, r]));
  return recipes.map((r) => stamped.get(r.id) ?? r).filter((r) => !r.private && !isSeedId(r.id) && r.authorId === me.id);
}

/** Authors present in a list, for the "Posted by" filter. */
export function authorsOf(recipes: Pick<Recipe, 'authorId' | 'authorName'>[]): { id: string; name: string }[] {
  const m = new Map<string, string>();
  for (const r of recipes) if (r.authorId && r.authorName && !m.has(r.authorId)) m.set(r.authorId, r.authorName);
  return [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

export type MergePlan = { add: Recipe[]; update: Recipe[]; unchanged: number; skippedDeleted: number; skippedMine: number };

/** A starter recipe nobody has edited: it must never beat a real copy coming from a backup. */
const untouchedSeed = (r: Recipe) => isSeedId(r.id) && r.createdAt === r.updatedAt;

/**
 * Decide what to do with incoming recipes.
 *  - "restore" (your own backup): missing ones are added, and the newer copy wins. An untouched starter recipe always loses.
 *  - "pack" (from family): new ones are added unless you deleted them before; a newer copy from the same author updates yours,
 *    but your own heart and tags stay; your own recipes and personal copies are never overwritten.
 */
export function planMerge(local: Recipe[], incoming: Recipe[], mode: 'restore' | 'pack', opts: { me?: Member | null; deleted?: Iterable<string> } = {}): MergePlan {
  const byId = new Map(local.map((r) => [r.id, r]));
  const deleted = new Set(opts.deleted ?? []);
  const plan: MergePlan = { add: [], update: [], unchanged: 0, skippedDeleted: 0, skippedMine: 0 };
  for (const inc of incoming) {
    const cur = byId.get(inc.id);
    if (!cur) {
      if (mode === 'pack' && deleted.has(inc.id)) plan.skippedDeleted++;
      else if (mode === 'pack' && inc.authorId && inc.authorId === opts.me?.id) plan.skippedMine++; // my own recipe coming back from a relative's pack
      else plan.add.push(inc);
      continue;
    }
    if (mode === 'restore') {
      if (untouchedSeed(cur) || inc.updatedAt > cur.updatedAt) plan.update.push({ ...inc, photos: [...new Set([...inc.photos, ...cur.photos])] });
      else plan.unchanged++;
      continue;
    }
    if (cur.authorId && cur.authorId === opts.me?.id) { plan.skippedMine++; continue; }
    if (cur.authorId === inc.authorId && inc.updatedAt > cur.updatedAt) plan.update.push({ ...inc, favorite: cur.favorite, tags: cur.tags, private: cur.private });
    else plan.unchanged++;
  }
  return plan;
}

/** A personal copy of someone else's recipe. It starts private (on this phone only); share it from the editor if you want. */
export function copyOf(r: Recipe, me: Member, newId: string, now: number): Recipe {
  return { ...r, id: newId, authorId: me.id, authorName: me.name, copiedFrom: r.id, favorite: false, private: true, editors: [], permsAt: 0, createdAt: now, updatedAt: now };
}

/** A short file name for a pack: farm-favorites-from-sue-2026-12-13.zip */
export function packFileName(name: string, day: string, ext = 'zip'): string {
  const who = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'family';
  return `farm-favorites-from-${who}-${day}.${ext}`;
}

/** Trim a name the way the editor wants it. */
export const cleanName = (n: string) => n.replace(/\s+/g, ' ').trim().slice(0, 30);

/** The fields only the poster may change: who owns it, who may edit it, whether it is private. */
export const PERM_FIELDS = ['authorId', 'authorName', 'editors', 'private', 'permsAt'] as const;
export const permsOf = (r: Recipe) => ({ authorId: r.authorId, authorName: r.authorName, editors: r.editors, private: r.private, permsAt: r.permsAt });
export const samePerms = (a: Recipe, b: Recipe) => a.authorId === b.authorId && a.authorName === b.authorName && a.private === b.private && a.editors.length === b.editors.length && a.editors.every((x) => b.editors.includes(x));

/**
 * What a save may change. Only the poster (or a recipe nobody owns) can change the permission fields;
 * anyone else's save keeps the stored ones. When the poster changes them, the change is dated so it beats older settings everywhere.
 */
export function guardPerms(next: Recipe, stored: Recipe | null, me: Member | null, now: number): Recipe {
  if (!stored) return next;
  const mine = !stored.authorId || stored.authorId === me?.id;
  if (!mine) return { ...next, ...permsOf(stored) };
  return samePerms(next, stored) ? { ...next, permsAt: stored.permsAt } : { ...next, permsAt: Math.max(now, stored.permsAt + 1) };
}

/** When two copies of a recipe meet, the text of the newer edit wins, but the permission fields come from whichever side set them last. */
export function mergePerms(incoming: Recipe, cur: Recipe | undefined): Recipe {
  return cur && cur.permsAt > incoming.permsAt ? { ...incoming, ...permsOf(cur) } : incoming;
}

/** Two recipes say the same thing (ignoring edit times and hearts). */
export const sameContent = (a: Recipe, b: Recipe) => JSON.stringify({ ...a, updatedAt: 0, favorite: false, createdAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0, favorite: false, createdAt: 0 });
