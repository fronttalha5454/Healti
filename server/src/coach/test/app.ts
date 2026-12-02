import express from 'express';
import request from 'supertest';
import { createDevVerifier } from '../auth/verifier.js';
import type { DbHandle } from '../db/client.js';
import { createCoachModule, type VisionTranscriber } from '../index.js';
import { createTestDb } from './db.js';

export const SIGNUP_CODE = 'KOC-2026';

export interface TestClock {
  now: Date;
  /** Sets "now" to 12:00 Istanbul time on the given ISO day. */
  setDay(iso: string): void;
}

export interface TestApp {
  app: express.Express;
  h: DbHandle;
  clock: TestClock;
  as(uid: string): Client;
}

export type Client = ReturnType<typeof clientFor>;

function clientFor(app: express.Express, uid: string) {
  const auth = { Authorization: `Bearer dev:${uid}:${uid}@test.dev` };
  return {
    get: (url: string) => request(app).get(`/api${url}`).set(auth),
    post: (url: string, body?: object) => request(app).post(`/api${url}`).set(auth).send(body ?? {}),
    put: (url: string, body?: object) => request(app).put(`/api${url}`).set(auth).send(body ?? {}),
    patch: (url: string, body?: object) => request(app).patch(`/api${url}`).set(auth).send(body ?? {}),
    delete: (url: string) => request(app).delete(`/api${url}`).set(auth),
  };
}

export async function createTestApp(opts: { ai?: VisionTranscriber; startDay?: string } = {}): Promise<TestApp> {
  const h = await createTestDb();
  const clock: TestClock = {
    now: new Date(),
    setDay(iso) {
      this.now = new Date(`${iso}T09:00:00Z`);
    },
  };
  clock.setDay(opts.startDay ?? '2026-12-02');
  const app = express();
  app.use(
    '/api',
    createCoachModule({
      db: h.db,
      verifier: createDevVerifier(),
      coachSignupCode: SIGNUP_CODE,
      ai: opts.ai,
      now: () => clock.now,
    }),
  );
  return { app, h, clock, as: (uid) => clientFor(app, uid) };
}

export async function registerCoach(t: TestApp, uid: string, displayName = 'Koç Emre') {
  const res = await t.as(uid).post('/coach/register', { displayName, signupCode: SIGNUP_CODE });
  if (res.status !== 200) throw new Error(`coach register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return t.as(uid);
}
