import type { Badge } from '@contract';
import { BADGE_LABELS } from '@/lib/logic';

/** Coach cue badges: warm colours so they read as "your coach says". */
export function BadgeChips({ badges }: { badges: Badge[] }) {
  if (!badges.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((b) => (
        <span key={b} className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-warning/15 text-warning">
          {BADGE_LABELS[b]}
        </span>
      ))}
    </div>
  );
}
