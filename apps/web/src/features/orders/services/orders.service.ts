import {
  type AddOrderCommentInput,
  type CancelSalesOrderInput,
  type CreateSalesOrderInput,
  type NextOrderNumberDto,
  NextOrderNumberDtoSchema,
  type NextOrderNumberQuery,
  type OrdersListQuery,
  type PaginationMeta,
  type RecentOrderDto,
  RecentOrderDtoSchema,
  type SalesOrderDetailDto,
  SalesOrderDetailDtoSchema,
  type UpdateOrderProcessFlowInput,
  type UpdateOrderStageInput,
  type UpdateOrderStageSlaInput,
  type UpdateSalesOrderInput,
} from '@sanolet/contracts';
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
      status: query.status,
      sla: query.sla ?? 'all',
      fromDate: query.fromDate,
      toDate: query.toDate,
      search: query.search,
    },
    schema: OrdersListSchema,
    signal,
  });
  return { items: res.data, meta: res.meta };
}

export async function fetchNextOrderNumber(
  query: NextOrderNumberQuery,
  signal?: AbortSignal,
): Promise<NextOrderNumberDto> {
  const res = await apiRequest('/api/orders/next-number', {
    query: {
      plant: query.plant,
      productType: query.productType,
      orderDate: query.orderDate,
    },
    schema: NextOrderNumberDtoSchema,
    signal,
  });
  return res.data;
}

export async function createOrder(payload: CreateSalesOrderInput): Promise<SalesOrderDetailDto> {
  const res = await apiRequest('/api/orders', {
    method: 'POST',
    body: payload,
    schema: SalesOrderDetailDtoSchema,
  });
  return res.data;
}

export async function fetchOrderById(
  orderId: string,
  signal?: AbortSignal,
): Promise<SalesOrderDetailDto> {
  const res = await apiRequest(`/api/orders/${orderId}`, {
    schema: SalesOrderDetailDtoSchema,
    signal,
  });
  return res.data;
}

export async function updateOrder(
  orderId: string,
  payload: UpdateSalesOrderInput,
): Promise<SalesOrderDetailDto> {
  const res = await apiRequest(`/api/orders/${orderId}`, {
    method: 'PATCH',
    body: payload,
    schema: SalesOrderDetailDtoSchema,
  });
  return res.data;
}

export async function cancelOrder(
  orderId: string,
  payload: CancelSalesOrderInput,
): Promise<SalesOrderDetailDto> {
  const res = await apiRequest(`/api/orders/${orderId}/cancel`, {
    method: 'POST',
    body: payload,
    schema: SalesOrderDetailDtoSchema,
  });
  return res.data;
}

export async function updateOrderStage(
  orderId: string,
  stageKey: string,
  payload: UpdateOrderStageInput,
): Promise<SalesOrderDetailDto> {
  const res = await apiRequest(`/api/orders/${orderId}/stages/${stageKey}`, {
    method: 'PATCH',
    body: payload,
    schema: SalesOrderDetailDtoSchema,
  });
  return res.data;
}

export async function updateOrderProcessFlow(
  orderId: string,
  payload: UpdateOrderProcessFlowInput,
): Promise<SalesOrderDetailDto> {
  const res = await apiRequest(`/api/orders/${orderId}/process-flow`, {
    method: 'PATCH',
    body: payload,
    schema: SalesOrderDetailDtoSchema,
  });
  return res.data;
}

export async function addOrderComment(
  orderId: string,
  payload: AddOrderCommentInput,
): Promise<SalesOrderDetailDto> {
  const res = await apiRequest(`/api/orders/${orderId}/comments`, {
    method: 'POST',
    body: payload,
    schema: SalesOrderDetailDtoSchema,
  });
  return res.data;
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
