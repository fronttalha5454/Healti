import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, resetDb } from '../test/db.js';
import type { DbHandle } from './client.js';
import { programs, students, users } from './schema.js';

let h: DbHandle;
beforeAll(async () => {
  h = await createTestDb();
});
afterAll(async () => h.close());
beforeEach(async () => resetDb(h.db));

async function seed() {
  const [coach] = await h.db.insert(users).values({ firebaseUid: 'c1', role: 'coach' }).returning();
  const [student] = await h.db.insert(students).values({ coachId: coach.id, fullName: 'Ahmet Yılmaz' }).returning();
  return { coach, student };
}

describe('şema kısıtları', () => {
  it('allows only one active program per student', async () => {
    const { coach, student } = await seed();
    await h.db.insert(programs).values({ coachId: coach.id, studentId: student.id, title: 'A', status: 'active' });
    await expect(
      h.db.insert(programs).values({ coachId: coach.id, studentId: student.id, title: 'B', status: 'active' }),
    ).rejects.toThrow();
    await h.db.insert(programs).values({ coachId: coach.id, studentId: student.id, title: 'C', status: 'draft' });
  });

  it('forbids a template that belongs to a student and a student program without a student', async () => {
    const { coach, student } = await seed();
    await expect(
      h.db.insert(programs).values({ coachId: coach.id, studentId: student.id, isTemplate: true, title: 'T' }),
    ).rejects.toThrow();
    await expect(h.db.insert(programs).values({ coachId: coach.id, isTemplate: false, title: 'X' })).rejects.toThrow();
    await h.db.insert(programs).values({ coachId: coach.id, isTemplate: true, title: 'Şablon' });
  });

  it('links one app account to at most one active student record', async () => {
    const { coach, student } = await seed();
    const [app] = await h.db.insert(users).values({ firebaseUid: 's1', role: 'student' }).returning();
    const [other] = await h.db.insert(students).values({ coachId: coach.id, fullName: 'Mert Kaya' }).returning();
    const { eq } = await import('drizzle-orm');
    await h.db.update(students).set({ userId: app.id }).where(eq(students.id, student.id));
    await expect(h.db.update(students).set({ userId: app.id }).where(eq(students.id, other.id))).rejects.toThrow();
  });
});
