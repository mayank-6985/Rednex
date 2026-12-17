import { z } from 'zod';
import { ObjectIdStringSchema, PlantSchema } from './common.js';
import { RecentOrderDtoSchema } from './dashboard.js';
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
