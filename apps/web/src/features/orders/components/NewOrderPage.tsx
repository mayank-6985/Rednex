import {
  CreateSalesOrderInputSchema,
  type OrderBrandSnapshot,
  type OrderProcessStepDto,
  PERMISSIONS,
  PLANT_PRODUCT_TYPES,
  type Plant,
  type ProductBrandDto,
  type ProductType,
  SHELF_LIFE_MONTHS_OPTIONS,
  type ShelfLifeMonths,
  buildDefaultOrderProcessFlow,
  calculateRequiredFoils,
  isBoxStripProductType,
} from '@sanolet/contracts';
import { ArrowLeft, Search, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { useProducts } from '@/features/products/hooks/useProducts';
import { useStages } from '@/features/workflow/hooks/useStages';
import { Button } from '@/shared/components/ui/Button';
import { Card, Input, Select, Skeleton } from '@/shared/components/ui/primitives';
import { mapErrorMessage } from '@/shared/lib/utils';
import { useCreateOrder, useNextOrderNumber } from '../hooks/useOrders';
import { BrandSnapshotGrid } from './BrandSnapshotGrid';
import { OrderProcessFlowBuilder } from './OrderProcessFlowBuilder';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatBrandLabel(product: ProductBrandDto): string {
  return product.brandName ? `${product.brandName} (${product.genericName})` : product.genericName;
}

function toSnapshotPreview(product: ProductBrandDto): OrderBrandSnapshot {
  return {
    productId: product.id,
    plant: product.plant,
    productType: product.productType,
    brandName: product.brandName,
    genericName: product.genericName,
    packageStyle: product.packageStyle,
    packingMaster: product.packingMaster,
    tabletShapeMaster: product.tabletShapeMaster,
    capsuleSize: product.capsuleSize,
    capsuleColor: product.capsuleColor,
    capsuleRemark: product.capsuleRemark,
    bottleSpec: product.bottleSpec,
    drySyrupCapSpec: product.drySyrupCapSpec,
    sealingCapSpec: product.sealingCapSpec,
    measuringCapSpec: product.measuringCapSpec,
    lotionCapSpec: product.lotionCapSpec,
    labelSpec: product.labelSpec,
    externalSpec: product.externalSpec,
    manufacturer: product.manufacturer,
    hasLicenceNo: product.hasLicenceNo,
    hasNeutralCode: product.hasNeutralCode,
    market: product.market,
    mrp: product.mrp,
    shelfLifeMonths: product.shelfLifeMonths,
    packagingOptions: product.packagingOptions,
  };
}

export function NewOrderPage() {
  const { user, isLoading: authLoading } = useAuth();
  const canCreate = usePermission(PERMISSIONS.ORDERS_CREATE);
  const canViewRates = usePermission(PERMISSIONS.ORDERS_RATE_READ);
  const navigate = useNavigate();

  const plantLocked = Boolean(user && user.plantScope !== 'All');
  const [plant, setPlant] = useState<Plant | ''>(() =>
    plantLocked && user ? (user.plantScope as Plant) : '',
  );
  const [productType, setProductType] = useState<ProductType | ''>('');
  const [orderDate, setOrderDate] = useState(todayIso);
  const [partyName, setPartyName] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [brandSearch, setBrandSearch] = useState('');
  const [brandOpen, setBrandOpen] = useState(false);
  const [qtyBox, setQtyBox] = useState('');
  const [qtyStrip, setQtyStrip] = useState('');
  const [qtyNos, setQtyNos] = useState('');
  const [shelfLifeMonths, setShelfLifeMonths] = useState<ShelfLifeMonths>(24);
  const [rate, setRate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const { stages: catalogStages, isSuccess: stagesSuccess } = useStages(!authLoading && canCreate);
  const [processFlow, setProcessFlow] = useState<OrderProcessStepDto[]>([]);
  const [flowInitialized, setFlowInitialized] = useState(false);

  useEffect(() => {
    if (!flowInitialized && stagesSuccess) {
      setProcessFlow(buildDefaultOrderProcessFlow(catalogStages));
      setFlowInitialized(true);
    }
  }, [catalogStages, flowInitialized, stagesSuccess]);

  const handleResetFlow = useCallback(() => {
    setProcessFlow(buildDefaultOrderProcessFlow(catalogStages));
  }, [catalogStages]);

  const allowedProductTypes = useMemo(() => (plant ? PLANT_PRODUCT_TYPES[plant] : []), [plant]);

  const nextNumberQuery = useMemo(
    () => (plant && productType ? { plant, productType, orderDate } : null),
    [plant, productType, orderDate],
  );
  const nextNumberState = useNextOrderNumber(nextNumberQuery, !authLoading && canCreate);

  const productsQuery = useProducts(
    {
      page: 1,
      limit: 50,
      plant: plant || 'All',
      productType: productType || undefined,
      status: 'active',
    },
    !authLoading && canCreate && Boolean(plant) && Boolean(productType),
  );

  const availableBrands = useMemo(
    () => productsQuery.data?.items ?? [],
    [productsQuery.data?.items],
  );

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return availableBrands;
    return availableBrands.filter((p) => formatBrandLabel(p).toLowerCase().includes(q));
  }, [availableBrands, brandSearch]);

  const selectedBrand = useMemo(
    () => availableBrands.find((p) => p.id === selectedProductId) ?? null,
    [availableBrands, selectedProductId],
  );

  const showBoxStrip = isBoxStripProductType(productType || null);

  const foilEstimate = useMemo(() => {
    if (!showBoxStrip || !selectedBrand) return { printedFoilKg: null, baseFoilKg: null };
    const nos = Number(qtyNos);
    return calculateRequiredFoils(Number.isFinite(nos) ? nos : null, selectedBrand.packingMaster);
  }, [showBoxStrip, selectedBrand, qtyNos]);

  const createMutation = useCreateOrder();

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setBrandOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handlePlantChange = useCallback((nextPlant: Plant | '') => {
    setPlant(nextPlant);
    setProductType('');
    setSelectedProductId('');
    setBrandSearch('');
    setQtyBox('');
    setQtyStrip('');
    setQtyNos('');
    setFieldErrors({});
  }, []);

  const handleProductTypeChange = useCallback((nextType: ProductType | '') => {
    setProductType(nextType);
    setSelectedProductId('');
    setBrandSearch('');
    setQtyBox('');
    setQtyStrip('');
    setQtyNos('');
    setFieldErrors({});
  }, []);

  const handleSelectBrand = useCallback((product: ProductBrandDto) => {
    setSelectedProductId(product.id);
    setBrandSearch(formatBrandLabel(product));
    setShelfLifeMonths(product.shelfLifeMonths);
    setBrandOpen(false);
    setFieldErrors((prev) => ({ ...prev, productId: '' }));
  }, []);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMessage(null);
      setFieldErrors({});

      const rawPayload = {
        plant,
        productType,
        orderDate,
        partyName,
        productId: selectedProductId,
        qtyBox: showBoxStrip && qtyBox.trim() !== '' ? Number(qtyBox) : undefined,
        qtyStrip: showBoxStrip && qtyStrip.trim() !== '' ? Number(qtyStrip) : undefined,
        qtyNos: qtyNos.trim() !== '' ? Number(qtyNos) : 0,
        shelfLifeMonths,
        rate: canViewRates && rate.trim() !== '' ? Number(rate) : undefined,
        remarks: remarks.trim() || undefined,
        processFlow: flowInitialized
          ? processFlow.map((step) => ({
              stageKey: step.stageKey,
              isParallel: step.isParallel,
              parallelGroupId: step.parallelGroupId,
              targetDays: step.isTerminal ? null : step.targetDays,
            }))
          : undefined,
      };

      const parsed = CreateSalesOrderInputSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const nextErrors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path.join('.') || 'form';
          if (!nextErrors[key]) nextErrors[key] = issue.message;
        }
        setFieldErrors(nextErrors);
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Please review the order details.');
        return;
      }

      createMutation.mutate(parsed.data, {
        onSuccess: (created) => {
          void navigate(`/orders/${created.id}`);
        },
        onError: (err) => {
          setErrorMessage(mapErrorMessage(err));
        },
      });
    },
    [
      plant,
      productType,
      orderDate,
      partyName,
      selectedProductId,
      showBoxStrip,
      qtyBox,
      qtyStrip,
      qtyNos,
      shelfLifeMonths,
      canViewRates,
      rate,
      remarks,
      flowInitialized,
      processFlow,
      createMutation,
      navigate,
    ],
  );

  if (authLoading) {
    return <Skeleton className="h-96 w-full rounded-2xl" />;
  }

  if (!canCreate) {
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Only users with order creation access can create new sales orders.
        </p>
      </Card>
    );
  }

  const brandReady = Boolean(plant && productType);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to sales orders
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">New Sales Order</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Select plant and product type, then a brand to view its catalog details and complete the
          order.
        </p>
      </div>

      <Card className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
            >
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="order-plant" className="mb-1.5 block text-xs font-semibold text-ink">
                Select plant <span className="text-danger">*</span>
              </label>
              <Select
                id="order-plant"
                value={plant}
                disabled={plantLocked}
                onChange={(e) => handlePlantChange(e.target.value as Plant | '')}
              >
                <option value="">Select...</option>
                <option value="Beta">Beta</option>
                <option value="General">General</option>
              </Select>
              {fieldErrors.plant && <p className="mt-1 text-xs text-danger">{fieldErrors.plant}</p>}
            </div>

            <div>
              <label
                htmlFor="order-product-type"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Product type <span className="text-danger">*</span>
              </label>
              <Select
                id="order-product-type"
                value={productType}
                disabled={!plant}
                onChange={(e) => handleProductTypeChange(e.target.value as ProductType | '')}
              >
                <option value="">Select...</option>
                {allowedProductTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
              {fieldErrors.productType && (
                <p className="mt-1 text-xs text-danger">{fieldErrors.productType}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="order-no-preview"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Order No
              </label>
              <Input
                id="order-no-preview"
                readOnly
                value={
                  nextNumberQuery ? (nextNumberState.data?.nextOrderNo ?? 'Generating...') : ''
                }
                placeholder="Select plant and product type"
                className="bg-surface-subtle font-mono text-ink-muted"
              />
            </div>

            <div>
              <label htmlFor="order-date" className="mb-1.5 block text-xs font-semibold text-ink">
                Order Date <span className="text-danger">*</span>
              </label>
              <Input
                id="order-date"
                type="date"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
              />
              {fieldErrors.orderDate && (
                <p className="mt-1 text-xs text-danger">{fieldErrors.orderDate}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="order-party-name"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Party Name <span className="text-danger">*</span>
              </label>
              <Input
                id="order-party-name"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Enter party name"
              />
              {fieldErrors.partyName && (
                <p className="mt-1 text-xs text-danger">{fieldErrors.partyName}</p>
              )}
            </div>

            <div ref={dropdownRef} className="relative">
              <label
                htmlFor="order-brand-search"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Brand Name <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                  aria-hidden="true"
                />
                <Input
                  id="order-brand-search"
                  disabled={!brandReady}
                  value={brandSearch}
                  placeholder={
                    brandReady ? 'Search brand name' : 'Select plant and product type first'
                  }
                  onFocus={() => brandReady && setBrandOpen(true)}
                  onChange={(e) => {
                    setBrandSearch(e.target.value);
                    setSelectedProductId('');
                    setBrandOpen(true);
                  }}
                  role="combobox"
                  aria-expanded={brandOpen && brandReady}
                  aria-controls="order-brand-listbox"
                  aria-autocomplete="list"
                  className="pl-9"
                />
              </div>
              {brandOpen && brandReady && (
                <div
                  id="order-brand-listbox"
                  role="listbox"
                  aria-label="Matching brands"
                  className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-border-subtle bg-surface p-1 shadow-lg"
                >
                  {productsQuery.isLoading ? (
                    <p className="px-3 py-2 text-xs text-ink-subtle">Loading brands...</p>
                  ) : filteredBrands.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-ink-subtle">
                      No active brands found for {plant} / {productType}.
                    </p>
                  ) : (
                    filteredBrands.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        role="option"
                        aria-selected={product.id === selectedProductId}
                        onClick={() => handleSelectBrand(product)}
                        className="flex min-h-[44px] w-full flex-col items-start rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-primary-soft hover:text-primary cursor-pointer"
                      >
                        <span className="font-medium text-ink">
                          {product.brandName || product.genericName}
                        </span>
                        <span className="text-xs text-ink-subtle">
                          {product.genericName} — {product.packageStyle}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
              {fieldErrors.productId && (
                <p className="mt-1 text-xs text-danger">
                  Please select a brand from Product Master.
                </p>
              )}
            </div>

            {showBoxStrip ? (
              <>
                <div>
                  <label
                    htmlFor="order-qty-box"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    Quantity of box <span className="text-danger">*</span>
                  </label>
                  <Input
                    id="order-qty-box"
                    type="number"
                    min={1}
                    disabled={!selectedBrand}
                    placeholder={selectedBrand ? 'Enter box quantity' : 'Select a brand first'}
                    value={qtyBox}
                    onChange={(e) => setQtyBox(e.target.value)}
                    className="font-mono font-tabular"
                  />
                  {fieldErrors.qtyBox && (
                    <p className="mt-1 text-xs text-danger">{fieldErrors.qtyBox}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="order-qty-strip"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    Quantity of strip <span className="text-danger">*</span>
                  </label>
                  <Input
                    id="order-qty-strip"
                    type="number"
                    min={1}
                    disabled={!selectedBrand}
                    placeholder={selectedBrand ? 'Enter strip quantity' : 'Select a brand first'}
                    value={qtyStrip}
                    onChange={(e) => setQtyStrip(e.target.value)}
                    className="font-mono font-tabular"
                  />
                  {fieldErrors.qtyStrip && (
                    <p className="mt-1 text-xs text-danger">{fieldErrors.qtyStrip}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="order-qty-nos"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    Quantity of nos <span className="text-danger">*</span>
                  </label>
                  <Input
                    id="order-qty-nos"
                    type="number"
                    min={1}
                    disabled={!selectedBrand}
                    placeholder={selectedBrand ? 'Enter total nos' : 'Select a brand first'}
                    value={qtyNos}
                    onChange={(e) => setQtyNos(e.target.value)}
                    className="font-mono font-tabular"
                  />
                  {fieldErrors.qtyNos && (
                    <p className="mt-1 text-xs text-danger">{fieldErrors.qtyNos}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="order-printed-foil"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    Required Printed foil (KG)
                  </label>
                  <Input
                    id="order-printed-foil"
                    readOnly
                    value={
                      foilEstimate.printedFoilKg !== null ? String(foilEstimate.printedFoilKg) : ''
                    }
                    placeholder="Auto-calculated"
                    className="bg-surface-subtle font-mono text-ink-muted font-tabular"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-base-foil"
                    className="mb-1.5 block text-xs font-semibold text-ink"
                  >
                    Required Base foil (KG)
                  </label>
                  <Input
                    id="order-base-foil"
                    readOnly
                    value={foilEstimate.baseFoilKg !== null ? String(foilEstimate.baseFoilKg) : ''}
                    placeholder="Auto-calculated"
                    className="bg-surface-subtle font-mono text-ink-muted font-tabular"
                  />
                </div>
              </>
            ) : (
              <div>
                <label
                  htmlFor="order-qty-nos"
                  className="mb-1.5 block text-xs font-semibold text-ink"
                >
                  Quantity of nos <span className="text-danger">*</span>
                </label>
                <Input
                  id="order-qty-nos"
                  type="number"
                  min={1}
                  disabled={!selectedBrand}
                  placeholder={selectedBrand ? 'Enter total nos' : 'Select a brand first'}
                  value={qtyNos}
                  onChange={(e) => setQtyNos(e.target.value)}
                  className="font-mono font-tabular"
                />
                {fieldErrors.qtyNos && (
                  <p className="mt-1 text-xs text-danger">{fieldErrors.qtyNos}</p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="order-shelf-life"
                className="mb-1.5 block text-xs font-semibold text-ink"
              >
                Shelf Life <span className="text-danger">*</span>
              </label>
              <Select
                id="order-shelf-life"
                value={String(shelfLifeMonths)}
                onChange={(e) => setShelfLifeMonths(Number(e.target.value) as ShelfLifeMonths)}
              >
                {SHELF_LIFE_MONTHS_OPTIONS.map((months) => (
                  <option key={months} value={String(months)}>
                    {months} months
                  </option>
                ))}
              </Select>
            </div>

            {canViewRates && (
              <div>
                <label htmlFor="order-rate" className="mb-1.5 block text-xs font-semibold text-ink">
                  Rate (Admin only)
                </label>
                <Input
                  id="order-rate"
                  type="number"
                  min={0}
                  step="0.01"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  placeholder="Enter unit rate"
                  className="font-mono font-tabular"
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="order-remarks" className="mb-1.5 block text-xs font-semibold text-ink">
              Remarks
            </label>
            <textarea
              id="order-remarks"
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional order notes or instructions"
              className="w-full rounded-xl border border-border-subtle bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-primary-accent focus:outline-none focus:ring-2 focus:ring-primary-border/60"
            />
          </div>

          {selectedBrand && <BrandSnapshotGrid snapshot={toSnapshotPreview(selectedBrand)} />}

          {flowInitialized && (
            <OrderProcessFlowBuilder
              value={processFlow}
              catalogStages={catalogStages}
              onChange={setProcessFlow}
              onResetDefault={handleResetFlow}
              disabled={createMutation.isPending}
              title="Order Process Flow"
              description="Pre-filled from Process Builder. Remove unnecessary steps, reorder sequences, pair parallel stages, or set order-specific SLA days."
            />
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create Order'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void navigate('/orders')}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
