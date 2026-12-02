import { asc, desc, eq, inArray } from 'drizzle-orm';
import type { SessionView } from '../contract.js';
import { setLogs, workoutSessions } from '../db/schema.js';
import type { Tx } from '../services/context.js';

type SessionRow = typeof workoutSessions.$inferSelect;

/** Session + its sets. Used by both the coach (progress) and the student. */
export async function sessionViews(db: Tx, rows: SessionRow[]): Promise<SessionView[]> {
  if (rows.length === 0) return [];
  const sets = await db
    .select()
    .from(setLogs)
    .where(inArray(setLogs.sessionId, rows.map((r) => r.id)))
    .orderBy(asc(setLogs.loggedAt), asc(setLogs.setNumber));
  return rows.map((r) => ({
    id: r.id,
    dayId: r.dayId,
    dayTitle: r.dayTitle,
    performedOn: r.performedOn,
    status: r.status,
    startedAt: r.startedAt.toISOString(),
    completedAt: r.completedAt?.toISOString() ?? null,
    studentNote: r.studentNote,
    sets: sets
      .filter((s) => s.sessionId === r.id)
      .map((s) => ({ itemId: s.itemId, exerciseName: s.exerciseName, setNumber: s.setNumber, weightKg: s.weightKg, reps: s.reps, completed: s.completed })),
  }));
}

export async function recentSessionRows(db: Tx, studentId: string, limit: number): Promise<SessionRow[]> {
  return db
    .select()
    .from(workoutSessions)
    .where(eq(workoutSessions.studentId, studentId))
    .orderBy(desc(workoutSessions.performedOn), desc(workoutSessions.startedAt))
    .limit(limit);
}
