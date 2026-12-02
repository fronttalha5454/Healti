import { describe, expect, it } from 'vitest';
import { formatDateShort, formatKg, toTRYInput, formatDateTr, formatSetsReps, formatTRY, parseTRYInput, relativeDay, remainingLabel } from './format';

describe('para', () => {
  it('formats kuruş as Turkish lira without needless decimals', () => {
    expect(formatTRY(120000)).toBe('1.200 TL');
    expect(formatTRY(125050)).toBe('1.250,50 TL');
    expect(formatTRY(0)).toBe('0 TL');
  });

  it('parses what the coach types', () => {
    expect(parseTRYInput('1200')).toBe(120000);
    expect(parseTRYInput('1.200')).toBe(120000);
    expect(parseTRYInput('1.250,50')).toBe(125050);
    expect(parseTRYInput('1200 TL')).toBe(120000);
    expect(parseTRYInput('  ')).toBeNull();
    expect(parseTRYInput('on iki')).toBeNull();
    expect(parseTRYInput('-5')).toBeNull();
  });

  it('accepts a dot as decimal separator only with 1-2 decimals', () => {
    expect(parseTRYInput('1250.5')).toBe(125050);
    expect(parseTRYInput('1250.50')).toBe(125050);
    expect(parseTRYInput('1.250')).toBe(125000);
  });

  it('pre-fills amounts in a form the parser reads back', () => {
    expect(toTRYInput(125050)).toBe('1250,50');
    expect(toTRYInput(120000)).toBe('1200');
    expect(parseTRYInput(toTRYInput(125050))).toBe(125050);
  });
});

describe('tarih', () => {
  it('writes dates the Turkish way', () => {
    expect(formatDateTr('2026-10-27')).toBe('27 Eki 2026');
    expect(formatDateShort('2026-11-02')).toBe('2 Kas');
  });

  it('describes recent days relative to today', () => {
    expect(relativeDay('2026-12-02', '2026-12-02')).toBe('Bugün');
    expect(relativeDay('2026-12-01', '2026-12-02')).toBe('Dün');
    expect(relativeDay('2026-11-28', '2026-12-02')).toBe('4 gün önce');
    expect(relativeDay('2026-11-02', '2026-12-02')).toBe('2 Kas');
  });

  it('labels the days left in a package', () => {
    expect(remainingLabel(30)).toBe('30 gün kaldı');
    expect(remainingLabel(1)).toBe('Son gün');
    expect(remainingLabel(0)).toBe('Süresi doldu');
  });
});

describe('set x tekrar', () => {
  it('writes sets and reps like the notebook', () => {
    expect(formatSetsReps(4, '8-10')).toBe('4×8-10');
    expect(formatSetsReps(3, '40 sn')).toBe('3×40 sn');
    expect(formatSetsReps(3, null)).toBe('3 set');
    expect(formatSetsReps(null, '12')).toBe('12 tekrar');
    expect(formatSetsReps(null, null)).toBe('—');
  });
});

describe('ağırlık', () => {
  it('uses a decimal comma', () => {
    expect(formatKg(62.5)).toBe('62,5');
    expect(formatKg(60)).toBe('60');
  });
});
