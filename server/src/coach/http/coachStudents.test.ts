import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CoachDashboard, PackageView, StudentDetail, StudentSummary } from '../contract.js';
import { resetDb } from '../test/db.js';
import { createTestApp, registerCoach, type Client, type TestApp } from '../test/app.js';

let t: TestApp;
let coach: Client;
beforeAll(async () => {
  t = await createTestApp({ startDay: '2026-10-27' });
});
afterAll(async () => t.h.close());
beforeEach(async () => {
  await resetDb(t.h.db);
  t.clock.setDay('2026-10-27');
  coach = await registerCoach(t, 'coach-a');
});

async function addAli(): Promise<StudentDetail> {
  const res = await coach.post('/coach/students', {
    fullName: 'Ahmet Yılmaz',
    phone: '0555 000 00 00',
    firstPackage: { priceKurus: 120000, initialPaymentKurus: 120000, method: 'cash' },
  });
  expect(res.status).toBe(201);
  return res.body;
}

describe('öğrenci + ilk paket', () => {
  it('creates the student with a paid 30-day package in one step (defterdeki "1200TL Ödendi")', async () => {
    const ali = await addAli();
    expect(ali.packages).toHaveLength(1);
    expect(ali.currentPackage).toMatchObject({
      startDate: '2026-10-27',
      endDate: '2026-11-25',
      remainingDays: 30,
      status: 'active',
      priceKurus: 120000,
      paidKurus: 120000,
      paymentStatus: 'paid',
    });
    expect(ali.linked).toBe(false);
  });

  it('lists active students with their package state', async () => {
    await addAli();
    const res = await coach.get('/coach/students');
    expect(res.status).toBe(200);
    const list = res.body as StudentSummary[];
    expect(list.map((s) => s.fullName)).toEqual(['Ahmet Yılmaz']);
    expect(list[0].currentPackage?.remainingDays).toBe(30);
  });

  it('rejects an empty name with a Turkish message', async () => {
    const res = await coach.post('/coach/students', { fullName: '   ' });
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Ad soyad boş olamaz.');
  });

  it('hides another coach\'s students (404, not 403)', async () => {
    const ali = await addAli();
    const other = await registerCoach(t, 'coach-b', 'Başka Koç');
    expect((await other.get(`/coach/students/${ali.id}`)).status).toBe(404);
    expect((await other.get('/coach/students')).body).toEqual([]);
    expect((await other.post(`/coach/students/${ali.id}/notes`, { body: 'x' })).status).toBe(404);
    expect((await other.post(`/coach/students/${ali.id}/packages`, { priceKurus: 1 })).status).toBe(404);
  });

  it('archives and restores a student', async () => {
    const ali = await addAli();
    expect((await coach.post(`/coach/students/${ali.id}/archive`)).body.status).toBe('archived');
    expect((await coach.get('/coach/students')).body).toEqual([]);
    expect((await coach.get('/coach/students?status=archived')).body).toHaveLength(1);
    expect((await coach.post(`/coach/students/${ali.id}/restore`)).body.status).toBe('active');
  });
});

describe('paket yenileme ve ödeme', () => {
  it('renews right after the current package when renewed early', async () => {
    const ali = await addAli();
    t.clock.setDay('2026-11-22');
    const res = await coach.post(`/coach/students/${ali.id}/packages`, { priceKurus: 120000 });
    expect(res.status).toBe(201);
    const [renewal] = res.body as PackageView[];
    expect(renewal).toMatchObject({ startDate: '2026-11-26', endDate: '2026-12-25', status: 'upcoming', paymentStatus: 'unpaid' });
  });

  it('renews from today when the package already lapsed', async () => {
    const ali = await addAli();
    t.clock.setDay('2026-12-05');
    const [renewal] = (await coach.post(`/coach/students/${ali.id}/packages`, { priceKurus: 120000 })).body as PackageView[];
    expect(renewal.startDate).toBe('2026-12-05');
  });

  it('refuses overlapping packages', async () => {
    const ali = await addAli();
    const res = await coach.post(`/coach/students/${ali.id}/packages`, { startDate: '2026-11-20', priceKurus: 120000 });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('package_overlap');
  });

  it('records partial payments and deletes a wrong one', async () => {
    const res0 = await coach.post('/coach/students', { fullName: 'Mert Kaya', firstPackage: { priceKurus: 150000 } });
    const pkgId = res0.body.currentPackage.id;
    const afterPay = (await coach.post(`/coach/packages/${pkgId}/payments`, { amountKurus: 50000, method: 'transfer' })).body as PackageView[];
    expect(afterPay[0]).toMatchObject({ paidKurus: 50000, balanceKurus: 100000, paymentStatus: 'partial' });
    const payId = afterPay[0].payments[0].id;
    const afterDelete = (await coach.delete(`/coach/payments/${payId}`)).body as PackageView[];
    expect(afterDelete[0]).toMatchObject({ paidKurus: 0, paymentStatus: 'unpaid' });
  });

  it('rejects a zero payment', async () => {
    const ali = await addAli();
    const res = await coach.post(`/coach/packages/${ali.currentPackage!.id}/payments`, { amountKurus: 0 });
    expect(res.status).toBe(422);
  });

  it('edits a package start date', async () => {
    const ali = await addAli();
    const res = await coach.patch(`/coach/packages/${ali.currentPackage!.id}`, { startDate: '2026-10-28', durationDays: 31 });
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({ startDate: '2026-10-28', endDate: '2026-11-27' });
  });
});

describe('koç ana sayfası', () => {
  it('orders alerts: expired, expiring, unpaid, no package', async () => {
    const ali = await addAli(); // paid, ends 2026-11-25
    await coach.post('/coach/students', { fullName: 'Mert Kaya', firstPackage: { priceKurus: 150000, initialPaymentKurus: 50000 } });
    await coach.post('/coach/students', { fullName: 'Zeynep Ak' });
    t.clock.setDay('2026-11-23');
    let dash = (await coach.get('/coach/dashboard')).body as CoachDashboard;
    const aliAlerts = dash.alerts.filter((a) => a.studentId === ali.id).map((a) => a.kind);
    expect(aliAlerts).toContain('expiring');
    expect(dash.alerts.find((a) => a.kind === 'expiring' && a.studentId === ali.id)?.message).toBe('Paketinin bitmesine 3 gün kaldı.');

    t.clock.setDay('2026-11-30');
    dash = (await coach.get('/coach/dashboard')).body as CoachDashboard;
    const kinds = dash.alerts.map((a) => a.kind);
    expect(kinds.indexOf('expired')).toBeLessThan(kinds.indexOf('unpaid'));
    expect(kinds.indexOf('unpaid')).toBeLessThan(kinds.indexOf('no_package'));
    expect(dash.counts).toMatchObject({ activeStudents: 3, expired: 2, unpaid: 1 });
    expect(dash.alerts.find((a) => a.kind === 'unpaid')?.message).toBe('1.000 TL ödeme bekleniyor.');
  });
});

describe('haftalık antrenman sayısı', () => {
  it('counts every completed workout of the last 7 days, not just the recent list', async () => {
    const ali = await addAli();
    const { workoutSessions } = await import('../db/schema.js');
    t.clock.setDay('2026-11-01');
    const rows = Array.from({ length: 60 }, (_, i) => ({
      studentId: ali.id,
      dayTitle: `Gün ${i}`,
      performedOn: ['2026-10-26', '2026-10-28', '2026-10-30', '2026-11-01'][i % 4],
      status: 'completed' as const,
    }));
    await t.h.db.insert(workoutSessions).values(rows);
    const dash = (await coach.get('/coach/dashboard')).body as CoachDashboard;
    expect(dash.counts.workoutsThisWeek).toBe(60);
    expect(dash.recentSessions.length).toBeLessThanOrEqual(12);
  });
});

describe('davet kodu', () => {
  it('creates an 8-character code valid for 7 days', async () => {
    const ali = await addAli();
    const res = await coach.post(`/coach/students/${ali.id}/invite`);
    expect(res.body.code).toMatch(/^[A-Z2-9]{8}$/);
    const detail = (await coach.get(`/coach/students/${ali.id}`)).body as StudentDetail;
    expect(detail.invite?.code).toBe(res.body.code);
    t.clock.setDay('2026-11-04');
    expect(((await coach.get(`/coach/students/${ali.id}`)).body as StudentDetail).invite).toBeNull();
  });
});

describe('gizli notlar (koç tarafı)', () => {
  it('creates, pins, edits and deletes notes', async () => {
    const ali = await addAli();
    const a = (await coach.post(`/coach/students/${ali.id}/notes`, { body: 'Sol omuz önde, face pull artır.', category: 'weak_point' })).body;
    const b = (await coach.post(`/coach/students/${ali.id}/notes`, { body: 'Hedef: 3 ayda 5 kg kas.', pinned: true })).body;
    let list = (await coach.get(`/coach/students/${ali.id}/notes`)).body;
    expect(list.map((n: { id: string }) => n.id)).toEqual([b.id, a.id]);
    await coach.patch(`/coach/notes/${a.id}`, { body: 'Sol omuz önde.' });
    expect((await coach.delete(`/coach/notes/${b.id}`)).status).toBe(204);
    list = (await coach.get(`/coach/students/${ali.id}/notes`)).body;
    expect(list).toHaveLength(1);
    expect(list[0].body).toBe('Sol omuz önde.');
  });
});
