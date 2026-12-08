import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ProgramDetail, SessionView, StudentDayResponse, StudentHome } from '../contract.js';
import { resetDb } from '../test/db.js';
import { createTestApp, registerCoach, type Client, type TestApp } from '../test/app.js';

let t: TestApp;
let coach: Client;
let ali: Client;
let studentId: string;
let program: ProgramDetail;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => t.h.close());

async function linkAli(): Promise<void> {
  const code = (await coach.post(`/coach/students/${studentId}/invite`)).body.code as string;
  const res = await ali.post('/student/link', { code: code.toLowerCase().replace(/(....)/, '$1-') });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

beforeEach(async () => {
  await resetDb(t.h.db);
  t.clock.setDay('2026-12-01');
  coach = await registerCoach(t, 'coach-a', 'Emre Hoca');
  ali = t.as('ali-phone');
  studentId = (
    await coach.post('/coach/students', { fullName: 'Ahmet Yılmaz', firstPackage: { priceKurus: 120000, initialPaymentKurus: 120000 } })
  ).body.id;
  program = (
    await coach.post('/coach/programs', {
      studentId,
      program: {
        title: 'Bölgesel',
        kind: 'split',
        notes: 'Isınmayı atlama.',
        days: [
          {
            title: '1. Gün',
            focus: 'Göğüs',
            dayType: 'training',
            items: [
              { exerciseName: 'Barbell Bench Press', sets: 3, reps: '8-10', badges: ['heavy'] },
              { exerciseName: 'Goblet squat', alternativeName: 'Barbell squat', sets: 2, reps: '12' },
            ],
          },
          { title: '2. Gün', focus: 'Sırt', dayType: 'training', items: [{ exerciseName: 'Lat pulldown', sets: 3, reps: '10-12' }] },
          { title: '3. Gün', dayType: 'rest', notes: 'Beslenmeye dikkat', badges: ['nutrition'], items: [] },
        ],
      },
    })
  ).body;
  await coach.post(`/coach/programs/${program.id}/activate`);
});

describe('koça bağlanma', () => {
  it('links with the invite code (case and dashes do not matter)', async () => {
    await linkAli();
    const me = (await ali.get('/me')).body;
    expect(me.user.role).toBe('student');
    expect(me.student).toMatchObject({ id: studentId, fullName: 'Ahmet Yılmaz', coachName: 'Emre Hoca' });
    expect((await coach.get(`/coach/students/${studentId}`)).body.linked).toBe(true);
  });

  it('refuses unknown, expired and reused codes', async () => {
    expect((await ali.post('/student/link', { code: 'ABCD2345' })).status).toBe(404);
    expect((await ali.post('/student/link', { code: '12' })).status).toBe(422);

    const code = (await coach.post(`/coach/students/${studentId}/invite`)).body.code;
    t.clock.setDay('2026-12-09');
    expect((await ali.post('/student/link', { code })).status).toBe(410);

    t.clock.setDay('2026-12-01');
    const fresh = (await coach.post(`/coach/students/${studentId}/invite`)).body.code;
    expect((await ali.post('/student/link', { code: fresh })).status).toBe(200);
    expect((await t.as('someone-else').post('/student/link', { code: fresh })).status).toBe(404); // code is consumed
  });

  it('does not let a coach account link as a student', async () => {
    const code = (await coach.post(`/coach/students/${studentId}/invite`)).body.code;
    expect((await coach.post('/student/link', { code })).status).toBe(409);
  });

  it('keeps unlinked accounts out of student endpoints', async () => {
    const res = await ali.get('/student/home');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('not_linked');
  });
});

describe('günün antrenmanı', () => {
  beforeEach(linkAli);

  it('shows day 1, package days left and the program note on the home screen', async () => {
    const home = (await ali.get('/student/home')).body as StudentHome;
    expect(home).toMatchObject({ studentName: 'Ahmet Yılmaz', coachName: 'Emre Hoca', today: '2026-12-01' });
    expect(home.package).toEqual({ remainingDays: 30, status: 'active', endDate: '2026-12-30' });
    expect(home.program?.notes).toBe('Isınmayı atlama.');
    expect(home.next).toEqual({ state: 'train', dayId: program.days[0].id, upcomingDayId: program.days[1].id });
    expect(home.program?.days.map((d) => d.itemCount)).toEqual([2, 1, 0]);
  });

  it('logs sets, completes the workout and moves to the next day', async () => {
    const dayId = program.days[0].id;
    const bench = program.days[0].items[0].id;
    const session = (await ali.post('/student/sessions', { dayId })).body as SessionView;
    expect(session.status).toBe('in_progress');
    // Starting again is idempotent.
    expect((await ali.post('/student/sessions', { dayId })).body.id).toBe(session.id);

    for (const n of [1, 2, 3]) {
      const res = await ali.put(`/student/sessions/${session.id}/sets`, { itemId: bench, setNumber: n, weightKg: 60, reps: 10, completed: true });
      expect(res.status).toBe(200);
    }
    // Fix a typo in set 3.
    const fixed = (await ali.put(`/student/sessions/${session.id}/sets`, { itemId: bench, setNumber: 3, weightKg: 62.5, reps: 9, completed: true })).body as SessionView;
    expect(fixed.sets).toHaveLength(3);
    expect(fixed.sets.find((s) => s.setNumber === 3)).toMatchObject({ weightKg: 62.5, reps: 9 });

    let home = (await ali.get('/student/home')).body as StudentHome;
    expect(home.inProgressSessionId).toBe(session.id);

    expect((await ali.post(`/student/sessions/${session.id}/complete`, { studentNote: 'İyi geçti' })).body.status).toBe('completed');
    home = (await ali.get('/student/home')).body as StudentHome;
    expect(home.next.state).toBe('done');

    t.clock.setDay('2026-12-02');
    home = (await ali.get('/student/home')).body as StudentHome;
    expect(home.next).toMatchObject({ state: 'train', dayId: program.days[1].id });
  });

  it('shows last time\'s weights and an overload hint the next time', async () => {
    const dayId = program.days[0].id;
    const bench = program.days[0].items[0].id;
    const first = (await ali.post('/student/sessions', { dayId })).body as SessionView;
    for (const n of [1, 2, 3]) await ali.put(`/student/sessions/${first.id}/sets`, { itemId: bench, setNumber: n, weightKg: 60, reps: 10, completed: true });
    await ali.post(`/student/sessions/${first.id}/complete`, {});

    t.clock.setDay('2026-12-08');
    const day = (await ali.get(`/student/days/${dayId}`)).body as StudentDayResponse;
    const item = day.day.items[0];
    expect(item.last).toMatchObject({ performedOn: '2026-12-01', exerciseName: 'Barbell Bench Press' });
    expect(item.last?.sets.map((s) => [s.weightKg, s.reps])).toEqual([[60, 10], [60, 10], [60, 10]]);
    expect(item.hint).toBe('increase');
    expect(item.badges).toEqual(['heavy']);
    expect(day.day.items[1].last).toBeNull();
    expect(day.session).toBeNull();
  });

  it('finds last time\'s weights by exercise name even in a new program', async () => {
    const dayId = program.days[0].id;
    const s = (await ali.post('/student/sessions', { dayId })).body as SessionView;
    await ali.put(`/student/sessions/${s.id}/sets`, { itemId: program.days[0].items[0].id, setNumber: 1, weightKg: 70, reps: 8, completed: true });
    await ali.post(`/student/sessions/${s.id}/complete`, {});

    const next = (
      await coach.post('/coach/programs', {
        studentId,
        program: { title: 'Yeni', kind: 'full_body', days: [{ title: 'Full Body', dayType: 'training', items: [{ exerciseName: 'barbel bench press', sets: 4, reps: '6-8' }] }] },
      })
    ).body as ProgramDetail;
    await coach.post(`/coach/programs/${next.id}/activate`);
    t.clock.setDay('2026-12-04');
    const day = (await ali.get(`/student/days/${next.days[0].id}`)).body as StudentDayResponse;
    expect(day.day.items[0].last?.sets[0]).toMatchObject({ weightKg: 70, reps: 8 });
  });

  it('records the alternative exercise when the student picks it', async () => {
    const dayId = program.days[0].id;
    const squat = program.days[0].items[1].id;
    const s = (await ali.post('/student/sessions', { dayId })).body as SessionView;
    const res = (await ali.put(`/student/sessions/${s.id}/sets`, { itemId: squat, setNumber: 1, weightKg: 40, reps: 12, completed: true, useAlternative: true })).body as SessionView;
    expect(res.sets[0].exerciseName).toBe('Barbell squat');
  });

  it('keeps the set log when the coach edits the program mid-workout', async () => {
    const dayId = program.days[0].id;
    const s = (await ali.post('/student/sessions', { dayId })).body as SessionView;
    await ali.put(`/student/sessions/${s.id}/sets`, { itemId: program.days[0].items[0].id, setNumber: 1, weightKg: 60, reps: 10, completed: true });
    const current = (await coach.get(`/coach/programs/${program.id}`)).body as ProgramDetail;
    await coach.put(`/coach/programs/${program.id}`, {
      title: current.title,
      kind: current.kind,
      notes: current.notes,
      days: current.days.map((d) => (d.position === 1 ? { ...d, items: [{ ...d.items[0], reps: '6-8' }, ...d.items.slice(1)] } : d)),
    });
    const day = (await ali.get(`/student/days/${dayId}`)).body as StudentDayResponse;
    expect(day.session?.sets).toHaveLength(1);
    expect(day.day.items[0].reps).toBe('6-8');
  });

  it('refuses days of other programs and other students\' sessions', async () => {
    const otherStudent = (await coach.post('/coach/students', { fullName: 'Mert Kaya' })).body.id;
    const otherProgram = (
      await coach.post('/coach/programs', { studentId: otherStudent, program: { title: 'M', kind: 'full_body', days: [{ title: 'FB', dayType: 'training', items: [{ exerciseName: 'Squat', sets: 3 }] }] } })
    ).body as ProgramDetail;
    await coach.post(`/coach/programs/${otherProgram.id}/activate`);
    expect((await ali.get(`/student/days/${otherProgram.days[0].id}`)).status).toBe(404);
    expect((await ali.post('/student/sessions', { dayId: otherProgram.days[0].id })).status).toBe(404);

    const mertPhone = t.as('mert-phone');
    const code = (await coach.post(`/coach/students/${otherStudent}/invite`)).body.code;
    await mertPhone.post('/student/link', { code });
    const mertSession = (await mertPhone.post('/student/sessions', { dayId: otherProgram.days[0].id })).body as SessionView;
    const res = await ali.put(`/student/sessions/${mertSession.id}/sets`, { itemId: otherProgram.days[0].items[0].id, setNumber: 1, completed: true });
    expect(res.status).toBe(404);
  });

  it('lets the coach see the workout in the progress summary', async () => {
    const dayId = program.days[0].id;
    const s = (await ali.post('/student/sessions', { dayId })).body as SessionView;
    await ali.put(`/student/sessions/${s.id}/sets`, { itemId: program.days[0].items[0].id, setNumber: 1, weightKg: 60, reps: 10, completed: true });
    await ali.post(`/student/sessions/${s.id}/complete`, {});
    const progress = (await coach.get(`/coach/students/${studentId}/progress`)).body;
    expect(progress.sessionsLast28Days).toBe(1);
    expect(progress.lastSessionOn).toBe('2026-12-01');
    expect(progress.exercises[0]).toMatchObject({ exerciseName: 'Barbell Bench Press', firstWeightKg: 60, lastWeightKg: 60 });
    const dash = (await coach.get('/coach/dashboard')).body;
    expect(dash.recentSessions[0]).toMatchObject({ studentName: 'Ahmet Yılmaz', completedSets: 1, status: 'completed' });
  });
});

describe('koçun öğrenci hesabı açması', () => {
  it('links the account created by the coach; the student just signs in', async () => {
    const res = await coach.post(`/coach/students/${studentId}/account`, { idToken: 'dev:yeni-hesap:ahmet@ogrenci.dev' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.linked).toBe(true);
    const phone = t.as('yeni-hesap');
    const home = await phone.get('/student/home');
    expect(home.status).toBe(200);
    expect(home.body).toMatchObject({ studentName: 'Ahmet Yılmaz', coachName: 'Emre Hoca' });
  });

  it('refuses a second account, a coach account and a taken account', async () => {
    expect((await coach.post(`/coach/students/${studentId}/account`, { idToken: 'dev:a1:a1@x.dev' })).status).toBe(200);
    expect((await coach.post(`/coach/students/${studentId}/account`, { idToken: 'dev:a2:a2@x.dev' })).status).toBe(409);
    const other = (await coach.post('/coach/students', { fullName: 'Mert Kaya' })).body.id;
    expect((await coach.post(`/coach/students/${other}/account`, { idToken: 'dev:a1:a1@x.dev' })).body.error).toBe('account_taken');
    expect((await coach.post(`/coach/students/${other}/account`, { idToken: 'dev:coach-a:emre@x.dev' })).body.error).toBe('coach_account');
    expect((await coach.post(`/coach/students/${other}/account`, { idToken: 'gecersiz-token-degeri' })).status).toBe(422);
  });

  it("keeps another coach's students out of reach", async () => {
    const other = await registerCoach(t, 'coach-b');
    expect((await other.post(`/coach/students/${studentId}/account`, { idToken: 'dev:z1:z1@x.dev' })).status).toBe(404);
  });
});
