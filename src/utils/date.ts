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
 * Returns the exact Asia/Colombo timestamp as YYYY-MM-DD HH:mm:ss.
 */
export function getColomboTimestamp(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00';

  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
}

/**
 * Formats an ISO string into HH:MM:SS in Asia/Colombo timezone.
 */
export function formatColomboTimeOnly(iso?: string | null): string {
  if (!iso) return '--:--:--';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '--:--:--';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(dt);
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
 * Normalizes a Logged_At field from Google Sheets (handles Date objects/ISO strings or plain strings).
 */
export function normalizeLoggedAt(raw: unknown): string {
  if (!raw) return '';
  const str = String(raw).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(str)) {
    return str;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return getColomboTimestamp(parsed);
  }
  return str;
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
