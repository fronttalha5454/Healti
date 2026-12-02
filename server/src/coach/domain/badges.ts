import type { Badge } from '../contract.js';

export type { Badge };

/** Coach cue badges shown to the student. Order = display order. */
export const BADGES = ['heavy', 'cardio', 'form', 'assisted', 'slow', 'warmup', 'nutrition'] as const satisfies readonly Badge[];
// Compile-time check that BADGES lists every Badge.
type _AllBadgesListed = Exclude<Badge, (typeof BADGES)[number]> extends never ? true : never;
const _allBadgesListed: _AllBadgesListed = true;
void _allBadgesListed;

export const BADGE_LABELS: Record<Badge, string> = {
  heavy: 'Ağır gir',
  cardio: 'Kardiyo unutma',
  form: 'Tekniğe dikkat',
  assisted: 'Yardımlı olabilir',
  slow: 'Yavaş tempo',
  warmup: 'Isınmayı atlama',
  nutrition: 'Beslenmeye dikkat',
};

export function isBadge(v: string): v is Badge {
  return (BADGES as readonly string[]).includes(v);
}

/** De-duplicates and sorts badges into display order. */
export function normalizeBadges(values: readonly string[]): Badge[] {
  const set = new Set(values.filter(isBadge));
  return BADGES.filter((b) => set.has(b));
}
