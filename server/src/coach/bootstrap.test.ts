import express, { Router } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { deferUntilReady } from './bootstrap.js';

describe('koç modülü açılırken', () => {
  it('does not hold other /api routes while the database is still starting', async () => {
    const app = express();
    const never = new Promise<Router>(() => {});
    app.use('/api', deferUntilReady(never));
    app.get('/api/health', (_req, res) => res.json({ ok: true }));
    const res = await request(app).get('/api/health').timeout(2000);
    expect(res.status).toBe(200);
  });

  it('serves coach paths once ready', async () => {
    const app = express();
    const r = Router();
    r.get('/me', (_req, res) => res.json({ me: true }));
    app.use('/api', deferUntilReady(Promise.resolve(r)));
    expect((await request(app).get('/api/me')).body).toEqual({ me: true });
  });
});
