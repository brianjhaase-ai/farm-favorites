import type { RecipeDraft } from './types';

/** Hands a scanned/pasted draft from the Scan screen to the editor without stuffing it into the URL. */
let pending: RecipeDraft | null = null;
export const setPendingDraft = (d: RecipeDraft | null) => { pending = d; };
export function takePendingDraft(): RecipeDraft | null {
  const d = pending;
  pending = null;
  return d;
}

/** A camera photo that was waiting when the app restarted; the Scan screen picks it up. */
let pendingPhoto: string | null = null;
export const setPendingPhoto = (uri: string | null) => { pendingPhoto = uri; };
export function takePendingPhoto(): string | null {
  const u = pendingPhoto;
  pendingPhoto = null;
  return u;
}

/** A scanned photo (cache file) waiting for Save; only copied into permanent storage when the recipe is saved. */
let draftPhoto: string | null = null;
export const setDraftPhoto = (uri: string | null) => { draftPhoto = uri; };
export function takeDraftPhoto(): string | null {
  const u = draftPhoto;
  draftPhoto = null;
  return u;
}
