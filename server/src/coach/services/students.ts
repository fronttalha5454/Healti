import { and, eq, inArray, max } from 'drizzle-orm';
import type { PackageInput, StudentDetail, StudentInput, StudentSummary, StudentUpdate } from '../contract.js';
import { programs, students, users, workoutSessions } from '../db/schema.js';
import { generateInviteCode, INVITE_VALID_DAYS } from '../domain/inviteCode.js';
import { HttpError, notFound } from '../http/errors.js';
import type { ServiceCtx, Tx } from './context.js';
import { createPackage, currentPackageOf, packageViewsFor } from './packages.js';

type StudentRow = typeof students.$inferSelect;

export async function ownedStudent(db: Tx, coachId: string, studentId: string): Promise<StudentRow> {
  const [row] = await db.select().from(students).where(and(eq(students.id, studentId), eq(students.coachId, coachId))).limit(1);
  if (!row) throw notFound('Öğrenci');
  return row;
}

async function summaries(ctx: ServiceCtx, rows: StudentRow[]): Promise<StudentSummary[]> {
  const ids = rows.map((r) => r.id);
  const today = ctx.today();
  const [pkgMap, active, lastRows] = await Promise.all([
    packageViewsFor(ctx.db, ids, today),
    ids.length
      ? ctx.db
          .select({ id: programs.id, title: programs.title, studentId: programs.studentId })
          .from(programs)
          .where(and(inArray(programs.studentId, ids), eq(programs.status, 'active')))
      : Promise.resolve([]),
    ids.length
      ? ctx.db
          .select({ studentId: workoutSessions.studentId, last: max(workoutSessions.performedOn) })
          .from(workoutSessions)
          .where(inArray(workoutSessions.studentId, ids))
          .groupBy(workoutSessions.studentId)
      : Promise.resolve([]),
  ]);
  return rows.map((r) => {
    const program = active.find((p) => p.studentId === r.id);
    return {
      id: r.id,
      fullName: r.fullName,
      phone: r.phone,
      goal: r.goal,
      status: r.status,
      linked: r.userId !== null,
      currentPackage: currentPackageOf(pkgMap.get(r.id) ?? [], today),
      activeProgram: program ? { id: program.id, title: program.title } : null,
      lastWorkoutOn: lastRows.find((l) => l.studentId === r.id)?.last ?? null,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export async function listStudents(ctx: ServiceCtx, coachId: string, status: 'active' | 'archived' = 'active'): Promise<StudentSummary[]> {
  const rows = await ctx.db
    .select()
    .from(students)
    .where(and(eq(students.coachId, coachId), eq(students.status, status)))
    .orderBy(students.fullName);
  return summaries(ctx, rows);
}

export async function getStudent(ctx: ServiceCtx, coachId: string, studentId: string): Promise<StudentDetail> {
  const row = await ownedStudent(ctx.db, coachId, studentId);
  const [summary] = await summaries(ctx, [row]);
  const pkgs = (await packageViewsFor(ctx.db, [row.id], ctx.today())).get(row.id) ?? [];
  const inviteValid = row.inviteCode && row.inviteExpiresAt && row.inviteExpiresAt > ctx.now();
  return {
    ...summary,
    birthYear: row.birthYear,
    invite: inviteValid ? { code: row.inviteCode!, expiresAt: row.inviteExpiresAt!.toISOString() } : null,
    packages: pkgs,
  };
}

type FirstPackage = Required<Pick<PackageInput, 'durationDays' | 'priceKurus' | 'initialPaymentKurus' | 'method'>> & Pick<PackageInput, 'startDate' | 'note'>;

export async function createStudent(
  ctx: ServiceCtx,
  coachId: string,
  input: Omit<StudentInput, 'firstPackage'> & { firstPackage?: FirstPackage | null },
): Promise<StudentDetail> {
  const id = await ctx.db.transaction(async (tx) => {
    const [row] = await tx
      .insert(students)
      .values({ coachId, fullName: input.fullName, phone: input.phone ?? null, birthYear: input.birthYear ?? null, goal: input.goal ?? null })
      .returning();
    if (input.firstPackage) await createPackage(tx, ctx, coachId, row.id, input.firstPackage);
    return row.id;
  });
  return getStudent(ctx, coachId, id);
}

export async function updateStudent(ctx: ServiceCtx, coachId: string, studentId: string, patch: StudentUpdate): Promise<StudentDetail> {
  await ownedStudent(ctx.db, coachId, studentId);
  const set: Partial<typeof students.$inferInsert> = { updatedAt: ctx.now() };
  if (patch.fullName !== undefined) set.fullName = patch.fullName;
  if (patch.phone !== undefined) set.phone = patch.phone;
  if (patch.birthYear !== undefined) set.birthYear = patch.birthYear;
  if (patch.goal !== undefined) set.goal = patch.goal;
  await ctx.db.update(students).set(set).where(eq(students.id, studentId));
  return getStudent(ctx, coachId, studentId);
}

export async function setStudentStatus(ctx: ServiceCtx, coachId: string, studentId: string, status: 'active' | 'archived'): Promise<StudentDetail> {
  await ownedStudent(ctx.db, coachId, studentId);
  await ctx.db
    .update(students)
    .set({ status, updatedAt: ctx.now(), ...(status === 'archived' ? { inviteCode: null, inviteExpiresAt: null } : {}) })
    .where(eq(students.id, studentId));
  return getStudent(ctx, coachId, studentId);
}

/** New 8-character code, valid for 7 days. Replaces any previous code. */
export async function createInvite(ctx: ServiceCtx, coachId: string, studentId: string): Promise<{ code: string; expiresAt: string }> {
  const student = await ownedStudent(ctx.db, coachId, studentId);
  const expiresAt = new Date(ctx.now().getTime() + INVITE_VALID_DAYS * 86_400_000);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateInviteCode();
    try {
      await ctx.db.update(students).set({ inviteCode: code, inviteExpiresAt: expiresAt }).where(eq(students.id, student.id));
      return { code, expiresAt: expiresAt.toISOString() };
    } catch (err) {
      if (attempt === 4) throw err; // extremely unlikely collision streak
    }
  }
  throw new Error('unreachable');
}

/**
 * Links an account the coach just created (Firebase user) to the student.
 * The coach's panel creates the Firebase account and passes that account's
 * ID token; we verify it and attach the resulting user to this student.
 */
export async function linkAccount(ctx: ServiceCtx, coachId: string, studentId: string, account: { uid: string; email: string | null; name: string | null }): Promise<StudentDetail> {
  await ctx.db.transaction(async (tx) => {
    const student = await ownedStudent(tx, coachId, studentId);
    if (student.userId) throw new HttpError(409, 'already_has_account', 'Bu öğrencinin zaten bir hesabı var. Önce hesap bağlantısını kaldır.');
    const [user] = await tx
      .insert(users)
      .values({ firebaseUid: account.uid, email: account.email, displayName: account.name ?? student.fullName })
      .onConflictDoUpdate({ target: users.firebaseUid, set: { email: account.email } })
      .returning();
    if (user.role === 'coach') throw new HttpError(409, 'coach_account', 'Bu e-posta bir koç hesabına ait. Başka bir e-posta kullan.');
    const [taken] = await tx.select({ id: students.id }).from(students).where(and(eq(students.userId, user.id), eq(students.status, 'active')));
    if (taken) throw new HttpError(409, 'account_taken', 'Bu hesap başka bir öğrenciye bağlı.');
    await tx.update(users).set({ role: 'student', displayName: user.displayName ?? student.fullName }).where(eq(users.id, user.id));
    await tx.update(students).set({ userId: user.id, inviteCode: null, inviteExpiresAt: null, updatedAt: ctx.now() }).where(eq(students.id, student.id));
  });
  return getStudent(ctx, coachId, studentId);
}

/** Unlinks the app account (e.g. student changed phone/account). */
export async function unlinkStudent(ctx: ServiceCtx, coachId: string, studentId: string): Promise<StudentDetail> {
  await ownedStudent(ctx.db, coachId, studentId);
  await ctx.db.update(students).set({ userId: null, updatedAt: ctx.now() }).where(eq(students.id, studentId));
  return getStudent(ctx, coachId, studentId);
}
