import { type OrdersListQuery, type UpdateOrderStageSlaInput } from '@rednex/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardQueryKeys } from '@/features/dashboard/hooks/useDashboardSummary';
import { fetchOrders, updateOrderStageSla } from '../services/orders.service';

export const ordersQueryKeys = {
  all: ['orders'] as const,
  list: (query: Partial<OrdersListQuery>) => [...ordersQueryKeys.all, 'list', query] as const,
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
