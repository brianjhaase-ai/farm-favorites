import { notifyLocalEdit } from './changes';
import { SEED_RECIPES } from '../data/seedRecipes';
import { cleanName, copyOf, isSeedId, stampMine, type MergePlan, type Member } from './family';
import { pendingSeeds, repairSeed } from './seed';
import { keepPhoto, photoUri } from './photos';
import { getStore } from './store';
import type { Store } from './storeTypes';
import { RecipeSchema, type Recipe, type RecipeDraft } from './types';

let ready: Promise<Store> | null = null;

/** The store, with the starter recipes loaded the first time. */
function getDb(): Promise<Store> {
  ready ??= (async () => {
    const st = await getStore();
    await loadSeeds(st);
    await migrateOrigins(st);
    return st;
  })().catch((e) => {
    ready = null; // let the next call try again instead of failing until the app restarts
    throw e;
  });
  return ready;
}

/** Load starter recipes once per phone; remember which so deleted ones stay deleted. */
async function loadSeeds(db: Store) {
  const row = await db.getMeta('seeded_ids');
  let loaded: string[] = [];
  try {
    const v = row ? (JSON.parse(row) as unknown) : [];
    loaded = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    loaded = []; // a damaged note must not lock the whole app
  }
  // Bring starter recipes shipped with older text up to date (see repairSeed). Once only, so it never overwrites later edits.
  if (!(await db.getMeta('seed_repair_v1'))) {
    for (const seed of SEED_RECIPES) {
      const existing = await db.getRecipe(seed.id);
      const cur = existing ? parseRow(existing) : null;
      const fix = cur ? repairSeed(cur, seed.recipe) : null;
      if (cur && fix) await db.rewriteJson(seed.id, JSON.stringify({ ...cur, ...fix }));
    }
    await db.setMeta('seed_repair_v1', '1');
  }
  // Starter recipes carry a fixed, very old edit time, so any real edit or delete on any phone beats them,
  // whenever that phone was installed. Untouched ones on existing phones are moved to it once.
  if (!(await db.getMeta('seed_epoch_v1'))) {
    for (const seed of SEED_RECIPES) {
      const existing = await db.getRecipe(seed.id);
      const cur = existing ? parseRow(existing) : null;
      if (cur && cur.createdAt === cur.updatedAt) await db.putRecipe({ id: cur.id, json: JSON.stringify({ ...cur, createdAt: SEED_EPOCH, updatedAt: SEED_EPOCH }), updatedAt: SEED_EPOCH });
    }
    await db.setMeta('seed_epoch_v1', '1');
  }
  const todo = pendingSeeds(SEED_RECIPES, loaded);
  if (!todo.length) return;
  for (const s of todo) {
    const recipe: Recipe = { favorite: false, photos: [], variations: [], tags: [], authorId: '', authorName: '', private: false, copiedFrom: '', editors: [], ...s.recipe, id: s.id, createdAt: SEED_EPOCH, updatedAt: SEED_EPOCH };
    await db.addIfMissing({ id: recipe.id, json: JSON.stringify(recipe), updatedAt: SEED_EPOCH });
    loaded.push(s.id);
  }
  await db.setMeta('seeded_ids', JSON.stringify(loaded));
}

const SEED_EPOCH = 1;

/**
 * Remember which unattributed recipes were made on THIS phone, so saving a name only ever claims those.
 * On a phone that has never joined the shared box, every unattributed recipe is its own. On a phone that already has,
 * we cannot tell, so those are left for the person to claim by hand (Family screen).
 */
async function migrateOrigins(db: Store) {
  if (await db.getMeta('origin_v1')) return;
  const joined = !!(await db.getMeta('sync_key'));
  const ids: string[] = [];
  if (!joined) for (const j of await db.allRecipes()) { const r = parseRow(j); if (r && !r.authorId && !isSeedId(r.id)) ids.push(r.id); }
  await db.setMeta('created_here', JSON.stringify(ids));
  await db.setMeta('origin_v1', '1');
}

async function readIds(key: string): Promise<string[]> {
  try {
    const v = JSON.parse((await getMeta(key)) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function parseRow(json: string): Recipe | null {
  try {
    const p = RecipeSchema.safeParse(JSON.parse(json));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}

export async function listRecipes(): Promise<Recipe[]> {
  const db = await getDb();
  const rows = await db.allRecipes();
  const out: Recipe[] = [];
  for (const r of rows) {
    const p = parseRow(r);
    if (p) out.push(p);
  }
  return out;
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  const db = await getDb();
  const row = await db.getRecipe(id);
  return row ? parseRow(row) : null;
}

/** Create (no id) or update a recipe. Returns the saved card. New and edited recipes get the family name stamped on them. */
export async function saveRecipe(draft: RecipeDraft & { id?: string; favorite?: boolean; createdAt?: number; updatedAt?: number }, opts: { keepUpdatedAt?: boolean } = {}): Promise<Recipe> {
  const now = Date.now();
  const updatedAt = opts.keepUpdatedAt && draft.updatedAt ? draft.updatedAt : now;
  const isNew = !draft.id;
  const id = draft.id ?? newId();
  let recipe: Recipe = { favorite: false, photos: [], variations: [], tags: [], authorId: '', authorName: '', private: false, copiedFrom: '', editors: [], ...draft, id, createdAt: draft.createdAt ?? now, updatedAt };
  const here = !recipe.authorId && !isSeedId(id) && !opts.keepUpdatedAt ? (isNew || (await readIds('created_here')).includes(id)) : false;
  if (here) {
    const me = await getMember();
    if (me) recipe = { ...recipe, authorId: me.id, authorName: me.name, editors: recipe.editors.length ? recipe.editors : await getMyEditors() };
  }
  const db = await getDb();
  await db.putRecipe({ id: recipe.id, json: JSON.stringify(recipe), updatedAt });
  if (isNew && !isSeedId(id) && !recipe.authorId) await setMeta('created_here', JSON.stringify([...new Set([...(await readIds('created_here')), id])].slice(-3000)));
  if (!opts.keepUpdatedAt) notifyLocalEdit();
  return recipe;
}

/** Forget a recipe. Its id is remembered so a family pack does not bring it back. */
export async function deleteRecipe(id: string): Promise<void> {
  const db = await getDb();
  await db.deleteRecipe(id);
  const ids = await getDeletedIds();
  if (!ids.includes(id)) await setMeta('deleted_ids', JSON.stringify([...ids, id].slice(-500)));
  const del = await getDeletes();
  del[id] = Date.now();
  await setMeta('sync_deletes', JSON.stringify(Object.fromEntries(Object.entries(del).sort((a, b) => b[1] - a[1]).slice(0, 500))));
  notifyLocalEdit();
}

/** When each recipe was deleted on this phone, so the shared box can tell the others. */
export async function getDeletes(): Promise<Record<string, number>> {
  try {
    const v = JSON.parse((await getMeta('sync_deletes')) ?? '{}') as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number'));
  } catch {
    return {};
  }
}

/** Apply what the shared box sent: add or replace some recipes, drop others. Does not count as a local edit. */
export async function applySynced(upsert: Recipe[], remove: string[]): Promise<void> {
  const db = await getDb();
  if (upsert.length) await db.putMany(upsert.map((r) => ({ id: r.id, json: JSON.stringify(r), updatedAt: r.updatedAt })));
  for (const id of remove) await db.deleteRecipe(id);
}

export async function getDeletedIds(): Promise<string[]> {
  try {
    const v = JSON.parse((await getMeta('deleted_ids')) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** A heart is personal: it does not count as an edit, so the recipe does not jump to the top or look newer. */
export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  const r = await getRecipe(id);
  if (r) await saveRecipe({ ...r, favorite }, { keepUpdatedAt: true });
}

/** Apply a merge plan in one go: either everything lands or nothing does. Keeps each recipe's own edit time. */
export async function applyPlan(plan: MergePlan): Promise<void> {
  const db = await getDb();
  await db.putMany([...plan.add, ...plan.update].map((r) => ({ id: r.id, json: JSON.stringify(r), updatedAt: r.updatedAt })));
}

/** Make my own editable copy of a family recipe, with its own copies of the photos. */
export async function copyToMine(r: Recipe): Promise<Recipe> {
  const me = await getMember();
  if (!me) throw new Error('Open Settings and fill in "Your name for the family" first.');
  const photos = r.photos.flatMap((n) => { try { return [keepPhoto(photoUri(n))]; } catch { return []; } });
  return saveRecipe({ ...copyOf(r, me, newId(), Date.now()), photos });
}

/** Who you are in the family. Null until you have given your name. */
export async function getMember(): Promise<Member | null> {
  const id = await getMeta('member_id');
  const name = await getMeta('member_name');
  return id && name ? { id, name } : null;
}

/** Set (or change) your family name; stamps it on everything you posted. */
export async function setMemberName(raw: string): Promise<Member> {
  const name = cleanName(raw);
  if (!name) throw new Error('Type the name your family knows you by.');
  const id = (await getMeta('member_id')) ?? newId();
  await setMeta('member_id', id);
  await setMeta('member_name', name);
  const me = { id, name };
  const here = new Set(await readIds('created_here'));
  const changed = stampMine((await listRecipes()).filter((r) => r.authorId || here.has(r.id)), me);
  if (changed.length) {
    // Counts as a change (new edit time) so the shared box carries the name to the rest of the family.
    const now = Date.now();
    await applyPlan({ add: [], update: changed.map((r) => ({ ...r, updatedAt: Math.max(now, r.updatedAt + 1) })), unchanged: 0, skippedDeleted: 0, skippedMine: 0 });
    notifyLocalEdit();
  }
  return me;
}

/** Words the owner told the spell checker are fine (names, family spellings). */
export async function getUserWords(): Promise<string[]> {
  const row = await (await getDb()).getMeta('user_words');
  try {
    const v = row ? (JSON.parse(row) as unknown) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function addUserWord(word: string): Promise<void> {
  const words = new Set(await getUserWords());
  words.add(word.toLowerCase());
  await (await getDb()).setMeta('user_words', JSON.stringify([...words]));
}

export async function getMeta(key: string): Promise<string | null> {
  return (await getDb()).getMeta(key);
}

export async function setMeta(key: string, value: string): Promise<void> {
  await (await getDb()).setMeta(key, value);
}

/** Backup bookkeeping for the "it has been a while" reminder. Times are milliseconds. */
export async function getBackupState(now = Date.now()): Promise<{ lastBackup: number | null; firstRun: number; snoozedUntil: number }> {
  let first = Number(await getMeta('first_run'));
  if (!first) { first = now; await setMeta('first_run', String(now)); }
  const last = Number(await getMeta('last_backup'));
  return { lastBackup: last || null, firstRun: first, snoozedUntil: Number(await getMeta('backup_snooze')) || 0 };
}
export const markBackedUp = (now = Date.now()) => setMeta('last_backup', String(now));
export const snoozeBackupReminder = (until: number) => setMeta('backup_snooze', String(until));

/** The family members I let edit my recipes (member ids, or "*" for everyone). New recipes start with these. */
export async function getMyEditors(): Promise<string[]> {
  try {
    const v = JSON.parse((await getMeta('default_editors')) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Choose who may edit my recipes, now and for new ones. Updates every recipe I posted. */
export async function setMyEditors(ids: string[]): Promise<number> {
  const me = await getMember();
  if (!me) throw new Error('Save your name first.');
  await setMeta('default_editors', JSON.stringify(ids));
  let n = 0;
  for (const r of await listRecipes()) {
    if (r.authorId !== me.id) continue;
    if (r.editors.length === ids.length && r.editors.every((x) => ids.includes(x))) continue;
    await saveRecipe({ ...r, editors: ids }, { keepUpdatedAt: false });
    n++;
  }
  return n;
}

/** Recipes with no name on them that did not clearly start on this phone: the person is asked which ones are theirs. */
export async function unclaimedRecipes(): Promise<Recipe[]> {
  const here = new Set(await readIds('created_here'));
  return (await listRecipes()).filter((r) => !r.authorId && !isSeedId(r.id) && !here.has(r.id));
}

/** Put my name on the chosen recipes. Counts as an edit so the family sees it. */
export async function claimRecipes(ids: string[]): Promise<number> {
  const me = await getMember();
  if (!me) throw new Error('Save your name first.');
  const want = new Set(ids);
  let n = 0;
  for (const r of await listRecipes()) {
    if (!want.has(r.id) || r.authorId) continue;
    await saveRecipe({ ...r, authorId: me.id, authorName: me.name }, { keepUpdatedAt: false });
    n++;
  }
  await setMeta('created_here', JSON.stringify([...new Set([...(await readIds('created_here')), ...ids])].slice(-3000)));
  return n;
}

/** "Hide on this phone": for recipes I may not delete. Nothing is sent to the family. */
export async function hideRecipe(id: string): Promise<void> {
  const ids = await readIds('hidden_ids');
  if (!ids.includes(id)) await setMeta('hidden_ids', JSON.stringify([...ids, id].slice(-2000)));
}

/** The recipes to show: everything except what this person hid on this phone. */
export async function listVisible(): Promise<Recipe[]> {
  const [all, hidden] = await Promise.all([listRecipes(), readIds('hidden_ids')]);
  const h = new Set(hidden);
  return h.size ? all.filter((r) => !h.has(r.id)) : all;
}
