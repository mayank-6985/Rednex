import {
  type AuditLogDto,
  AuditLogDtoSchema,
  type AuditLogListQuery,
  type PaginationMeta,
} from '@rednex/contracts';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/apiClient';

const AuditListSchema = z.array(AuditLogDtoSchema);

export interface AuditListResult {
  items: AuditLogDto[];
  meta: PaginationMeta;
}

export async function fetchAuditLogs(
  query: AuditLogListQuery,
  signal?: AbortSignal,
): Promise<AuditListResult> {
  const res = await apiRequest('/api/audit-logs', {
    query: {
      page: query.page,
      limit: query.limit,
      targetResource: query.targetResource,
      targetId: query.targetId,
    },
    schema: AuditListSchema,
    signal,
  });
  return {
    items: res.data,
    meta: res.meta ?? {
      page: query.page,
      limit: query.limit,
      total: res.data.length,
      totalPages: res.data.length === 0 ? 0 : 1,
    },
  };
}
