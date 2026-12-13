import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL = 'timers';
let ready: Promise<boolean> | null = null;

/** Set up the "timer done" alarm and ask for permission once. Resolves false if the phone said no. */
function setup(): Promise<boolean> {
  ready ??= (async () => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Kitchen timers',
        // eslint-disable-next-line import/namespace -- re-exported with `export *`, which the lint rule cannot follow
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 500, 250, 500, 250, 500],
        sound: 'default',
      });
    }
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    return (await Notifications.requestPermissionsAsync()).granted;
  })().catch(() => false);
  return ready;
}

/** Schedule the alarm for a timer. Returns its id, or null when notifications are off (the timer still works while the app is open). */
export async function scheduleTimerNotification(label: string, seconds: number): Promise<string | null> {
  if (!(await setup())) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title: 'Timer done', body: label, sound: true },
    // A fixed time on the clock, delivered as an alarm, so Android rings it on time even with the screen off.
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + Math.max(1, Math.round(seconds)) * 1000), channelId: CHANNEL, delivery: 'alarmClock' },
  });
}

export async function cancelTimerNotification(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
}

export const notificationsAllowed = () => setup();
