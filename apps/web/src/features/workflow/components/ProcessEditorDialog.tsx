import {
  CreateStageInputSchema,
  getProcessReadPermission,
  getProcessUpdatePermission,
  PROCESS_FIELD_TYPE_LABELS,
  type ProcessFieldDefinition,
  type ProcessFieldType,
  ProcessFieldTypeSchema,
  type RoleDto,
  type StageColorToken,
  StageColorTokenSchema,
  type StageDefinitionDto,
  SYSTEM_ROLE_KEYS,
  UpdateStageInputSchema,
  slugifyProcessKey,
} from '@sanolet/contracts';
import { AlertCircle, ArrowDown, ArrowUp, Eye, Plus, Shield, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/Dialog';
import { Badge, Input, Select } from '@/shared/components/ui/primitives';
import { cn, STAGE_COLOR_STYLES } from '@/shared/lib/utils';
import { DynamicProcessFields } from './DynamicProcessFields';

interface DraftField {
  id: string;
  key: string;
  keyLocked: boolean;
  label: string;
  type: ProcessFieldType;
  required: boolean;
  placeholder: string;
  helpText: string;
  options: string[];
  optionInput: string;
}

export type ProcessRoleAccessLevel = 'none' | 'read' | 'update';

export interface ProcessEditorSubmitOptions {
  roleAccess?: Record<string, ProcessRoleAccessLevel>;
}

interface ProcessEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingStage: StageDefinitionDto | null;
  roles?: readonly RoleDto[];
  canAssignRoles?: boolean;
  isSubmitting: boolean;
  serverError: string | null;
  onSubmitCreate: (
    payload: {
      label: string;
      description: string;
      colorToken: StageColorToken;
      targetDays: number | null;
      isTerminal: boolean;
      showInSidebar: boolean;
      fields: ProcessFieldDefinition[];
    },
    options?: ProcessEditorSubmitOptions,
  ) => void;
  onSubmitUpdate: (
    stageId: string,
    payload: {
      label: string;
      description: string;
      colorToken: StageColorToken;
      targetDays: number | null;
      isTerminal: boolean;
      showInSidebar: boolean;
      fields: ProcessFieldDefinition[];
      version: number;
    },
    options?: ProcessEditorSubmitOptions,
  ) => void;
}

let draftSeq = 1;
function makeDraftId(): string {
  draftSeq += 1;
  return `fld-${draftSeq}`;
}

function makeEmptyField(): DraftField {
  return {
    id: makeDraftId(),
    key: '',
    keyLocked: false,
    label: '',
    type: 'text',
    required: false,
    placeholder: '',
    helpText: '',
    options: [],
    optionInput: '',
  };
}

function toDraftFields(fields: readonly ProcessFieldDefinition[]): DraftField[] {
  return fields.map((field) => ({
    id: makeDraftId(),
    key: field.key,
    keyLocked: true,
    label: field.label,
    type: field.type,
    required: field.required,
    placeholder: field.placeholder ?? '',
    helpText: field.helpText ?? '',
    options: [...field.options],
    optionInput: '',
  }));
}

function buildFieldPayloads(drafts: readonly DraftField[]): ProcessFieldDefinition[] {
  return drafts.map((draft) => {
    const resolvedKey = draft.key.trim() || slugifyProcessKey(draft.label);
    const usesOptions = draft.type === 'select' || draft.type === 'multi_select';
    return {
      key: resolvedKey,
      label: draft.label.trim(),
      type: draft.type,
      required: draft.required,
      ...(draft.placeholder.trim() ? { placeholder: draft.placeholder.trim() } : {}),
      ...(draft.helpText.trim() ? { helpText: draft.helpText.trim() } : {}),
      options: usesOptions ? draft.options.map((opt) => opt.trim()).filter(Boolean) : [],
    };
  });
}

const COLOR_TOKENS = StageColorTokenSchema.options;
const FIELD_TYPES = ProcessFieldTypeSchema.options;

export function ProcessEditorDialog({
  open,
  onOpenChange,
  editingStage,
  roles,
  canAssignRoles = false,
  isSubmitting,
  serverError,
  onSubmitCreate,
  onSubmitUpdate,
}: ProcessEditorDialogProps) {
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [colorToken, setColorToken] = useState<StageColorToken>('sky');
  const [targetDaysInput, setTargetDaysInput] = useState('5');
  const [isTerminal, setIsTerminal] = useState(false);
  const [showInSidebar, setShowInSidebar] = useState(true);
  const [fields, setFields] = useState<DraftField[]>([]);
  const [roleAccess, setRoleAccess] = useState<Record<string, ProcessRoleAccessLevel>>({});
  const [roleAccessDirty, setRoleAccessDirty] = useState(false);
  const [previewValues, setPreviewValues] = useState<Record<string, unknown>>({});
  const [localError, setLocalError] = useState<string | null>(null);

  const configurableRoles = useMemo(
    () => (roles ?? []).filter((r) => !(r.isSystem && r.key === SYSTEM_ROLE_KEYS.ADMIN)),
    [roles],
  );

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    setPreviewValues({});
    setRoleAccessDirty(false);
    const initialAccess: Record<string, ProcessRoleAccessLevel> = {};
    if (editingStage) {
      const readPerm = getProcessReadPermission(editingStage.key);
      const updatePerm = getProcessUpdatePermission(editingStage.key);
      for (const role of configurableRoles) {
        const permSet = new Set(role.permissions);
        initialAccess[role.id] = permSet.has(updatePerm)
          ? 'update'
          : permSet.has(readPerm)
            ? 'read'
            : 'none';
      }
      setLabel(editingStage.label);
      setDescription(editingStage.description ?? '');
      setColorToken(editingStage.colorToken);
      setTargetDaysInput(editingStage.targetDays !== null ? String(editingStage.targetDays) : '');
      setIsTerminal(editingStage.isTerminal);
      setShowInSidebar(editingStage.showInSidebar);
      setFields(toDraftFields(editingStage.fields ?? []));
    } else {
      for (const role of configurableRoles) {
        initialAccess[role.id] = 'none';
      }
      setLabel('');
      setDescription('');
      setColorToken('sky');
      setTargetDaysInput('5');
      setIsTerminal(false);
      setShowInSidebar(true);
      setFields([]);
    }
    setRoleAccess(initialAccess);
    // Intentionally reset only when the dialog opens or switches target stage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingStage]);

  const previewKey = editingStage ? editingStage.key : slugifyProcessKey(label);

  const previewFields = useMemo<ProcessFieldDefinition[]>(() => {
    return fields
      .filter((f) => f.label.trim().length > 0)
      .map((f, idx) => ({
        key: f.key.trim() || slugifyProcessKey(f.label) || `field_${idx + 1}`,
        label: f.label.trim(),
        type: f.type,
        required: f.required,
        ...(f.placeholder.trim() ? { placeholder: f.placeholder.trim() } : {}),
        ...(f.helpText.trim() ? { helpText: f.helpText.trim() } : {}),
        options:
          f.type === 'select' || f.type === 'multi_select'
            ? f.options.map((opt) => opt.trim()).filter(Boolean)
            : [],
      }));
  }, [fields]);

  const updateField = (id: string, patch: Partial<DraftField>) => {
    setFields((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const addOptionToField = (id: string) => {
    setFields((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const trimmed = item.optionInput.trim();
        if (!trimmed) return item;
        const exists = item.options.some((opt) => opt.toLowerCase() === trimmed.toLowerCase());
        if (exists) return { ...item, optionInput: '' };
        return { ...item, options: [...item.options, trimmed], optionInput: '' };
      }),
    );
  };

  const removeOptionFromField = (id: string, optionIdx: number) => {
    setFields((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, options: item.options.filter((_, idx) => idx !== optionIdx) }
          : item,
      ),
    );
  };

  const moveField = (index: number, delta: -1 | 1) => {
    setFields((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const current = next[index]!;
      next[index] = next[target]!;
      next[target] = current;
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const parsedTargetDays = isTerminal
      ? null
      : targetDaysInput.trim() === ''
        ? null
        : Number(targetDaysInput);

    if (
      parsedTargetDays !== null &&
      (!Number.isInteger(parsedTargetDays) || parsedTargetDays < 1 || parsedTargetDays > 365)
    ) {
      setLocalError('Target SLA days must be a whole number between 1 and 365 (or leave blank).');
      return;
    }

    const fieldPayloads = buildFieldPayloads(fields);

    const submitOpts: ProcessEditorSubmitOptions | undefined =
      canAssignRoles && roleAccessDirty ? { roleAccess } : undefined;

    if (editingStage) {
      const parsed = UpdateStageInputSchema.safeParse({
        label,
        description,
        colorToken,
        targetDays: parsedTargetDays,
        isTerminal,
        showInSidebar,
        fields: fieldPayloads,
        version: editingStage.version,
      });
      if (!parsed.success) {
        setLocalError(parsed.error.issues[0]?.message ?? 'Please review the process details.');
        return;
      }
      onSubmitUpdate(
        editingStage.id,
        {
          label: parsed.data.label ?? editingStage.label,
          description: parsed.data.description ?? '',
          colorToken: parsed.data.colorToken ?? editingStage.colorToken,
          targetDays: parsed.data.targetDays ?? null,
          isTerminal: parsed.data.isTerminal ?? editingStage.isTerminal,
          showInSidebar: parsed.data.showInSidebar ?? editingStage.showInSidebar,
          fields: parsed.data.fields ?? [],
          version: editingStage.version,
        },
        submitOpts,
      );
    } else {
      const parsed = CreateStageInputSchema.safeParse({
        label,
        description,
        colorToken,
        targetDays: parsedTargetDays,
        isTerminal,
        showInSidebar,
        fields: fieldPayloads,
      });
      if (!parsed.success) {
        setLocalError(parsed.error.issues[0]?.message ?? 'Please review the process details.');
        return;
      }
      onSubmitCreate(
        {
          label: parsed.data.label,
          description: parsed.data.description,
          colorToken: parsed.data.colorToken,
          targetDays: parsed.data.targetDays,
          isTerminal: parsed.data.isTerminal,
          showInSidebar: parsed.data.showInSidebar,
          fields: parsed.data.fields,
        },
        submitOpts,
      );
    }
  };

  const displayError = localError || serverError;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl p-0 overflow-hidden">
        <div className="border-b border-border-subtle px-6 py-4">
          <DialogTitle>
            {editingStage ? `Edit Process: ${editingStage.label}` : 'Create New Process'}
          </DialogTitle>
          <DialogDescription>
            Configure process details, completion SLA, and the custom form fields operators will
            fill on orders.
          </DialogDescription>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          className="grid max-h-[78vh] grid-cols-1 overflow-y-auto lg:grid-cols-[1.35fr_1fr] snl-scroll"
        >
          <div className="space-y-5 p-6">
            {displayError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{displayError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="process-label" className="block text-xs font-semibold text-ink">
                  Process Name <span className="text-danger">*</span>
                </label>
                <Input
                  id="process-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Granulation, Artwork Approval, Dispatch"
                  maxLength={50}
                />
                <p className="text-[11px] text-ink-subtle">
                  Identifier key:{' '}
                  <span className="font-mono text-ink-muted">{previewKey || '—'}</span>
                  {editingStage && ' (locked after creation)'}
                </p>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="process-description"
                  className="block text-xs font-semibold text-ink"
                >
                  Short Description
                </label>
                <Input
                  id="process-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional guidance shown to operators"
                  maxLength={240}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="process-target-days"
                  className="block text-xs font-semibold text-ink"
                >
                  Target Completion Days (SLA)
                </label>
                <Input
                  id="process-target-days"
                  type="number"
                  min={1}
                  max={365}
                  disabled={isTerminal}
                  value={isTerminal ? '' : targetDaysInput}
                  onChange={(e) => setTargetDaysInput(e.target.value)}
                  placeholder={isTerminal ? 'Not used for final stage' : 'e.g. 5'}
                  className="font-mono font-tabular"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-ink">Accent Color</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {COLOR_TOKENS.map((token) => {
                    const selected = colorToken === token;
                    return (
                      <button
                        key={token}
                        type="button"
                        onClick={() => setColorToken(token)}
                        aria-label={`Color ${token}`}
                        aria-pressed={selected}
                        className={cn(
                          'inline-flex h-8 w-8 items-center justify-center rounded-full border transition-all cursor-pointer',
                          selected
                            ? 'border-ink ring-2 ring-primary-border scale-105'
                            : 'border-border-subtle hover:border-border-strong',
                        )}
                      >
                        <span
                          className={cn('h-5 w-5 rounded-full', STAGE_COLOR_STYLES[token].dot)}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-5 rounded-xl border border-border-subtle bg-surface-subtle/50 px-4 py-3">
              <label
                htmlFor="process-show-sidebar"
                className="inline-flex min-h-[36px] items-center gap-2 text-xs font-medium text-ink cursor-pointer"
              >
                <Checkbox
                  id="process-show-sidebar"
                  checked={showInSidebar}
                  onCheckedChange={(checked) => setShowInSidebar(checked === true)}
                />
                Show in sidebar navigation
              </label>

              <label
                htmlFor="process-is-terminal"
                className="inline-flex min-h-[36px] items-center gap-2 text-xs font-medium text-ink cursor-pointer"
              >
                <Checkbox
                  id="process-is-terminal"
                  checked={isTerminal}
                  onCheckedChange={(checked) => setIsTerminal(checked === true)}
                />
                Final stage (completes order when finished)
              </label>
            </div>

            {canAssignRoles && configurableRoles.length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <h3 className="text-xs font-semibold text-ink">Role Access (Dynamic RBAC)</h3>
                  </div>
                  <span className="text-[11px] text-ink-subtle">Admin always has full access</span>
                </div>
                <div className="snl-scroll max-h-44 space-y-2 overflow-y-auto pr-1">
                  {configurableRoles.map((role) => {
                    const currentLevel: ProcessRoleAccessLevel = roleAccess[role.id] ?? 'none';
                    const selectId = `process-role-access-${role.id}`;
                    return (
                      <div
                        key={role.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface px-3 py-1.5"
                      >
                        <label htmlFor={selectId} className="truncate text-xs font-medium text-ink">
                          {role.name}
                        </label>
                        <Select
                          id={selectId}
                          aria-label={`Access for ${role.name}`}
                          value={currentLevel}
                          onChange={(e) => {
                            const nextVal = e.target.value as ProcessRoleAccessLevel;
                            setRoleAccessDirty(true);
                            setRoleAccess((prev) => ({ ...prev, [role.id]: nextVal }));
                          }}
                          className="min-h-[36px] w-36 py-1 text-xs"
                        >
                          <option value="none">No access</option>
                          <option value="read">View only</option>
                          <option value="update">View &amp; Update</option>
                        </Select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Visual Field Builder */}
            <div className="space-y-3 border-t border-border-subtle pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    Custom Form Fields ({fields.length})
                  </h3>
                  <p className="text-xs text-ink-subtle">
                    Add text, number, dropdown, checkboxes, date, yes/no, or long-text inputs.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setFields((prev) => [...prev, makeEmptyField()])}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add field
                </Button>
              </div>

              {fields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle/40 px-4 py-6 text-center">
                  <p className="text-xs font-medium text-ink-muted">No fields added yet</p>
                  <p className="mt-1 text-[11px] text-ink-subtle">
                    Click &ldquo;Add field&rdquo; to design what operators fill out in this process.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {fields.map((field, idx) => {
                    const usesOptions = field.type === 'select' || field.type === 'multi_select';
                    return (
                      <div
                        key={field.id}
                        data-testid={`builder-field-${idx}`}
                        className="rounded-xl border border-border-subtle bg-surface-subtle/40 p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-ink-subtle">
                            Field #{idx + 1}{' '}
                            <span className="text-ink-muted">
                              ({field.key || slugifyProcessKey(field.label) || 'key'})
                            </span>
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Move field ${idx + 1} up`}
                              disabled={idx === 0}
                              onClick={() => moveField(idx, -1)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move field ${idx + 1} down`}
                              disabled={idx === fields.length - 1}
                              onClick={() => moveField(idx, 1)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove field ${idx + 1}`}
                              onClick={() =>
                                setFields((prev) => prev.filter((item) => item.id !== field.id))
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle bg-surface text-danger hover:bg-danger-soft cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor={`field-label-${field.id}`}
                              className="block text-[11px] font-semibold text-ink"
                            >
                              Field Label <span className="text-danger">*</span>
                            </label>
                            <Input
                              id={`field-label-${field.id}`}
                              value={field.label}
                              placeholder="e.g. Batch Weight (KG)"
                              onChange={(e) => {
                                const nextLabel = e.target.value;
                                updateField(field.id, {
                                  label: nextLabel,
                                  ...(field.keyLocked ? {} : { key: slugifyProcessKey(nextLabel) }),
                                });
                              }}
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`field-type-${field.id}`}
                              className="block text-[11px] font-semibold text-ink"
                            >
                              Input Type
                            </label>
                            <Select
                              id={`field-type-${field.id}`}
                              value={field.type}
                              onChange={(e) =>
                                updateField(field.id, {
                                  type: e.target.value as ProcessFieldType,
                                })
                              }
                            >
                              {FIELD_TYPES.map((ft) => (
                                <option key={ft} value={ft}>
                                  {PROCESS_FIELD_TYPE_LABELS[ft]}
                                </option>
                              ))}
                            </Select>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`field-placeholder-${field.id}`}
                              className="block text-[11px] font-semibold text-ink"
                            >
                              Placeholder (optional)
                            </label>
                            <Input
                              id={`field-placeholder-${field.id}`}
                              value={field.placeholder}
                              placeholder="Helper hint inside input"
                              onChange={(e) =>
                                updateField(field.id, { placeholder: e.target.value })
                              }
                            />
                          </div>

                          <div className="flex items-end pb-2">
                            <label
                              htmlFor={`field-required-${field.id}`}
                              className="inline-flex min-h-[36px] items-center gap-2 text-xs font-medium text-ink cursor-pointer"
                            >
                              <Checkbox
                                id={`field-required-${field.id}`}
                                checked={field.required}
                                onCheckedChange={(checked) =>
                                  updateField(field.id, { required: checked === true })
                                }
                              />
                              Mandatory field
                            </label>
                          </div>
                        </div>

                        {usesOptions && (
                          <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-3">
                            <p className="text-[11px] font-semibold text-ink">
                              Dropdown / Choice Options <span className="text-danger">*</span>
                            </p>
                            <div className="flex gap-2">
                              <Input
                                aria-label={`New option for field ${idx + 1}`}
                                value={field.optionInput}
                                placeholder="Type an option and click Add"
                                onChange={(e) =>
                                  updateField(field.id, { optionInput: e.target.value })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addOptionToField(field.id);
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                aria-label={`Add option to field ${idx + 1}`}
                                onClick={() => addOptionToField(field.id)}
                              >
                                Add
                              </Button>
                            </div>
                            {field.options.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {field.options.map((opt, optIdx) => (
                                  <Badge
                                    key={`${opt}-${optIdx}`}
                                    className="gap-1 border-primary-border bg-primary-soft text-primary pr-1"
                                  >
                                    <span>{opt}</span>
                                    <button
                                      type="button"
                                      aria-label={`Remove option ${opt}`}
                                      onClick={() => removeOptionFromField(field.id, optIdx)}
                                      className="rounded-full p-0.5 hover:bg-white/60 cursor-pointer"
                                    >
                                      <X className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <p className="text-[11px] text-danger">Add at least one option.</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border-subtle pt-4">
              <Button
                type="button"
                variant="secondary"
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : editingStage ? 'Save Changes' : 'Create Process'}
              </Button>
            </div>
          </div>

          {/* Live Interactive Preview */}
          <aside className="border-t border-border-subtle bg-surface-subtle/60 p-6 lg:border-l lg:border-t-0">
            <div className="sticky top-0 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Live Form Preview</span>
              </div>
              <div className="rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn('h-2.5 w-2.5 rounded-full', STAGE_COLOR_STYLES[colorToken].dot)}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-bold text-ink">
                      {label.trim() || 'Untitled Process'}
                    </span>
                  </div>
                  {isTerminal && (
                    <Badge className="border-success-border bg-success-soft text-success">
                      Final Stage
                    </Badge>
                  )}
                </div>
                {description.trim() && (
                  <p className="text-xs text-ink-muted">{description.trim()}</p>
                )}
                <DynamicProcessFields
                  idPrefix="preview"
                  fields={previewFields}
                  values={previewValues}
                  onChange={(fieldKey, nextValue) =>
                    setPreviewValues((prev) => ({ ...prev, [fieldKey]: nextValue }))
                  }
                />
              </div>
              <p className="text-[11px] text-ink-subtle">
                This preview shows how your custom fields will appear on every sales order.
                Permissions <span className="font-mono">{previewKey || '<key>'}:read</span> and{' '}
                <span className="font-mono">{previewKey || '<key>'}:update</span> will be available
                in Users &amp; Roles.
              </p>
            </div>
          </aside>
        </form>
      </DialogContent>
    </Dialog>
  );
}
