import { describe, expect, it } from 'vitest';
import { overloadHint, parseRepRange } from './overload.js';

const done = (reps: number) => ({ reps, completed: true });

describe('tekrar aralığı', () => {
  it('reads plain, ranged and descending (pyramid) reps', () => {
    expect(parseRepRange('12')).toEqual({ min: 12, max: 12 });
    expect(parseRepRange('8-10')).toEqual({ min: 8, max: 10 });
    expect(parseRepRange('12-10')).toEqual({ min: 10, max: 12 });
    expect(parseRepRange(' 15 - 20 ')).toEqual({ min: 15, max: 20 });
  });

  it('has no range for time or max reps', () => {
    expect(parseRepRange('40 sn')).toBeNull();
    expect(parseRepRange('max')).toBeNull();
    expect(parseRepRange(null)).toBeNull();
  });
});

describe('progressive overload ipucu', () => {
  it('suggests more weight when every planned set hit the top of the range', () => {
    expect(overloadHint(3, '8-10', [done(10), done(10), done(11)])).toBe('increase');
  });

  it('suggests repeating when a set fell short', () => {
    expect(overloadHint(3, '8-10', [done(10), done(9), done(10)])).toBe('repeat');
  });

  it('suggests repeating when not all planned sets were completed', () => {
    expect(overloadHint(3, '8-10', [done(10), done(10)])).toBe('repeat');
    expect(overloadHint(3, '8-10', [done(10), done(10), { reps: 10, completed: false }])).toBe('repeat');
  });

  it('gives no hint without history or without a rep range', () => {
    expect(overloadHint(3, '8-10', [])).toBeNull();
    expect(overloadHint(3, '40 sn', [done(1), done(1), done(1)])).toBeNull();
  });
});
