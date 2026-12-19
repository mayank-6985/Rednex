import {
  AuthSessionDtoSchema,
  DashboardSummaryDtoSchema,
  NextOrderNumberDtoSchema,
  PermissionCatalogGroupDtoSchema,
  ProductBrandDtoSchema,
  ProductLookupsDtoSchema,
  RoleDtoSchema,
  SalesOrderDetailDtoSchema,
  StageDefinitionDtoSchema,
  UserDtoSchema,
} from '@sanolet/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/apiClient';
import { resetMockState } from './msw/mockDb';

describe('MSW contract verification against @sanolet/contracts', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('validates all MSW mock endpoints strictly against shared zod schemas', async () => {
    const me = await apiRequest('/api/auth/me', { schema: AuthSessionDtoSchema });
    expect(me.data.user.email).toBe('admin@sanolet.com');

    const stages = await apiRequest('/api/stages', { schema: z.array(StageDefinitionDtoSchema) });
    expect(stages.data.length).toBe(8);

    const summary = await apiRequest('/api/dashboard/summary', {
      schema: DashboardSummaryDtoSchema,
    });
    expect(summary.data.kpis.total).toBe(10);

    const users = await apiRequest('/api/users', { schema: z.array(UserDtoSchema) });
    expect(users.data.length).toBeGreaterThan(0);

    const roles = await apiRequest('/api/roles', { schema: z.array(RoleDtoSchema) });
    expect(roles.data.length).toBe(12);

    const catalog = await apiRequest('/api/permissions', {
      schema: z.array(PermissionCatalogGroupDtoSchema),
    });
    expect(catalog.data.some((g) => g.groupKey === 'processes')).toBe(true);
    expect(catalog.data.flatMap((g) => g.items.map((i) => i.code))).not.toContain('audit:read');

    const lookups = await apiRequest('/api/products/lookups', {
      schema: ProductLookupsDtoSchema,
    });
    expect(lookups.data.manufacturers.length).toBe(4);

    const products = await apiRequest('/api/products', {
      schema: z.array(ProductBrandDtoSchema),
    });
    expect(products.data.length).toBe(5);

    const nextNo = await apiRequest('/api/orders/next-number', {
      query: { plant: 'Beta', productType: 'Tablet', orderDate: '2026-12-15' },
      schema: NextOrderNumberDtoSchema,
    });
    expect(nextNo.data.nextOrderNo).toBe('SNL-BT-2026-12-0001');

    const orderDetail = await apiRequest('/api/orders/65c000000000000000000001', {
      schema: SalesOrderDetailDtoSchema,
    });
    expect(orderDetail.data.orderNo).toBe('SNL-BD-2026-12-0001');
    expect(orderDetail.data.processFlow.length).toBeGreaterThan(0);

    const updatedFlow = await apiRequest('/api/orders/65c000000000000000000001/process-flow', {
      method: 'PATCH',
      body: {
        processFlow: orderDetail.data.processFlow.map((step) => ({
          stageKey: step.stageKey,
          isParallel: step.isParallel,
          parallelGroupId: step.parallelGroupId,
          targetDays: step.targetDays,
        })),
        version: orderDetail.data.version,
      },
      schema: SalesOrderDetailDtoSchema,
    });
    expect(updatedFlow.data.version).toBe(orderDetail.data.version + 1);
  });
});
