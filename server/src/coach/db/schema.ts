/**
 * Koç modülü veritabanı şeması (PostgreSQL).
 *
 * - Para: tamsayı kuruş. Takvim günleri: `date` ('YYYY-MM-DD', İstanbul günü).
 * - `coach_notes` yalnızca services/notes.ts tarafından okunur; öğrenci kodu bu
 *   tabloyu import etmez (privacy testi bunu statik olarak da kontrol eder).
 * - Set kayıtları hareket adının anlık görüntüsünü tutar; program düzenlenip
 *   satır silinse bile geçmiş ve "geçen sefer" referansı kaybolmaz.
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const badges = () => text('badges').array().notNull().default(sql`'{}'::text[]`);

export const userRole = pgEnum('user_role', ['coach', 'student']);
export const studentStatus = pgEnum('student_status', ['active', 'archived']);
export const paymentMethod = pgEnum('payment_method', ['cash', 'transfer', 'card', 'other']);
export const programKind = pgEnum('program_kind', ['full_body', 'split']);
export const programStatus = pgEnum('program_status', ['draft', 'active', 'archived']);
export const programSource = pgEnum('program_source', ['manual', 'template', 'import']);
export const dayType = pgEnum('day_type', ['training', 'rest']);
export const noteCategory = pgEnum('note_category', ['progress', 'strategy', 'weak_point', 'general']);
export const sessionStatus = pgEnum('session_status', ['in_progress', 'completed']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  firebaseUid: text('firebase_uid').notNull().unique(),
  email: text('email'),
  displayName: text('display_name'),
  role: userRole('role'),
  createdAt: createdAt(),
});

export const students = pgTable(
  'students',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    coachId: uuid('coach_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    phone: text('phone'),
    birthYear: integer('birth_year'),
    goal: text('goal'),
    status: studentStatus('status').notNull().default('active'),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    inviteCode: text('invite_code').unique(),
    inviteExpiresAt: timestamp('invite_expires_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('students_coach_idx').on(t.coachId),
    uniqueIndex('students_active_user_uq').on(t.userId).where(sql`${t.status} = 'active' AND ${t.userId} IS NOT NULL`),
  ],
);

export const packages = pgTable(
  'packages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: uuid('student_id').notNull().references(() => students.id, { onDelete: 'cascade' }),
    coachId: uuid('coach_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    durationDays: integer('duration_days').notNull().default(30),
    priceKurus: integer('price_kurus').notNull().default(0),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [
    index('packages_student_idx').on(t.studentId, t.startDate),
    check('packages_duration_ck', sql`${t.durationDays} BETWEEN 1 AND 365`),
    check('packages_price_ck', sql`${t.priceKurus} >= 0`),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    packageId: uuid('package_id').notNull().references(() => packages.id, { onDelete: 'cascade' }),
    coachId: uuid('coach_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    amountKurus: integer('amount_kurus').notNull(),
    paidOn: date('paid_on', { mode: 'string' }).notNull(),
    method: paymentMethod('method').notNull().default('cash'),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('payments_package_idx').on(t.packageId), check('payments_amount_ck', sql`${t.amountKurus} > 0`)],
);

export const programs = pgTable(
  'programs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    coachId: uuid('coach_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'cascade' }),
    isTemplate: boolean('is_template').notNull().default(false),
    title: text('title').notNull(),
    kind: programKind('kind').notNull().default('split'),
    status: programStatus('status').notNull().default('draft'),
    /** Öğrenciye görünen program notu. Gizli gözlemler coach_notes'ta. */
    notes: text('notes'),
    source: programSource('source').notNull().default('manual'),
    templateId: uuid('template_id'),
    activatedAt: timestamp('activated_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('programs_coach_idx').on(t.coachId),
    index('programs_student_idx').on(t.studentId),
    uniqueIndex('programs_one_active_uq').on(t.studentId).where(sql`${t.status} = 'active'`),
    check('programs_template_ck', sql`${t.isTemplate} = (${t.studentId} IS NULL)`),
  ],
);

export const programDays = pgTable(
  'program_days',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    programId: uuid('program_id').notNull().references(() => programs.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    title: text('title').notNull(),
    focus: text('focus'),
    dayType: dayType('day_type').notNull().default('training'),
    notes: text('notes'),
    badges: badges(),
  },
  (t) => [uniqueIndex('program_days_position_uq').on(t.programId, t.position)],
);

export const programItems = pgTable(
  'program_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    dayId: uuid('day_id').notNull().references(() => programDays.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    exerciseName: text('exercise_name').notNull(),
    alternativeName: text('alternative_name'),
    sets: integer('sets'),
    reps: text('reps'),
    notes: text('notes'),
    supersetGroup: text('superset_group'),
    badges: badges(),
  },
  (t) => [
    uniqueIndex('program_items_position_uq').on(t.dayId, t.position),
    check('program_items_sets_ck', sql`${t.sets} IS NULL OR ${t.sets} BETWEEN 1 AND 20`),
  ],
);

export const blocks = pgTable(
  'blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    coachId: uuid('coach_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    /** BlockItem[] — öğrenciye kopyalanırken satırlara dönüşür. */
    items: jsonb('items').notNull().default(sql`'[]'::jsonb`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('blocks_coach_idx').on(t.coachId)],
);

export const coachNotes = pgTable(
  'coach_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    coachId: uuid('coach_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id').notNull().references(() => students.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    category: noteCategory('category').notNull().default('general'),
    pinned: boolean('pinned').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('coach_notes_student_idx').on(t.studentId)],
);

export const workoutSessions = pgTable(
  'workout_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: uuid('student_id').notNull().references(() => students.id, { onDelete: 'cascade' }),
    programId: uuid('program_id').references(() => programs.id, { onDelete: 'set null' }),
    dayId: uuid('day_id').references(() => programDays.id, { onDelete: 'set null' }),
    dayTitle: text('day_title').notNull(),
    performedOn: date('performed_on', { mode: 'string' }).notNull(),
    status: sessionStatus('status').notNull().default('in_progress'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    studentNote: text('student_note'),
  },
  (t) => [
    index('sessions_student_idx').on(t.studentId, t.performedOn),
    uniqueIndex('sessions_day_date_uq').on(t.studentId, t.dayId, t.performedOn),
  ],
);

export const setLogs = pgTable(
  'set_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id').notNull().references(() => workoutSessions.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id').references(() => programItems.id, { onDelete: 'set null' }),
    exerciseName: text('exercise_name').notNull(),
    exerciseKey: text('exercise_key').notNull(),
    setNumber: integer('set_number').notNull(),
    weightKg: numeric('weight_kg', { precision: 6, scale: 2, mode: 'number' }),
    reps: integer('reps'),
    completed: boolean('completed').notNull().default(false),
    loggedAt: timestamp('logged_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('set_logs_unique_set_uq').on(t.sessionId, t.itemId, t.setNumber),
    index('set_logs_exercise_idx').on(t.exerciseKey),
    check('set_logs_set_number_ck', sql`${t.setNumber} BETWEEN 1 AND 20`),
    check('set_logs_weight_ck', sql`${t.weightKg} IS NULL OR (${t.weightKg} >= 0 AND ${t.weightKg} <= 1000)`),
    check('set_logs_reps_ck', sql`${t.reps} IS NULL OR (${t.reps} >= 0 AND ${t.reps} <= 1000)`),
  ],
);
