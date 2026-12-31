import { describe, expect, it } from 'vitest';
import {
  CreateSalesOrderInputSchema,
  type OrderProcessStepDto,
  UpdateOrderProcessFlowInputSchema,
  buildDefaultOrderProcessFlow,
  calculateRequiredFoils,
  formatNextOrderNumber,
  formatOrderQtyDisplay,
  generateOrderNumberPrefix,
  groupOrderProcessFlowByStep,
  hasTerminalBeforeNonTerminal,
  normalizeOrderProcessSteps,
  syncOrderExecutionState,
  toggleOrderStepParallel,
} from './orders.js';
import { type StageDefinitionDto } from './stages.js';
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

    const emptySelects = CreateSalesOrderInputSchema.safeParse({
      plant: '',
      productType: '',
      orderDate: '2026-12-15',
      partyName: '',
      productId: '',
      qtyNos: 0,
      shelfLifeMonths: 24,
    });
    expect(emptySelects.success).toBe(false);
    if (!emptySelects.success) {
      const messages = emptySelects.error.issues.map((i) => i.message);
      expect(messages).toContain('Please select a plant');
      expect(messages).toContain('Please select a product type');
      expect(messages).toContain('Please enter party name');
      expect(messages).toContain('Please select a brand');
      expect(messages.join(' ')).not.toMatch(/Invalid enum value/i);
    }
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

  it('builds, validates, toggles parallel groups, and evaluates true parallel execution for per-order process flows', () => {
    const sampleCatalog: StageDefinitionDto[] = [
      {
        id: '65e000000000000000000001',
        key: 'pis',
        label: 'PIS Review',
        description: '',
        sequence: 1,
        displayOrder: 1,
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: false,
        isSystem: false,
        isTerminal: false,
        isActive: true,
        showInSidebar: true,
        sidebarPath: '/orders?stage=pis',
        requiredPermission: 'pis:read',
        colorToken: 'teal',
        targetDays: 7,
        fields: [],
        version: 0,
      },
      {
        id: '65e000000000000000000002',
        key: 'artwork',
        label: 'Artwork',
        description: '',
        sequence: 2,
        displayOrder: 2,
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: false,
        isSystem: false,
        isTerminal: false,
        isActive: true,
        showInSidebar: true,
        sidebarPath: '/orders?stage=artwork',
        requiredPermission: 'artwork:read',
        colorToken: 'violet',
        targetDays: 5,
        fields: [],
        version: 0,
      },
      {
        id: '65e000000000000000000003',
        key: 'qc',
        label: 'QC',
        description: '',
        sequence: 3,
        displayOrder: 3,
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: false,
        isSystem: false,
        isTerminal: false,
        isActive: false, // archived globally -> omitted from new default order flow
        showInSidebar: true,
        sidebarPath: '/orders?stage=qc',
        requiredPermission: 'qc:read',
        colorToken: 'cyan',
        targetDays: 3,
        fields: [],
        version: 0,
      },
      {
        id: '65e000000000000000000004',
        key: 'dispatched',
        label: 'Dispatched',
        description: '',
        sequence: 4,
        displayOrder: 4,
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: true,
        isSystem: false,
        isTerminal: true,
        isActive: true,
        showInSidebar: true,
        sidebarPath: '/orders?stage=dispatched',
        requiredPermission: 'dispatched:read',
        colorToken: 'emerald',
        targetDays: null,
        fields: [],
        version: 0,
      },
    ];

    // Default flow excludes archived stages and preserves order
    const defaultFlow = buildDefaultOrderProcessFlow(sampleCatalog);
    expect(defaultFlow.map((s) => s.stageKey)).toEqual(['pis', 'artwork', 'dispatched']);

    // Reject duplicate stageKey in CreateSalesOrderInputSchema.processFlow & UpdateOrderProcessFlowInputSchema
    const dupCreate = CreateSalesOrderInputSchema.safeParse({
      plant: 'Beta',
      productType: 'Dry Syrup',
      orderDate: '2026-12-15',
      partyName: 'Afrinext',
      productId: '65b300000000000000000001',
      qtyNos: 1000,
      shelfLifeMonths: 24,
      processFlow: [
        { stageKey: 'pis', isParallel: false },
        { stageKey: 'pis', isParallel: false },
      ],
    });
    expect(dupCreate.success).toBe(false);

    const emptyUpdate = UpdateOrderProcessFlowInputSchema.safeParse({
      processFlow: [],
      version: 0,
    });
    expect(emptyUpdate.success).toBe(false);

    // Parallel toggle pairs Artwork with PIS (Step 1 Parallel) and supports multi-step groups
    const paired = toggleOrderStepParallel(defaultFlow, 'artwork', true);
    expect(paired.ok).toBe(true);
    if (!paired.ok) return;
    expect(paired.steps[0]?.sequence).toBe(1);
    expect(paired.steps[1]?.sequence).toBe(1);
    expect(paired.steps[0]?.parallelGroupId).toBe(paired.steps[1]?.parallelGroupId);
    expect(paired.steps[2]?.sequence).toBe(2);

    // Rejects pairing terminal stage
    const termToggle = toggleOrderStepParallel(paired.steps, 'dispatched', true);
    expect(termToggle.ok).toBe(false);

    // Normalize + Group renders parallel Step 1 together
    const normalized = normalizeOrderProcessSteps(paired.steps);
    const groups = groupOrderProcessFlowByStep(normalized);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.isParallel).toBe(true);
    expect(groups[0]?.stages.map((s) => s.stageKey)).toEqual(['pis', 'artwork']);

    // True parallel execution:
    // 1. On creation: BOTH pis & artwork start in_progress; activeStageKeys = ['pis', 'artwork']; earliest deadline = artwork (5d)
    const initial = syncOrderExecutionState({
      processFlow: normalized,
      stageStatuses: {},
      orderStatus: 'ACTIVE',
      nowIso: '2026-12-15T00:00:00.000Z',
    });
    expect(initial.stageStatuses.pis).toBe('in_progress');
    expect(initial.stageStatuses.artwork).toBe('in_progress');
    expect(initial.stageStatuses.dispatched).toBe('upcoming');
    expect(initial.activeStageKeys).toEqual(['pis', 'artwork']);
    expect(initial.stageKey).toBe('artwork'); // artwork due in 5d vs pis 7d
    expect(initial.stageCompletionDays).toBe(5);

    // 2. Completing artwork ONLY leaves Step 1 active on pis (does NOT advance to Step 2 yet!)
    const afterArtwork: OrderProcessStepDto[] = initial.processFlow.map((step) =>
      step.stageKey === 'artwork' ? { ...step, completedAt: '2026-12-16T00:00:00.000Z' } : step,
    );
    const mid = syncOrderExecutionState({
      processFlow: afterArtwork,
      stageStatuses: { ...initial.stageStatuses, artwork: 'completed' },
      orderStatus: 'ACTIVE',
      nowIso: '2026-12-16T00:00:00.000Z',
    });
    expect(mid.stageStatuses.pis).toBe('in_progress');
    expect(mid.stageStatuses.dispatched).toBe('upcoming');
    expect(mid.activeStageKeys).toEqual(['pis']);
    expect(mid.stageKey).toBe('pis');
    expect(mid.stageStartedAt).toBe('2026-12-15T00:00:00.000Z');
    expect(mid.stageCompletionDays).toBe(7);

    // 3. Completing pis finishes Step 1 -> advances to Step 2 (dispatched)!
    const afterPis: OrderProcessStepDto[] = mid.processFlow.map((step) =>
      step.stageKey === 'pis' ? { ...step, completedAt: '2026-12-17T00:00:00.000Z' } : step,
    );
    const step2 = syncOrderExecutionState({
      processFlow: afterPis,
      stageStatuses: { ...mid.stageStatuses, pis: 'completed' },
      orderStatus: 'ACTIVE',
      nowIso: '2026-12-17T00:00:00.000Z',
    });
    expect(step2.stageStatuses.dispatched).toBe('in_progress');
    expect(step2.activeStageKeys).toEqual(['dispatched']);
    expect(step2.stageKey).toBe('dispatched');
    expect(step2.stageCompletionDays).toBeNull();

    // Terminal-before-non-terminal guard, parallel unpair/guards, CANCELLED/DISPATCHED/empty states
    expect(hasTerminalBeforeNonTerminal(step2.processFlow)).toBe(false);
    expect(hasTerminalBeforeNonTerminal([step2.processFlow[2]!, step2.processFlow[0]!])).toBe(true);

    expect(toggleOrderStepParallel(normalized, 'unknown', true).ok).toBe(false);
    expect(toggleOrderStepParallel(normalized, 'pis', true).ok).toBe(false);
    expect(toggleOrderStepParallel(normalized, 'artwork', true, new Set(['artwork'])).ok).toBe(
      false,
    );
    expect(toggleOrderStepParallel(normalized, 'artwork', true, new Set(['pis'])).ok).toBe(false);
    expect(toggleOrderStepParallel([normalized[2]!, normalized[0]!], 'pis', true).ok).toBe(false);

    const unpaired = toggleOrderStepParallel(normalized, 'artwork', false);
    expect(unpaired.ok).toBe(true);
    if (unpaired.ok) {
      expect(unpaired.steps[0]?.isParallel).toBe(false);
      expect(unpaired.steps[1]?.isParallel).toBe(false);
    }

    // Raw isParallel without explicit parallelGroupId auto-pairs with preceding step
    const autoPaired = normalizeOrderProcessSteps([
      { stageKey: 'pis', isParallel: false, isTerminal: false },
      { stageKey: 'artwork', isParallel: true, isTerminal: false },
      { stageKey: 'pm_supply', isParallel: true, isTerminal: false },
    ]);
    expect(autoPaired[0]?.isParallel).toBe(true);
    expect(autoPaired[1]?.sequence).toBe(1);
    expect(autoPaired[2]?.sequence).toBe(1);

    expect(
      syncOrderExecutionState({
        processFlow: step2.processFlow,
        stageStatuses: step2.stageStatuses,
        orderStatus: 'CANCELLED',
        nowIso: '2026-12-18T00:00:00.000Z',
      }).stageKey,
    ).toBe('cancelled');

    const doneState = syncOrderExecutionState({
      processFlow: step2.processFlow,
      stageStatuses: {},
      orderStatus: 'DISPATCHED',
      nowIso: '2026-12-18T00:00:00.000Z',
    });
    expect(doneState.activeStageKeys).toEqual([]);
    expect(doneState.stageStatuses.dispatched).toBe('completed');

    expect(
      syncOrderExecutionState({
        processFlow: [],
        stageStatuses: {},
        orderStatus: 'ACTIVE',
        nowIso: '2026-12-18T00:00:00.000Z',
      }).stageKey,
    ).toBe('unassigned');
  });

  it('supports 3-way parallel execution per order and keeps remaining 2 paired when 1 is toggled off', () => {
    const catalog = [
      {
        id: '65e000000000000000000001',
        key: 'pis',
        label: 'PIS',
        description: '',
        sequence: 1,
        displayOrder: 1,
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: false,
        isSystem: false,
        isTerminal: false,
        isActive: true,
        showInSidebar: true,
        sidebarPath: '/orders?stage=pis',
        requiredPermission: 'pis:read',
        colorToken: 'teal' as const,
        targetDays: 7,
        fields: [],
        version: 0,
      },
      {
        id: '65e000000000000000000002',
        key: 'artwork',
        label: 'Artwork',
        description: '',
        sequence: 2,
        displayOrder: 2,
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: false,
        isSystem: false,
        isTerminal: false,
        isActive: true,
        showInSidebar: true,
        sidebarPath: '/orders?stage=artwork',
        requiredPermission: 'artwork:read',
        colorToken: 'violet' as const,
        targetDays: 5,
        fields: [],
        version: 0,
      },
      {
        id: '65e000000000000000000003',
        key: 'qc',
        label: 'QC',
        description: '',
        sequence: 3,
        displayOrder: 3,
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: false,
        isSystem: false,
        isTerminal: false,
        isActive: true,
        showInSidebar: true,
        sidebarPath: '/orders?stage=qc',
        requiredPermission: 'qc:read',
        colorToken: 'cyan' as const,
        targetDays: 3,
        fields: [],
        version: 0,
      },
      {
        id: '65e000000000000000000004',
        key: 'dispatched',
        label: 'Dispatched',
        description: '',
        sequence: 4,
        displayOrder: 4,
        isParallel: false,
        parallelGroupId: null,
        isSequenceLocked: true,
        isSystem: false,
        isTerminal: true,
        isActive: true,
        showInSidebar: true,
        sidebarPath: '/orders?stage=dispatched',
        requiredPermission: 'dispatched:read',
        colorToken: 'emerald' as const,
        targetDays: null,
        fields: [],
        version: 0,
      },
    ];

    const baseFlow = buildDefaultOrderProcessFlow(catalog);
    const pair2 = toggleOrderStepParallel(baseFlow, 'artwork', true);
    expect(pair2.ok).toBe(true);
    if (!pair2.ok) return;
    const pair3 = toggleOrderStepParallel(pair2.steps, 'qc', true);
    expect(pair3.ok).toBe(true);
    if (!pair3.ok) return;

    const groups = groupOrderProcessFlowByStep(pair3.steps);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.stages.map((s) => s.stageKey)).toEqual(['pis', 'artwork', 'qc']);

    const init = syncOrderExecutionState({
      processFlow: pair3.steps,
      stageStatuses: {},
      orderStatus: 'ACTIVE',
      nowIso: '2026-12-15T00:00:00.000Z',
    });
    expect(init.activeStageKeys).toEqual(['pis', 'artwork', 'qc']);
    expect(init.stageKey).toBe('qc');

    const afterQc = syncOrderExecutionState({
      processFlow: init.processFlow,
      stageStatuses: { ...init.stageStatuses, qc: 'completed' },
      orderStatus: 'ACTIVE',
      nowIso: '2026-12-16T00:00:00.000Z',
    });
    expect(afterQc.activeStageKeys).toEqual(['pis', 'artwork']);
    expect(afterQc.stageStatuses.dispatched).toBe('upcoming');

    const dropThird = toggleOrderStepParallel(pair3.steps, 'qc', false);
    expect(dropThird.ok).toBe(true);
    if (!dropThird.ok) return;
    expect(groupOrderProcessFlowByStep(dropThird.steps)[0]?.stages.map((s) => s.stageKey)).toEqual([
      'pis',
      'artwork',
    ]);
  });
});
