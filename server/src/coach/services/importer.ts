import type { ImportCommitRequest, ImportCommitResponse, ImportResult, NotebookDraft, PackageInput, ProgramInput } from '../contract.js';
import { coachNotes, students } from '../db/schema.js';
import { parseNotebook } from '../domain/notebookParser.js';
import { HttpError } from '../http/errors.js';
import type { ServiceCtx } from './context.js';
import { createPackage } from './packages.js';
import { insertProgram, validateProgramDays } from './programs.js';
import { ownedStudent } from './students.js';

/** Image → plain text, one notebook line per line. */
export interface VisionTranscriber {
  transcribe(imageDataUrl: string): Promise<string>;
}

export function draftToProgram(draft: NotebookDraft): ProgramInput {
  const days = draft.days.length
    ? draft.days.map((d) => ({
        title: d.title,
        focus: d.focus,
        dayType: d.dayType,
        notes: d.notes,
        badges: d.badges,
        items: d.items.map((i) => ({ ...i })),
      }))
    : [{ title: '1. Gün', focus: null, dayType: 'training' as const, notes: null, badges: [], items: [] }];
  const title = draft.meta.studentName ? `${draft.meta.studentName} · ${draft.title}` : draft.title;
  return { title: title.slice(0, 120), kind: draft.kind, notes: null, days };
}

export function importFromText(text: string): ImportResult {
  const draft = parseNotebook(text);
  return { text, draft, program: draftToProgram(draft) };
}

export async function importFromImages(ai: VisionTranscriber | undefined, images: string[]): Promise<ImportResult> {
  if (!ai) {
    throw new HttpError(503, 'ai_not_configured', 'Fotoğraftan okuma bu sunucuda kapalı. Sayfadaki yazıyı metin olarak yapıştırabilirsin.');
  }
  const pages: string[] = [];
  for (const image of images) {
    try {
      pages.push((await ai.transcribe(image)).trim());
    } catch (err) {
      console.error('[coach] defter okuma hatası:', err);
      throw new HttpError(502, 'transcription_failed', 'Fotoğraf okunamadı. Daha net bir fotoğrafla tekrar dene ya da metni yapıştır.');
    }
  }
  return importFromText(pages.join('\n\n'));
}

type CommitInput = Omit<ImportCommitRequest, 'package'> & {
  package?: (Required<Pick<PackageInput, 'durationDays' | 'priceKurus' | 'initialPaymentKurus' | 'method'>> & Pick<PackageInput, 'startDate' | 'note'>) | null;
};

/**
 * Saves an imported page atomically: a failure anywhere (invalid program,
 * overlapping package…) leaves no half-created student behind.
 */
export async function commitImport(ctx: ServiceCtx, coachId: string, req: CommitInput): Promise<ImportCommitResponse> {
  const days = validateProgramDays(req.program.days);
  return ctx.db.transaction(async (tx) => {
    let studentId: string | null = null;
    if ('studentId' in req.target) {
      studentId = (await ownedStudent(tx, coachId, req.target.studentId)).id;
    } else if ('newStudentName' in req.target) {
      const [row] = await tx.insert(students).values({ coachId, fullName: req.target.newStudentName }).returning({ id: students.id });
      studentId = row.id;
    }
    if (studentId && req.package) await createPackage(tx, ctx, coachId, studentId, req.package);
    const programId = await insertProgram(tx, coachId, {
      program: { ...req.program, days },
      studentId,
      isTemplate: studentId === null,
      source: 'import',
    });
    if (studentId) {
      for (const body of req.privateNotes) await tx.insert(coachNotes).values({ coachId, studentId, body, category: 'strategy' });
    }
    return { programId, studentId };
  });
}
