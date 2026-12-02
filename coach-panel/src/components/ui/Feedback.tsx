import type { ReactNode } from 'react';
import { Button } from './Button';

export function Spinner({ label = 'Yükleniyor' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-10 text-muted">
      <span className="size-4 animate-spin rounded-full border-2 border-ink border-t-transparent" aria-hidden />
      <span>{label}…</span>
    </div>
  );
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.';
  return (
    <div role="alert" className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-margin/30 bg-margin-soft px-4 py-3 text-margin">
      <span>{message}</span>
      {onRetry ? (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Tekrar dene
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-[var(--radius-sheet)] border border-dashed border-line bg-paper/60 px-6 py-8">
      <h3>{title}</h3>
      {children ? <div className="max-w-prose text-muted">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
