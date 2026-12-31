import { z } from 'zod';

export const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const ObjectIdStringSchema = z
  .string()
  .regex(OBJECT_ID_REGEX, 'Must be a valid 24-character hex identifier');

export const PlantSchema = z.enum(['Beta', 'General'], {
  errorMap: () => ({ message: 'Please select a plant' }),
});
export type Plant = z.infer<typeof PlantSchema>;

export const PlantFilterSchema = z.enum(['All', 'Beta', 'General']).default('All');
export type PlantFilter = z.infer<typeof PlantFilterSchema>;

export const PlantScopeSchema = z.enum(['All', 'Beta', 'General'], {
  errorMap: () => ({ message: 'Please select a plant scope' }),
});
export type PlantScope = z.infer<typeof PlantScopeSchema>;

export const SortOrderSchema = z.enum(['asc', 'desc']).default('desc');
export type SortOrder = z.infer<typeof SortOrderSchema>;

export const PaginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const SafeSearchStringSchema = z.string().trim().max(100);

export const ApiErrorCodeSchema = z.enum([
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VALIDATION_ERROR',
  'CONFLICT',
  'EMAIL_ALREADY_EXISTS',
  'ROLE_NAME_EXISTS',
  'STAGE_KEY_EXISTS',
  'LAST_ADMIN_PROTECTED',
  'SELF_DEMOTION_FORBIDDEN',
  'SELF_DEACTIVATION_FORBIDDEN',
  'PRIVILEGE_ESCALATION_FORBIDDEN',
  'SYSTEM_ROLE_PROTECTED',
  'SYSTEM_STAGE_PROTECTED',
  'STAGE_IN_USE',
  'PARALLEL_STAGE_LOCKED',
  'INVALID_STAGE_SEQUENCE',
  'CONCURRENCY_CONFLICT',
  'ACCOUNT_LOCKED',
  'ACCOUNT_INACTIVE',
  'INVALID_CREDENTIALS',
  'PASSWORD_CHANGE_REQUIRED',
  'RATE_LIMITED',
  'CSRF_VALIDATION_FAILED',
  'NETWORK_ERROR',
  'TIMEOUT',
  'INTERNAL_ERROR',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export const PaginationMetaSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export const ApiErrorDetailSchema = z.object({
  code: ApiErrorCodeSchema,
  message: z.string(),
  fieldErrors: z.record(z.array(z.string())).optional(),
});
export type ApiErrorDetail = z.infer<typeof ApiErrorDetailSchema>;

export const ApiErrorEnvelopeSchema = z.object({
  success: z.literal(false),
  error: ApiErrorDetailSchema,
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export function createSuccessEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    success: z.literal(true),
    data: dataSchema,
    meta: PaginationMetaSchema.optional(),
  });
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export type ApiResponse<T> = ApiSuccessEnvelope<T> | ApiErrorEnvelope;
