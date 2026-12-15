import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { Card, Skeleton } from '@/shared/components/ui/primitives';

export function Can({
  permission,
  fallback = null,
  children,
}: {
  permission: string;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const allowed = usePermission(permission);
  return allowed ? <>{children}</> : <>{fallback}</>;
}

export function RequirePermission({
  permission,
  children,
}: {
  permission: string;
  children: ReactNode;
}) {
  const { isLoading } = useAuth();
  const allowed = usePermission(permission);

  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Checking permissions">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (!allowed) {
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-ink">Access Restricted</h2>
        <p className="mt-1.5 text-sm text-ink-muted">
          Your role does not include access to this section. Contact an administrator if you need
          permission.
        </p>
      </Card>
    );
  }

  return <>{children}</>;
}
