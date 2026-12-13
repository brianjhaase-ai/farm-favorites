import { formatAmount, parseAmount, scaleLine, scaleRecipe } from '../scale';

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
