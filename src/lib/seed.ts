import type { RecipeDraft } from './types';

/** Seeds not yet loaded on this phone. Ones already loaded (even if later deleted) are not returned. */
export function pendingSeeds<T extends { id: string; recipe: RecipeDraft }>(seeds: T[], loadedIds: string[]): T[] {
  const done = new Set(loadedIds);
  return seeds.filter((s) => !done.has(s.id));
}

type Stored = { notes: string; variations?: { title: string; lines: string[] }[] };

/**
 * Starter recipes that shipped with older text (literal "\\n" in notes, or a variation still
 * sitting in the notes) are brought up to date. Returns the fix, or null if nothing to do.
 */
export function repairSeed(cur: Stored, seed: RecipeDraft): { notes: string; variations: { title: string; lines: string[] }[] } | null {
  const want = seed.variations ?? [];
  const lead = want[0]?.title.slice(0, 20);
  const oldLiteral = cur.notes.includes('\\n');
  const variationStuckInNotes = !!lead && (cur.variations ?? []).length === 0 && cur.notes.includes(lead);
  if (!oldLiteral && !variationStuckInNotes) return null;
  return { notes: seed.notes, variations: variationStuckInNotes || oldLiteral ? want : cur.variations ?? [] };
}
