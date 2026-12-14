import { type AuditLogListQuery } from '@rednex/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchAuditLogs } from '../services/audit.service';

export const auditQueryKeys = {
  all: ['audit'] as const,
  list: (query: AuditLogListQuery) => [...auditQueryKeys.all, 'list', query] as const,
};

export function useAuditLogs(query: AuditLogListQuery, enabled = true) {
  return useQuery({
    queryKey: auditQueryKeys.list(query),
    queryFn: ({ signal }) => fetchAuditLogs(query, signal),
    enabled,
    staleTime: 15 * 1000,
    placeholderData: keepPreviousData,
  });
}
