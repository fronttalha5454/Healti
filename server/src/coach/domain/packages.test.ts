import { describe, expect, it } from 'vitest';
import { computePackageState, packageEndDate, rangesOverlap, renewalStartDate } from './packages.js';

const ali = { startDate: '2026-10-27', durationDays: 30, priceKurus: 120000, paidKurus: 120000 };

describe('30 günlük paket', () => {
  it('ends on start + duration - 1 (both ends inclusive)', () => {
    expect(packageEndDate('2026-10-27', 30)).toBe('2026-11-25');
    expect(packageEndDate('2026-10-27', 1)).toBe('2026-10-27');
  });

  it('counts today on the first day: 30 days left', () => {
    expect(computePackageState(ali, '2026-10-27')).toEqual({
      endDate: '2026-11-25',
      remainingDays: 30,
      status: 'active',
      paymentStatus: 'paid',
      balanceKurus: 0,
    });
  });

  it('becomes expiring when 5 or fewer days remain', () => {
    expect(computePackageState(ali, '2026-11-20').status).toBe('active');
    const s = computePackageState(ali, '2026-11-21');
    expect(s.remainingDays).toBe(5);
    expect(s.status).toBe('expiring');
  });

  it('has 1 day left on the last day and expires the day after', () => {
    expect(computePackageState(ali, '2026-11-25').remainingDays).toBe(1);
    const after = computePackageState(ali, '2026-11-26');
    expect(after.remainingDays).toBe(0);
    expect(after.status).toBe('expired');
  });

  it('is upcoming before the start date and reports full duration', () => {
    const s = computePackageState(ali, '2026-10-26');
    expect(s.status).toBe('upcoming');
    expect(s.remainingDays).toBe(30);
  });

  it('respects a custom warning threshold', () => {
    expect(computePackageState(ali, '2026-11-18', 8).status).toBe('expiring');
  });

  it('tracks partial and missing payments', () => {
    expect(computePackageState({ ...ali, paidKurus: 60000 }, '2026-11-01')).toMatchObject({
      paymentStatus: 'partial',
      balanceKurus: 60000,
    });
    expect(computePackageState({ ...ali, paidKurus: 0 }, '2026-11-01').paymentStatus).toBe('unpaid');
    expect(computePackageState({ ...ali, priceKurus: 0, paidKurus: 0 }, '2026-11-01').paymentStatus).toBe('paid');
  });

  it('never reports a negative balance when overpaid', () => {
    expect(computePackageState({ ...ali, paidKurus: 150000 }, '2026-11-01').balanceKurus).toBe(0);
  });
});

describe('yenileme', () => {
  it('early renewal starts the day after the current package ends (no lost days)', () => {
    expect(renewalStartDate('2026-11-25', '2026-11-20')).toBe('2026-11-26');
  });

  it('late renewal starts today (the gap is not billed)', () => {
    expect(renewalStartDate('2026-11-25', '2026-12-05')).toBe('2026-12-05');
  });

  it('first package starts today', () => {
    expect(renewalStartDate(null, '2026-12-02')).toBe('2026-12-02');
  });
});

describe('rangesOverlap', () => {
  it('detects shared days including touching ends', () => {
    expect(rangesOverlap({ start: '2026-10-27', end: '2026-11-25' }, { start: '2026-11-25', end: '2026-12-24' })).toBe(true);
    expect(rangesOverlap({ start: '2026-10-27', end: '2026-11-25' }, { start: '2026-11-26', end: '2026-12-25' })).toBe(false);
    expect(rangesOverlap({ start: '2026-11-01', end: '2026-11-05' }, { start: '2026-10-01', end: '2026-12-01' })).toBe(true);
  });
});
