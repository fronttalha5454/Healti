import { clsx } from 'clsx';
import type { ButtonHTMLAttributes, HTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  loading?: boolean;
}

export function Button({ variant = 'primary', size = 'md', fullWidth, loading, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        'touch-target inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none',
        size === 'sm' ? 'px-4 py-2 text-sm' : 'px-6 py-3 text-base',
        variant === 'primary' && 'bg-primary text-white shadow-lg shadow-primary/25',
        variant === 'secondary' && 'bg-surface-card text-text border border-border',
        variant === 'ghost' && 'text-text-secondary',
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'gradient';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export function Card({ variant = 'default', padding = 'md', className, ...rest }: CardProps) {
  return (
    <div
      className={clsx(
        'rounded-2xl',
        variant === 'gradient' ? 'gradient-card' : 'bg-surface-card border border-border-light',
        variant === 'elevated' && 'shadow-xl shadow-black/20',
        { 'p-0': padding === 'none', 'p-3': padding === 'sm', 'p-4': padding === 'md', 'p-6': padding === 'lg' },
        className,
      )}
      {...rest}
    />
  );
}

export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  return <img src="/logo.svg" alt="FitLive" width={size} height={size} className={className} />;
}
