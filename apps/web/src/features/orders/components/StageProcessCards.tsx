import {
  ORDER_STAGE_KEYS,
  ORDER_STAGE_PERMISSION_MAP,
  PIS_DOCUMENT_OPTIONS,
  PM_SUPPLY_OPTIONS,
  type SalesOrderDetailDto,
  type StageDefinitionDto,
  type StageStatusValue,
  isEditableOrderStageKey,
} from '@rednex/contracts';
import { ChevronDown, ChevronUp, Lock, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Badge, Card, Input } from '@/shared/components/ui/primitives';
import { BADGE_TONE_STYLES, cn, mapErrorMessage } from '@/shared/lib/utils';
import { useUpdateOrderStage } from '../hooks/useOrders';

interface BatchRowState {
  batchNo: string;
  mfgDate: string;
  expDate: string;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asBoolOrNull(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function statusBadge(status: StageStatusValue) {
  if (status === 'completed') {
    return { label: 'Completed', className: BADGE_TONE_STYLES.success };
  }
  if (status === 'in_progress') {
    return { label: 'In progress', className: BADGE_TONE_STYLES.primary };
  }
  return { label: 'Upcoming', className: BADGE_TONE_STYLES.neutral };
}

function ToggleChipGroup({
  options,
  selected,
  disabled,
  label,
  onToggle,
}: {
  options: readonly string[];
  selected: string[];
  disabled: boolean;
  label: string;
  onToggle: (option: string) => void;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="text-xs font-semibold text-ink">
        {label} <span className="text-danger">*</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = selected.includes(option);
          return (
            <label
              key={option}
              className={cn(
                'inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors sm:min-h-[38px]',
                disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer',
                checked
                  ? 'border-primary-border bg-primary-soft text-primary'
                  : 'border-border-subtle bg-surface text-ink-muted hover:text-ink',
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={() => onToggle(option)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              <span>{option}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function YesNoRadio({
  idPrefix,
  legend,
  value,
  disabled,
  onChange,
}: {
  idPrefix: string;
  legend: string;
  value: boolean | null;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-1.5">
      <legend className="text-xs font-semibold text-ink">
        {legend} <span className="text-danger">*</span>
      </legend>
      <div className="flex items-center gap-4">
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-ink sm:min-h-[36px]">
          <input
            type="radio"
            name={idPrefix}
            checked={value === true}
            disabled={disabled}
            onChange={() => onChange(true)}
            className="h-4 w-4 accent-[var(--color-primary)]"
          />
          Yes
        </label>
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-ink sm:min-h-[36px]">
          <input
            type="radio"
            name={idPrefix}
            checked={value === false}
            disabled={disabled}
            onChange={() => onChange(false)}
            className="h-4 w-4 accent-[var(--color-primary)]"
          />
          No
        </label>
      </div>
    </fieldset>
  );
}

interface StageCardItemProps {
  order: SalesOrderDetailDto;
  stageKey: string;
  defaultOpen: boolean;
  canEdit: boolean;
  onSaved: (message: string) => void;
}

function StageCardItem({ order, stageKey, defaultOpen, canEdit, onSaved }: StageCardItemProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [errorText, setErrorText] = useState<string | null>(null);
  const mutation = useUpdateOrderStage(order.id);
  const disabled = !canEdit || order.status !== 'ACTIVE' || mutation.isPending;

  const initialData = useMemo(() => order.stageData[stageKey] ?? {}, [order.stageData, stageKey]);

  const [formState, setFormState] = useState<Record<string, unknown>>(initialData);
  const [batches, setBatches] = useState<BatchRowState[]>(() => {
    const raw = initialData.batches;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((row) => {
        const obj = typeof row === 'object' && row !== null ? (row as Record<string, unknown>) : {};
        return {
          batchNo: asString(obj.batchNo),
          mfgDate: asString(obj.mfgDate),
          expDate: asString(obj.expDate),
        };
      });
    }
    return [{ batchNo: '', mfgDate: '', expDate: '' }];
  });

  useEffect(() => {
    setFormState(initialData);
    if (stageKey === 'production') {
      const raw = initialData.batches;
      if (Array.isArray(raw) && raw.length > 0) {
        setBatches(
          raw.map((row) => {
            const obj =
              typeof row === 'object' && row !== null ? (row as Record<string, unknown>) : {};
            return {
              batchNo: asString(obj.batchNo),
              mfgDate: asString(obj.mfgDate),
              expDate: asString(obj.expDate),
            };
          }),
        );
      } else {
        setBatches([{ batchNo: '', mfgDate: '', expDate: '' }]);
      }
    }
  }, [initialData, stageKey]);

  const setField = useCallback((field: string, value: unknown) => {
    setFormState((prev) => ({ ...prev, [field]: value }));
  }, []);

  const toggleArrayField = useCallback((field: string, option: string) => {
    setFormState((prev) => {
      const current = asStringArray(prev[field]);
      const next = current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option];
      return { ...prev, [field]: next };
    });
  }, []);

  if (!isEditableOrderStageKey(stageKey)) return null;
  const spec = ORDER_STAGE_PERMISSION_MAP[stageKey];
  const stageStatus: StageStatusValue = order.stageStatuses[stageKey] ?? 'upcoming';
  const badge = statusBadge(stageStatus);

  const submitStage = (mode: 'draft' | 'complete') => {
    setErrorText(null);
    let payload: Record<string, unknown> = { ...formState };

    if (stageKey === 'production') {
      payload = {
        startDate: asString(formState.startDate),
        endDate: asString(formState.endDate),
        batches: batches.filter(
          (row) =>
            mode === 'complete' || row.batchNo.trim() || row.mfgDate.trim() || row.expDate.trim(),
        ),
      };
    } else if (stageKey === 'dispatch') {
      const rawQty = formState.dispatchQty;
      payload = {
        dispatchDate: asString(formState.dispatchDate),
        isPartialDispatch: asBoolOrNull(formState.isPartialDispatch),
        dispatchQty:
          rawQty === '' || rawQty === undefined || rawQty === null ? undefined : Number(rawQty),
      };
    }

    mutation.mutate(
      { stageKey, payload: { mode, data: payload } },
      {
        onSuccess: () => {
          onSaved(
            mode === 'complete'
              ? `Saved and completed ${spec.label} stage.`
              : `Saved ${spec.label} draft.`,
          );
        },
        onError: (err) => {
          setErrorText(mapErrorMessage(err));
        },
      },
    );
  };

  return (
    <Card className="overflow-hidden" data-testid={`stage-card-${stageKey}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-surface-subtle/60 cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-ink">{spec.label}</h3>
            <span className="text-xs text-ink-subtle">{spec.subtitle}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!canEdit && (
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

          {stageKey === 'pis' && (
            <ToggleChipGroup
              label="Documents required"
              options={PIS_DOCUMENT_OPTIONS}
              selected={asStringArray(formState.documentsRequired)}
              disabled={disabled}
              onToggle={(option) => toggleArrayField('documentsRequired', option)}
            />
          )}

          {stageKey === 'artwork' && (
            <div className="space-y-4">
              {(
                [
                  {
                    section: 'MONO BOX',
                    codeField: 'monoBoxCode',
                    dateField: 'monoBoxApprovalDate',
                    codeLabel: 'Artwork Code (Mono Box)',
                    dateLabel: 'Artwork Approval Date (Mono Box)',
                  },
                  {
                    section: 'INSERT',
                    codeField: 'insertCode',
                    dateField: 'insertApprovalDate',
                    codeLabel: 'Artwork Code (Insert)',
                    dateLabel: 'Artwork Approval Date (Insert)',
                  },
                  {
                    section: 'LABEL',
                    codeField: 'labelCode',
                    dateField: 'labelApprovalDate',
                    codeLabel: 'Artwork Code (Label)',
                    dateLabel: 'Artwork Approval Date (Label)',
                  },
                ] as const
              ).map((group) => (
                <div key={group.section} className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    {group.section}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`artwork-${group.codeField}`}
                        className="mb-1 block text-xs font-semibold text-ink"
                      >
                        {group.codeLabel} <span className="text-danger">*</span>
                      </label>
                      <Input
                        id={`artwork-${group.codeField}`}
                        disabled={disabled}
                        value={asString(formState[group.codeField])}
                        onChange={(e) => setField(group.codeField, e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`artwork-${group.dateField}`}
                        className="mb-1 block text-xs font-semibold text-ink"
                      >
                        {group.dateLabel} <span className="text-danger">*</span>
                      </label>
                      <Input
                        id={`artwork-${group.dateField}`}
                        type="date"
                        disabled={disabled}
                        value={asString(formState[group.dateField])}
                        onChange={(e) => setField(group.dateField, e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {stageKey === 'qa' && (
            <div className="space-y-4">
              {(
                [
                  {
                    section: 'BMR',
                    noField: 'bmrNo',
                    issueField: 'bmrIssueDate',
                    recvField: 'bmrReceivedDate',
                    prefix: 'BMR',
                  },
                  {
                    section: 'BPR',
                    noField: 'bprNo',
                    issueField: 'bprIssueDate',
                    recvField: 'bprReceivedDate',
                    prefix: 'BPR',
                  },
                ] as const
              ).map((group) => (
                <div key={group.section} className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                    {group.section}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`qa-${group.noField}`}
                        className="mb-1 block text-xs font-semibold text-ink"
                      >
                        {group.prefix} No.
                      </label>
                      <Input
                        id={`qa-${group.noField}`}
                        disabled={disabled}
                        value={asString(formState[group.noField])}
                        onChange={(e) => setField(group.noField, e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`qa-${group.issueField}`}
                        className="mb-1 block text-xs font-semibold text-ink"
                      >
                        {group.prefix} Issue Date
                      </label>
                      <Input
                        id={`qa-${group.issueField}`}
                        type="date"
                        disabled={disabled}
                        value={asString(formState[group.issueField])}
                        onChange={(e) => setField(group.issueField, e.target.value)}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`qa-${group.recvField}`}
                        className="mb-1 block text-xs font-semibold text-ink"
                      >
                        {group.prefix} Received Date
                      </label>
                      <Input
                        id={`qa-${group.recvField}`}
                        type="date"
                        disabled={disabled}
                        value={asString(formState[group.recvField])}
                        onChange={(e) => setField(group.recvField, e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {stageKey === 'pm_supply' && (
            <ToggleChipGroup
              label="Packing order or Availability"
              options={PM_SUPPLY_OPTIONS}
              selected={asStringArray(formState.packingItems)}
              disabled={disabled}
              onToggle={(option) => toggleArrayField('packingItems', option)}
            />
          )}

          {stageKey === 'production' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="prod-start-date"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Start Production Date <span className="text-danger">*</span>
                  </label>
                  <Input
                    id="prod-start-date"
                    type="date"
                    disabled={disabled}
                    value={asString(formState.startDate)}
                    onChange={(e) => setField('startDate', e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="prod-end-date"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    End Production Date <span className="text-danger">*</span>
                  </label>
                  <Input
                    id="prod-end-date"
                    type="date"
                    disabled={disabled}
                    value={asString(formState.endDate)}
                    onChange={(e) => setField('endDate', e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {batches.map((row, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-surface-subtle/50 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
                  >
                    <div>
                      <label
                        htmlFor={`prod-batch-no-${index}`}
                        className="mb-1 block text-xs font-semibold text-ink"
                      >
                        Batch No <span className="text-danger">*</span>
                      </label>
                      <Input
                        id={`prod-batch-no-${index}`}
                        disabled={disabled}
                        value={row.batchNo}
                        onChange={(e) =>
                          setBatches((prev) =>
                            prev.map((item, idx) =>
                              idx === index ? { ...item, batchNo: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`prod-mfg-date-${index}`}
                        className="mb-1 block text-xs font-semibold text-ink"
                      >
                        Mfg date (MM/YYYY) <span className="text-danger">*</span>
                      </label>
                      <Input
                        id={`prod-mfg-date-${index}`}
                        placeholder="12/2026"
                        disabled={disabled}
                        value={row.mfgDate}
                        onChange={(e) =>
                          setBatches((prev) =>
                            prev.map((item, idx) =>
                              idx === index ? { ...item, mfgDate: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`prod-exp-date-${index}`}
                        className="mb-1 block text-xs font-semibold text-ink"
                      >
                        Exp date (MM/YYYY) <span className="text-danger">*</span>
                      </label>
                      <Input
                        id={`prod-exp-date-${index}`}
                        placeholder="11/2029"
                        disabled={disabled}
                        value={row.expDate}
                        onChange={(e) =>
                          setBatches((prev) =>
                            prev.map((item, idx) =>
                              idx === index ? { ...item, expDate: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>
                    {batches.length > 1 && canEdit && (
                      <div className="flex items-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                          aria-label={`Remove batch ${index + 1}`}
                          onClick={() =>
                            setBatches((prev) => prev.filter((_, idx) => idx !== index))
                          }
                        >
                          <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
                {canEdit && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={disabled}
                    onClick={() =>
                      setBatches((prev) => [...prev, { batchNo: '', mfgDate: '', expDate: '' }])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add batch
                  </Button>
                )}
              </div>
            </div>
          )}

          {stageKey === 'qc' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qc-receive-date"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  Receive Date <span className="text-danger">*</span>
                </label>
                <Input
                  id="qc-receive-date"
                  type="date"
                  disabled={disabled}
                  value={asString(formState.receiveDate)}
                  onChange={(e) => setField('receiveDate', e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="qc-initial-stability-date"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  Initial Stability Date <span className="text-danger">*</span>
                </label>
                <Input
                  id="qc-initial-stability-date"
                  type="date"
                  disabled={disabled}
                  value={asString(formState.initialStabilityDate)}
                  onChange={(e) => setField('initialStabilityDate', e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="qc-after-stability-date"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  After Stability Release Date <span className="text-danger">*</span>
                </label>
                <Input
                  id="qc-after-stability-date"
                  type="date"
                  disabled={disabled}
                  value={asString(formState.afterStabilityReleaseDate)}
                  onChange={(e) => setField('afterStabilityReleaseDate', e.target.value)}
                />
              </div>
            </div>
          )}

          {stageKey === 'packing' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="packing-start-date"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    Start Packing Date <span className="text-danger">*</span>
                  </label>
                  <Input
                    id="packing-start-date"
                    type="date"
                    disabled={disabled}
                    value={asString(formState.startDate)}
                    onChange={(e) => setField('startDate', e.target.value)}
                  />
                </div>
                <div>
                  <label
                    htmlFor="packing-end-date"
                    className="mb-1 block text-xs font-semibold text-ink"
                  >
                    End Packing Date <span className="text-danger">*</span>
                  </label>
                  <Input
                    id="packing-end-date"
                    type="date"
                    disabled={disabled}
                    value={asString(formState.endDate)}
                    onChange={(e) => setField('endDate', e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <YesNoRadio
                  idPrefix="sample-party"
                  legend="Sample withdraw for party?"
                  value={asBoolOrNull(formState.sampleWithdrawParty)}
                  disabled={disabled}
                  onChange={(next) => setField('sampleWithdrawParty', next)}
                />
                <YesNoRadio
                  idPrefix="sample-retain"
                  legend="Sample withdraw for retain?"
                  value={asBoolOrNull(formState.sampleWithdrawRetain)}
                  disabled={disabled}
                  onChange={(next) => setField('sampleWithdrawRetain', next)}
                />
                <YesNoRadio
                  idPrefix="sample-stability"
                  legend="Sample withdraw for stability?"
                  value={asBoolOrNull(formState.sampleWithdrawStability)}
                  disabled={disabled}
                  onChange={(next) => setField('sampleWithdrawStability', next)}
                />
                <YesNoRadio
                  idPrefix="sample-qc"
                  legend="Sample withdraw for QC?"
                  value={asBoolOrNull(formState.sampleWithdrawQc)}
                  disabled={disabled}
                  onChange={(next) => setField('sampleWithdrawQc', next)}
                />
              </div>
            </div>
          )}

          {stageKey === 'dispatch' && (
            <div className="space-y-4">
              <div className="max-w-sm">
                <label
                  htmlFor="dispatch-date"
                  className="mb-1 block text-xs font-semibold text-ink"
                >
                  Dispatch Date <span className="text-danger">*</span>
                </label>
                <Input
                  id="dispatch-date"
                  type="date"
                  disabled={disabled}
                  value={asString(formState.dispatchDate)}
                  onChange={(e) => setField('dispatchDate', e.target.value)}
                />
              </div>
              <YesNoRadio
                idPrefix="dispatch-partial"
                legend="Is partial dispatch?"
                value={asBoolOrNull(formState.isPartialDispatch)}
                disabled={disabled}
                onChange={(next) => setField('isPartialDispatch', next)}
              />
              <div className="max-w-sm">
                <label htmlFor="dispatch-qty" className="mb-1 block text-xs font-semibold text-ink">
                  Dispatch Qty <span className="text-danger">*</span>
                </label>
                <Input
                  id="dispatch-qty"
                  type="number"
                  min={1}
                  disabled={disabled}
                  value={
                    typeof formState.dispatchQty === 'number' ||
                    typeof formState.dispatchQty === 'string'
                      ? String(formState.dispatchQty)
                      : ''
                  }
                  onChange={(e) => setField('dispatchQty', e.target.value)}
                  className="font-mono font-tabular"
                />
              </div>
            </div>
          )}

          {canEdit && order.status === 'ACTIVE' && (
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button type="button" disabled={disabled} onClick={() => submitStage('complete')}>
                Save {spec.label}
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
  const orderedKeys = useMemo(() => {
    const seqKeys = stages
      .filter((s) => s.isActive && !s.isTerminal && isEditableOrderStageKey(s.key))
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((s) => s.key);
    // QA runs independently in parallel; place it cleanly after Artwork if present, else at end.
    if (!seqKeys.includes('qa')) {
      const artworkIdx = seqKeys.indexOf('artwork');
      if (artworkIdx >= 0) seqKeys.splice(artworkIdx + 1, 0, 'qa');
      else seqKeys.push('qa');
    }
    for (const fallbackKey of ORDER_STAGE_KEYS) {
      if (!seqKeys.includes(fallbackKey)) seqKeys.push(fallbackKey);
    }
    return seqKeys.filter((key) => order.accessibleStageKeys.includes(key));
  }, [stages, order.accessibleStageKeys]);

  const editableSet = useMemo(() => new Set(order.editableStageKeys), [order.editableStageKeys]);

  if (orderedKeys.length === 0) {
    return (
      <Card className="p-6 text-center">
        <p className="text-sm font-semibold text-ink">No process stages assigned</p>
        <p className="mt-1 text-xs text-ink-subtle">
          Your role does not have access to edit or inspect stage workflows on this order.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {orderedKeys.length < 8 && (
        <div className="rounded-xl border border-border-subtle bg-surface-subtle/70 px-4 py-2.5 text-xs text-ink-muted">
          Showing only the process stage(s) assigned to your role. Other departments&apos; stages
          are restricted.
        </div>
      )}
      {orderedKeys.map((key) => (
        <StageCardItem
          key={key}
          order={order}
          stageKey={key}
          defaultOpen={
            orderedKeys.length === 1 ||
            order.stageStatuses[key] === 'in_progress' ||
            key === order.stageKey
          }
          canEdit={editableSet.has(key)}
          onSaved={onFeedback}
        />
      ))}
    </div>
  );
}
