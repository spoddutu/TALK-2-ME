import {
  EntityTypes,
  getCalendarPermissionsAsync,
  getCalendarsAsync,
  getEventsAsync,
  requestCalendarPermissionsAsync,
} from 'expo-calendar/legacy';
import { Platform } from 'react-native';

import {
  listCalendarConnections,
  replaceCachedEventsForConnection,
  upsertCalendarConnection,
} from '@/src/db/repositories/calendarCache';
import type { CalendarAdapter, CalendarSyncResult } from '@/src/services/calendars/adapter';

function eventEndIso(start: Date, end: Date | null | undefined): string {
  if (end && end.getTime() > start.getTime()) {
    return end.toISOString();
  }
  return new Date(start.getTime() + 60 * 60 * 1000).toISOString();
}

async function ensureReadCalendarPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  const existing = await getCalendarPermissionsAsync();
  if (existing.granted) {
    return true;
  }
  const requested = await requestCalendarPermissionsAsync();
  return requested.granted;
}

export async function syncDeviceCalendars(
  windowStart: Date,
  windowEnd: Date,
): Promise<CalendarSyncResult> {
  if (Platform.OS === 'web') {
    return {
      provider: 'device',
      connectionsSynced: 0,
      eventsCached: 0,
      skipped: 'Device calendars are unavailable on web.',
    };
  }

  try {
    const permitted = await ensureReadCalendarPermission();
    if (!permitted) {
      return {
        provider: 'device',
        connectionsSynced: 0,
        eventsCached: 0,
        skipped: 'Calendar permission not granted.',
      };
    }

    const calendars = await getCalendarsAsync(EntityTypes.EVENT);
    let connectionsSynced = 0;
    let eventsCached = 0;

    for (const calendar of calendars) {
      const externalId = calendar.id;
      if (!externalId) {
        continue;
      }
      const connection = await upsertCalendarConnection({
        provider: 'device',
        external_calendar_id: externalId,
        account_label:
          calendar.title ?? calendar.source?.name ?? 'Device calendar',
        color: calendar.color ?? null,
        sync_enabled: true,
      });
      connectionsSynced += 1;

      const events = await getEventsAsync(
        [externalId],
        windowStart,
        windowEnd,
      );
      const payload = events.map((event) => {
        const start =
          event.startDate instanceof Date
            ? event.startDate
            : new Date(event.startDate as string | number);
        const endRaw =
          event.endDate instanceof Date
            ? event.endDate
            : event.endDate != null
              ? new Date(event.endDate as string | number)
              : null;
        const allDay = Boolean(event.allDay);
        return {
          external_event_id: event.id,
          title: event.title ?? '(No title)',
          start_time: start.toISOString(),
          end_time: eventEndIso(start, endRaw),
          is_all_day: allDay ? 1 : 0,
          is_busy: event.availability === 'free' ? 0 : 1,
        };
      });

      await replaceCachedEventsForConnection(connection.id, payload);
      eventsCached += payload.length;
    }

    return { provider: 'device', connectionsSynced, eventsCached };
  } catch (err) {
    return {
      provider: 'device',
      connectionsSynced: 0,
      eventsCached: 0,
      skipped:
        err instanceof Error ? err.message : 'Device calendar sync failed.',
    };
  }
}

export const deviceCalendarAdapter: CalendarAdapter = {
  provider: 'device',
  sync: syncDeviceCalendars,
};

/** Enabled device connections stored locally (after at least one sync). */
export async function getDeviceConnectionIds(): Promise<string[]> {
  const connections = await listCalendarConnections('device');
  return connections.filter((c) => c.sync_enabled).map((c) => c.id);
}