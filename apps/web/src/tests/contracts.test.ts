import {
  AuditLogDtoSchema,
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
} from '@rednex/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/apiClient';
import { resetMockState } from './msw/mockDb';

describe('MSW contract verification against @rednex/contracts', () => {
  beforeEach(() => {
    resetMockState();
  });

  it('validates all MSW mock endpoints strictly against shared zod schemas', async () => {
    const me = await apiRequest('/api/auth/me', { schema: AuthSessionDtoSchema });
    expect(me.data.user.email).toBe('admin@rednexpharma.com');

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
    expect(catalog.data.length).toBeGreaterThan(0);

    const audit = await apiRequest('/api/audit-logs', { schema: z.array(AuditLogDtoSchema) });
    expect(audit.data.length).toBeGreaterThan(0);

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
    expect(nextNo.data.nextOrderNo).toBe('RED-BT-2026-12-0001');

    const orderDetail = await apiRequest('/api/orders/65c000000000000000000001', {
      schema: SalesOrderDetailDtoSchema,
    });
    expect(orderDetail.data.orderNo).toBe('RDX-BD-2026-12-0001');
  });
});
