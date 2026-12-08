/** FitLive API istemcisi. Kimlik: Firebase ID token (geliştirmede dev token). */
import { useCallback, useEffect, useState } from 'react';
import type { ApiError as ApiErrorBody } from '@contract';
import { getToken } from './auth';

const BASE = ((import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:3001').replace(/\/+$/, '');

export class CoachApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function coachApi<T>(path: string, init: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const t = await getToken();
  if (!t) throw new CoachApiError(401, 'unauthenticated', 'Oturum açman gerekiyor.');
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${t}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new CoachApiError(0, 'network', 'İnternete bağlanılamadı. Bağlantını kontrol edip tekrar dene.');
  }
  const data = (await res.json().catch(() => null)) as (ApiErrorBody & T) | null;
  if (!res.ok) throw new CoachApiError(res.status, data?.error ?? 'http_error', data?.message ?? 'Bir şeyler ters gitti. Tekrar dene.');
  return data as T;
}

/** Minimal fetch-on-mount hook. Loading is derived, not stored. */
export function useCoachQuery<T>(path: string | null) {
  const [version, setVersion] = useState(0);
  const key = path ? `${path}#${version}` : null;
  const [state, setState] = useState<{ key: string | null; data: T | null; error: CoachApiError | null }>({ key: null, data: null, error: null });
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!path || !key) return;
    const ctrl = new AbortController();
    coachApi<T>(path, { signal: ctrl.signal })
      .then((data) => setState({ key, data, error: null }))
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        const error = err instanceof CoachApiError ? err : new CoachApiError(0, 'unknown', 'Beklenmeyen bir hata oluştu.');
        setState((s) => ({ key, data: s.data, error }));
      });
    return () => ctrl.abort();
  }, [path, key]);

  return {
    data: state.data,
    error: state.key === key ? state.error : null,
    loading: !!key && state.key !== key,
    reload,
  };
}
