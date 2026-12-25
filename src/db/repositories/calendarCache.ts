import { getDatabase } from '@/src/db/client';
import type {
  CalendarConnection,
  CalendarProvider,
  ExternalEventCacheRow,
} from '@/src/types/models';
import { createId } from '@/src/utils/id';

function nowIso(): string {
  return new Date().toISOString();
}

function mapConnection(row: Record<string, unknown>): CalendarConnection {
  return {
    id: String(row.id),
    provider: row.provider as CalendarProvider,
    account_label: row.account_label != null ? String(row.account_label) : null,
    external_calendar_id:
      row.external_calendar_id != null
        ? String(row.external_calendar_id)
        : null,
    color: row.color != null ? String(row.color) : null,
    sync_enabled: Number(row.sync_enabled),
    last_synced_at:
      row.last_synced_at != null ? String(row.last_synced_at) : null,
  };
}

function mapEvent(row: Record<string, unknown>): ExternalEventCacheRow {
  return {
    id: String(row.id),
    connection_id: String(row.connection_id),
    external_event_id: String(row.external_event_id),
    title: row.title != null ? String(row.title) : null,
    start_time: String(row.start_time),
    end_time: String(row.end_time),
    is_all_day: Number(row.is_all_day),
    is_busy: Number(row.is_busy),
  };
}

export async function listCalendarConnections(
  provider?: CalendarProvider,
): Promise<CalendarConnection[]> {
  const db = await getDatabase();
  if (provider) {
    const rows = await db.getAllAsync<Record<string, unknown>>(
      'SELECT * FROM calendar_connections WHERE provider = ? ORDER BY account_label',
      [provider],
    );
    return rows.map(mapConnection);
  }
  const rows = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM calendar_connections ORDER BY provider, account_label',
  );
  return rows.map(mapConnection);
}

export async function upsertCalendarConnection(input: {
  provider: CalendarProvider;
  external_calendar_id: string;
  account_label?: string | null;
  color?: string | null;
  sync_enabled?: boolean;
}): Promise<CalendarConnection> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<Record<string, unknown>>(
    `SELECT * FROM calendar_connections
     WHERE provider = ? AND external_calendar_id = ?`,
    [input.provider, input.external_calendar_id],
  );

  const ts = nowIso();
  if (existing) {
    const prior = mapConnection(existing);
    await db.runAsync(
      `UPDATE calendar_connections SET
        account_label = ?,
        color = ?,
        sync_enabled = ?,
        last_synced_at = ?
      WHERE id = ?`,
      [
        input.account_label ?? prior.account_label,
        input.color ?? prior.color,
        input.sync_enabled === false ? 0 : 1,
        ts,
        prior.id,
      ],
    );
    return mapConnection(
      (await db.getFirstAsync<Record<string, unknown>>(
        'SELECT * FROM calendar_connections WHERE id = ?',
        [String(existing.id)],
      ))!,
    );
  }

  const id = createId();
  await db.runAsync(
    `INSERT INTO calendar_connections (
      id, provider, account_label, external_calendar_id, color, sync_enabled, last_synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.provider,
      input.account_label ?? null,
      input.external_calendar_id,
      input.color ?? null,
      input.sync_enabled === false ? 0 : 1,
      ts,
    ],
  );
  const row = await db.getFirstAsync<Record<string, unknown>>(
    'SELECT * FROM calendar_connections WHERE id = ?',
    [id],
  );
  return mapConnection(row!);
}

export async function replaceCachedEventsForConnection(
  connectionId: string,
  events: Omit<ExternalEventCacheRow, 'id' | 'connection_id'>[],
): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'DELETE FROM external_events_cache WHERE connection_id = ?',
      [connectionId],
    );
    for (const event of events) {
      await db.runAsync(
        `INSERT INTO external_events_cache (
          id, connection_id, external_event_id, title, start_time, end_time, is_all_day, is_busy
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          createId(),
          connectionId,
          event.external_event_id,
          event.title,
          event.start_time,
          event.end_time,
          event.is_all_day,
          event.is_busy,
        ],
      );
    }
  });
}

export async function listCachedEventsInRange(
  rangeStartIso: string,
  rangeEndIso: string,
): Promise<ExternalEventCacheRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT e.* FROM external_events_cache e
     INNER JOIN calendar_connections c ON c.id = e.connection_id
     WHERE c.sync_enabled = 1
       AND e.is_busy = 1
       AND e.end_time >= ?
       AND e.start_time <= ?
     ORDER BY e.start_time ASC`,
    [rangeStartIso, rangeEndIso],
  );
  return rows.map(mapEvent);
}