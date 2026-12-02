import { and, asc, desc, eq, gte } from 'drizzle-orm';
import type { ExerciseTrend, StudentProgress } from '../contract.js';
import { setLogs, workoutSessions } from '../db/schema.js';
import { addDays, diffDays } from '../domain/dates.js';
import { recentSessionRows, sessionViews } from '../dto/sessions.js';
import type { ServiceCtx } from './context.js';
import { ownedStudent } from './students.js';

const WEEKS = 8;
const MAX_EXERCISES = 12;

export async function getProgress(ctx: ServiceCtx, coachId: string, studentId: string): Promise<StudentProgress> {
  await ownedStudent(ctx.db, coachId, studentId);
  const today = ctx.today();
  const since = addDays(today, -(WEEKS * 7 - 1));

  const completed = await ctx.db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.studentId, studentId), eq(workoutSessions.status, 'completed'), gte(workoutSessions.performedOn, since)))
    .orderBy(asc(workoutSessions.performedOn));

  const weeks = Array.from({ length: WEEKS }, (_, k) => {
    const weekStart = addDays(today, -(WEEKS - k) * 7 + 1);
    const weekEnd = addDays(weekStart, 6);
    return {
      weekStart,
      sessions: completed.filter((s) => diffDays(s.performedOn, weekStart) >= 0 && diffDays(weekEnd, s.performedOn) >= 0).length,
    };
  });

  const sets = await ctx.db
    .select({
      key: setLogs.exerciseKey,
      name: setLogs.exerciseName,
      weightKg: setLogs.weightKg,
      reps: setLogs.reps,
      performedOn: workoutSessions.performedOn,
    })
    .from(setLogs)
    .innerJoin(workoutSessions, eq(workoutSessions.id, setLogs.sessionId))
    .where(and(eq(workoutSessions.studentId, studentId), eq(workoutSessions.status, 'completed'), eq(setLogs.completed, true)))
    .orderBy(asc(workoutSessions.performedOn));

  const byKey = new Map<string, ExerciseTrend & { lastOn: string }>();
  for (const s of sets) {
    const trend = byKey.get(s.key) ?? { key: s.key, exerciseName: s.name, points: [], firstWeightKg: null, lastWeightKg: null, lastOn: s.performedOn };
    let point = trend.points.find((p) => p.performedOn === s.performedOn);
    if (!point) {
      point = { performedOn: s.performedOn, topWeightKg: null, bestReps: null };
      trend.points.push(point);
    }
    if (s.weightKg != null) point.topWeightKg = Math.max(point.topWeightKg ?? 0, s.weightKg);
    if (s.reps != null) point.bestReps = Math.max(point.bestReps ?? 0, s.reps);
    trend.exerciseName = s.name;
    trend.lastOn = s.performedOn;
    byKey.set(s.key, trend);
  }
  const exercises = [...byKey.values()]
    .sort((a, b) => (a.lastOn < b.lastOn ? 1 : a.lastOn > b.lastOn ? -1 : b.points.length - a.points.length))
    .slice(0, MAX_EXERCISES)
    .map(({ lastOn: _lastOn, ...t }) => {
      const weights = t.points.map((p) => p.topWeightKg).filter((w): w is number => w != null);
      return { ...t, points: t.points.slice(-12), firstWeightKg: weights[0] ?? null, lastWeightKg: weights.at(-1) ?? null };
    });

  const [last] = await ctx.db
    .select({ on: workoutSessions.performedOn })
    .from(workoutSessions)
    .where(eq(workoutSessions.studentId, studentId))
    .orderBy(desc(workoutSessions.performedOn))
    .limit(1);

  return {
    studentId,
    sessionsLast28Days: completed.filter((s) => diffDays(s.performedOn, addDays(today, -27)) >= 0).length,
    weeks,
    lastSessionOn: last?.on ?? null,
    exercises,
    recentSessions: await sessionViews(ctx.db, await recentSessionRows(ctx.db, studentId, 10)),
  };
}
