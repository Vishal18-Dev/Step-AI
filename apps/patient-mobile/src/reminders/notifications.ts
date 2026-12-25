import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Reminder } from './plan';

const CHANNEL = 'reminders';

export type Permission = 'granted' | 'denied' | 'unavailable';

/** With the app already open, a reminder to open it would only be in the way. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: false,
    shouldShowList: false,
  }),
});

const toPermission = ({ granted, ios }: Notifications.NotificationPermissionsStatus): Permission =>
  granted || ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL ? 'granted' : 'denied';

export async function readPermission(): Promise<Permission> {
  return toPermission(await Notifications.getPermissionsAsync());
}

/** Shows the phone's own question the first time. After a no, only the phone's settings can change it. */
export async function askPermission(channelName: string): Promise<Permission> {
  // Android shows its question only once the app has a channel.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: channelName,
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  return toPermission(
    await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    }),
  );
}

export async function cancelReminders(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

/** Replaces every waiting reminder, so an old plan can never remind anyone. */
export async function replaceReminders(
  reminders: Reminder[],
  textOf: (kind: Reminder['kind']) => { title: string; body: string },
): Promise<void> {
  await cancelReminders();
  for (const { kind, at } of reminders) {
    await Notifications.scheduleNotificationAsync({
      content: textOf(kind),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  }
}
