import { type AuditLogListQuery } from '@rednex/contracts';
import type { FilterQuery } from 'mongoose';
import { buildPaginationMeta } from '@/lib/queryHelpers';
import {
  type AuditLogDoc,
  auditLogRepository,
  toAuditLogDto,
} from '@/repositories/audit.repository';

export const auditService = {
  async listLogs(query: AuditLogListQuery) {
    const filter: FilterQuery<AuditLogDoc> = {};
    if (query.targetResource) filter.targetResource = query.targetResource;
    if (query.targetId) filter.targetId = query.targetId;

    const skip = (query.page - 1) * query.limit;
    const { items, total } = await auditLogRepository.list({
      filter,
      skip,
      limit: query.limit,
    });
    return {
      items: items.map(toAuditLogDto),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  },
};
