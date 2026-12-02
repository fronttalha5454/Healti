/**
 * Öğrenci tarafı: koça bağlanma, günün antrenmanı, set kaydı.
 * Bu dosya gizli koç notlarına (services/notes, coachNotes) erişmez.
 */
import { and, asc, count, desc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import type { UserRow, StudentRow } from '../auth/middleware.js';
import type { LastPerformance, MeResponse, SessionView, StudentDayResponse, StudentHome } from '../contract.js';
import { programDays, programItems, programs, setLogs, students, users, workoutSessions } from '../db/schema.js';
import { INVITE_CODE_LENGTH, normalizeInviteCode } from '../domain/inviteCode.js';
import { exerciseKey } from '../domain/names.js';
import { overloadHint } from '../domain/overload.js';
import { resolveNextDay } from '../domain/schedule.js';
import { recentSessionRows, sessionViews } from '../dto/sessions.js';
import { toStudentDay, toStudentItem } from '../dto/student.js';
import { HttpError, notFound } from '../http/errors.js';
import type { ServiceCtx, Tx } from './context.js';
import { currentPackageOf, packageViewsFor } from './packages.js';
import { getMe } from './users.js';

export async function linkStudent(ctx: ServiceCtx, user: UserRow, rawCode: string): Promise<MeResponse> {
  const code = normalizeInviteCode(rawCode);
  if (code.length !== INVITE_CODE_LENGTH) throw new HttpError(422, 'bad_code', `Kod ${INVITE_CODE_LENGTH} karakter olmalı.`);
  if (user.role === 'coach') throw new HttpError(409, 'coach_account', 'Koç hesabıyla öğrenci olarak bağlanamazsın.');

  await ctx.db.transaction(async (tx) => {
    const [student] = await tx.select().from(students).where(eq(students.inviteCode, code)).limit(1);
    if (!student || student.status !== 'active') throw new HttpError(404, 'code_not_found', 'Kod bulunamadı. Koçundan kodu tekrar iste.');
    if (!student.inviteExpiresAt || student.inviteExpiresAt <= ctx.now()) {
      throw new HttpError(410, 'code_expired', 'Bu kodun süresi dolmuş. Koçundan yeni kod iste.');
    }
    if (student.userId && student.userId !== user.id) {
      throw new HttpError(409, 'student_taken', 'Bu öğrenci kaydı başka bir hesaba bağlı. Koçunla konuş.');
    }
    const [existing] = await tx
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.userId, user.id), eq(students.status, 'active'), ne(students.id, student.id)))
      .limit(1);
    if (existing) throw new HttpError(409, 'already_linked', 'Hesabın zaten bir koça bağlı.');

    // Conditional update: if another account redeemed the same code a moment
    // earlier, this matches no row and we report it instead of overwriting.
    const claimed = await tx
      .update(students)
      .set({ userId: user.id, inviteCode: null, inviteExpiresAt: null, updatedAt: ctx.now() })
      .where(and(eq(students.id, student.id), eq(students.inviteCode, code), or(isNull(students.userId), eq(students.userId, user.id))))
      .returning({ id: students.id });
    if (claimed.length === 0) throw new HttpError(409, 'student_taken', 'Bu kod az önce başka bir hesapla kullanıldı. Koçundan yeni kod iste.');
    if (user.role !== 'student') await tx.update(users).set({ role: 'student' }).where(eq(users.id, user.id));
  });
  const [fresh] = await ctx.db.select().from(users).where(eq(users.id, user.id));
  return getMe(ctx, fresh);
}

async function activeProgramOf(db: Tx, studentId: string) {
  const [program] = await db
    .select()
    .from(programs)
    .where(and(eq(programs.studentId, studentId), eq(programs.status, 'active')))
    .limit(1);
  return program ?? null;
}

export async function getHome(ctx: ServiceCtx, student: StudentRow): Promise<StudentHome> {
  const today = ctx.today();
  const [coach] = await ctx.db.select({ name: users.displayName, email: users.email }).from(users).where(eq(users.id, student.coachId));
  const program = await activeProgramOf(ctx.db, student.id);
  const pkg = currentPackageOf((await packageViewsFor(ctx.db, [student.id], today)).get(student.id) ?? [], today);

  let days: NonNullable<StudentHome['program']>['days'] = [];
  if (program) {
    const dayRows = await ctx.db.select().from(programDays).where(eq(programDays.programId, program.id)).orderBy(asc(programDays.position));
    const counts = dayRows.length
      ? await ctx.db
          .select({ dayId: programItems.dayId, n: count() })
          .from(programItems)
          .where(inArray(programItems.dayId, dayRows.map((d) => d.id)))
          .groupBy(programItems.dayId)
      : [];
    days = dayRows.map((d) => ({
      id: d.id,
      position: d.position,
      title: d.title,
      focus: d.focus,
      dayType: d.dayType,
      itemCount: counts.find((c) => c.dayId === d.id)?.n ?? 0,
    }));
  }

  const recent = await recentSessionRows(ctx.db, student.id, 10);
  const programSessions = program ? recent.filter((s) => s.programId === program.id) : [];
  const inProgress = programSessions.find((s) => s.status === 'in_progress' && s.performedOn === today) ?? null;
  const lastCompleted = programSessions.find((s) => s.status === 'completed') ?? null;
  const next = resolveNextDay(
    days,
    lastCompleted ? { dayId: lastCompleted.dayId, performedOn: lastCompleted.performedOn } : null,
    today,
    inProgress?.dayId ?? null,
  );

  return {
    studentName: student.fullName,
    coachName: coach?.name ?? coach?.email ?? 'Koçun',
    today,
    package: pkg ? { remainingDays: pkg.remainingDays, status: pkg.status, endDate: pkg.endDate } : null,
    program: program ? { id: program.id, title: program.title, kind: program.kind, notes: program.notes, days } : null,
    next,
    inProgressSessionId: inProgress?.id ?? null,
    recentSessions: recent.map((s) => ({ id: s.id, dayTitle: s.dayTitle, performedOn: s.performedOn, status: s.status })),
  };
}

/** Day of the student's ACTIVE program, or 404. */
async function studentDay(db: Tx, studentId: string, dayId: string) {
  const [row] = await db
    .select({ day: programDays, program: programs })
    .from(programDays)
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .where(and(eq(programDays.id, dayId), eq(programs.studentId, studentId), eq(programs.status, 'active')))
    .limit(1);
  if (!row) throw notFound('Antrenman günü');
  return row;
}

/** Most recent completed performance per exercise key, excluding `excludeSessionId`. */
async function lastPerformances(db: Tx, studentId: string, keys: string[], excludeSessionId: string | null): Promise<Map<string, LastPerformance>> {
  const result = new Map<string, LastPerformance>();
  if (keys.length === 0) return result;
  const rows = await db
    .select({
      sessionId: workoutSessions.id,
      performedOn: workoutSessions.performedOn,
      key: setLogs.exerciseKey,
      exerciseName: setLogs.exerciseName,
      setNumber: setLogs.setNumber,
      weightKg: setLogs.weightKg,
      reps: setLogs.reps,
      completed: setLogs.completed,
    })
    .from(setLogs)
    .innerJoin(workoutSessions, eq(workoutSessions.id, setLogs.sessionId))
    .where(
      and(
        eq(workoutSessions.studentId, studentId),
        eq(workoutSessions.status, 'completed'),
        inArray(setLogs.exerciseKey, keys),
        ...(excludeSessionId ? [ne(workoutSessions.id, excludeSessionId)] : []),
      ),
    )
    .orderBy(desc(workoutSessions.performedOn), desc(workoutSessions.completedAt), asc(setLogs.setNumber));

  const sessionForKey = new Map<string, string>();
  for (const r of rows) {
    const chosen = sessionForKey.get(r.key);
    if (chosen && chosen !== r.sessionId) continue;
    sessionForKey.set(r.key, r.sessionId);
    const entry = result.get(r.key) ?? { performedOn: r.performedOn, exerciseName: r.exerciseName, sets: [] };
    entry.sets.push({ setNumber: r.setNumber, weightKg: r.weightKg, reps: r.reps, completed: r.completed });
    result.set(r.key, entry);
  }
  return result;
}

async function todaysSession(db: Tx, studentId: string, dayId: string, today: string) {
  const [row] = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.studentId, studentId), eq(workoutSessions.dayId, dayId), eq(workoutSessions.performedOn, today)))
    .limit(1);
  return row ?? null;
}

export async function getDay(ctx: ServiceCtx, student: StudentRow, dayId: string): Promise<StudentDayResponse> {
  const { day } = await studentDay(ctx.db, student.id, dayId);
  const items = await ctx.db.select().from(programItems).where(eq(programItems.dayId, day.id)).orderBy(asc(programItems.position));
  const session = await todaysSession(ctx.db, student.id, day.id, ctx.today());

  const keysOf = (i: (typeof items)[number]) => [exerciseKey(i.exerciseName), ...(i.alternativeName ? [exerciseKey(i.alternativeName)] : [])];
  const last = await lastPerformances(ctx.db, student.id, [...new Set(items.flatMap(keysOf))], session?.id ?? null);

  const studentItems = items.map((item) => {
    const candidates = keysOf(item)
      .map((k) => last.get(k))
      .filter((p): p is LastPerformance => !!p)
      .sort((a, b) => (a.performedOn < b.performedOn ? 1 : -1));
    const prev = candidates[0] ?? null;
    return toStudentItem(item, prev, prev ? overloadHint(item.sets, item.reps, prev.sets) : null);
  });

  const [view] = session ? await sessionViews(ctx.db, [session]) : [null];
  return { day: toStudentDay(day, studentItems), session: view ?? null };
}

async function ownedSession(db: Tx, studentId: string, sessionId: string) {
  const [row] = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.studentId, studentId)))
    .limit(1);
  if (!row) throw notFound('Antrenman');
  return row;
}

/** Idempotent: returns today's session for this day if it already exists. */
export async function startSession(ctx: ServiceCtx, student: StudentRow, dayId: string): Promise<SessionView> {
  const { day, program } = await studentDay(ctx.db, student.id, dayId);
  const today = ctx.today();
  const existing = await todaysSession(ctx.db, student.id, day.id, today);
  if (existing) return (await sessionViews(ctx.db, [existing]))[0];
  const [row] = await ctx.db
    .insert(workoutSessions)
    .values({ studentId: student.id, programId: program.id, dayId: day.id, dayTitle: day.focus ? `${day.title} · ${day.focus}` : day.title, performedOn: today })
    .onConflictDoNothing()
    .returning();
  const session = row ?? (await todaysSession(ctx.db, student.id, day.id, today));
  return (await sessionViews(ctx.db, [session!]))[0];
}

export async function logSet(
  ctx: ServiceCtx,
  student: StudentRow,
  sessionId: string,
  input: { itemId: string; setNumber: number; weightKg: number | null; reps: number | null; completed: boolean; useAlternative: boolean },
): Promise<SessionView> {
  const session = await ownedSession(ctx.db, student.id, sessionId);
  const [item] = session.dayId
    ? await ctx.db.select().from(programItems).where(and(eq(programItems.id, input.itemId), eq(programItems.dayId, session.dayId))).limit(1)
    : [];
  if (!item) throw notFound('Hareket');
  const name = input.useAlternative && item.alternativeName ? item.alternativeName : item.exerciseName;
  const values = {
    exerciseName: name,
    exerciseKey: exerciseKey(name),
    weightKg: input.weightKg,
    reps: input.reps,
    completed: input.completed,
    loggedAt: ctx.now(),
  };
  await ctx.db
    .insert(setLogs)
    .values({ sessionId: session.id, itemId: item.id, setNumber: input.setNumber, ...values })
    .onConflictDoUpdate({ target: [setLogs.sessionId, setLogs.itemId, setLogs.setNumber], set: values });
  return (await sessionViews(ctx.db, [session]))[0];
}

export async function completeSession(ctx: ServiceCtx, student: StudentRow, sessionId: string, studentNote: string | null): Promise<SessionView> {
  const session = await ownedSession(ctx.db, student.id, sessionId);
  const [row] = await ctx.db
    .update(workoutSessions)
    .set({ status: 'completed', completedAt: session.completedAt ?? ctx.now(), studentNote })
    .where(eq(workoutSessions.id, session.id))
    .returning();
  return (await sessionViews(ctx.db, [row]))[0];
}

export async function listSessions(ctx: ServiceCtx, student: StudentRow, limit = 20): Promise<SessionView[]> {
  return sessionViews(ctx.db, await recentSessionRows(ctx.db, student.id, limit));
}
