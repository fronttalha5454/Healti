import { Router } from 'express';
import { currentUser } from '../auth/middleware.js';
import type { TokenVerifier } from '../auth/verifier.js';
import type { ServiceCtx } from '../services/context.js';
import { getDashboard } from '../services/dashboard.js';
import { commitImport, importFromImages, importFromText, type VisionTranscriber } from '../services/importer.js';
import { createBlock, deleteBlock, exerciseNames, listBlocks, updateBlock } from '../services/library.js';
import { createNote, deleteNote, listNotes, updateNote } from '../services/notes.js';
import { addPackage, addPayment, deletePackage, deletePayment, listPackages, updatePackage } from '../services/packages.js';
import {
  activateProgram,
  archiveProgram,
  copyProgram,
  createProgram,
  deleteProgram,
  getProgram,
  listPrograms,
  updateProgram,
} from '../services/programs.js';
import { getProgress } from '../services/progress.js';
import {
  createInvite,
  createStudent,
  linkAccount,
  getStudent,
  listStudents,
  ownedStudent,
  setStudentStatus,
  unlinkStudent,
  updateStudent,
} from '../services/students.js';
import { h, HttpError } from './errors.js';
import { rateLimit } from './rateLimit.js';
import {
  blockInputSchema,
  coachNoteInputSchema,
  coachNoteUpdateSchema,
  copyProgramSchema,
  createProgramSchema,
  idParam,
  importCommitSchema,
  linkAccountSchema,
  importParseSchema,
  importTranscribeSchema,
  packageInputSchema,
  packageUpdateSchema,
  paymentInputSchema,
  programInputSchema,
  studentInputSchema,
  studentUpdateSchema,
} from './validation.js';

/** Mounted under /coach, after authenticate + requireCoach. */
export function coachRoutes(ctx: ServiceCtx, ai: VisionTranscriber | undefined, verifier: TokenVerifier): Router {
  const r = Router();
  const coachId = (res: Parameters<typeof currentUser>[0]) => currentUser(res).id;
  const id = (raw: string) => idParam.parse(raw);

  r.get('/dashboard', h(async (_req, res) => res.json(await getDashboard(ctx, coachId(res)))));

  // ── Öğrenciler ──
  r.get(
    '/students',
    h(async (req, res) => res.json(await listStudents(ctx, coachId(res), req.query.status === 'archived' ? 'archived' : 'active'))),
  );
  r.post(
    '/students',
    h(async (req, res) => res.status(201).json(await createStudent(ctx, coachId(res), studentInputSchema.parse(req.body)))),
  );
  r.get('/students/:id', h(async (req, res) => res.json(await getStudent(ctx, coachId(res), id(req.params.id)))));
  r.patch(
    '/students/:id',
    h(async (req, res) => res.json(await updateStudent(ctx, coachId(res), id(req.params.id), studentUpdateSchema.parse(req.body)))),
  );
  r.post('/students/:id/archive', h(async (req, res) => res.json(await setStudentStatus(ctx, coachId(res), id(req.params.id), 'archived'))));
  r.post('/students/:id/restore', h(async (req, res) => res.json(await setStudentStatus(ctx, coachId(res), id(req.params.id), 'active'))));
  r.post('/students/:id/invite', h(async (req, res) => res.json(await createInvite(ctx, coachId(res), id(req.params.id)))));
  r.post(
    '/students/:id/account',
    h(async (req, res) => {
      const { idToken } = linkAccountSchema.parse(req.body);
      let account;
      try {
        account = await verifier.verify(idToken);
      } catch {
        throw new HttpError(422, 'bad_account_token', 'Hesap doğrulanamadı. Hesabı yeniden oluşturmayı dene.');
      }
      res.json(await linkAccount(ctx, coachId(res), id(req.params.id), account));
    }),
  );
  r.post('/students/:id/unlink', h(async (req, res) => res.json(await unlinkStudent(ctx, coachId(res), id(req.params.id)))));
  r.get('/students/:id/progress', h(async (req, res) => res.json(await getProgress(ctx, coachId(res), id(req.params.id)))));

  // ── Paket & ödeme ──
  r.get(
    '/students/:id/packages',
    h(async (req, res) => {
      const student = await ownedStudent(ctx.db, coachId(res), id(req.params.id));
      res.json(await listPackages(ctx, student.id));
    }),
  );
  r.post(
    '/students/:id/packages',
    h(async (req, res) => {
      const student = await ownedStudent(ctx.db, coachId(res), id(req.params.id));
      res.status(201).json(await addPackage(ctx, coachId(res), student.id, packageInputSchema.parse(req.body)));
    }),
  );
  r.patch(
    '/packages/:id',
    h(async (req, res) => res.json(await updatePackage(ctx, coachId(res), id(req.params.id), packageUpdateSchema.parse(req.body)))),
  );
  r.delete(
    '/packages/:id',
    h(async (req, res) => {
      await deletePackage(ctx, coachId(res), id(req.params.id));
      res.status(204).end();
    }),
  );
  r.post(
    '/packages/:id/payments',
    h(async (req, res) => res.status(201).json(await addPayment(ctx, coachId(res), id(req.params.id), paymentInputSchema.parse(req.body)))),
  );
  r.delete('/payments/:id', h(async (req, res) => res.json(await deletePayment(ctx, coachId(res), id(req.params.id)))));

  // ── Gizli koç notları ──
  r.get(
    '/students/:id/notes',
    h(async (req, res) => {
      const student = await ownedStudent(ctx.db, coachId(res), id(req.params.id));
      res.json(await listNotes(ctx, coachId(res), student.id));
    }),
  );
  r.post(
    '/students/:id/notes',
    h(async (req, res) => {
      const student = await ownedStudent(ctx.db, coachId(res), id(req.params.id));
      res.status(201).json(await createNote(ctx, coachId(res), student.id, coachNoteInputSchema.parse(req.body)));
    }),
  );
  r.patch('/notes/:id', h(async (req, res) => res.json(await updateNote(ctx, coachId(res), id(req.params.id), coachNoteUpdateSchema.parse(req.body)))));
  r.delete(
    '/notes/:id',
    h(async (req, res) => {
      await deleteNote(ctx, coachId(res), id(req.params.id));
      res.status(204).end();
    }),
  );

  // ── Programlar & şablonlar ──
  r.get(
    '/programs',
    h(async (req, res) => {
      const studentId = typeof req.query.studentId === 'string' ? id(req.query.studentId) : undefined;
      res.json(await listPrograms(ctx, coachId(res), { studentId, templates: req.query.templates === '1' }));
    }),
  );
  r.post(
    '/programs',
    h(async (req, res) => {
      const body = createProgramSchema.parse(req.body);
      res.status(201).json(await createProgram(ctx, coachId(res), { ...body, studentId: body.studentId ?? null }));
    }),
  );
  r.get('/programs/:id', h(async (req, res) => res.json(await getProgram(ctx, coachId(res), id(req.params.id)))));
  r.put('/programs/:id', h(async (req, res) => res.json(await updateProgram(ctx, coachId(res), id(req.params.id), programInputSchema.parse(req.body)))));
  r.delete(
    '/programs/:id',
    h(async (req, res) => {
      await deleteProgram(ctx, coachId(res), id(req.params.id));
      res.status(204).end();
    }),
  );
  r.post('/programs/:id/activate', h(async (req, res) => res.json(await activateProgram(ctx, coachId(res), id(req.params.id)))));
  r.post('/programs/:id/archive', h(async (req, res) => res.json(await archiveProgram(ctx, coachId(res), id(req.params.id)))));
  r.post(
    '/programs/:id/copy',
    h(async (req, res) => res.status(201).json(await copyProgram(ctx, coachId(res), id(req.params.id), copyProgramSchema.parse(req.body)))),
  );

  // ── Blok kütüphanesi ──
  r.get('/blocks', h(async (_req, res) => res.json(await listBlocks(ctx, coachId(res)))));
  r.post('/blocks', h(async (req, res) => res.status(201).json(await createBlock(ctx, coachId(res), blockInputSchema.parse(req.body)))));
  r.put('/blocks/:id', h(async (req, res) => res.json(await updateBlock(ctx, coachId(res), id(req.params.id), blockInputSchema.parse(req.body)))));
  r.delete(
    '/blocks/:id',
    h(async (req, res) => {
      await deleteBlock(ctx, coachId(res), id(req.params.id));
      res.status(204).end();
    }),
  );
  r.get('/exercise-names', h(async (_req, res) => res.json({ names: await exerciseNames(ctx, coachId(res)) })));

  // ── Defterden aktarım ──
  r.get('/import/status', (_req, res) => {
    res.json({ transcription: Boolean(ai) });
  });
  r.post('/import/parse', h(async (req, res) => res.json(importFromText(importParseSchema.parse(req.body).text))));
  r.post('/import/commit', h(async (req, res) => res.status(201).json(await commitImport(ctx, coachId(res), importCommitSchema.parse(req.body)))));
  r.post(
    '/import/transcribe',
    rateLimit({ windowMs: 60_000, max: 6, key: (_req, res) => `tr:${coachId(res)}`, message: 'Çok fazla fotoğraf gönderdin. Bir dakika sonra tekrar dene.' }),
    h(async (req, res) => res.json(await importFromImages(ai, importTranscribeSchema.parse(req.body).images))),
  );

  return r;
}
