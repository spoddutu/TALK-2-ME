import type { CalendarProvider } from '@/src/types/models';

export type CalendarSyncResult = {
  provider: CalendarProvider;
  connectionsSynced: number;
  eventsCached: number;
  skipped?: string;
};

export type CalendarAdapter = {
  readonly provider: CalendarProvider;
  /** Pull events for the window and persist into SQLite cache tables. */
  sync(windowStart: Date, windowEnd: Date): Promise<CalendarSyncResult>;
};

export type CalendarAdapterRegistry = {
  getAdapter(provider: CalendarProvider): CalendarAdapter | null;
  listAdapters(): CalendarAdapter[];
};

export function createAdapterRegistry(
  adapters: CalendarAdapter[],
): CalendarAdapterRegistry {
  const byProvider = new Map(adapters.map((a) => [a.provider, a]));
  return {
    getAdapter(provider) {
      return byProvider.get(provider) ?? null;
    },
    listAdapters() {
      return adapters;
    },
  };
}