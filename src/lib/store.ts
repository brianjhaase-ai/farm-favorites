import * as SQLite from 'expo-sqlite';
import type { RecipeRow, Store } from './storeTypes';

let dbp: Promise<SQLite.SQLiteDatabase> | null = null;
let storeP: Promise<Store> | null = null;

function open() {
  dbp ??= (async () => {
    const db = await SQLite.openDatabaseAsync('farm-favorites.db'); // file name kept from the first version so nothing is lost
    await db.execAsync('CREATE TABLE IF NOT EXISTS recipes (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updated_at INTEGER NOT NULL)');
    await db.execAsync('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)');
    return db;
  })().catch((e) => {
    dbp = null; // let the next call try again instead of failing until the app restarts
    throw e;
  });
  return dbp;
}

const put = (db: SQLite.SQLiteDatabase, r: RecipeRow) => db.runAsync('INSERT OR REPLACE INTO recipes (id, json, updated_at) VALUES (?, ?, ?)', r.id, r.json, r.updatedAt);

/** The phone's storage: SQLite. */
export function getStore(): Promise<Store> {
  storeP ??= open().then((db): Store => ({
    async allRecipes() { return (await db.getAllAsync<{ json: string }>('SELECT json FROM recipes ORDER BY updated_at DESC')).map((r) => r.json); },
    async getRecipe(id) { return (await db.getFirstAsync<{ json: string }>('SELECT json FROM recipes WHERE id = ?', id))?.json ?? null; },
    async putRecipe(r) { await put(db, r); },
    async putMany(rows) { await db.withTransactionAsync(async () => { for (const r of rows) await put(db, r); }); },
    async addIfMissing(r) { await db.runAsync('INSERT OR IGNORE INTO recipes (id, json, updated_at) VALUES (?, ?, ?)', r.id, r.json, r.updatedAt); },
    async rewriteJson(id, json) { await db.runAsync('UPDATE recipes SET json = ? WHERE id = ?', json, id); },
    async deleteRecipe(id) { await db.runAsync('DELETE FROM recipes WHERE id = ?', id); },
    async getMeta(key) { return (await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key))?.value ?? null; },
    async setMeta(key, value) { await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value); },
  })).catch((e) => {
    storeP = null;
    throw e;
  });
  return storeP;
}
