import { describe, expect, it } from 'vitest';
import { resolveNextDay } from './schedule.js';

// Defterdeki 6 günlük split: 4. gün Off.
const days = [1, 2, 3, 4, 5, 6].map((p) => ({ id: `d${p}`, position: p, dayType: p === 4 ? ('rest' as const) : ('training' as const) }));
const today = '2026-12-02';

describe('sıradaki gün', () => {
  it('starts with day 1 when nothing has been done yet', () => {
    expect(resolveNextDay(days, null, today)).toEqual({ state: 'train', dayId: 'd1', upcomingDayId: 'd2' });
  });

  it('continues with the day after the last completed one', () => {
    expect(resolveNextDay(days, { dayId: 'd1', performedOn: '2026-11-30' }, today)).toMatchObject({ state: 'train', dayId: 'd2' });
  });

  it('shows the rest day when the last workout was yesterday', () => {
    expect(resolveNextDay(days, { dayId: 'd3', performedOn: '2026-12-01' }, today)).toEqual({ state: 'rest', dayId: 'd4', upcomingDayId: 'd5' });
  });

  it('assumes the rest was taken when the last workout was two or more days ago', () => {
    expect(resolveNextDay(days, { dayId: 'd3', performedOn: '2026-11-29' }, today)).toEqual({ state: 'train', dayId: 'd5', upcomingDayId: 'd6' });
  });

  it('wraps around after the last day', () => {
    expect(resolveNextDay(days, { dayId: 'd6', performedOn: '2026-11-30' }, today)).toMatchObject({ state: 'train', dayId: 'd1' });
  });

  it('reports done when today\'s workout is already completed', () => {
    expect(resolveNextDay(days, { dayId: 'd2', performedOn: today }, today)).toEqual({ state: 'done', dayId: 'd2', upcomingDayId: 'd3' });
  });

  it('reopens a workout that is in progress', () => {
    expect(resolveNextDay(days, { dayId: 'd1', performedOn: '2026-11-30' }, today, 'd5')).toMatchObject({ state: 'train', dayId: 'd5' });
  });

  it('starts again from day 1 when the last day was removed from the program', () => {
    expect(resolveNextDay(days, { dayId: 'gone', performedOn: '2026-11-30' }, today)).toMatchObject({ state: 'train', dayId: 'd1' });
  });

  it('handles a single full-body day', () => {
    const fb = [{ id: 'fb', position: 1, dayType: 'training' as const }];
    expect(resolveNextDay(fb, { dayId: 'fb', performedOn: '2026-11-30' }, today)).toEqual({ state: 'train', dayId: 'fb', upcomingDayId: 'fb' });
  });

  it('is empty for a program without days', () => {
    expect(resolveNextDay([], null, today)).toEqual({ state: 'empty', dayId: null, upcomingDayId: null });
  });
});
