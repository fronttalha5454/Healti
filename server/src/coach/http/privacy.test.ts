/**
 * Gizli koç notu izolasyonu — ürünün anti-hedefi: koçun gözlemi öğrenciye ASLA ulaşmaz.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProgramDetail, SessionView } from '../contract.js';
import { createTestApp, registerCoach, type TestApp } from '../test/app.js';

const SECRET = 'GIZLI-NOT-7f3a: sol omuz zayıf, motivasyonu düşük';

describe('gizli koç notları öğrenciye sızmaz', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => t.h.close());

  it('never appears in any student response', async () => {
    const coach = await registerCoach(t, 'coach');
    const student = (await coach.post('/coach/students', { fullName: 'Ahmet Yılmaz', goal: 'Kas kazanımı', firstPackage: { priceKurus: 120000 } })).body;
    await coach.post(`/coach/students/${student.id}/notes`, { body: SECRET, category: 'weak_point', pinned: true });
    const program = (
      await coach.post('/coach/programs', {
        studentId: student.id,
        program: { title: 'P', kind: 'full_body', days: [{ title: 'FB', dayType: 'training', items: [{ exerciseName: 'Squat', sets: 3, reps: '10' }] }] },
      })
    ).body as ProgramDetail;
    await coach.post(`/coach/programs/${program.id}/activate`);

    const phone = t.as('phone');
    const code = (await coach.post(`/coach/students/${student.id}/invite`)).body.code;
    const responses: unknown[] = [];
    responses.push((await phone.post('/student/link', { code })).body);
    responses.push((await phone.get('/me')).body);
    responses.push((await phone.get('/student/home')).body);
    responses.push((await phone.get(`/student/days/${program.days[0].id}`)).body);
    const s = (await phone.post('/student/sessions', { dayId: program.days[0].id })).body as SessionView;
    responses.push(s);
    responses.push((await phone.put(`/student/sessions/${s.id}/sets`, { itemId: program.days[0].items[0].id, setNumber: 1, completed: true })).body);
    responses.push((await phone.post(`/student/sessions/${s.id}/complete`, {})).body);
    responses.push((await phone.get('/student/sessions')).body);
    // Coach-only data must not leak either.
    const json = JSON.stringify(responses);
    expect(json).not.toContain('GIZLI-NOT-7f3a');
    expect(json).not.toContain('Kas kazanımı'); // goal is coach-side info
    expect(json).not.toContain('priceKurus');
    expect(json).not.toContain('paidKurus');

    // And the student cannot reach the coach routes.
    expect((await phone.get(`/coach/students/${student.id}/notes`)).status).toBe(403);
  });

  it('student-side code does not import the coach notes module or table', () => {
    for (const rel of ['../services/sessions.ts', '../dto/student.ts', '../dto/sessions.ts', './studentRoutes.ts', '../services/users.ts', '../services/packages.ts']) {
      const src = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '') // comments may mention the rule itself
        .replace(/^\s*\/\/.*$/gm, '');
      expect(src, rel).not.toMatch(/coachNotes|coach_notes|services\/notes|from '\.\/notes\.js'/);
    }
  });
});
