import { and, eq } from 'drizzle-orm';
import type { RequestHandler, Response } from 'express';
import type { Db } from '../db/client.js';
import { students, users } from '../db/schema.js';
import { HttpError, h } from '../http/errors.js';
import type { TokenVerifier } from './verifier.js';

export type UserRow = typeof users.$inferSelect;
export type StudentRow = typeof students.$inferSelect;

export function currentUser(res: Response): UserRow {
  const user = res.locals.coachUser as UserRow | undefined;
  if (!user) throw new HttpError(401, 'unauthenticated', 'Oturum açman gerekiyor.');
  return user;
}

export function currentStudent(res: Response): StudentRow {
  const student = res.locals.coachStudent as StudentRow | undefined;
  if (!student) throw new HttpError(403, 'not_linked', 'Henüz bir koça bağlı değilsin.');
  return student;
}

export function authenticate(db: Db, verifier: TokenVerifier): RequestHandler {
  return h(async (req, res, next) => {
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
    if (!match) throw new HttpError(401, 'unauthenticated', 'Oturum açman gerekiyor.');
    let token;
    try {
      token = await verifier.verify(match[1]);
    } catch {
      throw new HttpError(401, 'unauthenticated', 'Oturumun geçersiz ya da süresi dolmuş. Yeniden giriş yap.');
    }
    const [user] = await db
      .insert(users)
      .values({ firebaseUid: token.uid, email: token.email, displayName: token.name })
      .onConflictDoUpdate({ target: users.firebaseUid, set: { email: token.email } })
      .returning();
    res.locals.coachUser = user;
    next();
  });
}

export const requireCoach: RequestHandler = (_req, res, next) => {
  if (currentUser(res).role !== 'coach') {
    next(new HttpError(403, 'coach_only', 'Bu bölüm yalnızca koç hesapları içindir.'));
    return;
  }
  next();
};

export function requireStudent(db: Db): RequestHandler {
  return h(async (_req, res, next) => {
    const user = currentUser(res);
    const [student] = await db
      .select()
      .from(students)
      .where(and(eq(students.userId, user.id), eq(students.status, 'active')))
      .limit(1);
    if (!student) {
      throw new HttpError(403, 'not_linked', 'Henüz bir koça bağlı değilsin. Koçundan aldığın kodu gir.');
    }
    res.locals.coachStudent = student;
    next();
  });
}
