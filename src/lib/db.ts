import * as SQLite from 'expo-sqlite';
import { RecipeSchema, type Recipe, type RecipeDraft } from './types';

let dbp: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb() {
  dbp ??= (async () => {
    const db = await SQLite.openDatabaseAsync('farm-favorites.db');
    await db.execAsync('CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updated_at INTEGER NOT NULL)');
    return db;
  })();
  return dbp;
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export async function listRecipes(): Promise<Recipe[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ json: string }>('SELECT json FROM recipes ORDER BY updated_at DESC');
  const out: Recipe[] = [];
  for (const r of rows) {
    const p = RecipeSchema.safeParse(JSON.parse(r.json));
    if (p.success) out.push(p.data);
  }
  return out;
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ json: string }>('SELECT json FROM recipes WHERE id = ?', id);
  if (!row) return null;
  const p = RecipeSchema.safeParse(JSON.parse(row.json));
  return p.success ? p.data : null;
}

/** Create (no id) or update a recipe. Returns the saved card. */
export async function saveRecipe(draft: RecipeDraft & { id?: string; favorite?: boolean; createdAt?: number }): Promise<Recipe> {
  const now = Date.now();
  const recipe: Recipe = { favorite: false, photos: [], ...draft, id: draft.id ?? newId(), createdAt: draft.createdAt ?? now, updatedAt: now };
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO recipes (id, json, updated_at) VALUES (?, ?, ?)', recipe.id, JSON.stringify(recipe), now);
  return recipe;
}

export async function deleteRecipe(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM recipes WHERE id = ?', id);
}

export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  const r = await getRecipe(id);
  if (r) await saveRecipe({ ...r, favorite });
}
