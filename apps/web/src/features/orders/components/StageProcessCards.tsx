import {
  type SalesOrderDetailDto,
  type StageDefinitionDto,
  type StageStatusValue,
  validateDynamicStageData,
} from '@sanolet/contracts';
import { ChevronDown, ChevronUp, Lock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DynamicProcessFields } from '@/features/workflow/components/DynamicProcessFields';
import { Button } from '@/shared/components/ui/Button';
import { Badge, Card } from '@/shared/components/ui/primitives';
import { BADGE_TONE_STYLES, cn, mapErrorMessage, STAGE_COLOR_STYLES } from '@/shared/lib/utils';
import { useUpdateOrderStage } from '../hooks/useOrders';

function statusBadge(status: StageStatusValue) {
  if (status === 'completed') {
    return { label: 'Completed', className: BADGE_TONE_STYLES.success };
  }
  if (status === 'in_progress') {
    return { label: 'In progress', className: BADGE_TONE_STYLES.primary };
  }
  return { label: 'Upcoming', className: BADGE_TONE_STYLES.neutral };
}

interface StageCardItemProps {
  order: SalesOrderDetailDto;
  stage: StageDefinitionDto;
  defaultOpen: boolean;
  canEdit: boolean;
  onSaved: (message: string) => void;
}

function StageCardItem({ order, stage, defaultOpen, canEdit, onSaved }: StageCardItemProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [errorText, setErrorText] = useState<string | null>(null);
  const mutation = useUpdateOrderStage(order.id);
  const disabled = !canEdit || !stage.isActive || order.status !== 'ACTIVE' || mutation.isPending;

  const initialData = useMemo(() => order.stageData[stage.key] ?? {}, [order.stageData, stage.key]);
  const [formState, setFormState] = useState<Record<string, unknown>>(initialData);

  useEffect(() => {
    setFormState(initialData);
  }, [initialData]);

  const setField = useCallback((fieldKey: string, value: unknown) => {
    setFormState((prev) => ({ ...prev, [fieldKey]: value }));
  }, []);

  const stageStatus: StageStatusValue = order.stageStatuses[stage.key] ?? 'upcoming';
  const badge = statusBadge(stageStatus);

  const submitStage = (mode: 'draft' | 'complete') => {
    setErrorText(null);
    const payloadData: Record<string, unknown> = {};
    for (const field of stage.fields ?? []) {
      payloadData[field.key] = formState[field.key];
    }

    const check = validateDynamicStageData(stage.fields ?? [], mode, payloadData);
    if (!check.success) {
      setErrorText(check.error.issues[0]?.message ?? 'Please review the required fields.');
      return;
    }

    mutation.mutate(
      { stageKey: stage.key, payload: { mode, data: check.data } },
      {
        onSuccess: () => {
          onSaved(
            mode === 'complete'
              ? `Saved and completed ${stage.label}.`
              : `Saved ${stage.label} draft.`,
          );
        },
        onError: (err) => {
          setErrorText(mapErrorMessage(err));
        },
      },
    );
  };

  return (
    <Card className="overflow-hidden" data-testid={`stage-card-${stage.key}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-surface-subtle/60 cursor-pointer"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              'h-2.5 w-2.5 shrink-0 rounded-full',
              STAGE_COLOR_STYLES[stage.colorToken].dot,
            )}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-ink">{stage.label}</h3>
              {stage.isTerminal && (
                <Badge className="border-success-border bg-success-soft text-success">
                  Final Stage
                </Badge>
              )}
              {!stage.isActive && (
                <Badge className="border-border-subtle bg-surface-subtle text-ink-subtle">
                  Archived
                </Badge>
              )}
            </div>
            {stage.description && (
              <p className="truncate text-xs text-ink-subtle">{stage.description}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {(!canEdit || !stage.isActive) && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink-subtle">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Read-only
            </span>
          )}
          <Badge className={badge.className}>{badge.label}</Badge>
          {open ? (
            <ChevronUp className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
          )}
        </div>
      </button>

      {open && (
        <div className="space-y-4 border-t border-border-subtle px-5 py-5">
          {errorText && (
            <p
              role="alert"
              className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {errorText}
            </p>
          )}

          <DynamicProcessFields
            idPrefix={`order-${stage.key}`}
            fields={stage.fields ?? []}
            values={formState}
            disabled={disabled}
            onChange={setField}
          />

          {canEdit && stage.isActive && order.status === 'ACTIVE' && (
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button type="button" disabled={disabled} onClick={() => submitStage('complete')}>
                {stage.isTerminal ? `Complete Order (${stage.label})` : `Save ${stage.label}`}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={() => submitStage('draft')}
              >
                Save Draft
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export function StageProcessCards({
  order,
  stages,
  onFeedback,
}: {
  order: SalesOrderDetailDto;
  stages: StageDefinitionDto[];
  onFeedback: (message: string) => void;
}) {
  const visibleStages = useMemo(() => {
    const accessibleSet = new Set(order.accessibleStageKeys);
    return [...stages]
      .filter(
        (stage) =>
          accessibleSet.has(stage.key) &&
          (stage.isActive ||
            Boolean(order.stageData[stage.key] && Object.keys(order.stageData[stage.key]!).length)),
      )
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }, [stages, order.accessibleStageKeys, order.stageData]);

  const activeCount = useMemo(() => stages.filter((s) => s.isActive).length, [stages]);
  const editableSet = useMemo(() => new Set(order.editableStageKeys), [order.editableStageKeys]);

  if (visibleStages.length === 0) {
    return (
      <Card className="p-6 text-center">
        <p className="text-sm font-semibold text-ink">
          {activeCount === 0 ? 'No processes configured yet' : 'No process stages assigned'}
        </p>
        <p className="mt-1 text-xs text-ink-subtle">
          {activeCount === 0
            ? 'Create processes in Process Builder to define custom forms for sales orders.'
            : 'Your role does not have access to view or edit processes on this order.'}
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {visibleStages.length < activeCount && (
        <div className="rounded-xl border border-border-subtle bg-surface-subtle/70 px-4 py-2.5 text-xs text-ink-muted">
          Showing only the process(es) assigned to your role. Other departments&apos; processes are
          restricted.
        </div>
      )}
      {visibleStages.map((stage) => (
        <StageCardItem
          key={stage.id}
          order={order}
          stage={stage}
          defaultOpen={
            visibleStages.length === 1 ||
            order.stageStatuses[stage.key] === 'in_progress' ||
            stage.key === order.stageKey
          }
          canEdit={editableSet.has(stage.key)}
          onSaved={onFeedback}
        />
      ))}
    </div>
  );
}
