export const STALE_SYNC_THRESHOLD_MS = 60 * 60 * 1000; // 1 hour

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
});

function formatDayMonth(date: Date, now: Date): string {
  const dayMonth = `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
  if (date.getFullYear() === now.getFullYear()) {
    return dayMonth;
  }
  return `${dayMonth}, ${date.getFullYear()}`;
}

function isSameLocalCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Returns true if there is no recorded sync timestamp or if the last sync
 * occurred at least 1 hour ago relative to `nowMs`.
 */
export function isSyncStale(
  lastSyncedAt: Date | null,
  nowMs: number = Date.now()
): boolean {
  if (!lastSyncedAt) return true;
  return nowMs - lastSyncedAt.getTime() >= STALE_SYNC_THRESHOLD_MS;
}

/**
 * Formats a sync timestamp as a compact relative string (or short date after 7 days)
 * using deterministic month abbreviations across runtimes.
 */
export function formatRelativeSyncTime(
  date: Date | null,
  nowMs: number = Date.now()
): string {
  if (!date) return 'Never';

  const diffMs = Math.max(0, nowMs - date.getTime());
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatDayMonth(date, new Date(nowMs));
}

/**
 * Formats a sync timestamp with an unambiguous calendar day/date and 12-hour time
 * (without seconds), suitable for Settings and desktop hover tooltips.
 */
export function formatAbsoluteSyncTime(
  date: Date | null,
  nowMs: number = Date.now()
): string {
  if (!date) return 'Not yet synced';

  const now = new Date(nowMs);
  const time = TIME_FORMATTER.format(date);

  if (isSameLocalCalendarDay(date, now)) {
    return `Today at ${time}`;
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (isSameLocalCalendarDay(date, yesterday)) {
    return `Yesterday at ${time}`;
  }

  return `${formatDayMonth(date, now)} at ${time}`;
}
