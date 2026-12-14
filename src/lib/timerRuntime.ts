import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Vibration } from 'react-native';
import { cancelTimerNotification, scheduleTimerNotification } from './notify';
import { getMeta, setMeta } from './db';
import { createTimerStore, type Timer } from './timers';

/** The app's one set of kitchen timers. They keep running while you move between screens. */
export const timerStore = createTimerStore({ now: Date.now, schedule: scheduleTimerNotification, cancel: cancelTimerNotification, onChange: (t) => { void setMeta('timers', JSON.stringify(t)).catch(() => {}); } });
let restored = false;
async function restoreOnce() {
  if (restored) return;
  restored = true;
  try { const v = JSON.parse((await getMeta('timers')) ?? '[]') as unknown; if (Array.isArray(v)) timerStore.restore(v as Timer[]); } catch { /* a damaged note must not break the kitchen */ }
}

/** Timers for a screen. Ticks once a second and buzzes the phone when one finishes. */
export function useTimers() {
  const list = useSyncExternalStore(timerStore.subscribe, timerStore.get);
  useEffect(() => { void restoreOnce(); }, []);
  useEffect(() => {
    const id = setInterval(() => {
      const done = timerStore.tick();
      if (done.length) {
        Vibration.vibrate([0, 500, 300, 500, 300, 500]);
        AccessibilityInfo.announceForAccessibility(`Timer done: ${done.map((t) => t.label).join(', ')}`);
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return list;
}
