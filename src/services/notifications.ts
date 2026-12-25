import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const MORNING_BRIEFING_KEY = 'talk2me_morning_briefing_enabled';
const MORNING_BRIEFING_NOTIFICATION_ID = 'talk2me-morning-briefing-7am';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function getMorningBriefingEnabled(): Promise<boolean> {
  const value = await SecureStore.getItemAsync(MORNING_BRIEFING_KEY);
  return value === '1';
}

async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  const settings = await Notifications.getPermissionsAsync();
  if (settings.granted) {
    return true;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function setMorningBriefingEnabled(
  enabled: boolean,
): Promise<{ ok: boolean; message?: string }> {
  if (enabled) {
    const permitted = await ensureNotificationPermission();
    if (!permitted) {
      return {
        ok: false,
        message: 'Notification permission is required for the 7:00 AM briefing.',
      };
    }
    await SecureStore.setItemAsync(MORNING_BRIEFING_KEY, '1');
    await scheduleMorningBriefing();
    return { ok: true };
  }

  await SecureStore.deleteItemAsync(MORNING_BRIEFING_KEY);
  await Notifications.cancelScheduledNotificationAsync(
    MORNING_BRIEFING_NOTIFICATION_ID,
  );
  return { ok: true };
}

export async function scheduleMorningBriefing(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  const enabled = await getMorningBriefingEnabled();
  if (!enabled) {
    return;
  }

  await Notifications.cancelScheduledNotificationAsync(
    MORNING_BRIEFING_NOTIFICATION_ID,
  );

  const trigger = {
    type: SchedulableTriggerInputTypes.DAILY,
    hour: 7,
    minute: 0,
  } satisfies Notifications.DailyTriggerInput;

  await Notifications.scheduleNotificationAsync({
    identifier: MORNING_BRIEFING_NOTIFICATION_ID,
    content: {
      title: 'Morning briefing',
      body: 'Open Talk 2 Me for today’s schedule and priorities.',
    },
    trigger,
  });
}