import { cn } from '@/shared/lib/utils';

interface BrandLogoMarkProps {
  className?: string;
  title?: string;
}

export function BrandLogoMark({ className, title }: BrandLogoMarkProps) {
  return (
    <img
      src="/sanolet-mark.svg"
      alt={title ?? ''}
      aria-hidden={title ? undefined : true}
      className={cn('shrink-0 object-contain select-none', className)}
    />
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
    logo: 'h-9 w-9',
    subtitle: 'text-[11px] font-medium text-ink-subtle',
    gap: 'gap-2.5',
  },
  md: {
    logo: 'h-11 w-11',
    subtitle: 'text-[11px] font-medium text-ink-subtle',
    gap: 'gap-3',
  },
  lg: {
    logo: 'h-16 w-16',
    subtitle: 'text-xs font-medium text-ink-subtle',
    gap: 'gap-3.5',
  },
} as const;

export function BrandLockup({
  subtitle,
  size = 'md',
  heading = false,
  className,
}: BrandLockupProps) {
  const styles = SIZE_STYLES[size];
  const logoImg = (
    <img
      src="/sanolet-logo.svg"
      alt="Sanolet"
      className={cn('shrink-0 object-contain select-none', styles.logo)}
    />
  );

  return (
    <div className={cn('flex items-center', styles.gap, className)}>
      {heading ? (
        <h1 className="shrink-0 leading-none">{logoImg}</h1>
      ) : (
        <div className="shrink-0 leading-none">{logoImg}</div>
      )}
      {subtitle && (
        <div className="min-w-0 leading-tight">
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
      )}
    </div>
  );
}
