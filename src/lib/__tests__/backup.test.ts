import { strToU8 } from 'fflate';
import { backupReminderDue, isSafePhotoName, looksLikeZip, makeBackup, makeBackupZip, parseBackup, readBackup } from '../backup';
import type { Recipe } from '../types';

const recipe = (over: Partial<Recipe> = {}): Recipe => ({
  id: 'a1', title: 'Muffins', description: '', category: 'Breads', tags: ['Weeknight'], servings: '12', prepTime: '', cookTime: '', ingredients: ['2 eggs'], steps: ['Bake'],
  variations: [], notes: '', source: '', photos: ['p1.jpg'], favorite: false, authorId: '', authorName: '', private: false, copiedFrom: '', editors: [], permsAt: 0, createdAt: 1, updatedAt: 2, ...over,
});

describe('backup', () => {
  it('round-trips a zip with photos', () => {
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5]);
    const zip = makeBackupZip([recipe()], new Map([['p1.jpg', jpg]]), 1000);
    expect(looksLikeZip(zip)).toBe(true);
    const back = readBackup(zip);
    expect(back.recipes).toHaveLength(1);
    expect(back.recipes[0].tags).toEqual(['Weeknight']);
    expect([...back.photos.keys()]).toEqual(['p1.jpg']);
    expect([...back.photos.get('p1.jpg')!]).toEqual([...jpg]);
  });
  it('still reads the older text-only backup', () => {
    const json = makeBackup([recipe()]);
    const back = readBackup(strToU8(json));
    expect(back.recipes[0].title).toBe('Muffins');
    expect(back.photos.size).toBe(0);
  });
  it('reads old recipes that have no tags field', () => {
    const old = JSON.parse(makeBackup([recipe()]));
    delete old.recipes[0].tags;
    expect(parseBackup(JSON.stringify(old)).recipes[0].tags).toEqual([]);
  });
  it('rejects things that are not backups', () => {
    expect(() => readBackup(strToU8('hello'))).toThrow(/not a Family Favorites backup/);
    expect(() => readBackup(new Uint8Array([0x50, 0x4b, 1, 2, 3, 4, 5]))).toThrow(/not a Family Favorites backup/);
  });
  it('only accepts plain photo file names', () => {
    expect(isSafePhotoName('abc123.jpg')).toBe(true);
    expect(isSafePhotoName('../evil.jpg')).toBe(false);
    expect(isSafePhotoName('a/b.jpg')).toBe(false);
    expect(isSafePhotoName('notes.txt')).toBe(false);
    const zip = makeBackupZip([recipe()], new Map([['../evil.jpg', new Uint8Array([1])]]));
    expect(readBackup(zip).photos.size).toBe(0);
  });
  it('reminds after a month, not before, and respects a snooze', () => {
    const day = 86_400_000;
    const now = 100 * day;
    expect(backupReminderDue({ lastBackup: now - 10 * day, firstRun: 0, snoozedUntil: 0 }, 5, now)).toBe(false);
    expect(backupReminderDue({ lastBackup: now - 31 * day, firstRun: 0, snoozedUntil: 0 }, 5, now)).toBe(true);
    expect(backupReminderDue({ lastBackup: null, firstRun: now - 40 * day, snoozedUntil: 0 }, 5, now)).toBe(true);
    expect(backupReminderDue({ lastBackup: null, firstRun: now - 40 * day, snoozedUntil: now + day }, 5, now)).toBe(false);
    expect(backupReminderDue({ lastBackup: null, firstRun: now - 40 * day, snoozedUntil: 0 }, 2, now)).toBe(false);
  });
});
