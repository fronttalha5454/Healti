/**
 * Koç modülünü mevcut Express sunucusuna bağlar.
 *
 * Ortam değişkenleri:
 *   DATABASE_URL          PostgreSQL bağlantısı (production'da zorunlu)
 *   PGLITE_DIR            DATABASE_URL yoksa yerel gömülü Postgres klasörü (vars. .data/coach-db)
 *   FIREBASE_PROJECT_ID   Firebase ID token doğrulaması (APK ile aynı proje)
 *   AUTH_MODE=dev         Yalnızca geliştirme/E2E: "dev:<uid>:<email>" token'ları (production'da yasak)
 *   COACH_SIGNUP_CODE     Koç hesabı açmak için gereken gizli kod
 *   ANTHROPIC_API_KEY     Varsa defter fotoğrafı okuma açılır
 *
 * Yapılandırma eksikse koç uç noktaları 503 döner; mevcut AI/push uç noktaları etkilenmez.
 */
import { mkdirSync } from 'node:fs';
import type { Express, RequestHandler, Router } from 'express';
import { createClaudeTranscriber } from './ai/claudeTranscriber.js';
import { resolveVerifier } from './auth/verifier.js';
import { createDb, migrateDb } from './db/client.js';
import { createCoachModule, createUnavailableCoachModule } from './index.js';

let status: 'starting' | 'ready' | 'unavailable' = 'starting';
export const coachModuleStatus = () => status;

async function init(env: NodeJS.ProcessEnv): Promise<Router> {
  // Throws on AUTH_MODE=dev in production: fail loudly at boot, never at request time.
  const verifier = resolveVerifier(env);
  if (!verifier) return unavailable('FIREBASE_PROJECT_ID tanımlı değil.');
  if (env.NODE_ENV === 'production' && !env.DATABASE_URL) return unavailable('DATABASE_URL tanımlı değil.');

  const pgliteDir = env.DATABASE_URL ? undefined : env.PGLITE_DIR || '.data/coach-db';
  if (pgliteDir) mkdirSync(pgliteDir, { recursive: true });
  const handle = await createDb({ databaseUrl: env.DATABASE_URL, pgliteDir });
  await migrateDb(handle);

  const ai = env.ANTHROPIC_API_KEY ? createClaudeTranscriber() : undefined;
  if (!env.COACH_SIGNUP_CODE) console.warn('⚠️  COACH_SIGNUP_CODE tanımlı değil: yeni koç kaydı kapalı.');
  console.log(`✅ Koç modülü hazır (${handle.driver}${pgliteDir ? `: ${pgliteDir}` : ''}, auth: ${verifier.kind}, defter okuma: ${ai ? 'açık' : 'kapalı'})`);
  status = 'ready';
  return createCoachModule({ db: handle.db, verifier, ai, coachSignupCode: env.COACH_SIGNUP_CODE });
}

function unavailable(reason: string): Router {
  console.warn(`⚠️  Koç modülü kapalı: ${reason}`);
  status = 'unavailable';
  return createUnavailableCoachModule(reason);
}

export function mountCoachModule(app: Express, env: NodeJS.ProcessEnv = process.env): void {
  const ready = init(env).catch((err: unknown) => {
    if (err instanceof Error && /AUTH_MODE=dev/.test(err.message)) throw err;
    console.error('❌ Koç modülü başlatılamadı:', err);
    return unavailable('Veritabanına bağlanılamadı.');
  });
  // Unhandled on purpose for the AUTH_MODE guard: the process must not keep running.
  ready.catch((err) => {
    console.error(err);
    process.exit(1);
  });
  app.use('/api', deferUntilReady(ready));
}

const COACH_PATH = /^\/(me|coach|student)(\/|$)/;

/**
 * Only /me, /coach/* and /student/* wait for the database; /api/health and the
 * existing push/AI endpoints pass straight through even while it is starting.
 */
export function deferUntilReady(ready: Promise<Router>): RequestHandler {
  return (req, res, next) => {
    if (!COACH_PATH.test(req.path)) {
      next();
      return;
    }
    ready.then((router) => router(req, res, next), next);
  };
}
