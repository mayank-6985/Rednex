import type * as React from 'react';
import { cn } from '@/shared/lib/utils';

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border-subtle bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[box-shadow,border-color] duration-200 ease-out',
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'min-h-[44px] w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-subtle transition-[border-color,box-shadow,background-color] duration-150 ease-out focus:border-primary-accent focus:outline-none focus:ring-2 focus:ring-primary-border/60 disabled:bg-surface-subtle disabled:text-ink-subtle',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'min-h-[44px] w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2 text-sm text-ink transition-[border-color,box-shadow,background-color] duration-150 ease-out focus:border-primary-accent focus:outline-none focus:ring-2 focus:ring-primary-border/60 disabled:bg-surface-subtle disabled:text-ink-subtle',
        className,
      )}
      {...props}
    />
  );
}

export function Badge({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-slate-200/80', className)} />;
}
