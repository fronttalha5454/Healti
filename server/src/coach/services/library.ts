import { and, desc, eq } from 'drizzle-orm';
import type { Block, BlockInput, BlockItem } from '../contract.js';
import { blocks, programDays, programItems, programs } from '../db/schema.js';
import { normalizeBadges } from '../domain/badges.js';
import { normalizeSupersets } from '../domain/superset.js';
import { HttpError, notFound } from '../http/errors.js';
import type { ServiceCtx } from './context.js';

type BlockRow = typeof blocks.$inferSelect;

const toBlock = (b: BlockRow): Block => ({
  id: b.id,
  title: b.title,
  description: b.description,
  items: b.items as BlockItem[],
  updatedAt: b.updatedAt.toISOString(),
});

function cleanItems(items: BlockItem[]): BlockItem[] {
  const { items: normalized, errors } = normalizeSupersets(items.map((i) => ({ ...i, sets: i.sets ?? null, supersetGroup: i.supersetGroup ?? null })));
  if (errors.length) throw new HttpError(422, 'invalid_block', errors[0], errors);
  return normalized.map((i) => ({ ...i, badges: normalizeBadges(i.badges ?? []) }));
}

export async function listBlocks(ctx: ServiceCtx, coachId: string): Promise<Block[]> {
  const rows = await ctx.db.select().from(blocks).where(eq(blocks.coachId, coachId)).orderBy(desc(blocks.updatedAt));
  return rows.map(toBlock);
}

export async function createBlock(ctx: ServiceCtx, coachId: string, input: BlockInput): Promise<Block> {
  const [row] = await ctx.db
    .insert(blocks)
    .values({ coachId, title: input.title, description: input.description ?? null, items: cleanItems(input.items) })
    .returning();
  return toBlock(row);
}

export async function updateBlock(ctx: ServiceCtx, coachId: string, blockId: string, input: BlockInput): Promise<Block> {
  const [row] = await ctx.db
    .update(blocks)
    .set({ title: input.title, description: input.description ?? null, items: cleanItems(input.items), updatedAt: ctx.now() })
    .where(and(eq(blocks.id, blockId), eq(blocks.coachId, coachId)))
    .returning();
  if (!row) throw notFound('Blok');
  return toBlock(row);
}

export async function deleteBlock(ctx: ServiceCtx, coachId: string, blockId: string): Promise<void> {
  const rows = await ctx.db.delete(blocks).where(and(eq(blocks.id, blockId), eq(blocks.coachId, coachId))).returning({ id: blocks.id });
  if (rows.length === 0) throw notFound('Blok');
}

/** Distinct exercise names the coach already used, for autocomplete. */
export async function exerciseNames(ctx: ServiceCtx, coachId: string): Promise<string[]> {
  const rows = await ctx.db
    .selectDistinct({ name: programItems.exerciseName })
    .from(programItems)
    .innerJoin(programDays, eq(programDays.id, programItems.dayId))
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .where(eq(programs.coachId, coachId));
  const blockRows = await ctx.db.select({ items: blocks.items }).from(blocks).where(eq(blocks.coachId, coachId));
  const names = new Set<string>(rows.map((r) => r.name));
  for (const b of blockRows) for (const i of b.items as BlockItem[]) names.add(i.exerciseName);
  for (const n of COMMON_EXERCISES) names.add(n);
  return [...names].sort((a, b) => a.localeCompare(b, 'tr'));
}

/** Seed list so autocomplete is useful from day one (names as gyms use them in Turkey). */
const COMMON_EXERCISES = [
  'Barbell Bench Press', 'Incline Dumbbell Press', 'Dumbbell Fly', 'Pec Deck', 'Chest Dips', 'Cable Crossover',
  'Lat Pulldown', 'Barbell Row', 'Seated Cable Row', 'Straight Arm Pulldown', 'Barfiks', 'Tek Kol Dumbbell Row',
  'Leg Press', 'Barbell Squat', 'Goblet Squat', 'Romanian Deadlift', 'Leg Extension', 'Seated Leg Curl', 'Lying Leg Curl',
  'Standing Calf Raise', 'Hip Thrust', 'Bulgarian Split Squat', 'Walking Lunge',
  'Seated Dumbbell Shoulder Press', 'Dumbbell Lateral Raise', 'Face Pull', 'Barbell Shrug', 'Upright Row', 'Rear Delt Fly',
  'Barbell Biceps Curl', 'Dumbbell Hammer Curl', 'Z Bar Biceps Curl', 'Triceps Pushdown', 'Overhead Triceps Extension',
  'Plank', 'Cable Crunch', 'Russian Twist', 'Hanging Leg Raise', 'Koşu Bandı', 'Bisiklet',
];
