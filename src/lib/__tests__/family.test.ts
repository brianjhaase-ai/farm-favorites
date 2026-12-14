import { authorsOf, canEdit, copyOf, guardPerms, mergePerms, isMine, packFileName, packRecipes, planMerge, stampMine, type Member } from '../family';
import type { Recipe } from '../types';

const me: Member = { id: 'me1', name: 'Sue' };
const rec = (over: Partial<Recipe> = {}): Recipe => ({
  id: 'r1', title: 'Muffins', description: '', category: '', tags: [], servings: '', prepTime: '', cookTime: '', ingredients: [], steps: [], variations: [], notes: '', source: '', photos: [],
  favorite: false, authorId: '', authorName: '', private: false, copiedFrom: '', editors: [], permsAt: 0, createdAt: 10, updatedAt: 10, ...over,
});

describe('who posted what', () => {
  it('stamps my name on my unsigned recipes, but never on starter recipes or other people\'s', () => {
    const out = stampMine([rec({ id: 'a' }), rec({ id: 'seed-x' }), rec({ id: 'b', authorId: 'zed', authorName: 'Zed' }), rec({ id: 'c', authorId: 'me1', authorName: 'Susan' })], me);
    expect(out.map((r) => [r.id, r.authorName])).toEqual([['a', 'Sue'], ['c', 'Sue']]);
  });
  it('knows what I may edit', () => {
    expect(canEdit(rec(), me)).toBe(true);
    expect(canEdit(rec({ authorId: 'me1' }), me)).toBe(true);
    expect(canEdit(rec({ authorId: 'zed' }), me)).toBe(false);
    expect(canEdit(rec({ authorId: 'zed', editors: ['me1'] }), me)).toBe(true);
    expect(canEdit(rec({ authorId: 'zed', editors: ['other'] }), me)).toBe(false);
    expect(canEdit(rec({ authorId: 'zed', editors: ['*'] }), me)).toBe(true);
    expect(canEdit(rec({ authorId: 'zed', editors: ['*'] }), null)).toBe(false);
    expect(isMine(rec({ id: 'seed-1' }), me)).toBe(false);
  });
  it('builds a pack from my own, non-private, non-starter recipes', () => {
    const all = [rec({ id: 'a' }), rec({ id: 'b', private: true }), rec({ id: 'seed-1' }), rec({ id: 'c', authorId: 'zed', authorName: 'Zed' }), rec({ id: 'd', authorId: 'me1', authorName: 'Sue' })];
    const pack = packRecipes(all, me);
    expect(pack.map((r) => r.id).sort()).toEqual(['a', 'd']);
    expect(pack.every((r) => r.authorId === 'me1' && r.authorName === 'Sue')).toBe(true);
  });
  it('lists authors once each for the filter', () => {
    expect(authorsOf([rec({ authorId: 'b', authorName: 'Bo' }), rec({ authorId: 'a', authorName: 'Al' }), rec({ authorId: 'b', authorName: 'Bo' }), rec()])).toEqual([{ id: 'a', name: 'Al' }, { id: 'b', name: 'Bo' }]);
  });
  it('makes a personal copy that is mine and points back at the original', () => {
    const c = copyOf(rec({ id: 'orig', authorId: 'zed', authorName: 'Zed', favorite: true }), me, 'new1', 99);
    expect(c).toMatchObject({ id: 'new1', authorId: 'me1', authorName: 'Sue', copiedFrom: 'orig', favorite: false, createdAt: 99, updatedAt: 99 });
  });
  it('names pack files safely', () => {
    expect(packFileName('Grandma Sue!', '2026-12-13')).toBe('farm-favorites-from-grandma-sue-2026-12-13.zip');
    expect(packFileName('???', '2026-12-13')).toBe('farm-favorites-from-family-2026-12-13.zip');
  });
});

describe('merging a restore', () => {
  it('adds what is missing and keeps the newer copy', () => {
    const local = [rec({ id: 'a', title: 'New', updatedAt: 50 }), rec({ id: 'b', title: 'Old', updatedAt: 5 })];
    const plan = planMerge(local, [rec({ id: 'a', title: 'Backup', updatedAt: 20 }), rec({ id: 'b', title: 'Backup b', updatedAt: 40 }), rec({ id: 'c' })], 'restore');
    expect(plan.add.map((r) => r.id)).toEqual(['c']);
    expect(plan.update.map((r) => r.title)).toEqual(['Backup b']);
    expect(plan.unchanged).toBe(1);
  });
  it('lets an edited starter recipe from the backup beat the untouched one a new phone just loaded', () => {
    const fresh = rec({ id: 'seed-1', title: 'Pristine', createdAt: 900, updatedAt: 900 });
    const edited = rec({ id: 'seed-1', title: 'Mom edited', createdAt: 100, updatedAt: 200 });
    expect(planMerge([fresh], [edited], 'restore').update[0].title).toBe('Mom edited');
  });
  it('keeps photos from both copies', () => {
    const plan = planMerge([rec({ id: 'a', updatedAt: 1, photos: ['x.jpg'] })], [rec({ id: 'a', updatedAt: 9, photos: ['y.jpg'] })], 'restore');
    expect(plan.update[0].photos.sort()).toEqual(['x.jpg', 'y.jpg']);
  });
});

describe('merging a family pack', () => {
  const zed = { authorId: 'zed', authorName: 'Zed' };
  it('adds new recipes from family with their author', () => {
    const plan = planMerge([], [rec({ id: 'z1', ...zed })], 'pack', { me });
    expect(plan.add).toHaveLength(1);
    expect(plan.add[0].authorName).toBe('Zed');
  });
  it('does not bring back a recipe I deleted', () => {
    const plan = planMerge([], [rec({ id: 'z1', ...zed })], 'pack', { me, deleted: ['z1'] });
    expect(plan.add).toEqual([]);
    expect(plan.skippedDeleted).toBe(1);
  });
  it('updates from the same author but keeps my own heart and tags', () => {
    const local = [rec({ id: 'z1', ...zed, title: 'Old', favorite: true, tags: ['Mine'], updatedAt: 10 })];
    const plan = planMerge(local, [rec({ id: 'z1', ...zed, title: 'Better', tags: ['Theirs'], updatedAt: 20 })], 'pack', { me });
    expect(plan.update[0]).toMatchObject({ title: 'Better', favorite: true, tags: ['Mine'] });
  });
  it('never overwrites my own recipes, or takes a second copy of them', () => {
    const mine = rec({ id: 'm1', authorId: 'me1', authorName: 'Sue', title: 'Mine' });
    const plan = planMerge([mine], [{ ...mine, title: 'Changed by someone', updatedAt: 99 }], 'pack', { me });
    expect(plan.update).toEqual([]);
    expect(plan.skippedMine).toBe(1);
    expect(planMerge([], [mine], 'pack', { me }).add).toEqual([]);
  });
  it('ignores an older copy', () => {
    const plan = planMerge([rec({ id: 'z1', ...zed, updatedAt: 50 })], [rec({ id: 'z1', ...zed, updatedAt: 40 })], 'pack', { me });
    expect(plan.update).toEqual([]);
    expect(plan.unchanged).toBe(1);
  });
  it('importing the same pack twice changes nothing the second time', () => {
    const incoming = [rec({ id: 'z1', ...zed })];
    const first = planMerge([], incoming, 'pack', { me });
    const second = planMerge(first.add, incoming, 'pack', { me });
    expect(second.add).toEqual([]);
    expect(second.update).toEqual([]);
  });
});

describe('permissions belong to the poster', () => {
  const me = { id: 'me', name: 'Me' };
  const stored = rec({ authorId: 'sue', authorName: 'Sue', editors: ['me'], private: false });
  test('an editor saving cannot change who owns or may edit the recipe', () => {
    const out = guardPerms({ ...stored, title: 'x', authorId: 'me', editors: ['*'], private: true }, stored, me, 99);
    expect(out.authorId).toBe('sue');
    expect(out.editors).toEqual(['me']);
    expect(out.private).toBe(false);
  });
  test('the poster changing them dates the change', () => {
    const out = guardPerms({ ...stored, editors: ['*'] }, stored, { id: 'sue', name: 'Sue' }, 99);
    expect(out.permsAt).toBe(99);
    expect(guardPerms({ ...stored, title: 'only text' }, stored, { id: 'sue', name: 'Sue' }, 99).permsAt).toBe(stored.permsAt);
  });
  test('the newest permission setting wins whatever the text says', () => {
    expect(mergePerms(rec({ editors: ['*'], permsAt: 1 }), rec({ editors: [], permsAt: 5 })).editors).toEqual([]);
  });
  test('my copy of a family recipe starts private', () => {
    expect(copyOf(rec({ id: 'o' }), me, 'n', 1).private).toBe(true);
  });
});
