import {
  PERMISSIONS,
  type PlantFilter,
  PlantFilterSchema,
  type RecentOrderDto,
} from '@rednex/contracts';
import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import {
  AlertCircle,
  ArrowLeft,
  ClipboardList,
  Clock,
  Pencil,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { useStages } from '@/features/workflow/hooks/useStages';
import { Button } from '@/shared/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/Dialog';
import { Badge, Card, Input, Select, Skeleton } from '@/shared/components/ui/primitives';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { BADGE_TONE_STYLES, cn, formatDate, mapErrorMessage } from '@/shared/lib/utils';
import { useOrders, useUpdateOrderStageSla } from '../hooks/useOrders';

type SlaFilter = 'all' | 'overdue' | 'due_soon';

function getSlaBadgeTone(order: RecentOrderDto) {
  if (order.slaState === 'overdue') return BADGE_TONE_STYLES.danger;
  if (order.slaState === 'due_soon') return BADGE_TONE_STYLES.warning;
  return BADGE_TONE_STYLES.neutral;
}

const OrderSlaRow = memo(function OrderSlaRow({
  order,
  canEditCompletionDays,
  onEditClick,
}: {
  order: RecentOrderDto;
  canEditCompletionDays: boolean;
  onEditClick: (order: RecentOrderDto) => void;
}) {
  return (
    <tr className="flex flex-col gap-2.5 border-b border-border-subtle p-4 last:border-b-0 md:table-row md:p-0 hover:bg-surface-subtle/60 transition-colors">
      <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Order No
        </span>
        <span className="font-mono text-xs font-semibold text-ink font-tabular whitespace-nowrap">
          {order.orderNo}
        </span>
      </td>
      <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Party / Brand
        </span>
        <div className="min-w-0 text-right md:text-left">
          <p className="text-sm font-medium text-ink">{order.party}</p>
          <p className="text-xs text-ink-muted">{order.brand}</p>
        </div>
      </td>
      <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Started
        </span>
        <span className="font-mono text-xs text-ink-muted font-tabular whitespace-nowrap">
          {formatDate(order.stageStartedAt ?? order.orderDate)}
        </span>
      </td>
      <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Completion Days
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-ink font-tabular whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
          {order.stageCompletionDays !== null && order.stageCompletionDays !== undefined
            ? `${order.stageCompletionDays} ${order.stageCompletionDays === 1 ? 'day' : 'days'}`
            : 'N/A'}
        </span>
      </td>
      <td className="flex flex-wrap items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Status &amp; SLA
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {order.badges.map((badge) => (
            <Badge key={badge.label} className={BADGE_TONE_STYLES[badge.tone]}>
              {badge.label}
            </Badge>
          ))}
          {order.slaLabel && order.status === 'ACTIVE' && (
            <Badge className={getSlaBadgeTone(order)}>{order.slaLabel}</Badge>
          )}
        </div>
      </td>
      <td className="flex items-center justify-end gap-2 md:table-cell md:px-5 md:py-3.5 md:text-right">
        {canEditCompletionDays && order.status === 'ACTIVE' ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Edit completion days for ${order.orderNo}`}
            onClick={() => onEditClick(order)}
            className="min-h-[44px] md:min-h-[36px]"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit days
          </Button>
        ) : (
          <span className="text-xs text-ink-subtle">Read-only</span>
        )}
      </td>
    </tr>
  );
});

export function OrdersPlaceholderPage() {
  const { user, isLoading: authLoading } = useAuth();
  const canEditCompletionDays = usePermission(PERMISSIONS.WORKFLOW_MANAGE);
  const [searchParams, setSearchParams] = useSearchParams();

  const stageKey = searchParams.get('stage') ?? undefined;
  const rawSla = searchParams.get('sla');
  const slaFilter: SlaFilter = rawSla === 'overdue' || rawSla === 'due_soon' ? rawSla : 'all';

  const plantLocked = Boolean(user && user.plantScope !== 'All');
  const parsedPlant = PlantFilterSchema.safeParse(searchParams.get('plant') ?? 'All');
  const effectivePlant: PlantFilter = plantLocked
    ? user!.plantScope
    : parsedPlant.success
      ? parsedPlant.data
      : 'All';

  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '');
  const debouncedSearch = useDebouncedValue(searchInput, 200);
  const trimmedSearch = debouncedSearch.trim() || undefined;

  const { stages } = useStages(Boolean(user));
  const stage = useMemo(() => stages.find((s) => s.key === stageKey), [stages, stageKey]);

  const queryParams = useMemo(
    () => ({
      page: 1,
      limit: 20,
      plant: effectivePlant,
      stage: stageKey,
      sla: slaFilter,
      search: trimmedSearch,
    }),
    [effectivePlant, stageKey, slaFilter, trimmedSearch],
  );

  const ordersQuery = useOrders(queryParams, !authLoading && Boolean(user));
  const updateSlaMutation = useUpdateOrderStageSla();

  const [editingOrder, setEditingOrder] = useState<RecentOrderDto | null>(null);
  const [daysInput, setDaysInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [dialogError, setDialogError] = useState<string | null>(null);

  useEffect(() => {
    if (editingOrder) {
      setDaysInput(
        editingOrder.stageCompletionDays !== null && editingOrder.stageCompletionDays !== undefined
          ? String(editingOrder.stageCompletionDays)
          : '7',
      );
      setDialogError(null);
    }
  }, [editingOrder]);

  const setSlaParam = useCallback(
    (nextSla: SlaFilter) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextSla === 'all') next.delete('sla');
          else next.set('sla', nextSla);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setPlantParam = useCallback(
    (nextPlant: PlantFilter) => {
      if (plantLocked) return;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextPlant === 'All') next.delete('plant');
          else next.set('plant', nextPlant);
          return next;
        },
        { replace: true },
      );
    },
    [plantLocked, setSearchParams],
  );

  const handleSaveDays = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!editingOrder) return;
      const numeric = Number(daysInput);
      if (!Number.isInteger(numeric) || numeric < 1 || numeric > 365) {
        setDialogError('Completion days must be a whole number between 1 and 365.');
        return;
      }
      setDialogError(null);
      const targetOrder = editingOrder;
      updateSlaMutation.mutate(
        { orderId: targetOrder.id, payload: { stageCompletionDays: numeric } },
        {
          onSuccess: () => {
            setEditingOrder(null);
            setFeedback({
              type: 'success',
              text: `Updated completion days for ${targetOrder.orderNo} to ${numeric} ${numeric === 1 ? 'day' : 'days'}.`,
            });
          },
          onError: (err) => {
            setDialogError(mapErrorMessage(err));
          },
        },
      );
    },
    [editingOrder, daysInput, updateSlaMutation],
  );

  const columns = useMemo<ColumnDef<RecentOrderDto>[]>(
    () => [
      { accessorKey: 'orderNo', header: 'Order No' },
      { accessorKey: 'party', header: 'Party / Brand' },
      { accessorKey: 'stageStartedAt', header: 'Started' },
      { accessorKey: 'stageCompletionDays', header: 'Completion Days' },
      { accessorKey: 'slaLabel', header: 'Status & SLA' },
      { id: 'actions', header: 'SLA Edit' },
    ],
    [],
  );

  const items = ordersQuery.data?.items ?? [];
  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-xs text-ink-subtle">
            <Link
              to="/"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Dashboard
            </Link>
            <span>/</span>
            <span>{stage ? stage.label : 'All Stages'}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            {stage ? `${stage.label} Orders` : 'Sales Orders'}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {stage && stage.targetDays !== null
              ? `Default process completion target: ${stage.targetDays} ${stage.targetDays === 1 ? 'day' : 'days'}.`
              : 'Live stage deadlines, 2-day due-soon warnings, and overdue tracking.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label
            htmlFor="orders-plant-select"
            className="text-xs font-semibold uppercase tracking-wider text-ink-subtle"
          >
            Plant
          </label>
          <Select
            id="orders-plant-select"
            value={effectivePlant}
            disabled={plantLocked}
            onChange={(e) => setPlantParam(e.target.value as PlantFilter)}
            className="w-40"
          >
            <option value="All">All Plants</option>
            <option value="Beta">Beta Plant</option>
            <option value="General">General Plant</option>
          </Select>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'rounded-xl border px-4 py-3 text-sm font-medium',
            feedback.type === 'error'
              ? 'border-danger-border bg-danger-soft text-danger'
              : 'border-primary-border bg-primary-soft text-primary',
          )}
        >
          {feedback.text}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label="Filter by deadline status"
          >
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'overdue', label: 'Overdue' },
                { key: 'due_soon', label: 'Due Soon' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={slaFilter === tab.key}
                onClick={() => setSlaParam(tab.key)}
                className={cn(
                  'min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition-all cursor-pointer sm:min-h-[38px]',
                  slaFilter === tab.key
                    ? 'bg-primary text-white shadow-xs'
                    : 'border border-border-subtle bg-surface-subtle text-ink-muted hover:text-ink',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search order no, party, brand..."
              aria-label="Search orders"
              className="pl-9"
            />
          </div>
        </div>

        {authLoading || ordersQuery.isLoading ? (
          <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading orders">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : ordersQuery.isError ? (
          <div role="alert" className="flex items-start gap-3 p-6 text-danger">
            {mapErrorMessage(ordersQuery.error).toLowerCase().includes('permission') ? (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <p className="text-sm font-medium">{mapErrorMessage(ordersQuery.error)}</p>
          </div>
        ) : items.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-ink">No matching orders found</p>
            <p className="mt-1 text-xs text-ink-subtle">
              Adjust your plant, deadline tab, or search term to view stage orders.
            </p>
          </div>
        ) : (
          <table aria-label="Stage orders" className="block w-full text-left md:table">
            <thead className="hidden border-b border-border-subtle bg-surface-subtle/70 md:table-header-group">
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
            <tbody className="block md:table-row-group">
              {table.getRowModel().rows.map((row) => (
                <OrderSlaRow
                  key={row.id}
                  order={row.original}
                  canEditCompletionDays={canEditCompletionDays}
                  onEditClick={setEditingOrder}
                />
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Dialog open={Boolean(editingOrder)} onOpenChange={(open) => !open && setEditingOrder(null)}>
        <DialogContent>
          <DialogTitle>Edit Completion Days</DialogTitle>
          <DialogDescription>
            {editingOrder
              ? `Adjust completion days for ${editingOrder.orderNo} (${editingOrder.party}). Only Admins can change SLA targets.`
              : ''}
          </DialogDescription>
          <form onSubmit={handleSaveDays} noValidate className="mt-4 space-y-4">
            {dialogError && (
              <p
                role="alert"
                className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
              >
                {dialogError}
              </p>
            )}
            <div>
              <label
                htmlFor="order-completion-days-input"
                className="block text-xs font-semibold uppercase tracking-wider text-ink-subtle"
              >
                Completion days
              </label>
              <Input
                id="order-completion-days-input"
                type="number"
                min={1}
                max={365}
                value={daysInput}
                onChange={(e) => setDaysInput(e.target.value)}
                className="mt-1.5 font-mono font-tabular"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditingOrder(null)}
                disabled={updateSlaMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateSlaMutation.isPending}>
                Save completion days
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
