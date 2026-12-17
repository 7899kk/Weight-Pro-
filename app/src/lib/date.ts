// Local-date helpers.
// The app stores days as YYYY-MM-DD in the user's own timezone.
// Never use toISOString() for a calendar day: it converts to UTC and can
// shift the day by one in India (UTC+5:30) and other timezones.

/** Format a Date as YYYY-MM-DD using the device's local timezone. */
export function localDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parse YYYY-MM-DD as local midnight (not UTC midnight). */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date(NaN);
  return new Date(y, m - 1, d);
}

/** Add days to a YYYY-MM-DD string and return a YYYY-MM-DD string. */
export function addDaysStr(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() + days);
  return localDateStr(d);
}
