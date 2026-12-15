import {
  type OrdersListQuery,
  type PaginationMeta,
  type RecentOrderDto,
  RecentOrderDtoSchema,
  type UpdateOrderStageSlaInput,
} from '@rednex/contracts';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/apiClient';

const OrdersListSchema = z.array(RecentOrderDtoSchema);

export interface OrdersListResult {
  items: RecentOrderDto[];
  meta?: PaginationMeta;
}

export async function fetchOrders(
  query: Partial<OrdersListQuery>,
  signal?: AbortSignal,
): Promise<OrdersListResult> {
  const res = await apiRequest('/api/orders', {
    query: {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      plant: query.plant ?? 'All',
      stage: query.stage,
      sla: query.sla ?? 'all',
      search: query.search,
    },
    schema: OrdersListSchema,
    signal,
  });
  return { items: res.data, meta: res.meta };
}

export async function updateOrderStageSla(
  orderId: string,
  payload: UpdateOrderStageSlaInput,
): Promise<RecentOrderDto> {
  const res = await apiRequest(`/api/orders/${orderId}/stage-sla`, {
    method: 'PATCH',
    body: payload,
    schema: RecentOrderDtoSchema,
  });
  return res.data;
}
