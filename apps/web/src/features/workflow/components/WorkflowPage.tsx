import { PERMISSIONS, type StageDefinitionDto, validateAndApplyReorder } from '@rednex/contracts';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Clock,
  GitBranch,
  GripVertical,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { type DragEvent, Fragment, memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import {
  useReorderStages,
  useStages,
  useToggleStageParallel,
  useUpdateStageTargetDays,
} from '../hooks/useStages';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import { Badge, Card, Input, Skeleton } from '@/shared/components/ui/primitives';
import { cn, mapErrorMessage, STAGE_COLOR_STYLES } from '@/shared/lib/utils';

interface StageRowProps {
  stage: StageDefinitionDto;
  index: number;
  totalCount: number;
  canManage: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canToggleParallel: boolean;
  parallelDisabledReason?: string;
  isDropTarget: boolean;
  isBusy: boolean;
  savingTargetDaysId: string | null;
  onDragStart: (id: string) => void;
  onDragOver: (id: string) => void;
  onDrop: (sourceId: string, targetId: string) => void;
  onDragEnd: () => void;
  onMove: (stageId: string, delta: -1 | 1) => void;
  onToggleParallel: (stageId: string, nextChecked: boolean) => void;
  onSaveTargetDays: (stageId: string, targetDays: number) => void;
}

const StageRow = memo(function StageRow({
  stage,
  index,
  canManage,
  canMoveUp,
  canMoveDown,
  canToggleParallel,
  parallelDisabledReason,
  isDropTarget,
  isBusy,
  savingTargetDaysId,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMove,
  onToggleParallel,
  onSaveTargetDays,
}: StageRowProps) {
  const isLocked = stage.isSequenceLocked || stage.isTerminal;
  const isDraggable = canManage && !isLocked && !isBusy;
  const tone = STAGE_COLOR_STYLES[stage.colorToken];
  const [daysDraft, setDaysDraft] = useState(
    stage.targetDays !== null ? String(stage.targetDays) : '1',
  );

  useEffect(() => {
    setDaysDraft(stage.targetDays !== null ? String(stage.targetDays) : '1');
  }, [stage.targetDays]);

  const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
    if (!isDraggable) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.setData('text/plain', stage.id);
    event.dataTransfer.effectAllowed = 'move';
    onDragStart(stage.id);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!isDraggable) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    onDragOver(stage.id);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDraggable) return;
    const sourceId = event.dataTransfer.getData('text/plain');
    onDrop(sourceId, stage.id);
  };

  return (
    // Keyboard reordering is provided via the adjacent Move Up / Move Down buttons (WCAG AA).
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="listitem"
      data-testid={`stage-row-${stage.key}`}
      draggable={isDraggable}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onDragEnd={onDragEnd}
      className={cn(
        'flex flex-col gap-3 rounded-xl border bg-surface p-3.5 transition-all duration-200 ease-out sm:flex-row sm:items-center sm:justify-between',
        isDropTarget
          ? 'scale-[1.01] border-primary-accent ring-2 ring-primary-border bg-primary-soft/50 shadow-sm'
          : isLocked && stage.isParallel
            ? 'border-primary-border/80 bg-surface'
            : 'border-border-subtle',
        isDraggable &&
          'cursor-grab active:cursor-grabbing hover:-translate-y-0.5 hover:border-border-strong hover:shadow-xs',
        isLocked && 'cursor-not-allowed',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          aria-hidden="true"
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
            isLocked ? 'bg-surface-subtle text-ink-subtle' : 'bg-primary-soft text-primary',
          )}
        >
          {isLocked ? <Lock className="h-4 w-4" /> : <GripVertical className="h-4 w-4" />}
        </div>

        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-subtle font-mono text-xs font-bold text-ink ring-1 ring-border-subtle font-tabular">
          {stage.sequence}
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn('h-2.5 w-2.5 rounded-full shrink-0', tone.dot)}
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-ink">{stage.label}</p>
            {stage.isTerminal && (
              <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">
                Final Stage
              </Badge>
            )}
            {stage.isParallel && (
              <Badge className="border-primary-border bg-primary-soft text-primary">
                <GitBranch className="h-3 w-3" aria-hidden="true" />
                Locked &middot; Parallel
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-ink-subtle">
            {stage.targetDays !== null
              ? `Target SLA: ${stage.targetDays} ${stage.targetDays === 1 ? 'day' : 'days'}`
              : 'Completion state — stays fixed at end of pipeline'}
            {index === 0 && !stage.isParallel ? ' · Starting stage' : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        {!stage.isTerminal && (
          <div className="flex items-center gap-1.5">
            {canManage ? (
              <>
                <Clock className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={daysDraft}
                  onChange={(e) => setDaysDraft(e.target.value)}
                  aria-label={`Completion days for ${stage.label}`}
                  className="h-9 w-20 px-2.5 text-center font-mono text-xs font-tabular"
                />
                <span className="text-xs text-ink-subtle">days</span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-label={`Save days for ${stage.label}`}
                  disabled={isBusy || savingTargetDaysId === stage.id}
                  onClick={() => onSaveTargetDays(stage.id, Number(daysDraft))}
                  className="min-h-[36px] px-2.5 text-xs"
                >
                  Save
                </Button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-lg bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-muted ring-1 ring-border-subtle">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {stage.targetDays ?? 0} {stage.targetDays === 1 ? 'day' : 'days'} (read-only)
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          <Checkbox
            id={`parallel-${stage.key}`}
            aria-label={`Mark ${stage.label} parallel with previous`}
            checked={stage.isParallel}
            disabled={!canManage || !canToggleParallel || isBusy}
            onCheckedChange={(checked) => onToggleParallel(stage.id, checked === true)}
          />
          <label
            htmlFor={`parallel-${stage.key}`}
            title={parallelDisabledReason}
            className={cn(
              'text-xs font-medium select-none',
              !canManage || !canToggleParallel
                ? 'text-ink-subtle'
                : 'text-ink-muted cursor-pointer',
            )}
          >
            {stage.isParallel ? 'Parallel (uncheck to unlock)' : 'Parallel with previous'}
          </label>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={`Move ${stage.label} up`}
            disabled={!canManage || !canMoveUp}
            onClick={() => onMove(stage.id, -1)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-muted transition-all duration-150 ease-out hover:border-border-strong hover:bg-surface-subtle hover:text-ink active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 disabled:active:scale-100 cursor-pointer"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Move ${stage.label} down`}
            disabled={!canManage || !canMoveDown}
            onClick={() => onMove(stage.id, 1)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-muted transition-all duration-150 ease-out hover:border-border-strong hover:bg-surface-subtle hover:text-ink active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 disabled:active:scale-100 cursor-pointer"
          >
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
});

export function WorkflowPage() {
  const { isLoading: authLoading } = useAuth();
  const canRead = usePermission(PERMISSIONS.WORKFLOW_READ);
  const canManage = usePermission(PERMISSIONS.WORKFLOW_MANAGE);
  const { stages, stepGroups, isLoading, isError, error } = useStages(canRead || canManage);
  const reorderMutation = useReorderStages();
  const parallelMutation = useToggleStageParallel();
  const targetDaysMutation = useUpdateStageTargetDays();

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [savingTargetDaysId, setSavingTargetDaysId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const orderedStages = useMemo(
    () => [...stages].sort((a, b) => a.displayOrder - b.displayOrder),
    [stages],
  );

  const indexById = useMemo(
    () => new Map(orderedStages.map((stage, idx) => [stage.id, idx])),
    [orderedStages],
  );

  const commitReorder = useCallback(
    (nextIds: string[], successMessage: string) => {
      const check = validateAndApplyReorder(orderedStages, nextIds);
      if (!check.ok) {
        setFeedback({ type: 'error', text: check.message });
        return;
      }
      setFeedback(null);
      reorderMutation.mutate(nextIds, {
        onSuccess: () => {
          setFeedback({ type: 'success', text: successMessage });
        },
        onError: (err) => {
          setFeedback({ type: 'error', text: mapErrorMessage(err) });
        },
      });
    },
    [orderedStages, reorderMutation],
  );

  const handleDrop = useCallback(
    (transferredSourceId: string, targetId: string) => {
      const sourceId = draggedId ?? (transferredSourceId || null);
      setDraggedId(null);
      setDropTargetId(null);
      if (!sourceId || sourceId === targetId) return;

      const sourceIdx = indexById.get(sourceId);
      const targetIdx = indexById.get(targetId);
      if (sourceIdx === undefined || targetIdx === undefined) return;

      const sourceStage = orderedStages[sourceIdx]!;
      const targetStage = orderedStages[targetIdx]!;
      if (sourceStage.isSequenceLocked || targetStage.isSequenceLocked) {
        setFeedback({
          type: 'error',
          text: 'Parallel-paired and terminal stages are locked and cannot be reordered.',
        });
        return;
      }

      const next = [...orderedStages];
      next.splice(sourceIdx, 1);
      next.splice(targetIdx, 0, sourceStage);
      commitReorder(
        next.map((s) => s.id),
        `Moved "${sourceStage.label}" — sidebar and dashboard updated.`,
      );
    },
    [draggedId, indexById, orderedStages, commitReorder],
  );

  const handleMove = useCallback(
    (stageId: string, delta: -1 | 1) => {
      const idx = indexById.get(stageId);
      if (idx === undefined) return;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= orderedStages.length) return;

      const next = [...orderedStages];
      const current = next[idx]!;
      const neighbor = next[targetIdx]!;
      next[idx] = neighbor;
      next[targetIdx] = current;

      commitReorder(
        next.map((s) => s.id),
        `Moved "${current.label}" — sidebar and dashboard updated.`,
      );
    },
    [indexById, orderedStages, commitReorder],
  );

  const handleToggleParallel = useCallback(
    (stageId: string, nextChecked: boolean) => {
      const stage = orderedStages.find((s) => s.id === stageId);
      setFeedback(null);
      parallelMutation.mutate(
        { stageId, isParallel: nextChecked },
        {
          onSuccess: () => {
            setFeedback({
              type: 'success',
              text: nextChecked
                ? `"${stage?.label ?? 'Stage'}" paired in parallel and locked from dragging.`
                : `"${stage?.label ?? 'Stage'}" unlocked back to sequential order.`,
            });
          },
          onError: (err) => {
            setFeedback({ type: 'error', text: mapErrorMessage(err) });
          },
        },
      );
    },
    [orderedStages, parallelMutation],
  );

  const handleDragStart = useCallback((id: string) => setDraggedId(id), []);
  const handleDragOver = useCallback((id: string) => setDropTargetId(id), []);
  const handleDragEnd = useCallback(() => {
    setDraggedId(null);
    setDropTargetId(null);
  }, []);

  if (authLoading || isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading workflow">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!canRead && !canManage) {
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          You do not have permission to view process workflow configuration.
        </p>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card role="alert" className="border-danger-border bg-danger-soft p-6">
        <p className="text-sm font-medium text-danger">{mapErrorMessage(error)}</p>
      </Card>
    );
  }

  const isSyncing = reorderMutation.isPending || parallelMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Process Workflow</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Drag sequential stages to reorder the sidebar and dashboard pipeline. Tick{' '}
            <span className="font-semibold text-ink">Parallel with previous</span> to merge two
            dependent stages and lock them in place.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isSyncing && (
            <Badge className="border-primary-border bg-primary-soft text-primary animate-[rdx-enter_150ms_ease-out]">
              Syncing sequence&hellip;
            </Badge>
          )}
          {!canManage && (
            <Badge className="border-warning-border bg-warning-soft text-warning">
              View-only access
            </Badge>
          )}
        </div>
      </div>

      {/* Live Order Stepper Preview */}
      <Card className="p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
          Live Order Stepper Preview
        </p>
        <ol className="flex flex-wrap items-center gap-2" aria-label="Order process preview">
          {stepGroups.map((group, groupIdx) => {
            const isPaired = group.isParallel && group.stages.length > 1;
            return (
              <Fragment key={group.parallelGroupId ?? `preview-${group.stepNumber}`}>
                <li
                  className={cn(
                    'flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold',
                    isPaired
                      ? 'border border-dashed border-primary-border bg-primary-soft text-primary'
                      : groupIdx === 0
                        ? 'bg-primary text-white'
                        : 'border border-border-subtle bg-surface-subtle text-ink-muted',
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-bold font-tabular',
                      groupIdx === 0 && !isPaired
                        ? 'bg-white/20 text-white'
                        : 'bg-surface text-ink ring-1 ring-border-subtle',
                    )}
                  >
                    {group.stepNumber}
                  </span>
                  {isPaired ? (
                    <span className="inline-flex items-center gap-1.5">
                      {group.stages.map((st) => st.label).join(' ∥ ')}
                    </span>
                  ) : (
                    <span>{group.stages[0]?.label}</span>
                  )}
                </li>
                {groupIdx < stepGroups.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
                )}
              </Fragment>
            );
          })}
        </ol>
      </Card>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'animate-[rdx-enter_200ms_ease-out] flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium',
            feedback.type === 'error'
              ? 'border-danger-border bg-danger-soft text-danger'
              : 'border-primary-border bg-primary-soft text-primary',
          )}
        >
          {feedback.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Stage Sequence Editor */}
      <Card className="p-4 sm:p-5">
        <div role="list" aria-label="Order process sequence editor" className="space-y-3">
          {stepGroups.map((group) => {
            const isPaired = group.isParallel && group.stages.length > 1;
            const renderStageRow = (stage: StageDefinitionDto) => {
              const idx = indexById.get(stage.id) ?? 0;
              const prev = idx > 0 ? orderedStages[idx - 1] : undefined;
              const next = idx < orderedStages.length - 1 ? orderedStages[idx + 1] : undefined;
              const canMoveUp = Boolean(!stage.isSequenceLocked && prev && !prev.isSequenceLocked);
              const canMoveDown = Boolean(
                !stage.isSequenceLocked && next && !next.isSequenceLocked,
              );

              let canToggleParallel = false;
              let disabledReason: string | undefined;
              if (stage.isParallel) {
                canToggleParallel = true;
              } else if (stage.isTerminal) {
                disabledReason = 'Final stage cannot be paired in parallel';
              } else if (idx === 0) {
                disabledReason = 'The first stage cannot pair with a previous stage';
              } else if (prev?.isTerminal) {
                disabledReason = 'Cannot pair with a final stage';
              } else if (prev?.isParallel) {
                disabledReason = `"${prev.label}" is already in a parallel pair`;
              } else {
                canToggleParallel = true;
              }

              return (
                <StageRow
                  key={stage.id}
                  stage={stage}
                  index={idx}
                  totalCount={orderedStages.length}
                  canManage={canManage}
                  canMoveUp={canMoveUp}
                  canMoveDown={canMoveDown}
                  canToggleParallel={canToggleParallel}
                  parallelDisabledReason={disabledReason}
                  isDropTarget={dropTargetId === stage.id && draggedId !== stage.id}
                  isBusy={parallelMutation.isPending}
                  savingTargetDaysId={savingTargetDaysId}
                  onDragStart={handleDragStart}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onDragEnd={handleDragEnd}
                  onMove={handleMove}
                  onToggleParallel={handleToggleParallel}
                  onSaveTargetDays={(id, days) => {
                    if (!Number.isInteger(days) || days < 1 || days > 365) {
                      setFeedback({
                        type: 'error',
                        text: 'Completion days must be a whole number between 1 and 365.',
                      });
                      return;
                    }
                    setFeedback(null);
                    setSavingTargetDaysId(id);
                    targetDaysMutation.mutate(
                      { stageId: id, targetDays: days },
                      {
                        onSuccess: () => {
                          setSavingTargetDaysId(null);
                          setFeedback({
                            type: 'success',
                            text: `Updated completion days for ${stage.label} to ${days} ${days === 1 ? 'day' : 'days'}.`,
                          });
                        },
                        onError: (err) => {
                          setSavingTargetDaysId(null);
                          setFeedback({ type: 'error', text: mapErrorMessage(err) });
                        },
                      },
                    );
                  }}
                />
              );
            };

            if (isPaired) {
              return (
                <div
                  key={group.parallelGroupId ?? `group-${group.stepNumber}`}
                  className="rounded-2xl border border-dashed border-primary-border bg-primary-soft/45 p-3 space-y-2.5"
                >
                  <div className="flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-primary">
                    <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Step {group.stepNumber} &middot; Parallel &amp; Dependent (Drag-and-drop
                      locked)
                    </span>
                  </div>
                  {group.stages.map(renderStageRow)}
                </div>
              );
            }

            return renderStageRow(group.stages[0]!);
          })}
        </div>
      </Card>
    </div>
  );
}
