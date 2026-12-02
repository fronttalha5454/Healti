import { diffDays, type IsoDate } from './dates.js';

export interface ScheduleDay {
  id: string;
  position: number;
  dayType: 'training' | 'rest';
}

export interface NextDay {
  /** train: do `dayId` today · rest: today is the rest day `dayId` · done: today's workout is finished · empty: no days */
  state: 'train' | 'rest' | 'done' | 'empty';
  dayId: string | null;
  upcomingDayId: string | null;
}

/**
 * Notebook programs rotate "1. gün, 2. gün, …" regardless of weekday, so the
 * next day follows the last COMPLETED day. A rest day right after yesterday's
 * workout is today; if more time has passed the rest is considered taken.
 */
export function resolveNextDay(
  days: ScheduleDay[],
  last: { dayId: string | null; performedOn: IsoDate } | null,
  today: IsoDate,
  inProgressDayId?: string | null,
): NextDay {
  const sorted = [...days].sort((a, b) => a.position - b.position);
  if (sorted.length === 0) return { state: 'empty', dayId: null, upcomingDayId: null };

  const after = (idx: number) => sorted[(idx + 1) % sorted.length];
  const indexOf = (id: string | null) => sorted.findIndex((d) => d.id === id);

  if (inProgressDayId) {
    const idx = indexOf(inProgressDayId);
    if (idx >= 0) return { state: 'train', dayId: sorted[idx].id, upcomingDayId: after(idx).id };
  }

  const lastIdx = last ? indexOf(last.dayId) : -1;
  if (!last || lastIdx < 0) {
    const first = sorted[0];
    return { state: first.dayType === 'rest' ? 'rest' : 'train', dayId: first.id, upcomingDayId: after(0).id };
  }

  const daysSince = diffDays(today, last.performedOn);
  const nextIdx = (lastIdx + 1) % sorted.length;
  if (daysSince <= 0) return { state: 'done', dayId: sorted[lastIdx].id, upcomingDayId: sorted[nextIdx].id };

  const next = sorted[nextIdx];
  if (next.dayType !== 'rest') return { state: 'train', dayId: next.id, upcomingDayId: after(nextIdx).id };
  if (daysSince === 1) return { state: 'rest', dayId: next.id, upcomingDayId: after(nextIdx).id };

  // Rest already taken: move to the next training day (or stay on rest if the program is all rest).
  for (let step = 1; step <= sorted.length; step++) {
    const idx = (nextIdx + step) % sorted.length;
    if (sorted[idx].dayType !== 'rest') return { state: 'train', dayId: sorted[idx].id, upcomingDayId: after(idx).id };
  }
  return { state: 'rest', dayId: next.id, upcomingDayId: after(nextIdx).id };
}
