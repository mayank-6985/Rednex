import { type ProcessFieldDefinition } from '@sanolet/contracts';
import { Input, Select } from '@/shared/components/ui/primitives';
import { cn } from '@/shared/lib/utils';

interface DynamicProcessFieldsProps {
  idPrefix: string;
  fields: readonly ProcessFieldDefinition[];
  values: Record<string, unknown>;
  disabled?: boolean;
  onChange: (fieldKey: string, nextValue: unknown) => void;
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function asBoolOrNull(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function DynamicProcessFields({
  idPrefix,
  fields,
  values,
  disabled = false,
  onChange,
}: DynamicProcessFieldsProps) {
  if (fields.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border-subtle bg-surface-subtle/50 px-4 py-5 text-center text-xs text-ink-subtle">
        No input fields configured for this process yet. You can still mark it complete.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields.map((field) => {
        const inputId = `${idPrefix}-${field.key}`;
        const rawValue = values[field.key];
        const isWide = field.type === 'textarea' || field.type === 'multi_select';

        if (field.type === 'multi_select') {
          const selected = asStringArray(rawValue);
          return (
            <fieldset key={field.key} disabled={disabled} className="space-y-2 sm:col-span-2">
              <legend className="text-xs font-semibold text-ink">
                {field.label}
                {field.required && <span className="ml-0.5 text-danger">*</span>}
              </legend>
              {field.helpText && <p className="text-[11px] text-ink-subtle">{field.helpText}</p>}
              <div className="flex flex-wrap gap-2">
                {field.options.map((option) => {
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
                        onChange={() => {
                          const next = checked
                            ? selected.filter((item) => item !== option)
                            : [...selected, option];
                          onChange(field.key, next);
                        }}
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

        if (field.type === 'boolean') {
          const current = asBoolOrNull(rawValue);
          return (
            <fieldset key={field.key} disabled={disabled} className="space-y-1.5">
              <legend className="text-xs font-semibold text-ink">
                {field.label}
                {field.required && <span className="ml-0.5 text-danger">*</span>}
              </legend>
              {field.helpText && <p className="text-[11px] text-ink-subtle">{field.helpText}</p>}
              <div className="flex items-center gap-4 pt-1">
                <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-ink sm:min-h-[36px] cursor-pointer">
                  <input
                    type="radio"
                    name={inputId}
                    checked={current === true}
                    disabled={disabled}
                    onChange={() => onChange(field.key, true)}
                    className="h-4 w-4 accent-[var(--color-primary)]"
                  />
                  Yes
                </label>
                <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-ink sm:min-h-[36px] cursor-pointer">
                  <input
                    type="radio"
                    name={inputId}
                    checked={current === false}
                    disabled={disabled}
                    onChange={() => onChange(field.key, false)}
                    className="h-4 w-4 accent-[var(--color-primary)]"
                  />
                  No
                </label>
              </div>
            </fieldset>
          );
        }

        return (
          <div key={field.key} className={cn('space-y-1.5', isWide && 'sm:col-span-2')}>
            <label htmlFor={inputId} className="block text-xs font-semibold text-ink">
              {field.label}
              {field.required && <span className="ml-0.5 text-danger">*</span>}
            </label>

            {field.type === 'text' && (
              <Input
                id={inputId}
                type="text"
                disabled={disabled}
                placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                value={asString(rawValue)}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
            )}

            {field.type === 'number' && (
              <Input
                id={inputId}
                type="number"
                step="any"
                disabled={disabled}
                placeholder={field.placeholder || '0'}
                value={asString(rawValue)}
                onChange={(e) => onChange(field.key, e.target.value)}
                className="font-mono font-tabular"
              />
            )}

            {field.type === 'date' && (
              <Input
                id={inputId}
                type="date"
                disabled={disabled}
                value={asString(rawValue)}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
            )}

            {field.type === 'select' && (
              <Select
                id={inputId}
                disabled={disabled}
                value={asString(rawValue)}
                onChange={(e) => onChange(field.key, e.target.value)}
              >
                <option value="">
                  {field.placeholder || `Select ${field.label.toLowerCase()}`}
                </option>
                {field.options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            )}

            {field.type === 'textarea' && (
              <textarea
                id={inputId}
                rows={3}
                disabled={disabled}
                placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                value={asString(rawValue)}
                onChange={(e) => onChange(field.key, e.target.value)}
                className="min-h-[88px] w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle transition-[border-color,box-shadow,background-color] duration-150 ease-out focus:border-primary-accent focus:outline-none focus:ring-2 focus:ring-primary-border/60 disabled:bg-surface-subtle disabled:text-ink-subtle"
              />
            )}

            {field.helpText && <p className="text-[11px] text-ink-subtle">{field.helpText}</p>}
          </div>
        );
      })}
    </div>
  );
}
