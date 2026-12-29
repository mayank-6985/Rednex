import {
  type OrderProcessStepDto,
  type StageDefinitionDto,
  type StageStatusValue,
  groupOrderProcessFlowByStep,
  hasTerminalBeforeNonTerminal,
  normalizeOrderProcessSteps,
  toggleOrderStepParallel,
} from '@sanolet/contracts';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Clock,
  GitBranch,
  GripVertical,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Workflow,
} from 'lucide-react';
import { type DragEvent, Fragment, useCallback, useId, useMemo, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import { Badge, Card, Input, Select } from '@/shared/components/ui/primitives';
import { cn, STAGE_COLOR_STYLES } from '@/shared/lib/utils';

export interface OrderProcessFlowBuilderProps {
  value: OrderProcessStepDto[];
  catalogStages: readonly StageDefinitionDto[];
  onChange: (nextSteps: OrderProcessStepDto[]) => void;
  stageStatuses?: Readonly<Record<string, StageStatusValue>>;
  lockedDataKeys?: ReadonlySet<string>;
  onResetDefault?: () => void;
  disabled?: boolean;
  title?: string;
  description?: string;
}

function toOrderStepFromCatalog(
  stage: StageDefinitionDto,
  displayOrder: number,
): OrderProcessStepDto {
  return {
    stageKey: stage.key,
    label: stage.label,
    description: stage.description,
    sequence: displayOrder,
    displayOrder,
    isParallel: false,
    parallelGroupId: null,
    isTerminal: stage.isTerminal,
    isActive: stage.isActive,
    colorToken: stage.colorToken,
    targetDays: stage.isTerminal ? null : stage.targetDays,
    fields: stage.fields,
    startedAt: null,
    completedAt: null,
  };
}

export function OrderProcessFlowBuilder({
  value,
  catalogStages,
  onChange,
  stageStatuses,
  lockedDataKeys,
  onResetDefault,
  disabled = false,
  title = 'Order Process Flow',
  description = 'Customize which processes this order follows, adjust sequence order, pair parallel processes, and override target completion days.',
}: OrderProcessFlowBuilderProps) {
  const baseId = useId();
  const [selectedAddKey, setSelectedAddKey] = useState('');
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [flowError, setFlowError] = useState<string | null>(null);

  const selectedKeysSet = useMemo(() => new Set(value.map((s) => s.stageKey)), [value]);

  const completedKeysSet = useMemo(() => {
    const keys = new Set<string>();
    if (!stageStatuses) return keys;
    for (const [key, status] of Object.entries(stageStatuses)) {
      if (status === 'completed') keys.add(key);
    }
    return keys;
  }, [stageStatuses]);

  const availableCatalog = useMemo(
    () =>
      [...catalogStages]
        .filter((s) => s.isActive && !selectedKeysSet.has(s.key))
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [catalogStages, selectedKeysSet],
  );

  const effectiveAddKey = availableCatalog.some((s) => s.key === selectedAddKey)
    ? selectedAddKey
    : (availableCatalog[0]?.key ?? '');

  const stepGroups = useMemo(() => groupOrderProcessFlowByStep(value), [value]);

  const handleAddStep = useCallback(() => {
    if (!effectiveAddKey || disabled) return;
    const stageDef = availableCatalog.find((s) => s.key === effectiveAddKey);
    if (!stageDef) return;
    setFlowError(null);
    const nextStep = toOrderStepFromCatalog(stageDef, value.length + 1);
    const next = [...value];
    if (!nextStep.isTerminal) {
      const firstTerminalIdx = next.findIndex((s) => s.isTerminal);
      if (firstTerminalIdx >= 0) {
        next.splice(firstTerminalIdx, 0, nextStep);
      } else {
        next.push(nextStep);
      }
    } else {
      next.push(nextStep);
    }
    onChange(normalizeOrderProcessSteps(next));
  }, [availableCatalog, disabled, effectiveAddKey, onChange, value]);

  const handleRemoveStep = useCallback(
    (stageKey: string) => {
      if (disabled) return;
      if (completedKeysSet.has(stageKey) || lockedDataKeys?.has(stageKey)) return;
      setFlowError(null);
      const next = value.filter((s) => s.stageKey !== stageKey);
      onChange(normalizeOrderProcessSteps(next));
    },
    [completedKeysSet, disabled, lockedDataKeys, onChange, value],
  );

  const applyOrderedSwap = useCallback(
    (nextList: OrderProcessStepDto[]) => {
      const normalized = normalizeOrderProcessSteps(nextList);
      if (hasTerminalBeforeNonTerminal(normalized)) {
        setFlowError('Final dispatch steps must stay at the end of the process flow.');
        return;
      }
      const existingCompleted = value.filter((s) => completedKeysSet.has(s.stageKey));
      const nextCompleted = normalized.filter((s) => completedKeysSet.has(s.stageKey));
      const completedPreserved = existingCompleted.every(
        (step, idx) => nextCompleted[idx]?.stageKey === step.stageKey,
      );
      if (!completedPreserved) {
        setFlowError('Completed process steps cannot be reordered.');
        return;
      }
      setFlowError(null);
      onChange(normalized);
    },
    [completedKeysSet, onChange, value],
  );

  const handleMove = useCallback(
    (idx: number, delta: -1 | 1) => {
      if (disabled) return;
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= value.length) return;
      const current = value[idx]!;
      const neighbor = value[targetIdx]!;
      if (
        current.isParallel ||
        neighbor.isParallel ||
        current.isTerminal ||
        neighbor.isTerminal ||
        completedKeysSet.has(current.stageKey) ||
        completedKeysSet.has(neighbor.stageKey)
      ) {
        return;
      }
      const next = [...value];
      next[idx] = neighbor;
      next[targetIdx] = current;
      applyOrderedSwap(next);
    },
    [applyOrderedSwap, completedKeysSet, disabled, value],
  );

  const handleDropStep = useCallback(
    (sourceKey: string, targetKey: string) => {
      setDragKey(null);
      setDropTargetKey(null);
      if (disabled || !sourceKey || sourceKey === targetKey) return;
      const sourceIdx = value.findIndex((s) => s.stageKey === sourceKey);
      const targetIdx = value.findIndex((s) => s.stageKey === targetKey);
      if (sourceIdx === -1 || targetIdx === -1) return;
      const source = value[sourceIdx]!;
      const target = value[targetIdx]!;
      if (
        source.isParallel ||
        target.isParallel ||
        source.isTerminal ||
        target.isTerminal ||
        completedKeysSet.has(source.stageKey) ||
        completedKeysSet.has(target.stageKey)
      ) {
        setFlowError('Parallel, completed, or final stages cannot be reordered.');
        return;
      }
      const next = [...value];
      const [moved] = next.splice(sourceIdx, 1);
      if (!moved) return;
      next.splice(targetIdx, 0, moved);
      applyOrderedSwap(next);
    },
    [applyOrderedSwap, completedKeysSet, disabled, value],
  );

  const handleToggleParallel = useCallback(
    (stageKey: string, checked: boolean) => {
      if (disabled) return;
      const idx = value.findIndex((s) => s.stageKey === stageKey);
      if (checked && idx > 0 && completedKeysSet.has(value[idx - 1]!.stageKey)) {
        setFlowError('Cannot pair a process with an already completed previous stage.');
        return;
      }
      const result = toggleOrderStepParallel(value, stageKey, checked, completedKeysSet);
      if (!result.ok) {
        setFlowError(result.message);
        return;
      }
      setFlowError(null);
      onChange(result.steps);
    },
    [completedKeysSet, disabled, onChange, value],
  );

  const handleTargetDaysChange = useCallback(
    (stageKey: string, raw: string) => {
      if (disabled) return;
      setFlowError(null);
      const trimmed = raw.trim();
      let nextDays: number | null = null;
      if (trimmed !== '') {
        const parsed = Number.parseInt(trimmed, 10);
        if (!Number.isFinite(parsed) || parsed < 1) return;
        nextDays = Math.min(365, parsed);
      }
      onChange(
        value.map((step) =>
          step.stageKey === stageKey ? { ...step, targetDays: nextDays } : step,
        ),
      );
    },
    [disabled, onChange, value],
  );

  const addSelectId = `${baseId}-add-process`;

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            <Workflow className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{title}</span>
          </h2>
          <p className="mt-0.5 text-xs text-ink-subtle">{description}</p>
        </div>
        {onResetDefault && catalogStages.some((s) => s.isActive) && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setFlowError(null);
              onResetDefault();
            }}
            disabled={disabled}
            className="min-h-[44px] shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to Default Flow
          </Button>
        )}
      </div>

      {flowError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{flowError}</span>
        </div>
      )}

      {stepGroups.length > 0 && (
        <div className="rounded-xl border border-border-subtle bg-surface-subtle/60 p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
            Sequence Preview ({stepGroups.length} {stepGroups.length === 1 ? 'step' : 'steps'})
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {stepGroups.map((group, groupIdx) => (
              <Fragment key={`preview-${group.stepNumber}`}>
                <div
                  className={cn(
                    'flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs',
                    group.isParallel
                      ? 'border-primary-border bg-primary-soft/60 text-primary'
                      : 'border-border-subtle bg-surface text-ink',
                  )}
                >
                  <span className="font-mono text-[11px] font-bold font-tabular text-ink-subtle">
                    #{group.stepNumber}
                  </span>
                  {group.stages.map((st, sIdx) => (
                    <Fragment key={st.stageKey}>
                      {sIdx > 0 && (
                        <GitBranch className="h-3 w-3 text-primary" aria-hidden="true" />
                      )}
                      <span className="font-semibold">{st.label}</span>
                    </Fragment>
                  ))}
                  {group.isParallel && (
                    <Badge className="border-primary-border bg-surface text-primary text-[10px]">
                      {group.stages.length} Parallel
                    </Badge>
                  )}
                </div>
                {groupIdx < stepGroups.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                )}
              </Fragment>
            ))}
          </div>
        </div>
      )}

      {value.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle/50 p-5 text-center">
          <p className="text-sm font-semibold text-ink">No processes selected for this order</p>
          <p className="mt-1 text-xs text-ink-subtle">
            {availableCatalog.length > 0
              ? 'Select a process below to add steps, or leave empty to start as Unassigned.'
              : 'Create processes in Process Builder first, or leave empty to start as Unassigned.'}
          </p>
        </div>
      ) : (
        <div role="list" aria-label="Order process steps" className="space-y-2.5">
          {value.map((step, idx) => {
            const tone = STAGE_COLOR_STYLES[step.colorToken];
            const prevStep = idx > 0 ? value[idx - 1] : undefined;
            const nextStep = idx < value.length - 1 ? value[idx + 1] : undefined;
            const isCompleted = completedKeysSet.has(step.stageKey);
            const hasSavedData = Boolean(lockedDataKeys?.has(step.stageKey));
            const stepStatus = stageStatuses?.[step.stageKey];
            const prevCompleted = Boolean(prevStep && completedKeysSet.has(prevStep.stageKey));
            const isPairedWithPrevious = Boolean(
              step.isParallel &&
              prevStep &&
              step.parallelGroupId &&
              prevStep.parallelGroupId === step.parallelGroupId &&
              !prevStep.isTerminal,
            );
            const canReorderStep =
              !disabled && !isCompleted && !step.isTerminal && !step.isParallel;
            const canMoveUp =
              canReorderStep &&
              idx > 0 &&
              !prevCompleted &&
              !prevStep?.isParallel &&
              !prevStep?.isTerminal;
            const canMoveDown =
              canReorderStep &&
              idx < value.length - 1 &&
              !nextStep?.isTerminal &&
              !nextStep?.isParallel &&
              !completedKeysSet.has(nextStep?.stageKey ?? '');
            const canToggleParallelHere =
              !disabled &&
              !isCompleted &&
              !step.isTerminal &&
              idx > 0 &&
              !prevStep?.isTerminal &&
              !prevCompleted;
            const canRemove = !disabled && !isCompleted && !hasSavedData;
            const parallelId = `${baseId}-parallel-${step.stageKey}`;
            const slaId = `${baseId}-sla-${step.stageKey}`;

            return (
              // Keyboard reordering is provided via the adjacent Move Up / Move Down buttons (WCAG AA).
              // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
              <div
                key={step.stageKey}
                role="listitem"
                data-testid={`order-flow-step-${step.stageKey}`}
                draggable={canReorderStep}
                onDragStart={(e: DragEvent<HTMLDivElement>) => {
                  if (!canReorderStep) {
                    e.preventDefault();
                    return;
                  }
                  e.dataTransfer.setData('text/plain', step.stageKey);
                  e.dataTransfer.effectAllowed = 'move';
                  setDragKey(step.stageKey);
                }}
                onDragOver={(e: DragEvent<HTMLDivElement>) => {
                  if (!canReorderStep) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDropTargetKey(step.stageKey);
                }}
                onDrop={(e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault();
                  const source = e.dataTransfer.getData('text/plain') || dragKey || '';
                  handleDropStep(source, step.stageKey);
                }}
                onDragEnd={() => {
                  setDragKey(null);
                  setDropTargetKey(null);
                }}
                className={cn(
                  'flex flex-col gap-3 rounded-xl border bg-surface p-3.5 transition-colors lg:flex-row lg:items-center lg:justify-between',
                  dropTargetKey === step.stageKey
                    ? 'border-primary-accent ring-2 ring-primary-border bg-primary-soft/40'
                    : step.isParallel
                      ? 'border-primary-border/80'
                      : 'border-border-subtle',
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    aria-hidden="true"
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                      canReorderStep
                        ? 'bg-primary-soft text-primary'
                        : 'bg-surface-subtle text-ink-subtle',
                    )}
                  >
                    {canReorderStep ? (
                      <GripVertical className="h-4 w-4" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                  </div>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-subtle font-mono text-xs font-bold text-ink ring-1 ring-border-subtle font-tabular">
                    {step.sequence}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn('h-2.5 w-2.5 rounded-full shrink-0', tone.dot)}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-ink">{step.label}</span>
                      {step.isTerminal && (
                        <Badge className="border-success-border bg-success-soft text-success">
                          Final Stage
                        </Badge>
                      )}
                      {step.isParallel && (
                        <Badge className="border-primary-border bg-primary-soft text-primary">
                          <GitBranch className="h-3 w-3" aria-hidden="true" />
                          Parallel Step
                        </Badge>
                      )}
                      {isCompleted && (
                        <Badge className="border-success-border bg-success-soft text-success">
                          Completed &middot; Locked
                        </Badge>
                      )}
                      {!isCompleted && stepStatus === 'in_progress' && (
                        <Badge className="border-primary-border bg-primary-soft text-primary">
                          In Progress
                        </Badge>
                      )}
                      {!isCompleted && hasSavedData && (
                        <Badge className="border-warning-border bg-warning-soft text-warning">
                          Saved Data
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-subtle">
                      {step.fields.length} {step.fields.length === 1 ? 'field' : 'fields'}
                      {step.description ? ` · ${step.description}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
                  {!step.isTerminal && (
                    <div className="flex items-center gap-1.5">
                      <label htmlFor={slaId} className="sr-only">
                        Target days for {step.label}
                      </label>
                      <Clock className="h-3.5 w-3.5 text-ink-subtle" aria-hidden="true" />
                      <Input
                        id={slaId}
                        type="number"
                        min={1}
                        max={365}
                        placeholder="SLA"
                        value={step.targetDays ?? ''}
                        disabled={disabled}
                        onChange={(e) => handleTargetDaysChange(step.stageKey, e.target.value)}
                        className="min-h-[44px] w-20 px-2.5 text-center font-mono text-xs font-tabular"
                      />
                      <span className="text-xs text-ink-subtle">days</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <Checkbox
                      id={parallelId}
                      checked={isPairedWithPrevious}
                      disabled={!canToggleParallelHere}
                      onCheckedChange={(checked) =>
                        handleToggleParallel(step.stageKey, checked === true)
                      }
                      aria-label={`Parallel with previous for ${step.label}`}
                    />
                    <label
                      htmlFor={parallelId}
                      title={
                        prevStep?.isParallel
                          ? `Join ${prevStep.label}'s parallel group (supports 3+ parallel processes)`
                          : 'Run alongside the process above'
                      }
                      className={cn(
                        'inline-flex min-h-[44px] items-center text-xs font-medium select-none',
                        canToggleParallelHere ? 'cursor-pointer text-ink' : 'text-ink-subtle',
                      )}
                    >
                      Parallel with previous
                    </label>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleMove(idx, -1)}
                      disabled={!canMoveUp}
                      aria-label={`Move ${step.label} up`}
                      className="min-h-[44px] min-w-[44px] px-2.5"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleMove(idx, 1)}
                      disabled={!canMoveDown}
                      aria-label={`Move ${step.label} down`}
                      className="min-h-[44px] min-w-[44px] px-2.5"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveStep(step.stageKey)}
                      disabled={!canRemove}
                      aria-label={`Remove ${step.label}`}
                      className="min-h-[44px] min-w-[44px] px-2.5 text-danger hover:bg-danger-soft disabled:text-ink-subtle"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {availableCatalog.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border-subtle pt-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor={addSelectId} className="mb-1 block text-xs font-semibold text-ink">
              Add process from Process Builder
            </label>
            <Select
              id={addSelectId}
              value={effectiveAddKey}
              onChange={(e) => setSelectedAddKey(e.target.value)}
              disabled={disabled}
              className="min-h-[44px]"
            >
              {availableCatalog.map((stage) => (
                <option key={stage.key} value={stage.key}>
                  {stage.label}
                  {stage.isTerminal ? ' (Final stage)' : ''}
                </option>
              ))}
            </Select>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={handleAddStep}
            disabled={disabled || !effectiveAddKey}
            className="min-h-[44px] shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Process
          </Button>
        </div>
      )}
    </Card>
  );
}
