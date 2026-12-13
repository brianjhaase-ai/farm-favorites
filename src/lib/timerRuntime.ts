import { useEffect, useSyncExternalStore } from 'react';
import { Vibration } from 'react-native';
import { cancelTimerNotification, scheduleTimerNotification } from './notify';
import { createTimerStore } from './timers';

/** The app's one set of kitchen timers. They keep running while you move between screens. */
export const timerStore = createTimerStore({ now: Date.now, schedule: scheduleTimerNotification, cancel: cancelTimerNotification });

/** Timers for a screen. Ticks once a second and buzzes the phone when one finishes. */
export function useTimers() {
  const list = useSyncExternalStore(timerStore.subscribe, timerStore.get);
  useEffect(() => {
    const id = setInterval(() => {
      if (timerStore.tick().length) Vibration.vibrate([0, 500, 300, 500, 300, 500]);
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return list;
}
