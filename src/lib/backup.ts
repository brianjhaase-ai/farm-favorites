import { z } from 'zod';
import { RecipeSchema, type Recipe } from './types';

const BackupSchema = z.object({ app: z.literal('farm-favorites'), version: z.number(), exportedAt: z.number(), recipes: z.array(z.unknown()) });

export function makeBackup(recipes: Recipe[], now = Date.now()): string {
  return JSON.stringify({ app: 'farm-favorites', version: 1, exportedAt: now, recipes }, null, 2);
}

/** Valid recipes are returned; anything unreadable is counted so the user is told, not silently dropped. */
export function parseBackup(text: string): { recipes: Recipe[]; skipped: number } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('That file is not a Farm Favorites backup.'); }
  const b = BackupSchema.safeParse(raw);
  if (!b.success) throw new Error('That file is not a Farm Favorites backup.');
  const recipes: Recipe[] = [];
  let skipped = 0;
  for (const r of b.data.recipes) {
    const p = RecipeSchema.safeParse(r);
    if (p.success) recipes.push(p.data); else skipped++;
  }
  return { recipes, skipped };
}
