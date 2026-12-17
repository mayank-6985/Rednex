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

export const ProcessFieldTypeSchema = z.enum([
  'text',
  'number',
  'select',
  'multi_select',
  'date',
  'boolean',
  'textarea',
]);
export type ProcessFieldType = z.infer<typeof ProcessFieldTypeSchema>;

export const PROCESS_FIELD_TYPE_LABELS: Record<ProcessFieldType, string> = {
  text: 'Text (Character)',
  number: 'Number (Numeric)',
  select: 'Dropdown (Single Select)',
  multi_select: 'Multi-select (Checkboxes)',
  date: 'Date (YYYY-MM-DD)',
  boolean: 'Yes / No',
  textarea: 'Long Text (Remarks)',
};

export const PROCESS_KEY_REGEX = /^[a-z][a-z0-9_]{1,40}$/;
export const FIELD_KEY_REGEX = /^[a-z][a-z0-9_]{0,40}$/;

export const RESERVED_STAGE_KEYS = new Set<string>([
  'all',
  'unassigned',
  'cancelled',
  'admin',
  'users',
  'roles',
  'orders',
  'dashboard',
  'workflow',
  'processes',
  'permissions',
  'daily_reports',
  'product_master',
  'standard_master',
  'health',
  'auth',
]);

export function slugifyProcessKey(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (!cleaned) return '';
  const prefixed = /^[a-z]/.test(cleaned) ? cleaned : `f_${cleaned}`;
  return prefixed.slice(0, 40).replace(/_+$/g, '');
}

export const ProcessFieldDefinitionSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(
        FIELD_KEY_REGEX,
        'Field key must start with a letter and use lowercase letters, numbers, or underscores',
      ),
    label: z.string().trim().min(1, 'Field label is required').max(80, 'Field label is too long'),
    type: ProcessFieldTypeSchema,
    required: z.boolean().default(false),
    placeholder: z.string().trim().max(120).optional(),
    helpText: z.string().trim().max(200).optional(),
    options: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  })
  .strict()
  .superRefine((field, ctx) => {
    if (field.type === 'select' || field.type === 'multi_select') {
      if (field.options.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options'],
          message: `Add at least one option for "${field.label}".`,
        });
      }
      const seen = new Set<string>();
      for (let i = 0; i < field.options.length; i += 1) {
        const norm = field.options[i]!.trim().toLowerCase();
        if (seen.has(norm)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['options', i],
            message: `Duplicate option "${field.options[i]}" in "${field.label}".`,
          });
        }
        seen.add(norm);
      }
    }
  });
export type ProcessFieldDefinition = z.infer<typeof ProcessFieldDefinitionSchema>;

function validateUniqueFieldKeys(
  fields: readonly ProcessFieldDefinition[],
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  for (let i = 0; i < fields.length; i += 1) {
    const key = fields[i]!.key;
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fields', i, 'key'],
        message: `Duplicate field key "${key}". Use unique field labels.`,
      });
    }
    seen.add(key);
  }
}

export const StageDefinitionDtoSchema = z.object({
  id: z.string().min(1),
  key: z.string().regex(PROCESS_KEY_REGEX),
  label: z.string().trim().min(1).max(50),
  description: z.string().trim().max(240).default(''),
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
  fields: z.array(ProcessFieldDefinitionSchema).default([]),
  orderCount: z.number().int().min(0).optional(),
  version: z.number().int().min(0),
});
export type StageDefinitionDto = z.infer<typeof StageDefinitionDtoSchema>;

export const CreateStageInputSchema = z
  .object({
    label: z.string().trim().min(2, 'Process name must be at least 2 characters').max(50),
    key: z
      .string()
      .trim()
      .regex(
        PROCESS_KEY_REGEX,
        'Process key must start with a letter and be 2-41 lowercase letters, numbers, or underscores',
      )
      .optional(),
    description: z.string().trim().max(240).default(''),
    colorToken: StageColorTokenSchema.default('sky'),
    targetDays: z.number().int().min(1).max(365).nullable().default(null),
    isTerminal: z.boolean().default(false),
    showInSidebar: z.boolean().default(true),
    fields: z.array(ProcessFieldDefinitionSchema).max(40).default([]),
  })
  .strict()
  .superRefine((input, ctx) => {
    const resolvedKey = input.key ?? slugifyProcessKey(input.label);
    if (!PROCESS_KEY_REGEX.test(resolvedKey)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['key'],
        message: 'Process key must contain at least 2 valid characters.',
      });
    } else if (RESERVED_STAGE_KEYS.has(resolvedKey)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['key'],
        message: `"${resolvedKey}" is a reserved system identifier. Choose a different process name.`,
      });
    }
    validateUniqueFieldKeys(input.fields, ctx);
  });
export type CreateStageInput = z.infer<typeof CreateStageInputSchema>;

export const UpdateStageInputSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(2, 'Process name must be at least 2 characters')
      .max(50)
      .optional(),
    description: z.string().trim().max(240).optional(),
    colorToken: StageColorTokenSchema.optional(),
    targetDays: z.number().int().min(1).max(365).nullable().optional(),
    isTerminal: z.boolean().optional(),
    showInSidebar: z.boolean().optional(),
    isActive: z.boolean().optional(),
    fields: z.array(ProcessFieldDefinitionSchema).max(40).optional(),
    version: z.number().int().min(0),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.fields) {
      validateUniqueFieldKeys(input.fields, ctx);
    }
  });
export type UpdateStageInput = z.infer<typeof UpdateStageInputSchema>;

export const DeleteStageResultDtoSchema = z.object({
  id: z.string().min(1),
  key: z.string().min(1),
  deleted: z.literal(true),
});
export type DeleteStageResultDto = z.infer<typeof DeleteStageResultDtoSchema>;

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

function isRealCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
}

/**
 * Validates and normalizes submitted order-stage form values against the
 * process's configured `fields` definitions. Rejects operator/unknown keys
 * so unvalidated payloads can never reach persistence.
 */
export function validateDynamicStageData(
  fields: readonly ProcessFieldDefinition[],
  mode: 'draft' | 'complete',
  data: Record<string, unknown>,
): { success: true; data: Record<string, unknown> } | { success: false; error: z.ZodError } {
  const issues: z.ZodIssue[] = [];
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {
      success: false,
      error: new z.ZodError([
        { code: z.ZodIssueCode.custom, path: ['data'], message: 'Stage data must be an object.' },
      ]),
    };
  }

  const fieldByKey = new Map(fields.map((field) => [field.key, field]));
  for (const key of Object.keys(data)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
      issues.push({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `Invalid field key "${key}".`,
      });
    } else if (!fieldByKey.has(key)) {
      issues.push({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `Unknown field "${key}".`,
      });
    }
  }

  const clean: Record<string, unknown> = {};
  const isComplete = mode === 'complete';

  for (const field of fields) {
    const raw = Object.prototype.hasOwnProperty.call(data, field.key) ? data[field.key] : undefined;
    const required = isComplete && field.required;

    if (field.type === 'text' || field.type === 'textarea') {
      const maxLen = field.type === 'textarea' ? 2000 : 500;
      if (raw === undefined || raw === null || raw === '') {
        if (required) {
          issues.push({
            code: z.ZodIssueCode.custom,
            path: [field.key],
            message: `${field.label} is required.`,
          });
        } else {
          clean[field.key] = '';
        }
        continue;
      }
      if (typeof raw !== 'string') {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} must be text.`,
        });
        continue;
      }
      const trimmed = raw.trim();
      if (required && !trimmed) {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} is required.`,
        });
        continue;
      }
      if (trimmed.length > maxLen) {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} must be at most ${maxLen} characters.`,
        });
        continue;
      }
      clean[field.key] = trimmed;
      continue;
    }

    if (field.type === 'number') {
      if (raw === undefined || raw === null || raw === '') {
        if (required) {
          issues.push({
            code: z.ZodIssueCode.custom,
            path: [field.key],
            message: `${field.label} is required.`,
          });
        } else {
          clean[field.key] = null;
        }
        continue;
      }
      if (typeof raw !== 'number' && typeof raw !== 'string') {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} must be a valid number.`,
        });
        continue;
      }
      if (typeof raw === 'string' && !raw.trim()) {
        if (required) {
          issues.push({
            code: z.ZodIssueCode.custom,
            path: [field.key],
            message: `${field.label} is required.`,
          });
        } else {
          clean[field.key] = null;
        }
        continue;
      }
      const num = typeof raw === 'number' ? raw : Number(raw.trim());
      if (!Number.isFinite(num)) {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} must be a valid number.`,
        });
        continue;
      }
      clean[field.key] = num;
      continue;
    }

    if (field.type === 'select') {
      if (raw === undefined || raw === null || raw === '') {
        if (required) {
          issues.push({
            code: z.ZodIssueCode.custom,
            path: [field.key],
            message: `Select an option for ${field.label}.`,
          });
        } else {
          clean[field.key] = '';
        }
        continue;
      }
      if (typeof raw !== 'string') {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} must be a valid option.`,
        });
        continue;
      }
      if (!field.options.includes(raw)) {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `Invalid option selected for ${field.label}.`,
        });
        continue;
      }
      clean[field.key] = raw;
      continue;
    }

    if (field.type === 'multi_select') {
      if (raw === undefined || raw === null) {
        if (required) {
          issues.push({
            code: z.ZodIssueCode.custom,
            path: [field.key],
            message: `Select at least one option for ${field.label}.`,
          });
        } else {
          clean[field.key] = [];
        }
        continue;
      }
      if (!Array.isArray(raw) || raw.some((item) => typeof item !== 'string')) {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} must be a list of options.`,
        });
        continue;
      }
      const allowed = new Set(field.options);
      const stringItems = raw as string[];
      const invalid = stringItems.find((item) => !allowed.has(item));
      if (invalid !== undefined) {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `Invalid option "${invalid}" for ${field.label}.`,
        });
        continue;
      }
      const deduped = Array.from(new Set(stringItems));
      if (required && deduped.length === 0) {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `Select at least one option for ${field.label}.`,
        });
        continue;
      }
      clean[field.key] = deduped;
      continue;
    }

    if (field.type === 'date') {
      if (raw === undefined || raw === null || raw === '') {
        if (required) {
          issues.push({
            code: z.ZodIssueCode.custom,
            path: [field.key],
            message: `${field.label} is required.`,
          });
        } else {
          clean[field.key] = '';
        }
        continue;
      }
      if (typeof raw !== 'string' || !isRealCalendarDate(raw.trim())) {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} must be a valid date (YYYY-MM-DD).`,
        });
        continue;
      }
      clean[field.key] = raw.trim();
      continue;
    }

    if (field.type === 'boolean') {
      if (raw === undefined || raw === null) {
        if (required) {
          issues.push({
            code: z.ZodIssueCode.custom,
            path: [field.key],
            message: `Select Yes or No for ${field.label}.`,
          });
        } else {
          clean[field.key] = null;
        }
        continue;
      }
      if (typeof raw !== 'boolean') {
        issues.push({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} must be Yes or No.`,
        });
        continue;
      }
      clean[field.key] = raw;
    }
  }

  if (issues.length > 0) {
    return { success: false, error: new z.ZodError(issues) };
  }
  return { success: true, data: clean };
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
    const isPaired = stage.isActive && stage.isParallel && stage.parallelGroupId !== null;
    if (!stage.isActive) {
      return {
        ...stage,
        displayOrder: index + 1,
        sequence: Math.max(1, stepNumber || 1),
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: stage.isTerminal,
      };
    }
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
    return { ok: false, code: 'NOT_FOUND', message: 'Process definition not found.' };
  }

  const target = ordered[idx]!;
  if (!target.isActive) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'Archived processes cannot be paired in parallel.',
    };
  }
  if (target.isTerminal) {
    return {
      ok: false,
      code: 'SYSTEM_STAGE_PROTECTED',
      message: 'Final stages cannot be marked as parallel.',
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
  if (!previous.isActive) {
    return {
      ok: false,
      code: 'INVALID_STAGE_SEQUENCE',
      message: 'Cannot pair with an archived process.',
    };
  }
  if (previous.isTerminal) {
    return {
      ok: false,
      code: 'SYSTEM_STAGE_PROTECTED',
      message: 'Cannot pair with a final stage.',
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
      message: 'Reorder payload must include every process exactly once.',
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
        message: 'Reorder payload contains duplicate or unknown process identifiers.',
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
        message: `"${original.label}" is a final stage and cannot be moved.`,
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
