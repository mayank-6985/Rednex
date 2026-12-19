import { z } from 'zod';
import {
  PaginationQuerySchema,
  PlantFilterSchema,
  PlantSchema,
  SafeSearchStringSchema,
} from './common.js';
import { StageColorTokenSchema, StageDefinitionDtoSchema, StageSlaStateSchema } from './stages.js';

export const OrderStatusSchema = z.enum(['ACTIVE', 'DISPATCHED', 'CANCELLED']);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const QaStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'NOT_APPLICABLE']);
export type QaStatus = z.infer<typeof QaStatusSchema>;

export const DashboardSummaryQuerySchema = z
  .object({
    plant: PlantFilterSchema,
    stage: z.string().trim().max(50).optional(),
    search: SafeSearchStringSchema.optional(),
  })
  .strict();
export type DashboardSummaryQuery = z.infer<typeof DashboardSummaryQuerySchema>;

export const DashboardKpisDtoSchema = z.object({
  total: z.number().int().min(0),
  active: z.number().int().min(0),
  dispatched: z.number().int().min(0),
  cancelled: z.number().int().min(0),
  overdue: z.number().int().min(0).default(0),
  dueSoon: z.number().int().min(0).default(0),
});
export type DashboardKpisDto = z.infer<typeof DashboardKpisDtoSchema>;

export const PipelineStageCountDtoSchema = StageDefinitionDtoSchema.extend({
  count: z.number().int().min(0),
  pendingCount: z.number().int().min(0).default(0),
  overdueCount: z.number().int().min(0).default(0),
  dueSoonCount: z.number().int().min(0).default(0),
});
export type PipelineStageCountDto = z.infer<typeof PipelineStageCountDtoSchema>;

export const OrderBadgeDtoSchema = z.object({
  label: z.string().min(1),
  tone: z.enum(['primary', 'info', 'success', 'warning', 'danger', 'neutral']),
});
export type OrderBadgeDto = z.infer<typeof OrderBadgeDtoSchema>;

export const RecentOrderDtoSchema = z.object({
  id: z.string().min(1),
  orderNo: z.string().min(1),
  party: z.string().min(1),
  brand: z.string().min(1),
  plant: PlantSchema,
  productType: z.enum(['Tablet', 'Capsule', 'Dry Syrup', 'Liquid', 'External']).optional(),
  qtyBox: z.number().int().min(0).nullable().optional(),
  qtyStrip: z.number().int().min(0).nullable().optional(),
  qtyNos: z.number().int().min(0).nullable().optional(),
  qtyDisplay: z.string().optional(),
  stageKey: z.string().min(1),
  stageLabel: z.string().min(1),
  stageColorToken: StageColorTokenSchema,
  activeStageKeys: z.array(z.string()).default([]),
  processStepCount: z.number().int().min(0).optional(),
  status: OrderStatusSchema,
  qaStatus: QaStatusSchema,
  orderDate: z.string().min(1),
  stageStartedAt: z.string().min(1).optional(),
  stageCompletionDays: z.number().int().min(1).max(365).nullable().optional(),
  stageDueAt: z.string().nullable().optional(),
  slaState: StageSlaStateSchema.default('on_track'),
  daysRemaining: z.number().int().nullable().default(null),
  overdueDays: z.number().int().min(0).default(0),
  slaLabel: z.string().nullable().default(null),
  badges: z.array(OrderBadgeDtoSchema),
});
export type RecentOrderDto = z.infer<typeof RecentOrderDtoSchema>;

export const DashboardSummaryDtoSchema = z.object({
  kpis: DashboardKpisDtoSchema,
  stages: z.array(StageDefinitionDtoSchema),
  pipelineCounts: z.array(PipelineStageCountDtoSchema),
  recentOrders: z.array(RecentOrderDtoSchema),
  generatedAt: z.string().min(1),
});
export type DashboardSummaryDto = z.infer<typeof DashboardSummaryDtoSchema>;

export const OrdersListQuerySchema = PaginationQuerySchema.extend({
  plant: PlantFilterSchema,
  stage: z.string().trim().max(50).optional(),
  status: z.string().trim().max(50).optional(),
  sla: z.enum(['all', 'overdue', 'due_soon']).default('all'),
  fromDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter date in YYYY-MM-DD format')
    .optional(),
  toDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter date in YYYY-MM-DD format')
    .optional(),
  search: SafeSearchStringSchema.optional(),
}).strict();
export type OrdersListQuery = z.infer<typeof OrdersListQuerySchema>;

export const UpdateOrderStageSlaInputSchema = z
  .object({
    stageCompletionDays: z.number().int().min(1).max(365),
    stageStartedAt: z.string().datetime().optional(),
  })
  .strict();
export type UpdateOrderStageSlaInput = z.infer<typeof UpdateOrderStageSlaInputSchema>;
