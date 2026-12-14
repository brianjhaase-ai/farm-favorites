/** Runs the shared-box sync at the right moments: app start, coming back to the app, and a few seconds after an edit. */
import { AppState } from 'react-native';
import { notifySynced, onLocalEdit } from './changes';
import { syncNow, type SyncResult } from './sync';

export type SyncStatus = { state: 'idle' | 'syncing' | 'ok' | 'error'; message: string };
let status: SyncStatus = { state: 'idle', message: '' };
const listeners = new Set<(s: SyncStatus) => void>();
const set = (s: SyncStatus) => { status = s; listeners.forEach((f) => f(s)); };
export const getSyncStatus = () => status;
export const onSyncStatus = (f: (s: SyncStatus) => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const describeSync = (r: SyncResult) =>
  `${r.sent || r.got || r.removed ? `Synced: ${r.got} new or updated from family, ${r.sent} sent${r.removed ? `, ${r.removed} removed` : ''}.` : 'Everything is up to date.'} The family box holds ${r.total} recipe${r.total === 1 ? '' : 's'}.${r.photosFailed ? ` ${r.photosFailed} photo${r.photosFailed === 1 ? '' : 's'} could not be sent yet and will be tried again.` : ''}${r.rejected ? ` ${r.rejected} recipe${r.rejected === 1 ? ' was' : 's were'} too big for the box.` : ''}${r.kept ? ` ${r.kept} of your edits lost to a newer family edit; yours ${r.kept === 1 ? 'was' : 'were'} kept as a private copy ending in (your version).` : ''}${r.outdated ? ' A newer version of the app is out. Please update it in Settings so edits are never overwritten.' : ''}`;

let last = 0;
/** Sync now (used by the button). Throws nothing; the outcome is in the status. */
export async function runSync(): Promise<SyncResult | null> {
  set({ state: 'syncing', message: 'Syncing…' });
  try {
    const r = await syncNow();
    last = Date.now();
    if (!r) { set({ state: 'idle', message: '' }); return null; }
    set({ state: 'ok', message: describeSync(r) });
    if (r.got || r.removed || r.kept) notifySynced();
    return r;
  } catch (e) {
    set({ state: 'error', message: (e as Error).message });
    return null;
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function startAutoSync(): () => void {
  void runSync();
  const off1 = onLocalEdit(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { void runSync(); }, 3000);
  });
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active' && Date.now() - last > 30_000) void runSync();
  });
  return () => { off1(); sub.remove(); if (timer) clearTimeout(timer); };
}
