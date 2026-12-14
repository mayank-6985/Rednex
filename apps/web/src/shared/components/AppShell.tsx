import { PERMISSIONS } from '@rednex/contracts';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  Activity,
  GitBranch,
  History,
  LayoutGrid,
  LogOut,
  Menu,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { useStages } from '@/features/workflow/hooks/useStages';
import { cn, STAGE_COLOR_STYLES } from '@/shared/lib/utils';

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-xs">
        <Activity className="h-5 w-5 stroke-[2.25]" aria-hidden="true" />
      </div>
      <div className="leading-tight">
        <p className="text-sm font-bold tracking-tight text-ink">Rednex Pharma</p>
        <p className="text-[11px] font-medium text-ink-subtle">Operations Control</p>
      </div>
    </div>
  );
}

interface SidebarContentProps {
  onNavigate?: () => void;
  showClose?: boolean;
}

const SidebarContent = memo(function SidebarContent({
  onNavigate,
  showClose = false,
}: SidebarContentProps) {
  const { user, can, logoutMutation } = useAuth();
  const location = useLocation();
  const canReadDashboard = usePermission(PERMISSIONS.DASHBOARD_READ);
  const canManageWorkflow = usePermission(PERMISSIONS.WORKFLOW_MANAGE);
  const canReadWorkflow = usePermission(PERMISSIONS.WORKFLOW_READ);
  const canReadUsers = usePermission(PERMISSIONS.USERS_READ);
  const canReadAudit = usePermission(PERMISSIONS.AUDIT_READ);
  const canReadOrders = usePermission(PERMISSIONS.ORDERS_READ);

  const stagesQuery = useStages(
    Boolean(user) && (canReadDashboard || canReadOrders || canReadWorkflow),
  );

  const visibleStepGroups = useMemo(() => {
    return stagesQuery.stepGroups
      .map((group) => ({
        ...group,
        stages: group.stages.filter(
          (stage) =>
            stage.showInSidebar && (can(stage.requiredPermission) || can(PERMISSIONS.ORDERS_READ)),
        ),
      }))
      .filter((group) => group.stages.length > 0);
  }, [stagesQuery.stepGroups, can]);

  const initials = useMemo(() => {
    if (!user?.name) return 'RX';
    return user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }, [user?.name]);

  const currentStageParam = useMemo(() => {
    if (location.pathname !== '/orders') return null;
    return new URLSearchParams(location.search).get('stage');
  }, [location.pathname, location.search]);

  const handleLogout = useCallback(() => {
    logoutMutation.mutate();
  }, [logoutMutation]);

  return (
    <div className="flex h-full flex-col border-r border-border-subtle bg-surface">
      <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
        <BrandMark />
        {showClose && (
          <DialogPrimitive.Close
            aria-label="Close navigation menu"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {canReadDashboard && (
          <nav aria-label="Overview" className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
              Overview
            </p>
            <NavLink
              to="/"
              end
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                )
              }
            >
              <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Dashboard</span>
            </NavLink>
          </nav>
        )}

        {visibleStepGroups.length > 0 && (
          <nav aria-label="Order Process" className="space-y-1.5">
            <div className="flex items-center justify-between px-3 pb-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                Order Process
              </p>
              <span className="text-[10px] font-medium text-ink-subtle">Live sequence</span>
            </div>

            {visibleStepGroups.map((group) => {
              const isPaired = group.isParallel && group.stages.length > 1;
              if (isPaired) {
                return (
                  <div
                    key={group.parallelGroupId ?? `step-${group.stepNumber}`}
                    className="rounded-xl border border-dashed border-primary-border bg-primary-soft/50 p-1.5 space-y-1"
                  >
                    <div className="flex items-center gap-1.5 px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                      <GitBranch className="h-3 w-3" aria-hidden="true" />
                      <span>Step {group.stepNumber} Parallel</span>
                    </div>
                    {group.stages.map((stage) => {
                      const isActive = currentStageParam === stage.key;
                      const dotClass = STAGE_COLOR_STYLES[stage.colorToken].dot;
                      return (
                        <NavLink
                          key={stage.id}
                          to={stage.sidebarPath}
                          onClick={onNavigate}
                          className={cn(
                            'flex min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-surface text-primary shadow-2xs ring-1 ring-primary-border'
                              : 'text-ink-muted hover:bg-surface/80 hover:text-ink',
                          )}
                        >
                          <span className="font-mono text-xs font-semibold text-primary font-tabular">
                            {group.stepNumber}
                          </span>{' '}
                          <span
                            className={cn('h-2 w-2 rounded-full shrink-0', dotClass)}
                            aria-hidden="true"
                          />
                          <span className="truncate">{stage.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                );
              }

              const stage = group.stages[0]!;
              const isActive = currentStageParam === stage.key;
              const dotClass = STAGE_COLOR_STYLES[stage.colorToken].dot;
              return (
                <NavLink
                  key={stage.id}
                  to={stage.sidebarPath}
                  onClick={onNavigate}
                  className={cn(
                    'flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )}
                >
                  <span className="font-mono text-xs font-semibold text-ink-subtle font-tabular w-4 text-center">
                    {stage.sequence}
                  </span>{' '}
                  <span
                    className={cn('h-2 w-2 rounded-full shrink-0', dotClass)}
                    aria-hidden="true"
                  />
                  <span className="truncate">{stage.label}</span>
                </NavLink>
              );
            })}
          </nav>
        )}

        {(canReadWorkflow || canManageWorkflow || canReadUsers || canReadAudit) && (
          <nav aria-label="Administration" className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
              Administration
            </p>
            {(canReadWorkflow || canManageWorkflow) && (
              <NavLink
                to="/workflow"
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <Workflow className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Process Workflow</span>
              </NavLink>
            )}
            {canReadUsers && (
              <NavLink
                to="/users"
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Users &amp; Roles</span>
              </NavLink>
            )}
            {canReadAudit && (
              <NavLink
                to="/audit"
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <History className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Audit Trail</span>
              </NavLink>
            )}
          </nav>
        )}
      </div>

      <div className="border-t border-border-subtle p-3 space-y-2">
        <div className="flex items-center gap-3 rounded-xl bg-surface-subtle px-3 py-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary ring-1 ring-primary-border">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{user?.name ?? 'Signed out'}</p>
            <p className="truncate text-xs text-ink-subtle">{user?.roleName ?? ''}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={logoutMutation.isPending}
          className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
});

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleClose = useCallback(() => setMobileOpen(false), []);

  return (
    <div className="flex min-h-screen bg-canvas">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
        <SidebarContent />
      </aside>

      <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[2px] lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] focus:outline-none lg:hidden">
            <DialogPrimitive.Title className="sr-only">Main Navigation</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Navigate between dashboard, dynamic order process stages, and administration.
            </DialogPrimitive.Description>
            <SidebarContent showClose onNavigate={handleClose} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border-subtle bg-surface/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink hover:bg-surface-subtle cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold tracking-tight text-ink">Rednex Pharma</span>
          <div className="h-9 w-9" aria-hidden="true" />
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
