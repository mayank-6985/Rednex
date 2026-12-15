import { PERMISSIONS } from '@rednex/contracts';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  Activity,
  Boxes,
  ClipboardList,
  GitBranch,
  History,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { useStageOverdueMap } from '@/features/dashboard/hooks/useDashboardSummary';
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
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

const SidebarContent = memo(function SidebarContent({
  onNavigate,
  showClose = false,
  collapsed = false,
  onToggleCollapse,
}: SidebarContentProps) {
  const { user, can, logoutMutation } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const stageOverdueMap = useStageOverdueMap();
  const canReadDashboard = usePermission(PERMISSIONS.DASHBOARD_READ);
  const canManageWorkflow = usePermission(PERMISSIONS.WORKFLOW_MANAGE);
  const canReadWorkflow = usePermission(PERMISSIONS.WORKFLOW_READ);
  const canReadUsers = usePermission(PERMISSIONS.USERS_READ);
  const canReadAudit = usePermission(PERMISSIONS.AUDIT_READ);
  const canReadOrders = usePermission(PERMISSIONS.ORDERS_READ);
  const canCreateOrders = usePermission(PERMISSIONS.ORDERS_CREATE);
  const canReadProductMaster = usePermission(PERMISSIONS.PRODUCT_MASTER_READ);
  const canManageProductMaster = usePermission(PERMISSIONS.PRODUCT_MASTER_MANAGE);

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
      <div
        className={cn(
          'flex items-center border-b border-border-subtle py-4 transition-[padding] duration-300',
          collapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        {!collapsed && <BrandMark />}
        {showClose ? (
          <DialogPrimitive.Close
            aria-label="Close navigation menu"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink-muted transition-all duration-150 ease-out hover:bg-surface-subtle hover:text-ink active:scale-95 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        ) : (
          onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-ink-muted transition-all duration-150 ease-out hover:bg-surface-subtle hover:text-ink active:scale-95 cursor-pointer"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          )
        )}
      </div>

      <div
        className={cn(
          'rdx-scroll flex-1 overflow-y-auto py-4 space-y-6 transition-[padding] duration-300',
          collapsed ? 'px-2' : 'px-3',
        )}
      >
        {(canReadDashboard || canReadOrders || canCreateOrders || visibleStepGroups.length > 0) && (
          <nav aria-label="Overview" className="space-y-1">
            <p
              className={cn(
                'px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle',
                collapsed && 'lg:sr-only',
              )}
            >
              Overview
            </p>
            {canReadDashboard && (
              <NavLink
                to="/"
                end
                onClick={onNavigate}
                title={collapsed ? 'Dashboard' : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                    collapsed && 'lg:justify-center lg:px-0',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={cn(collapsed && 'lg:sr-only')}>Dashboard</span>
              </NavLink>
            )}
            {(canReadOrders || visibleStepGroups.length > 0) && (
              <NavLink
                to="/orders"
                end
                onClick={onNavigate}
                title={collapsed ? 'Sales Orders' : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                    collapsed && 'lg:justify-center lg:px-0',
                    isActive && !currentStageParam
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={cn(collapsed && 'lg:sr-only')}>Sales Orders</span>
              </NavLink>
            )}
            {canCreateOrders && (
              <NavLink
                to="/orders/new"
                onClick={onNavigate}
                title={collapsed ? 'New Order' : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                    collapsed && 'lg:justify-center lg:px-0',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={cn(collapsed && 'lg:sr-only')}>New Order</span>
              </NavLink>
            )}
          </nav>
        )}

        {visibleStepGroups.length > 0 && (
          <nav aria-label="Order Process" className="space-y-1.5">
            <div
              className={cn(
                'flex items-center justify-between px-3 pb-1',
                collapsed && 'lg:sr-only',
              )}
            >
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
                    className={cn(
                      'rounded-xl border border-dashed border-primary-border bg-primary-soft/50 space-y-1 transition-all duration-200',
                      collapsed ? 'p-1' : 'p-1.5',
                    )}
                  >
                    <div
                      className={cn(
                        'flex items-center gap-1.5 px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary',
                        collapsed && 'lg:sr-only',
                      )}
                    >
                      <GitBranch className="h-3 w-3" aria-hidden="true" />
                      <span>Step {group.stepNumber} Parallel</span>
                    </div>
                    {group.stages.map((stage) => {
                      const isActive = currentStageParam === stage.key;
                      const dotClass = STAGE_COLOR_STYLES[stage.colorToken].dot;
                      const overdueCount = stageOverdueMap.get(stage.key)?.overdueCount ?? 0;
                      const showOverduePill =
                        !collapsed &&
                        !stage.isTerminal &&
                        overdueCount > 0 &&
                        (can('*') || can(stage.requiredPermission));
                      return (
                        <div key={stage.id} className="flex items-center gap-1">
                          <NavLink
                            to={stage.sidebarPath}
                            onClick={onNavigate}
                            title={collapsed ? `${group.stepNumber}. ${stage.label}` : undefined}
                            className={cn(
                              'flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                              collapsed && 'lg:justify-center lg:gap-1 lg:px-1',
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
                            <span className={cn('truncate', collapsed && 'lg:sr-only')}>
                              {stage.label}
                            </span>
                          </NavLink>
                          {showOverduePill && (
                            <button
                              type="button"
                              onClick={() => {
                                onNavigate?.();
                                void navigate(`${stage.sidebarPath}&sla=overdue`);
                              }}
                              aria-label={`${stage.label}: ${overdueCount} overdue`}
                              title={`${overdueCount} overdue in ${stage.label}`}
                              className="inline-flex min-h-[44px] shrink-0 items-center justify-center px-1 cursor-pointer"
                            >
                              <span className="rounded-full border border-danger-border bg-danger-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-danger font-tabular">
                                {overdueCount}
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              }

              const stage = group.stages[0]!;
              const isActive = currentStageParam === stage.key;
              const dotClass = STAGE_COLOR_STYLES[stage.colorToken].dot;
              const overdueCount = stageOverdueMap.get(stage.key)?.overdueCount ?? 0;
              const showOverduePill =
                !collapsed &&
                !stage.isTerminal &&
                overdueCount > 0 &&
                (can('*') || can(stage.requiredPermission));
              return (
                <div key={stage.id} className="flex items-center gap-1">
                  <NavLink
                    to={stage.sidebarPath}
                    onClick={onNavigate}
                    title={collapsed ? `${stage.sequence}. ${stage.label}` : undefined}
                    className={cn(
                      'flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                      collapsed && 'lg:justify-center lg:gap-1.5 lg:px-1',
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
                    <span className={cn('truncate', collapsed && 'lg:sr-only')}>{stage.label}</span>
                  </NavLink>
                  {showOverduePill && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate?.();
                        void navigate(`${stage.sidebarPath}&sla=overdue`);
                      }}
                      aria-label={`${stage.label}: ${overdueCount} overdue`}
                      title={`${overdueCount} overdue in ${stage.label}`}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center px-1 cursor-pointer"
                    >
                      <span className="rounded-full border border-danger-border bg-danger-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-danger font-tabular">
                        {overdueCount}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </nav>
        )}

        {(canReadProductMaster || canManageProductMaster) && (
          <nav aria-label="Masters" className="space-y-1">
            <p
              className={cn(
                'px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle',
                collapsed && 'lg:sr-only',
              )}
            >
              Masters
            </p>
            <NavLink
              to="/product-master"
              onClick={onNavigate}
              title={collapsed ? 'Product Master' : undefined}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                  collapsed && 'lg:justify-center lg:px-0',
                  isActive
                    ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                    : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                )
              }
            >
              <Boxes className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={cn(collapsed && 'lg:sr-only')}>Product Master</span>
            </NavLink>
          </nav>
        )}

        {(canReadWorkflow || canManageWorkflow || canReadUsers || canReadAudit) && (
          <nav aria-label="Administration" className="space-y-1">
            <p
              className={cn(
                'px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle',
                collapsed && 'lg:sr-only',
              )}
            >
              Administration
            </p>
            {(canReadWorkflow || canManageWorkflow) && (
              <NavLink
                to="/workflow"
                onClick={onNavigate}
                title={collapsed ? 'Process Workflow' : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                    collapsed && 'lg:justify-center lg:px-0',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <Workflow className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={cn(collapsed && 'lg:sr-only')}>Process Workflow</span>
              </NavLink>
            )}
            {canReadUsers && (
              <NavLink
                to="/users"
                onClick={onNavigate}
                title={collapsed ? 'Users & Roles' : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                    collapsed && 'lg:justify-center lg:px-0',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={cn(collapsed && 'lg:sr-only')}>Users &amp; Roles</span>
              </NavLink>
            )}
            {canReadAudit && (
              <NavLink
                to="/audit"
                onClick={onNavigate}
                title={collapsed ? 'Audit Trail' : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200 ease-out active:scale-[0.985]',
                    collapsed && 'lg:justify-center lg:px-0',
                    isActive
                      ? 'bg-primary-soft text-primary ring-1 ring-inset ring-primary-border'
                      : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                  )
                }
              >
                <History className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={cn(collapsed && 'lg:sr-only')}>Audit Trail</span>
              </NavLink>
            )}
          </nav>
        )}
      </div>

      <div className={cn('border-t border-border-subtle space-y-2', collapsed ? 'p-2' : 'p-3')}>
        <div
          className={cn(
            'flex items-center rounded-xl bg-surface-subtle py-2.5',
            collapsed ? 'justify-center px-1' : 'gap-3 px-3',
          )}
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary ring-1 ring-primary-border">
            {initials}
          </div>
          <div className={cn('min-w-0 flex-1', collapsed && 'lg:sr-only')}>
            <p className="truncate text-sm font-semibold text-ink">{user?.name ?? 'Signed out'}</p>
            <p className="truncate text-xs text-ink-subtle">{user?.roleName ?? ''}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={logoutMutation.isPending}
          title={collapsed ? 'Sign out' : undefined}
          className={cn(
            'flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-ink-muted transition-all duration-150 ease-out hover:bg-danger-soft hover:text-danger active:scale-[0.985] cursor-pointer',
            collapsed && 'lg:justify-center lg:px-0',
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className={cn(collapsed && 'lg:sr-only')}>Sign out</span>
        </button>
      </div>
    </div>
  );
});

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const location = useLocation();

  const handleClose = useCallback(() => setMobileOpen(false), []);
  const handleToggleDesktop = useCallback(() => setDesktopCollapsed((v) => !v), []);

  // Scroll smoothly to top when switching routes outside jsdom test environments.
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      !navigator.userAgent.includes('jsdom') &&
      typeof window.scrollTo === 'function'
    ) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen bg-canvas">
      <aside
        className={cn(
          'hidden lg:fixed lg:inset-y-0 lg:flex lg:flex-col lg:transition-[width] lg:duration-300 lg:ease-[cubic-bezier(0.22,1,0.36,1)]',
          desktopCollapsed ? 'lg:w-[76px]' : 'lg:w-64',
        )}
      >
        <SidebarContent collapsed={desktopCollapsed} onToggleCollapse={handleToggleDesktop} />
      </aside>

      <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[2px] lg:hidden data-[state=open]:animate-[rdx-fade-in_220ms_ease-out] data-[state=closed]:animate-[rdx-fade-out_180ms_ease-in]" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] focus:outline-none lg:hidden will-change-transform data-[state=open]:animate-[rdx-drawer-in_260ms_cubic-bezier(0.22,1,0.36,1)] data-[state=closed]:animate-[rdx-drawer-out_200ms_ease-in]">
            <DialogPrimitive.Title className="sr-only">Main Navigation</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Navigate between dashboard, dynamic order process stages, and administration.
            </DialogPrimitive.Description>
            <SidebarContent showClose onNavigate={handleClose} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col lg:transition-[padding] lg:duration-300 lg:ease-[cubic-bezier(0.22,1,0.36,1)]',
          desktopCollapsed ? 'lg:pl-[76px]' : 'lg:pl-64',
        )}
      >
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border-subtle bg-surface/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink transition-all duration-150 ease-out hover:bg-surface-subtle active:scale-95 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold tracking-tight text-ink">Rednex Pharma</span>
          <div className="h-9 w-9" aria-hidden="true" />
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <div key={location.pathname} className="animate-[rdx-enter_200ms_ease-out]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
