const COLOMBO_TZ = 'Asia/Colombo';

/**
 * Returns today's date as YYYY-MM-DD in Asia/Colombo timezone.
 */
export function getColomboToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Normalizes various date strings or Google Sheets ISO timestamps into YYYY-MM-DD (Asia/Colombo).
 */
export function normalizeSheetDate(raw: unknown): string {
  if (!raw) return getColomboToday();
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: COLOMBO_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(parsed);
  }
  return str.slice(0, 10);
}

/**
 * Returns YYYY-MM-DD offset by `daysAgo` from Asia/Colombo today.
 */
export function getDateDaysAgo(daysAgo: number): string {
  const today = getColomboToday();
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - daysAgo);
  return dt.toISOString().slice(0, 10);
}

/**
 * Checks whether a YYYY-MM-DD date string is within the last `days` days (inclusive of today).
 */
export function isWithinLastDays(dateStr: string, days: number): boolean {
  const normalized = normalizeSheetDate(dateStr);
  const cutoff = getDateDaysAgo(days - 1);
  return normalized >= cutoff;
}

export function formatColomboDateTime(iso?: string): string {
  const dt = iso ? new Date(iso) : new Date();
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_TZ,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(dt);
}
