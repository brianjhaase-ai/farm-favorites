import { base64ToBytes, bytesToBase64, decodeKey, encodeKey, legacyDirty, outgoing, planPull, type Wire } from '../syncPlan';
import type { Recipe } from '../types';

const rec = (o: Partial<Recipe> = {}): Recipe => ({ id: 'a', title: 'Pie', description: '', category: '', tags: [], servings: '', prepTime: '', cookTime: '', ingredients: [], steps: [], variations: [], notes: '', source: '', photos: [], favorite: false, authorId: 'u1', authorName: 'Sue', private: false, copiedFrom: '', editors: [], permsAt: 0, createdAt: 1, updatedAt: 10, ...o });
const wire = (r: Recipe, o: Partial<Wire> = {}): Wire => ({ id: r.id, json: JSON.stringify(r), updatedAt: r.updatedAt, deleted: false, ...o });

describe('family key', () => {
  test('round trip', () => { expect(decodeKey(encodeKey('https://x.workers.dev/', 'purple-barn'))).toEqual({ url: 'https://x.workers.dev', code: 'purple-barn' }); });
  test('rejects junk, http and short codes', () => {
    expect(decodeKey('hello')).toBeNull();
    expect(decodeKey(encodeKey('http://x.dev', 'purple-barn'))).toBeNull();
    expect(decodeKey(encodeKey('https://x.dev', 'abc'))).toBeNull();
    expect(decodeKey('FF1.%%%')).toBeNull();
  });
  test('tolerates surrounding whitespace', () => { expect(decodeKey(`  ${encodeKey('https://x.dev', 'purple-barn')}\n`)?.code).toBe('purple-barn'); });
});

test('base64 round trip with big input', () => {
  const b = new Uint8Array(200000).map((_, i) => i % 251);
  expect(base64ToBytes(bytesToBase64(b))).toEqual(b);
});

describe('outgoing', () => {
  test('only what changed, no untouched starters, hearts stripped', () => {
    const out = outgoing([rec({ id: 'old', updatedAt: 5 }), rec({ id: 'new', updatedAt: 50, favorite: true }), rec({ id: 'seed-x', createdAt: 9, updatedAt: 9 }), rec({ id: 'seed-y', createdAt: 9, updatedAt: 99 })], { gone: 60, older: 3 }, new Set(['new', 'gone', 'seed-x', 'seed-y']));
    expect(out.map((w) => w.id).sort()).toEqual(['gone', 'new', 'seed-y']);
    expect(JSON.parse(out.find((w) => w.id === 'new')!.json).favorite).toBe(false);
    expect(out.find((w) => w.id === 'gone')?.deleted).toBe(true);
  });
});

describe('privacy and duplicates', () => {
  test('a private recipe is never sent, and is withdrawn if it was shared', () => {
    const out = outgoing([rec({ id: 'p', private: true, updatedAt: 50 })], {}, new Set(['p']));
    expect(out).toHaveLength(1);
    expect(out[0].deleted).toBe(true);
    expect(out[0].json).toBe('{}');
  });
  test('one pull with a recipe and its later delete ends deleted', () => {
    const p = planPull([], [wire(rec({ id: 'z', updatedAt: 5 })), { id: 'z', json: '{}', updatedAt: 9, deleted: true }], {});
    expect(p.upsert).toEqual([]);
  });
});

describe('planPull', () => {
  test('adds new recipes, newer wins, older ignored', () => {
    const p = planPull([rec({ id: 'a', updatedAt: 10, favorite: true })], [wire(rec({ id: 'a', title: 'New', updatedAt: 20 })), wire(rec({ id: 'b' })), wire(rec({ id: 'a', updatedAt: 5 }))], {});
    expect(p.upsert.map((r) => `${r.id}:${r.title}:${r.favorite}`)).toEqual(['a:New:true', 'b:Pie:false']);
  });
  test('deletions remove only when newer', () => {
    const local = [rec({ id: 'a', updatedAt: 10 }), rec({ id: 'b', updatedAt: 100 })];
    const p = planPull(local, [{ id: 'a', json: '{}', updatedAt: 20, deleted: true }, { id: 'b', json: '{}', updatedAt: 50, deleted: true }, { id: 'zzz', json: '{}', updatedAt: 50, deleted: true }], {});
    expect(p.remove).toEqual(['a']);
  });
  test('my deleted recipe stays gone unless edited after', () => {
    const p = planPull([], [wire(rec({ id: 'a', updatedAt: 10 })), wire(rec({ id: 'b', updatedAt: 90 }))], { a: 50, b: 50 });
    expect(p.upsert.map((r) => r.id)).toEqual(['b']);
  });
  test('garbage is counted, not fatal', () => {
    const p = planPull([], [{ id: 'x', json: 'nope', updatedAt: 1, deleted: false }, { id: 'y', json: '{"id":"y"}', updatedAt: 1, deleted: false }, wire(rec({ id: 'q' }), { id: 'other' })], {});
    expect(p.unreadable).toBe(3);
    expect(p.upsert).toEqual([]);
  });
});

describe('change tracking and permissions', () => {
  test('a phone clock that is far behind still sends its edit (tracked by id, not by time)', () => {
    const out = outgoing([rec({ id: 'a', updatedAt: 5 })], {}, new Set(['a']));
    expect(out.map((w) => w.id)).toEqual(['a']);
  });
  test('legacy phones work out the changed list from the last send time', () => {
    expect(legacyDirty([rec({ id: 'a', updatedAt: 50 }), rec({ id: 'b', updatedAt: 5 })], { gone: 70 }, 10).sort()).toEqual(['a', 'gone']);
  });
  test('my unsent edit that loses to a newer family edit is reported so it can be kept', () => {
    const p = planPull([rec({ id: 'a', title: 'Mine', updatedAt: 10 })], [wire(rec({ id: 'a', title: 'Theirs', updatedAt: 20 }))], {}, new Set(['a']));
    expect(p.lost.map((r) => r.title)).toEqual(['Mine']);
    expect(p.upsert[0].title).toBe('Theirs');
    expect(planPull([rec({ id: 'a', title: 'Mine', updatedAt: 10 })], [wire(rec({ id: 'a', title: 'Theirs', updatedAt: 20 }))], {}, new Set()).lost).toEqual([]);
  });
  test('an editor\'s newer text cannot undo the poster\'s newer permissions', () => {
    const cur = rec({ id: 'a', updatedAt: 10, editors: [], permsAt: 50 });
    const inc = wire(rec({ id: 'a', title: 'Edited', updatedAt: 20, editors: ['*'], permsAt: 5 }));
    const p = planPull([cur], [inc], {});
    expect(p.upsert[0].title).toBe('Edited');
    expect(p.upsert[0].editors).toEqual([]);
  });
  test('fields from a newer app version survive a pull', () => {
    const j = JSON.stringify({ ...rec({ id: 'a', updatedAt: 20 }), futureField: 'keep me' });
    const p = planPull([], [{ id: 'a', json: j, updatedAt: 20, deleted: false }], {});
    expect((p.upsert[0] as unknown as { futureField: string }).futureField).toBe('keep me');
  });
});
