import {
  type OrderProcessStepDto,
  PERMISSIONS,
  SHELF_LIFE_MONTHS_OPTIONS,
  type ShelfLifeMonths,
  groupOrderProcessFlowByStep,
  humanizeLabel,
} from '@sanolet/contracts';
import { ArrowLeft, Download, GitBranch, Pencil, Send, ShieldAlert, Workflow } from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { useStages } from '@/features/workflow/hooks/useStages';
import { BrandLockup } from '@/shared/components/BrandLogo';
import { Button } from '@/shared/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/Dialog';
import { Badge, Card, Input, Select, Skeleton } from '@/shared/components/ui/primitives';
import {
  BADGE_TONE_STYLES,
  cn,
  formatDate,
  formatDateTime,
  mapErrorMessage,
} from '@/shared/lib/utils';
import {
  useAddOrderComment,
  useCancelOrder,
  useOrder,
  useUpdateOrder,
  useUpdateOrderProcessFlow,
} from '../hooks/useOrders';
import { BrandSnapshotGrid } from './BrandSnapshotGrid';
import { OrderProcessFlowBuilder } from './OrderProcessFlowBuilder';
import { StageProcessCards } from './StageProcessCards';

function formatCurrencyInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

const HISTORY_LABEL_MAP: Record<string, string> = {
  order_created: 'Order created',
  order_updated: 'Order updated',
  order_cancelled: 'Order cancelled',
  order_sla_updated: 'Completion days updated',
  process_flow_updated: 'Process flow updated',
  stage_draft_saved: 'Stage draft saved',
  stage_completed: 'Stage completed',
  comment_added: 'Comment added',
};

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isLoading: authLoading } = useAuth();
  const canUpdateOrder = usePermission(PERMISSIONS.ORDERS_UPDATE);
  const canCancelOrder = usePermission(PERMISSIONS.ORDERS_CANCEL);
  const { stages } = useStages(Boolean(user));

  const orderQuery = useOrder(id, !authLoading && Boolean(user));
  const updateOrderMutation = useUpdateOrder(id ?? '');
  const updateFlowMutation = useUpdateOrderProcessFlow(id ?? '');
  const cancelMutation = useCancelOrder(id ?? '');
  const commentMutation = useAddOrderComment(id ?? '');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [commentBody, setCommentBody] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    partyName: '',
    orderDate: '',
    qtyNos: '',
    shelfLifeMonths: 24 as ShelfLifeMonths,
    mfgCode: '',
    mrp: '',
    rate: '',
    remarks: '',
  });
  const [editError, setEditError] = useState<string | null>(null);
  const [flowOpen, setFlowOpen] = useState(false);
  const [flowDraft, setFlowDraft] = useState<OrderProcessStepDto[]>([]);
  const [flowError, setFlowError] = useState<string | null>(null);

  const order = orderQuery.data;

  useEffect(() => {
    if (flowOpen && order) {
      setFlowDraft(order.processFlow);
      setFlowError(null);
    }
  }, [flowOpen, order]);

  useEffect(() => {
    if (editOpen && order) {
      setEditForm({
        partyName: order.party,
        orderDate: order.orderDate,
        qtyNos: order.qtyNos ? String(order.qtyNos) : '',
        shelfLifeMonths: order.shelfLifeMonths ?? 24,
        mfgCode: order.mfgCode ?? '',
        mrp: order.mrp ?? '',
        rate: order.rate !== null && order.rate !== undefined ? String(order.rate) : '',
        remarks: order.remarks ?? '',
      });
      setEditError(null);
    }
  }, [editOpen, order]);

  const flowGroups = useMemo(
    () => (order ? groupOrderProcessFlowByStep(order.processFlow) : []),
    [order],
  );
  const activeStageSet = useMemo(
    () => new Set(order?.activeStageKeys ?? []),
    [order?.activeStageKeys],
  );
  const lockedDataKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!order) return keys;
    for (const [stageKey, data] of Object.entries(order.stageData)) {
      if (Object.keys(data).length > 0) keys.add(stageKey);
    }
    return keys;
  }, [order]);

  const handleSaveFlow = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!order || flowDraft.length === 0) return;
      setFlowError(null);
      updateFlowMutation.mutate(
        {
          processFlow: flowDraft.map((step) => ({
            stageKey: step.stageKey,
            isParallel: step.isParallel,
            parallelGroupId: step.parallelGroupId,
            targetDays: step.isTerminal ? null : step.targetDays,
          })),
          version: order.version,
        },
        {
          onSuccess: () => {
            setFlowOpen(false);
            setFeedback({ type: 'success', text: 'Order process flow updated.' });
          },
          onError: (err) => setFlowError(mapErrorMessage(err)),
        },
      );
    },
    [flowDraft, order, updateFlowMutation],
  );

  const handleSendComment = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = commentBody.trim();
      if (!trimmed) {
        setCommentError('Write a comment before sending.');
        return;
      }
      setCommentError(null);
      commentMutation.mutate(
        { body: trimmed },
        {
          onSuccess: () => {
            setCommentBody('');
            setFeedback({ type: 'success', text: 'Comment posted.' });
          },
          onError: (err) => setCommentError(mapErrorMessage(err)),
        },
      );
    },
    [commentBody, commentMutation],
  );

  const handleConfirmCancel = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      cancelMutation.mutate(
        { reason: cancelReason.trim() || undefined },
        {
          onSuccess: () => {
            setCancelOpen(false);
            setCancelReason('');
            setFeedback({ type: 'success', text: 'Order cancelled.' });
          },
          onError: (err) => {
            setFeedback({ type: 'error', text: mapErrorMessage(err) });
          },
        },
      );
    },
    [cancelMutation, cancelReason],
  );

  const handleSaveEdit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!order) return;
      setEditError(null);
      const parsedNos = editForm.qtyNos.trim() ? Number(editForm.qtyNos) : undefined;
      if (parsedNos !== undefined && (!Number.isInteger(parsedNos) || parsedNos < 1)) {
        setEditError('Quantity of nos must be a positive whole number.');
        return;
      }
      updateOrderMutation.mutate(
        {
          partyName: editForm.partyName.trim() || undefined,
          orderDate: editForm.orderDate || undefined,
          qtyNos: parsedNos,
          shelfLifeMonths: editForm.shelfLifeMonths,
          mfgCode: editForm.mfgCode.trim() || null,
          mrp: editForm.mrp.trim() || null,
          rate:
            order.canViewRates && editForm.rate.trim() !== ''
              ? Number(editForm.rate)
              : order.canViewRates
                ? null
                : undefined,
          remarks: editForm.remarks.trim() || null,
          version: order.version,
        },
        {
          onSuccess: () => {
            setEditOpen(false);
            setFeedback({ type: 'success', text: 'Order details updated.' });
          },
          onError: (err) => setEditError(mapErrorMessage(err)),
        },
      );
    },
    [order, editForm, updateOrderMutation],
  );

  if (authLoading || orderQuery.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading sales order">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (orderQuery.isError || !order) {
    const errText = mapErrorMessage(orderQuery.error);
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Unable to load sales order</h1>
        <p className="mt-1.5 text-sm text-ink-muted">{errText}</p>
        <Link
          to="/orders"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to sales orders
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="hidden items-center justify-between border-b border-border-subtle pb-3 print:flex">
        <BrandLockup size="md" subtitle="Sales Order Summary" />
        <span className="font-mono text-xs font-semibold text-ink-muted">{order.orderNo}</span>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            to="/orders"
            className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Sales Orders
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-bold tracking-tight text-ink">
              {order.orderNo}
            </h1>
            {order.badges.map((badge) => (
              <Badge key={badge.label} className={BADGE_TONE_STYLES[badge.tone]}>
                {badge.label}
              </Badge>
            ))}
            {order.status === 'ACTIVE' && order.slaLabel && (
              <Badge
                className={
                  order.slaState === 'overdue'
                    ? BADGE_TONE_STYLES.danger
                    : order.slaState === 'due_soon'
                      ? BADGE_TONE_STYLES.warning
                      : BADGE_TONE_STYLES.neutral
                }
              >
                {order.slaLabel}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            {order.party} — {order.brand}
          </p>
        </div>

        {canCancelOrder && order.status === 'ACTIVE' && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setCancelOpen(true)}
            className="border-danger-border text-danger hover:bg-danger-soft"
          >
            Cancel Order
          </Button>
        )}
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

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">Order Process Flow</h2>
          {canUpdateOrder && order.status === 'ACTIVE' && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setFlowOpen(true)}
              className="min-h-[44px]"
            >
              <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Process Flow
            </Button>
          )}
        </div>

        {flowGroups.length === 0 ? (
          <p className="text-xs text-ink-subtle">
            Unassigned — no process stages are assigned to this order yet.
          </p>
        ) : (
          <ol aria-label="Order workflow progress" className="flex flex-wrap items-center gap-2">
            {flowGroups.map((group, groupIdx) => (
              <li key={`step-${group.stepNumber}`} className="flex items-center gap-2">
                {group.isParallel ? (
                  <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-primary-border/70 bg-primary-soft/35 px-2.5 py-1">
                    <GitBranch className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span className="font-mono text-[11px] font-bold text-primary">
                      #{group.stepNumber}
                    </span>
                    {group.stages.map((stage, sIdx) => {
                      const stageState = order.stageStatuses[stage.stageKey];
                      const isDone = order.status === 'DISPATCHED' || stageState === 'completed';
                      const isCurrent =
                        order.status === 'ACTIVE' &&
                        !isDone &&
                        (activeStageSet.has(stage.stageKey) || order.stageKey === stage.stageKey);
                      return (
                        <Fragment key={stage.stageKey}>
                          {sIdx > 0 && (
                            <span className="text-xs font-semibold text-primary" aria-hidden="true">
                              +
                            </span>
                          )}
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                              isCurrent
                                ? 'border-primary bg-primary text-white'
                                : isDone
                                  ? 'border-success-border bg-success-soft text-success'
                                  : 'border-border-subtle bg-surface text-ink-muted',
                            )}
                          >
                            {stage.label}
                          </span>
                        </Fragment>
                      );
                    })}
                  </div>
                ) : (
                  group.stages.map((stage) => {
                    const stageState = order.stageStatuses[stage.stageKey];
                    const isDone = order.status === 'DISPATCHED' || stageState === 'completed';
                    const isCurrent =
                      order.status === 'ACTIVE' &&
                      !isDone &&
                      (activeStageSet.has(stage.stageKey) || order.stageKey === stage.stageKey);
                    return (
                      <span
                        key={stage.stageKey}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
                          isCurrent
                            ? 'border-primary bg-primary text-white'
                            : isDone
                              ? 'border-success-border bg-success-soft text-success'
                              : 'border-border-subtle bg-surface-subtle text-ink-muted',
                        )}
                      >
                        <span className="font-mono text-[11px]">{group.stepNumber}</span>
                        <span>{stage.label}</span>
                      </span>
                    );
                  })
                )}
                {groupIdx < flowGroups.length - 1 && (
                  <span className="text-ink-subtle" aria-hidden="true">
                    &rarr;
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink">General Info</h2>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download PDF
                </Button>
                {canUpdateOrder && order.status !== 'CANCELLED' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditOpen(true)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Order No
                </dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-ink">{order.orderNo}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Order Date
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{formatDate(order.orderDate)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Party Name
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{order.party}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Brand Name
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{order.brand}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Generic Name
                </dt>
                <dd className="mt-0.5 text-sm text-ink">
                  {order.brandSnapshot?.genericName ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Quantity
                </dt>
                <dd className="mt-0.5 font-mono text-sm text-ink font-tabular">
                  {order.qtyDisplay ?? (order.qtyNos ? order.qtyNos.toLocaleString('en-IN') : '—')}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Shelf Life
                </dt>
                <dd className="mt-0.5 text-sm text-ink">
                  {order.shelfLifeMonths ? `${order.shelfLifeMonths} months` : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Manufacturing Code
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{order.mfgCode || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  MRP
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{order.mrp || '—'}</dd>
              </div>
              {order.printedFoilKg !== null && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    Required Printed Foil (KG)
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm text-ink font-tabular">
                    {order.printedFoilKg}
                  </dd>
                </div>
              )}
              {order.baseFoilKg !== null && (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    Required Base Foil (KG)
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm text-ink font-tabular">
                    {order.baseFoilKg}
                  </dd>
                </div>
              )}
              {order.canViewRates && (
                <>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                      Rate
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-semibold text-ink font-tabular">
                      {formatCurrencyInr(order.rate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                      Amount
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-semibold text-ink font-tabular">
                      {formatCurrencyInr(order.amount)}
                    </dd>
                  </div>
                </>
              )}
            </dl>

            {order.remarks && (
              <div className="border-t border-border-subtle pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Remarks
                </p>
                <p className="mt-1 text-sm text-ink">{order.remarks}</p>
              </div>
            )}

            {order.brandSnapshot && <BrandSnapshotGrid snapshot={order.brandSnapshot} />}
          </Card>

          <StageProcessCards
            order={order}
            onFeedback={(msg) => setFeedback({ type: 'success', text: msg })}
          />

          <Card className="p-5 sm:p-6">
            <h2 className="text-base font-bold text-ink">History</h2>
            {order.history.length === 0 ? (
              <p className="mt-3 text-sm text-ink-subtle">No history events recorded yet.</p>
            ) : (
              <ol className="mt-4 space-y-3 border-l border-border-subtle pl-4">
                {order.history.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-surface"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-ink">
                      {HISTORY_LABEL_MAP[entry.action] ?? humanizeLabel(entry.action)}
                    </p>
                    <p className="text-xs text-ink-muted">{entry.summary}</p>
                    <p className="mt-0.5 text-[11px] text-ink-subtle">
                      {entry.actorName} · {formatDateTime(entry.timestamp)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <aside className="space-y-4">
          <Card className="p-5 xl:sticky xl:top-6">
            <h2 className="text-base font-bold text-ink">Comments</h2>
            <div className="mt-3 max-h-96 space-y-3 overflow-y-auto pr-1">
              {order.comments.length === 0 ? (
                <p className="text-sm text-ink-subtle">
                  No comments yet. Start the conversation for this order.
                </p>
              ) : (
                order.comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="rounded-xl border border-border-subtle bg-surface-subtle/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">{comment.authorName}</span>
                      <span className="text-[11px] text-ink-subtle">
                        {formatDateTime(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-muted">
                      {comment.body}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendComment} noValidate className="mt-4 space-y-2.5">
              {commentError && (
                <p role="alert" className="text-xs font-medium text-danger">
                  {commentError}
                </p>
              )}
              <label htmlFor="order-comment-input" className="sr-only">
                Write a comment
              </label>
              <textarea
                id="order-comment-input"
                rows={3}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Write a comment. Type @ to mention someone."
                className="w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary-accent focus:outline-none focus:ring-2 focus:ring-primary-border/60"
              />
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={commentMutation.isPending}>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  Send
                </Button>
              </div>
            </form>
          </Card>
        </aside>
      </div>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogTitle>Cancel Sales Order</DialogTitle>
          <DialogDescription>
            Cancel {order.orderNo}? Cancelled orders stop tracking deadlines and cannot accept new
            stage updates.
          </DialogDescription>
          <form onSubmit={handleConfirmCancel} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="cancel-order-reason"
                className="mb-1 block text-xs font-semibold text-ink"
              >
                Cancellation reason (optional)
              </label>
              <Input
                id="cancel-order-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancelling this order"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setCancelOpen(false)}
                disabled={cancelMutation.isPending}
              >
                Keep Order
              </Button>
              <Button type="submit" disabled={cancelMutation.isPending}>
                Confirm Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogTitle>Edit General Info</DialogTitle>
          <DialogDescription>
            Update editable commercial fields for {order.orderNo}.
          </DialogDescription>
          <form onSubmit={handleSaveEdit} noValidate className="mt-4 space-y-3.5">
            {editError && (
              <p
                role="alert"
                className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
              >
                {editError}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-party" className="mb-1 block text-xs font-semibold text-ink">
                  Party Name
                </label>
                <Input
                  id="edit-party"
                  value={editForm.partyName}
                  onChange={(e) => setEditForm((p) => ({ ...p, partyName: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="edit-date" className="mb-1 block text-xs font-semibold text-ink">
                  Order Date
                </label>
                <Input
                  id="edit-date"
                  type="date"
                  value={editForm.orderDate}
                  onChange={(e) => setEditForm((p) => ({ ...p, orderDate: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="edit-qty" className="mb-1 block text-xs font-semibold text-ink">
                  Quantity of nos
                </label>
                <Input
                  id="edit-qty"
                  type="number"
                  min={1}
                  value={editForm.qtyNos}
                  onChange={(e) => setEditForm((p) => ({ ...p, qtyNos: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="edit-shelf" className="mb-1 block text-xs font-semibold text-ink">
                  Shelf Life
                </label>
                <Select
                  id="edit-shelf"
                  value={String(editForm.shelfLifeMonths)}
                  onChange={(e) =>
                    setEditForm((p) => ({
                      ...p,
                      shelfLifeMonths: Number(e.target.value) as ShelfLifeMonths,
                    }))
                  }
                >
                  {SHELF_LIFE_MONTHS_OPTIONS.map((m) => (
                    <option key={m} value={String(m)}>
                      {m} months
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="edit-mfg" className="mb-1 block text-xs font-semibold text-ink">
                  Manufacturing Code
                </label>
                <Input
                  id="edit-mfg"
                  value={editForm.mfgCode}
                  onChange={(e) => setEditForm((p) => ({ ...p, mfgCode: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="edit-mrp" className="mb-1 block text-xs font-semibold text-ink">
                  MRP
                </label>
                <Input
                  id="edit-mrp"
                  value={editForm.mrp}
                  onChange={(e) => setEditForm((p) => ({ ...p, mrp: e.target.value }))}
                />
              </div>
              {order.canViewRates && (
                <div>
                  <label htmlFor="edit-rate" className="mb-1 block text-xs font-semibold text-ink">
                    Rate (Admin only)
                  </label>
                  <Input
                    id="edit-rate"
                    type="number"
                    min={0}
                    step="0.01"
                    value={editForm.rate}
                    onChange={(e) => setEditForm((p) => ({ ...p, rate: e.target.value }))}
                  />
                </div>
              )}
            </div>
            <div>
              <label htmlFor="edit-remarks" className="mb-1 block text-xs font-semibold text-ink">
                Remarks
              </label>
              <Input
                id="edit-remarks"
                value={editForm.remarks}
                onChange={(e) => setEditForm((p) => ({ ...p, remarks: e.target.value }))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditOpen(false)}
                disabled={updateOrderMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateOrderMutation.isPending}>
                Save Changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={flowOpen} onOpenChange={setFlowOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogTitle>Edit Order Process Flow</DialogTitle>
          <DialogDescription>
            Adjust upcoming processes, sequence ordering, parallel pairing, or target SLA days for{' '}
            {order.orderNo}.
          </DialogDescription>
          <form onSubmit={handleSaveFlow} className="mt-4 space-y-4">
            {flowError && (
              <p
                role="alert"
                className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
              >
                {flowError}
              </p>
            )}
            <OrderProcessFlowBuilder
              value={flowDraft}
              catalogStages={stages}
              onChange={setFlowDraft}
              stageStatuses={order.stageStatuses}
              lockedDataKeys={lockedDataKeys}
              disabled={updateFlowMutation.isPending}
              title="Processes for This Order"
              description="Completed steps and steps with saved form data stay locked in place."
            />
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setFlowOpen(false)}
                disabled={updateFlowMutation.isPending}
                className="min-h-[44px]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateFlowMutation.isPending || flowDraft.length === 0}
                className="min-h-[44px]"
              >
                {updateFlowMutation.isPending ? 'Saving...' : 'Save Process Flow'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
