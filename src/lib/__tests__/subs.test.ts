import { findSubstitutes, readAmount } from '../subs';

const first = (line: string) => findSubstitutes(line)?.options[0].text;

describe('built-in substitutes', () => {
  it('reads amounts, telling T from t', () => {
    expect(readAmount('1T vanilla')).toEqual({ kind: 'vol', q: 3 });
    expect(readAmount('1t. baking soda')).toEqual({ kind: 'vol', q: 1 });
    expect(readAmount('2 1/2c. AP flour')).toEqual({ kind: 'vol', q: 120 });
    expect(readAmount('2 eggs')).toEqual({ kind: 'each', q: 2 });
    expect(readAmount('Ginger')).toBeNull();
  });
  it('scales to the amount on the card', () => {
    expect(first('1c. buttermilk')).toBe('1 cup milk + 1 Tbsp lemon juice or white vinegar');
    expect(first('1/2 cup buttermilk')).toBe('1/2 cup milk + 1 1/2 tsp lemon juice or white vinegar');
    expect(first('2 cups buttermilk')).toBe('2 cups milk + 2 Tbsp lemon juice or white vinegar');
    expect(first('1c. light brn sugar')).toBe('1 cup white sugar + 1 Tbsp molasses');
    expect(first('2 eggs')).toBe('2 Tbsp ground flaxseed + 6 Tbsp water');
    expect(first('1 stick butter')).toMatch(/margarine/);
  });
  it('picks the most specific ingredient', () => {
    expect(findSubstitutes('1/4c. peanut butter')?.name).toBe('Peanut butter');
    expect(findSubstitutes('1/2c. unsalted butter, melted')?.name).toBe('Butter');
    expect(findSubstitutes('1c. buttermilk')?.name).toBe('Buttermilk');
    expect(findSubstitutes('3/4c yogurt')?.name).toBe('Yogurt');
    expect(findSubstitutes('1/4c sour cream')?.name).toBe('Sour cream');
    expect(findSubstitutes('3/4c. powdered sugar')?.name).toBe('Powdered sugar');
    expect(findSubstitutes('1T baking powder')?.name).toBe('Baking powder');
    expect(findSubstitutes('5T soy')?.name).toBe('Soy sauce');
    expect(findSubstitutes('1 eggplant')).toBeNull();
    expect(findSubstitutes('4 garlic cloves')?.name).toBe('Garlic');
  });
  it('handles baking powder, flour and herbs', () => {
    expect(first('1T baking powder')).toBe('3/4 tsp baking soda + 1 1/2 tsp cream of tartar');
    expect(first('1/2c. fresh thyme')).toBe('8 tsp dried');
  });
  it('returns null when there is nothing built in', () => {
    expect(findSubstitutes('1 pork butt roast')).toBeNull();
    expect(findSubstitutes('2 allspice berries')).toBeNull();
  });
});
