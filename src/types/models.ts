import { z } from 'zod';

export const routineCategorySchema = z.enum([
  'Shopping',
  'Event',
  'Wish',
  'Class',
  'Doctor',
  'Reminder',
]);

export const routineStatusSchema = z.enum(['active', 'completed', 'deleted']);

export const calendarProviderSchema = z.enum([
  'device',
  'google',
  'outlook',
  'ics',
]);

export const offlineQueueActionSchema = z.enum([
  'voice_command',
  'receipt_image',
  'share_import',
]);

export type RoutineCategory = z.infer<typeof routineCategorySchema>;
export type RoutineStatus = z.infer<typeof routineStatusSchema>;
export type CalendarProvider = z.infer<typeof calendarProviderSchema>;
export type OfflineQueueAction = z.infer<typeof offlineQueueActionSchema>;

export type Routine = {
  id: string;
  title: string;
  category: RoutineCategory;
  start_time: string | null;
  end_time: string | null;
  notes: string | null;
  status: RoutineStatus;
  deleted_at: string | null;
  linked_receipt_id: string | null;
  created_at: string;
  updated_at: string;
};

export type CalendarConnection = {
  id: string;
  provider: CalendarProvider;
  account_label: string | null;
  external_calendar_id: string | null;
  color: string | null;
  sync_enabled: number;
  last_synced_at: string | null;
};

export type ExternalEventCacheRow = {
  id: string;
  connection_id: string;
  external_event_id: string;
  title: string | null;
  start_time: string;
  end_time: string;
  is_all_day: number;
  is_busy: number;
};

export const ROUTINE_CATEGORIES = routineCategorySchema.options;