import {
  getProcessReadPermission,
  getProcessUpdatePermission,
  PERMISSIONS,
  type RecentOrderDto,
} from '@sanolet/contracts';
import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Clock,
  GitBranch,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import { memo, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useDashboardSummary } from '../hooks/useDashboardSummary';
import { Button } from '@/shared/components/ui/Button';
import { Badge, Card, Input, Select, Skeleton } from '@/shared/components/ui/primitives';
import {
  BADGE_TONE_STYLES,
  cn,
  formatDate,
  mapErrorMessage,
  STAGE_COLOR_STYLES,
} from '@/shared/lib/utils';

const OrderTableRow = memo(function OrderTableRow({ order }: { order: RecentOrderDto }) {
  return (
    <tr
      className={cn(
        'border-b border-border-subtle last:border-b-0 transition-colors',
        order.status === 'CANCELLED' ? 'bg-danger-soft/35' : 'hover:bg-surface-subtle/80',
      )}
    >
      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-ink font-tabular whitespace-nowrap">
        {order.orderNo}
      </td>
      <td className="px-5 py-3.5 text-sm font-medium text-ink whitespace-nowrap">{order.party}</td>
      <td className="px-5 py-3.5 text-sm text-ink-muted max-w-xs truncate" title={order.brand}>
        {order.brand}
      </td>
      <td className="px-5 py-3.5 font-mono text-xs text-ink-muted font-tabular whitespace-nowrap">
        {formatDate(order.orderDate)}
      </td>
      <td className="px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {order.badges.map((badge) => (
            <Badge key={badge.label} className={BADGE_TONE_STYLES[badge.tone]}>
              {badge.label}
            </Badge>
          ))}
          {order.slaLabel && order.status === 'ACTIVE' && (
            <Badge
              className={
                BADGE_TONE_STYLES[
                  order.slaState === 'overdue'
                    ? 'danger'
                    : order.slaState === 'due_soon'
                      ? 'warning'
                      : 'neutral'
                ]
              }
            >
              {order.slaLabel}
            </Badge>
          )}
        </div>
      </td>
    </tr>
  );
});

const OrderMobileCard = memo(function OrderMobileCard({ order }: { order: RecentOrderDto }) {
  return (
    <article
      className={cn(
        'p-4 space-y-2 border-b border-border-subtle last:border-b-0',
        order.status === 'CANCELLED' && 'bg-danger-soft/35',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-ink font-tabular">
          {order.orderNo}
        </span>
        <span className="font-mono text-xs text-ink-subtle font-tabular">
          {formatDate(order.orderDate)}
        </span>
      </div>
      <p className="text-sm font-medium text-ink">{order.party}</p>
      <p className="text-xs text-ink-muted line-clamp-2">{order.brand}</p>
      <div className="flex flex-wrap gap-1.5 pt-1">
        {order.badges.map((badge) => (
          <Badge key={badge.label} className={BADGE_TONE_STYLES[badge.tone]}>
            {badge.label}
          </Badge>
        ))}
        {order.slaLabel && order.status === 'ACTIVE' && (
          <Badge
            className={
              BADGE_TONE_STYLES[
                order.slaState === 'overdue'
                  ? 'danger'
                  : order.slaState === 'due_soon'
                    ? 'warning'
                    : 'neutral'
              ]
            }
          >
            {order.slaLabel}
          </Badge>
        )}
      </div>
    </article>
  );
});

export function DashboardPage() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const {
    authLoading,
    canReadDashboard,
    data,
    isLoading,
    isError,
    error,
    refetch,
    plantLocked,
    effectivePlant,
    setPlant,
    activeStage,
    searchInput,
    setSearchInput,
    clearFilters,
    pipelineSteps,
  } = useDashboardSummary();

  // Memoize table column definitions so TanStack Table preserves stable headers across renders.
  const columns = useMemo<ColumnDef<RecentOrderDto>[]>(
    () => [
      { accessorKey: 'orderNo', header: 'Order No' },
      { accessorKey: 'party', header: 'Party' },
      { accessorKey: 'brand', header: 'Brand' },
      { accessorKey: 'orderDate', header: 'Order Date' },
      { accessorKey: 'badges', header: 'Status' },
    ],
    [],
  );

  const recentOrders = data?.recentOrders ?? [];
  const table = useReactTable({
    data: recentOrders,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });

  // Memoize KPI view-model derived from backend summary metrics.
  const kpiCards = useMemo(
    () => [
      {
        label: 'Total Orders',
        value: data?.kpis.total ?? 0,
        icon: Layers,
        iconClass: 'bg-primary-soft text-primary',
      },
      {
        label: 'Active',
        value: data?.kpis.active ?? 0,
        icon: Activity,
        iconClass: 'bg-info-soft text-info',
      },
      {
        label: 'Dispatched',
        value: data?.kpis.dispatched ?? 0,
        icon: Truck,
        iconClass: 'bg-success-soft text-success',
      },
      {
        label: 'Cancelled',
        value: data?.kpis.cancelled ?? 0,
        icon: XCircle,
        iconClass: 'bg-danger-soft text-danger',
      },
      {
        label: 'Delayed / Overdue',
        value: data?.kpis.overdue ?? 0,
        icon: Clock,
        iconClass:
          (data?.kpis.overdue ?? 0) > 0
            ? 'bg-danger-soft text-danger'
            : 'bg-warning-soft text-warning',
        subLabel: `${data?.kpis.dueSoon ?? 0} due within 2 days`,
      },
    ],
    [data?.kpis],
  );

  // Filter deadline alerts so users only see SLA alerts for stages they operate (or Admin sees all).
  const attentionStages = useMemo(() => {
    const counts = data?.pipelineCounts ?? [];
    return counts.filter(
      (stage) =>
        !stage.isTerminal &&
        (stage.overdueCount > 0 || stage.dueSoonCount > 0) &&
        (can('*') ||
          can(PERMISSIONS.WORKFLOW_MANAGE) ||
          can(getProcessReadPermission(stage.key)) ||
          can(getProcessUpdatePermission(stage.key))),
    );
  }, [data?.pipelineCounts, can]);

  if (authLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
        <Skeleton className="h-9 w-56" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <Skeleton key={idx} className="h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!canReadDashboard) {
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Requires the <span className="font-mono text-xs">{PERMISSIONS.DASHBOARD_READ}</span>{' '}
          permission to view order pipeline metrics.
        </p>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card role="alert" className="border-danger-border bg-danger-soft p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div>
              <h1 className="text-base font-semibold text-ink">Unable to load dashboard</h1>
              <p className="text-sm text-ink-muted">{mapErrorMessage(error)}</p>
            </div>
          </div>
          <Button variant="danger" size="sm" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Dashboard</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Live order tracking across your configured manufacturing processes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label
            htmlFor="dashboard-plant-select"
            className="text-xs font-semibold uppercase tracking-wider text-ink-subtle"
          >
            Plant
          </label>
          <Select
            id="dashboard-plant-select"
            value={effectivePlant}
            disabled={plantLocked}
            onChange={(e) => setPlant(e.target.value as 'All' | 'Beta' | 'General')}
            className="w-40"
          >
            <option value="All">All Plants</option>
            <option value="Beta">Beta Plant</option>
            <option value="General">General Plant</option>
          </Select>
        </div>
      </div>

      {/* KPI Metrics */}
      <section aria-label="Order summary metrics" className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  {card.label}
                </p>
                <div
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-xl',
                    card.iconClass,
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              {isLoading ? (
                <Skeleton className="mt-4 h-9 w-16" />
              ) : (
                <>
                  <p className="mt-3 font-mono text-3xl font-bold tracking-tight text-ink font-tabular">
                    {card.value}
                  </p>
                  {'subLabel' in card && card.subLabel && (
                    <p className="mt-1 text-[11px] font-medium text-warning">{card.subLabel}</p>
                  )}
                </>
              )}
            </Card>
          );
        })}
      </section>

      {!isLoading && attentionStages.length > 0 && (
        <section aria-label="Process deadlines needing attention">
          <Card className="border-warning-border bg-warning-soft/35 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-ink">
                  Process deadlines needing attention
                </h2>
              </div>
              <span className="text-xs text-ink-subtle">
                Overdue &amp; upcoming 2-day warnings for your stages
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {attentionStages.map((stage) => (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() =>
                    void navigate(
                      `${stage.sidebarPath}&sla=${stage.overdueCount > 0 ? 'overdue' : 'due_soon'}`,
                    )
                  }
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-left transition-all duration-150 hover:border-warning-border hover:shadow-xs cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{stage.label}</p>
                    <p className="text-xs text-ink-subtle font-tabular">
                      Pending {stage.pendingCount}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {stage.overdueCount > 0 && (
                      <Badge className={BADGE_TONE_STYLES.danger}>
                        {stage.overdueCount} overdue
                      </Badge>
                    )}
                    {stage.dueSoonCount > 0 && (
                      <Badge className={BADGE_TONE_STYLES.warning}>
                        {stage.dueSoonCount} due soon
                      </Badge>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </section>
      )}

      {/* Dynamic Pipeline Section */}
      <section aria-label="Order pipeline stages">
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">Process Pipeline</h2>
              <p className="text-xs text-ink-subtle">
                Synced directly with your active stage sequence. Click any stage to filter orders.
              </p>
            </div>
            {(can(PERMISSIONS.WORKFLOW_READ) || can(PERMISSIONS.WORKFLOW_MANAGE)) && (
              <Link
                to="/workflow"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-primary transition-all duration-150 ease-out hover:bg-primary-soft active:scale-[0.97]"
              >
                Manage processes <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <Skeleton key={i} className="h-24 rounded-xl" />
              ))}
            </div>
          ) : pipelineSteps.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-subtle px-4 py-8 text-center space-y-2">
              <p className="text-sm font-medium text-ink">No active processes configured yet.</p>
              <Link
                to="/workflow"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                Open Process Builder <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {pipelineSteps.map((step) => {
                if (step.isParallel && step.stages.length > 1) {
                  return (
                    <div
                      key={step.parallelGroupId ?? `step-${step.stepNumber}`}
                      data-testid={`parallel-gate-step-${step.stepNumber}`}
                      className="flex flex-col gap-2 rounded-2xl border border-dashed border-primary-border bg-primary-soft/50 p-2.5"
                    >
                      <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
                        <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Step {step.stepNumber} &middot; {step.stages.length} Parallel
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {step.stages.map((stage) => {
                          const tone = STAGE_COLOR_STYLES[stage.colorToken];
                          return (
                            <Link
                              key={stage.id}
                              to={stage.sidebarPath}
                              className="group relative flex min-h-[84px] min-w-[126px] flex-col justify-between overflow-hidden rounded-xl border border-border-subtle bg-surface p-3.5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-primary-border hover:shadow-sm active:scale-[0.985]"
                            >
                              <span
                                className={cn('absolute inset-x-0 top-0 h-1', tone.accentBar)}
                                aria-hidden="true"
                              />
                              <span className="font-mono text-2xl font-bold text-ink font-tabular">
                                {stage.count}
                              </span>
                              <span className="text-xs font-semibold text-ink-muted group-hover:text-primary">
                                {stage.label}
                              </span>
                              {!stage.isTerminal &&
                                (stage.overdueCount > 0 || stage.dueSoonCount > 0) && (
                                  <div className="mt-1.5 flex flex-wrap gap-1">
                                    {stage.overdueCount > 0 && (
                                      <span className="rounded bg-danger-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-danger font-tabular">
                                        Overdue {stage.overdueCount}
                                      </span>
                                    )}
                                    {stage.dueSoonCount > 0 && (
                                      <span className="rounded bg-warning-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-warning font-tabular">
                                        Due {stage.dueSoonCount}
                                      </span>
                                    )}
                                  </div>
                                )}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                const stage = step.stages[0]!;
                const tone = STAGE_COLOR_STYLES[stage.colorToken];
                return (
                  <Link
                    key={stage.id}
                    to={stage.sidebarPath}
                    className="group relative flex min-h-[96px] min-w-[128px] flex-1 flex-col justify-between overflow-hidden rounded-xl border border-border-subtle bg-surface-subtle/60 p-3.5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-primary-border hover:bg-surface hover:shadow-sm active:scale-[0.985]"
                  >
                    <span
                      className={cn('absolute inset-x-0 top-0 h-1', tone.accentBar)}
                      aria-hidden="true"
                    />
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-2xl font-bold text-ink font-tabular">
                        {stage.count}
                      </span>
                      <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-subtle ring-1 ring-border-subtle font-tabular">
                        #{stage.sequence}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-ink-muted group-hover:text-primary">
                      {stage.label}
                    </span>
                    {!stage.isTerminal && (stage.overdueCount > 0 || stage.dueSoonCount > 0) && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {stage.overdueCount > 0 && (
                          <span className="rounded bg-danger-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-danger font-tabular">
                            Overdue {stage.overdueCount}
                          </span>
                        )}
                        {stage.dueSoonCount > 0 && (
                          <span className="rounded bg-warning-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-warning font-tabular">
                            Due {stage.dueSoonCount}
                          </span>
                        )}
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      </section>

      {/* Recent Orders */}
      <section aria-label="Recent orders">
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border-subtle p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Recent Orders{' '}
                <span className="ml-1 font-mono text-xs font-normal text-ink-subtle font-tabular">
                  ({recentOrders.length})
                </span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search order no, party, brand..."
                  aria-label="Search recent orders"
                  className="pl-9"
                />
              </div>
              {(searchInput || activeStage) && (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2, 3].map((idx) => (
                <Skeleton key={idx} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm font-medium text-ink">No matching orders</p>
              <p className="mt-1 text-xs text-ink-subtle">
                Try clearing your search or choosing a different plant.
              </p>
            </div>
          ) : (
            <>
              <div className="snl-scroll hidden overflow-x-auto md:block">
                <table aria-label="Recent orders" className="w-full text-left">
                  <thead className="border-b border-border-subtle bg-surface-subtle/70">
                    {table.getHeaderGroups().map((headerGroup) => (
                      <tr key={headerGroup.id}>
                        {headerGroup.headers.map((header) => (
                          <th
                            key={header.id}
                            scope="col"
                            className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle"
                          >
                            {header.isPlaceholder
                              ? null
                              : flexRender(header.column.columnDef.header, header.getContext())}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody>
                    {table.getRowModel().rows.map((row) => (
                      <OrderTableRow key={row.id} order={row.original} />
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden" data-testid="mobile-orders-list">
                {recentOrders.map((order) => (
                  <OrderMobileCard key={order.id} order={order} />
                ))}
              </div>
            </>
          )}
        </Card>
      </section>
    </div>
  );
}
