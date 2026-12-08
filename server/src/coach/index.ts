/**
 * Koç modülü: Express router'ı.
 *   GET  /me                    herkes (giriş yapmış)
 *   POST /coach/register        giriş yapmış, kayıt kodu ile koç olur
 *   *    /coach/*               yalnızca koç
 *   POST /student/link          giriş yapmış, davet kodu ile öğrenci olur
 *   *    /student/*             yalnızca bağlı öğrenci
 * Diğer /api yolları (ai, tokens, notifications, health) bu router'dan geçmez.
 */
import express, { Router } from 'express';
import { authenticate, currentUser, requireCoach, requireStudent } from './auth/middleware.js';
import type { TokenVerifier } from './auth/verifier.js';
import type { Db } from './db/client.js';
import { coachRoutes } from './http/coachRoutes.js';
import { errorHandler, h } from './http/errors.js';
import { studentLinkRoute, studentRoutes } from './http/studentRoutes.js';
import { coachRegisterSchema } from './http/validation.js';
import { createCtx } from './services/context.js';
import type { VisionTranscriber } from './services/importer.js';
import { getMe, registerCoach } from './services/users.js';

export type { VisionTranscriber };

export interface CoachModuleDeps {
  db: Db;
  verifier: TokenVerifier;
  coachSignupCode?: string;
  ai?: VisionTranscriber;
  now?: () => Date;
}

export function createCoachModule(deps: CoachModuleDeps): Router {
  const ctx = createCtx(deps.db, deps.now);
  const router = Router();
  const auth = authenticate(deps.db, deps.verifier);

  // Defter fotoğrafları büyük; diğer uç noktalar küçük JSON alır.
  router.use('/coach/import/transcribe', express.json({ limit: '25mb' }));
  router.use(['/me', '/coach', '/student'], express.json({ limit: '1mb' }));

  router.get('/me', auth, h(async (_req, res) => res.json(await getMe(ctx, currentUser(res)))));
  router.post(
    '/coach/register',
    auth,
    h(async (req, res) => res.json(await registerCoach(ctx, currentUser(res), coachRegisterSchema.parse(req.body), deps.coachSignupCode))),
  );
  router.use('/coach', auth, requireCoach, coachRoutes(ctx, deps.ai, deps.verifier));

  router.use(studentLinkRoute(ctx, auth));
  router.use('/student', auth, requireStudent(deps.db), studentRoutes(ctx, deps.db));

  router.use(['/me', '/coach', '/student'], errorHandler);
  return router;
}

/** Router used when the module could not start (no database configured, …). */
export function createUnavailableCoachModule(reason: string): Router {
  const router = Router();
  router.use(['/me', '/coach', '/student'], (_req, res) => {
    res.status(503).json({ error: 'coach_unavailable', message: `Koç modülü şu an kullanılamıyor: ${reason}` });
  });
  return router;
}
