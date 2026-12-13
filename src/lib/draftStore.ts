import type { RecipeDraft } from './types';

/** Hands a scanned/pasted draft from the Scan screen to the editor without stuffing it into the URL. */
let pending: RecipeDraft | null = null;
export const setPendingDraft = (d: RecipeDraft | null) => { pending = d; };
export function takePendingDraft(): RecipeDraft | null {
  const d = pending;
  pending = null;
  return d;
}
