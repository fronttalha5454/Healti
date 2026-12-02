/** Turkish formatting helpers shared by the coach panel. Money is in kuruş. */

const decimal = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
/** 62.5 → "62,5" */
export const formatKg = (kg: number) => decimal.format(kg);

const tl = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const tlFixed = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateLong = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dateShort = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function formatTRY(kurus: number): string {
  return `${kurus % 100 === 0 ? tl.format(kurus / 100) : tlFixed.format(kurus / 100)} TL`;
}

/** "1200", "1.200", "1.250,50", "1250.5", "1200 TL" → kuruş. null when empty or not a positive amount. */
export function parseTRYInput(input: string): number | null {
  let s = input.replace(/tl|₺/gi, '').replace(/\s+/g, '');
  // A single dot followed by 1–2 digits is a decimal point ("1250.5"); with 3 digits it groups thousands ("1.250").
  if (/^\d+\.\d{1,2}$/.test(s)) s = s.replace('.', ',');
  if (!s || !/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.replace(/\./g, '').split(',');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** Kuruş → editable text the parser reads back: 125050 → "1250,50", 120000 → "1200". */
export function toTRYInput(kurus: number): string {
  const whole = Math.floor(kurus / 100);
  const frac = kurus % 100;
  return frac ? `${whole},${String(frac).padStart(2, '0')}` : String(whole);
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function formatDateTr(iso: string): string {
  return dateLong.format(utc(iso));
}

export function formatDateShort(iso: string): string {
  return dateShort.format(utc(iso));
}

export function diffDays(a: string, b: string): number {
  return Math.round((utc(a).getTime() - utc(b).getTime()) / 86_400_000);
}

export function relativeDay(iso: string, today: string): string {
  const d = diffDays(today, iso);
  if (d === 0) return 'Bugün';
  if (d === 1) return 'Dün';
  if (d > 1 && d < 7) return `${d} gün önce`;
  return formatDateShort(iso);
}

export function remainingLabel(remainingDays: number): string {
  if (remainingDays <= 0) return 'Süresi doldu';
  if (remainingDays === 1) return 'Son gün';
  return `${remainingDays} gün kaldı`;
}

export function formatSetsReps(sets: number | null, reps: string | null): string {
  if (sets && reps) return `${sets}×${reps}`;
  if (sets) return `${sets} set`;
  if (reps) return `${reps} tekrar`;
  return '—';
}

/** Today in Istanbul (UTC+3, no DST). */
export function todayIso(now = new Date()): string {
  return new Date(now.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}
