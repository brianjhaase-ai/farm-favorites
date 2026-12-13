import type { RecipeDraft } from './types';

/** Seeds not yet loaded on this phone. Ones already loaded (even if later deleted) are not returned. */
export function pendingSeeds<T extends { id: string; recipe: RecipeDraft }>(seeds: T[], loadedIds: string[]): T[] {
  const done = new Set(loadedIds);
  return seeds.filter((s) => !done.has(s.id));
}
