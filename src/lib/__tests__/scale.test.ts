import { factorForLimit, formatAmount, limitChoices, parseAmount, parseIngredient, scaleInline, scaleLine, scaleRecipe } from '../scale';

describe('scaling', () => {
  it('parses every way an amount is written', () => {
    expect(parseAmount('1 1/2')).toBe(1.5);
    expect(parseAmount('1/4')).toBe(0.25);
    expect(parseAmount('2½')).toBe(2.5);
    expect(parseAmount('¾')).toBe(0.75);
    expect(parseAmount('2.5')).toBe(2.5);
    expect(parseAmount('3')).toBe(3);
  });
  it('formats like a recipe card', () => {
    expect(formatAmount(1.5)).toBe('1 1/2');
    expect(formatAmount(2)).toBe('2');
    expect(formatAmount(0.25)).toBe('1/4');
    expect(formatAmount(1 / 3)).toBe('1/3');
    expect(formatAmount(2 / 3)).toBe('2/3');
    expect(formatAmount(0.0625)).toBe('1/16');
    expect(formatAmount(0.99)).toBe('1');
    expect(formatAmount(2.35)).toBe('2 1/3');
    expect(formatAmount(2.2)).toBe('2.2');
  });
  it('doubles and halves the lines on real cards', () => {
    expect(scaleLine('2 1/2c. AP flour', 2)).toBe('5c. AP flour');
    expect(scaleLine('1T baking powder', 2)).toBe('2T baking powder');
    expect(scaleLine('1/2t. salt', 2)).toBe('1t. salt');
    expect(scaleLine('1/2c. (1 stick) unsalted butter, melted + cooled', 0.5)).toBe('1/4c. (1 stick) unsalted butter, melted + cooled');
    expect(scaleLine('1 1/2c. semisweet chocolate chips', 2)).toBe('3c. semisweet chocolate chips');
    expect(scaleLine('1/8t cloves', 0.5)).toBe('1/16t cloves');
    expect(scaleLine('2 eggs', 1.5)).toBe('3 eggs');
    expect(scaleLine('1 egg', 1.5)).toBe('1 1/2 egg');
    expect(scaleLine('3/4 cup sugar', 3)).toBe('2 1/4 cup sugar');
    expect(scaleLine('2½ cups flour', 2)).toBe('5 cups flour');
    expect(scaleLine('12 garlic cloves', 0.5)).toBe('6 garlic cloves');
  });
  it('scales ranges and leaves non-amount lines alone', () => {
    expect(scaleLine('2-3 tbsp oil', 2)).toBe('4-6 tbsp oil');
    expect(scaleLine('1 to 2 tsp salt', 2)).toBe('2 to 4 tsp salt');
    expect(scaleLine('Ginger', 2)).toBe('Ginger');
    expect(scaleLine('salt to taste', 2)).toBe('salt to taste');
    expect(scaleLine('# Filling', 2)).toBe('# Filling');
    expect(scaleLine('1 (5-6lb) boneless pork butt roast', 2)).toBe('2 (5-6lb) boneless pork butt roast');
    expect(scaleLine('2T chicken stock', 1)).toBe('2T chicken stock');
  });
  it('scales a recipe and adds an honest note', () => {
    const r = scaleRecipe({ ingredients: ['2 eggs', '# Glaze', '1c. sugar'], servings: '12', notes: 'Keep chilled.' }, 2);
    expect(r.ingredients).toEqual(['4 eggs', '# Glaze', '2c. sugar']);
    expect(r.servings).toBe('24');
    expect(r.notes).toMatch(/^Scaled to 2×\./);
    expect(r.notes).toMatch(/Keep chilled\.$/);
    const same = { ingredients: ['2 eggs'], servings: '12', notes: '' };
    expect(scaleRecipe(same, 1)).toBe(same);
    expect(scaleRecipe({ ingredients: [], servings: '', notes: '' }, 0.5).notes).toMatch(/^Scaled to ½×/);
  });
});


describe('scale to what I have', () => {
  it('reads amount, unit and name', () => {
    expect(parseIngredient('2 1/2 lb ground venison, thawed')).toEqual({ amount: 2.5, unit: 'lb', name: 'ground venison' });
    expect(parseIngredient('3 eggs')).toEqual({ amount: 3, unit: null, name: 'eggs' });
    expect(parseIngredient('# Sauce')).toBeNull();
    expect(parseIngredient('salt to taste')).toBeNull();
  });
  it('lists only lines with an amount', () => {
    expect(limitChoices(['# Meat', '2 lb venison', 'salt']).map((c) => c.name)).toEqual(['venison']);
  });
  it('scales to a plain number in the recipe unit', () => {
    const r = factorForLimit('2 lb ground venison', '5');
    expect(r.ok && r.factor).toBeCloseTo(2.5);
  });
  it('converts weights and volumes', () => {
    const w = factorForLimit('2 lb venison', '40 oz');
    expect(w.ok && w.factor).toBeCloseTo(1.25, 2);
    const v = factorForLimit('2 cups broth', '1 qt');
    expect(v.ok && v.factor).toBeCloseTo(2, 2);
  });
  it('counts eggs', () => {
    const e = factorForLimit('3 eggs', '5');
    expect(e.ok && e.factor).toBeCloseTo(5 / 3);
  });
  it('refuses mixing weight with volume, bad input, and wild amounts', () => {
    expect(factorForLimit('2 lb venison', '3 cups').ok).toBe(false);
    expect(factorForLimit('2 lb venison', 'lots').ok).toBe(false);
    expect(factorForLimit('2 lb venison', '5000').ok).toBe(false);
    expect(factorForLimit('3 eggs', '2 lb').ok).toBe(false);
  });
  it('scaled recipe says what it was scaled for', () => {
    const out = scaleRecipe({ ingredients: ['2 lb venison', '1 cup rice'], servings: '4', notes: '' }, 2.5, '5 lb venison');
    expect(out.ingredients).toEqual(['5 lb venison', '2 1/2 cup rice']);
    expect(out.notes).toContain('5 lb venison');
  });
});

describe('amounts inside directions', () => {
  it('scales measured amounts but not times, temperatures or pan sizes', () => {
    expect(scaleInline('Bake 30 minutes at 350°F in a 9-inch pan, then add 1 cup of the broth.', 2.5)).toBe('Bake 30 minutes at 350°F in a 9-inch pan, then add 2 1/2 cup of the broth.');
    expect(scaleInline('Stir in 2-3 tbsp oil and 1/2 tsp salt.', 2)).toBe('Stir in 4-6 tbsp oil and 1 tsp salt.');
    expect(scaleInline('Add 200g flour and 1 1/2 lbs meat.', 2)).toBe('Add 400g flour and 3 lbs meat.');
    expect(scaleInline('Simmer 2 hours, step 3.', 4)).toBe('Simmer 2 hours, step 3.');
  });
  it('scales directions, variations and notes with the recipe', () => {
    const out = scaleRecipe({ ingredients: ['2 lb venison'], servings: '4', notes: 'Makes 6 cups.', steps: ['Brown 1 lb of the venison, 10 min.'], variations: [{ title: 'Spicy', lines: ['1 tsp chili'] }] }, 2);
    expect(out.steps).toEqual(['Brown 2 lb of the venison, 10 min.']);
    expect(out.variations?.[0].lines).toEqual(['2 tsp chili']);
    expect(out.notes).toContain('Makes 12 cups.');
  });
});
