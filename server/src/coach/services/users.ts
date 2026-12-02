import { timingSafeEqual } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { UserRow } from '../auth/middleware.js';
import type { MeResponse } from '../contract.js';
import { students, users } from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import type { ServiceCtx } from './context.js';

export async function getMe(ctx: ServiceCtx, user: UserRow): Promise<MeResponse> {
  const [link] = await ctx.db
    .select({ id: students.id, fullName: students.fullName, coachName: users.displayName, coachEmail: users.email })
    .from(students)
    .innerJoin(users, eq(users.id, students.coachId))
    .where(and(eq(students.userId, user.id), eq(students.status, 'active')))
    .limit(1);
  return {
    user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role },
    student: link ? { id: link.id, fullName: link.fullName, coachName: link.coachName ?? link.coachEmail ?? 'Koçun' } : null,
  };
}

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function registerCoach(
  ctx: ServiceCtx,
  user: UserRow,
  input: { displayName: string; signupCode: string },
  expectedCode: string | undefined,
): Promise<MeResponse> {
  if (!expectedCode) {
    throw new HttpError(503, 'coach_signup_disabled', 'Koç kaydı bu sunucuda kapalı (COACH_SIGNUP_CODE tanımlı değil).');
  }
  if (!sameSecret(input.signupCode.trim(), expectedCode)) {
    throw new HttpError(403, 'bad_signup_code', 'Koç kayıt kodu hatalı.');
  }
  if (user.role === 'student') {
    throw new HttpError(409, 'already_student', 'Bu hesap bir öğrenci hesabı; koç olarak kaydedilemez.');
  }
  const [updated] = await ctx.db
    .update(users)
    .set({ role: 'coach', displayName: input.displayName })
    .where(eq(users.id, user.id))
    .returning();
  return getMe(ctx, updated);
}
