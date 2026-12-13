import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Vibration } from 'react-native';
import { cancelTimerNotification, scheduleTimerNotification } from './notify';
import { createTimerStore } from './timers';

/** The app's one set of kitchen timers. They keep running while you move between screens. */
export const timerStore = createTimerStore({ now: Date.now, schedule: scheduleTimerNotification, cancel: cancelTimerNotification });

/** Timers for a screen. Ticks once a second and buzzes the phone when one finishes. */
export function useTimers() {
  const list = useSyncExternalStore(timerStore.subscribe, timerStore.get);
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
