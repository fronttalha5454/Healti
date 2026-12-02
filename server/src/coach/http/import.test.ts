import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ImportResult } from '../contract.js';
import { FULL_BODY_PAGE, SPLIT_PAGE_DAYS_1_2, SPLIT_PAGE_DAYS_3_5, SPLIT_PAGE_DAY_6 } from '../domain/__fixtures__/notebook-pages.js';
import { createTestApp, registerCoach, type TestApp } from '../test/app.js';

const tinyJpeg = `data:image/jpeg;base64,${Buffer.from('fake-jpeg').toString('base64')}`;

describe('defterden aktarım (AI yok)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => t.h.close());

  it('turns pasted notebook text into an editor-ready program', async () => {
    const coach = await registerCoach(t, 'c1');
    const res = await coach.post('/coach/import/parse', { text: [SPLIT_PAGE_DAYS_1_2, SPLIT_PAGE_DAYS_3_5, SPLIT_PAGE_DAY_6].join('\n\n') });
    expect(res.status).toBe(200);
    const body = res.body as ImportResult;
    expect(body.program.days).toHaveLength(6);
    expect(body.program.title).toBe('Ahmet Yılmaz · Bölgesel Program');
    expect(body.draft.coachNoteSuggestions).toHaveLength(1);

    // The draft can be saved as-is.
    const student = (await coach.post('/coach/students', { fullName: 'Ahmet Yılmaz' })).body;
    const saved = await coach.post('/coach/programs', { program: body.program, studentId: student.id, source: 'import' });
    expect(saved.status, JSON.stringify(saved.body)).toBe(201);
    expect(saved.body.source).toBe('import');
  });

  it('returns the payment found in the header', async () => {
    const coach = await registerCoach(t, 'c2');
    const body = (await coach.post('/coach/import/parse', { text: FULL_BODY_PAGE })).body as ImportResult;
    expect(body.draft.meta).toMatchObject({ date: '2026-10-27', paidKurus: 120000 });
    expect(body.program.kind).toBe('full_body');
  });

  it('saves student, package, program and private notes in one step', async () => {
    const coach = await registerCoach(t, 'c4');
    const parsed = (await coach.post('/coach/import/parse', { text: FULL_BODY_PAGE })).body as ImportResult;
    const res = await coach.post('/coach/import/commit', {
      program: parsed.program,
      target: { newStudentName: 'Ahmet Yılmaz' },
      package: { startDate: '2026-10-27', priceKurus: 120000, initialPaymentKurus: 120000 },
      privateNotes: ['Omuz önde, dikkat.'],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const student = (await coach.get(`/coach/students/${res.body.studentId}`)).body;
    expect(student.currentPackage).toMatchObject({ startDate: '2026-10-27', paidKurus: 120000 });
    expect((await coach.get(`/coach/students/${res.body.studentId}/notes`)).body[0].body).toBe('Omuz önde, dikkat.');
    expect((await coach.get(`/coach/programs/${res.body.programId}`)).body.source).toBe('import');
  });

  it('rolls everything back when the program is invalid (no half-saved student)', async () => {
    const coach = await registerCoach(t, 'c5');
    const res = await coach.post('/coach/import/commit', {
      program: {
        title: 'X',
        kind: 'full_body',
        days: [{ title: 'FB', dayType: 'training', items: [{ exerciseName: 'A', sets: 3, supersetGroup: 'A' }, { exerciseName: 'B', sets: 4, supersetGroup: 'A' }] }],
      },
      target: { newStudentName: 'Yarım Kalmasın' },
      package: { priceKurus: 120000 },
      privateNotes: [],
    });
    expect(res.status).toBe(422);
    expect((await coach.get('/coach/students')).body).toEqual([]);
  });

  it('reports that photo reading is off', async () => {
    const coach = await registerCoach(t, 'c3');
    expect((await coach.get('/coach/import/status')).body).toEqual({ transcription: false });
    const res = await coach.post('/coach/import/transcribe', { images: [tinyJpeg] });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('ai_not_configured');
  });
});

describe('defterden aktarım (fotoğraf)', () => {
  let t: TestApp;
  const seen: string[] = [];
  beforeAll(async () => {
    t = await createTestApp({
      ai: {
        async transcribe(image) {
          seen.push(image);
          return seen.length === 1 ? SPLIT_PAGE_DAYS_1_2 : SPLIT_PAGE_DAYS_3_5;
        },
      },
    });
  });
  afterAll(async () => t.h.close());

  it('reads several pages in order and parses them together', async () => {
    const coach = await registerCoach(t, 'c1');
    const res = await coach.post('/coach/import/transcribe', { images: [tinyJpeg, tinyJpeg] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((res.body as ImportResult).program.days.map((d) => d.title)).toEqual(['1. Gün', '2. Gün', '3. Gün', '4. Gün', '5. Gün']);
  });

  it('rejects non-image data, HEIC and oversized photos', async () => {
    const coach = await registerCoach(t, 'c2');
    expect((await coach.post('/coach/import/transcribe', { images: ['data:text/html;base64,PGI+'] })).status).toBe(422);
    expect((await coach.post('/coach/import/transcribe', { images: ['data:image/heic;base64,AAAA'] })).status).toBe(422);
    const huge = `data:image/jpeg;base64,${'A'.repeat(6_000_001)}`;
    const res = await coach.post('/coach/import/transcribe', { images: [huge] });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/büyük/);
  });

  it('rejects more than 4 pages', async () => {
    const coach = await registerCoach(t, 'c3');
    const res = await coach.post('/coach/import/transcribe', { images: Array(5).fill(tinyJpeg) });
    expect(res.status).toBe(422);
  });
});
