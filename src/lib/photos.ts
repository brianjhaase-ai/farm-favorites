import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const dir = () => new Directory(Paths.document, 'photos');

/** Shrink a photo (fixes rotation and HEIC too) to a JPEG that is cheap to upload and store. */
export async function prepareImage(uri: string, maxSide = 1600): Promise<{ uri: string; base64: string }> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: maxSide });
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  return { uri: out.uri, base64: out.base64 ?? '' };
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
