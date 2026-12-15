import { type StageColorToken } from '@rednex/contracts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { ApiError } from '@/shared/api/apiClient';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const normalized = iso.includes('T') ? iso : `${iso}T00:00:00Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function mapErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const STAGE_COLOR_STYLES: Record<
  StageColorToken,
  { accentBar: string; softBg: string; badge: string; dot: string }
> = {
  teal: {
    accentBar: 'bg-teal-600',
    softBg: 'bg-teal-50/70',
    badge: 'bg-teal-50 text-teal-800 border-teal-200',
    dot: 'bg-teal-600',
  },
  indigo: {
    accentBar: 'bg-indigo-600',
    softBg: 'bg-indigo-50/70',
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dot: 'bg-indigo-600',
  },
  sky: {
    accentBar: 'bg-sky-600',
    softBg: 'bg-sky-50/70',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-600',
  },
  amber: {
    accentBar: 'bg-amber-500',
    softBg: 'bg-amber-50/70',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  violet: {
    accentBar: 'bg-violet-600',
    softBg: 'bg-violet-50/70',
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
    dot: 'bg-violet-600',
  },
  emerald: {
    accentBar: 'bg-emerald-600',
    softBg: 'bg-emerald-50/70',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  slate: {
    accentBar: 'bg-slate-500',
    softBg: 'bg-slate-50',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-500',
  },
  rose: {
    accentBar: 'bg-rose-500',
    softBg: 'bg-rose-50/70',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
  },
  cyan: {
    accentBar: 'bg-cyan-600',
    softBg: 'bg-cyan-50/70',
    badge: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    dot: 'bg-cyan-600',
  },
  orange: {
    accentBar: 'bg-orange-500',
    softBg: 'bg-orange-50/70',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    dot: 'bg-orange-500',
  },
};

export const BADGE_TONE_STYLES = {
  primary: 'bg-teal-50 text-teal-800 border-teal-200',
  info: 'bg-blue-50 text-blue-800 border-blue-200',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-800 border-red-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
} as const;
