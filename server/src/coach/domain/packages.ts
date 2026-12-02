import { addDays, diffDays, type IsoDate } from './dates.js';

export type PackageStatus = 'upcoming' | 'active' | 'expiring' | 'expired';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface PackageInput {
  startDate: IsoDate;
  durationDays: number;
  priceKurus: number;
  paidKurus: number;
}

export interface PackageState {
  endDate: IsoDate;
  /** Days left including today; 0 once the package is over. */
  remainingDays: number;
  status: PackageStatus;
  paymentStatus: PaymentStatus;
  balanceKurus: number;
}

export const DEFAULT_PACKAGE_DAYS = 30;
export const EXPIRING_WARN_DAYS = 5;

/** A package covers [start, start + duration − 1], both days included. */
export function packageEndDate(start: IsoDate, durationDays: number): IsoDate {
  return addDays(start, durationDays - 1);
}

export function computePackageState(p: PackageInput, today: IsoDate, warnDays = EXPIRING_WARN_DAYS): PackageState {
  const endDate = packageEndDate(p.startDate, p.durationDays);
  const balanceKurus = Math.max(0, p.priceKurus - p.paidKurus);
  const paymentStatus: PaymentStatus =
    balanceKurus === 0 ? 'paid' : p.paidKurus > 0 ? 'partial' : 'unpaid';

  if (diffDays(p.startDate, today) > 0) {
    return { endDate, remainingDays: p.durationDays, status: 'upcoming', paymentStatus, balanceKurus };
  }

  const remainingDays = Math.max(0, diffDays(endDate, today) + 1);
  const status: PackageStatus =
    remainingDays === 0 ? 'expired' : remainingDays <= warnDays ? 'expiring' : 'active';
  return { endDate, remainingDays, status, paymentStatus, balanceKurus };
}

/**
 * Early renewals continue right after the current package (no lost days);
 * late renewals start today (the gap is not billed).
 */
export function renewalStartDate(prevEnd: IsoDate | null, today: IsoDate): IsoDate {
  if (!prevEnd) return today;
  const next = addDays(prevEnd, 1);
  return diffDays(next, today) > 0 ? next : today;
}

export function rangesOverlap(a: { start: IsoDate; end: IsoDate }, b: { start: IsoDate; end: IsoDate }): boolean {
  return diffDays(a.start, b.end) <= 0 && diffDays(b.start, a.end) <= 0;
}
