import { SEED_RECIPES } from '../../data/seedRecipes';
import { recipeToText } from '../format';
import { pendingSeeds } from '../seed';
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
  expect(r.notes).toContain('Chocolate Icing Variation');
  expect(recipeToText({ ...r }).split('\n').filter((l) => /^\d+\. /.test(l))).toHaveLength(11);
});

test('pendingSeeds skips loaded ones', () => {
  const a = { id: 'a', recipe: SEED_RECIPES[0].recipe };
  const b = { id: 'b', recipe: SEED_RECIPES[0].recipe };
  expect(pendingSeeds([a, b], ['a']).map((s) => s.id)).toEqual(['b']);
  expect(pendingSeeds([a, b], ['a', 'b'])).toEqual([]);
});
