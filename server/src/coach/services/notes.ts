/**
 * GİZLİ koç notları. Bu modül ve `coachNotes` tablosu yalnızca koç rotalarından
 * kullanılır; öğrenci servisleri/DTO'ları bu dosyayı import ETMEZ
 * (http/privacy.test.ts bunu kaynak kodda da denetler).
 */
import { and, desc, eq } from 'drizzle-orm';
import type { CoachNote, CoachNoteInput } from '../contract.js';
import { coachNotes } from '../db/schema.js';
import { notFound } from '../http/errors.js';
import type { ServiceCtx } from './context.js';

type NoteRow = typeof coachNotes.$inferSelect;

const toNote = (n: NoteRow): CoachNote => ({
  id: n.id,
  studentId: n.studentId,
  body: n.body,
  category: n.category,
  pinned: n.pinned,
  createdAt: n.createdAt.toISOString(),
  updatedAt: n.updatedAt.toISOString(),
});

export async function listNotes(ctx: ServiceCtx, coachId: string, studentId: string): Promise<CoachNote[]> {
  const rows = await ctx.db
    .select()
    .from(coachNotes)
    .where(and(eq(coachNotes.coachId, coachId), eq(coachNotes.studentId, studentId)))
    .orderBy(desc(coachNotes.pinned), desc(coachNotes.createdAt));
  return rows.map(toNote);
}

export async function createNote(ctx: ServiceCtx, coachId: string, studentId: string, input: Required<CoachNoteInput>): Promise<CoachNote> {
  const [row] = await ctx.db.insert(coachNotes).values({ coachId, studentId, ...input }).returning();
  return toNote(row);
}

export async function updateNote(ctx: ServiceCtx, coachId: string, noteId: string, patch: Partial<CoachNoteInput>): Promise<CoachNote> {
  const [row] = await ctx.db
    .update(coachNotes)
    .set({ ...patch, updatedAt: ctx.now() })
    .where(and(eq(coachNotes.id, noteId), eq(coachNotes.coachId, coachId)))
    .returning();
  if (!row) throw notFound('Not');
  return toNote(row);
}

export async function deleteNote(ctx: ServiceCtx, coachId: string, noteId: string): Promise<void> {
  const rows = await ctx.db.delete(coachNotes).where(and(eq(coachNotes.id, noteId), eq(coachNotes.coachId, coachId))).returning({ id: coachNotes.id });
  if (rows.length === 0) throw notFound('Not');
}
