import {
  type DashboardSummaryDto,
  DashboardSummaryDtoSchema,
  type DashboardSummaryQuery,
} from '@sanolet/contracts';
import { apiRequest } from '@/shared/api/apiClient';

export async function fetchDashboardSummary(
  query: DashboardSummaryQuery,
  signal?: AbortSignal,
): Promise<DashboardSummaryDto> {
  const res = await apiRequest('/api/dashboard/summary', {
    query: {
      plant: query.plant,
      stage: query.stage,
      search: query.search,
    },
    schema: DashboardSummaryDtoSchema,
    signal,
  });
  return res.data;
}
