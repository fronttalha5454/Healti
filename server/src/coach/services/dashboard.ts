import { and, count, desc, eq, gte, inArray } from 'drizzle-orm';
import type { CoachDashboard, DashboardAlert, RecentSession } from '../contract.js';
import { setLogs, students, workoutSessions } from '../db/schema.js';
import { addDays, diffDays } from '../domain/dates.js';
import type { ServiceCtx } from './context.js';
import { listStudents } from './students.js';

export const INACTIVE_AFTER_DAYS = 14;
const ALERT_ORDER: DashboardAlert['kind'][] = ['expired', 'expiring', 'unpaid', 'no_package', 'no_program', 'inactive'];

const tl = (kurus: number) => `${new Intl.NumberFormat('tr-TR').format(Math.round(kurus / 100))} TL`;

export async function getDashboard(ctx: ServiceCtx, coachId: string): Promise<CoachDashboard> {
  const today = ctx.today();
  const list = await listStudents(ctx, coachId, 'active');
  const alerts: DashboardAlert[] = [];

  for (const s of list) {
    const base = { studentId: s.id, studentName: s.fullName };
    const pkg = s.currentPackage;
    if (!pkg) {
      alerts.push({ ...base, kind: 'no_package', message: 'Paket kaydı yok.' });
    } else if (pkg.status === 'expired') {
      const daysSince = diffDays(today, pkg.endDate);
      alerts.push({ ...base, kind: 'expired', daysSince, message: daysSince <= 1 ? 'Paketi dün bitti, yenileme zamanı.' : `Paketi ${daysSince} gün önce bitti.` });
    } else if (pkg.status === 'expiring') {
      alerts.push({
        ...base,
        kind: 'expiring',
        remainingDays: pkg.remainingDays,
        message: pkg.remainingDays === 1 ? 'Paketinin bugün son günü.' : `Paketinin bitmesine ${pkg.remainingDays} gün kaldı.`,
      });
    }
    if (pkg && pkg.balanceKurus > 0) {
      alerts.push({ ...base, kind: 'unpaid', balanceKurus: pkg.balanceKurus, message: `${tl(pkg.balanceKurus)} ödeme bekleniyor.` });
    }
    if (!s.activeProgram) {
      alerts.push({ ...base, kind: 'no_program', message: 'Aktif programı yok.' });
    } else if (s.linked) {
      const daysSince = s.lastWorkoutOn ? diffDays(today, s.lastWorkoutOn) : null;
      if (daysSince === null || daysSince >= INACTIVE_AFTER_DAYS) {
        alerts.push({
          ...base,
          kind: 'inactive',
          daysSince: daysSince ?? undefined,
          message: daysSince === null ? 'Uygulamadan henüz antrenman kaydetmedi.' : `${daysSince} gündür antrenman kaydı yok.`,
        });
      }
    }
  }
  alerts.sort((a, b) => ALERT_ORDER.indexOf(a.kind) - ALERT_ORDER.indexOf(b.kind) || a.studentName.localeCompare(b.studentName, 'tr'));

  const ids = list.map((s) => s.id);
  const weekStart = addDays(today, -6);
  const sessions = ids.length
    ? await ctx.db
        .select({
          id: workoutSessions.id,
          studentId: workoutSessions.studentId,
          studentName: students.fullName,
          dayTitle: workoutSessions.dayTitle,
          performedOn: workoutSessions.performedOn,
          status: workoutSessions.status,
        })
        .from(workoutSessions)
        .innerJoin(students, eq(students.id, workoutSessions.studentId))
        .where(and(inArray(workoutSessions.studentId, ids), gte(workoutSessions.performedOn, addDays(today, -30))))
        .orderBy(desc(workoutSessions.performedOn), desc(workoutSessions.startedAt))
        .limit(12)
    : [];
  const setCounts = sessions.length
    ? await ctx.db
        .select({ sessionId: setLogs.sessionId, n: count() })
        .from(setLogs)
        .where(and(inArray(setLogs.sessionId, sessions.map((s) => s.id)), eq(setLogs.completed, true)))
        .groupBy(setLogs.sessionId)
    : [];
  const [{ n: workoutsThisWeek }] = ids.length
    ? await ctx.db
        .select({ n: count() })
        .from(workoutSessions)
        .where(and(inArray(workoutSessions.studentId, ids), eq(workoutSessions.status, 'completed'), gte(workoutSessions.performedOn, weekStart)))
    : [{ n: 0 }];
  const recentSessions: RecentSession[] = sessions.slice(0, 12).map((s) => ({
    ...s,
    completedSets: setCounts.find((c) => c.sessionId === s.id)?.n ?? 0,
  }));

  return {
    today,
    counts: {
      activeStudents: list.length,
      expiring: alerts.filter((a) => a.kind === 'expiring').length,
      expired: alerts.filter((a) => a.kind === 'expired').length,
      unpaid: alerts.filter((a) => a.kind === 'unpaid').length,
      workoutsThisWeek,
    },
    alerts,
    recentSessions,
  };
}
