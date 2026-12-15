import { useId } from 'react';
import { cn } from '@/shared/lib/utils';

interface BrandLogoMarkProps {
  className?: string;
  title?: string;
}

export function BrandLogoMark({ className, title }: BrandLogoMarkProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const gradientId = `rdx-teal-grad-${safeId}`;
  const clipId = `rdx-capsule-clip-${safeId}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      fill="none"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn('shrink-0 rounded-xl shadow-xs', className)}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="2"
          y1="0"
          x2="38"
          y2="40"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0d9488" />
          <stop offset="55%" stopColor="#0f766e" />
          <stop offset="100%" stopColor="#115e59" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x="8" y="13.5" width="24" height="13" rx="6.5" />
        </clipPath>
      </defs>
      <rect x="0" y="0" width="40" height="40" rx="10" fill={`url(#${gradientId})`} />
      <g transform="rotate(-45 20 20)">
        <g clipPath={`url(#${clipId})`}>
          <rect x="8" y="13.5" width="12" height="13" fill="#ffffff" />
          <rect x="20" y="13.5" width="12" height="13" fill="#ccfbf1" fillOpacity="0.22" />
        </g>
        <rect x="8" y="13.5" width="24" height="13" rx="6.5" stroke="#ffffff" strokeWidth="2" />
        <line x1="20" y1="13.5" x2="20" y2="26.5" stroke="#ffffff" strokeWidth="1.6" />
        <path
          d="M23.2 17.4H26.1"
          stroke="#ffffff"
          strokeOpacity="0.86"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

interface BrandLockupProps {
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  heading?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  sm: {
    mark: 'h-7 w-7 rounded-lg',
    title: 'text-sm font-bold tracking-tight text-ink',
    subtitle: 'text-[11px] font-medium text-ink-subtle',
    gap: 'gap-2',
  },
  md: {
    mark: 'h-9 w-9 rounded-xl',
    title: 'text-sm font-bold tracking-tight text-ink',
    subtitle: 'text-[11px] font-medium text-ink-subtle',
    gap: 'gap-2.5',
  },
  lg: {
    mark: 'h-11 w-11 rounded-2xl',
    title: 'text-xl font-bold tracking-tight text-ink',
    subtitle: 'text-xs font-medium text-ink-subtle',
    gap: 'gap-3',
  },
} as const;

export function BrandLockup({
  subtitle,
  size = 'md',
  heading = false,
  className,
}: BrandLockupProps) {
  const styles = SIZE_STYLES[size];
  return (
    <div className={cn('flex items-center', styles.gap, className)}>
      <BrandLogoMark className={styles.mark} />
      <div className="leading-tight">
        {heading ? (
          <h1 className={styles.title}>Rednex Pharma</h1>
        ) : (
          <p className={styles.title}>Rednex Pharma</p>
        )}
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
    </div>
  );
}
