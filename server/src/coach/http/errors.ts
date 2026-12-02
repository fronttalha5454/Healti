import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: string[],
  ) {
    super(message);
  }
}

export const notFound = (what = 'Kayıt') => new HttpError(404, 'not_found', `${what} bulunamadı.`);

/** Express 4 does not forward rejected promises; wrap async handlers. */
export function h(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

function pgCode(err: unknown): string | undefined {
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  if (typeof e?.code === 'string') return e.code;
  if (typeof e?.cause?.code === 'string') return e.cause.code;
  return undefined;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) });
    return;
  }
  if (err instanceof ZodError) {
    res.status(422).json({
      error: 'validation_failed',
      message: err.issues[0]?.message ?? 'Gönderilen bilgiler geçersiz.',
      details: err.issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message)),
    });
    return;
  }
  const e = err as { type?: string; status?: number };
  if (e?.type === 'entity.too.large') {
    res.status(413).json({ error: 'too_large', message: 'Gönderilen dosya çok büyük.' });
    return;
  }
  if (e?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'bad_json', message: 'İstek gövdesi okunamadı.' });
    return;
  }
  const code = pgCode(err);
  if (code === '23505') {
    res.status(409).json({ error: 'conflict', message: 'Bu kayıt zaten var ya da başka bir kayıtla çakışıyor.' });
    return;
  }
  if (code === '23514' || code === '22P02' || code === '22003') {
    res.status(422).json({ error: 'validation_failed', message: 'Gönderilen bilgiler geçersiz.' });
    return;
  }
  console.error('[coach] beklenmeyen hata:', err);
  res.status(500).json({ error: 'internal', message: 'Bir şeyler ters gitti. Biraz sonra tekrar dene.' });
};
