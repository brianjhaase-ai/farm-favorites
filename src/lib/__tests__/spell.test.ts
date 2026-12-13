import { GENERAL_WORDS } from '../../data/generalWords';
import { applyFix, buildDict, check, distance, matchCase, suggest } from '../spell';

const dict = buildDict(GENERAL_WORDS.split(' '));
const fix = (t: string) => {
  let out = t;
  for (const i of check(t, dict).reverse()) out = applyFix(out, i, i.suggestions[0]);
  return out;
};

describe('spell checker', () => {
  it('fixes common slips with the right word first', () => {
    expect(fix('2 eggz')).toBe('2 eggs');
    expect(fix('1 cup flowr')).toBe('1 cup flour');
    expect(fix('3 tbsp buttr')).toBe('3 tbsp butter');
    expect(fix('Whisk the sugr and vanila')).toBe('Whisk the sugar and vanilla');
    expect(fix('chocolat chips')).toBe('chocolate chips');
    expect(fix('Prehaet oven')).toBe('Preheat oven');
  });
  it('leaves correct recipe words, abbreviations and names alone', () => {
    const ok = ['2 eggs', '1T cumin', '1/4c paprika', '2t. coriander', 'AP flour', 'brn sugar', 'evoo', 'tsp oregano', 'Mix 2:1 with brown sugar', 'Grandma Ruth and Servatii', 'semisweet chocolate chips', 'sifted cornstarch', '350F', 'zucchini and shallots', 'porchetta', 'preheat 425'];
    for (const t of ok) expect(check(t, dict)).toEqual([]);
  });
  it('keeps capitalisation', () => {
    expect(matchCase('Eggz', 'eggs')).toBe('Eggs');
    expect(matchCase('EGGZ', 'eggs')).toBe('EGGS');
    expect(fix('Eggz, beaten')).toBe('Eggs, beaten');
  });
  it('does not flag a word with no close match', () => {
    expect(check('xqzvk', dict)).toEqual([]);
  });
  it('reports positions that apply cleanly, including on later lines', () => {
    const text = 'flour\n2 eggz\nsalt';
    const [i] = check(text, dict);
    expect(i.line).toBe(1);
    expect(applyFix(text, i, 'eggs')).toBe('flour\n2 eggs\nsalt');
  });
  it('raises no false alarms on real handwritten cards', () => {
    const muffins = `2 1/2c. AP flour\n1T baking powder\n1/2c. (1 stick) unsalted butter, melted + cooled\n1 1/2c. semisweet chocolate chips\nToss together flour, baking powder, baking soda, salt, + chocolate chips.\nGently fold in the wet into the dry.\nBake at 425 for 5 min. Reduce oven temp to 375 and bake for 12-15 min or until a toothpick comes out clean. (Do not overbake)`;
    const roast = `3T fennel seeds\n1/2c. fresh rosemary\n12 garlic cloves\n1 (5-6lb) boneless pork butt roast\nCut fat cap in a crosshatch pattern. Tie with twine to keep together\nRefrigerate for 6-24 hrs on a rack. Cover with foil. Let sit 20 min before carving.`;
    const cake = `1c. light brn sugar\n1/2c. chopped pecans toasted (optional)\n2 lg. eggs\n16T melted butter\nSpray a 9x13 pan with pam. Whisk together all the dry cake ingredients. Mix 2:1 with brown sugar. Add 2T Chinese rice wine, 1/2t MSG and 2T garam masala.`;
    for (const t of [muffins, roast, cake]) expect(check(t, dict)).toEqual([]);
  });
  it('honours words the user added', () => {
    const mine = buildDict(GENERAL_WORDS.split(' '), ['fluffernutter']);
    expect(check('fluffernutter sandwich', mine)).toEqual([]);
  });
  it('suggest and distance behave', () => {
    expect(distance('eggz', 'eggs', 1)).toBe(1);
    expect(distance('teh', 'the', 1)).toBe(1);
    expect(suggest('buttr', dict)[0]).toBe('butter');
  });
});
