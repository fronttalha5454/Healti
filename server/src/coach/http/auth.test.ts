import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resolveVerifier } from '../auth/verifier.js';
import { resetDb } from '../test/db.js';
import { createTestApp, registerCoach, SIGNUP_CODE, type TestApp } from '../test/app.js';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => t.h.close());
beforeEach(async () => resetDb(t.h.db));

describe('kimlik doğrulama', () => {
  it('rejects requests without a token', async () => {
    const res = await request(t.app).get('/api/me');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('unauthenticated');
  });

  it('rejects an invalid token', async () => {
    const res = await request(t.app).get('/api/me').set('Authorization', 'Bearer nope');
    expect(res.status).toBe(401);
  });

  it('creates the user on first /me with no role yet', async () => {
    const res = await t.as('u1').get('/me');
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'u1@test.dev', role: null });
    expect(res.body.student).toBeNull();
  });

  it('does not touch unrelated /api routes', async () => {
    const res = await request(t.app).get('/api/health');
    expect(res.status).toBe(404);
  });
});

describe('koç kaydı', () => {
  it('refuses a wrong signup code', async () => {
    const res = await t.as('c1').post('/coach/register', { displayName: 'Emre', signupCode: 'yanlis' });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/kod/i);
  });

  it('makes the user a coach with the right code', async () => {
    const res = await t.as('c1').post('/coach/register', { displayName: 'Emre Hoca', signupCode: SIGNUP_CODE });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ role: 'coach', displayName: 'Emre Hoca' });
  });

  it('validates the display name', async () => {
    const res = await t.as('c1').post('/coach/register', { displayName: ' ', signupCode: SIGNUP_CODE });
    expect(res.status).toBe(422);
  });

  it('keeps coach endpoints closed to non-coaches', async () => {
    const res = await t.as('s1').get('/coach/students');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('coach_only');
  });

  it('keeps student endpoints closed to coaches', async () => {
    const coach = await registerCoach(t, 'c1');
    const res = await coach.get('/student/home');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('not_linked');
  });
});

describe('doğrulayıcı seçimi', () => {
  it('refuses dev auth in production', () => {
    expect(() => resolveVerifier({ AUTH_MODE: 'dev', NODE_ENV: 'production' })).toThrow(/production/);
  });

  it('uses dev auth only when asked', () => {
    expect(resolveVerifier({ AUTH_MODE: 'dev', NODE_ENV: 'development' })?.kind).toBe('dev');
  });

  it('needs a Firebase project id otherwise', () => {
    expect(resolveVerifier({ FIREBASE_PROJECT_ID: 'healthi' })?.kind).toBe('firebase');
    expect(resolveVerifier({})).toBeNull();
  });
});
