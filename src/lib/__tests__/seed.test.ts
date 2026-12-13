import { SEED_RECIPES } from '../../data/seedRecipes';
import { recipeToText } from '../format';
import { pendingSeeds, repairSeed } from '../seed';
import { RecipeSchema } from '../types';

test('seed recipes are valid cards with unique ids', () => {
  const ids = SEED_RECIPES.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const s of SEED_RECIPES) {
    const p = RecipeSchema.safeParse({ ...s.recipe, id: s.id, createdAt: 1, updatedAt: 1 });
    expect(p.success).toBe(true);
  }
});

test('Servatii recipe content', () => {
  const r = SEED_RECIPES[0].recipe;
  expect(r.title).toBe('Servatii Butter Tea Cookies');
  expect(r.ingredients).toHaveLength(14);
  expect(r.steps).toHaveLength(13);
  expect(r.steps[4]).toContain('1/2" apart');
  expect(r.steps[5]).toMatch(/^Or roll the dough/);
  expect(r.notes).not.toContain('Chocolate Icing');
  expect(r.variations?.[0].title).toBe('Chocolate Icing Variation (same texture)');
  expect(r.variations?.[0].lines).toHaveLength(2);
  expect(recipeToText({ ...r }).split('\n').filter((l) => /^\d+\. /.test(l))).toHaveLength(11);
});

test('pendingSeeds skips loaded ones', () => {
  const a = { id: 'a', recipe: SEED_RECIPES[0].recipe };
  const b = { id: 'b', recipe: SEED_RECIPES[0].recipe };
  expect(pendingSeeds([a, b], ['a']).map((s) => s.id)).toEqual(['b']);
  expect(pendingSeeds([a, b], ['a', 'b'])).toEqual([]);
});

test('Busken recipe content', () => {
  const r = SEED_RECIPES[1].recipe;
  expect(SEED_RECIPES[1].id).toBe('seed-busken-style-smiley-cookies');
  expect(r.title).toBe('Busken-Style Smiley Cookies (Copycat)');
  expect(r.ingredients).toHaveLength(17);
  expect(r.steps).toHaveLength(10);
  expect(r.steps[4]).toContain('Roll 1/4" thick and cut 3" rounds');
  expect(r.notes).toContain('5 lb bag of flour');
});

test('seed text has real line breaks, not literal backslash-n', () => {
  for (const s of SEED_RECIPES) {
    const all = [s.recipe.title, s.recipe.description, s.recipe.notes, ...s.recipe.ingredients, ...s.recipe.steps].join('\n');
    expect(all).not.toContain('\\n');
  }
  expect(SEED_RECIPES[0].recipe.notes.split('\n').length).toBeGreaterThanOrEqual(4);
});

test('repairSeed moves a variation out of old notes, fixes literal \\n, and leaves good copies alone', () => {
  const seed = SEED_RECIPES[0].recipe;
  const old = { notes: 'x\n\nChocolate Icing Variation (same texture)\n- a', variations: [] };
  const fix = repairSeed(old, seed);
  expect(fix?.variations[0].lines).toHaveLength(2);
  expect(fix?.notes).not.toContain('Chocolate');
  expect(repairSeed({ notes: 'a\\nb', variations: [] }, seed)).not.toBeNull();
  expect(repairSeed({ notes: seed.notes, variations: seed.variations }, seed)).toBeNull();
});
