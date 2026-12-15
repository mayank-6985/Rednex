import { describe, expect, it } from 'vitest';
import {
  CreateSalesOrderInputSchema,
  ORDER_STAGE_PERMISSION_MAP,
  calculateRequiredFoils,
  formatNextOrderNumber,
  formatOrderQtyDisplay,
  generateOrderNumberPrefix,
  getStageReadPermission,
  getStageUpdatePermission,
  validateStageUpdatePayload,
} from './orders.js';
import { OrdersListQuerySchema } from './dashboard.js';

describe('Sales Order contracts & pure helpers', () => {
  it('generates plant/type order number prefixes matching RED-BT-2026-12-0001 format', () => {
    expect(generateOrderNumberPrefix('Beta', 'Tablet', '2026-12-15')).toBe('RED-BT-2026-12-');
    expect(generateOrderNumberPrefix('Beta', 'Capsule', '2026-12-01')).toBe('RED-BC-2026-12-');
    expect(generateOrderNumberPrefix('Beta', 'Dry Syrup', '2026-12-01')).toBe('RED-BD-2026-12-');
    expect(generateOrderNumberPrefix('General', 'Tablet', '2026-11-05')).toBe('RED-GT-2026-11-');
    expect(generateOrderNumberPrefix('General', 'Capsule', '2026-11-05')).toBe('RED-GC-2026-11-');
    expect(generateOrderNumberPrefix('General', 'Liquid', '2026-12-01')).toBe('RED-GL-2026-12-');
    expect(generateOrderNumberPrefix('General', 'External', '2026-12-01')).toBe('RED-GE-2026-12-');
    expect(formatNextOrderNumber('RED-BT-2026-12-', 1)).toBe('RED-BT-2026-12-0001');
    expect(formatNextOrderNumber('RED-BT-2026-12-', 42)).toBe('RED-BT-2026-12-0042');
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

  it('maps editable stage keys to strict read/update permissions', () => {
    expect(Object.keys(ORDER_STAGE_PERMISSION_MAP)).toEqual([
      'pis',
      'artwork',
      'qa',
      'pm_supply',
      'production',
      'qc',
      'packing',
      'dispatch',
    ]);
    expect(getStageReadPermission('qc')).toBe('qc:read');
    expect(getStageUpdatePermission('qc')).toBe('qc:update');
    expect(getStageUpdatePermission('unknown_stage')).toBeNull();
    expect(getStageReadPermission('unknown_stage')).toBeNull();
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

  it('validates stage updates differently for draft vs complete modes', () => {
    expect(validateStageUpdatePayload('pis', 'draft', { documentsRequired: [] }).success).toBe(
      true,
    );
    expect(validateStageUpdatePayload('pis', 'complete', { documentsRequired: [] }).success).toBe(
      false,
    );
    expect(
      validateStageUpdatePayload('pis', 'complete', { documentsRequired: ['COA', 'Packing Spec'] })
        .success,
    ).toBe(true);

    expect(
      validateStageUpdatePayload('artwork', 'complete', {
        monoBoxCode: 'ART-M-01',
        monoBoxApprovalDate: '2026-12-15',
        insertCode: 'ART-I-01',
        insertApprovalDate: '2026-12-15',
        labelCode: 'ART-L-01',
        labelApprovalDate: '2026-12-15',
      }).success,
    ).toBe(true);
    expect(
      validateStageUpdatePayload('artwork', 'complete', { monoBoxCode: 'ART-M-01' }).success,
    ).toBe(false);

    expect(
      validateStageUpdatePayload('qa', 'complete', {
        bmrNo: 'BMR-100',
        bmrIssueDate: '2026-12-10',
        bmrReceivedDate: '2026-12-12',
        bprNo: 'BPR-100',
        bprIssueDate: '2026-12-11',
        bprReceivedDate: '2026-12-13',
      }).success,
    ).toBe(true);

    expect(
      validateStageUpdatePayload('pm_supply', 'complete', {
        packingItems: ['Mono Box', 'Printed Foil'],
      }).success,
    ).toBe(true);
    expect(validateStageUpdatePayload('pm_supply', 'complete', { packingItems: [] }).success).toBe(
      false,
    );

    expect(
      validateStageUpdatePayload('production', 'complete', {
        startDate: '2026-12-15',
        endDate: '2026-12-18',
        batches: [{ batchNo: 'B01', mfgDate: '12/2026', expDate: '11/2029' }],
      }).success,
    ).toBe(true);
    expect(
      validateStageUpdatePayload('production', 'complete', {
        startDate: '2026-12-15',
        endDate: '2026-12-18',
        batches: [{ batchNo: 'B01', mfgDate: '2026-12', expDate: '11/2029' }],
      }).success,
    ).toBe(false);

    expect(
      validateStageUpdatePayload('qc', 'complete', {
        receiveDate: '2026-12-15',
        initialStabilityDate: '2026-12-16',
        afterStabilityReleaseDate: '2026-12-18',
      }).success,
    ).toBe(true);

    expect(
      validateStageUpdatePayload('packing', 'complete', {
        startDate: '2026-12-18',
        endDate: '2026-12-20',
        sampleWithdrawParty: true,
        sampleWithdrawRetain: false,
        sampleWithdrawStability: true,
        sampleWithdrawQc: true,
      }).success,
    ).toBe(true);

    expect(
      validateStageUpdatePayload('dispatch', 'complete', {
        dispatchDate: '2026-12-21',
        isPartialDispatch: false,
        dispatchQty: 20000,
      }).success,
    ).toBe(true);
    expect(
      validateStageUpdatePayload('dispatch', 'complete', {
        dispatchDate: '2026-12-21',
        isPartialDispatch: true,
        dispatchQty: 0,
      }).success,
    ).toBe(false);

    expect(validateStageUpdatePayload('unknown', 'draft', {}).success).toBe(false);
  });

  it('extends OrdersListQuerySchema with status, fromDate, and toDate filters', () => {
    const parsed = OrdersListQuerySchema.safeParse({
      page: '1',
      limit: '20',
      plant: 'Beta',
      status: 'pis',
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
