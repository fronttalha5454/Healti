/**
 * Calendar-day arithmetic on ISO dates ('YYYY-MM-DD').
 *
 * Packages and workouts are about calendar days in Turkey, not instants, so we
 * never let a time zone leak into the maths: every date is treated as a UTC
 * midnight and "today" is computed once, in Europe/Istanbul (UTC+3, no DST).
 */
export type IsoDate = string;

const DAY_MS = 86_400_000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtcMs(d: IsoDate): number {
  const m = ISO_RE.exec(d);
  if (!m) throw new Error(`Geçersiz tarih: ${d}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isIsoDate(s: string): boolean {
  const m = ISO_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

export function todayInIstanbul(now: Date = new Date()): IsoDate {
  // Turkey has been on permanent UTC+3 since 2016.
  return fromUtcMs(now.getTime() + 3 * 3_600_000);
}

export function addDays(d: IsoDate, n: number): IsoDate {
  return fromUtcMs(toUtcMs(d) + n * DAY_MS);
}

/** Whole days from b to a (a − b). */
export function diffDays(a: IsoDate, b: IsoDate): number {
  return Math.round((toUtcMs(a) - toUtcMs(b)) / DAY_MS);
}

/** "27.10.2026", "02/11/2026", "2.11.2026" → ISO date, or null when not a real date. */
export function parseTrDate(s: string): IsoDate | null {
  const m = /^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s*$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isIsoDate(iso) ? iso : null;
}
