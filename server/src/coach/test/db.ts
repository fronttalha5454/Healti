import { sql } from 'drizzle-orm';
import { createDb, migrateDb, type Db, type DbHandle } from '../db/client.js';

/** In-memory PGlite with all migrations applied. One per test file. */
export async function createTestDb(): Promise<DbHandle> {
  const handle = await createDb({});
  await migrateDb(handle);
  return handle;
}

export async function resetDb(db: Db): Promise<void> {
  await db.execute(sql`TRUNCATE users, students, packages, payments, programs, program_days, program_items,
    blocks, coach_notes, workout_sessions, set_logs RESTART IDENTITY CASCADE`);
}
