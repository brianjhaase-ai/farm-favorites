/** The phone side of family sharing: build a pack to send, and add a pack you were sent. */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { makeBackupZip, readBackup } from './backup';
import { applyPlan, getDeletedIds, getMember, listRecipes } from './db';
import { packFileName, packRecipes, planMerge } from './family';
import { photoExists, readPhotos, restorePhoto } from './photos';

export type ImportResult = { added: number; updated: number; unchanged: number; skipped: number; photos: number; unreadable: number; from: string[] };

/** Make a pack of the recipes I posted and open the share sheet (WhatsApp, text, email, Drive...). Returns how many were in it. */
export async function sendPack(withPhotos: boolean): Promise<number> {
  const me = await getMember();
  if (!me) throw new Error('Add your name first, so your family can see who posted your recipes.');
  const mine = packRecipes(await listRecipes(), me);
  if (!mine.length) throw new Error('You have no recipes of your own to send yet. Starter recipes and ones marked private are left out.');
  const photos = withPhotos ? await readPhotos(mine.flatMap((r) => r.photos)) : new Map<string, Uint8Array>();
  const sendable = withPhotos ? mine : mine.map((r) => ({ ...r, photos: [] }));
  const zip = makeBackupZip(sendable, photos);
  const f = new File(Paths.cache, packFileName(me.name, new Date().toISOString().slice(0, 10)));
  if (f.exists) f.delete();
  f.create();
  f.write(zip);
  await Sharing.shareAsync(f.uri, { mimeType: 'application/zip', dialogTitle: 'Send my recipes to the family' });
  return mine.length;
}

/** Pick a pack someone sent and add what is new. Returns null if the picker was cancelled. */
export async function importPack(): Promise<ImportResult | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed', 'application/json', '*/*'], copyToCacheDirectory: true });
  if (res.canceled) return null;
  const { recipes, skipped, photos } = readBackup(await new File(res.assets[0].uri).bytes());
  const me = await getMember();
  const plan = planMerge(await listRecipes(), recipes, 'pack', { me, deleted: await getDeletedIds() });
  let photoCount = 0;
  const touched = [...plan.add, ...plan.update];
  const wanted = new Set(touched.flatMap((r) => r.photos));
  for (const [name, bytes] of photos) if (wanted.has(name) && restorePhoto(name, bytes)) photoCount++;
  await applyPlan({ ...plan, add: plan.add.map((r) => ({ ...r, photos: r.photos.filter(photoExists) })), update: plan.update.map((r) => ({ ...r, photos: r.photos.filter(photoExists) })) });
  const from = [...new Set(touched.map((r) => r.authorName).filter(Boolean))];
  return { added: plan.add.length, updated: plan.update.length, unchanged: plan.unchanged, skipped: plan.skippedDeleted + plan.skippedMine, photos: photoCount, unreadable: skipped, from };
}

export function describeImport(r: ImportResult): string {
  const parts = [`${r.added} new recipe${r.added === 1 ? '' : 's'}`];
  if (r.updated) parts.push(`${r.updated} updated`);
  if (r.photos) parts.push(`${r.photos} photo${r.photos === 1 ? '' : 's'}`);
  if (r.skipped) parts.push(`${r.skipped} skipped (yours or ones you deleted)`);
  if (r.unreadable) parts.push(`${r.unreadable} unreadable`);
  const who = r.from.length ? ` from ${r.from.join(' and ')}` : '';
  return `${parts.join(', ')}${who}.`;
}
