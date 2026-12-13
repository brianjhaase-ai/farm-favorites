/**
 * Photos in the web app: the picture bytes are kept in the browser's IndexedDB, and shown through
 * addresses made when the app starts (initPhotos). The functions match photos.ts on the phone.
 */
import { resizePlan } from './imagePlan';

export { resizePlan };

const DB = 'ff-photos';
const STORE = 'photos';
const urls = new Map<string, { url: string; bytes: Uint8Array }>();

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
const toUrl = (bytes: Uint8Array) => URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/jpeg' }));
const persist = (name: string, bytes: Uint8Array) => { void tx('readwrite', (s) => s.put(bytes, name)).catch(() => {}); };

/** Load every saved photo so the screens can show them straight away. Call once before the app draws. */
export async function initPhotos(): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((done) => {
      const req = db.transaction(STORE).objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) { done(); return; }
        const bytes = c.value as Uint8Array;
        urls.set(String(c.key), { url: toUrl(bytes), bytes });
        c.continue();
      };
      req.onerror = () => done();
    });
  } catch {
    // no storage in this browser: photos last until the page closes
  }
}

/** Shrink a photo with the browser's canvas so its longer side is at most maxSide. */
export async function prepareImage(uri: string, maxSide = 1568, withBase64 = true): Promise<{ uri: string; base64: string }> {
  const bmp = await createImageBitmap(await (await fetch(uri)).blob());
  const plan = resizePlan(bmp.width, bmp.height, maxSide);
  const scale = plan ? ('width' in plan ? plan.width / bmp.width : plan.height / bmp.height) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not shrink the photo.'))), 'image/jpeg', 0.7));
  const out = URL.createObjectURL(blob);
  let base64 = '';
  if (withBase64) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    base64 = btoa(bin);
  }
  return { uri: out, base64 };
}

const newName = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`;

/** Keep a photo permanently; returns the name to store on the recipe. */
export function keepPhoto(srcUri: string): string {
  const name = newName();
  urls.set(name, { url: srcUri, bytes: new Uint8Array() }); // usable right away
  void fetch(srcUri).then((r) => r.arrayBuffer()).then((buf) => {
    const bytes = new Uint8Array(buf);
    urls.set(name, { url: toUrl(bytes), bytes });
    persist(name, bytes);
  }).catch(() => {});
  return name;
}

export const photoUri = (name: string): string => urls.get(name)?.url ?? '';

export function deletePhotos(names: string[]): void {
  for (const n of names) {
    const e = urls.get(n);
    if (e) URL.revokeObjectURL(e.url);
    urls.delete(n);
    void tx('readwrite', (s) => s.delete(n)).catch(() => {});
  }
}

export function photosSize(names: string[]): number {
  return names.reduce((t, n) => t + (urls.get(n)?.bytes.length ?? 0), 0);
}

export async function readPhotos(names: string[]): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  for (const n of new Set(names)) {
    const e = urls.get(n);
    if (e?.bytes.length) out.set(n, e.bytes);
  }
  return out;
}

export function restorePhoto(name: string, bytes: Uint8Array): boolean {
  if (urls.has(name)) return false;
  urls.set(name, { url: toUrl(bytes), bytes });
  persist(name, bytes);
  return true;
}

export const photoExists = (name: string): boolean => urls.has(name);

export async function photoDataUri(name: string): Promise<string> {
  const e = urls.get(name);
  if (!e?.bytes.length) throw new Error('That photo is not available.');
  let bin = '';
  for (let i = 0; i < e.bytes.length; i += 0x8000) bin += String.fromCharCode(...e.bytes.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(bin)}`;
}
