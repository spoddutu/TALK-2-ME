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