import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { cn } from '@/shared/lib/utils';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  variant: ToastVariant;
  message: string;
  title?: string;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: number;
}

export interface ToastApi {
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

interface ToastContextValue {
  toast: ToastApi;
  showToast: (input: ToastInput) => void;
  dismissToast: () => void;
}

const DEFAULT_DURATION_MS = 4500;

const NOOP = () => undefined;
const DEFAULT_CONTEXT: ToastContextValue = {
  toast: { success: NOOP, error: NOOP, warning: NOOP, info: NOOP },
  showToast: NOOP,
  dismissToast: NOOP,
};

const ToastContext = createContext<ToastContextValue>(DEFAULT_CONTEXT);

const VARIANT_STYLES: Record<
  ToastVariant,
  { card: string; iconWrap: string; text: string; defaultTitle: string }
> = {
  success: {
    card: 'border-primary-border bg-surface text-ink shadow-lg',
    iconWrap: 'bg-primary-soft text-primary',
    text: 'text-ink',
    defaultTitle: 'Success',
  },
  info: {
    card: 'border-info-border bg-surface text-ink shadow-lg',
    iconWrap: 'bg-info-soft text-info',
    text: 'text-ink',
    defaultTitle: 'Notice',
  },
  warning: {
    card: 'border-warning-border bg-warning-soft text-ink shadow-lg',
    iconWrap: 'bg-surface/80 text-warning',
    text: 'text-ink',
    defaultTitle: 'Attention',
  },
  error: {
    card: 'border-danger-border bg-danger-soft text-danger shadow-lg',
    iconWrap: 'bg-surface/80 text-danger',
    text: 'text-danger',
    defaultTitle: 'Action failed',
  },
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'success') return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
  if (variant === 'error') return <AlertCircle className="h-4 w-4" aria-hidden="true" />;
  if (variant === 'warning') return <AlertTriangle className="h-4 w-4" aria-hidden="true" />;
  return <Info className="h-4 w-4" aria-hidden="true" />;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ToastItem | null>(null);
  const timerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearTimer();
    setActive(null);
  }, [clearTimer]);

  const showToast = useCallback(
    (input: ToastInput) => {
      clearTimer();
      seqRef.current += 1;
      const next: ToastItem = { ...input, id: seqRef.current };
      setActive(next);
      const duration = input.durationMs ?? DEFAULT_DURATION_MS;
      if (duration > 0 && typeof window !== 'undefined') {
        timerRef.current = window.setTimeout(() => {
          setActive((prev) => (prev?.id === next.id ? null : prev));
          timerRef.current = null;
        }, duration);
      }
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  // Memoize toast methods and context value so hook consumers keep stable handlers across renders.
  const toast = useMemo<ToastApi>(
    () => ({
      success: (message, title) => showToast({ variant: 'success', message, title }),
      error: (message, title) => showToast({ variant: 'error', message, title }),
      warning: (message, title) => showToast({ variant: 'warning', message, title }),
      info: (message, title) => showToast({ variant: 'info', message, title }),
    }),
    [showToast],
  );

  const value = useMemo<ToastContextValue>(
    () => ({ toast, showToast, dismissToast }),
    [toast, showToast, dismissToast],
  );

  const style = active ? VARIANT_STYLES[active.variant] : null;
  const isAssertive = active?.variant === 'error' || active?.variant === 'warning';

  return (
    <ToastContext.Provider value={value}>
      {children}
      {active && style && (
        <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-end sm:inset-x-auto sm:top-5 sm:right-5 sm:bottom-auto sm:w-96">
          <div
            key={active.id}
            role={isAssertive ? 'alert' : 'status'}
            aria-live={isAssertive ? 'assertive' : 'polite'}
            aria-atomic="true"
            data-testid={`app-toast-${active.variant}`}
            className={cn(
              'pointer-events-auto flex w-full items-start gap-3 rounded-2xl border px-4 py-3.5 animate-[snl-enter_200ms_ease-out]',
              style.card,
            )}
          >
            <span
              className={cn(
                'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl',
                style.iconWrap,
              )}
            >
              <ToastIcon variant={active.variant} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                {active.title ?? style.defaultTitle}
              </p>
              <p className={cn('mt-0.5 text-sm font-medium leading-snug break-words', style.text)}>
                {active.message}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
