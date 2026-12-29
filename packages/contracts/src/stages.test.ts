import { describe, expect, it } from 'vitest';
import {
  type ProcessFieldDefinition,
  type StageDefinitionDto,
  CreateStageInputSchema,
  UpdateStageInputSchema,
  applyParallelToggle,
  groupStagesByStep,
  slugifyProcessKey,
  validateAndApplyReorder,
  validateDynamicStageData,
  ReorderStagesInputSchema,
  ToggleStageParallelInputSchema,
  UpdateStageTargetDaysInputSchema,
  computeStageSlaStatus,
} from './stages';

function makeStages(): StageDefinitionDto[] {
  return [
    {
      id: 'st-step1',
      key: 'step_one',
      label: 'Step One',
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
      sidebarPath: '/orders?stage=step_one',
      requiredPermission: 'step_one:read',
      colorToken: 'amber',
      targetDays: 7,
      fields: [],
      version: 0,
    },
    {
      id: 'st-step2',
      key: 'step_two',
      label: 'Step Two',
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
      sidebarPath: '/orders?stage=step_two',
      requiredPermission: 'step_two:read',
      colorToken: 'violet',
      targetDays: 7,
      fields: [],
      version: 0,
    },
    {
      id: 'st-step3',
      key: 'step_three',
      label: 'Step Three',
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
      sidebarPath: '/orders?stage=step_three',
      requiredPermission: 'step_three:read',
      colorToken: 'sky',
      targetDays: 15,
      fields: [],
      version: 0,
    },
    {
      id: 'st-step4',
      key: 'step_four',
      label: 'Step Four',
      description: '',
      sequence: 4,
      displayOrder: 4,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: false,
      isSystem: false,
      isTerminal: false,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=step_four',
      requiredPermission: 'step_four:read',
      colorToken: 'orange',
      targetDays: 5,
      fields: [],
      version: 0,
    },
    {
      id: 'st-step5',
      key: 'step_five',
      label: 'Step Five',
      description: '',
      sequence: 5,
      displayOrder: 5,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: false,
      isSystem: false,
      isTerminal: false,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=step_five',
      requiredPermission: 'step_five:read',
      colorToken: 'teal',
      targetDays: 2,
      fields: [],
      version: 0,
    },
    {
      id: 'st-final',
      key: 'final_step',
      label: 'Final Step',
      description: '',
      sequence: 6,
      displayOrder: 6,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: true,
      isSystem: false,
      isTerminal: true,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=final_step',
      requiredPermission: 'final_step:read',
      colorToken: 'emerald',
      targetDays: null,
      fields: [],
      version: 0,
    },
  ];
}

describe('dynamic process builder contracts & validation', () => {
  it('slugifies process and field labels safely and validates reserved keys', () => {
    expect(slugifyProcessKey('Batch Approval / QA')).toBe('batch_approval_qa');
    expect(slugifyProcessKey('123 Check')).toBe('f_123_check');
    expect(slugifyProcessKey('   ')).toBe('');

    const created = CreateStageInputSchema.safeParse({
      label: 'Granulation',
      description: 'Wet granulation tracking',
      colorToken: 'sky',
      targetDays: 5,
      isTerminal: false,
      showInSidebar: true,
      fields: [
        {
          key: 'batch_size_kg',
          label: 'Batch Size (KG)',
          type: 'number',
          required: true,
        },
        {
          key: 'grade',
          label: 'Grade',
          type: 'select',
          required: true,
          options: ['IP', 'BP', 'USP'],
        },
      ],
    });
    expect(created.success).toBe(true);

    // Reserved keys blocked
    expect(CreateStageInputSchema.safeParse({ label: 'Users' }).success).toBe(false);
    expect(CreateStageInputSchema.safeParse({ label: 'Admin' }).success).toBe(false);
    expect(CreateStageInputSchema.safeParse({ label: 'Cancelled' }).success).toBe(false);
    // Select without options blocked
    expect(
      CreateStageInputSchema.safeParse({
        label: 'Coating',
        fields: [
          { key: 'coat_type', label: 'Coat Type', type: 'select', required: true, options: [] },
        ],
      }).success,
    ).toBe(false);
    // Duplicate options blocked
    expect(
      CreateStageInputSchema.safeParse({
        label: 'Coating',
        fields: [
          {
            key: 'coat_type',
            label: 'Coat Type',
            type: 'multi_select',
            required: false,
            options: ['Film', 'film'],
          },
        ],
      }).success,
    ).toBe(false);
    // Duplicate field keys blocked
    expect(
      CreateStageInputSchema.safeParse({
        label: 'Coating',
        fields: [
          { key: 'note', label: 'Note 1', type: 'text', required: false },
          { key: 'note', label: 'Note 2', type: 'textarea', required: false },
        ],
      }).success,
    ).toBe(false);
    // Update requires version
    expect(UpdateStageInputSchema.safeParse({ label: 'New Name' }).success).toBe(false);
    expect(UpdateStageInputSchema.safeParse({ label: 'New Name', version: 1 }).success).toBe(true);
  });

  it('validates all 7 dynamic field types for draft and complete modes and blocks unknown/operator keys', () => {
    const fields: ProcessFieldDefinition[] = [
      { key: 'operator_name', label: 'Operator Name', type: 'text', required: true, options: [] },
      { key: 'qty_kg', label: 'Quantity (KG)', type: 'number', required: true, options: [] },
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        required: true,
        options: ['Pass', 'Hold'],
      },
      {
        key: 'checks',
        label: 'Checks',
        type: 'multi_select',
        required: true,
        options: ['Visual', 'Weight', 'Seal'],
      },
      { key: 'check_date', label: 'Check Date', type: 'date', required: true, options: [] },
      { key: 'approved', label: 'Approved', type: 'boolean', required: true, options: [] },
      { key: 'remarks', label: 'Remarks', type: 'textarea', required: false, options: [] },
    ];

    // Draft allows incomplete fields
    const draftOk = validateDynamicStageData(fields, 'draft', {
      operator_name: '  Ravi  ',
      qty_kg: '',
      status: '',
      checks: [],
      check_date: '',
      approved: null,
      remarks: 'WIP',
    });
    expect(draftOk.success).toBe(true);
    if (draftOk.success) {
      expect(draftOk.data).toEqual({
        operator_name: 'Ravi',
        qty_kg: null,
        status: '',
        checks: [],
        check_date: '',
        approved: null,
        remarks: 'WIP',
      });
    }

    // Complete enforces required fields across all mandatory types
    const missingAll = validateDynamicStageData(fields, 'complete', {});
    expect(missingAll.success).toBe(false);

    // Valid complete payload normalizes numeric strings & trims text
    const completeOk = validateDynamicStageData(fields, 'complete', {
      operator_name: '  Ravi Sharma  ',
      qty_kg: '42.5',
      status: 'Pass',
      checks: ['Visual', 'Visual', 'Seal'],
      check_date: '2026-12-17',
      approved: true,
      remarks: 'All clear',
    });
    expect(completeOk.success).toBe(true);
    if (completeOk.success) {
      expect(completeOk.data.operator_name).toBe('Ravi Sharma');
      expect(completeOk.data.qty_kg).toBe(42.5);
      expect(completeOk.data.checks).toEqual(['Visual', 'Seal']);
      expect(completeOk.data.approved).toBe(true);
    }

    // Rejects invalid types, invalid dropdown options, impossible dates, and operator/unknown keys
    expect(
      validateDynamicStageData(fields, 'complete', {
        operator_name: 'Ravi',
        qty_kg: 'not-a-number',
        status: 'InvalidOption',
        checks: ['Fake'],
        check_date: '2026-02-31',
        approved: 'yes',
      }).success,
    ).toBe(false);

    expect(
      validateDynamicStageData(fields, 'draft', {
        $ne: 'x',
      }).success,
    ).toBe(false);

    expect(
      validateDynamicStageData(fields, 'draft', {
        extra_unconfigured: 'abc',
      }).success,
    ).toBe(false);
  });

  it('validates strict input schemas for reorder and parallel toggle', () => {
    expect(ReorderStagesInputSchema.parse({ orderedIds: ['st-step1', 'st-step2'] })).toEqual({
      orderedIds: ['st-step1', 'st-step2'],
    });
    expect(() => ReorderStagesInputSchema.parse({ orderedIds: [], extra: 1 })).toThrow();
    expect(ToggleStageParallelInputSchema.parse({ isParallel: true })).toEqual({
      isParallel: true,
    });
    expect(() => ToggleStageParallelInputSchema.parse({ isParallel: 'yes' })).toThrow();
  });

  it('pairs a stage with the stage immediately above it when parallel is checked and locks both', () => {
    const result = applyParallelToggle(makeStages(), 'st-step4', true);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const s3 = result.stages.find((s) => s.id === 'st-step3')!;
    const s4 = result.stages.find((s) => s.id === 'st-step4')!;
    const s5 = result.stages.find((s) => s.id === 'st-step5')!;
    const final = result.stages.find((s) => s.id === 'st-final')!;

    expect(s3.isParallel).toBe(true);
    expect(s4.isParallel).toBe(true);
    expect(s3.isSequenceLocked).toBe(true);
    expect(s4.isSequenceLocked).toBe(true);
    expect(s3.parallelGroupId).toBe(s4.parallelGroupId);
    expect(s3.sequence).toBe(3);
    expect(s4.sequence).toBe(3);
    expect(s5.sequence).toBe(4);
    expect(final.sequence).toBe(5);

    const groups = groupStagesByStep(result.stages);
    expect(groups).toHaveLength(5);
    expect(groups[2]?.isParallel).toBe(true);
    expect(groups[2]?.stages.map((s) => s.key)).toEqual(['step_three', 'step_four']);
  });

  it('unpairs and unlocks both stages when parallel is unchecked on either member', () => {
    const paired = applyParallelToggle(makeStages(), 'st-step4', true);
    expect(paired.ok).toBe(true);
    if (!paired.ok) return;

    const unpaired = applyParallelToggle(paired.stages, 'st-step3', false);
    expect(unpaired.ok).toBe(true);
    if (!unpaired.ok) return;

    const s3 = unpaired.stages.find((s) => s.id === 'st-step3')!;
    const s4 = unpaired.stages.find((s) => s.id === 'st-step4')!;
    expect(s3.isParallel).toBe(false);
    expect(s4.isParallel).toBe(false);
    expect(s3.parallelGroupId).toBeNull();
    expect(s4.parallelGroupId).toBeNull();
    expect(s3.isSequenceLocked).toBe(false);
    expect(s4.isSequenceLocked).toBe(false);
    expect(unpaired.stages.map((s) => s.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('supports 3 or more stages in parallel, keeps remaining group paired when 1 is unchecked, and handles middle dissolution', () => {
    const stepTwoChecked = applyParallelToggle(makeStages(), 'st-step3', true);
    expect(stepTwoChecked.ok).toBe(true);
    if (!stepTwoChecked.ok) return;

    const threeParallel = applyParallelToggle(stepTwoChecked.stages, 'st-step4', true);
    expect(threeParallel.ok).toBe(true);
    if (!threeParallel.ok) return;

    const fourParallel = applyParallelToggle(threeParallel.stages, 'st-step5', true);
    expect(fourParallel.ok).toBe(true);
    if (!fourParallel.ok) return;

    const parallelGroup = groupStagesByStep(fourParallel.stages);
    expect(parallelGroup).toHaveLength(3); // [Step 1], [Step 2 || Step 3 || Step 4 || Step 5], [Final]
    expect(parallelGroup[1]?.isParallel).toBe(true);
    expect(parallelGroup[1]?.stages.map((s) => s.key)).toEqual([
      'step_two',
      'step_three',
      'step_four',
      'step_five',
    ]);
    for (const s of parallelGroup[1]!.stages) {
      expect(s.sequence).toBe(2);
      expect(s.isSequenceLocked).toBe(true);
    }

    // Uncheck st-step5 from 4-way group -> 3 remain parallel!
    const downToThree = applyParallelToggle(fourParallel.stages, 'st-step5', false);
    expect(downToThree.ok).toBe(true);
    if (!downToThree.ok) return;
    const threeGroup = groupStagesByStep(downToThree.stages);
    expect(threeGroup[1]?.stages.map((s) => s.key)).toEqual([
      'step_two',
      'step_three',
      'step_four',
    ]);
    expect(downToThree.stages.find((s) => s.id === 'st-step5')?.isParallel).toBe(false);
    expect(downToThree.stages.find((s) => s.id === 'st-step5')?.isSequenceLocked).toBe(false);

    // Uncheck middle st-step3 from 3-way group -> cleanly splits singletons sequentially
    const middleSplit = applyParallelToggle(downToThree.stages, 'st-step3', false);
    expect(middleSplit.ok).toBe(true);
    if (!middleSplit.ok) return;
    expect(middleSplit.stages.every((s) => !s.isParallel)).toBe(true);
  });

  it('rejects pairing first stage, terminal stages, archived stages, or unknown IDs', () => {
    const base = makeStages();
    expect(applyParallelToggle(base, 'st-step1', true).ok).toBe(false);
    expect(applyParallelToggle(base, 'st-final', true).ok).toBe(false);
    expect(applyParallelToggle(base, 'missing', true).ok).toBe(false);

    const withArchived = base.map((s, idx) => (idx === 1 ? { ...s, isActive: false } : s));
    expect(applyParallelToggle(withArchived, 'st-step2', true).ok).toBe(false);
    const pairOverArchived = applyParallelToggle(withArchived, 'st-step3', true);
    expect(pairOverArchived.ok).toBe(true);
    if (pairOverArchived.ok) {
      const activePaired = pairOverArchived.stages.filter((s) => s.isParallel);
      expect(activePaired.map((s) => s.id)).toEqual(['st-step1', 'st-step3']);
    }
  });

  it('reorders unlocked stages and blocks moving locked or terminal stages', () => {
    const result = validateAndApplyReorder(makeStages(), [
      'st-step2',
      'st-step1',
      'st-step3',
      'st-step4',
      'st-step5',
      'st-final',
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.stages.map((s) => s.key)).toEqual([
      'step_two',
      'step_one',
      'step_three',
      'step_four',
      'step_five',
      'final_step',
    ]);

    const paired = applyParallelToggle(makeStages(), 'st-step4', true);
    expect(paired.ok).toBe(true);
    if (!paired.ok) return;

    const moveParallel = validateAndApplyReorder(paired.stages, [
      'st-step1',
      'st-step3',
      'st-step2',
      'st-step4',
      'st-step5',
      'st-final',
    ]);
    expect(moveParallel.ok).toBe(false);
    if (!moveParallel.ok) expect(moveParallel.code).toBe('PARALLEL_STAGE_LOCKED');

    const moveTerminal = validateAndApplyReorder(makeStages(), [
      'st-step1',
      'st-step2',
      'st-step3',
      'st-step4',
      'st-final',
      'st-step5',
    ]);
    expect(moveTerminal.ok).toBe(false);
    if (!moveTerminal.ok) expect(moveTerminal.code).toBe('SYSTEM_STAGE_PROTECTED');
  });

  it('validates completion days input and computes due-soon warning vs overdue status', () => {
    expect(UpdateStageTargetDaysInputSchema.parse({ targetDays: 7 })).toEqual({ targetDays: 7 });
    expect(() => UpdateStageTargetDaysInputSchema.parse({ targetDays: 0 })).toThrow();
    expect(() => UpdateStageTargetDaysInputSchema.parse({ targetDays: 400 })).toThrow();

    const start = '2026-12-01T09:00:00.000Z';
    expect(
      computeStageSlaStatus(start, 7, 'ACTIVE', new Date('2026-12-03T10:00:00.000Z')).state,
    ).toBe('on_track');
    expect(
      computeStageSlaStatus(start, 7, 'ACTIVE', new Date('2026-12-06T12:00:00.000Z')).badgeLabel,
    ).toBe('Due in 2 days');
    expect(
      computeStageSlaStatus(start, 7, 'ACTIVE', new Date('2026-12-08T18:00:00.000Z')).badgeLabel,
    ).toBe('Due today');
    expect(
      computeStageSlaStatus(start, 7, 'ACTIVE', new Date('2026-12-10T08:00:00.000Z')).badgeLabel,
    ).toBe('Overdue by 2 days');
    expect(
      computeStageSlaStatus(start, 7, 'DISPATCHED', new Date('2026-12-20T08:00:00.000Z')).state,
    ).toBe('completed');
  });
});
