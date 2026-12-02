import { clsx } from 'clsx';
import type { ReactNode } from 'react';

export type Tone = 'ok' | 'warn' | 'danger' | 'neutral' | 'ink';

const tones: Record<Tone, string> = {
  ok: 'bg-moss-soft text-moss',
  warn: 'bg-amber-soft text-amber',
  danger: 'bg-margin-soft text-margin',
  neutral: 'bg-desk text-muted',
  ink: 'bg-ink-soft text-ink',
};

export function StatusPill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-medium whitespace-nowrap', tones[tone], className)}>
      {children}
    </span>
  );
}
