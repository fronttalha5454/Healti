import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import type { PackageInput, PackageUpdate, PackageView, PaymentInput } from '../contract.js';
import { packages, payments } from '../db/schema.js';
import { diffDays, type IsoDate } from '../domain/dates.js';
import { computePackageState, packageEndDate, rangesOverlap, renewalStartDate } from '../domain/packages.js';
import { HttpError, notFound } from '../http/errors.js';
import type { ServiceCtx, Tx } from './context.js';

type PackageRow = typeof packages.$inferSelect;
type PaymentRow = typeof payments.$inferSelect;

export function toPackageView(pkg: PackageRow, pays: PaymentRow[], today: IsoDate): PackageView {
  const paidKurus = pays.reduce((sum, p) => sum + p.amountKurus, 0);
  const state = computePackageState(
    { startDate: pkg.startDate, durationDays: pkg.durationDays, priceKurus: pkg.priceKurus, paidKurus },
    today,
  );
  return {
    id: pkg.id,
    startDate: pkg.startDate,
    durationDays: pkg.durationDays,
    priceKurus: pkg.priceKurus,
    paidKurus,
    note: pkg.note,
    ...state,
    payments: [...pays]
      .sort((a, b) => (a.paidOn < b.paidOn ? 1 : a.paidOn > b.paidOn ? -1 : 0))
      .map((p) => ({ id: p.id, amountKurus: p.amountKurus, paidOn: p.paidOn, method: p.method, note: p.note })),
  };
}

/** All packages (newest first) per student. */
export async function packageViewsFor(db: Tx, studentIds: string[], today: IsoDate): Promise<Map<string, PackageView[]>> {
  const result = new Map<string, PackageView[]>();
  if (studentIds.length === 0) return result;
  const pkgs = await db.select().from(packages).where(inArray(packages.studentId, studentIds)).orderBy(desc(packages.startDate));
  const pays = pkgs.length
    ? await db.select().from(payments).where(inArray(payments.packageId, pkgs.map((p) => p.id)))
    : [];
  for (const pkg of pkgs) {
    const view = toPackageView(pkg, pays.filter((p) => p.packageId === pkg.id), today);
    result.set(pkg.studentId, [...(result.get(pkg.studentId) ?? []), view]);
  }
  return result;
}

/** The package covering today; otherwise the most recent one (may be upcoming or expired). */
export function currentPackageOf(views: PackageView[], today: IsoDate): PackageView | null {
  return views.find((v) => diffDays(today, v.startDate) >= 0 && diffDays(v.endDate, today) >= 0) ?? views[0] ?? null;
}

async function assertNoOverlap(db: Tx, studentId: string, range: { start: IsoDate; end: IsoDate }, exceptId?: string) {
  const others = await db
    .select()
    .from(packages)
    .where(exceptId ? and(eq(packages.studentId, studentId), ne(packages.id, exceptId)) : eq(packages.studentId, studentId));
  const clash = others.find((o) => rangesOverlap(range, { start: o.startDate, end: packageEndDate(o.startDate, o.durationDays) }));
  if (clash) {
    throw new HttpError(
      409,
      'package_overlap',
      `Bu tarihlerde zaten bir paket var (${clash.startDate} başlangıçlı). Başlangıç tarihini değiştir.`,
    );
  }
}

export async function createPackage(
  db: Tx,
  ctx: ServiceCtx,
  coachId: string,
  studentId: string,
  input: Required<Pick<PackageInput, 'durationDays' | 'priceKurus' | 'initialPaymentKurus' | 'method'>> & Pick<PackageInput, 'startDate' | 'note'>,
): Promise<PackageRow> {
  const today = ctx.today();
  let startDate = input.startDate ?? null;
  if (!startDate) {
    const [latest] = await db
      .select()
      .from(packages)
      .where(eq(packages.studentId, studentId))
      .orderBy(desc(packages.startDate))
      .limit(1);
    startDate = renewalStartDate(latest ? packageEndDate(latest.startDate, latest.durationDays) : null, today);
  }
  await assertNoOverlap(db, studentId, { start: startDate, end: packageEndDate(startDate, input.durationDays) });
  const [pkg] = await db
    .insert(packages)
    .values({ studentId, coachId, startDate, durationDays: input.durationDays, priceKurus: input.priceKurus, note: input.note ?? null })
    .returning();
  if (input.initialPaymentKurus > 0) {
    await db.insert(payments).values({ packageId: pkg.id, coachId, amountKurus: input.initialPaymentKurus, paidOn: today, method: input.method });
  }
  return pkg;
}

async function ownedPackage(db: Tx, coachId: string, packageId: string): Promise<PackageRow> {
  const [pkg] = await db.select().from(packages).where(and(eq(packages.id, packageId), eq(packages.coachId, coachId))).limit(1);
  if (!pkg) throw notFound('Paket');
  return pkg;
}

export async function listPackages(ctx: ServiceCtx, studentId: string): Promise<PackageView[]> {
  return (await packageViewsFor(ctx.db, [studentId], ctx.today())).get(studentId) ?? [];
}

export async function addPackage(ctx: ServiceCtx, coachId: string, studentId: string, input: Parameters<typeof createPackage>[4]): Promise<PackageView[]> {
  await ctx.db.transaction(async (tx) => {
    await createPackage(tx, ctx, coachId, studentId, input);
  });
  return listPackages(ctx, studentId);
}

export async function updatePackage(ctx: ServiceCtx, coachId: string, packageId: string, patch: PackageUpdate): Promise<PackageView[]> {
  return ctx.db.transaction(async (tx) => {
    const pkg = await ownedPackage(tx, coachId, packageId);
    const startDate = patch.startDate ?? pkg.startDate;
    const durationDays = patch.durationDays ?? pkg.durationDays;
    await assertNoOverlap(tx, pkg.studentId, { start: startDate, end: packageEndDate(startDate, durationDays) }, pkg.id);
    await tx
      .update(packages)
      .set({
        startDate,
        durationDays,
        priceKurus: patch.priceKurus ?? pkg.priceKurus,
        note: patch.note === undefined ? pkg.note : patch.note,
      })
      .where(eq(packages.id, pkg.id));
    return (await packageViewsFor(tx, [pkg.studentId], ctx.today())).get(pkg.studentId) ?? [];
  });
}

export async function deletePackage(ctx: ServiceCtx, coachId: string, packageId: string): Promise<void> {
  const pkg = await ownedPackage(ctx.db, coachId, packageId);
  await ctx.db.delete(packages).where(eq(packages.id, pkg.id));
}

export async function addPayment(ctx: ServiceCtx, coachId: string, packageId: string, input: Required<Pick<PaymentInput, 'amountKurus' | 'method'>> & Pick<PaymentInput, 'paidOn' | 'note'>): Promise<PackageView[]> {
  const pkg = await ownedPackage(ctx.db, coachId, packageId);
  await ctx.db.insert(payments).values({
    packageId: pkg.id,
    coachId,
    amountKurus: input.amountKurus,
    paidOn: input.paidOn ?? ctx.today(),
    method: input.method,
    note: input.note ?? null,
  });
  return listPackages(ctx, pkg.studentId);
}

export async function deletePayment(ctx: ServiceCtx, coachId: string, paymentId: string): Promise<PackageView[]> {
  const [pay] = await ctx.db
    .select({ id: payments.id, studentId: packages.studentId })
    .from(payments)
    .innerJoin(packages, eq(packages.id, payments.packageId))
    .where(and(eq(payments.id, paymentId), eq(payments.coachId, coachId)))
    .limit(1);
  if (!pay) throw notFound('Ödeme');
  await ctx.db.delete(payments).where(eq(payments.id, pay.id));
  return listPackages(ctx, pay.studentId);
}
