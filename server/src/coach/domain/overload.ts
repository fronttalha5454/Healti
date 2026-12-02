import type { OverloadHint } from '../contract.js';

export interface RepRange {
  min: number;
  max: number;
}

/** "12" → 12–12, "8-10" → 8–10, "12-10" (pyramid) → 10–12; time/"max" → null. */
export function parseRepRange(reps: string | null): RepRange | null {
  if (!reps) return null;
  const m = /^\s*(\d{1,3})\s*(?:[-–]\s*(\d{1,3}))?\s*$/.exec(reps);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : a;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

export type { OverloadHint };

/**
 * Double progression: once every planned set reached the top of the rep range,
 * it is time to add weight; otherwise repeat the weight and chase reps.
 */
export function overloadHint(
  plannedSets: number | null,
  reps: string | null,
  last: { reps: number | null; completed: boolean }[],
): OverloadHint | null {
  const range = parseRepRange(reps);
  if (!range || last.length === 0) return null;
  const completed = last.filter((s) => s.completed);
  const needed = plannedSets ?? last.length;
  if (completed.length < needed) return 'repeat';
  return completed.every((s) => (s.reps ?? 0) >= range.max) ? 'increase' : 'repeat';
}
