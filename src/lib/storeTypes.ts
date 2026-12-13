/** Where recipes and small notes are kept. The phone uses SQLite; the web app uses the browser's storage. */
export type RecipeRow = { id: string; json: string; updatedAt: number };

export interface Store {
  /** Every recipe's json, newest edit first. */
  allRecipes(): Promise<string[]>;
  getRecipe(id: string): Promise<string | null>;
  putRecipe(row: RecipeRow): Promise<void>;
  /** Several recipes, all or nothing. */
  putMany(rows: RecipeRow[]): Promise<void>;
  /** Add only if there is no recipe with that id yet. */
  addIfMissing(row: RecipeRow): Promise<void>;
  /** Change the json but keep the recipe's edit time. */
  rewriteJson(id: string, json: string): Promise<void>;
  deleteRecipe(id: string): Promise<void>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;
}
