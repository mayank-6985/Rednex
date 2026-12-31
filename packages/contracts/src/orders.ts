import { z } from 'zod';
import { type ApiErrorCode, OBJECT_ID_REGEX, PlantSchema } from './common.js';
import { RecentOrderDtoSchema } from './dashboard.js';
import {
  PROCESS_KEY_REGEX,
  ProcessFieldDefinitionSchema,
  StageColorTokenSchema,
  type StageDefinitionDto,
} from './stages.js';
import {
  BottleSpecSchema,
  DrySyrupCapSpecSchema,
  ExternalSpecSchema,
  LabelSpecSchema,
  LotionCapSpecSchema,
  ManufacturerMasterDtoSchema,
  MarketTypeSchema,
  MeasuringCapSpecSchema,
  PLANT_PRODUCT_TYPES,
  PackagingOptionsSchema,
  PackingMasterDtoSchema,
  ProductTypeSchema,
  type ProductType,
  SealingCapSpecSchema,
  ShelfLifeMonthsSchema,
  TabletShapeMasterDtoSchema,
} from './products.js';

export const IsoDateStringSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter date in YYYY-MM-DD format');

const PLANT_CODE_MAP: Record<'Beta' | 'General', string> = {
  Beta: 'B',
  General: 'G',
};

const PRODUCT_TYPE_CODE_MAP: Record<ProductType, string> = {
  Tablet: 'T',
  Capsule: 'C',
  'Dry Syrup': 'D',
  Liquid: 'L',
  External: 'E',
};

export function isBoxStripProductType(productType: ProductType | null | undefined): boolean {
  return productType === 'Tablet' || productType === 'Capsule';
}

export function generateOrderNumberPrefix(
  plant: 'Beta' | 'General',
  productType: ProductType,
  orderDate: string,
): string {
  const yearMonth = /^\d{4}-\d{2}/.test(orderDate)
    ? orderDate.slice(0, 7)
    : new Date().toISOString().slice(0, 7);
  return `SNL-${PLANT_CODE_MAP[plant]}${PRODUCT_TYPE_CODE_MAP[productType]}-${yearMonth}-`;
}

export function formatNextOrderNumber(prefix: string, sequence: number): string {
  return `${prefix}${String(Math.max(1, Math.trunc(sequence))).padStart(4, '0')}`;
}

export interface FoilCalculationResult {
  printedFoilKg: number | null;
  baseFoilKg: number | null;
}

/**
 * Computes required printed & base foil weights (KG) from quantity of units
 * and the selected brand's Packing Master foil ratings.
 */
export function calculateRequiredFoils(
  qtyNos: number | null | undefined,
  packingMaster: { printedFoilPerKg: string; baseFoilPerKg: string } | null | undefined,
): FoilCalculationResult {
  if (!packingMaster || !qtyNos || !Number.isFinite(qtyNos) || qtyNos <= 0) {
    return { printedFoilKg: null, baseFoilKg: null };
  }
  const printedFactor = Number.parseFloat(packingMaster.printedFoilPerKg);
  const baseFactor = Number.parseFloat(packingMaster.baseFoilPerKg);
  const round2 = (value: number) => Math.round(value * 100) / 100;

  return {
    printedFoilKg:
      Number.isFinite(printedFactor) && printedFactor > 0
        ? round2((qtyNos / 100_000) * printedFactor)
        : null,
    baseFoilKg:
      Number.isFinite(baseFactor) && baseFactor > 0
        ? round2((qtyNos / 100_000) * baseFactor)
        : null,
  };
}

export function formatOrderQtyDisplay(input: {
  productType?: ProductType | null;
  qtyBox?: number | null;
  qtyStrip?: number | null;
  qtyNos?: number | null;
}): string {
  if (!input.qtyNos || input.qtyNos <= 0) return '—';
  const fmt = (n: number) => n.toLocaleString('en-IN');
  if (
    isBoxStripProductType(input.productType) &&
    input.qtyBox &&
    input.qtyBox > 0 &&
    input.qtyStrip &&
    input.qtyStrip > 0
  ) {
    return `${fmt(input.qtyBox)} box / ${fmt(input.qtyStrip)} strip / ${fmt(input.qtyNos)} nos`;
  }
  return `${fmt(input.qtyNos)} nos`;
}

export const NextOrderNumberQuerySchema = z
  .object({
    plant: PlantSchema,
    productType: ProductTypeSchema,
    orderDate: IsoDateStringSchema.optional(),
  })
  .strict();
export type NextOrderNumberQuery = z.infer<typeof NextOrderNumberQuerySchema>;

export const NextOrderNumberDtoSchema = z.object({
  prefix: z.string().min(1),
  nextOrderNo: z.string().min(1),
  sequence: z.number().int().min(1),
});
export type NextOrderNumberDto = z.infer<typeof NextOrderNumberDtoSchema>;

export const OrderBrandSnapshotSchema = z.object({
  productId: z.string().min(1),
  plant: PlantSchema,
  productType: ProductTypeSchema,
  brandName: z.string().nullable(),
  genericName: z.string().min(1),
  packageStyle: z.string().min(1),
  packingMaster: PackingMasterDtoSchema.nullable().default(null),
  tabletShapeMaster: TabletShapeMasterDtoSchema.nullable().default(null),
  capsuleSize: z.string().nullable().default(null),
  capsuleColor: z.string().nullable().default(null),
  capsuleRemark: z.string().nullable().default(null),
  bottleSpec: BottleSpecSchema.nullable().default(null),
  drySyrupCapSpec: DrySyrupCapSpecSchema.nullable().default(null),
  sealingCapSpec: SealingCapSpecSchema.nullable().default(null),
  measuringCapSpec: MeasuringCapSpecSchema.nullable().default(null),
  lotionCapSpec: LotionCapSpecSchema.nullable().default(null),
  labelSpec: LabelSpecSchema.nullable().default(null),
  externalSpec: ExternalSpecSchema.nullable().default(null),
  manufacturer: ManufacturerMasterDtoSchema,
  hasLicenceNo: z.boolean(),
  hasNeutralCode: z.boolean(),
  market: MarketTypeSchema,
  mrp: z.string().nullable().default(null),
  shelfLifeMonths: ShelfLifeMonthsSchema,
  packagingOptions: PackagingOptionsSchema,
});
export type OrderBrandSnapshot = z.infer<typeof OrderBrandSnapshotSchema>;

const OptionalPositiveInt = z.coerce.number().int().min(1).max(1_000_000_000).nullable().optional();

export const OrderProcessStepInputSchema = z
  .object({
    stageKey: z
      .string()
      .trim()
      .toLowerCase()
      .regex(PROCESS_KEY_REGEX, 'Invalid process identifier.'),
    isParallel: z.boolean().default(false),
    parallelGroupId: z.string().trim().min(1).max(100).nullable().optional(),
    targetDays: z.number().int().min(1).max(365).nullable().optional(),
  })
  .strict();
export type OrderProcessStepInput = z.infer<typeof OrderProcessStepInputSchema>;

export const OrderProcessStepDtoSchema = z.object({
  stageKey: z.string().regex(PROCESS_KEY_REGEX),
  label: z.string().trim().min(1).max(50),
  description: z.string().trim().max(240).default(''),
  sequence: z.number().int().min(1),
  displayOrder: z.number().int().min(1),
  isParallel: z.boolean(),
  parallelGroupId: z.string().min(1).nullable(),
  isTerminal: z.boolean(),
  isActive: z.boolean().default(true),
  colorToken: StageColorTokenSchema,
  targetDays: z.number().int().min(0).max(365).nullable(),
  fields: z.array(ProcessFieldDefinitionSchema).default([]),
  startedAt: z.string().nullable().default(null),
  completedAt: z.string().nullable().default(null),
});
export type OrderProcessStepDto = z.infer<typeof OrderProcessStepDtoSchema>;

function validateUniqueOrderStepKeys(
  steps: readonly { stageKey: string }[],
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  for (let i = 0; i < steps.length; i += 1) {
    const key = steps[i]!.stageKey;
    if (seen.has(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['processFlow', i, 'stageKey'],
        message: `Process "${key}" can only appear once in an order flow.`,
      });
    }
    seen.add(key);
  }
}

export const CreateSalesOrderInputSchema = z
  .object({
    plant: PlantSchema,
    productType: ProductTypeSchema,
    orderDate: IsoDateStringSchema,
    partyName: z.string().trim().min(1, 'Please enter party name').max(160),
    productId: z
      .string()
      .min(1, 'Please select a brand')
      .regex(OBJECT_ID_REGEX, 'Please select a valid brand'),
    qtyBox: OptionalPositiveInt,
    qtyStrip: OptionalPositiveInt,
    qtyNos: z.coerce
      .number({ invalid_type_error: 'Please enter quantity of nos' })
      .int()
      .min(1, 'Please enter quantity of nos (at least 1)')
      .max(1_000_000_000),
    shelfLifeMonths: ShelfLifeMonthsSchema,
    rate: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
    remarks: z.string().trim().max(1000).optional(),
    processFlow: z.array(OrderProcessStepInputSchema).max(40).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const allowed = PLANT_PRODUCT_TYPES[data.plant];
    if (!allowed.includes(data.productType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['productType'],
        message: `${data.productType} is not supported for ${data.plant} plant.`,
      });
    }
    if (isBoxStripProductType(data.productType)) {
      if (!data.qtyBox || data.qtyBox < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['qtyBox'],
          message: 'Quantity of box is required for Tablet and Capsule orders.',
        });
      }
      if (!data.qtyStrip || data.qtyStrip < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['qtyStrip'],
          message: 'Quantity of strip is required for Tablet and Capsule orders.',
        });
      }
    }
    if (data.processFlow) {
      validateUniqueOrderStepKeys(data.processFlow, ctx);
    }
  });
export type CreateSalesOrderInput = z.infer<typeof CreateSalesOrderInputSchema>;

export const UpdateOrderProcessFlowInputSchema = z
  .object({
    processFlow: z
      .array(OrderProcessStepInputSchema)
      .min(1, 'Select at least one process for this order.')
      .max(40),
    version: z.number().int().min(0),
  })
  .strict()
  .superRefine((data, ctx) => {
    validateUniqueOrderStepKeys(data.processFlow, ctx);
  });
export type UpdateOrderProcessFlowInput = z.infer<typeof UpdateOrderProcessFlowInputSchema>;

export const UpdateSalesOrderInputSchema = z
  .object({
    orderDate: IsoDateStringSchema.optional(),
    partyName: z.string().trim().min(1).max(160).optional(),
    qtyBox: OptionalPositiveInt,
    qtyStrip: OptionalPositiveInt,
    qtyNos: z.coerce.number().int().min(1).max(1_000_000_000).optional(),
    shelfLifeMonths: ShelfLifeMonthsSchema.optional(),
    mfgCode: z.string().trim().max(80).nullable().optional(),
    mrp: z.string().trim().max(40).nullable().optional(),
    rate: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
    remarks: z.string().trim().max(1000).nullable().optional(),
    version: z.number().int().min(0),
  })
  .strict();
export type UpdateSalesOrderInput = z.infer<typeof UpdateSalesOrderInputSchema>;

export const CancelSalesOrderInputSchema = z
  .object({
    reason: z.string().trim().max(400).optional(),
  })
  .strict();
export type CancelSalesOrderInput = z.infer<typeof CancelSalesOrderInputSchema>;

export const AddOrderCommentInputSchema = z
  .object({
    body: z.string().trim().min(1, 'Comment cannot be empty').max(1000),
  })
  .strict();
export type AddOrderCommentInput = z.infer<typeof AddOrderCommentInputSchema>;

export const StageStatusValueSchema = z.enum(['upcoming', 'in_progress', 'completed']);
export type StageStatusValue = z.infer<typeof StageStatusValueSchema>;

export const UpdateOrderStageInputSchema = z
  .object({
    mode: z.enum(['draft', 'complete']),
    data: z.record(z.unknown()),
  })
  .strict();
export type UpdateOrderStageInput = z.infer<typeof UpdateOrderStageInputSchema>;

export const OrderHistoryActionSchema = z.enum([
  'order_created',
  'order_updated',
  'order_cancelled',
  'order_sla_updated',
  'process_flow_updated',
  'stage_draft_saved',
  'stage_completed',
  'comment_added',
]);
export type OrderHistoryAction = z.infer<typeof OrderHistoryActionSchema>;

export const OrderHistoryEntryDtoSchema = z.object({
  id: z.string().min(1),
  action: OrderHistoryActionSchema,
  summary: z.string().min(1),
  actorName: z.string().min(1),
  actorEmail: z.string().min(1),
  stageKey: z.string().nullable().default(null),
  timestamp: z.string().min(1),
});
export type OrderHistoryEntryDto = z.infer<typeof OrderHistoryEntryDtoSchema>;

export const OrderCommentDtoSchema = z.object({
  id: z.string().min(1),
  body: z.string().min(1),
  authorId: z.string().min(1),
  authorName: z.string().min(1),
  authorEmail: z.string().min(1),
  createdAt: z.string().min(1),
});
export type OrderCommentDto = z.infer<typeof OrderCommentDtoSchema>;

export const SalesOrderDetailDtoSchema = RecentOrderDtoSchema.extend({
  productId: z.string().nullable().default(null),
  brandSnapshot: OrderBrandSnapshotSchema.nullable().default(null),
  printedFoilKg: z.number().nullable().default(null),
  baseFoilKg: z.number().nullable().default(null),
  shelfLifeMonths: ShelfLifeMonthsSchema.nullable().default(null),
  mfgCode: z.string().nullable().default(null),
  mrp: z.string().nullable().default(null),
  rate: z.number().nullable().default(null),
  amount: z.number().nullable().default(null),
  remarks: z.string().nullable().default(null),
  cancelReason: z.string().nullable().default(null),
  version: z.number().int().min(0).default(0),
  canViewRates: z.boolean().default(false),
  processFlow: z.array(OrderProcessStepDtoSchema).default([]),
  accessibleStageKeys: z.array(z.string()).default([]),
  editableStageKeys: z.array(z.string()).default([]),
  stageStatuses: z.record(StageStatusValueSchema).default({}),
  stageData: z.record(z.record(z.unknown())).default({}),
  history: z.array(OrderHistoryEntryDtoSchema).default([]),
  comments: z.array(OrderCommentDtoSchema).default([]),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type SalesOrderDetailDto = z.infer<typeof SalesOrderDetailDtoSchema>;

export interface OrderProcessStepGroup {
  stepNumber: number;
  isParallel: boolean;
  parallelGroupId: string | null;
  stages: OrderProcessStepDto[];
}

export interface OrderStepShape {
  stageKey: string;
  label?: string;
  isParallel: boolean;
  parallelGroupId?: string | null;
  isTerminal: boolean;
}

export type NormalizedOrderStep<T extends OrderStepShape> = Omit<
  T,
  'sequence' | 'displayOrder' | 'isParallel' | 'parallelGroupId'
> & {
  sequence: number;
  displayOrder: number;
  isParallel: boolean;
  parallelGroupId: string | null;
};

export type OrderFlowToggleResult<T extends OrderStepShape> =
  | { ok: true; steps: NormalizedOrderStep<T>[] }
  | { ok: false; code: ApiErrorCode; message: string };

const MS_PER_DAY_ORDER = 86_400_000;

/**
 * Normalizes displayOrder, contiguous parallelGroupId assignments, and logical step numbers.
 * Singleton parallel flags (size < 2) are automatically cleared so parallel steps always contain >= 2 stages.
 */
export function normalizeOrderProcessSteps<T extends OrderStepShape>(
  steps: readonly T[],
): NormalizedOrderStep<T>[] {
  const provisionalIds: Array<string | null> = steps.map(() => null);
  let autoGroupSeq = 0;

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i]!;
    if (step.isTerminal || !step.isParallel) {
      continue;
    }
    const explicitId = step.parallelGroupId?.trim() || null;
    if (explicitId) {
      provisionalIds[i] = explicitId;
      continue;
    }
    if (i > 0 && !steps[i - 1]!.isTerminal) {
      if (!provisionalIds[i - 1]) {
        autoGroupSeq += 1;
        provisionalIds[i - 1] = `parallel-${steps[i - 1]!.stageKey}-${autoGroupSeq}`;
      }
      provisionalIds[i] = provisionalIds[i - 1]!;
    }
  }

  // Collapse any non-contiguous duplicate groupIds by assigning unique span IDs
  const spanIds: Array<string | null> = steps.map(() => null);
  const usedSpanIds = new Set<string>();
  let activeSpanId: string | null = null;
  let activeRawId: string | null = null;
  let spanCounter = 0;

  for (let i = 0; i < steps.length; i += 1) {
    const raw = provisionalIds[i];
    if (!raw) {
      activeSpanId = null;
      activeRawId = null;
      continue;
    }
    if (raw === activeRawId && activeSpanId) {
      spanIds[i] = activeSpanId;
    } else {
      spanCounter += 1;
      activeRawId = raw;
      activeSpanId = usedSpanIds.has(raw) ? `${raw}-${spanCounter}` : raw;
      usedSpanIds.add(activeSpanId);
      spanIds[i] = activeSpanId;
    }
  }

  const groupSizes = new Map<string, number>();
  for (const id of spanIds) {
    if (id) groupSizes.set(id, (groupSizes.get(id) ?? 0) + 1);
  }

  let stepNumber = 0;
  let prevGroup: string | null = null;

  return steps.map((step, index) => {
    const spanId = spanIds[index] ?? null;
    const validParallel = Boolean(spanId && (groupSizes.get(spanId) ?? 0) >= 2 && !step.isTerminal);
    const resolvedGroupId: string | null = validParallel && spanId ? spanId : null;

    if (resolvedGroupId && resolvedGroupId === prevGroup) {
      // Share sequence with the preceding parallel step.
    } else {
      stepNumber += 1;
    }
    prevGroup = resolvedGroupId;

    return {
      ...step,
      displayOrder: index + 1,
      sequence: stepNumber,
      isParallel: validParallel,
      parallelGroupId: resolvedGroupId,
    };
  });
}

export function buildDefaultOrderProcessFlow(
  stages: readonly StageDefinitionDto[],
): OrderProcessStepDto[] {
  const ordered = [...stages]
    .filter((s) => s.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.sequence - b.sequence);

  return normalizeOrderProcessSteps(
    ordered.map((stage) => ({
      stageKey: stage.key,
      label: stage.label,
      description: stage.description ?? '',
      sequence: stage.sequence,
      displayOrder: stage.displayOrder,
      isParallel: stage.isParallel,
      parallelGroupId: stage.parallelGroupId,
      isTerminal: stage.isTerminal,
      isActive: stage.isActive,
      colorToken: stage.colorToken,
      targetDays: stage.targetDays ?? null,
      fields: stage.fields ?? [],
      startedAt: null,
      completedAt: null,
    })),
  );
}

export function hasTerminalBeforeNonTerminal(steps: readonly { isTerminal: boolean }[]): boolean {
  let seenTerminal = false;
  for (const step of steps) {
    if (step.isTerminal) {
      seenTerminal = true;
    } else if (seenTerminal) {
      return true;
    }
  }
  return false;
}

export function toggleOrderStepParallel<T extends OrderStepShape>(
  steps: readonly T[],
  targetStageKey: string,
  nextIsParallel: boolean,
  completedKeys?: ReadonlySet<string>,
): OrderFlowToggleResult<T> {
  const idx = steps.findIndex((s) => s.stageKey === targetStageKey);
  if (idx === -1) {
    return { ok: false, code: 'NOT_FOUND', message: 'Process step not found in this order.' };
  }
  const target = steps[idx]!;
  if (target.isTerminal) {
    return {
      ok: false,
      code: 'SYSTEM_STAGE_PROTECTED',
      message: 'Final stages cannot run in parallel.',
    };
  }
  if (completedKeys?.has(target.stageKey)) {
    return {
      ok: false,
      code: 'INVALID_STAGE_SEQUENCE',
      message: 'Completed stages cannot be changed.',
    };
  }

  if (!nextIsParallel) {
    const next = steps.map((step, i) =>
      i === idx ? { ...step, isParallel: false, parallelGroupId: null } : step,
    );
    return { ok: true, steps: normalizeOrderProcessSteps(next) };
  }

  if (idx === 0) {
    return {
      ok: false,
      code: 'INVALID_STAGE_SEQUENCE',
      message: 'The first process cannot be marked parallel with a preceding step.',
    };
  }
  const previous = steps[idx - 1]!;
  if (previous.isTerminal) {
    return {
      ok: false,
      code: 'SYSTEM_STAGE_PROTECTED',
      message: 'Cannot pair with a final stage.',
    };
  }
  if (completedKeys?.has(previous.stageKey)) {
    return {
      ok: false,
      code: 'INVALID_STAGE_SEQUENCE',
      message: `Cannot pair with completed process "${previous.label ?? previous.stageKey}".`,
    };
  }

  const groupId = previous.parallelGroupId ?? `parallel-${previous.stageKey}-${target.stageKey}`;
  const next = steps.map((step, i) => {
    if (i === idx || i === idx - 1) {
      return { ...step, isParallel: true, parallelGroupId: groupId };
    }
    return step;
  });
  return { ok: true, steps: normalizeOrderProcessSteps(next) };
}

export function groupOrderProcessFlowByStep(
  steps: readonly OrderProcessStepDto[],
): OrderProcessStepGroup[] {
  const ordered = [...steps].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.sequence - b.sequence,
  );
  const groups: OrderProcessStepGroup[] = [];

  for (const step of ordered) {
    const previous = groups[groups.length - 1];
    if (
      previous &&
      step.isParallel &&
      step.parallelGroupId !== null &&
      previous.parallelGroupId === step.parallelGroupId
    ) {
      previous.stages.push(step);
      previous.isParallel = true;
    } else {
      groups.push({
        stepNumber: step.sequence,
        isParallel: step.isParallel && step.parallelGroupId !== null,
        parallelGroupId: step.parallelGroupId,
        stages: [step],
      });
    }
  }
  return groups;
}

export interface SyncOrderExecutionInput {
  processFlow: readonly OrderProcessStepDto[];
  stageStatuses: Readonly<Record<string, StageStatusValue>>;
  orderStatus: 'ACTIVE' | 'DISPATCHED' | 'CANCELLED';
  nowIso: string;
}

export interface SyncOrderExecutionOutput {
  processFlow: OrderProcessStepDto[];
  stageStatuses: Record<string, StageStatusValue>;
  activeStageKeys: string[];
  stageKey: string;
  stageStartedAt: string;
  stageCompletionDays: number | null;
}

/**
 * Computes true parallel execution state across an order's custom processFlow:
 * - Every uncompleted stage in the earliest incomplete step-group runs together (`in_progress`).
 * - The order only advances to the next step once every stage in the active group is completed.
 * - `stageKey` / `stageStartedAt` / `stageCompletionDays` track the tightest active deadline.
 */
export function syncOrderExecutionState(input: SyncOrderExecutionInput): SyncOrderExecutionOutput {
  const normalized = normalizeOrderProcessSteps(input.processFlow);
  const nextStatuses: Record<string, StageStatusValue> = {};

  if (input.orderStatus === 'CANCELLED') {
    for (const step of normalized) {
      const prev = input.stageStatuses[step.stageKey];
      nextStatuses[step.stageKey] =
        prev === 'completed' || prev === 'in_progress' || prev === 'upcoming' ? prev : 'upcoming';
    }
    return {
      processFlow: normalized.map((s) => ({ ...s })),
      stageStatuses: nextStatuses,
      activeStageKeys: [],
      stageKey: 'cancelled',
      stageStartedAt: input.nowIso,
      stageCompletionDays: null,
    };
  }

  if (normalized.length === 0) {
    return {
      processFlow: [],
      stageStatuses: {},
      activeStageKeys: [],
      stageKey: input.orderStatus === 'DISPATCHED' ? 'dispatched' : 'unassigned',
      stageStartedAt: input.nowIso,
      stageCompletionDays: null,
    };
  }

  if (input.orderStatus === 'DISPATCHED') {
    const updated = normalized.map((step) => {
      nextStatuses[step.stageKey] = 'completed';
      return {
        ...step,
        startedAt: step.startedAt ?? input.nowIso,
        completedAt: step.completedAt ?? input.nowIso,
      };
    });
    const terminalOrLast =
      [...updated].reverse().find((s) => s.isTerminal) ?? updated[updated.length - 1]!;
    return {
      processFlow: updated,
      stageStatuses: nextStatuses,
      activeStageKeys: [],
      stageKey: terminalOrLast.stageKey,
      stageStartedAt: terminalOrLast.startedAt ?? input.nowIso,
      stageCompletionDays: null,
    };
  }

  for (const step of normalized) {
    nextStatuses[step.stageKey] =
      input.stageStatuses[step.stageKey] === 'completed' ? 'completed' : 'upcoming';
  }

  const groups = groupOrderProcessFlowByStep(normalized);
  const activeGroup = groups.find((group) =>
    group.stages.some((step) => nextStatuses[step.stageKey] !== 'completed'),
  );

  if (!activeGroup) {
    const last = normalized[normalized.length - 1]!;
    return {
      processFlow: normalized.map((s) => ({ ...s })),
      stageStatuses: nextStatuses,
      activeStageKeys: [],
      stageKey: last.stageKey,
      stageStartedAt: last.startedAt ?? input.nowIso,
      stageCompletionDays: null,
    };
  }

  const activeSet = new Set(activeGroup.stages.map((s) => s.stageKey));
  const updatedFlow = normalized.map((step) => {
    if (nextStatuses[step.stageKey] === 'completed') {
      return {
        ...step,
        completedAt: step.completedAt ?? input.nowIso,
      };
    }
    if (activeSet.has(step.stageKey)) {
      nextStatuses[step.stageKey] = 'in_progress';
      return {
        ...step,
        startedAt: step.startedAt ?? input.nowIso,
        completedAt: null,
      };
    }
    if (step.sequence > activeGroup.stepNumber) {
      nextStatuses[step.stageKey] = 'upcoming';
      return {
        ...step,
        startedAt: null,
        completedAt: null,
      };
    }
    return { ...step };
  });

  const activeSteps = updatedFlow.filter((s) => nextStatuses[s.stageKey] === 'in_progress');
  const activeStageKeys = activeSteps.map((s) => s.stageKey);

  // Choose primary stage with the tightest (earliest) SLA deadline, fallback to first active step.
  let primaryStep = activeSteps[0]!;
  let bestDueMs = Number.POSITIVE_INFINITY;
  for (const step of activeSteps) {
    if (step.targetDays !== null && !step.isTerminal) {
      const startMs = Date.parse(step.startedAt ?? input.nowIso);
      const dueMs =
        (Number.isNaN(startMs) ? Date.parse(input.nowIso) : startMs) +
        step.targetDays * MS_PER_DAY_ORDER;
      if (dueMs < bestDueMs) {
        bestDueMs = dueMs;
        primaryStep = step;
      }
    }
  }

  return {
    processFlow: updatedFlow,
    stageStatuses: nextStatuses,
    activeStageKeys,
    stageKey: primaryStep.stageKey,
    stageStartedAt: primaryStep.startedAt ?? input.nowIso,
    stageCompletionDays: primaryStep.isTerminal ? null : (primaryStep.targetDays ?? null),
  };
}
