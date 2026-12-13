/** Bytes of a file the person picked with the document picker (the web picker hands back a blob address). */
export async function pickedBytes(asset: { uri: string }): Promise<Uint8Array> {
  return new Uint8Array(await (await fetch(asset.uri)).arrayBuffer());
}

/** Share a file with the browser's share sheet where there is one (phones), otherwise download it. */
export async function saveAndShareFile(name: string, data: string | Uint8Array, mimeType: string, dialogTitle: string): Promise<void> {
  const blob = new Blob([data as BlobPart], { type: mimeType });
  const file = new File([blob], name, { type: mimeType });
  const nav = globalThis.navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: dialogTitle });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // closed the share sheet
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
