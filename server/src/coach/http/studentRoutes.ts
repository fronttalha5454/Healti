/** Öğrenci uç noktaları. Gizli koç notlarına erişen hiçbir servis burada kullanılmaz. */
import { Router, type RequestHandler } from 'express';
import { currentStudent, currentUser } from '../auth/middleware.js';
import type { Db } from '../db/client.js';
import type { ServiceCtx } from '../services/context.js';
import { completeSession, getDay, getHome, linkStudent, listSessions, logSet, startSession } from '../services/sessions.js';
import { h } from './errors.js';
import { rateLimit } from './rateLimit.js';
import { completeSessionSchema, idParam, linkSchema, logSetSchema, startSessionSchema } from './validation.js';

/** POST /student/link — only needs authentication (the account is not a student yet). */
export function studentLinkRoute(ctx: ServiceCtx, auth: RequestHandler): Router {
  const r = Router();
  r.post(
    '/student/link',
    auth,
    rateLimit({ windowMs: 15 * 60_000, max: 10, key: (req, res) => `link:${currentUser(res).id}:${req.ip}`, message: 'Çok fazla deneme yaptın. 15 dakika sonra tekrar dene.' }),
    h(async (req, res) => res.json(await linkStudent(ctx, currentUser(res), linkSchema.parse(req.body).code))),
  );
  return r;
}

/** Mounted under /student, after authenticate + requireStudent. */
export function studentRoutes(ctx: ServiceCtx, _db: Db): Router {
  const r = Router();
  const id = (raw: string) => idParam.parse(raw);

  r.get('/home', h(async (_req, res) => res.json(await getHome(ctx, currentStudent(res)))));
  r.get('/days/:id', h(async (req, res) => res.json(await getDay(ctx, currentStudent(res), id(req.params.id)))));
  r.get('/sessions', h(async (_req, res) => res.json(await listSessions(ctx, currentStudent(res)))));
  r.post(
    '/sessions',
    h(async (req, res) => res.status(201).json(await startSession(ctx, currentStudent(res), startSessionSchema.parse(req.body).dayId))),
  );
  r.put(
    '/sessions/:id/sets',
    h(async (req, res) => res.json(await logSet(ctx, currentStudent(res), id(req.params.id), logSetSchema.parse(req.body)))),
  );
  r.post(
    '/sessions/:id/complete',
    h(async (req, res) =>
      res.json(await completeSession(ctx, currentStudent(res), id(req.params.id), completeSessionSchema.parse(req.body).studentNote)),
    ),
  );
  return r;
}
