import { z } from 'zod';
import { ObjectIdStringSchema, PlantSchema } from './common.js';
import { RecentOrderDtoSchema } from './dashboard.js';
import { PERMISSIONS } from './permissions.js';
import {
  BottleSpecSchema,
  DrySyrupCapSpecSchema,
  ExternalSpecSchema,
  LabelSpecSchema,
  LotionCapSpecSchema,
  ManufacturerMasterDtoSchema,
  MarketTypeSchema,
  MeasuringCapSpecSchema,
  MfgExpDateSchema,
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

export const ORDER_STAGE_KEYS = [
  'pis',
  'artwork',
  'qa',
  'pm_supply',
  'production',
  'qc',
  'packing',
  'dispatch',
] as const;

export type EditableOrderStageKey = (typeof ORDER_STAGE_KEYS)[number];

export interface StagePermissionSpec {
  readonly read: string;
  readonly update: string;
  readonly label: string;
  readonly subtitle: string;
  readonly independent?: boolean;
}

export const ORDER_STAGE_PERMISSION_MAP: Record<EditableOrderStageKey, StagePermissionSpec> = {
  pis: {
    read: PERMISSIONS.PIS_READ,
    update: PERMISSIONS.PIS_UPDATE,
    label: 'PIS',
    subtitle: 'Product Information Sheet',
  },
  artwork: {
    read: PERMISSIONS.ARTWORK_READ,
    update: PERMISSIONS.ARTWORK_UPDATE,
    label: 'Artwork',
    subtitle: 'Designer',
  },
  qa: {
    read: PERMISSIONS.QA_READ,
    update: PERMISSIONS.QA_UPDATE,
    label: 'QA',
    subtitle: 'Independent',
    independent: true,
  },
  pm_supply: {
    read: PERMISSIONS.PM_SUPPLY_READ,
    update: PERMISSIONS.PM_SUPPLY_UPDATE,
    label: 'PM Supply',
    subtitle: 'Primary Production Planning & Material Control',
  },
  production: {
    read: PERMISSIONS.PRODUCTION_READ,
    update: PERMISSIONS.PRODUCTION_UPDATE,
    label: 'Production',
    subtitle: 'Production',
  },
  qc: {
    read: PERMISSIONS.QC_READ,
    update: PERMISSIONS.QC_UPDATE,
    label: 'QC',
    subtitle: 'Quality Control',
  },
  packing: {
    read: PERMISSIONS.PACKING_READ,
    update: PERMISSIONS.PACKING_UPDATE,
    label: 'Packing',
    subtitle: 'Packing',
  },
  dispatch: {
    read: PERMISSIONS.DISPATCH_READ,
    update: PERMISSIONS.DISPATCH_UPDATE,
    label: 'Dispatch',
    subtitle: 'Dispatch',
  },
};

export function isEditableOrderStageKey(key: string): key is EditableOrderStageKey {
  return Object.prototype.hasOwnProperty.call(ORDER_STAGE_PERMISSION_MAP, key);
}

export function getStageReadPermission(stageKey: string): string | null {
  return isEditableOrderStageKey(stageKey) ? ORDER_STAGE_PERMISSION_MAP[stageKey].read : null;
}

export function getStageUpdatePermission(stageKey: string): string | null {
  return isEditableOrderStageKey(stageKey) ? ORDER_STAGE_PERMISSION_MAP[stageKey].update : null;
}

export const PIS_DOCUMENT_OPTIONS = [
  'Packing Spec',
  'Artwork Proof',
  'COA',
  'Stability Data',
  'Formula Sheet',
  'Label Text',
] as const;

export const PM_SUPPLY_OPTIONS = [
  'Printed Foil',
  'Base Foil',
  'Mono Box',
  'Bottle',
  'Cap',
  'Label',
  'Insert',
  'Mother Box',
  'Shrink',
] as const;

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
  return `RED-${PLANT_CODE_MAP[plant]}${PRODUCT_TYPE_CODE_MAP[productType]}-${yearMonth}-`;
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

export const CreateSalesOrderInputSchema = z
  .object({
    plant: PlantSchema,
    productType: ProductTypeSchema,
    orderDate: IsoDateStringSchema,
    partyName: z.string().trim().min(1, 'Party name is required').max(160),
    productId: ObjectIdStringSchema,
    qtyBox: OptionalPositiveInt,
    qtyStrip: OptionalPositiveInt,
    qtyNos: z.coerce.number().int().min(1, 'Quantity of nos must be at least 1').max(1_000_000_000),
    shelfLifeMonths: ShelfLifeMonthsSchema,
    rate: z.coerce.number().min(0, 'Rate cannot be negative').max(1_000_000).nullable().optional(),
    remarks: z.string().trim().max(1000).optional(),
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
  });
export type CreateSalesOrderInput = z.infer<typeof CreateSalesOrderInputSchema>;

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

export const ProductionBatchRowSchema = z
  .object({
    batchNo: z.string().trim().min(1, 'Batch no. is required').max(60),
    mfgDate: MfgExpDateSchema,
    expDate: MfgExpDateSchema,
  })
  .strict();

export const ProductionBatchDraftRowSchema = z
  .object({
    batchNo: z.string().trim().max(60).optional(),
    mfgDate: z.string().trim().max(20).optional(),
    expDate: z.string().trim().max(20).optional(),
  })
  .strict();

export const PisStageCompleteSchema = z
  .object({
    documentsRequired: z
      .array(z.string().trim().min(1).max(80))
      .min(1, 'Select at least one required document'),
  })
  .strict();
export const PisStageDraftSchema = z
  .object({
    documentsRequired: z.array(z.string().trim().max(80)).max(20).optional(),
  })
  .strict();

export const ArtworkStageCompleteSchema = z
  .object({
    monoBoxCode: z.string().trim().min(1, 'Artwork code (Mono Box) is required').max(80),
    monoBoxApprovalDate: IsoDateStringSchema,
    insertCode: z.string().trim().min(1, 'Artwork code (Insert) is required').max(80),
    insertApprovalDate: IsoDateStringSchema,
    labelCode: z.string().trim().min(1, 'Artwork code (Label) is required').max(80),
    labelApprovalDate: IsoDateStringSchema,
  })
  .strict();
export const ArtworkStageDraftSchema = z
  .object({
    monoBoxCode: z.string().trim().max(80).optional(),
    monoBoxApprovalDate: z.string().trim().max(20).optional(),
    insertCode: z.string().trim().max(80).optional(),
    insertApprovalDate: z.string().trim().max(20).optional(),
    labelCode: z.string().trim().max(80).optional(),
    labelApprovalDate: z.string().trim().max(20).optional(),
  })
  .strict();

export const QaStageCompleteSchema = z
  .object({
    bmrNo: z.string().trim().min(1, 'BMR No. is required').max(80),
    bmrIssueDate: IsoDateStringSchema,
    bmrReceivedDate: IsoDateStringSchema,
    bprNo: z.string().trim().min(1, 'BPR No. is required').max(80),
    bprIssueDate: IsoDateStringSchema,
    bprReceivedDate: IsoDateStringSchema,
  })
  .strict();
export const QaStageDraftSchema = z
  .object({
    bmrNo: z.string().trim().max(80).optional(),
    bmrIssueDate: z.string().trim().max(20).optional(),
    bmrReceivedDate: z.string().trim().max(20).optional(),
    bprNo: z.string().trim().max(80).optional(),
    bprIssueDate: z.string().trim().max(20).optional(),
    bprReceivedDate: z.string().trim().max(20).optional(),
  })
  .strict();

export const PmSupplyStageCompleteSchema = z
  .object({
    packingItems: z
      .array(z.string().trim().min(1).max(80))
      .min(1, 'Select at least one packing material item'),
  })
  .strict();
export const PmSupplyStageDraftSchema = z
  .object({
    packingItems: z.array(z.string().trim().max(80)).max(20).optional(),
  })
  .strict();

export const ProductionStageCompleteSchema = z
  .object({
    startDate: IsoDateStringSchema,
    endDate: IsoDateStringSchema,
    batches: z.array(ProductionBatchRowSchema).min(1, 'Add at least one production batch'),
  })
  .strict();
export const ProductionStageDraftSchema = z
  .object({
    startDate: z.string().trim().max(20).optional(),
    endDate: z.string().trim().max(20).optional(),
    batches: z.array(ProductionBatchDraftRowSchema).max(20).optional(),
  })
  .strict();

export const QcStageCompleteSchema = z
  .object({
    receiveDate: IsoDateStringSchema,
    initialStabilityDate: IsoDateStringSchema,
    afterStabilityReleaseDate: IsoDateStringSchema,
  })
  .strict();
export const QcStageDraftSchema = z
  .object({
    receiveDate: z.string().trim().max(20).optional(),
    initialStabilityDate: z.string().trim().max(20).optional(),
    afterStabilityReleaseDate: z.string().trim().max(20).optional(),
  })
  .strict();

export const PackingStageCompleteSchema = z
  .object({
    startDate: IsoDateStringSchema,
    endDate: IsoDateStringSchema,
    sampleWithdrawParty: z.boolean(),
    sampleWithdrawRetain: z.boolean(),
    sampleWithdrawStability: z.boolean(),
    sampleWithdrawQc: z.boolean(),
  })
  .strict();
export const PackingStageDraftSchema = z
  .object({
    startDate: z.string().trim().max(20).optional(),
    endDate: z.string().trim().max(20).optional(),
    sampleWithdrawParty: z.boolean().nullable().optional(),
    sampleWithdrawRetain: z.boolean().nullable().optional(),
    sampleWithdrawStability: z.boolean().nullable().optional(),
    sampleWithdrawQc: z.boolean().nullable().optional(),
  })
  .strict();

export const DispatchStageCompleteSchema = z
  .object({
    dispatchDate: IsoDateStringSchema,
    isPartialDispatch: z.boolean(),
    dispatchQty: z.coerce
      .number()
      .int()
      .min(1, 'Dispatch quantity must be at least 1')
      .max(1_000_000_000),
  })
  .strict();
export const DispatchStageDraftSchema = z
  .object({
    dispatchDate: z.string().trim().max(20).optional(),
    isPartialDispatch: z.boolean().nullable().optional(),
    dispatchQty: z.coerce.number().int().min(0).max(1_000_000_000).nullable().optional(),
  })
  .strict();

export const STAGE_SCHEMA_MAP: Record<
  EditableOrderStageKey,
  { draft: z.ZodTypeAny; complete: z.ZodTypeAny }
> = {
  pis: { draft: PisStageDraftSchema, complete: PisStageCompleteSchema },
  artwork: { draft: ArtworkStageDraftSchema, complete: ArtworkStageCompleteSchema },
  qa: { draft: QaStageDraftSchema, complete: QaStageCompleteSchema },
  pm_supply: { draft: PmSupplyStageDraftSchema, complete: PmSupplyStageCompleteSchema },
  production: { draft: ProductionStageDraftSchema, complete: ProductionStageCompleteSchema },
  qc: { draft: QcStageDraftSchema, complete: QcStageCompleteSchema },
  packing: { draft: PackingStageDraftSchema, complete: PackingStageCompleteSchema },
  dispatch: { draft: DispatchStageDraftSchema, complete: DispatchStageCompleteSchema },
};

export const UpdateOrderStageInputSchema = z
  .object({
    mode: z.enum(['draft', 'complete']),
    data: z.record(z.unknown()),
  })
  .strict();
export type UpdateOrderStageInput = z.infer<typeof UpdateOrderStageInputSchema>;

export function validateStageUpdatePayload(
  stageKey: string,
  mode: 'draft' | 'complete',
  data: Record<string, unknown>,
): { success: true; data: Record<string, unknown> } | { success: false; error: z.ZodError } {
  if (!isEditableOrderStageKey(stageKey)) {
    return {
      success: false,
      error: new z.ZodError([
        {
          code: z.ZodIssueCode.custom,
          path: ['stageKey'],
          message: `Unknown process stage: ${stageKey}`,
        },
      ]),
    };
  }
  const schema = STAGE_SCHEMA_MAP[stageKey][mode];
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error };
  }
  return { success: true, data: parsed.data as Record<string, unknown> };
}

export const OrderHistoryActionSchema = z.enum([
  'order_created',
  'order_updated',
  'order_cancelled',
  'order_sla_updated',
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
