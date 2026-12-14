import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { z } from 'zod';
import { RecipeSchema, type Recipe } from './types';

const IdentitySchema = z.object({ member: z.object({ id: z.string().min(1), name: z.string().min(1) }).optional(), defaultEditors: z.array(z.string()).optional() });
const BackupSchema = z.object({ app: z.literal('farm-favorites'), version: z.number(), exportedAt: z.number(), recipes: z.array(z.unknown()) }).and(IdentitySchema);
/** Who the person is in the family, so a restore on a new phone does not turn them into a stranger. */
export type Identity = z.infer<typeof IdentitySchema>;
const NOT_A_BACKUP = 'That file is not a Family Favorites backup.';

export function makeBackup(recipes: Recipe[], now = Date.now(), identity: Identity = {}): string {
  return JSON.stringify({ app: 'farm-favorites', version: 1, exportedAt: now, ...identity, recipes }, null, 2);
}

/** Valid recipes are returned; anything unreadable is counted so the user is told, not silently dropped. */
export function parseBackup(text: string): { recipes: Recipe[]; skipped: number; identity: Identity } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error(NOT_A_BACKUP); }
  const b = BackupSchema.safeParse(raw);
  if (!b.success) throw new Error(NOT_A_BACKUP);
  const recipes: Recipe[] = [];
  let skipped = 0;
  for (const r of b.data.recipes) {
    const p = RecipeSchema.safeParse(r);
    if (p.success) recipes.push({ ...(r as object), ...p.data } as Recipe); else skipped++;
  }
  return { recipes, skipped, identity: { member: b.data.member, defaultEditors: b.data.defaultEditors } };
}

/** Photo names we will write to disk: plain file names only, never a path. */
export const isSafePhotoName = (n: string) => /^[\w.-]+\.jpe?g$/i.test(n) && !n.includes('..');

/** A backup with the original photos inside: one .zip with recipes.json and photos/<name>. JPEGs are stored, not recompressed. */
export function makeBackupZip(recipes: Recipe[], photos: Map<string, Uint8Array>, now = Date.now(), identity: Identity = {}): Uint8Array {
  const files: Zippable = { 'recipes.json': [strToU8(makeBackup(recipes, now, identity)), { level: 6 }] };
  for (const [name, bytes] of photos) if (isSafePhotoName(name)) files[`photos/${name}`] = [bytes, { level: 0 }];
  return zipSync(files);
}

export const looksLikeZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b;

/** Read either kind of backup: the older text-only .json, or the .zip with photos. */
export function readBackup(bytes: Uint8Array): { recipes: Recipe[]; skipped: number; identity: Identity; photos: Map<string, Uint8Array> } {
  if (!looksLikeZip(bytes)) return { ...parseBackup(strFromU8(bytes)), photos: new Map() };
  let entries: Record<string, Uint8Array>;
  try { entries = unzipSync(bytes); } catch { throw new Error(NOT_A_BACKUP); }
  const json = entries['recipes.json'];
  if (!json) throw new Error(NOT_A_BACKUP);
  const photos = new Map<string, Uint8Array>();
  for (const [path, data] of Object.entries(entries)) {
    const m = path.match(/^photos\/([^/]+)$/);
    if (m && isSafePhotoName(m[1])) photos.set(m[1], data);
  }
  return { ...parseBackup(strFromU8(json)), photos };
}

const DAY = 86_400_000;
export const REMINDER_AFTER_DAYS = 30;

/** Show the "back up your recipes" reminder when it has been a month since the last backup (or since first use). */
export function backupReminderDue(s: { lastBackup: number | null; firstRun: number; snoozedUntil: number }, recipeCount: number, now = Date.now()): boolean {
  if (recipeCount < 3) return false;
  if (now < s.snoozedUntil) return false;
  return now - (s.lastBackup ?? s.firstRun) > REMINDER_AFTER_DAYS * DAY;
}
