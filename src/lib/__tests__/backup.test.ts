import { makeBackup, parseBackup } from '../backup';

const r = { id: 'a', title: 'Pie', createdAt: 1, updatedAt: 2 } as any;
test('round trip and skip bad rows', () => {
  const text = makeBackup([r], 5);
  expect(parseBackup(text).recipes[0].title).toBe('Pie');
  const bad = JSON.parse(text); bad.recipes.push({ nope: 1 });
  const out = parseBackup(JSON.stringify(bad));
  expect(out.recipes).toHaveLength(1);
  expect(out.skipped).toBe(1);
});
test('rejects other files', () => {
  expect(() => parseBackup('hello')).toThrow(/backup/);
  expect(() => parseBackup('{"a":1}')).toThrow(/backup/);
});
