import { describe, expect, it } from 'vitest';
import {
  CreateSalesOrderInputSchema,
  calculateRequiredFoils,
  formatNextOrderNumber,
  formatOrderQtyDisplay,
  generateOrderNumberPrefix,
} from './orders.js';
import { OrdersListQuerySchema } from './dashboard.js';

describe('Sales Order contracts & pure helpers', () => {
  it('generates plant/type order number prefixes matching SNL-BT-2026-12-0001 format', () => {
    expect(generateOrderNumberPrefix('Beta', 'Tablet', '2026-12-15')).toBe('SNL-BT-2026-12-');
    expect(generateOrderNumberPrefix('Beta', 'Capsule', '2026-12-01')).toBe('SNL-BC-2026-12-');
    expect(generateOrderNumberPrefix('Beta', 'Dry Syrup', '2026-12-01')).toBe('SNL-BD-2026-12-');
    expect(generateOrderNumberPrefix('General', 'Tablet', '2026-11-05')).toBe('SNL-GT-2026-11-');
    expect(generateOrderNumberPrefix('General', 'Capsule', '2026-11-05')).toBe('SNL-GC-2026-11-');
    expect(generateOrderNumberPrefix('General', 'Liquid', '2026-12-01')).toBe('SNL-GL-2026-12-');
    expect(generateOrderNumberPrefix('General', 'External', '2026-12-01')).toBe('SNL-GE-2026-12-');
    expect(formatNextOrderNumber('SNL-BT-2026-12-', 1)).toBe('SNL-BT-2026-12-0001');
    expect(formatNextOrderNumber('SNL-BT-2026-12-', 42)).toBe('SNL-BT-2026-12-0042');
  });

  it('calculates required printed & base foil deterministically and formats quantities', () => {
    const foils = calculateRequiredFoils(120000, {
      printedFoilPerKg: '9.85',
      baseFoilPerKg: '29.4',
    });
    expect(foils).toEqual({ printedFoilKg: 11.82, baseFoilKg: 35.28 });

    expect(calculateRequiredFoils(0, { printedFoilPerKg: '9.85', baseFoilPerKg: '29.4' })).toEqual({
      printedFoilKg: null,
      baseFoilKg: null,
    });
    expect(calculateRequiredFoils(100000, null)).toEqual({
      printedFoilKg: null,
      baseFoilKg: null,
    });
    expect(
      calculateRequiredFoils(100000, { printedFoilPerKg: 'abc', baseFoilPerKg: '-2' }),
    ).toEqual({ printedFoilKg: null, baseFoilKg: null });

    expect(
      formatOrderQtyDisplay({
        productType: 'Tablet',
        qtyBox: 3000,
        qtyStrip: 30000,
        qtyNos: 300000,
      }),
    ).toBe('3,000 box / 30,000 strip / 3,00,000 nos');
    expect(formatOrderQtyDisplay({ productType: 'Dry Syrup', qtyNos: 20000 })).toBe('20,000 nos');
    expect(formatOrderQtyDisplay({ productType: 'External', qtyNos: null })).toBe('—');
  });

  it('enforces plant/productType compatibility and conditional qty fields on create', () => {
    const badCombo = CreateSalesOrderInputSchema.safeParse({
      plant: 'Beta',
      productType: 'External',
      orderDate: '2026-12-15',
      partyName: 'Afrinext',
      productId: '65b300000000000000000001',
      qtyNos: 1000,
      shelfLifeMonths: 24,
    });
    expect(badCombo.success).toBe(false);

    const missingBoxStrip = CreateSalesOrderInputSchema.safeParse({
      plant: 'Beta',
      productType: 'Tablet',
      orderDate: '2026-12-15',
      partyName: 'Afrinext',
      productId: '65b300000000000000000001',
      qtyNos: 120000,
      shelfLifeMonths: 36,
    });
    expect(missingBoxStrip.success).toBe(false);

    const validTablet = CreateSalesOrderInputSchema.safeParse({
      plant: 'Beta',
      productType: 'Tablet',
      orderDate: '2026-12-15',
      partyName: 'Afrinext Overseas',
      productId: '65b300000000000000000001',
      qtyBox: 1000,
      qtyStrip: 10000,
      qtyNos: 100000,
      shelfLifeMonths: 36,
      rate: 17,
      remarks: 'Urgent export batch',
    });
    expect(validTablet.success).toBe(true);

    const validDrySyrup = CreateSalesOrderInputSchema.safeParse({
      plant: 'Beta',
      productType: 'Dry Syrup',
      orderDate: '2026-12-15',
      partyName: 'Afrinext Overseas',
      productId: '65b300000000000000000001',
      qtyNos: 20000,
      shelfLifeMonths: 36,
    });
    expect(validDrySyrup.success).toBe(true);
  });

  it('extends OrdersListQuerySchema with status, fromDate, and toDate filters', () => {
    const parsed = OrdersListQuerySchema.safeParse({
      page: '1',
      limit: '20',
      plant: 'Beta',
      status: 'granulation',
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
    });
    expect(parsed.success).toBe(true);
    const badDate = OrdersListQuerySchema.safeParse({
      fromDate: '12-01-2026',
    });
    expect(badDate.success).toBe(false);
  });
});
