import {
  type CreateProductBrandInput,
  type ProductListQuery,
  type ProductStatus,
  type UpdateProductBrandInput,
} from '@sanolet/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createProduct,
  fetchProduct,
  fetchProductLookups,
  fetchProducts,
  updateProduct,
  updateProductStatus,
} from '../services/products.service';

export const productsQueryKeys = {
  all: ['products'] as const,
  lookups: () => [...productsQueryKeys.all, 'lookups'] as const,
  list: (query: Partial<ProductListQuery>) => [...productsQueryKeys.all, 'list', query] as const,
  detail: (id: string) => [...productsQueryKeys.all, 'detail', id] as const,
};

export function useProductLookups(enabled = true) {
  return useQuery({
    queryKey: productsQueryKeys.lookups(),
    queryFn: ({ signal }) => fetchProductLookups(signal),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useProducts(query: Partial<ProductListQuery>, enabled = true) {
  return useQuery({
    queryKey: productsQueryKeys.list(query),
    queryFn: ({ signal }) => fetchProducts(query, signal),
    enabled,
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
  });
}

export function useProduct(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: productsQueryKeys.detail(id ?? 'new'),
    queryFn: ({ signal }) => fetchProduct(id!, signal),
    enabled: Boolean(id) && enabled,
    staleTime: 30 * 1000,
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateProductBrandInput) => createProduct(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: productsQueryKeys.all });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateProductBrandInput }) =>
      updateProduct(id, payload),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: productsQueryKeys.detail(vars.id) });
      void queryClient.invalidateQueries({ queryKey: productsQueryKeys.all });
    },
  });
}

export function useUpdateProductStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ProductStatus }) =>
      updateProductStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: productsQueryKeys.all });
    },
  });
}
