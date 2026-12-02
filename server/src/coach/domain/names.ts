/**
 * Normalised key for "is this the same exercise?" — used to find last time's
 * weights even when the coach spelled it differently in a new program.
 */
const SPELLING_FIXES: Array<[RegExp, string]> = [
  [/\bdumbell\b|\bdumbel\b|\bdambil\b|\bdumbbel\b/g, 'dumbbell'],
  [/\bbarbel\b|\bbarbil\b/g, 'barbell'],
  [/\btripseps\b|\btriseps\b|\btricep\b|\btrisep\b/g, 'triceps'],
  [/\bbiseps\b|\bbisep\b|\bbisiceps\b|\bbisers\b|\bbicep\b/g, 'biceps'],
  [/\bdealift\b|\bdedlift\b/g, 'deadlift'],
  [/\bpull down\b/g, 'pulldown'],
  [/\bpush down\b/g, 'pushdown'],
  [/\bextention\b|\bextansion\b|\bextension\b/g, 'extension'],
];

export function exerciseKey(name: string): string {
  let s = name
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  for (const [re, fix] of SPELLING_FIXES) s = s.replace(re, fix);
  return s;
}
