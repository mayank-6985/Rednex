import {
  type AddOrderCommentInput,
  type CancelSalesOrderInput,
  type CreateSalesOrderInput,
  type NextOrderNumberQuery,
  type OrdersListQuery,
  type UpdateOrderProcessFlowInput,
  type UpdateOrderStageInput,
  type UpdateOrderStageSlaInput,
  type UpdateSalesOrderInput,
} from '@sanolet/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardQueryKeys } from '@/features/dashboard/hooks/useDashboardSummary';
import { stagesQueryKeys } from '@/features/workflow/hooks/useStages';
import {
  addOrderComment,
  cancelOrder,
  createOrder,
  fetchNextOrderNumber,
  fetchOrderById,
  fetchOrders,
  updateOrder,
  updateOrderProcessFlow,
  updateOrderStage,
  updateOrderStageSla,
} from '../services/orders.service';

export const ordersQueryKeys = {
  all: ['orders'] as const,
  list: (query: Partial<OrdersListQuery>) => [...ordersQueryKeys.all, 'list', query] as const,
  detail: (orderId: string) => [...ordersQueryKeys.all, 'detail', orderId] as const,
  nextNumber: (query: NextOrderNumberQuery) =>
    [...ordersQueryKeys.all, 'nextNumber', query] as const,
};

export function useOrders(query: Partial<OrdersListQuery>, enabled = true) {
  return useQuery({
    queryKey: ordersQueryKeys.list(query),
    queryFn: ({ signal }) => fetchOrders(query, signal),
    enabled,
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
  });
}

export function useOrder(orderId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ordersQueryKeys.detail(orderId ?? ''),
    queryFn: ({ signal }) => fetchOrderById(orderId!, signal),
    enabled: Boolean(orderId) && enabled,
    staleTime: 15 * 1000,
  });
}

export function useNextOrderNumber(query: NextOrderNumberQuery | null, enabled = true) {
  return useQuery({
    queryKey: query
      ? ordersQueryKeys.nextNumber(query)
      : ([...ordersQueryKeys.all, 'nextNumber', 'idle'] as const),
    queryFn: ({ signal }) => fetchNextOrderNumber(query!, signal),
    enabled: Boolean(query) && enabled,
    staleTime: 10 * 1000,
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateSalesOrderInput) => createOrder(payload),
    onSuccess: (created) => {
      queryClient.setQueryData(ordersQueryKeys.detail(created.id), created);
      void queryClient.invalidateQueries({ queryKey: ordersQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: stagesQueryKeys.all });
    },
  });
}

export function useUpdateOrder(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSalesOrderInput) => updateOrder(orderId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(ordersQueryKeys.detail(orderId), updated);
      void queryClient.invalidateQueries({ queryKey: ordersQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
    },
  });
}

export function useCancelOrder(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CancelSalesOrderInput) => cancelOrder(orderId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(ordersQueryKeys.detail(orderId), updated);
      void queryClient.invalidateQueries({ queryKey: ordersQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
    },
  });
}

export function useUpdateOrderProcessFlow(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateOrderProcessFlowInput) => updateOrderProcessFlow(orderId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(ordersQueryKeys.detail(orderId), updated);
      void queryClient.invalidateQueries({ queryKey: ordersQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: stagesQueryKeys.all });
    },
  });
}

export function useUpdateOrderStage(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ stageKey, payload }: { stageKey: string; payload: UpdateOrderStageInput }) =>
      updateOrderStage(orderId, stageKey, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(ordersQueryKeys.detail(orderId), updated);
      void queryClient.invalidateQueries({ queryKey: ordersQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: stagesQueryKeys.all });
    },
  });
}

export function useAddOrderComment(orderId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: AddOrderCommentInput) => addOrderComment(orderId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(ordersQueryKeys.detail(orderId), updated);
    },
  });
}

export function useUpdateOrderStageSla() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ orderId, payload }: { orderId: string; payload: UpdateOrderStageSlaInput }) =>
      updateOrderStageSla(orderId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ordersQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.all });
    },
  });
}
