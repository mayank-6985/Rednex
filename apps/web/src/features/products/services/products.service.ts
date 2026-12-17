import {
  type CreateProductBrandInput,
  type PaginationMeta,
  type ProductBrandDto,
  ProductBrandDtoSchema,
  type ProductListQuery,
  type ProductLookupsDto,
  ProductLookupsDtoSchema,
  type ProductStatus,
  type UpdateProductBrandInput,
} from '@sanolet/contracts';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/apiClient';

const ProductListSchema = z.array(ProductBrandDtoSchema);

export interface ProductListResult {
  items: ProductBrandDto[];
  meta?: PaginationMeta;
}

export async function fetchProductLookups(signal?: AbortSignal): Promise<ProductLookupsDto> {
  const res = await apiRequest('/api/products/lookups', {
    schema: ProductLookupsDtoSchema,
    signal,
  });
  return res.data;
}

export async function fetchProducts(
  query: Partial<ProductListQuery>,
  signal?: AbortSignal,
): Promise<ProductListResult> {
  const res = await apiRequest('/api/products', {
    query: {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      plant: query.plant ?? 'All',
      productType: query.productType,
      market: query.market,
      status: query.status,
      search: query.search,
    },
    schema: ProductListSchema,
    signal,
  });
  return { items: res.data, meta: res.meta };
}

export async function fetchProduct(id: string, signal?: AbortSignal): Promise<ProductBrandDto> {
  const res = await apiRequest(`/api/products/${id}`, {
    schema: ProductBrandDtoSchema,
    signal,
  });
  return res.data;
}

export async function createProduct(payload: CreateProductBrandInput): Promise<ProductBrandDto> {
  const res = await apiRequest('/api/products', {
    method: 'POST',
    body: payload,
    schema: ProductBrandDtoSchema,
  });
  return res.data;
}

export async function updateProduct(
  id: string,
  payload: UpdateProductBrandInput,
): Promise<ProductBrandDto> {
  const res = await apiRequest(`/api/products/${id}`, {
    method: 'PATCH',
    body: payload,
    schema: ProductBrandDtoSchema,
  });
  return res.data;
}

export async function updateProductStatus(
  id: string,
  status: ProductStatus,
): Promise<ProductBrandDto> {
  const res = await apiRequest(`/api/products/${id}/status`, {
    method: 'PATCH',
    body: { status },
    schema: ProductBrandDtoSchema,
  });
  return res.data;
}
