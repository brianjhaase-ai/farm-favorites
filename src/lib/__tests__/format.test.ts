import { splitLabel, shareCaption, prettyFractions, parseRecipeText, recipeToHtml, recipeToText, stripMarker, fileSafeName } from '../format';

const card = {
  title: 'Grandma <Pie>', description: 'Sweet.', category: 'Desserts', servings: '8', prepTime: '20 min', cookTime: '1 hr',
  ingredients: ['# Crust', '2 cups flour', '# Filling', '6 apples'], steps: ['Mix.', '# Bake', 'Bake at 350.'], notes: 'Great warm', source: 'Grandma Ruth',
};

describe('recipeToText', () => {
  const t = recipeToText(card);
  test('has sections and numbering that continues across headings', () => {
    expect(t).toContain('GRANDMA <PIE>');
    expect(t).toContain('INGREDIENTS');
    expect(t).toContain('- 2 cups flour');
    expect(t).toContain('1. Mix.');
    expect(t).toContain('2. Bake at 350.');
    expect(t).toContain('Crust:');
    expect(t).toContain('From: Grandma Ruth');
  });
});

describe('recipeToHtml', () => {
  const h = recipeToHtml(card);
  test('escapes user text', () => {
    expect(h).toContain('Grandma &lt;Pie&gt;');
    expect(h).not.toContain('<Pie>');
  });
  test('renders list items and meta', () => {
    expect(h).toContain('<li>2 cups flour</li>');
    expect(h).toContain('<b>Serves:</b> 8');
  });
  test('omits empty sections', () => {
    const e = recipeToHtml({ ...card, ingredients: [], steps: [], notes: '' });
    expect(e).not.toContain('Ingredients</h2>');
    expect(e).not.toContain('Notes</h2>');
  });
});

describe('parseRecipeText', () => {
  test('splits a typical pasted recipe', () => {
    const d = parseRecipeText('Banana Bread\nMoist and easy\nServes: 12\nPrep 10 min\nBake: 1 hour\n\nIngredients:\n- 3 bananas\n- 2 cups flour\n\nDirections\n1. Mash bananas.\n2) Mix and bake.\nNotes\nFreezes well');
    expect(d.title).toBe('Banana Bread');
    expect(d.description).toBe('Moist and easy');
    expect(d.servings).toBe('12');
    expect(d.prepTime).toBe('10 min');
    expect(d.cookTime).toBe('1 hour');
    expect(d.ingredients).toEqual(['3 bananas', '2 cups flour']);
    expect(d.steps).toEqual(['Mash bananas.', 'Mix and bake.']);
    expect(d.notes).toBe('Freezes well');
  });
  test('handles text with no headings', () => {
    expect(parseRecipeText('Just a title').title).toBe('Just a title');
    expect(parseRecipeText('').title).toBe('');
  });
});

test('stripMarker and fileSafeName', () => {
  expect(stripMarker('• 1 cup sugar')).toBe('1 cup sugar');
  expect(stripMarker('12. Stir')).toBe('Stir');
  expect(fileSafeName("Mom's Pie / Best!")).toBe('Moms-Pie-Best');
  expect(fileSafeName('')).toBe('recipe');
});

test('prettyFractions', () => {
  expect(prettyFractions('1 1/2 cups flour')).toBe('1½ cups flour');
  expect(prettyFractions('1/4 tsp salt')).toBe('¼ tsp salt');
  expect(prettyFractions('Bake at 350 for 1/2 hour')).toBe('Bake at 350 for ½ hour');
  expect(prettyFractions('10/12 slices')).toBe('10/12 slices');
  expect(prettyFractions('3/5 cup')).toBe('3/5 cup');
});

test('shareCaption names the recipe', () => {
  expect(shareCaption('Servatii Butter Tea Cookies')).toBe("Here's the recipe for Servatii Butter Tea Cookies, from our family recipe box. Enjoy! ♥");
  expect(shareCaption('  ')).toContain('a recipe');
  expect(recipeToText({ ...card }).split('\n')[0]).toContain("Here's the recipe for Grandma <Pie>");
});

describe('variations', () => {
  const v = { ...card, variations: [{ title: 'Chocolate icing', lines: ['Full batch: add 1/3 cup cocoa', 'Half batch: split it'] }] };
  test('appear in text and html', () => {
    expect(recipeToText(v)).toContain('CHOCOLATE ICING');
    expect(recipeToText(v)).toContain('- Full batch: add ⅓ cup cocoa');
    expect(recipeToHtml(v)).toContain('<h2>Chocolate icing</h2>');
    expect(recipeToHtml(v)).toContain('<li>Half batch: split it</li>');
  });
  test('cards without variations are unchanged', () => {
    expect(recipeToText(card)).not.toContain('CHOCOLATE');
  });
  test('parseRecipeText reads a Variations section', () => {
    const d = parseRecipeText('Cake\nIngredients\n1 egg\nDirections\nBake\nVariations\nChocolate icing:\n- Full batch: cocoa\n- Half batch: split\nLemon\n- Use lemon');
    expect(d.variations).toEqual([
      { title: 'Chocolate icing', lines: ['Full batch: cocoa', 'Half batch: split'] },
      { title: 'Lemon', lines: ['Use lemon'] },
    ]);
  });
  test('splitLabel', () => {
    expect(splitLabel('Full batch: whisk it')).toEqual({ label: 'Full batch', rest: 'whisk it' });
    expect(splitLabel('Just a line')).toBeNull();
  });
});
