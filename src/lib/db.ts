import * as SQLite from 'expo-sqlite';
import { SEED_RECIPES } from '../data/seedRecipes';
import { cleanName, copyOf, isSeedId, stampMine, type MergePlan, type Member } from './family';
import { pendingSeeds, repairSeed } from './seed';
import { keepPhoto, photoUri } from './photos';
import { RecipeSchema, type Recipe, type RecipeDraft } from './types';

let dbp: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb() {
  dbp ??= (async () => {
    const db = await SQLite.openDatabaseAsync('farm-favorites.db');
    await db.execAsync('CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updated_at INTEGER NOT NULL)');
    await loadSeeds(db);
    return db;
  })().catch((e) => {
    dbp = null; // let the next call try again instead of failing until the app restarts
    throw e;
  });
  return dbp;
}

/** Load starter recipes once per phone; remember which so deleted ones stay deleted. */
async function loadSeeds(db: SQLite.SQLiteDatabase) {
  await db.execAsync('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)');
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'seeded_ids'");
  let loaded: string[] = [];
  try {
    const v = row ? (JSON.parse(row.value) as unknown) : [];
    loaded = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    loaded = []; // a damaged note must not lock the whole app
  }
  // Bring starter recipes shipped with older text up to date (see repairSeed). Once only, so it never overwrites later edits.
  const repaired = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'seed_repair_v1'");
  if (!repaired) {
    for (const seed of SEED_RECIPES) {
      const existing = await db.getFirstAsync<{ json: string }>('SELECT json FROM recipes WHERE id = ?', seed.id);
      const cur = existing ? parseRow(existing.json) : null;
      const fix = cur ? repairSeed(cur, seed.recipe) : null;
      if (cur && fix) await db.runAsync('UPDATE recipes SET json = ? WHERE id = ?', JSON.stringify({ ...cur, ...fix }), seed.id);
    }
    await db.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('seed_repair_v1', '1')");
  }
  const todo = pendingSeeds(SEED_RECIPES, loaded);
  if (!todo.length) return;
  const now = Date.now();
  for (const s of todo) {
    const recipe: Recipe = { favorite: false, photos: [], variations: [], tags: [], authorId: '', authorName: '', private: false, copiedFrom: '', ...s.recipe, id: s.id, createdAt: now, updatedAt: now };
    await db.runAsync('INSERT OR IGNORE INTO recipes (id, json, updated_at) VALUES (?, ?, ?)', recipe.id, JSON.stringify(recipe), now);
    loaded.push(s.id);
  }
  await db.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded_ids', ?)", JSON.stringify(loaded));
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
  const rows = await db.getAllAsync<{ json: string }>('SELECT json FROM recipes ORDER BY updated_at DESC');
  const out: Recipe[] = [];
  for (const r of rows) {
    const p = parseRow(r.json);
    if (p) out.push(p);
  }
  return out;
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ json: string }>('SELECT json FROM recipes WHERE id = ?', id);
  if (!row) return null;
  return parseRow(row.json);
}

/** Create (no id) or update a recipe. Returns the saved card. New and edited recipes get the family name stamped on them. */
export async function saveRecipe(draft: RecipeDraft & { id?: string; favorite?: boolean; createdAt?: number; updatedAt?: number }, opts: { keepUpdatedAt?: boolean } = {}): Promise<Recipe> {
  const now = Date.now();
  const updatedAt = opts.keepUpdatedAt && draft.updatedAt ? draft.updatedAt : now;
  const id = draft.id ?? newId();
  let recipe: Recipe = { favorite: false, photos: [], variations: [], tags: [], authorId: '', authorName: '', private: false, copiedFrom: '', ...draft, id, createdAt: draft.createdAt ?? now, updatedAt };
  if (!opts.keepUpdatedAt && !recipe.authorId && !isSeedId(id)) {
    const me = await getMember();
    if (me) recipe = { ...recipe, authorId: me.id, authorName: me.name };
  }
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO recipes (id, json, updated_at) VALUES (?, ?, ?)', recipe.id, JSON.stringify(recipe), updatedAt);
  return recipe;
}

/** Forget a recipe. Its id is remembered so a family pack does not bring it back. */
export async function deleteRecipe(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM recipes WHERE id = ?', id);
  const ids = await getDeletedIds();
  if (!ids.includes(id)) await setMeta('deleted_ids', JSON.stringify([...ids, id].slice(-500)));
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
  await db.withTransactionAsync(async () => {
    for (const r of [...plan.add, ...plan.update]) {
      await db.runAsync('INSERT OR REPLACE INTO recipes (id, json, updated_at) VALUES (?, ?, ?)', r.id, JSON.stringify(r), r.updatedAt);
    }
  });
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
  const changed = stampMine(await listRecipes(), me);
  if (changed.length) await applyPlan({ add: [], update: changed, unchanged: 0, skippedDeleted: 0, skippedMine: 0 });
  return me;
}

/** Words the owner told the spell checker are fine (names, family spellings). */
export async function getUserWords(): Promise<string[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'user_words'");
  try {
    const v = row ? (JSON.parse(row.value) as unknown) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function addUserWord(word: string): Promise<void> {
  const db = await getDb();
  const words = new Set(await getUserWords());
  words.add(word.toLowerCase());
  await db.runAsync("INSERT OR REPLACE INTO meta (key, value) VALUES ('user_words', ?)", JSON.stringify([...words]));
}

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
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
