import {
  type BottleType,
  type PackingMasterDto,
  type TabletShapeMasterDto,
} from '@sanolet/contracts';
import { useId } from 'react';
import { Input, Select } from '@/shared/components/ui/primitives';
import { cn } from '@/shared/lib/utils';

interface YesNoRadioGroupProps {
  label: string;
  name: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}

export function YesNoRadioGroup({
  label,
  name,
  value,
  onChange,
  disabled = false,
}: YesNoRadioGroupProps) {
  const labelId = useId();

  return (
    <div role="group" aria-labelledby={labelId} className="space-y-1.5">
      <p id={labelId} className="text-xs font-semibold text-ink">
        {label}
      </p>
      <div className="flex items-center gap-5 pt-0.5">
        <label className="inline-flex min-h-[36px] items-center gap-2 text-xs font-medium text-ink cursor-pointer">
          <input
            type="radio"
            name={name}
            checked={value === true}
            disabled={disabled}
            onChange={() => onChange(true)}
            className="h-4 w-4 accent-primary cursor-pointer"
          />
          Yes
        </label>
        <label className="inline-flex min-h-[36px] items-center gap-2 text-xs font-medium text-ink cursor-pointer">
          <input
            type="radio"
            name={name}
            checked={value === false}
            disabled={disabled}
            onChange={() => onChange(false)}
            className="h-4 w-4 accent-primary cursor-pointer"
          />
          No
        </label>
      </div>
    </div>
  );
}

export function PackingSummaryCard({ packing }: { packing: PackingMasterDto }) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface-subtle/60 p-3.5 text-xs">
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Packing Type
          </p>
          <p className="mt-0.5 font-semibold text-ink">{packing.packingType}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            ID No.
          </p>
          <p className="mt-0.5 font-mono font-semibold text-ink">{packing.idNo}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Pack Size (MM)
          </p>
          <p className="mt-0.5 font-mono font-semibold text-ink">{packing.packSizeMm}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Size of Printed Foil (MM)
          </p>
          <p className="mt-0.5 font-mono text-ink">{packing.printedFoilSizeMm}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Size of Base Foil (MM)
          </p>
          <p className="mt-0.5 font-mono text-ink">{packing.baseFoilSizeMm}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Printed Foil (Per KG)
          </p>
          <p className="mt-0.5 font-mono text-ink">{packing.printedFoilPerKg}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Base Foil (Per KG)
          </p>
          <p className="mt-0.5 font-mono text-ink">{packing.baseFoilPerKg}</p>
        </div>
      </div>
    </div>
  );
}

export function TabletShapeSummaryCard({ shape }: { shape: TabletShapeMasterDto }) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface-subtle/60 p-3.5 text-xs">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            ID No.
          </p>
          <p className="mt-0.5 font-mono font-semibold text-ink">{shape.idNo}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Shape of Tablets
          </p>
          <p className="mt-0.5 font-semibold text-ink">{shape.shape}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Size of Tablets
          </p>
          <p className="mt-0.5 font-mono text-ink">{shape.size}</p>
        </div>
      </div>
    </div>
  );
}

interface BottleSpecValue {
  sizeOfBottle: string;
  typeOfBottle: BottleType | '';
  colorOfBottle: string;
  bottleRemark: string;
}

export function BottleSpecFields({
  value,
  onChange,
  fieldErrors,
}: {
  value: BottleSpecValue;
  onChange: (next: BottleSpecValue) => void;
  fieldErrors: Record<string, string>;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-subtle/40 p-4">
      <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
        Bottle Specification
      </h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="pm-bottle-size" className="block text-xs font-semibold text-ink">
            Size of bottle *
          </label>
          <Input
            id="pm-bottle-size"
            value={value.sizeOfBottle}
            onChange={(e) => onChange({ ...value, sizeOfBottle: e.target.value })}
            placeholder="e.g. 100ML"
            className={cn(fieldErrors['bottleSpec.sizeOfBottle'] && 'border-danger-border')}
          />
          {fieldErrors['bottleSpec.sizeOfBottle'] && (
            <p className="text-xs text-danger">{fieldErrors['bottleSpec.sizeOfBottle']}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="pm-bottle-type" className="block text-xs font-semibold text-ink">
            Type of bottle *
          </label>
          <Select
            id="pm-bottle-type"
            value={value.typeOfBottle}
            onChange={(e) =>
              onChange({ ...value, typeOfBottle: e.target.value as BottleType | '' })
            }
            className={cn(fieldErrors['bottleSpec.typeOfBottle'] && 'border-danger-border')}
          >
            <option value="">Select...</option>
            <option value="Glass">Glass</option>
            <option value="HDPE">HDPE</option>
            <option value="PET">PET</option>
          </Select>
          {fieldErrors['bottleSpec.typeOfBottle'] && (
            <p className="text-xs text-danger">{fieldErrors['bottleSpec.typeOfBottle']}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="pm-bottle-color" className="block text-xs font-semibold text-ink">
            Color of bottle *
          </label>
          <Input
            id="pm-bottle-color"
            value={value.colorOfBottle}
            onChange={(e) => onChange({ ...value, colorOfBottle: e.target.value })}
            placeholder="e.g. CLEAR / AMBER"
            className={cn(fieldErrors['bottleSpec.colorOfBottle'] && 'border-danger-border')}
          />
          {fieldErrors['bottleSpec.colorOfBottle'] && (
            <p className="text-xs text-danger">{fieldErrors['bottleSpec.colorOfBottle']}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="pm-bottle-remark" className="block text-xs font-semibold text-ink">
            Bottle remark
          </label>
          <Input
            id="pm-bottle-remark"
            value={value.bottleRemark}
            onChange={(e) => onChange({ ...value, bottleRemark: e.target.value })}
            placeholder="Optional remark"
          />
        </div>
      </div>
    </div>
  );
}

interface LabelSpecValue {
  lengthMm: string;
  heightMm: string;
  wfi: boolean;
}

export function LabelSpecFields({
  value,
  onChange,
  showWfi,
  fieldErrors,
}: {
  value: LabelSpecValue;
  onChange: (next: LabelSpecValue) => void;
  showWfi: boolean;
  fieldErrors: Record<string, string>;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-subtle/40 p-4">
      <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
        Label Specification
      </h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="pm-label-length" className="block text-xs font-semibold text-ink">
            Length (MM) *
          </label>
          <Input
            id="pm-label-length"
            value={value.lengthMm}
            onChange={(e) => onChange({ ...value, lengthMm: e.target.value })}
            placeholder="e.g. 110"
            className={cn(fieldErrors['labelSpec.lengthMm'] && 'border-danger-border')}
          />
          {fieldErrors['labelSpec.lengthMm'] && (
            <p className="text-xs text-danger">{fieldErrors['labelSpec.lengthMm']}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="pm-label-height" className="block text-xs font-semibold text-ink">
            Height (MM) *
          </label>
          <Input
            id="pm-label-height"
            value={value.heightMm}
            onChange={(e) => onChange({ ...value, heightMm: e.target.value })}
            placeholder="e.g. 50"
            className={cn(fieldErrors['labelSpec.heightMm'] && 'border-danger-border')}
          />
          {fieldErrors['labelSpec.heightMm'] && (
            <p className="text-xs text-danger">{fieldErrors['labelSpec.heightMm']}</p>
          )}
        </div>
      </div>
      {showWfi && (
        <YesNoRadioGroup
          label="WFI *"
          name="pm-label-wfi"
          value={value.wfi}
          onChange={(wfi) => onChange({ ...value, wfi })}
        />
      )}
    </div>
  );
}
