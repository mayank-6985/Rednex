import {
  type BottleType,
  type CapDiameter,
  type CapPrintMode,
  type CapType,
  CreateProductBrandInputSchema,
  type ExternalContainerType,
  type ExternalProperty,
  type MarketType,
  PERMISSIONS,
  PLANT_PRODUCT_TYPES,
  type Plant,
  type ProductBrandDto,
  type ProductType,
  SHELF_LIFE_MONTHS_OPTIONS,
  type ShelfLifeMonths,
  UpdateProductBrandInputSchema,
} from '@sanolet/contracts';
import { AlertCircle, ArrowLeft, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { Button } from '@/shared/components/ui/Button';
import { Card, Input, Select, Skeleton } from '@/shared/components/ui/primitives';
import { useToast } from '@/shared/components/ui/Toast';
import { cn, mapErrorMessage } from '@/shared/lib/utils';
import {
  useCreateProduct,
  useProduct,
  useProductLookups,
  useUpdateProduct,
} from '../hooks/useProducts';
import {
  BottleSpecFields,
  LabelSpecFields,
  PackingSummaryCard,
  TabletShapeSummaryCard,
  YesNoRadioGroup,
} from './ProductSpecSubSections';
import { SearchableLookupField, type SearchableLookupItem } from './SearchableLookupField';

interface BatchRow {
  batchNo: string;
  mfgDate: string;
  expDate: string;
}

interface ProductFormState {
  plant: Plant;
  productType: ProductType;
  isBrandNameAvailable: boolean;
  brandName: string;
  genericName: string;
  packageStyle: string;
  packingMasterId: string;
  tabletShapeMasterId: string;
  capsuleSize: string;
  capsuleColor: string;
  capsuleRemark: string;
  bottleSpec: {
    sizeOfBottle: string;
    typeOfBottle: BottleType | '';
    colorOfBottle: string;
    bottleRemark: string;
  };
  drySyrupCapSpec: {
    typeOfCap: CapType | '';
    plainOrPrinted: CapPrintMode | '';
    printedRemark: string;
    diameterOfCap: CapDiameter | '';
    customDiameter: string;
  };
  sealingCapSpec: {
    typeOfCap: CapType | '';
    remark: string;
  };
  measuringCapSpec: {
    measuringCapColor: string;
    diameterOfMeasuringCap: CapDiameter | '';
    customDiameter: string;
    remark: string;
  };
  lotionCapSpec: {
    typeOfCap: CapType | '';
  };
  labelSpec: {
    lengthMm: string;
    heightMm: string;
    wfi: boolean;
  };
  externalProperty: ExternalProperty | '';
  containerType: ExternalContainerType | '';
  manufacturerId: string;
  hasLicenceNo: boolean;
  hasNeutralCode: boolean;
  market: MarketType | '';
  mrp: string;
  shelfLifeMonths: ShelfLifeMonths | '';
  monoBox: boolean;
  monoBoxQty: string;
  hasMotherBox: boolean;
  motherBoxNos: string;
  hasShrink: boolean;
  shrinkNos: string;
  insert: boolean;
  hasColor: boolean;
  colorName: string;
  hasFlavour: boolean;
  flavourName: string;
  hasBatchNo: boolean;
  batches: BatchRow[];
}

function createInitialFormState(defaultPlant: Plant = 'Beta'): ProductFormState {
  return {
    plant: defaultPlant,
    productType: 'Tablet',
    isBrandNameAvailable: false,
    brandName: '',
    genericName: '',
    packageStyle: '',
    packingMasterId: '',
    tabletShapeMasterId: '',
    capsuleSize: '',
    capsuleColor: '',
    capsuleRemark: '',
    bottleSpec: { sizeOfBottle: '', typeOfBottle: '', colorOfBottle: '', bottleRemark: '' },
    drySyrupCapSpec: {
      typeOfCap: '',
      plainOrPrinted: '',
      printedRemark: '',
      diameterOfCap: '',
      customDiameter: '',
    },
    sealingCapSpec: { typeOfCap: '', remark: '' },
    measuringCapSpec: {
      measuringCapColor: '',
      diameterOfMeasuringCap: '',
      customDiameter: '',
      remark: '',
    },
    lotionCapSpec: { typeOfCap: '' },
    labelSpec: { lengthMm: '', heightMm: '', wfi: false },
    externalProperty: '',
    containerType: '',
    manufacturerId: '',
    hasLicenceNo: false,
    hasNeutralCode: false,
    market: '',
    mrp: '',
    shelfLifeMonths: '',
    monoBox: false,
    monoBoxQty: '',
    hasMotherBox: false,
    motherBoxNos: '',
    hasShrink: false,
    shrinkNos: '',
    insert: false,
    hasColor: false,
    colorName: '',
    hasFlavour: false,
    flavourName: '',
    hasBatchNo: false,
    batches: [{ batchNo: '', mfgDate: '', expDate: '' }],
  };
}

function dtoToFormState(dto: ProductBrandDto): ProductFormState {
  return {
    plant: dto.plant,
    productType: dto.productType,
    isBrandNameAvailable: dto.isBrandNameAvailable,
    brandName: dto.brandName ?? '',
    genericName: dto.genericName,
    packageStyle: dto.packageStyle,
    packingMasterId: dto.packingMaster?.id ?? '',
    tabletShapeMasterId: dto.tabletShapeMaster?.id ?? '',
    capsuleSize: dto.capsuleSize ?? '',
    capsuleColor: dto.capsuleColor ?? '',
    capsuleRemark: dto.capsuleRemark ?? '',
    bottleSpec: {
      sizeOfBottle: dto.bottleSpec?.sizeOfBottle ?? '',
      typeOfBottle: dto.bottleSpec?.typeOfBottle ?? '',
      colorOfBottle: dto.bottleSpec?.colorOfBottle ?? '',
      bottleRemark: dto.bottleSpec?.bottleRemark ?? '',
    },
    drySyrupCapSpec: {
      typeOfCap: dto.drySyrupCapSpec?.typeOfCap ?? '',
      plainOrPrinted: dto.drySyrupCapSpec?.plainOrPrinted ?? '',
      printedRemark: dto.drySyrupCapSpec?.printedRemark ?? '',
      diameterOfCap: dto.drySyrupCapSpec?.diameterOfCap ?? '',
      customDiameter: dto.drySyrupCapSpec?.customDiameter ?? '',
    },
    sealingCapSpec: {
      typeOfCap: dto.sealingCapSpec?.typeOfCap ?? '',
      remark: dto.sealingCapSpec?.remark ?? '',
    },
    measuringCapSpec: {
      measuringCapColor: dto.measuringCapSpec?.measuringCapColor ?? '',
      diameterOfMeasuringCap: dto.measuringCapSpec?.diameterOfMeasuringCap ?? '',
      customDiameter: dto.measuringCapSpec?.customDiameter ?? '',
      remark: dto.measuringCapSpec?.remark ?? '',
    },
    lotionCapSpec: {
      typeOfCap: dto.lotionCapSpec?.typeOfCap ?? '',
    },
    labelSpec: {
      lengthMm: dto.labelSpec?.lengthMm ?? '',
      heightMm: dto.labelSpec?.heightMm ?? '',
      wfi: dto.labelSpec?.wfi ?? false,
    },
    externalProperty: dto.externalSpec?.externalProperty ?? '',
    containerType: dto.externalSpec?.containerType ?? '',
    manufacturerId: dto.manufacturer.id,
    hasLicenceNo: dto.hasLicenceNo,
    hasNeutralCode: dto.hasNeutralCode,
    market: dto.market,
    mrp: dto.mrp ?? '',
    shelfLifeMonths: dto.shelfLifeMonths,
    monoBox: dto.packagingOptions.monoBox,
    monoBoxQty:
      dto.packagingOptions.monoBoxQty !== undefined ? String(dto.packagingOptions.monoBoxQty) : '',
    hasMotherBox: dto.packagingOptions.hasMotherBox,
    motherBoxNos:
      dto.packagingOptions.motherBoxNos !== undefined
        ? String(dto.packagingOptions.motherBoxNos)
        : '',
    hasShrink: dto.packagingOptions.hasShrink,
    shrinkNos:
      dto.packagingOptions.shrinkNos !== undefined ? String(dto.packagingOptions.shrinkNos) : '',
    insert: dto.packagingOptions.insert,
    hasColor: dto.packagingOptions.hasColor,
    colorName: dto.packagingOptions.colorName ?? '',
    hasFlavour: dto.packagingOptions.hasFlavour,
    flavourName: dto.packagingOptions.flavourName ?? '',
    hasBatchNo: dto.packagingOptions.hasBatchNo,
    batches:
      dto.packagingOptions.batches.length > 0
        ? dto.packagingOptions.batches
        : [{ batchNo: '', mfgDate: '', expDate: '' }],
  };
}

function buildPayload(form: ProductFormState): Record<string, unknown> {
  const needsBottle =
    form.productType === 'Dry Syrup' ||
    form.productType === 'Liquid' ||
    (form.productType === 'External' && form.externalProperty === 'Lotion');

  const needsLabel =
    form.productType === 'Dry Syrup' ||
    form.productType === 'Liquid' ||
    (form.productType === 'External' && form.externalProperty === 'Lotion');

  return {
    plant: form.plant,
    productType: form.productType,
    isBrandNameAvailable: form.isBrandNameAvailable,
    brandName: form.isBrandNameAvailable ? form.brandName.trim() : null,
    genericName: form.genericName.trim(),
    packageStyle: form.packageStyle.trim(),
    ...(form.productType === 'Tablet' || form.productType === 'Capsule'
      ? { packingMasterId: form.packingMasterId || undefined }
      : {}),
    ...(form.productType === 'Tablet'
      ? { tabletShapeMasterId: form.tabletShapeMasterId || undefined }
      : {}),
    ...(form.productType === 'Capsule'
      ? {
          capsuleSize: form.capsuleSize.trim(),
          capsuleColor: form.capsuleColor.trim(),
          capsuleRemark: form.capsuleRemark.trim() || undefined,
        }
      : {}),
    ...(needsBottle
      ? {
          bottleSpec: {
            sizeOfBottle: form.bottleSpec.sizeOfBottle.trim(),
            typeOfBottle: form.bottleSpec.typeOfBottle || undefined,
            colorOfBottle: form.bottleSpec.colorOfBottle.trim(),
            bottleRemark: form.bottleSpec.bottleRemark.trim() || undefined,
          },
        }
      : {}),
    ...(form.productType === 'Dry Syrup'
      ? {
          drySyrupCapSpec: {
            typeOfCap: form.drySyrupCapSpec.typeOfCap || undefined,
            ...(form.drySyrupCapSpec.typeOfCap === 'Plastic'
              ? {
                  plainOrPrinted: form.drySyrupCapSpec.plainOrPrinted || undefined,
                  printedRemark:
                    form.drySyrupCapSpec.plainOrPrinted === 'Printed'
                      ? form.drySyrupCapSpec.printedRemark.trim()
                      : undefined,
                  diameterOfCap: form.drySyrupCapSpec.diameterOfCap || undefined,
                  customDiameter:
                    form.drySyrupCapSpec.diameterOfCap === 'Other'
                      ? form.drySyrupCapSpec.customDiameter.trim()
                      : undefined,
                }
              : {}),
          },
        }
      : {}),
    ...(form.productType === 'Liquid'
      ? {
          sealingCapSpec: {
            typeOfCap: form.sealingCapSpec.typeOfCap || undefined,
            remark: form.sealingCapSpec.remark.trim() || undefined,
          },
          measuringCapSpec: {
            measuringCapColor: form.measuringCapSpec.measuringCapColor.trim(),
            diameterOfMeasuringCap: form.measuringCapSpec.diameterOfMeasuringCap || undefined,
            customDiameter:
              form.measuringCapSpec.diameterOfMeasuringCap === 'Other'
                ? form.measuringCapSpec.customDiameter.trim()
                : undefined,
            remark: form.measuringCapSpec.remark.trim() || undefined,
          },
        }
      : {}),
    ...(form.productType === 'External'
      ? {
          externalSpec: {
            externalProperty: form.externalProperty || undefined,
            containerType:
              form.externalProperty && form.externalProperty !== 'Lotion'
                ? form.containerType || undefined
                : undefined,
          },
          ...(form.externalProperty === 'Lotion'
            ? {
                lotionCapSpec: {
                  typeOfCap: form.lotionCapSpec.typeOfCap || undefined,
                },
              }
            : {}),
        }
      : {}),
    ...(needsLabel
      ? {
          labelSpec: {
            lengthMm: form.labelSpec.lengthMm.trim(),
            heightMm: form.labelSpec.heightMm.trim(),
            ...(form.productType === 'Dry Syrup' ? { wfi: form.labelSpec.wfi } : {}),
          },
        }
      : {}),
    manufacturerId: form.manufacturerId || undefined,
    hasLicenceNo: form.hasLicenceNo,
    hasNeutralCode: form.hasNeutralCode,
    market: form.market || undefined,
    ...(form.market === 'Domestic' ? { mrp: form.mrp.trim() } : { mrp: null }),
    shelfLifeMonths: form.shelfLifeMonths || undefined,
    packagingOptions: {
      monoBox: form.monoBox,
      ...(form.productType === 'Capsule' && form.monoBox && form.monoBoxQty
        ? { monoBoxQty: Number(form.monoBoxQty) }
        : {}),
      hasMotherBox: form.hasMotherBox,
      ...(form.hasMotherBox && form.motherBoxNos
        ? { motherBoxNos: Number(form.motherBoxNos) }
        : {}),
      hasShrink: form.hasShrink,
      ...(form.hasShrink && form.shrinkNos ? { shrinkNos: Number(form.shrinkNos) } : {}),
      insert: form.insert,
      hasColor: form.hasColor,
      ...(form.hasColor ? { colorName: form.colorName.trim() } : {}),
      hasFlavour: form.hasFlavour,
      ...(form.hasFlavour ? { flavourName: form.flavourName.trim() } : {}),
      hasBatchNo: form.hasBatchNo,
      batches: form.hasBatchNo
        ? form.batches.map((b) => ({
            batchNo: b.batchNo.trim(),
            mfgDate: b.mfgDate.trim(),
            expDate: b.expDate.trim(),
          }))
        : [],
    },
  };
}

export function NewBrandPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isLoading: authLoading } = useAuth();
  const canManage = usePermission(PERMISSIONS.PRODUCT_MASTER_MANAGE);
  const plantLocked = Boolean(user && user.plantScope !== 'All');
  const defaultPlant: Plant = plantLocked && user!.plantScope !== 'All' ? user!.plantScope : 'Beta';

  const lookupsQuery = useProductLookups(!authLoading && canManage);
  const existingQuery = useProduct(id, !authLoading && canManage && isEdit);
  const createMutation = useCreateProduct();
  const updateMutation = useUpdateProduct();

  const [form, setForm] = useState<ProductFormState>(() => createInitialFormState(defaultPlant));
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit && plantLocked && user?.plantScope && user.plantScope !== 'All') {
      const scoped = user.plantScope;
      setForm((prev) => ({
        ...prev,
        plant: scoped,
        productType: PLANT_PRODUCT_TYPES[scoped].includes(prev.productType)
          ? prev.productType
          : PLANT_PRODUCT_TYPES[scoped][0]!,
      }));
    }
  }, [isEdit, plantLocked, user?.plantScope]);

  useEffect(() => {
    if (isEdit && existingQuery.data && hydratedId !== existingQuery.data.id) {
      setForm(dtoToFormState(existingQuery.data));
      setHydratedId(existingQuery.data.id);
    }
  }, [isEdit, existingQuery.data, hydratedId]);

  const packingLookupItems = useMemo<SearchableLookupItem[]>(() => {
    return (lookupsQuery.data?.packings ?? []).map((pk) => ({
      id: pk.id,
      label: `${pk.idNo} — ${pk.packingType} (${pk.packSizeMm})`,
      searchText: `${pk.idNo} ${pk.packingType} ${pk.packSizeMm}`,
    }));
  }, [lookupsQuery.data?.packings]);

  const shapeLookupItems = useMemo<SearchableLookupItem[]>(() => {
    return (lookupsQuery.data?.tabletShapes ?? []).map((sh) => ({
      id: sh.id,
      label: `${sh.idNo} — ${sh.shape} (${sh.size})`,
      searchText: `${sh.idNo} ${sh.shape} ${sh.size}`,
    }));
  }, [lookupsQuery.data?.tabletShapes]);

  const manufacturerLookupItems = useMemo<SearchableLookupItem[]>(() => {
    return (lookupsQuery.data?.manufacturers ?? []).map((m) => ({
      id: m.id,
      label: m.name,
      searchText: `${m.name} ${m.licenceNo} ${m.neutralCode}`,
    }));
  }, [lookupsQuery.data?.manufacturers]);

  const selectedPacking = useMemo(
    () => lookupsQuery.data?.packings.find((p) => p.id === form.packingMasterId) ?? null,
    [lookupsQuery.data?.packings, form.packingMasterId],
  );

  const selectedShape = useMemo(
    () => lookupsQuery.data?.tabletShapes.find((s) => s.id === form.tabletShapeMasterId) ?? null,
    [lookupsQuery.data?.tabletShapes, form.tabletShapeMasterId],
  );

  const selectedManufacturer = useMemo(
    () => lookupsQuery.data?.manufacturers.find((m) => m.id === form.manufacturerId) ?? null,
    [lookupsQuery.data?.manufacturers, form.manufacturerId],
  );

  const allowedProductTypes = useMemo(() => PLANT_PRODUCT_TYPES[form.plant], [form.plant]);

  const handlePlantChange = useCallback((nextPlant: Plant) => {
    const allowed = PLANT_PRODUCT_TYPES[nextPlant];
    setForm((prev) => ({
      ...prev,
      plant: nextPlant,
      productType: allowed.includes(prev.productType) ? prev.productType : allowed[0]!,
    }));
  }, []);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitError(null);
      setFieldErrors({});

      const raw = buildPayload(form);
      if (isEdit && existingQuery.data) {
        const parsed = UpdateProductBrandInputSchema.safeParse({
          ...raw,
          version: existingQuery.data.version,
        });
        if (!parsed.success) {
          const nextErrors: Record<string, string> = {};
          for (const issue of parsed.error.issues) {
            nextErrors[issue.path.join('.')] = issue.message;
          }
          setFieldErrors(nextErrors);
          setSubmitError(parsed.error.issues[0]?.message ?? 'Please review highlighted fields.');
          return;
        }
        updateMutation.mutate(
          { id: existingQuery.data.id, payload: parsed.data },
          {
            onSuccess: (updated) => {
              toast.success(`Updated brand "${updated.brandName ?? updated.genericName}".`);
              void navigate('/product-master');
            },
            onError: (err) => setSubmitError(mapErrorMessage(err)),
          },
        );
        return;
      }

      const parsed = CreateProductBrandInputSchema.safeParse(raw);
      if (!parsed.success) {
        const nextErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          nextErrors[issue.path.join('.')] = issue.message;
        }
        setFieldErrors(nextErrors);
        setSubmitError(parsed.error.issues[0]?.message ?? 'Please review highlighted fields.');
        return;
      }

      createMutation.mutate(parsed.data, {
        onSuccess: (created) => {
          toast.success(`Created brand "${created.brandName ?? created.genericName}".`);
          void navigate('/product-master');
        },
        onError: (err) => setSubmitError(mapErrorMessage(err)),
      });
    },
    [form, isEdit, existingQuery.data, createMutation, updateMutation, navigate, toast],
  );

  if (authLoading || lookupsQuery.isLoading || (isEdit && existingQuery.isLoading)) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" aria-busy="true" aria-label="Loading brand form">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-[460px] w-full rounded-2xl" />
      </div>
    );
  }

  if (!canManage) {
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Requires <span className="font-mono text-xs">{PERMISSIONS.PRODUCT_MASTER_MANAGE}</span> to
          create or edit Product Master brands.
        </p>
      </Card>
    );
  }

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link
          to="/product-master"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to product master
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {isEdit ? 'Edit Brand' : 'New Brand'}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Select plant and product type, then complete brand, packaging, and market details.
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-xs font-medium text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <Card className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="space-y-7" noValidate>
          {/* PLANT & PRODUCT */}
          <section className="space-y-4">
            <h2 className="border-b border-border-subtle pb-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
              Plant &amp; Product
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="pm-plant" className="block text-xs font-semibold text-ink">
                  Select plant *
                </label>
                <Select
                  id="pm-plant"
                  value={form.plant}
                  disabled={plantLocked}
                  onChange={(e) => handlePlantChange(e.target.value as Plant)}
                >
                  <option value="Beta">Beta</option>
                  <option value="General">General</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="pm-type" className="block text-xs font-semibold text-ink">
                  Product type *
                </label>
                <Select
                  id="pm-type"
                  value={form.productType}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      productType: e.target.value as ProductType,
                    }))
                  }
                >
                  {allowedProductTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <YesNoRadioGroup
              label="Is brand name available? *"
              name="pm-brand-avail"
              value={form.isBrandNameAvailable}
              onChange={(next) => setForm((prev) => ({ ...prev, isBrandNameAvailable: next }))}
            />

            {form.isBrandNameAvailable && (
              <div className="space-y-1.5">
                <label htmlFor="pm-brand-name" className="block text-xs font-semibold text-ink">
                  Brand name *
                </label>
                <Input
                  id="pm-brand-name"
                  value={form.brandName}
                  onChange={(e) => setForm((prev) => ({ ...prev, brandName: e.target.value }))}
                  placeholder="Enter brand name"
                  className={cn(fieldErrors.brandName && 'border-danger-border')}
                />
                {fieldErrors.brandName && (
                  <p className="text-xs text-danger">{fieldErrors.brandName}</p>
                )}
              </div>
            )}
          </section>

          {/* BRAND DETAILS */}
          <section className="space-y-4">
            <h2 className="border-b border-border-subtle pb-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
              Brand Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="pm-generic-name" className="block text-xs font-semibold text-ink">
                  Generic name *
                </label>
                <Input
                  id="pm-generic-name"
                  value={form.genericName}
                  onChange={(e) => setForm((prev) => ({ ...prev, genericName: e.target.value }))}
                  className={cn(fieldErrors.genericName && 'border-danger-border')}
                />
                {fieldErrors.genericName && (
                  <p className="text-xs text-danger">{fieldErrors.genericName}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <label htmlFor="pm-package-style" className="block text-xs font-semibold text-ink">
                  Package style *
                </label>
                <Input
                  id="pm-package-style"
                  value={form.packageStyle}
                  onChange={(e) => setForm((prev) => ({ ...prev, packageStyle: e.target.value }))}
                  className={cn(fieldErrors.packageStyle && 'border-danger-border')}
                />
                {fieldErrors.packageStyle && (
                  <p className="text-xs text-danger">{fieldErrors.packageStyle}</p>
                )}
              </div>
            </div>

            {form.productType === 'Capsule' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor="pm-cap-size" className="block text-xs font-semibold text-ink">
                    Capsule size *
                  </label>
                  <Input
                    id="pm-cap-size"
                    value={form.capsuleSize}
                    onChange={(e) => setForm((prev) => ({ ...prev, capsuleSize: e.target.value }))}
                    placeholder="e.g. Size 2"
                    className={cn(fieldErrors.capsuleSize && 'border-danger-border')}
                  />
                  {fieldErrors.capsuleSize && (
                    <p className="text-xs text-danger">{fieldErrors.capsuleSize}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pm-cap-color" className="block text-xs font-semibold text-ink">
                    Capsule color *
                  </label>
                  <Input
                    id="pm-cap-color"
                    value={form.capsuleColor}
                    onChange={(e) => setForm((prev) => ({ ...prev, capsuleColor: e.target.value }))}
                    placeholder="e.g. Blue / White"
                    className={cn(fieldErrors.capsuleColor && 'border-danger-border')}
                  />
                  {fieldErrors.capsuleColor && (
                    <p className="text-xs text-danger">{fieldErrors.capsuleColor}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pm-cap-remark" className="block text-xs font-semibold text-ink">
                    Remark
                  </label>
                  <Input
                    id="pm-cap-remark"
                    value={form.capsuleRemark}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, capsuleRemark: e.target.value }))
                    }
                    placeholder="Optional remark"
                  />
                </div>
              </div>
            )}

            {(form.productType === 'Tablet' || form.productType === 'Capsule') && (
              <div className="space-y-2.5">
                <SearchableLookupField
                  id="pm-packing-lookup"
                  label="Packing type & size *"
                  placeholder="Search by packing type, size or ID"
                  items={packingLookupItems}
                  selectedId={form.packingMasterId}
                  onSelect={(nextId) => setForm((prev) => ({ ...prev, packingMasterId: nextId }))}
                  error={fieldErrors.packingMasterId}
                />
                {selectedPacking && <PackingSummaryCard packing={selectedPacking} />}
              </div>
            )}

            {form.productType === 'Tablet' && (
              <div className="space-y-2.5">
                <SearchableLookupField
                  id="pm-shape-lookup"
                  label="Tablet shape & size *"
                  placeholder="Search by tablet shape, size or ID"
                  items={shapeLookupItems}
                  selectedId={form.tabletShapeMasterId}
                  onSelect={(nextId) =>
                    setForm((prev) => ({ ...prev, tabletShapeMasterId: nextId }))
                  }
                  error={fieldErrors.tabletShapeMasterId}
                />
                {selectedShape && <TabletShapeSummaryCard shape={selectedShape} />}
              </div>
            )}

            {form.productType === 'External' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="pm-ext-prop" className="block text-xs font-semibold text-ink">
                    External properties *
                  </label>
                  <Select
                    id="pm-ext-prop"
                    value={form.externalProperty}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        externalProperty: e.target.value as ExternalProperty | '',
                      }))
                    }
                    className={cn(
                      fieldErrors['externalSpec.externalProperty'] && 'border-danger-border',
                    )}
                  >
                    <option value="">Select...</option>
                    <option value="Gel">Gel</option>
                    <option value="Cream">Cream</option>
                    <option value="Ointment">Ointment</option>
                    <option value="Lotion">Lotion</option>
                  </Select>
                </div>

                {form.externalProperty && form.externalProperty !== 'Lotion' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pm-ext-container"
                      className="block text-xs font-semibold text-ink"
                    >
                      Container type *
                    </label>
                    <Select
                      id="pm-ext-container"
                      value={form.containerType}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          containerType: e.target.value as ExternalContainerType | '',
                        }))
                      }
                      className={cn(
                        fieldErrors['externalSpec.containerType'] && 'border-danger-border',
                      )}
                    >
                      <option value="">Select...</option>
                      <option value="Lamitube">Lamitube</option>
                      <option value="Jar">Jar</option>
                    </Select>
                    {fieldErrors['externalSpec.containerType'] && (
                      <p className="text-xs text-danger">
                        {fieldErrors['externalSpec.containerType']}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {(form.productType === 'Dry Syrup' ||
              form.productType === 'Liquid' ||
              (form.productType === 'External' && form.externalProperty === 'Lotion')) && (
              <BottleSpecFields
                value={form.bottleSpec}
                onChange={(bottleSpec) => setForm((prev) => ({ ...prev, bottleSpec }))}
                fieldErrors={fieldErrors}
              />
            )}

            {form.productType === 'Dry Syrup' && (
              <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-subtle/40 p-4">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                  Cap Specification
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pm-ds-cap-type"
                      className="block text-xs font-semibold text-ink"
                    >
                      Type of cap *
                    </label>
                    <Select
                      id="pm-ds-cap-type"
                      value={form.drySyrupCapSpec.typeOfCap}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          drySyrupCapSpec: {
                            ...prev.drySyrupCapSpec,
                            typeOfCap: e.target.value as CapType | '',
                          },
                        }))
                      }
                    >
                      <option value="">Select...</option>
                      <option value="Plastic">Plastic</option>
                      <option value="ROPP">ROPP</option>
                    </Select>
                  </div>

                  {form.drySyrupCapSpec.typeOfCap === 'Plastic' && (
                    <>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="pm-ds-cap-print"
                          className="block text-xs font-semibold text-ink"
                        >
                          Plain or printed *
                        </label>
                        <Select
                          id="pm-ds-cap-print"
                          value={form.drySyrupCapSpec.plainOrPrinted}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              drySyrupCapSpec: {
                                ...prev.drySyrupCapSpec,
                                plainOrPrinted: e.target.value as CapPrintMode | '',
                              },
                            }))
                          }
                        >
                          <option value="">Select...</option>
                          <option value="Plain">Plain</option>
                          <option value="Printed">Printed</option>
                        </Select>
                      </div>

                      {form.drySyrupCapSpec.plainOrPrinted === 'Printed' && (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="pm-ds-cap-remark"
                            className="block text-xs font-semibold text-ink"
                          >
                            Remark for printed *
                          </label>
                          <Input
                            id="pm-ds-cap-remark"
                            value={form.drySyrupCapSpec.printedRemark}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                drySyrupCapSpec: {
                                  ...prev.drySyrupCapSpec,
                                  printedRemark: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label
                          htmlFor="pm-ds-cap-diam"
                          className="block text-xs font-semibold text-ink"
                        >
                          Diameter of cap *
                        </label>
                        <Select
                          id="pm-ds-cap-diam"
                          value={form.drySyrupCapSpec.diameterOfCap}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              drySyrupCapSpec: {
                                ...prev.drySyrupCapSpec,
                                diameterOfCap: e.target.value as CapDiameter | '',
                              },
                            }))
                          }
                        >
                          <option value="">Select...</option>
                          <option value="25">25</option>
                          <option value="28">28</option>
                          <option value="Other">Other</option>
                        </Select>
                      </div>

                      {form.drySyrupCapSpec.diameterOfCap === 'Other' && (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="pm-ds-cap-custom-diam"
                            className="block text-xs font-semibold text-ink"
                          >
                            Custom diameter *
                          </label>
                          <Input
                            id="pm-ds-cap-custom-diam"
                            value={form.drySyrupCapSpec.customDiameter}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                drySyrupCapSpec: {
                                  ...prev.drySyrupCapSpec,
                                  customDiameter: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {form.productType === 'Liquid' && (
              <>
                <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-subtle/40 p-4">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                    Ceiling Cap Specification
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pm-liq-seal-cap"
                        className="block text-xs font-semibold text-ink"
                      >
                        Type of cap *
                      </label>
                      <Select
                        id="pm-liq-seal-cap"
                        value={form.sealingCapSpec.typeOfCap}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            sealingCapSpec: {
                              ...prev.sealingCapSpec,
                              typeOfCap: e.target.value as CapType | '',
                            },
                          }))
                        }
                      >
                        <option value="">Select...</option>
                        <option value="Plastic">Plastic</option>
                        <option value="ROPP">ROPP</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pm-liq-seal-remark"
                        className="block text-xs font-semibold text-ink"
                      >
                        Remark
                      </label>
                      <Input
                        id="pm-liq-seal-remark"
                        value={form.sealingCapSpec.remark}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            sealingCapSpec: { ...prev.sealingCapSpec, remark: e.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-subtle/40 p-4">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                    Measuring Cap
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pm-liq-mcap-color"
                        className="block text-xs font-semibold text-ink"
                      >
                        Measuring cap color *
                      </label>
                      <Input
                        id="pm-liq-mcap-color"
                        value={form.measuringCapSpec.measuringCapColor}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            measuringCapSpec: {
                              ...prev.measuringCapSpec,
                              measuringCapColor: e.target.value,
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pm-liq-mcap-diam"
                        className="block text-xs font-semibold text-ink"
                      >
                        Diameter of measuring cap *
                      </label>
                      <Select
                        id="pm-liq-mcap-diam"
                        value={form.measuringCapSpec.diameterOfMeasuringCap}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            measuringCapSpec: {
                              ...prev.measuringCapSpec,
                              diameterOfMeasuringCap: e.target.value as CapDiameter | '',
                            },
                          }))
                        }
                      >
                        <option value="">Select...</option>
                        <option value="25">25</option>
                        <option value="28">28</option>
                        <option value="Other">Other</option>
                      </Select>
                    </div>
                    {form.measuringCapSpec.diameterOfMeasuringCap === 'Other' && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="pm-liq-mcap-custom"
                          className="block text-xs font-semibold text-ink"
                        >
                          Custom measuring cap diameter *
                        </label>
                        <Input
                          id="pm-liq-mcap-custom"
                          value={form.measuringCapSpec.customDiameter}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              measuringCapSpec: {
                                ...prev.measuringCapSpec,
                                customDiameter: e.target.value,
                              },
                            }))
                          }
                        />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="pm-liq-mcap-remark"
                        className="block text-xs font-semibold text-ink"
                      >
                        Remark
                      </label>
                      <Input
                        id="pm-liq-mcap-remark"
                        value={form.measuringCapSpec.remark}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            measuringCapSpec: { ...prev.measuringCapSpec, remark: e.target.value },
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {form.productType === 'External' && form.externalProperty === 'Lotion' && (
              <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-subtle/40 p-4">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
                  Cap Specification
                </h3>
                <div className="space-y-1.5">
                  <label htmlFor="pm-lotion-cap" className="block text-xs font-semibold text-ink">
                    Type of cap *
                  </label>
                  <Select
                    id="pm-lotion-cap"
                    value={form.lotionCapSpec.typeOfCap}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        lotionCapSpec: { typeOfCap: e.target.value as CapType | '' },
                      }))
                    }
                  >
                    <option value="">Select...</option>
                    <option value="Plastic">Plastic</option>
                    <option value="ROPP">ROPP</option>
                  </Select>
                </div>
              </div>
            )}

            {(form.productType === 'Dry Syrup' ||
              form.productType === 'Liquid' ||
              (form.productType === 'External' && form.externalProperty === 'Lotion')) && (
              <LabelSpecFields
                value={form.labelSpec}
                onChange={(labelSpec) => setForm((prev) => ({ ...prev, labelSpec }))}
                showWfi={form.productType === 'Dry Syrup'}
                fieldErrors={fieldErrors}
              />
            )}

            <SearchableLookupField
              id="pm-mfg-lookup"
              label="Manufactured by *"
              placeholder="Search manufactured by"
              items={manufacturerLookupItems}
              selectedId={form.manufacturerId}
              onSelect={(nextId) => setForm((prev) => ({ ...prev, manufacturerId: nextId }))}
              error={fieldErrors.manufacturerId}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <YesNoRadioGroup
                  label="Licence no. *"
                  name="pm-licence-no"
                  value={form.hasLicenceNo}
                  onChange={(hasLicenceNo) => setForm((prev) => ({ ...prev, hasLicenceNo }))}
                />
                {form.hasLicenceNo && (
                  <Input
                    readOnly
                    aria-label="Licence no. value"
                    value={selectedManufacturer?.licenceNo ?? ''}
                    placeholder="Select manufacturer to populate licence no."
                    className="bg-surface-subtle font-mono text-xs text-ink-muted"
                  />
                )}
              </div>

              <div className="space-y-2">
                <YesNoRadioGroup
                  label="Neutral code *"
                  name="pm-neutral-code"
                  value={form.hasNeutralCode}
                  onChange={(hasNeutralCode) => setForm((prev) => ({ ...prev, hasNeutralCode }))}
                />
                {form.hasNeutralCode && (
                  <Input
                    readOnly
                    aria-label="Neutral code value"
                    value={selectedManufacturer?.neutralCode ?? ''}
                    placeholder="Select manufacturer to populate neutral code"
                    className="bg-surface-subtle font-mono text-xs text-ink-muted"
                  />
                )}
              </div>
            </div>
          </section>

          {/* MARKET & PRICING */}
          <section className="space-y-4">
            <h2 className="border-b border-border-subtle pb-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
              Market &amp; Pricing
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="pm-market" className="block text-xs font-semibold text-ink">
                  Market *
                </label>
                <Select
                  id="pm-market"
                  value={form.market}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, market: e.target.value as MarketType | '' }))
                  }
                  className={cn(fieldErrors.market && 'border-danger-border')}
                >
                  <option value="">Select...</option>
                  <option value="Domestic">Domestic</option>
                  <option value="Export">Export</option>
                </Select>
                {fieldErrors.market && <p className="text-xs text-danger">{fieldErrors.market}</p>}
              </div>

              {form.market === 'Domestic' && (
                <div className="space-y-1.5">
                  <label htmlFor="pm-mrp" className="block text-xs font-semibold text-ink">
                    MRP *
                  </label>
                  <Input
                    id="pm-mrp"
                    value={form.mrp}
                    onChange={(e) => setForm((prev) => ({ ...prev, mrp: e.target.value }))}
                    placeholder="e.g. 145.00"
                    className={cn(fieldErrors.mrp && 'border-danger-border')}
                  />
                  {fieldErrors.mrp && <p className="text-xs text-danger">{fieldErrors.mrp}</p>}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="pm-shelf-life" className="block text-xs font-semibold text-ink">
                  Shelf life *
                </label>
                <Select
                  id="pm-shelf-life"
                  value={form.shelfLifeMonths === '' ? '' : String(form.shelfLifeMonths)}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      shelfLifeMonths: e.target.value
                        ? (Number(e.target.value) as ShelfLifeMonths)
                        : '',
                    }))
                  }
                  className={cn(fieldErrors.shelfLifeMonths && 'border-danger-border')}
                >
                  <option value="">Select...</option>
                  {SHELF_LIFE_MONTHS_OPTIONS.map((months) => (
                    <option key={months} value={months}>
                      {months} months
                    </option>
                  ))}
                </Select>
                {fieldErrors.shelfLifeMonths && (
                  <p className="text-xs text-danger">{fieldErrors.shelfLifeMonths}</p>
                )}
              </div>
            </div>
          </section>

          {/* PACKAGING OPTIONS */}
          <section className="space-y-4">
            <h2 className="border-b border-border-subtle pb-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
              Packaging Options
            </h2>

            <YesNoRadioGroup
              label="Mono box *"
              name="pm-mono-box"
              value={form.monoBox}
              onChange={(monoBox) => setForm((prev) => ({ ...prev, monoBox }))}
            />
            {form.productType === 'Capsule' && form.monoBox && (
              <div className="space-y-1.5">
                <label htmlFor="pm-mono-box-qty" className="block text-xs font-semibold text-ink">
                  Number of capsules *
                </label>
                <Input
                  id="pm-mono-box-qty"
                  type="number"
                  min={1}
                  value={form.monoBoxQty}
                  onChange={(e) => setForm((prev) => ({ ...prev, monoBoxQty: e.target.value }))}
                  className={cn(
                    fieldErrors['packagingOptions.monoBoxQty'] && 'border-danger-border',
                  )}
                />
                {fieldErrors['packagingOptions.monoBoxQty'] && (
                  <p className="text-xs text-danger">
                    {fieldErrors['packagingOptions.monoBoxQty']}
                  </p>
                )}
              </div>
            )}

            <YesNoRadioGroup
              label="Mother box *"
              name="pm-mother-box"
              value={form.hasMotherBox}
              onChange={(hasMotherBox) => setForm((prev) => ({ ...prev, hasMotherBox }))}
            />
            {form.hasMotherBox && (
              <div className="space-y-1.5">
                <label htmlFor="pm-mother-nos" className="block text-xs font-semibold text-ink">
                  {form.monoBox
                    ? 'No. of mono box in one motherbox *'
                    : 'No. of nos in one mother box *'}
                </label>
                <Input
                  id="pm-mother-nos"
                  type="number"
                  min={1}
                  value={form.motherBoxNos}
                  onChange={(e) => setForm((prev) => ({ ...prev, motherBoxNos: e.target.value }))}
                  className={cn(
                    fieldErrors['packagingOptions.motherBoxNos'] && 'border-danger-border',
                  )}
                />
              </div>
            )}

            <YesNoRadioGroup
              label="Shrink *"
              name="pm-shrink"
              value={form.hasShrink}
              onChange={(hasShrink) => setForm((prev) => ({ ...prev, hasShrink }))}
            />
            {form.hasShrink && (
              <div className="space-y-1.5">
                <label htmlFor="pm-shrink-nos" className="block text-xs font-semibold text-ink">
                  No. of nos in one shrink *
                </label>
                <Input
                  id="pm-shrink-nos"
                  type="number"
                  min={1}
                  value={form.shrinkNos}
                  onChange={(e) => setForm((prev) => ({ ...prev, shrinkNos: e.target.value }))}
                  className={cn(
                    fieldErrors['packagingOptions.shrinkNos'] && 'border-danger-border',
                  )}
                />
              </div>
            )}

            <YesNoRadioGroup
              label="Insert *"
              name="pm-insert"
              value={form.insert}
              onChange={(insert) => setForm((prev) => ({ ...prev, insert }))}
            />

            <YesNoRadioGroup
              label="Color *"
              name="pm-color-toggle"
              value={form.hasColor}
              onChange={(hasColor) => setForm((prev) => ({ ...prev, hasColor }))}
            />
            {form.hasColor && (
              <div className="space-y-1.5">
                <label htmlFor="pm-color-name" className="block text-xs font-semibold text-ink">
                  Color name *
                </label>
                <Input
                  id="pm-color-name"
                  value={form.colorName}
                  onChange={(e) => setForm((prev) => ({ ...prev, colorName: e.target.value }))}
                  className={cn(
                    fieldErrors['packagingOptions.colorName'] && 'border-danger-border',
                  )}
                />
              </div>
            )}

            <YesNoRadioGroup
              label="Flavour *"
              name="pm-flavour-toggle"
              value={form.hasFlavour}
              onChange={(hasFlavour) => setForm((prev) => ({ ...prev, hasFlavour }))}
            />
            {form.hasFlavour && (
              <div className="space-y-1.5">
                <label htmlFor="pm-flavour-name" className="block text-xs font-semibold text-ink">
                  Flavour name *
                </label>
                <Input
                  id="pm-flavour-name"
                  value={form.flavourName}
                  onChange={(e) => setForm((prev) => ({ ...prev, flavourName: e.target.value }))}
                  className={cn(
                    fieldErrors['packagingOptions.flavourName'] && 'border-danger-border',
                  )}
                />
              </div>
            )}

            <YesNoRadioGroup
              label="Batch no. *"
              name="pm-batch-toggle"
              value={form.hasBatchNo}
              onChange={(hasBatchNo) => setForm((prev) => ({ ...prev, hasBatchNo }))}
            />
            {form.hasBatchNo && (
              <div className="space-y-3">
                {form.batches.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-surface-subtle/50 p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="space-y-1.5 sm:col-span-4">
                      <label
                        htmlFor={`pm-batch-no-${idx}`}
                        className="block text-xs font-semibold text-ink"
                      >
                        Batch no. {idx + 1} *
                      </label>
                      <Input
                        id={`pm-batch-no-${idx}`}
                        value={row.batchNo}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            batches: prev.batches.map((item, i) =>
                              i === idx ? { ...item, batchNo: e.target.value } : item,
                            ),
                          }))
                        }
                        className={cn(
                          fieldErrors[`packagingOptions.batches.${idx}.batchNo`] &&
                            'border-danger-border',
                        )}
                      />
                      {fieldErrors[`packagingOptions.batches.${idx}.batchNo`] && (
                        <p className="text-xs text-danger">
                          {fieldErrors[`packagingOptions.batches.${idx}.batchNo`]}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5 sm:col-span-3">
                      <label
                        htmlFor={`pm-mfg-date-${idx}`}
                        className="block text-xs font-semibold text-ink"
                      >
                        Mfg date {idx + 1} (MM/YYYY) *
                      </label>
                      <Input
                        id={`pm-mfg-date-${idx}`}
                        value={row.mfgDate}
                        placeholder="MM/YYYY"
                        maxLength={7}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            batches: prev.batches.map((item, i) =>
                              i === idx ? { ...item, mfgDate: e.target.value } : item,
                            ),
                          }))
                        }
                        className={cn(
                          fieldErrors[`packagingOptions.batches.${idx}.mfgDate`] &&
                            'border-danger-border',
                        )}
                      />
                      {fieldErrors[`packagingOptions.batches.${idx}.mfgDate`] && (
                        <p className="text-xs text-danger">
                          {fieldErrors[`packagingOptions.batches.${idx}.mfgDate`]}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5 sm:col-span-4">
                      <label
                        htmlFor={`pm-exp-date-${idx}`}
                        className="block text-xs font-semibold text-ink"
                      >
                        Exp date {idx + 1} (MM/YYYY) *
                      </label>
                      <Input
                        id={`pm-exp-date-${idx}`}
                        value={row.expDate}
                        placeholder="MM/YYYY"
                        maxLength={7}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            batches: prev.batches.map((item, i) =>
                              i === idx ? { ...item, expDate: e.target.value } : item,
                            ),
                          }))
                        }
                        className={cn(
                          fieldErrors[`packagingOptions.batches.${idx}.expDate`] &&
                            'border-danger-border',
                        )}
                      />
                      {fieldErrors[`packagingOptions.batches.${idx}.expDate`] && (
                        <p className="text-xs text-danger">
                          {fieldErrors[`packagingOptions.batches.${idx}.expDate`]}
                        </p>
                      )}
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      {form.batches.length > 1 && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          aria-label={`Remove batch ${idx + 1}`}
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              batches: prev.batches.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      batches: [...prev.batches, { batchNo: '', mfgDate: '', expDate: '' }],
                    }))
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add batch
                </Button>
              </div>
            )}
          </section>

          {submitError && (
            <div
              data-testid="submit-error-footer"
              className="rounded-xl border border-danger-border bg-danger-soft px-4 py-2.5 text-xs font-medium text-danger"
            >
              {submitError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle pt-4">
            <Link
              to="/product-master"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border-subtle bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle"
            >
              Cancel
            </Link>
            <Button type="submit" disabled={isSubmitting}>
              {isEdit ? 'Save Changes' : 'Create Brand'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
