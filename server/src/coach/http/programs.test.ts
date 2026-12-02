import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ProgramDetail, ProgramInput } from '../contract.js';
import { resetDb } from '../test/db.js';
import { createTestApp, registerCoach, type Client, type TestApp } from '../test/app.js';

let t: TestApp;
let coach: Client;
let studentId: string;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => t.h.close());
beforeEach(async () => {
  await resetDb(t.h.db);
  coach = await registerCoach(t, 'coach-a');
  studentId = (await coach.post('/coach/students', { fullName: 'Ahmet Yılmaz' })).body.id;
});

const split: ProgramInput = {
  title: 'Bölgesel Program',
  kind: 'split',
  notes: 'Her antrenmandan önce 10 dk ısın.',
  days: [
    {
      title: '1. Gün',
      focus: 'Göğüs - Ön Kol',
      dayType: 'training',
      badges: ['cardio'],
      items: [
        { exerciseName: 'Barbell Bench Press', sets: 4, reps: '6-8', badges: ['heavy'] },
        { exerciseName: 'Goblet squat', alternativeName: 'Barbell squat', sets: 3, reps: '12' },
        { exerciseName: 'Z biceps curl', sets: 3, reps: '12', supersetGroup: 'x' },
        { exerciseName: 'Triceps pushdown', sets: 3, reps: '12', supersetGroup: 'x', notes: 'halat' },
      ],
    },
    { title: '2. Gün', dayType: 'rest', notes: 'Off · Beslenmeye proteine dikkat', badges: ['nutrition'], items: [] },
  ],
};

async function createFor(student: string | null, program = split): Promise<ProgramDetail> {
  const res = await coach.post('/coach/programs', student ? { program, studentId: student } : { program, isTemplate: true });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

describe('program yazma', () => {
  it('stores days, items, alternatives, badges and normalises superset groups', async () => {
    const p = await createFor(studentId);
    expect(p.status).toBe('draft');
    expect(p.days.map((d) => d.dayType)).toEqual(['training', 'rest']);
    const items = p.days[0].items;
    expect(items[1]).toMatchObject({ exerciseName: 'Goblet squat', alternativeName: 'Barbell squat' });
    expect(items.map((i) => i.supersetGroup)).toEqual([null, null, 'A', 'A']);
    expect(items[0].badges).toEqual(['heavy']);
    expect(p.days[0].badges).toEqual(['cardio']);
  });

  it('rejects a superset with different set counts, naming the day', async () => {
    const bad: ProgramInput = {
      ...split,
      days: [{ title: '1. Gün', dayType: 'training', items: [
        { exerciseName: 'A', sets: 3, reps: '12', supersetGroup: 'A' },
        { exerciseName: 'B', sets: 4, reps: '12', supersetGroup: 'A' },
      ] }],
    };
    const res = await coach.post('/coach/programs', { program: bad, studentId });
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('1. Gün: Süpersetteki hareketlerin set sayısı aynı olmalı.');
  });

  it('rejects unknown badges and too many sets', async () => {
    const res = await coach.post('/coach/programs', {
      studentId,
      program: { ...split, days: [{ title: 'G', dayType: 'training', items: [{ exerciseName: 'X', sets: 50, badges: ['uçmak'] }] }] },
    });
    expect(res.status).toBe(422);
  });

  it('needs a student unless it is a template', async () => {
    expect((await coach.post('/coach/programs', { program: split })).status).toBe(422);
  });

  it('keeps item ids when the coach edits, reorders and adds rows', async () => {
    const p = await createFor(studentId);
    const day = p.days[0];
    const edited: ProgramInput = {
      ...split,
      days: [
        {
          ...day,
          items: [
            { ...day.items[1], sets: 4 }, // moved up and changed
            { ...day.items[0] },
            { exerciseName: 'Pec deck', sets: 3, reps: '12' }, // new
          ],
        },
        p.days[1],
      ],
    };
    const res = await coach.put(`/coach/programs/${p.id}`, edited);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const after = res.body as ProgramDetail;
    expect(after.days[0].items.map((i) => i.exerciseName)).toEqual(['Goblet squat', 'Barbell Bench Press', 'Pec deck']);
    expect(after.days[0].items[0].id).toBe(day.items[1].id);
    expect(after.days[0].items[1].id).toBe(day.items[0].id);
    expect(after.days[0].items[0].sets).toBe(4);
    expect(after.days[0].id).toBe(day.id);
  });

  it('keeps an exercise moved out of a day that is deleted in the same save', async () => {
    const p = await createFor(studentId, {
      ...split,
      days: [
        { title: 'A', dayType: 'training', items: [{ exerciseName: 'Squat', sets: 3 }] },
        { title: 'B', dayType: 'training', items: [{ exerciseName: 'Bench', sets: 3 }] },
      ],
    });
    const bench = p.days[1].items[0];
    const res = await coach.put(`/coach/programs/${p.id}`, {
      ...split,
      days: [{ ...p.days[0], items: [...p.days[0].items, bench] }],
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const after = res.body as ProgramDetail;
    expect(after.days).toHaveLength(1);
    expect(after.days[0].items.map((i) => [i.exerciseName, i.id])).toEqual([
      ['Squat', p.days[0].items[0].id],
      ['Bench', bench.id],
    ]);
  });

  it('swaps two days without breaking the unique positions', async () => {
    const p = await createFor(studentId);
    const res = await coach.put(`/coach/programs/${p.id}`, { ...split, days: [p.days[1], p.days[0]] });
    expect(res.status).toBe(200);
    expect(res.body.days.map((d: { id: string }) => d.id)).toEqual([p.days[1].id, p.days[0].id]);
  });
});

describe('aktif program', () => {
  it('activates one program per student and archives the previous one', async () => {
    const first = await createFor(studentId);
    const second = await createFor(studentId);
    expect((await coach.post(`/coach/programs/${first.id}/activate`)).body.status).toBe('active');
    expect((await coach.post(`/coach/programs/${second.id}/activate`)).body.status).toBe('active');
    expect((await coach.get(`/coach/programs/${first.id}`)).body.status).toBe('archived');
    const student = (await coach.get(`/coach/students/${studentId}`)).body;
    expect(student.activeProgram).toEqual({ id: second.id, title: 'Bölgesel Program' });
  });

  it('cannot activate a template', async () => {
    const tpl = await createFor(null);
    expect((await coach.post(`/coach/programs/${tpl.id}/activate`)).status).toBe(422);
  });
});

describe('şablon kütüphanesi', () => {
  it('applies a template as an independent copy', async () => {
    const tpl = await createFor(null);
    const applied = (await coach.post(`/coach/programs/${tpl.id}/copy`, { studentId })).body as ProgramDetail;
    expect(applied).toMatchObject({ studentId, isTemplate: false, source: 'template', templateId: tpl.id });
    expect(applied.days[0].items).toHaveLength(4);

    // Editing the template afterwards does not touch the student's copy.
    await coach.put(`/coach/programs/${tpl.id}`, { ...split, title: 'Yeni şablon', days: [{ title: 'Tek', dayType: 'training', items: [] }] });
    const copy = (await coach.get(`/coach/programs/${applied.id}`)).body as ProgramDetail;
    expect(copy.title).toBe('Bölgesel Program');
    expect(copy.days).toHaveLength(2);
  });

  it('saves a student program as a template', async () => {
    const p = await createFor(studentId);
    const tpl = (await coach.post(`/coach/programs/${p.id}/copy`, { asTemplate: true, title: 'Başlangıç Split' })).body as ProgramDetail;
    expect(tpl).toMatchObject({ isTemplate: true, studentId: null, title: 'Başlangıç Split' });
    const templates = (await coach.get('/coach/programs?templates=1')).body;
    expect(templates.map((x: { id: string }) => x.id)).toEqual([tpl.id]);
    expect(templates[0]).toMatchObject({ dayCount: 2, itemCount: 4 });
  });

  it('keeps another coach out of templates', async () => {
    const tpl = await createFor(null);
    const other = await registerCoach(t, 'coach-b');
    expect((await other.get(`/coach/programs/${tpl.id}`)).status).toBe(404);
    expect((await other.post(`/coach/programs/${tpl.id}/copy`, { asTemplate: true })).status).toBe(404);
  });
});

describe('blok kütüphanesi', () => {
  it('stores reusable exercise blocks and feeds autocomplete', async () => {
    const res = await coach.post('/coach/blocks', {
      title: 'Kol süperseti',
      items: [
        { exerciseName: 'Z biceps curl', sets: 3, reps: '12', supersetGroup: 'k' },
        { exerciseName: 'Triceps pushdown', sets: 3, reps: '12', supersetGroup: 'k' },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.items.map((i: { supersetGroup: string }) => i.supersetGroup)).toEqual(['A', 'A']);
    const names = (await coach.get('/coach/exercise-names')).body.names as string[];
    expect(names).toContain('Z biceps curl');
    expect(names).toContain('Leg Press');
  });

  it('validates block supersets', async () => {
    const res = await coach.post('/coach/blocks', { title: 'X', items: [{ exerciseName: 'A', sets: 3, supersetGroup: 'k' }] });
    expect(res.status).toBe(422);
  });
});
