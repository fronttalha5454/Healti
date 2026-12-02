import { and, asc, count, desc, eq, inArray, isNull, notInArray } from 'drizzle-orm';
import type {
  Badge,
  CopyProgramRequest,
  DayInput,
  ProgramDay,
  ProgramDetail,
  ProgramInput,
  ProgramSummary,
} from '../contract.js';
import { programDays, programItems, programs, students } from '../db/schema.js';
import { normalizeBadges } from '../domain/badges.js';
import { normalizeSupersets } from '../domain/superset.js';
import { HttpError, notFound } from '../http/errors.js';
import type { ServiceCtx, Tx } from './context.js';
import { ownedStudent } from './students.js';

type ProgramRow = typeof programs.$inferSelect;

/** Validates supersets day by day; returns the normalised days or throws 422 with every problem listed. */
export function validateProgramDays(days: DayInput[]): DayInput[] {
  const details: string[] = [];
  const normalized = days.map((day, i) => {
    const { items, errors } = normalizeSupersets(day.items.map((it) => ({ ...it, sets: it.sets ?? null, supersetGroup: it.supersetGroup ?? null })));
    for (const e of errors) details.push(`${day.title || `${i + 1}. gün`}: ${e}`);
    return { ...day, items };
  });
  if (details.length) throw new HttpError(422, 'invalid_program', details[0], details);
  return normalized;
}

export async function ownedProgram(db: Tx, coachId: string, programId: string): Promise<ProgramRow> {
  const [row] = await db.select().from(programs).where(and(eq(programs.id, programId), eq(programs.coachId, coachId))).limit(1);
  if (!row) throw notFound('Program');
  return row;
}

export async function loadDays(db: Tx, programId: string): Promise<ProgramDay[]> {
  const days = await db.select().from(programDays).where(eq(programDays.programId, programId)).orderBy(asc(programDays.position));
  const items = days.length
    ? await db.select().from(programItems).where(inArray(programItems.dayId, days.map((d) => d.id))).orderBy(asc(programItems.position))
    : [];
  return days.map((d) => ({
    id: d.id,
    position: d.position,
    title: d.title,
    focus: d.focus,
    dayType: d.dayType,
    notes: d.notes,
    badges: d.badges as Badge[],
    items: items
      .filter((it) => it.dayId === d.id)
      .map((it) => ({
        id: it.id,
        position: it.position,
        exerciseName: it.exerciseName,
        alternativeName: it.alternativeName,
        sets: it.sets,
        reps: it.reps,
        notes: it.notes,
        supersetGroup: it.supersetGroup,
        badges: it.badges as Badge[],
      })),
  }));
}

export async function getProgram(ctx: ServiceCtx, coachId: string, programId: string): Promise<ProgramDetail> {
  const row = await ownedProgram(ctx.db, coachId, programId);
  const [student] = row.studentId
    ? await ctx.db.select({ fullName: students.fullName }).from(students).where(eq(students.id, row.studentId))
    : [];
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    status: row.status,
    isTemplate: row.isTemplate,
    source: row.source,
    studentId: row.studentId,
    studentName: student?.fullName ?? null,
    notes: row.notes,
    templateId: row.templateId,
    activatedAt: row.activatedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    days: await loadDays(ctx.db, row.id),
  };
}

export async function listPrograms(
  ctx: ServiceCtx,
  coachId: string,
  filter: { studentId?: string; templates?: boolean },
): Promise<ProgramSummary[]> {
  const conds = [eq(programs.coachId, coachId)];
  if (filter.templates) conds.push(eq(programs.isTemplate, true), isNull(programs.studentId));
  else if (filter.studentId) conds.push(eq(programs.studentId, filter.studentId));
  else conds.push(eq(programs.isTemplate, false));

  const rows = await ctx.db
    .select({ p: programs, studentName: students.fullName })
    .from(programs)
    .leftJoin(students, eq(students.id, programs.studentId))
    .where(and(...conds))
    .orderBy(desc(programs.updatedAt));
  const ids = rows.map((r) => r.p.id);
  const dayCounts = ids.length
    ? await ctx.db.select({ programId: programDays.programId, n: count() }).from(programDays).where(inArray(programDays.programId, ids)).groupBy(programDays.programId)
    : [];
  const itemCounts = ids.length
    ? await ctx.db
        .select({ programId: programDays.programId, n: count() })
        .from(programItems)
        .innerJoin(programDays, eq(programDays.id, programItems.dayId))
        .where(inArray(programDays.programId, ids))
        .groupBy(programDays.programId)
    : [];
  return rows.map(({ p, studentName }) => ({
    id: p.id,
    title: p.title,
    kind: p.kind,
    status: p.status,
    isTemplate: p.isTemplate,
    source: p.source,
    studentId: p.studentId,
    studentName: studentName ?? null,
    dayCount: dayCounts.find((c) => c.programId === p.id)?.n ?? 0,
    itemCount: itemCounts.find((c) => c.programId === p.id)?.n ?? 0,
    updatedAt: p.updatedAt.toISOString(),
  }));
}

/**
 * Writes the day/item tree, keeping the ids the client sends back so that
 * in-progress workouts and set logs stay attached to their rows. Positions are
 * moved out of the way first because (day, position) is unique.
 */
async function writeTree(tx: Tx, programId: string, days: DayInput[]): Promise<void> {
  const existingDays = await tx.select({ id: programDays.id }).from(programDays).where(eq(programDays.programId, programId));
  const existingDayIds = new Set(existingDays.map((d) => d.id));
  const existingItems = existingDays.length
    ? await tx.select({ id: programItems.id }).from(programItems).where(inArray(programItems.dayId, [...existingDayIds]))
    : [];
  const existingItemIds = new Set(existingItems.map((i) => i.id));

  const keptDayIds = days.map((d) => d.id).filter((id): id is string => !!id && existingDayIds.has(id));
  const keptItemIds = days.flatMap((d) => d.items.map((i) => i.id)).filter((id): id is string => !!id && existingItemIds.has(id));

  // Delete what the coach removed (items of removed days cascade).
  if (existingItemIds.size) {
    const removeItems = [...existingItemIds].filter((id) => !keptItemIds.includes(id));
    if (removeItems.length) await tx.delete(programItems).where(inArray(programItems.id, removeItems));
  }
  if (existingDayIds.size) {
    await tx
      .delete(programDays)
      .where(keptDayIds.length ? and(eq(programDays.programId, programId), notInArray(programDays.id, keptDayIds)) : eq(programDays.programId, programId));
  }

  // Park kept rows on temporary positions.
  for (const [i, id] of keptDayIds.entries()) await tx.update(programDays).set({ position: 10_000 + i }).where(eq(programDays.id, id));
  for (const [i, id] of keptItemIds.entries()) await tx.update(programItems).set({ position: 10_000 + i }).where(eq(programItems.id, id));

  for (const [dayIndex, day] of days.entries()) {
    const dayValues = {
      programId,
      position: dayIndex + 1,
      title: day.title,
      focus: day.focus ?? null,
      dayType: day.dayType,
      notes: day.notes ?? null,
      badges: normalizeBadges(day.badges ?? []),
    };
    let dayId: string;
    if (day.id && existingDayIds.has(day.id)) {
      await tx.update(programDays).set(dayValues).where(eq(programDays.id, day.id));
      dayId = day.id;
    } else {
      const [inserted] = await tx.insert(programDays).values(dayValues).returning({ id: programDays.id });
      dayId = inserted.id;
    }
    for (const [itemIndex, item] of day.items.entries()) {
      const itemValues = {
        dayId,
        position: itemIndex + 1,
        exerciseName: item.exerciseName,
        alternativeName: item.alternativeName ?? null,
        sets: item.sets ?? null,
        reps: item.reps ?? null,
        notes: item.notes ?? null,
        supersetGroup: item.supersetGroup ?? null,
        badges: normalizeBadges(item.badges ?? []),
      };
      if (item.id && existingItemIds.has(item.id)) {
        await tx.update(programItems).set(itemValues).where(eq(programItems.id, item.id));
      } else {
        await tx.insert(programItems).values(itemValues);
      }
    }
  }
}

export async function createProgram(
  ctx: ServiceCtx,
  coachId: string,
  req: { program: ProgramInput; studentId?: string | null; isTemplate: boolean; source: 'manual' | 'import' | 'template'; templateId?: string | null },
): Promise<ProgramDetail> {
  if (req.isTemplate && req.studentId) throw new HttpError(422, 'invalid_target', 'Şablon bir öğrenciye ait olamaz.');
  if (!req.isTemplate && !req.studentId) throw new HttpError(422, 'invalid_target', 'Program için öğrenci seç ya da şablon olarak kaydet.');
  if (req.studentId) await ownedStudent(ctx.db, coachId, req.studentId);
  const days = validateProgramDays(req.program.days);

  const id = await ctx.db.transaction(async (tx) => {
    const [row] = await tx
      .insert(programs)
      .values({
        coachId,
        studentId: req.isTemplate ? null : req.studentId!,
        isTemplate: req.isTemplate,
        title: req.program.title,
        kind: req.program.kind,
        notes: req.program.notes ?? null,
        source: req.source,
        templateId: req.templateId ?? null,
      })
      .returning({ id: programs.id });
    await writeTree(tx, row.id, days);
    return row.id;
  });
  return getProgram(ctx, coachId, id);
}

export async function updateProgram(ctx: ServiceCtx, coachId: string, programId: string, input: ProgramInput): Promise<ProgramDetail> {
  const days = validateProgramDays(input.days);
  await ctx.db.transaction(async (tx) => {
    await ownedProgram(tx, coachId, programId);
    await tx
      .update(programs)
      .set({ title: input.title, kind: input.kind, notes: input.notes ?? null, updatedAt: ctx.now() })
      .where(eq(programs.id, programId));
    await writeTree(tx, programId, days);
  });
  return getProgram(ctx, coachId, programId);
}

export async function deleteProgram(ctx: ServiceCtx, coachId: string, programId: string): Promise<void> {
  const row = await ownedProgram(ctx.db, coachId, programId);
  await ctx.db.delete(programs).where(eq(programs.id, row.id));
}

/** Makes this the student's only active program; the previous one is archived. */
export async function activateProgram(ctx: ServiceCtx, coachId: string, programId: string): Promise<ProgramDetail> {
  await ctx.db.transaction(async (tx) => {
    const row = await ownedProgram(tx, coachId, programId);
    if (row.isTemplate || !row.studentId) throw new HttpError(422, 'template_not_activatable', 'Şablon doğrudan aktif edilemez; önce bir öğrenciye uygula.');
    const [{ n }] = await tx.select({ n: count() }).from(programDays).where(eq(programDays.programId, row.id));
    if (n === 0) throw new HttpError(422, 'empty_program', 'Boş program aktif edilemez.');
    await tx
      .update(programs)
      .set({ status: 'archived', updatedAt: ctx.now() })
      .where(and(eq(programs.studentId, row.studentId), eq(programs.status, 'active')));
    await tx.update(programs).set({ status: 'active', activatedAt: ctx.now(), updatedAt: ctx.now() }).where(eq(programs.id, row.id));
  });
  return getProgram(ctx, coachId, programId);
}

export async function archiveProgram(ctx: ServiceCtx, coachId: string, programId: string): Promise<ProgramDetail> {
  const row = await ownedProgram(ctx.db, coachId, programId);
  await ctx.db.update(programs).set({ status: 'archived', updatedAt: ctx.now() }).where(eq(programs.id, row.id));
  return getProgram(ctx, coachId, programId);
}

/** Independent deep copy: later edits to the source never change the copy (and vice versa). */
export async function copyProgram(ctx: ServiceCtx, coachId: string, sourceId: string, req: CopyProgramRequest): Promise<ProgramDetail> {
  const source = await getProgram(ctx, coachId, sourceId);
  const asTemplate = req.asTemplate === true;
  if (!asTemplate && !req.studentId) throw new HttpError(422, 'invalid_target', 'Kopyalamak için öğrenci seç ya da şablon olarak kaydet.');
  return createProgram(ctx, coachId, {
    program: {
      title: req.title || source.title,
      kind: source.kind,
      notes: source.notes,
      days: source.days.map((d) => ({
        title: d.title,
        focus: d.focus,
        dayType: d.dayType,
        notes: d.notes,
        badges: d.badges,
        items: d.items.map(({ id: _id, position: _p, ...item }) => item),
      })),
    },
    studentId: asTemplate ? null : req.studentId,
    isTemplate: asTemplate,
    source: !asTemplate && source.isTemplate ? 'template' : 'manual',
    templateId: source.isTemplate ? source.id : null,
  });
}
