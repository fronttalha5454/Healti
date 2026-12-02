import type { RequestHandler } from 'express';
import { HttpError } from './errors.js';

/** Small in-memory fixed-window limiter (single instance deployments). */
export function rateLimit(opts: { windowMs: number; max: number; key: (req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]) => string; message: string }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = opts.key(req, res);
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + opts.windowMs });
      if (hits.size > 10_000) {
        for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      }
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > opts.max) {
      next(new HttpError(429, 'rate_limited', opts.message));
      return;
    }
    next();
  };
}
