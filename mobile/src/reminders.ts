import * as Notifications from 'expo-notifications';

export interface Reminder {
  id: string;
  what: string;
  at: string;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let last: Promise<unknown> = Promise.resolve();

/**
 * Plans the notifications on the phone itself; nothing goes through a push server. The web page
 * always sends the whole list, so what is no longer on it (done, deleted, signed out) disappears.
 * One at a time: two lists at once could leave doubles.
 */
export function planReminders(items: Reminder[]): Promise<void> {
  const run = last.catch(() => {}).then(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const coming = items.filter((r) => new Date(r.at).getTime() > Date.now());
    if (!coming.length) return;
    // Asked only now, when there is something to remind of. "No" is fine: Lettie also sends a mail.
    if (!(await Notifications.requestPermissionsAsync()).granted) return;
    for (const r of coming) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: 'Herinnering van Lettie', body: r.what, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at) },
      });
    }
  });
  last = run;
  return run;
}
