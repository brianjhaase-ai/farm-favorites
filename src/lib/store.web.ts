import type { RecipeRow, Store } from './storeTypes';

/** The web app's storage: the browser's localStorage (recipes are small text; photos live in photos.web.ts). */
const R = 'ff:r:';
const M = 'ff:m:';
const ls = () => globalThis.localStorage;

function readRow(id: string): RecipeRow | null {
  const raw = ls().getItem(R + id);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as RecipeRow;
    return typeof v.json === 'string' ? v : null;
  } catch {
    return null;
  }
}
const writeRow = (r: RecipeRow) => ls().setItem(R + r.id, JSON.stringify(r));

const store: Store = {
  async allRecipes() {
    const rows: RecipeRow[] = [];
    for (let i = 0; i < ls().length; i++) {
      const k = ls().key(i);
      if (k?.startsWith(R)) { const r = readRow(k.slice(R.length)); if (r) rows.push(r); }
    }
    return rows.sort((a, b) => b.updatedAt - a.updatedAt).map((r) => r.json);
  },
  async getRecipe(id) { return readRow(id)?.json ?? null; },
  async putRecipe(r) { writeRow(r); },
  async putMany(rows) {
    // All or nothing: remember what was there and put it back if a write fails (for example when storage is full).
    const before = rows.map((r) => [r.id, ls().getItem(R + r.id)] as const);
    try { rows.forEach(writeRow); } catch (e) {
      for (const [id, raw] of before) { if (raw === null) ls().removeItem(R + id); else ls().setItem(R + id, raw); }
      throw e;
    }
  },
  async addIfMissing(r) { if (!ls().getItem(R + r.id)) writeRow(r); },
  async rewriteJson(id, json) { const cur = readRow(id); if (cur) writeRow({ ...cur, json }); },
  async deleteRecipe(id) { ls().removeItem(R + id); },
  async getMeta(key) { return ls().getItem(M + key); },
  async setMeta(key, value) { ls().setItem(M + key, value); },
};

export const getStore = (): Promise<Store> => Promise.resolve(store);
