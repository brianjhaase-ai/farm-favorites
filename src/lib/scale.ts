import type { Recipe } from './types';

const UNI: Record<string, number> = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const NUM = String.raw`(?:\d+\s*[½⅓⅔¼¾⅛⅜⅝⅞]|[½⅓⅔¼¾⅛⅜⅝⅞]|\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;
// A leading amount, optionally a range ("2-3", "2 to 3"), at the start of the line (after a bullet).
const LEAD = new RegExp(String.raw`^(\s*(?:[-•*]\s*)?)(${NUM})(?:(\s*(?:-|–|to)\s*)(${NUM}))?(?![\d/])`, 'i');

export function parseAmount(s: string): number {
  const t = s.trim();
  let m = t.match(/^(\d+)\s*([½⅓⅔¼¾⅛⅜⅝⅞])$/);
  if (m) return Number(m[1]) + UNI[m[2]];
  if (UNI[t] !== undefined) return UNI[t];
  m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = t.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  return Number(t);
}

const SNAP: [number, string][] = [[0, ''], [1 / 8, '1/8'], [1 / 4, '1/4'], [1 / 3, '1/3'], [3 / 8, '3/8'], [1 / 2, '1/2'], [5 / 8, '5/8'], [2 / 3, '2/3'], [3 / 4, '3/4'], [7 / 8, '7/8'], [1, '']];

/** Write an amount the way a card would: 1 1/2, 2/3, 1/16, 2.5. Fractions are written with "/" (the card view prettifies them). */
export function formatAmount(n: number): string {
  if (!isFinite(n) || n <= 0) return '0';
  if (n < 0.125) {
    const sixteenths = Math.round(n * 16);
    return sixteenths <= 0 ? '1/16' : sixteenths === 1 ? '1/16' : sixteenths === 2 ? '1/8' : String(Math.round(n * 100) / 100);
  }
  let whole = Math.floor(n);
  const frac = n - whole;
  let best = SNAP[0];
  for (const s of SNAP) if (Math.abs(s[0] - frac) < Math.abs(best[0] - frac)) best = s;
  if (Math.abs(best[0] - frac) > 0.04) return String(Math.round(n * 100) / 100); // not a kitchen fraction: 2.35
  if (best[0] === 1) { whole += 1; best = SNAP[0]; }
  return best[1] ? (whole ? `${whole} ${best[1]}` : best[1]) : String(whole);
}

/** Scale the amount at the start of a line ("1 1/2 cups flour" x2 -> "3 cups flour"). Lines with no leading amount are returned as is. */
export function scaleLine(line: string, factor: number): string {
  if (factor === 1 || line.trim().startsWith('#')) return line;
  const m = line.match(LEAD);
  if (!m) return line;
  const [whole, pre, a, mid, b] = m;
  const out = `${pre}${formatAmount(parseAmount(a) * factor)}${mid && b ? `${mid}${formatAmount(parseAmount(b) * factor)}` : ''}`;
  return `${out}${line.slice(whole.length)}`;
}

export const SCALES: { label: string; value: number }[] = [
  { label: '½×', value: 0.5 },
  { label: '1×', value: 1 },
  { label: '1½×', value: 1.5 },
  { label: '2×', value: 2 },
  { label: '3×', value: 3 },
];

export function scaleLabel(factor: number): string {
  return SCALES.find((s) => s.value === factor)?.label ?? `${formatAmount(factor)}×`;
}

/**
 * A copy of the recipe with ingredient amounts and servings scaled. Directions, variations and notes keep
 * their original amounts, and a note on the card says so, so the card stays honest when it is shared.
 */
export function scaleRecipe<T extends Pick<Recipe, 'ingredients' | 'servings' | 'notes'>>(r: T, factor: number): T {
  if (factor === 1) return r;
  const note = `Scaled to ${scaleLabel(factor)}. Only the ingredient amounts and servings were changed; amounts inside the directions and variations are the original recipe's.`;
  return {
    ...r,
    ingredients: r.ingredients.map((l) => scaleLine(l, factor)),
    servings: r.servings ? scaleLine(r.servings, factor) : r.servings,
    notes: r.notes ? `${note}\n\n${r.notes}` : note,
  };
}
