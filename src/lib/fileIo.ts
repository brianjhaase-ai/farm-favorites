import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Bytes of a file the person picked with the document picker. */
export async function pickedBytes(asset: { uri: string }): Promise<Uint8Array> {
  return new File(asset.uri).bytes();
}

/** Save bytes or text to a temporary file and open the share sheet so it can go to Drive, Files, a chat or email. */
export async function saveAndShareFile(name: string, data: string | Uint8Array, mimeType: string, dialogTitle: string): Promise<void> {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  f.write(data);
  await Sharing.shareAsync(f.uri, { mimeType, dialogTitle });
}
