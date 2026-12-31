import {
  getProcessReadPermission,
  getProcessUpdatePermission,
  type ProcessFieldDefinition,
  PERMISSIONS,
  type StageColorToken,
  type StageDefinitionDto,
  slugifyProcessKey,
  validateAndApplyReorder,
} from '@sanolet/contracts';
import {
  Archive,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Clock,
  GitBranch,
  GripVertical,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Workflow,
} from 'lucide-react';
import { type DragEvent, Fragment, memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { useRoles, useUpdateRole } from '@/features/roles/hooks/useRoles';
import {
  useCreateStage,
  useDeleteStage,
  useReorderStages,
  useStages,
  useToggleStageParallel,
  useUpdateStage,
  useUpdateStageTargetDays,
} from '../hooks/useStages';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/Dialog';
import { Badge, Card, Input, Skeleton } from '@/shared/components/ui/primitives';
import { useToast } from '@/shared/components/ui/Toast';
import { cn, mapErrorMessage, STAGE_COLOR_STYLES } from '@/shared/lib/utils';
import { ProcessEditorDialog, type ProcessEditorSubmitOptions } from './ProcessEditorDialog';

interface StageRowProps {
  stage: StageDefinitionDto;
  index: number;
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
  onEdit: (stage: StageDefinitionDto) => void;
  onArchive: (stage: StageDefinitionDto) => void;
  onDelete: (stage: StageDefinitionDto) => void;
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
  onEdit,
  onArchive,
  onDelete,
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

  const fieldCount = stage.fields?.length ?? 0;
  const orderCount = stage.orderCount ?? 0;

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
        'flex flex-col gap-3 rounded-xl border bg-surface p-3.5 transition-all duration-200 ease-out xl:flex-row xl:items-center xl:justify-between',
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
            <Badge className="border-border-subtle bg-surface-subtle text-ink-muted">
              {fieldCount} {fieldCount === 1 ? 'field' : 'fields'}
            </Badge>
            {orderCount > 0 && (
              <Badge className="border-info-border bg-info-soft text-info">
                {orderCount} {orderCount === 1 ? 'order' : 'orders'}
              </Badge>
            )}
            {stage.isTerminal && (
              <Badge className="border-success-border bg-success-soft text-success">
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
            {stage.description
              ? stage.description
              : stage.targetDays !== null
                ? `Target SLA: ${stage.targetDays} ${stage.targetDays === 1 ? 'day' : 'days'}`
                : stage.isTerminal
                  ? 'Completes order — stays fixed at end of pipeline'
                  : 'No SLA target configured'}
            {index === 0 && !stage.isParallel ? ' · Starting process' : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 xl:justify-end">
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
          {canManage && (
            <>
              <button
                type="button"
                aria-label={`Edit ${stage.label}`}
                title={`Edit ${stage.label} and fields`}
                disabled={isBusy}
                onClick={() => onEdit(stage)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-muted transition-all duration-150 ease-out hover:border-primary-border hover:bg-primary-soft hover:text-primary active:scale-95 disabled:opacity-35 cursor-pointer"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Archive ${stage.label}`}
                title={`Archive ${stage.label}`}
                disabled={isBusy}
                onClick={() => onArchive(stage)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-muted transition-all duration-150 ease-out hover:border-warning-border hover:bg-warning-soft hover:text-warning active:scale-95 disabled:opacity-35 cursor-pointer"
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${stage.label}`}
                title={`Delete ${stage.label}`}
                disabled={isBusy}
                onClick={() => onDelete(stage)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border-subtle bg-surface text-danger transition-all duration-150 ease-out hover:border-danger-border hover:bg-danger-soft active:scale-95 disabled:opacity-35 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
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
  const { toast } = useToast();
  const { isLoading: authLoading } = useAuth();
  const canRead = usePermission(PERMISSIONS.WORKFLOW_READ);
  const canManage = usePermission(PERMISSIONS.WORKFLOW_MANAGE);
  const canManageRoles = usePermission(PERMISSIONS.ROLES_MANAGE);
  const { stages, stepGroups, isLoading, isError, error } = useStages(canRead || canManage);
  const rolesQuery = useRoles(canManage && canManageRoles);
  const createMutation = useCreateStage();
  const updateMutation = useUpdateStage();
  const updateRoleMutation = useUpdateRole();
  const deleteMutation = useDeleteStage();
  const reorderMutation = useReorderStages();
  const parallelMutation = useToggleStageParallel();
  const targetDaysMutation = useUpdateStageTargetDays();

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [savingTargetDaysId, setSavingTargetDaysId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<StageDefinitionDto | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<StageDefinitionDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StageDefinitionDto | null>(null);

  const orderedStages = useMemo(
    () => [...stages].sort((a, b) => a.displayOrder - b.displayOrder),
    [stages],
  );

  const activeStages = useMemo(
    () => orderedStages.filter((stage) => stage.isActive),
    [orderedStages],
  );

  const archivedStages = useMemo(
    () => orderedStages.filter((stage) => !stage.isActive),
    [orderedStages],
  );

  const indexById = useMemo(
    () => new Map(orderedStages.map((stage, idx) => [stage.id, idx])),
    [orderedStages],
  );

  const activeIndexById = useMemo(
    () => new Map(activeStages.map((stage, idx) => [stage.id, idx])),
    [activeStages],
  );

  const commitReorder = useCallback(
    (nextIds: string[], successMessage: string) => {
      const check = validateAndApplyReorder(orderedStages, nextIds);
      if (!check.ok) {
        toast.error(check.message);
        return;
      }
      reorderMutation.mutate(nextIds, {
        onSuccess: () => {
          toast.success(successMessage);
        },
        onError: (err) => {
          toast.error(mapErrorMessage(err));
        },
      });
    },
    [orderedStages, reorderMutation, toast],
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
        toast.error('Parallel and final stages are locked and cannot be reordered.');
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
    [draggedId, indexById, orderedStages, commitReorder, toast],
  );

  const handleMove = useCallback(
    (stageId: string, delta: -1 | 1) => {
      const activeIdx = activeIndexById.get(stageId);
      if (activeIdx === undefined) return;
      const neighborStage = activeStages[activeIdx + delta];
      if (!neighborStage) return;

      const sourceIdx = indexById.get(stageId);
      const targetIdx = indexById.get(neighborStage.id);
      if (sourceIdx === undefined || targetIdx === undefined) return;

      const next = [...orderedStages];
      const current = next[sourceIdx]!;
      next[sourceIdx] = next[targetIdx]!;
      next[targetIdx] = current;

      commitReorder(
        next.map((s) => s.id),
        `Moved "${current.label}" — sidebar and dashboard updated.`,
      );
    },
    [activeIndexById, activeStages, indexById, orderedStages, commitReorder],
  );

  const applyRoleAccessChanges = useCallback(
    async (
      stageKey: string,
      roleAccess: Record<string, 'none' | 'read' | 'update'> | undefined,
    ) => {
      if (!canManageRoles || !roleAccess) return;
      const rolesList = rolesQuery.data ?? [];
      const readPerm = getProcessReadPermission(stageKey);
      const updatePerm = getProcessUpdatePermission(stageKey);
      const updates: Promise<unknown>[] = [];

      for (const role of rolesList) {
        const desired = roleAccess[role.id];
        if (!desired) continue;
        const nextSet = new Set(role.permissions);
        const hadRead = nextSet.has(readPerm);
        const hadUpdate = nextSet.has(updatePerm);
        const wantsRead = desired === 'read' || desired === 'update';
        const wantsUpdate = desired === 'update';
        if (hadRead === wantsRead && hadUpdate === wantsUpdate) continue;

        if (wantsRead) nextSet.add(readPerm);
        else nextSet.delete(readPerm);
        if (wantsUpdate) nextSet.add(updatePerm);
        else nextSet.delete(updatePerm);

        updates.push(
          updateRoleMutation.mutateAsync({
            roleId: role.id,
            payload: { permissions: Array.from(nextSet), description: role.description },
          }),
        );
      }

      if (updates.length > 0) {
        await Promise.all(updates);
      }
    },
    [canManageRoles, rolesQuery.data, updateRoleMutation],
  );

  const handleToggleParallel = useCallback(
    (stageId: string, nextChecked: boolean) => {
      const stage = orderedStages.find((s) => s.id === stageId);
      parallelMutation.mutate(
        { stageId, isParallel: nextChecked },
        {
          onSuccess: () => {
            toast.success(
              nextChecked
                ? `"${stage?.label ?? 'Process'}" added to parallel group and locked from dragging.`
                : `"${stage?.label ?? 'Process'}" unlocked back to sequential order.`,
            );
          },
          onError: (err) => {
            toast.error(mapErrorMessage(err));
          },
        },
      );
    },
    [orderedStages, parallelMutation, toast],
  );

  const openCreateDialog = useCallback(() => {
    setEditingStage(null);
    setEditorError(null);
    setEditorOpen(true);
  }, []);

  const openEditDialog = useCallback((stage: StageDefinitionDto) => {
    setEditingStage(stage);
    setEditorError(null);
    setEditorOpen(true);
  }, []);

  const handleCreateSubmit = useCallback(
    (
      payload: {
        label: string;
        description: string;
        colorToken: StageColorToken;
        targetDays: number | null;
        isTerminal: boolean;
        showInSidebar: boolean;
        fields: ProcessFieldDefinition[];
      },
      options?: ProcessEditorSubmitOptions,
    ) => {
      setEditorError(null);
      createMutation.mutate(payload, {
        onSuccess: (updatedStages) => {
          const targetKey = slugifyProcessKey(payload.label);
          const createdStage =
            updatedStages.find((s) => s.key === targetKey) ??
            updatedStages.find((s) => s.label === payload.label);
          void applyRoleAccessChanges(createdStage?.key ?? targetKey, options?.roleAccess)
            .then(() => {
              setEditorOpen(false);
              toast.success(
                `Created process "${payload.label}" — available in sidebar, dashboard, and Users & Roles.`,
              );
            })
            .catch((err) => {
              const msg = mapErrorMessage(err);
              setEditorError(msg);
              toast.error(msg);
            });
        },
        onError: (err) => setEditorError(mapErrorMessage(err)),
      });
    },
    [createMutation, applyRoleAccessChanges, toast],
  );

  const handleUpdateSubmit = useCallback(
    (
      stageId: string,
      payload: {
        label: string;
        description: string;
        colorToken: StageColorToken;
        targetDays: number | null;
        isTerminal: boolean;
        showInSidebar: boolean;
        fields: ProcessFieldDefinition[];
        version: number;
      },
      options?: ProcessEditorSubmitOptions,
    ) => {
      setEditorError(null);
      updateMutation.mutate(
        { stageId, payload },
        {
          onSuccess: (updatedStages) => {
            const stageKey =
              updatedStages.find((s) => s.id === stageId)?.key ?? editingStage?.key ?? '';
            void applyRoleAccessChanges(stageKey, options?.roleAccess)
              .then(() => {
                setEditorOpen(false);
                setEditingStage(null);
                toast.success(`Updated process "${payload.label}".`);
              })
              .catch((err) => {
                const msg = mapErrorMessage(err);
                setEditorError(msg);
                toast.error(msg);
              });
          },
          onError: (err) => setEditorError(mapErrorMessage(err)),
        },
      );
    },
    [updateMutation, applyRoleAccessChanges, editingStage, toast],
  );

  const handleArchiveToggle = useCallback(
    (stage: StageDefinitionDto, nextActive: boolean) => {
      updateMutation.mutate(
        {
          stageId: stage.id,
          payload: { isActive: nextActive, version: stage.version },
        },
        {
          onSuccess: () => {
            setArchiveTarget(null);
            setDeleteTarget(null);
            toast.success(
              nextActive
                ? `Restored process "${stage.label}".`
                : `Archived process "${stage.label}". Historical order data is preserved.`,
            );
          },
          onError: (err) => {
            toast.error(mapErrorMessage(err));
          },
        },
      );
    },
    [updateMutation, toast],
  );

  const handleConfirmDelete = useCallback(() => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, {
      onSuccess: () => {
        const name = deleteTarget.label;
        setDeleteTarget(null);
        toast.success(`Deleted process "${name}".`);
      },
      onError: (err) => {
        toast.error(mapErrorMessage(err));
      },
    });
  }, [deleteTarget, deleteMutation, toast]);

  const handleDragStart = useCallback((id: string) => setDraggedId(id), []);
  const handleDragOver = useCallback((id: string) => setDropTargetId(id), []);
  const handleDragEnd = useCallback(() => {
    setDraggedId(null);
    setDropTargetId(null);
  }, []);

  if (authLoading || isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading process builder">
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
          You do not have permission to view process builder configuration.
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

  const isSyncing =
    reorderMutation.isPending ||
    parallelMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Process Builder</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Create custom processes with your own labels, input types, mandatory rules, and dropdown
            options, then drag them to arrange the order pipeline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {isSyncing && (
            <Badge className="border-primary-border bg-primary-soft text-primary animate-[snl-enter_150ms_ease-out]">
              Syncing&hellip;
            </Badge>
          )}
          {!canManage && (
            <Badge className="border-warning-border bg-warning-soft text-warning">
              View-only access
            </Badge>
          )}
          {canManage && (
            <Button type="button" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Process
            </Button>
          )}
        </div>
      </div>

      {/* Live Order Stepper Preview */}
      {stepGroups.length > 0 && (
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
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-ink-subtle"
                      aria-hidden="true"
                    />
                  )}
                </Fragment>
              );
            })}
          </ol>
        </Card>
      )}

      {/* Active Processes */}
      <Card className="p-4 sm:p-5">
        {activeStages.length === 0 ? (
          <div className="mx-auto max-w-md py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <Workflow className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-ink">No processes configured yet</h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              Build your manufacturing workflow by creating processes with custom text, number,
              dropdown, checkbox, date, yes/no, and remarks fields.
            </p>
            {canManage && (
              <Button type="button" className="mt-5" onClick={openCreateDialog}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create your first process
              </Button>
            )}
          </div>
        ) : (
          <div role="list" aria-label="Order process sequence editor" className="space-y-3">
            {stepGroups.map((group) => {
              const isPaired = group.isParallel && group.stages.length > 1;
              const renderStageRow = (stage: StageDefinitionDto) => {
                const idx = activeIndexById.get(stage.id) ?? 0;
                const prev = idx > 0 ? activeStages[idx - 1] : undefined;
                const next = idx < activeStages.length - 1 ? activeStages[idx + 1] : undefined;
                const canMoveUp = Boolean(
                  !stage.isSequenceLocked && prev && !prev.isSequenceLocked,
                );
                const canMoveDown = Boolean(
                  !stage.isSequenceLocked && next && !next.isSequenceLocked,
                );

                let canToggleParallel = false;
                let disabledReason: string | undefined;
                if (stage.isParallel) {
                  canToggleParallel = true;
                } else if (stage.isTerminal) {
                  disabledReason = 'Final stage cannot join a parallel group';
                } else if (idx === 0) {
                  disabledReason = 'The first process cannot pair with a previous process';
                } else if (prev?.isTerminal) {
                  disabledReason = 'Cannot pair with a final stage';
                } else {
                  canToggleParallel = true;
                }

                return (
                  <StageRow
                    key={stage.id}
                    stage={stage}
                    index={idx}
                    canManage={canManage}
                    canMoveUp={canMoveUp}
                    canMoveDown={canMoveDown}
                    canToggleParallel={canToggleParallel}
                    parallelDisabledReason={disabledReason}
                    isDropTarget={dropTargetId === stage.id && draggedId !== stage.id}
                    isBusy={isSyncing}
                    savingTargetDaysId={savingTargetDaysId}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                    onDragEnd={handleDragEnd}
                    onMove={handleMove}
                    onToggleParallel={handleToggleParallel}
                    onEdit={openEditDialog}
                    onArchive={(st) => setArchiveTarget(st)}
                    onDelete={(st) => setDeleteTarget(st)}
                    onSaveTargetDays={(id, days) => {
                      if (!Number.isInteger(days) || days < 1 || days > 365) {
                        toast.error('Completion days must be a whole number between 1 and 365.');
                        return;
                      }
                      setSavingTargetDaysId(id);
                      targetDaysMutation.mutate(
                        { stageId: id, targetDays: days },
                        {
                          onSuccess: () => {
                            setSavingTargetDaysId(null);
                            toast.success(
                              `Updated completion days for ${stage.label} to ${days} ${days === 1 ? 'day' : 'days'}.`,
                            );
                          },
                          onError: (err) => {
                            setSavingTargetDaysId(null);
                            toast.error(mapErrorMessage(err));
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
                        Step {group.stepNumber} &middot; {group.stages.length} Parallel Processes
                        (Drag-and-drop locked)
                      </span>
                    </div>
                    {group.stages.map(renderStageRow)}
                  </div>
                );
              }

              return renderStageRow(group.stages[0]!);
            })}
          </div>
        )}
      </Card>

      {/* Archived Processes */}
      {archivedStages.length > 0 && (
        <Card className="p-4 sm:p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Archived Processes ({archivedStages.length})
            </h2>
            <p className="text-xs text-ink-subtle">
              Hidden from sidebar and new orders, while historical order records remain intact.
            </p>
          </div>
          <div className="space-y-2">
            {archivedStages.map((stage) => {
              const orderCount = stage.orderCount ?? 0;
              return (
                <div
                  key={stage.id}
                  data-testid={`archived-stage-${stage.key}`}
                  className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-subtle/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'h-2.5 w-2.5 rounded-full opacity-60',
                          STAGE_COLOR_STYLES[stage.colorToken].dot,
                        )}
                        aria-hidden="true"
                      />
                      <p className="text-sm font-semibold text-ink-muted">{stage.label}</p>
                      <Badge className="border-border-subtle bg-surface text-ink-subtle">
                        Archived
                      </Badge>
                      {orderCount > 0 && (
                        <Badge className="border-info-border bg-info-soft text-info">
                          {orderCount} {orderCount === 1 ? 'order' : 'orders'}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={isSyncing}
                        onClick={() => handleArchiveToggle(stage, true)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Restore
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isSyncing}
                        onClick={() => setDeleteTarget(stage)}
                        className="text-danger hover:bg-danger-soft"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <ProcessEditorDialog
        open={editorOpen}
        onOpenChange={(next) => {
          setEditorOpen(next);
          if (!next) setEditorError(null);
        }}
        editingStage={editingStage}
        roles={rolesQuery.data}
        canAssignRoles={canManageRoles}
        isSubmitting={
          createMutation.isPending || updateMutation.isPending || updateRoleMutation.isPending
        }
        serverError={editorError}
        onSubmitCreate={handleCreateSubmit}
        onSubmitUpdate={handleUpdateSubmit}
      />

      {/* Archive Confirmation Dialog */}
      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
      >
        <DialogContent>
          <DialogTitle>Archive &ldquo;{archiveTarget?.label ?? 'process'}&rdquo;?</DialogTitle>
          <DialogDescription>
            Archiving hides this process from the navigation sidebar and new orders while preserving
            historical order records
            {archiveTarget && (archiveTarget.orderCount ?? 0) > 0
              ? ` (${archiveTarget.orderCount} ${archiveTarget.orderCount === 1 ? 'order references' : 'orders reference'} this step)`
              : ''}
            . You can restore it anytime from Archived Processes.
          </DialogDescription>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setArchiveTarget(null)}>
              Cancel
            </Button>
            {archiveTarget && (
              <Button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() => handleArchiveToggle(archiveTarget, false)}
              >
                <Archive className="h-4 w-4" aria-hidden="true" />
                {updateMutation.isPending ? 'Archiving...' : 'Archive process'}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete / Archive Guard Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogTitle>
            {deleteTarget && (deleteTarget.orderCount ?? 0) > 0
              ? `Cannot delete "${deleteTarget.label}"`
              : `Delete "${deleteTarget?.label ?? 'process'}"?`}
          </DialogTitle>
          <DialogDescription>
            {deleteTarget && (deleteTarget.orderCount ?? 0) > 0 ? (
              <>
                {deleteTarget.orderCount}{' '}
                {deleteTarget.orderCount === 1
                  ? 'existing order references'
                  : 'existing orders reference'}{' '}
                this process. To protect historical order records, deleting is blocked. You can
                archive it instead to hide it from the active pipeline.
              </>
            ) : (
              'No orders reference this process yet. Deleting it will permanently remove its fields and associated role permissions.'
            )}
          </DialogDescription>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            {deleteTarget && (deleteTarget.orderCount ?? 0) > 0 ? (
              deleteTarget.isActive ? (
                <Button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={() => handleArchiveToggle(deleteTarget, false)}
                >
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  Archive instead
                </Button>
              ) : null
            ) : (
              <Button
                type="button"
                variant="danger"
                disabled={deleteMutation.isPending}
                onClick={handleConfirmDelete}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete permanently'}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
