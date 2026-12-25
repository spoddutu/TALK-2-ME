import { listCachedEventsInRange } from '@/src/db/repositories/calendarCache';
import { listRoutines } from '@/src/db/repositories/routines';
import { syncDeviceCalendars } from '@/src/services/calendars/device';

export type BusyBlockSource = 'routine' | 'external';

export type BusyBlock = {
  id: string;
  title: string;
  start: Date;
  end: Date;
  source: BusyBlockSource;
};

export type TimeSlot = {
  start: Date;
  end: Date;
};

export type SlotFinderOptions = {
  /** Minutes padded before/after each busy block (default 15). */
  travelBufferMinutes?: number;
  dayStartHour?: number;
  dayEndHour?: number;
  excludeRoutineId?: string;
  /** When true, refreshes device calendar cache for the day window first. */
  refreshDeviceCalendars?: boolean;
};

export type SlotAnalysis = {
  conflicts: BusyBlock[];
  openSlots: TimeSlot[];
  busyBlocks: BusyBlock[];
};

const DEFAULT_BUFFER_MIN = 15;
const DEFAULT_DAY_START = 7;
const DEFAULT_DAY_END = 22;

function mergeIntervals(blocks: { start: Date; end: Date }[]): { start: Date; end: Date }[] {
  if (blocks.length === 0) {
    return [];
  }
  const sorted = [...blocks].sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: { start: Date; end: Date }[] = [];
  let current = { ...sorted[0] };
  for (let i = 1; i < sorted.length; i += 1) {
    const next = sorted[i];
    if (next.start.getTime() <= current.end.getTime()) {
      if (next.end.getTime() > current.end.getTime()) {
        current.end = next.end;
      }
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);
  return merged;
}

function expandWithBuffer(
  blocks: BusyBlock[],
  bufferMinutes: number,
): { start: Date; end: Date }[] {
  const bufferMs = bufferMinutes * 60 * 1000;
  return blocks.map((b) => ({
    start: new Date(b.start.getTime() - bufferMs),
    end: new Date(b.end.getTime() + bufferMs),
  }));
}

function overlaps(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime();
}

function localDayBounds(day: Date, startHour: number, endHour: number): {
  dayStart: Date;
  dayEnd: Date;
} {
  const dayStart = new Date(day);
  dayStart.setHours(startHour, 0, 0, 0);
  const dayEnd = new Date(day);
  dayEnd.setHours(endHour, 0, 0, 0);
  return { dayStart, dayEnd };
}

export function findConflictsForProposed(
  proposedStart: Date,
  proposedEnd: Date,
  busyBlocks: BusyBlock[],
  travelBufferMinutes = DEFAULT_BUFFER_MIN,
): BusyBlock[] {
  return busyBlocks.filter((block) => {
    const paddedStart = new Date(block.start.getTime() - travelBufferMinutes * 60 * 1000);
    const paddedEnd = new Date(block.end.getTime() + travelBufferMinutes * 60 * 1000);
    return overlaps(proposedStart, proposedEnd, paddedStart, paddedEnd);
  }).filter((block, index, self) => self.findIndex((b) => b.id === block.id) === index);
}

export function findOpenSlots(
  day: Date,
  durationMinutes: number,
  busyBlocks: BusyBlock[],
  travelBufferMinutes = DEFAULT_BUFFER_MIN,
  maxSlots = 3,
  dayStartHour = DEFAULT_DAY_START,
  dayEndHour = DEFAULT_DAY_END,
): TimeSlot[] {
  const { dayStart, dayEnd } = localDayBounds(day, dayStartHour, dayEndHour);
  const durationMs = durationMinutes * 60 * 1000;
  const busy = mergeIntervals(
    expandWithBuffer(
      busyBlocks.filter((b) => overlaps(b.start, b.end, dayStart, dayEnd)),
      travelBufferMinutes,
    ),
  );

  const gaps: { start: number; end: number }[] = [];
  let cursor = dayStart.getTime();

  for (const block of busy) {
    const blockStart = Math.max(block.start.getTime(), dayStart.getTime());
    const blockEnd = Math.min(block.end.getTime(), dayEnd.getTime());
    if (blockEnd <= dayStart.getTime() || blockStart >= dayEnd.getTime()) {
      continue;
    }
    if (blockStart > cursor) {
      gaps.push({ start: cursor, end: blockStart });
    }
    cursor = Math.max(cursor, blockEnd);
  }
  if (cursor < dayEnd.getTime()) {
    gaps.push({ start: cursor, end: dayEnd.getTime() });
  }

  const slots: TimeSlot[] = [];
  for (const gap of gaps) {
    let slotStart = gap.start;
    while (slotStart + durationMs <= gap.end && slots.length < maxSlots) {
      const start = new Date(slotStart);
      const end = new Date(slotStart + durationMs);
      if (
        findConflictsForProposed(start, end, busyBlocks, travelBufferMinutes)
          .length === 0
      ) {
        slots.push({ start, end });
      }
      slotStart += durationMs + travelBufferMinutes * 60 * 1000;
    }
    if (slots.length >= maxSlots) {
      break;
    }
  }

  return slots.slice(0, maxSlots);
}

async function loadBusyBlocks(
  rangeStart: Date,
  rangeEnd: Date,
  excludeRoutineId?: string,
): Promise<BusyBlock[]> {
  const fromIso = rangeStart.toISOString();
  const toIso = rangeEnd.toISOString();

  const routines = await listRoutines({
    status: 'active',
    fromIso,
    toIso,
  });

  const routineBlocks: BusyBlock[] = routines
    .filter((r) => r.id !== excludeRoutineId && r.start_time && r.end_time)
    .map((r) => ({
      id: r.id,
      title: r.title,
      start: new Date(r.start_time!),
      end: new Date(r.end_time!),
      source: 'routine' as const,
    }));

  const external = await listCachedEventsInRange(fromIso, toIso);
  const externalBlocks: BusyBlock[] = external.map((e) => ({
    id: e.id,
    title: e.title ?? 'Calendar event',
    start: new Date(e.start_time),
    end: new Date(e.end_time),
    source: 'external' as const,
  }));

  return [...routineBlocks, ...externalBlocks].sort(
    (a, b) => a.start.getTime() - b.start.getTime(),
  );
}

export async function analyzeDaySlots(
  day: Date,
  durationMinutes: number,
  options: SlotFinderOptions = {},
  proposed?: { start: Date; end: Date },
): Promise<SlotAnalysis> {
  const buffer = options.travelBufferMinutes ?? DEFAULT_BUFFER_MIN;
  const { dayStart, dayEnd } = localDayBounds(
    day,
    options.dayStartHour ?? DEFAULT_DAY_START,
    options.dayEndHour ?? DEFAULT_DAY_END,
  );

  const windowStart = new Date(dayStart);
  windowStart.setDate(windowStart.getDate() - 1);
  const windowEnd = new Date(dayEnd);
  windowEnd.setDate(windowEnd.getDate() + 1);

  if (options.refreshDeviceCalendars !== false) {
    await syncDeviceCalendars(windowStart, windowEnd);
  }

  const busyBlocks = await loadBusyBlocks(
    windowStart,
    windowEnd,
    options.excludeRoutineId,
  );

  const conflicts = proposed
    ? findConflictsForProposed(proposed.start, proposed.end, busyBlocks, buffer)
    : [];

  const openSlots = findOpenSlots(
    day,
    durationMinutes,
    busyBlocks,
    buffer,
    3,
    options.dayStartHour ?? DEFAULT_DAY_START,
    options.dayEndHour ?? DEFAULT_DAY_END,
  );

  return { conflicts, openSlots, busyBlocks };
}

export async function loadMergedScheduleForRange(
  rangeStart: Date,
  rangeEnd: Date,
  options: Pick<SlotFinderOptions, 'refreshDeviceCalendars'> = {},
): Promise<BusyBlock[]> {
  if (options.refreshDeviceCalendars !== false) {
    await syncDeviceCalendars(rangeStart, rangeEnd);
  }
  return loadBusyBlocks(rangeStart, rangeEnd);
}