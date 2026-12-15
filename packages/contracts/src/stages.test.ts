import { describe, expect, it } from 'vitest';
import {
  type StageDefinitionDto,
  applyParallelToggle,
  groupStagesByStep,
  validateAndApplyReorder,
  ReorderStagesInputSchema,
  ToggleStageParallelInputSchema,
  UpdateStageTargetDaysInputSchema,
  computeStageSlaStatus,
} from './stages';

function makeStages(): StageDefinitionDto[] {
  return [
    {
      id: 'st-pis',
      key: 'pis',
      label: 'PIS',
      sequence: 1,
      displayOrder: 1,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: false,
      isSystem: true,
      isTerminal: false,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=pis',
      requiredPermission: 'pis:read',
      colorToken: 'amber',
      targetDays: 7,
      version: 0,
    },
    {
      id: 'st-artwork',
      key: 'artwork',
      label: 'Artwork',
      sequence: 2,
      displayOrder: 2,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: false,
      isSystem: true,
      isTerminal: false,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=artwork',
      requiredPermission: 'artwork:read',
      colorToken: 'violet',
      targetDays: 7,
      version: 0,
    },
    {
      id: 'st-pm',
      key: 'pm_supply',
      label: 'PM Supply',
      sequence: 3,
      displayOrder: 3,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: false,
      isSystem: true,
      isTerminal: false,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=pm_supply',
      requiredPermission: 'pm_supply:read',
      colorToken: 'sky',
      targetDays: 15,
      version: 0,
    },
    {
      id: 'st-prod',
      key: 'production',
      label: 'Production',
      sequence: 4,
      displayOrder: 4,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: false,
      isSystem: true,
      isTerminal: false,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=production',
      requiredPermission: 'production:read',
      colorToken: 'orange',
      targetDays: 5,
      version: 0,
    },
    {
      id: 'st-qc',
      key: 'qc',
      label: 'QC',
      sequence: 5,
      displayOrder: 5,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: false,
      isSystem: true,
      isTerminal: false,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=qc',
      requiredPermission: 'qc:read',
      colorToken: 'teal',
      targetDays: 2,
      version: 0,
    },
    {
      id: 'st-dispatched',
      key: 'dispatched',
      label: 'Dispatched',
      sequence: 6,
      displayOrder: 6,
      isParallel: false,
      parallelGroupId: null,
      isSequenceLocked: true,
      isSystem: true,
      isTerminal: true,
      isActive: true,
      showInSidebar: true,
      sidebarPath: '/orders?stage=dispatched',
      requiredPermission: 'dispatch:read',
      colorToken: 'emerald',
      targetDays: null,
      version: 0,
    },
  ];
}

describe('dynamic stages & parallel lock rules', () => {
  it('validates strict input schemas for reorder and parallel toggle', () => {
    expect(ReorderStagesInputSchema.parse({ orderedIds: ['st-pis', 'st-artwork'] })).toEqual({
      orderedIds: ['st-pis', 'st-artwork'],
    });
    expect(() => ReorderStagesInputSchema.parse({ orderedIds: [], extra: 1 })).toThrow();
    expect(ToggleStageParallelInputSchema.parse({ isParallel: true })).toEqual({
      isParallel: true,
    });
    expect(() => ToggleStageParallelInputSchema.parse({ isParallel: 'yes' })).toThrow();
  });

  it('pairs a stage with the stage immediately above it when parallel is checked and locks both', () => {
    const result = applyParallelToggle(makeStages(), 'st-prod', true);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const pm = result.stages.find((s) => s.id === 'st-pm')!;
    const prod = result.stages.find((s) => s.id === 'st-prod')!;
    const qc = result.stages.find((s) => s.id === 'st-qc')!;
    const dispatched = result.stages.find((s) => s.id === 'st-dispatched')!;

    expect(pm.isParallel).toBe(true);
    expect(prod.isParallel).toBe(true);
    expect(pm.isSequenceLocked).toBe(true);
    expect(prod.isSequenceLocked).toBe(true);
    expect(pm.parallelGroupId).toBeTruthy();
    expect(pm.parallelGroupId).toBe(prod.parallelGroupId);
    expect(pm.sequence).toBe(3);
    expect(prod.sequence).toBe(3);
    expect(qc.sequence).toBe(4);
    expect(dispatched.sequence).toBe(5);

    const groups = groupStagesByStep(result.stages);
    expect(groups).toHaveLength(5);
    expect(groups[2]?.isParallel).toBe(true);
    expect(groups[2]?.stages.map((s) => s.key)).toEqual(['pm_supply', 'production']);
  });

  it('unpairs and unlocks both stages when parallel is unchecked on either member', () => {
    const paired = applyParallelToggle(makeStages(), 'st-prod', true);
    expect(paired.ok).toBe(true);
    if (!paired.ok) return;

    const unpaired = applyParallelToggle(paired.stages, 'st-pm', false);
    expect(unpaired.ok).toBe(true);
    if (!unpaired.ok) return;

    const pm = unpaired.stages.find((s) => s.id === 'st-pm')!;
    const prod = unpaired.stages.find((s) => s.id === 'st-prod')!;
    expect(pm.isParallel).toBe(false);
    expect(prod.isParallel).toBe(false);
    expect(pm.parallelGroupId).toBeNull();
    expect(prod.parallelGroupId).toBeNull();
    expect(pm.isSequenceLocked).toBe(false);
    expect(prod.isSequenceLocked).toBe(false);
    expect(unpaired.stages.map((s) => s.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('rejects pairing first stage, terminal stages, unknown IDs, or already-paired stage chaining', () => {
    const base = makeStages();
    expect(applyParallelToggle(base, 'st-pis', true).ok).toBe(false);
    expect(applyParallelToggle(base, 'st-dispatched', true).ok).toBe(false);
    expect(applyParallelToggle(base, 'missing', true).ok).toBe(false);

    const paired = applyParallelToggle(base, 'st-prod', true);
    expect(paired.ok).toBe(true);
    if (!paired.ok) return;

    const chained = applyParallelToggle(paired.stages, 'st-qc', true);
    expect(chained.ok).toBe(false);

    // Idempotent toggles: unchecking unpaired stage or re-checking already paired stage
    const noopUnpair = applyParallelToggle(base, 'st-pis', false);
    expect(noopUnpair.ok).toBe(true);
    const noopPair = applyParallelToggle(paired.stages, 'st-prod', true);
    expect(noopPair.ok).toBe(true);

    // Reject pairing when previous stage is terminal
    const withTrailingStage: StageDefinitionDto[] = [
      ...base,
      {
        ...base[0]!,
        id: 'st-after-term',
        key: 'after_term',
        label: 'After Term',
        sequence: 7,
        displayOrder: 7,
      },
    ];
    expect(applyParallelToggle(withTrailingStage, 'st-after-term', true).ok).toBe(false);
  });

  it('reorders unlocked stages and recomputes displayOrder and sequence', () => {
    const result = validateAndApplyReorder(makeStages(), [
      'st-artwork',
      'st-pis',
      'st-pm',
      'st-prod',
      'st-qc',
      'st-dispatched',
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.stages.map((s) => s.key)).toEqual([
      'artwork',
      'pis',
      'pm_supply',
      'production',
      'qc',
      'dispatched',
    ]);
    expect(result.stages.map((s) => s.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(result.stages.map((s) => s.displayOrder)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('blocks moving locked parallel stages, moving terminal stages, or invalid ID sets', () => {
    const paired = applyParallelToggle(makeStages(), 'st-prod', true);
    expect(paired.ok).toBe(true);
    if (!paired.ok) return;

    // Moving unlocked stages around the locked pair works as long as locked stages keep their slots
    const validAroundLock = validateAndApplyReorder(paired.stages, [
      'st-artwork',
      'st-pis',
      'st-pm',
      'st-prod',
      'st-qc',
      'st-dispatched',
    ]);
    expect(validAroundLock.ok).toBe(true);

    // Dragging a parallel-locked stage must fail with PARALLEL_STAGE_LOCKED
    const moveParallel = validateAndApplyReorder(paired.stages, [
      'st-pis',
      'st-pm',
      'st-artwork',
      'st-prod',
      'st-qc',
      'st-dispatched',
    ]);
    expect(moveParallel.ok).toBe(false);
    if (!moveParallel.ok) {
      expect(moveParallel.code).toBe('PARALLEL_STAGE_LOCKED');
    }

    // Moving terminal stage must fail with SYSTEM_STAGE_PROTECTED
    const moveTerminal = validateAndApplyReorder(makeStages(), [
      'st-pis',
      'st-artwork',
      'st-pm',
      'st-prod',
      'st-dispatched',
      'st-qc',
    ]);
    expect(moveTerminal.ok).toBe(false);
    if (!moveTerminal.ok) {
      expect(moveTerminal.code).toBe('SYSTEM_STAGE_PROTECTED');
    }

    // Mismatched / duplicate IDs must fail with INVALID_STAGE_SEQUENCE
    const dupIds = validateAndApplyReorder(makeStages(), [
      'st-pis',
      'st-pis',
      'st-pm',
      'st-prod',
      'st-qc',
      'st-dispatched',
    ]);
    expect(dupIds.ok).toBe(false);
    if (!dupIds.ok) {
      expect(dupIds.code).toBe('INVALID_STAGE_SEQUENCE');
    }

    // Wrong array length must fail with INVALID_STAGE_SEQUENCE
    const missingId = validateAndApplyReorder(makeStages(), ['st-pis', 'st-artwork']);
    expect(missingId.ok).toBe(false);
    if (!missingId.ok) {
      expect(missingId.code).toBe('INVALID_STAGE_SEQUENCE');
    }
  });

  it('validates completion days input and computes due-soon warning vs overdue status', () => {
    expect(UpdateStageTargetDaysInputSchema.parse({ targetDays: 7 })).toEqual({ targetDays: 7 });
    expect(() => UpdateStageTargetDaysInputSchema.parse({ targetDays: 0 })).toThrow();
    expect(() => UpdateStageTargetDaysInputSchema.parse({ targetDays: 400 })).toThrow();

    const start = '2026-12-01T09:00:00.000Z';

    // 7 days due Dec 08 -> Dec 03 is 5 days left -> on_track
    const onTrack = computeStageSlaStatus(start, 7, 'ACTIVE', new Date('2026-12-03T10:00:00.000Z'));
    expect(onTrack.state).toBe('on_track');
    expect(onTrack.daysRemaining).toBe(5);
    expect(onTrack.overdueDays).toBe(0);
    expect(onTrack.badgeLabel).toBe('Due in 5 days');
    expect(onTrack.badgeTone).toBe('neutral');

    // Dec 06 is 2 days left -> due_soon (warning, NOT danger)
    const dueSoon = computeStageSlaStatus(start, 7, 'ACTIVE', new Date('2026-12-06T12:00:00.000Z'));
    expect(dueSoon.state).toBe('due_soon');
    expect(dueSoon.daysRemaining).toBe(2);
    expect(dueSoon.overdueDays).toBe(0);
    expect(dueSoon.badgeLabel).toBe('Due in 2 days');
    expect(dueSoon.badgeTone).toBe('warning');

    // Dec 08 is due today -> due_soon (warning)
    const dueToday = computeStageSlaStatus(
      start,
      7,
      'ACTIVE',
      new Date('2026-12-08T18:00:00.000Z'),
    );
    expect(dueToday.state).toBe('due_soon');
    expect(dueToday.daysRemaining).toBe(0);
    expect(dueToday.badgeLabel).toBe('Due today');
    expect(dueToday.badgeTone).toBe('warning');

    // Dec 10 is 2 days past Dec 08 -> overdue by 2 days (danger)
    const overdue = computeStageSlaStatus(start, 7, 'ACTIVE', new Date('2026-12-10T08:00:00.000Z'));
    expect(overdue.state).toBe('overdue');
    expect(overdue.daysRemaining).toBe(-2);
    expect(overdue.overdueDays).toBe(2);
    expect(overdue.badgeLabel).toBe('Overdue by 2 days');
    expect(overdue.badgeTone).toBe('danger');

    // Singular grammar for 1 day overdue
    const oneOver = computeStageSlaStatus(start, 7, 'ACTIVE', new Date('2026-12-09T08:00:00.000Z'));
    expect(oneOver.badgeLabel).toBe('Overdue by 1 day');

    // Dispatched/Cancelled or null completionDays or invalid start dates are never overdue
    const done = computeStageSlaStatus(
      start,
      7,
      'DISPATCHED',
      new Date('2026-12-20T08:00:00.000Z'),
    );
    expect(done.state).toBe('completed');
    expect(done.overdueDays).toBe(0);
    expect(done.badgeLabel).toBeNull();

    const noSla = computeStageSlaStatus(null, null, 'ACTIVE');
    expect(noSla.state).toBe('on_track');
    expect(noSla.badgeLabel).toBeNull();

    const badStart = computeStageSlaStatus('not-a-date', 7, 'ACTIVE');
    expect(badStart.state).toBe('on_track');
    expect(badStart.dueAt).toBeNull();

    const oneDayLeft = computeStageSlaStatus(
      start,
      7,
      'ACTIVE',
      new Date('2026-12-07T08:00:00.000Z'),
    );
    expect(oneDayLeft.badgeLabel).toBe('Due in 1 day');
    expect(oneDayLeft.badgeTone).toBe('warning');
  });
});
