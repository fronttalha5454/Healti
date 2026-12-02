import { describe, expect, it } from 'vitest';
import { addDays, diffDays, isIsoDate, parseTrDate, todayInIstanbul } from './dates.js';

describe('dates', () => {
  it('todayInIstanbul uses UTC+3 (21:30 UTC is already the next day in Istanbul)', () => {
    expect(todayInIstanbul(new Date('2026-12-01T21:30:00Z'))).toBe('2026-12-02');
    expect(todayInIstanbul(new Date('2026-12-01T20:59:59Z'))).toBe('2026-12-01');
  });

  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-10-27', 29)).toBe('2026-11-25');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('diffDays returns a - b in whole days', () => {
    expect(diffDays('2026-11-25', '2026-10-27')).toBe(29);
    expect(diffDays('2026-10-27', '2026-11-25')).toBe(-29);
    expect(diffDays('2026-03-30', '2026-03-29')).toBe(1);
  });

  it('isIsoDate rejects impossible dates and other formats', () => {
    expect(isIsoDate('2026-10-27')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('27.10.2026')).toBe(false);
    expect(isIsoDate('')).toBe(false);
  });

  it('parseTrDate understands notebook date formats', () => {
    expect(parseTrDate('27.10.2026')).toBe('2026-10-27');
    expect(parseTrDate('02/11/2026')).toBe('2026-11-02');
    expect(parseTrDate('2.11.2026')).toBe('2026-11-02');
    expect(parseTrDate('31.02.2026')).toBeNull();
    expect(parseTrDate('yarın')).toBeNull();
  });
});
