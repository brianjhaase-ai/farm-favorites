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

// Units a cook can compare: weights in grams, volumes in millilitres. Anything else (eggs, cans, cloves) is counted.
const UNITS: Record<string, { kind: 'weight' | 'volume'; base: number }> = {
  g: { kind: 'weight', base: 1 }, gram: { kind: 'weight', base: 1 }, grams: { kind: 'weight', base: 1 },
  kg: { kind: 'weight', base: 1000 }, kilogram: { kind: 'weight', base: 1000 }, kilograms: { kind: 'weight', base: 1000 },
  oz: { kind: 'weight', base: 28.3495 }, ounce: { kind: 'weight', base: 28.3495 }, ounces: { kind: 'weight', base: 28.3495 },
  lb: { kind: 'weight', base: 453.592 }, lbs: { kind: 'weight', base: 453.592 }, pound: { kind: 'weight', base: 453.592 }, pounds: { kind: 'weight', base: 453.592 },
  tsp: { kind: 'volume', base: 4.92892 }, teaspoon: { kind: 'volume', base: 4.92892 }, teaspoons: { kind: 'volume', base: 4.92892 },
  tbsp: { kind: 'volume', base: 14.7868 }, tablespoon: { kind: 'volume', base: 14.7868 }, tablespoons: { kind: 'volume', base: 14.7868 },
  cup: { kind: 'volume', base: 236.588 }, cups: { kind: 'volume', base: 236.588 }, c: { kind: 'volume', base: 236.588 },
  pt: { kind: 'volume', base: 473.176 }, pint: { kind: 'volume', base: 473.176 }, pints: { kind: 'volume', base: 473.176 },
  qt: { kind: 'volume', base: 946.353 }, quart: { kind: 'volume', base: 946.353 }, quarts: { kind: 'volume', base: 946.353 },
  gal: { kind: 'volume', base: 3785.41 }, gallon: { kind: 'volume', base: 3785.41 }, gallons: { kind: 'volume', base: 3785.41 },
  ml: { kind: 'volume', base: 1 }, l: { kind: 'volume', base: 1000 }, liter: { kind: 'volume', base: 1000 }, liters: { kind: 'volume', base: 1000 }, litre: { kind: 'volume', base: 1000 }, litres: { kind: 'volume', base: 1000 },
};

type Parsed = { amount: number; unit: string | null; name: string };

/** Split "2 1/2 lb ground venison, thawed" into 2.5, "lb", "ground venison". A range uses its low end. Null if there is no amount. */
export function parseIngredient(line: string): Parsed | null {
  if (line.trim().startsWith('#')) return null;
  const m = line.match(LEAD);
  if (!m) return null;
  const amount = parseAmount(m[2]);
  if (!(amount > 0)) return null;
  const rest = line.slice(m[0].length).replace(/^\s+/, '');
  const w = rest.match(/^([A-Za-z]+)\.?(?=\s|$)/);
  const unit = w && UNITS[w[1].toLowerCase()] ? w[1].toLowerCase() : null;
  const afterUnit = unit && w ? rest.slice(w[0].length) : rest;
  const name = afterUnit.replace(/^\s*(of\s+)?/i, '').split(',')[0].replace(/\(.*?\)/g, '').trim();
  return { amount, unit, name };
}

/** Ingredient lines that start with an amount, so the cook can pick which one limits the batch. */
export function limitChoices(ingredients: string[]): { line: string; name: string; amountText: string }[] {
  const out: { line: string; name: string; amountText: string }[] = [];
  for (const line of ingredients) {
    const p = parseIngredient(line);
    if (!p) continue;
    out.push({ line, name: p.name || line.trim(), amountText: line.trim().split(',')[0] });
  }
  return out;
}

export type LimitResult = { ok: true; factor: number; label: string } | { ok: false; error: string };

/**
 * "I have 5 lb" for a line that says "2 lb ground venison": how many times the recipe is that. The unit may be left off
 * (same unit as the recipe), or given in another unit of the same kind (40 oz for a recipe in lb).
 */
export function factorForLimit(line: string, have: string): LimitResult {
  const ing = parseIngredient(line);
  if (!ing) return { ok: false, error: 'That ingredient has no amount to scale from.' };
  const text = have.trim();
  const m = text.match(new RegExp(String.raw`^(${NUM})\s*([A-Za-z]*)\.?$`, 'i'));
  const haveAmount = m ? parseAmount(m[1]) : NaN;
  if (!m || !(haveAmount > 0)) return { ok: false, error: 'Type how much you have, like 5 or 3 1/2 lb.' };
  const haveUnit = m[2] ? m[2].toLowerCase() : null;
  let factor: number;
  if (!haveUnit || haveUnit === ing.unit) {
    factor = haveAmount / ing.amount;
  } else {
    const a = UNITS[haveUnit];
    const b = ing.unit ? UNITS[ing.unit] : undefined;
    if (!a) return { ok: false, error: `I do not know the unit "${m[2]}". Try lb, oz, g, kg, cups, tbsp, tsp, or just a number.` };
    if (!b) return { ok: false, error: `The recipe counts this ingredient, so type just a number, like ${formatAmount(ing.amount)}.` };
    if (a.kind !== b.kind) return { ok: false, error: `The recipe measures this by ${b.kind}, so ${m[2]} will not work. Use a ${b.kind} unit or just a number.` };
    factor = (haveAmount * a.base) / (ing.amount * b.base);
  }
  if (!(factor >= 0.05 && factor <= 100)) return { ok: false, error: 'That is too far from the recipe to scale safely. Check the amount.' };
  return { ok: true, factor, label: `${text} ${ing.name}`.trim() };
}

export function scaleLabel(factor: number): string {
  return SCALES.find((s) => s.value === factor)?.label ?? `${formatAmount(factor)}×`;
}

const LONG_UNITS = Object.keys(UNITS).filter((u) => !['c', 'g', 'l'].includes(u)).sort((x, y) => y.length - x.length).join('|');
// A number (or range) followed by a measuring unit: "1 1/2 cups", "2-3 tbsp", "5g". Times, temperatures and inches have no such unit, so they never match.
const INLINE = new RegExp(String.raw`(^|[^\w/.])(${NUM})(?:(\s*(?:-|–|to)\s*)(${NUM}))?(?:([\s-]+(?:${LONG_UNITS}))|(g|l))(?![A-Za-z])`, 'gi');

/** Scale amounts written inside a sentence ("add 1 cup of the broth" x2 -> "add 2 cup of the broth"). Only numbers right before a measuring unit change. */
export function scaleInline(text: string, factor: number): string {
  if (factor === 1) return text;
  return text.replace(INLINE, (_m, pre: string, a: string, mid: string | undefined, b: string | undefined, unit: string | undefined, short: string | undefined) =>
    `${pre}${formatAmount(parseAmount(a) * factor)}${mid && b ? `${mid}${formatAmount(parseAmount(b) * factor)}` : ''}${unit ?? short ?? ''}`);
}

/** An ingredient-style line: its leading amount, plus any measured amount later in the line ("2 lb meat, browned in 1 tbsp oil"). */
export function scaleLineFull(line: string, factor: number): string {
  if (factor === 1 || line.trim().startsWith('#')) return line;
  const m = line.match(LEAD);
  if (!m) return scaleInline(line, factor);
  return scaleLine(line.slice(0, m[0].length), factor) + scaleInline(line.slice(m[0].length), factor);
}

/**
 * A copy of the recipe scaled by one number: ingredient amounts and servings, plus any amounts with a measuring unit
 * inside the directions, variations and notes. Times, temperatures and pan sizes are left alone. A note on the card says what was done.
 */
type Scalable = Pick<Recipe, 'ingredients' | 'servings' | 'notes'> & Partial<Pick<Recipe, 'steps' | 'variations'>>;
export function scaleRecipe<T extends Scalable>(r: T, factor: number, because?: string): T {
  if (factor === 1) return r;
  const note = `Scaled ${because ? `to use ${because} (${scaleLabel(factor)})` : `to ${scaleLabel(factor)}`}. Ingredient amounts, servings, and amounts with a measuring unit in the directions and notes were scaled. Times and temperatures were not.`;
  return {
    ...r,
    ingredients: r.ingredients.map((l) => scaleLineFull(l, factor)),
    servings: r.servings ? scaleLine(r.servings, factor) : r.servings,
    ...(r.steps ? { steps: r.steps.map((l) => (l.trim().startsWith('#') ? l : scaleInline(l, factor))) } : {}),
    ...(r.variations ? { variations: r.variations.map((v) => ({ ...v, lines: v.lines.map((l) => (l.trim().startsWith('#') ? l : scaleLineFull(l, factor))) })) } : {}),
    notes: r.notes ? `${note}\n\n${scaleInline(r.notes, factor)}` : note,
  };
}
