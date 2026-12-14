import { base64ToBytes, bytesToBase64, decodeKey, encodeKey, outgoing, planPull, type Wire } from '../syncPlan';
import type { Recipe } from '../types';

const rec = (o: Partial<Recipe> = {}): Recipe => ({ id: 'a', title: 'Pie', description: '', category: '', tags: [], servings: '', prepTime: '', cookTime: '', ingredients: [], steps: [], variations: [], notes: '', source: '', photos: [], favorite: false, authorId: 'u1', authorName: 'Sue', private: false, copiedFrom: '', editors: [], createdAt: 1, updatedAt: 10, ...o });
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
    const out = outgoing([rec({ id: 'old', updatedAt: 5 }), rec({ id: 'new', updatedAt: 50, favorite: true }), rec({ id: 'seed-x', createdAt: 9, updatedAt: 9 }), rec({ id: 'seed-y', createdAt: 9, updatedAt: 99 })], { gone: 60, older: 3 }, 10);
    expect(out.map((w) => w.id).sort()).toEqual(['gone', 'new', 'seed-y']);
    expect(JSON.parse(out.find((w) => w.id === 'new')!.json).favorite).toBe(false);
    expect(out.find((w) => w.id === 'gone')?.deleted).toBe(true);
  });
});

describe('privacy and duplicates', () => {
  test('a private recipe is never sent, and is withdrawn if it was shared', () => {
    const out = outgoing([rec({ id: 'p', private: true, updatedAt: 50 })], {}, 10);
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
