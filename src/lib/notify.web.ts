/** Timers on the web only run while the page is open: no background alarm. */
export async function scheduleTimerNotification(_label: string, _seconds: number): Promise<string | null> {
  return null;
}
export async function cancelTimerNotification(_id: string): Promise<void> {}
export const notificationsAllowed = async () => false;
