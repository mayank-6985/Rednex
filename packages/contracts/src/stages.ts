import { z } from 'zod';
import { type ApiErrorCode } from './common.js';
import { PermissionSchema } from './permissions.js';

export const StageColorTokenSchema = z.enum([
  'teal',
  'indigo',
  'sky',
  'amber',
  'violet',
  'emerald',
  'slate',
  'rose',
  'cyan',
  'orange',
]);
export type StageColorToken = z.infer<typeof StageColorTokenSchema>;

export const StageDefinitionDtoSchema = z.object({
  id: z.string().min(1),
  key: z.string().regex(/^[a-z][a-z0-9_]{1,40}$/),
  label: z.string().trim().min(1).max(50),
  sequence: z.number().int().min(1),
  displayOrder: z.number().int().min(1),
  isParallel: z.boolean(),
  parallelGroupId: z.string().min(1).nullable(),
  isSequenceLocked: z.boolean(),
  isSystem: z.boolean(),
  isTerminal: z.boolean(),
  isActive: z.boolean(),
  showInSidebar: z.boolean(),
  sidebarPath: z.string().min(1).max(120),
  requiredPermission: PermissionSchema,
  colorToken: StageColorTokenSchema,
  targetDays: z.number().int().min(0).max(365).nullable(),
  version: z.number().int().min(0),
});
export type StageDefinitionDto = z.infer<typeof StageDefinitionDtoSchema>;

export const ReorderStagesInputSchema = z
  .object({
    orderedIds: z.array(z.string().min(1)).min(1),
    version: z.number().int().min(0).optional(),
  })
  .strict();
export type ReorderStagesInput = z.infer<typeof ReorderStagesInputSchema>;

export const ToggleStageParallelInputSchema = z
  .object({
    isParallel: z.boolean(),
  })
  .strict();
export type ToggleStageParallelInput = z.infer<typeof ToggleStageParallelInputSchema>;

export const UpdateStageTargetDaysInputSchema = z
  .object({
    targetDays: z.number().int().min(1).max(365),
  })
  .strict();
export type UpdateStageTargetDaysInput = z.infer<typeof UpdateStageTargetDaysInputSchema>;

export const StageSlaStateSchema = z.enum(['on_track', 'due_soon', 'overdue', 'completed']);
export type StageSlaState = z.infer<typeof StageSlaStateSchema>;

export interface StageSlaEvaluation {
  dueAt: string | null;
  daysRemaining: number | null;
  overdueDays: number;
  state: StageSlaState;
  badgeLabel: string | null;
  badgeTone: 'warning' | 'danger' | 'neutral' | null;
}

const MS_PER_DAY = 86_400_000;

function toUtcDayEpoch(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/**
 * Computes deadline & overdue state from a stage start timestamp and planned completion days.
 * Warning threshold: `<= 2` days remaining (`Due in X days` / `Due today`).
 */
export function computeStageSlaStatus(
  stageStartedAt: string | Date | null | undefined,
  completionDays: number | null | undefined,
  orderStatus: 'ACTIVE' | 'DISPATCHED' | 'CANCELLED',
  now: Date = new Date(),
): StageSlaEvaluation {
  if (orderStatus !== 'ACTIVE') {
    return {
      dueAt: null,
      daysRemaining: null,
      overdueDays: 0,
      state: 'completed',
      badgeLabel: null,
      badgeTone: null,
    };
  }
  if (!stageStartedAt || completionDays === null || completionDays === undefined) {
    return {
      dueAt: null,
      daysRemaining: null,
      overdueDays: 0,
      state: 'on_track',
      badgeLabel: null,
      badgeTone: null,
    };
  }

  const startDate = stageStartedAt instanceof Date ? stageStartedAt : new Date(stageStartedAt);
  if (Number.isNaN(startDate.getTime())) {
    return {
      dueAt: null,
      daysRemaining: null,
      overdueDays: 0,
      state: 'on_track',
      badgeLabel: null,
      badgeTone: null,
    };
  }

  const dueDate = new Date(startDate.getTime() + completionDays * MS_PER_DAY);
  const diffDays = Math.round((toUtcDayEpoch(dueDate) - toUtcDayEpoch(now)) / MS_PER_DAY);

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      dueAt: dueDate.toISOString(),
      daysRemaining: diffDays,
      overdueDays,
      state: 'overdue',
      badgeLabel: `Overdue by ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'}`,
      badgeTone: 'danger',
    };
  }

  if (diffDays === 0) {
    return {
      dueAt: dueDate.toISOString(),
      daysRemaining: 0,
      overdueDays: 0,
      state: 'due_soon',
      badgeLabel: 'Due today',
      badgeTone: 'warning',
    };
  }

  const unit = diffDays === 1 ? 'day' : 'days';
  if (diffDays <= 2) {
    return {
      dueAt: dueDate.toISOString(),
      daysRemaining: diffDays,
      overdueDays: 0,
      state: 'due_soon',
      badgeLabel: `Due in ${diffDays} ${unit}`,
      badgeTone: 'warning',
    };
  }

  return {
    dueAt: dueDate.toISOString(),
    daysRemaining: diffDays,
    overdueDays: 0,
    state: 'on_track',
    badgeLabel: `Due in ${diffDays} ${unit}`,
    badgeTone: 'neutral',
  };
}

export interface PipelineStepGroup {
  stepNumber: number;
  isParallel: boolean;
  parallelGroupId: string | null;
  stages: StageDefinitionDto[];
}

export type StageMutationResult =
  { ok: true; stages: StageDefinitionDto[] } | { ok: false; code: ApiErrorCode; message: string };

function sortByDisplayOrder(stages: readonly StageDefinitionDto[]): StageDefinitionDto[] {
  return [...stages].sort((a, b) => a.displayOrder - b.displayOrder || a.sequence - b.sequence);
}

/**
 * Recomputes deterministic `displayOrder`, logical `sequence` (parallel pairs
 * share the same step number), and `isSequenceLocked` flags.
 */
export function normalizeStageSequences(
  stages: readonly StageDefinitionDto[],
): StageDefinitionDto[] {
  let stepNumber = 0;
  let lastGroupId: string | null = null;

  return stages.map((stage, index) => {
    const isPaired = stage.isParallel && stage.parallelGroupId !== null;
    if (isPaired && stage.parallelGroupId === lastGroupId) {
      // Keep the same logical step number as its paired partner.
    } else {
      stepNumber += 1;
    }
    lastGroupId = isPaired ? stage.parallelGroupId : null;

    return {
      ...stage,
      displayOrder: index + 1,
      sequence: stepNumber,
      isSequenceLocked: stage.isTerminal || isPaired,
    };
  });
}

export function groupStagesByStep(stages: readonly StageDefinitionDto[]): PipelineStepGroup[] {
  const ordered = sortByDisplayOrder(stages.filter((stage) => stage.isActive));
  const groups: PipelineStepGroup[] = [];

  for (const stage of ordered) {
    const previous = groups[groups.length - 1];
    if (
      previous &&
      stage.isParallel &&
      stage.parallelGroupId !== null &&
      previous.parallelGroupId === stage.parallelGroupId
    ) {
      previous.stages.push(stage);
      previous.isParallel = true;
    } else {
      groups.push({
        stepNumber: stage.sequence,
        isParallel: stage.isParallel && stage.parallelGroupId !== null,
        parallelGroupId: stage.parallelGroupId,
        stages: [stage],
      });
    }
  }

  return groups;
}

/**
 * Pairs a stage with the stage immediately above it when `nextIsParallel` is true,
 * locking both from drag-and-drop reordering until unchecked.
 */
export function applyParallelToggle(
  stages: readonly StageDefinitionDto[],
  targetStageId: string,
  nextIsParallel: boolean,
): StageMutationResult {
  const ordered = sortByDisplayOrder(stages);
  const idx = ordered.findIndex((stage) => stage.id === targetStageId);
  if (idx === -1) {
    return { ok: false, code: 'NOT_FOUND', message: 'Stage definition not found.' };
  }

  const target = ordered[idx]!;
  if (target.isTerminal) {
    return {
      ok: false,
      code: 'SYSTEM_STAGE_PROTECTED',
      message: 'Terminal stages cannot be marked as parallel.',
    };
  }

  if (!nextIsParallel) {
    if (!target.parallelGroupId) {
      return { ok: true, stages: normalizeStageSequences(ordered) };
    }
    const groupId = target.parallelGroupId;
    const next = ordered.map((stage) =>
      stage.parallelGroupId === groupId
        ? { ...stage, isParallel: false, parallelGroupId: null, isSequenceLocked: stage.isTerminal }
        : stage,
    );
    return { ok: true, stages: normalizeStageSequences(next) };
  }

  if (idx === 0) {
    return {
      ok: false,
      code: 'INVALID_STAGE_SEQUENCE',
      message: 'The first process step cannot be paired in parallel with a preceding step.',
    };
  }

  const previous = ordered[idx - 1]!;
  if (previous.isTerminal) {
    return {
      ok: false,
      code: 'SYSTEM_STAGE_PROTECTED',
      message: 'Cannot pair with a terminal stage.',
    };
  }

  if (previous.parallelGroupId && previous.parallelGroupId !== target.parallelGroupId) {
    return {
      ok: false,
      code: 'PARALLEL_STAGE_LOCKED',
      message: `"${previous.label}" is already locked in another parallel pair. Uncheck it first.`,
    };
  }

  if (target.parallelGroupId) {
    return { ok: true, stages: normalizeStageSequences(ordered) };
  }

  const groupId = `parallel-${previous.key}-${target.key}`;
  const next = ordered.map((stage) =>
    stage.id === previous.id || stage.id === target.id
      ? { ...stage, isParallel: true, parallelGroupId: groupId, isSequenceLocked: true }
      : stage,
  );
  return { ok: true, stages: normalizeStageSequences(next) };
}

/**
 * Validates a proposed full stage ordering against system-terminal and
 * parallel-lock rules before returning normalized stages.
 */
export function validateAndApplyReorder(
  stages: readonly StageDefinitionDto[],
  nextOrderedIds: readonly string[],
): StageMutationResult {
  const ordered = sortByDisplayOrder(stages);
  if (nextOrderedIds.length !== ordered.length) {
    return {
      ok: false,
      code: 'INVALID_STAGE_SEQUENCE',
      message: 'Reorder payload must include every stage exactly once.',
    };
  }

  const byId = new Map<string, StageDefinitionDto>(ordered.map((stage) => [stage.id, stage]));
  const seen = new Set<string>();
  const proposed: StageDefinitionDto[] = [];

  for (const id of nextOrderedIds) {
    if (seen.has(id) || !byId.has(id)) {
      return {
        ok: false,
        code: 'INVALID_STAGE_SEQUENCE',
        message: 'Reorder payload contains duplicate or unknown stage identifiers.',
      };
    }
    seen.add(id);
    proposed.push(byId.get(id)!);
  }

  for (let i = 0; i < ordered.length; i += 1) {
    const original = ordered[i]!;
    const replacement = proposed[i]!;
    if (original.isTerminal && replacement.id !== original.id) {
      return {
        ok: false,
        code: 'SYSTEM_STAGE_PROTECTED',
        message: `"${original.label}" is a terminal stage and cannot be moved.`,
      };
    }
    if (
      original.isParallel &&
      original.parallelGroupId !== null &&
      replacement.id !== original.id
    ) {
      return {
        ok: false,
        code: 'PARALLEL_STAGE_LOCKED',
        message: `"${original.label}" is locked in a parallel dependency. Uncheck Parallel to reorder.`,
      };
    }
  }

  return { ok: true, stages: normalizeStageSequences(proposed) };
}
