import { z } from 'zod';
import { PaginationQuerySchema } from './common.js';

export const AuditTargetResourceSchema = z.enum(['user', 'role', 'stage', 'order', 'product']);
export type AuditTargetResource = z.infer<typeof AuditTargetResourceSchema>;

export const AuditActionSchema = z.enum([
  'create',
  'update',
  'status_change',
  'password_reset',
  'role_update',
  'stage_reorder',
  'stage_parallel_toggle',
  'stage_target_days_update',
  'order_sla_update',
  'order_create',
  'order_update',
  'order_cancel',
  'order_stage_update',
  'order_comment',
]);
export type AuditAction = z.infer<typeof AuditActionSchema>;

export const AuditLogListQuerySchema = PaginationQuerySchema.extend({
  targetResource: AuditTargetResourceSchema.optional(),
  targetId: z.string().trim().min(1).max(64).optional(),
}).strict();
export type AuditLogListQuery = z.infer<typeof AuditLogListQuerySchema>;

export const AuditLogDtoSchema = z.object({
  id: z.string().min(1),
  actorId: z.string().min(1),
  actorName: z.string().min(1),
  actorEmail: z.string().email(),
  targetResource: AuditTargetResourceSchema,
  targetId: z.string().min(1),
  action: AuditActionSchema,
  summary: z.string().min(1),
  before: z.record(z.unknown()).nullable(),
  after: z.record(z.unknown()).nullable(),
  timestamp: z.string().min(1),
});
export type AuditLogDto = z.infer<typeof AuditLogDtoSchema>;
