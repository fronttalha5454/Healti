import type { ImportResult, NotebookDraft, ProgramInput } from '../contract.js';
import { parseNotebook } from '../domain/notebookParser.js';
import { HttpError } from '../http/errors.js';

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
