import { formatAmount, parseAmount } from './scale';

/**
 * Built-in ingredient substitutes: they work offline, are free, and scale to the amount on the card.
 * Each rule says "for <base> of the ingredient, use <parts>". Amounts are in teaspoons for volume, or a count.
 */

type Part = { q: number; unit: 'tsp' | 'each' | ''; item: string }; // volume parts are given in teaspoons
export type SubOption = { text: string; note?: string };
type Rule = {
  name: string;
  match: RegExp;
  /** The amount the options are written for, in teaspoons (volume) or a count (each). */
  per: { q: number; kind: 'vol' | 'each' };
  options: { parts: Part[]; note?: string; label?: string }[];
};

const T = 1; // teaspoon
const TB = 3; // tablespoon in teaspoons
const CUP = 48; // cup in teaspoons

const RULES: Rule[] = [
  { name: 'Buttermilk', match: /\bbuttermilk\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'milk' }, { q: TB, unit: 'tsp', item: 'lemon juice or white vinegar' }], note: 'Stir and let stand 5 minutes.' },
    { parts: [{ q: 36 * T, unit: 'tsp', item: 'plain yogurt' }, { q: 12 * T, unit: 'tsp', item: 'milk' }] },
  ] },
  { name: 'Sour cream', match: /\bsour cream\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'plain Greek yogurt' }] },
    { parts: [{ q: CUP, unit: 'tsp', item: 'plain yogurt' }], note: 'A little thinner.' },
  ] },
  { name: 'Heavy cream', match: /\b(heavy|whipping) cream\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: 36 * T, unit: 'tsp', item: 'milk' }, { q: 12 * T, unit: 'tsp', item: 'melted butter' }], note: 'Fine for baking and sauces. It will not whip.' },
  ] },
  { name: 'Half-and-half', match: /\bhalf[- ]and[- ]half\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: 24 * T, unit: 'tsp', item: 'whole milk' }, { q: 24 * T, unit: 'tsp', item: 'heavy cream' }] },
  ] },
  { name: 'Cream cheese', match: /\bcream cheese\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'mascarpone' }] },
    { parts: [{ q: CUP, unit: 'tsp', item: 'ricotta, drained and blended smooth' }], note: 'Less tangy.' },
  ] },
  { name: 'Yogurt', match: /\byogurt\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'sour cream' }] },
    { parts: [{ q: CUP, unit: 'tsp', item: 'buttermilk' }], note: 'Thinner.' },
  ] },
  { name: 'Milk', match: /\bmilk\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'oat, soy or unsweetened almond milk' }], note: 'Dairy-free.' },
    { parts: [{ q: 24 * T, unit: 'tsp', item: 'evaporated milk' }, { q: 24 * T, unit: 'tsp', item: 'water' }] },
  ] },
  { name: 'Egg', match: /\beggs?\b/i, per: { q: 1, kind: 'each' }, options: [
    { parts: [{ q: 1 * TB, unit: 'tsp', item: 'ground flaxseed' }, { q: 3 * TB, unit: 'tsp', item: 'water' }], note: 'Stir and let stand 5 minutes. For cakes, muffins and cookies.' },
    { parts: [{ q: 4 * TB, unit: 'tsp', item: 'unsweetened applesauce' }], note: 'Per egg. Moister and denser.' },
    { parts: [{ q: 4 * TB, unit: 'tsp', item: 'mashed ripe banana' }], note: 'Per egg. Adds banana flavor.' },
    { parts: [{ q: 4 * TB, unit: 'tsp', item: 'plain yogurt' }], note: 'Per egg.' },
  ] },
  { name: 'Peanut butter', match: /\bpeanut butter\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'sunflower seed butter' }], note: 'Nut-free.' },
    { parts: [{ q: CUP, unit: 'tsp', item: 'almond butter' }], note: 'Not safe for a nut allergy.' },
  ] },
  { name: 'Butter', match: /\bbutter\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'margarine or dairy-free baking sticks' }], note: 'Same amount.' },
    { parts: [{ q: 36 * T, unit: 'tsp', item: 'vegetable oil' }], note: 'Works in muffins and quick breads, not where butter is creamed.' },
    { parts: [{ q: CUP, unit: 'tsp', item: 'coconut oil' }], note: 'Solid, same amount.' },
  ] },
  { name: 'Brown sugar', match: /\bbrown sugar\b|\bbrn sugar\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'white sugar' }, { q: TB, unit: 'tsp', item: 'molasses' }], note: 'Use 2 times the molasses for dark brown sugar.' },
  ] },
  { name: 'Powdered sugar', match: /\bpowdered sugar\b|\bconfectioners'? sugar\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'white sugar' }, { q: TB, unit: 'tsp', item: 'cornstarch' }], note: 'Blend very fine in a blender.' },
  ] },
  { name: 'Sugar', match: /\b(white|granulated)? ?sugar\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'packed brown sugar' }] },
    { parts: [{ q: 36 * T, unit: 'tsp', item: 'honey or maple syrup' }], note: 'Cut other liquid by 1/4 cup per cup of sugar and bake 25°F cooler.' },
  ] },
  { name: 'Baking powder', match: /\bbaking powder\b/i, per: { q: T, kind: 'vol' }, options: [
    { parts: [{ q: 0.25 * T, unit: 'tsp', item: 'baking soda' }, { q: 0.5 * T, unit: 'tsp', item: 'cream of tartar' }] },
  ] },
  { name: 'Baking soda', match: /\bbaking soda\b/i, per: { q: T, kind: 'vol' }, options: [
    { parts: [{ q: 3 * T, unit: 'tsp', item: 'baking powder' }], note: 'Use a little less salt. Rises, but the flavor is a bit different.' },
  ] },
  { name: 'Cake flour', match: /\bcake flour\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: 42 * T, unit: 'tsp', item: 'all-purpose flour (1 cup minus 2 Tbsp)' }, { q: 2 * TB, unit: 'tsp', item: 'cornstarch' }], note: 'Sift together twice.' },
  ] },
  { name: 'Self-rising flour', match: /\bself[- ]rising flour\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'all-purpose flour' }, { q: 1.5 * T, unit: 'tsp', item: 'baking powder' }, { q: 0.25 * T, unit: 'tsp', item: 'salt' }] },
  ] },
  { name: 'Flour', match: /\b(all[- ]purpose|ap) flour\b|\bflour\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'gluten-free 1-to-1 baking flour' }], note: 'Gluten-free. Look for one with xanthan gum.' },
    { parts: [{ q: 54 * T, unit: 'tsp', item: 'cake flour (1 cup plus 2 Tbsp)' }] },
  ] },
  { name: 'Cornstarch', match: /\bcornstarch\b/i, per: { q: TB, kind: 'vol' }, options: [
    { parts: [{ q: 2 * TB, unit: 'tsp', item: 'all-purpose flour' }], note: 'To thicken. Cook a minute longer.' },
    { parts: [{ q: TB, unit: 'tsp', item: 'arrowroot' }] },
  ] },
  { name: 'Lemon juice', match: /\blemon juice\b/i, per: { q: TB, kind: 'vol' }, options: [
    { parts: [{ q: TB, unit: 'tsp', item: 'lime juice' }] },
    { parts: [{ q: 0.5 * TB, unit: 'tsp', item: 'white vinegar' }], note: 'For the sourness only. Loses the lemon flavor.' },
  ] },
  { name: 'Vanilla', match: /\bvanilla( extract)?\b/i, per: { q: T, kind: 'vol' }, options: [
    { parts: [{ q: T, unit: 'tsp', item: 'maple syrup' }] },
    { parts: [{ q: 0.5 * T, unit: 'tsp', item: 'almond extract' }], note: 'Stronger.' },
  ] },
  { name: 'Honey', match: /\bhoney\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: 60 * T, unit: 'tsp', item: 'white sugar' }, { q: 12 * T, unit: 'tsp', item: 'water' }] },
    { parts: [{ q: CUP, unit: 'tsp', item: 'maple syrup' }] },
  ] },
  { name: 'Molasses', match: /\bmolasses\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: 36 * T, unit: 'tsp', item: 'packed brown sugar' }, { q: 12 * T, unit: 'tsp', item: 'water' }] },
  ] },
  { name: 'Corn syrup', match: /\bcorn syrup\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'white sugar' }, { q: 12 * T, unit: 'tsp', item: 'water' }], note: 'Heat until dissolved.' },
  ] },
  { name: 'Soy sauce', match: /\bsoy( sauce)?\b/i, per: { q: TB, kind: 'vol' }, options: [
    { parts: [{ q: TB, unit: 'tsp', item: 'tamari' }], note: 'Gluten-free (check the label).' },
    { parts: [{ q: TB, unit: 'tsp', item: 'coconut aminos' }], note: 'Soy-free and gluten-free. Sweeter, so use a bit more salt.' },
  ] },
  { name: 'Chicken stock', match: /\b(chicken )?(stock|broth)\b/i, per: { q: CUP, kind: 'vol' }, options: [
    { parts: [{ q: CUP, unit: 'tsp', item: 'vegetable broth' }] },
    { parts: [{ q: CUP, unit: 'tsp', item: 'hot water mixed with 1 bouillon cube' }] },
  ] },
  { name: 'Fresh herbs', match: /\bfresh (thyme|rosemary|basil|oregano|parsley|sage|dill|cilantro|chives?|tarragon|mint)\b/i, per: { q: TB, kind: 'vol' }, options: [
    { parts: [{ q: T, unit: 'tsp', item: 'dried' }], note: 'Use 1 teaspoon dried for each tablespoon of fresh.' },
  ] },
  { name: 'Garlic', match: /\bgarlic cloves?\b|\bcloves? garlic\b|\bgarlic\b(?! powder)/i, per: { q: 1, kind: 'each' }, options: [
    { parts: [{ q: 0.125 * T, unit: 'tsp', item: 'garlic powder' }], note: 'Per clove.' },
  ] },
];

const UNITS: [RegExp, number][] = [
  [/^(cups?|c\.?)$/, CUP],
  [/^(tablespoons?|tbsps?\.?|tbs\.?|tbl\.?|T\.?)$/, TB],
  [/^(teaspoons?|tsps?\.?|t\.?)$/, T],
];

/** Read the leading amount of an ingredient line into teaspoons (volume) or a count. */
export function readAmount(line: string): { kind: 'vol' | 'each'; q: number } | null {
  const m = line.match(/^\s*(?:[-•*]\s*)?(\d+\s*[½⅓⅔¼¾⅛⅜⅝⅞]|[½⅓⅔¼¾⅛⅜⅝⅞]|\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*([A-Za-z]+\.?)?/);
  if (!m) return null;
  const q = parseAmount(m[1]);
  const word = m[2] ?? '';
  for (const [re, size] of UNITS) {
    // "T" and "t" matter on handwritten cards: tablespoon vs teaspoon. Everything else is case-insensitive.
    const hit = word.length <= 2 && /^[Tt]\.?$/.test(word) ? re.test(word) : re.test(word) || re.test(word.toLowerCase());
    if (hit) return { kind: 'vol', q: q * size };
  }
  return { kind: 'each', q };
}

function spoonText(tsp: number): string {
  const cups = tsp / CUP;
  const cupish = tsp >= 12 - 0.01 && (Math.abs(cups * 4 - Math.round(cups * 4)) < 0.02 || Math.abs(cups * 3 - Math.round(cups * 3)) < 0.02);
  if (cupish) return `${formatAmount(cups)} ${cups > 1.01 ? 'cups' : 'cup'}`;
  if (tsp >= TB - 0.01 && Math.abs(tsp / TB - Math.round((tsp / TB) * 4) / 4) < 0.01) return `${formatAmount(tsp / TB)} Tbsp`;
  return `${formatAmount(tsp)} tsp`;
}

export type Substitution = { name: string; basis: string; options: SubOption[] };

/** Built-in substitutes for one ingredient line, scaled to its amount. Returns null when there is no rule. */
export function findSubstitutes(line: string): Substitution | null {
  const text = line.replace(/\([^)]*\)/g, ' ');
  const rule = RULES.find((r) => r.match.test(text));
  if (!rule) return null;
  const amt = readAmount(line);
  const useAmt = amt && amt.kind === rule.per.kind ? amt : null;
  const f = useAmt ? useAmt.q / rule.per.q : 1;
  const basis = useAmt
    ? rule.per.kind === 'each' ? `For ${formatAmount(useAmt.q)}` : `For ${spoonText(useAmt.q)}`
    : rule.per.kind === 'each' ? 'For 1' : `For ${spoonText(rule.per.q)}`;
  const options = rule.options.map((o) => ({
    text: o.parts.map((p) => (p.unit === 'each' ? `${formatAmount(p.q * f)} ${p.item}` : `${spoonText(p.q * f)} ${p.item}`)).join(' + '),
    note: o.note,
  }));
  return { name: rule.name, basis, options };
}
