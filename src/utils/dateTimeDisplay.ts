const DATE_TIME_OPTS: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Human-readable start/end for routine list and briefing rows. */
export function formatDateTimeRange(
  startIso: string | null,
  endIso: string | null,
): string {
  if (!startIso) {
    return 'No time set';
  }
  const start = new Date(startIso);
  if (!endIso) {
    return start.toLocaleString(undefined, DATE_TIME_OPTS);
  }
  const end = new Date(endIso);
  const startLabel = start.toLocaleString(undefined, DATE_TIME_OPTS);
  if (sameLocalDay(start, end)) {
    const endTime = end.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    const startTime = start.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    const datePart = start.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    return `${datePart} · ${startTime} – ${endTime}`;
  }
  const endLabel = end.toLocaleString(undefined, DATE_TIME_OPTS);
  return `${startLabel} – ${endLabel}`;
}

export function formatInterval(start: Date, end: Date): string {
  return formatDateTimeRange(start.toISOString(), end.toISOString());
}