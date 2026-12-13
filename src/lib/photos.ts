import { Directory, File, Paths } from 'expo-file-system';
import { resizePlan } from './imagePlan';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';

const dir = () => new Directory(Paths.document, 'photos');

/**
 * Shrink a photo (fixes rotation and HEIC too) so its longer side is at most maxSide. Never enlarges.
 * When the camera's size is known the photo is shrunk before it is decoded, so a 200 MP picture does not fill the phone's memory.
 */
export async function prepareImage(uri: string, maxSide = 1568, withBase64 = true, size?: { width: number; height: number }): Promise<{ uri: string; base64: string }> {
  const ctx = ImageManipulator.manipulate(uri);
  let ctx2: ReturnType<typeof ImageManipulator.manipulate> | null = null;
  let first: ImageRef | null = null;
  let second: ImageRef | null = null;
  try {
    const early = size ? resizePlan(size.width, size.height, maxSide) : null;
    if (early) ctx.resize(early);
    first = await ctx.renderAsync(); // applies EXIF rotation, gives true dimensions
    let ref: ImageRef = first;
    const late = early ? null : resizePlan(first.width, first.height, maxSide);
    if (late) {
      ctx2 = ImageManipulator.manipulate(first);
      ctx2.resize(late);
      second = await ctx2.renderAsync();
      ref = second;
    }
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: withBase64 });
    return { uri: out.uri, base64: out.base64 ?? '' };
  } finally {
    second?.release();
    first?.release();
    ctx.release();
    ctx2?.release();
  }
}

/** Copy a photo into permanent storage; returns the file name to keep on the recipe. */
export function keepPhoto(srcUri: string): string {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true });
  const name = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`;
  new File(srcUri).copy(new File(d, name));
  return name;
}

export const photoUri = (name: string) => new File(dir(), name).uri;

export function deletePhotos(names: string[]): void {
  for (const n of names) {
    try {
      const f = new File(dir(), n);
      if (f.exists) f.delete();
    } catch {
      // already gone
    }
  }
}

/** Size on disk of the named photos, for the backup size estimate. Missing files count as zero. */
export function photosSize(names: string[]): number {
  let total = 0;
  for (const n of names) {
    try {
      const f = new File(dir(), n);
      if (f.exists) total += f.size ?? 0;
    } catch {
      // unreadable: skip
    }
  }
  return total;
}

/** Read photos for a backup. Photos that are missing or unreadable are left out, not fatal. */
export async function readPhotos(names: string[]): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  for (const n of new Set(names)) {
    try {
      const f = new File(dir(), n);
      if (f.exists) out.set(n, await f.bytes());
    } catch {
      // skip
    }
  }
  return out;
}

/** Restore a photo under its original name. Returns false if it was already on this phone. */
export function restorePhoto(name: string, bytes: Uint8Array): boolean {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true });
  const f = new File(d, name);
  if (f.exists) return false;
  f.create();
  f.write(bytes);
  return true;
}

export const photoExists = (name: string) => new File(dir(), name).exists;

/** The photo as a data: URI, for putting it inside a PDF. */
export async function photoDataUri(name: string): Promise<string> {
  return `data:image/jpeg;base64,${await new File(dir(), name).base64()}`;
}

/** Nothing to load on the phone; the web app loads its saved photos here. */
export const initPhotos = async (): Promise<void> => {};
