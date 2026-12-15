import { z } from 'zod';
import { PlantFilterSchema, PlantSchema, SafeSearchStringSchema } from './common.js';
import { StageColorTokenSchema, StageDefinitionDtoSchema } from './stages.js';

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
});
export type DashboardKpisDto = z.infer<typeof DashboardKpisDtoSchema>;

export const PipelineStageCountDtoSchema = StageDefinitionDtoSchema.extend({
  count: z.number().int().min(0),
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
  stageKey: z.string().min(1),
  stageLabel: z.string().min(1),
  stageColorToken: StageColorTokenSchema,
  status: OrderStatusSchema,
  qaStatus: QaStatusSchema,
  orderDate: z.string().min(1),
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
