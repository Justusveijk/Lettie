import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { say } from './lang';

export interface Reminder {
  id: string;
  /** The whole text, for the first version of the app; newer ones show title and body. */
  what: string;
  title?: string;
  body?: string;
  at: string;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Android wants to know what kind of notification it is; people can switch each kind off. */
const CHANNEL = 'herinneringen';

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
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: say('Herinneringen', 'Reminders'),
        importance: Notifications.AndroidImportance.HIGH,
        // On a locked phone only that there is a reminder: it can be about a debt or a hospital. (An iPhone hides it by itself.)
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    }
    // Asked only now, when there is something to remind of. "No" is fine: Lettie also sends a mail.
    if (!(await Notifications.requestPermissionsAsync()).granted) return;
    for (const r of coming) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title ?? say('Herinnering van Lettie', 'Reminder from Lettie'), body: r.body ?? r.what, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at), channelId: CHANNEL },
      });
    }
  });
  last = run;
  return run;
}
