import {
  type MarketType,
  PERMISSIONS,
  type PlantFilter,
  PlantFilterSchema,
  type ProductBrandDto,
  type ProductStatus,
  type ProductType,
} from '@sanolet/contracts';
import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { AlertCircle, Boxes, Eye, Pencil, Plus, Power, Search, ShieldAlert } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth, usePermission } from '@/features/auth/hooks/useAuth';
import { Button } from '@/shared/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/Dialog';
import { Badge, Card, Input, Select, Skeleton } from '@/shared/components/ui/primitives';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { BADGE_TONE_STYLES, cn, mapErrorMessage } from '@/shared/lib/utils';
import { useProducts, useUpdateProductStatus } from '../hooks/useProducts';
import { PackingSummaryCard, TabletShapeSummaryCard } from './ProductSpecSubSections';

function displayTitle(product: ProductBrandDto): string {
  return product.brandName ?? product.genericName;
}

const ProductRow = memo(function ProductRow({
  product,
  canManage,
  onView,
  onToggleStatus,
  isUpdating,
}: {
  product: ProductBrandDto;
  canManage: boolean;
  onView: (product: ProductBrandDto) => void;
  onToggleStatus: (product: ProductBrandDto) => void;
  isUpdating: boolean;
}) {
  const title = displayTitle(product);

  return (
    <tr className="flex flex-col gap-2.5 border-b border-border-subtle p-4 last:border-b-0 md:table-row md:p-0 hover:bg-surface-subtle/60 transition-colors">
      <td className="flex items-start justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Brand / Generic
        </span>
        <div className="min-w-0 text-right md:text-left">
          <p className="text-sm font-semibold text-ink">{title}</p>
          <p className="text-xs text-ink-muted">
            {product.brandName ? `${product.genericName} · ` : ''}
            {product.packageStyle}
          </p>
        </div>
      </td>
      <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Plant &amp; Type
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge className={BADGE_TONE_STYLES.info}>{product.plant}</Badge>
          <Badge className={BADGE_TONE_STYLES.neutral}>{product.productType}</Badge>
        </div>
      </td>
      <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Market
        </span>
        <span className="text-xs font-medium text-ink">
          {product.market} &middot; {product.shelfLifeMonths}m
        </span>
      </td>
      <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Manufacturer
        </span>
        <span
          className="max-w-[220px] truncate text-xs text-ink-muted"
          title={product.manufacturer.name}
        >
          {product.manufacturer.licenceNo}
        </span>
      </td>
      <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle md:hidden">
          Status
        </span>
        <Badge
          className={
            product.status === 'active' ? BADGE_TONE_STYLES.success : BADGE_TONE_STYLES.neutral
          }
        >
          {product.status === 'active' ? 'Active' : 'Inactive'}
        </Badge>
      </td>
      <td className="flex flex-wrap items-center justify-end gap-1.5 md:table-cell md:px-5 md:py-3.5 md:text-right">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-label={`View specification for ${title}`}
          onClick={() => onView(product)}
          className="min-h-[44px] md:min-h-[36px]"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          View
        </Button>
        {canManage && (
          <>
            <Link
              to={`/product-master/${product.id}/edit`}
              aria-label={`Edit ${title}`}
              className="inline-flex min-h-[44px] md:min-h-[36px] items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isUpdating}
              aria-label={`${product.status === 'active' ? 'Deactivate' : 'Reactivate'} ${title}`}
              onClick={() => onToggleStatus(product)}
              className="min-h-[44px] md:min-h-[36px]"
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
              {product.status === 'active' ? 'Deactivate' : 'Reactivate'}
            </Button>
          </>
        )}
      </td>
    </tr>
  );
});

export function ProductMasterPage() {
  const { user, isLoading: authLoading } = useAuth();
  const canRead = usePermission(PERMISSIONS.PRODUCT_MASTER_READ);
  const canManage = usePermission(PERMISSIONS.PRODUCT_MASTER_MANAGE);
  const [searchParams, setSearchParams] = useSearchParams();

  const plantLocked = Boolean(user && user.plantScope !== 'All');
  const parsedPlant = PlantFilterSchema.safeParse(searchParams.get('plant') ?? 'All');
  const effectivePlant: PlantFilter = plantLocked
    ? user!.plantScope
    : parsedPlant.success
      ? parsedPlant.data
      : 'All';

  const productType = (searchParams.get('type') || undefined) as ProductType | undefined;
  const market = (searchParams.get('market') || undefined) as MarketType | undefined;
  const status = (searchParams.get('status') || undefined) as ProductStatus | undefined;

  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '');
  const debouncedSearch = useDebouncedValue(searchInput, 200);
  const trimmedSearch = debouncedSearch.trim() || undefined;

  const queryParams = useMemo(
    () => ({
      page: 1,
      limit: 20,
      plant: effectivePlant,
      productType,
      market,
      status,
      search: trimmedSearch,
    }),
    [effectivePlant, productType, market, status, trimmedSearch],
  );

  const productsQuery = useProducts(queryParams, !authLoading && (canRead || canManage));
  const statusMutation = useUpdateProductStatus();

  const [viewingProduct, setViewingProduct] = useState<ProductBrandDto | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const updateParam = useCallback(
    (key: string, value: string | undefined) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value || value === 'All') next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleToggleStatus = useCallback(
    (product: ProductBrandDto) => {
      const nextStatus: ProductStatus = product.status === 'active' ? 'inactive' : 'active';
      statusMutation.mutate(
        { id: product.id, status: nextStatus },
        {
          onSuccess: (updated) => {
            setFeedback({
              type: 'success',
              text: `${displayTitle(updated)} is now ${updated.status}.`,
            });
          },
          onError: (err) => {
            setFeedback({ type: 'error', text: mapErrorMessage(err) });
          },
        },
      );
    },
    [statusMutation],
  );

  const columns = useMemo<ColumnDef<ProductBrandDto>[]>(
    () => [
      { accessorKey: 'genericName', header: 'Brand / Generic' },
      { accessorKey: 'productType', header: 'Plant & Type' },
      { accessorKey: 'market', header: 'Market / Shelf Life' },
      { accessorKey: 'manufacturer', header: 'Manufacturer' },
      { accessorKey: 'status', header: 'Status' },
      { id: 'actions', header: 'Actions' },
    ],
    [],
  );

  const items = productsQuery.data?.items ?? [];
  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });

  if (authLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading Product Master">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!canRead && !canManage) {
    return (
      <Card role="alert" className="mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Access Restricted</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Requires <span className="font-mono text-xs">{PERMISSIONS.PRODUCT_MASTER_READ}</span> to
          view Product Master specifications.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Product Master</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Pharmaceutical brand formulations, bottle/foil specifications, and manufacturing licence
            disclosures.
          </p>
        </div>

        {canManage && (
          <Link
            to="/product-master/new"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white shadow-xs transition-all hover:bg-primary-hover active:scale-[0.985]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Brand
          </Link>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'rounded-xl border px-4 py-3 text-sm font-medium',
            feedback.type === 'error'
              ? 'border-danger-border bg-danger-soft text-danger'
              : 'border-primary-border bg-primary-soft text-primary',
          )}
        >
          {feedback.text}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border-subtle p-4 lg:flex-row lg:items-center lg:justify-between lg:p-5">
          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search brand, generic, style..."
              aria-label="Search brands"
              className="pl-9"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Select
              aria-label="Filter by plant"
              value={effectivePlant}
              disabled={plantLocked}
              onChange={(e) => updateParam('plant', e.target.value)}
              className="w-full sm:w-36"
            >
              <option value="All">All Plants</option>
              <option value="Beta">Beta</option>
              <option value="General">General</option>
            </Select>

            <Select
              aria-label="Filter by product type"
              value={productType ?? ''}
              onChange={(e) => updateParam('type', e.target.value || undefined)}
              className="w-full sm:w-36"
            >
              <option value="">All Types</option>
              <option value="Tablet">Tablet</option>
              <option value="Capsule">Capsule</option>
              <option value="Dry Syrup">Dry Syrup</option>
              <option value="Liquid">Liquid</option>
              <option value="External">External</option>
            </Select>

            <Select
              aria-label="Filter by market"
              value={market ?? ''}
              onChange={(e) => updateParam('market', e.target.value || undefined)}
              className="w-full sm:w-32"
            >
              <option value="">All Markets</option>
              <option value="Domestic">Domestic</option>
              <option value="Export">Export</option>
            </Select>

            <Select
              aria-label="Filter by status"
              value={status ?? ''}
              onChange={(e) => updateParam('status', e.target.value || undefined)}
              className="w-full sm:w-32"
            >
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>
        </div>

        {productsQuery.isLoading ? (
          <div className="space-y-3 p-5" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : productsQuery.isError ? (
          <div role="alert" className="flex items-start gap-2.5 p-6 text-danger">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="text-sm font-medium">{mapErrorMessage(productsQuery.error)}</p>
          </div>
        ) : items.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <Boxes className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-ink">No matching brands found</p>
            <p className="mt-1 text-xs text-ink-subtle">
              Adjust your plant, product type, or search query, or register a new brand.
            </p>
          </div>
        ) : (
          <table aria-label="Product Master brands" className="block w-full text-left md:table">
            <thead className="hidden border-b border-border-subtle bg-surface-subtle/70 md:table-header-group">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="block md:table-row-group">
              {table.getRowModel().rows.map((row) => (
                <ProductRow
                  key={row.id}
                  product={row.original}
                  canManage={canManage}
                  onView={setViewingProduct}
                  onToggleStatus={handleToggleStatus}
                  isUpdating={statusMutation.isPending}
                />
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Dialog
        open={Boolean(viewingProduct)}
        onOpenChange={(open) => !open && setViewingProduct(null)}
      >
        <DialogContent className="max-w-2xl">
          <DialogTitle>{viewingProduct ? displayTitle(viewingProduct) : ''}</DialogTitle>
          <DialogDescription>
            {viewingProduct
              ? `${viewingProduct.plant} Plant · ${viewingProduct.productType} · ${viewingProduct.market}${viewingProduct.mrp ? ` (MRP: ${viewingProduct.mrp})` : ''} (${viewingProduct.shelfLifeMonths} months shelf life)`
              : ''}
          </DialogDescription>

          {viewingProduct && (
            <div className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-surface-subtle/40 p-3.5 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                    Generic Name
                  </p>
                  <p className="mt-0.5 font-medium text-ink">{viewingProduct.genericName}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                    Package Style
                  </p>
                  <p className="mt-0.5 font-medium text-ink">{viewingProduct.packageStyle}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                    Manufactured By
                  </p>
                  <p className="mt-0.5 font-medium text-ink">{viewingProduct.manufacturer.name}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                    Disclosures
                  </p>
                  <p className="mt-0.5 font-mono text-ink">
                    {viewingProduct.hasLicenceNo
                      ? `Licence: ${viewingProduct.manufacturer.licenceNo}`
                      : 'Licence: No'}{' '}
                    &middot;{' '}
                    {viewingProduct.hasNeutralCode
                      ? `Neutral: ${viewingProduct.manufacturer.neutralCode}`
                      : 'Neutral: No'}
                  </p>
                </div>
              </div>

              {viewingProduct.packingMaster && (
                <PackingSummaryCard packing={viewingProduct.packingMaster} />
              )}

              {viewingProduct.tabletShapeMaster && (
                <TabletShapeSummaryCard shape={viewingProduct.tabletShapeMaster} />
              )}

              {viewingProduct.capsuleSize && (
                <div className="rounded-xl border border-border-subtle p-3.5">
                  <p className="font-semibold text-ink">
                    Capsule: {viewingProduct.capsuleSize} &middot; {viewingProduct.capsuleColor}
                  </p>
                  {viewingProduct.capsuleRemark && (
                    <p className="mt-1 text-ink-muted">{viewingProduct.capsuleRemark}</p>
                  )}
                </div>
              )}

              {viewingProduct.bottleSpec && (
                <div className="rounded-xl border border-border-subtle p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                    Bottle &amp; Label
                  </p>
                  <p className="mt-1 text-ink">
                    {viewingProduct.bottleSpec.sizeOfBottle} &middot;{' '}
                    {viewingProduct.bottleSpec.typeOfBottle} &middot;{' '}
                    {viewingProduct.bottleSpec.colorOfBottle}
                    {viewingProduct.labelSpec
                      ? ` · Label ${viewingProduct.labelSpec.lengthMm} × ${viewingProduct.labelSpec.heightMm} MM`
                      : ''}
                  </p>
                </div>
              )}

              {viewingProduct.externalSpec && (
                <div className="rounded-xl border border-border-subtle p-3.5">
                  <p className="font-semibold text-ink">
                    External: {viewingProduct.externalSpec.externalProperty}
                    {viewingProduct.externalSpec.containerType
                      ? ` (${viewingProduct.externalSpec.containerType})`
                      : ''}
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-border-subtle p-3.5 space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Packaging Options
                </p>
                <p className="text-ink">
                  Mono Box: {viewingProduct.packagingOptions.monoBox ? 'Yes' : 'No'}
                  {viewingProduct.packagingOptions.monoBox &&
                  viewingProduct.packagingOptions.monoBoxQty
                    ? ` (${viewingProduct.packagingOptions.monoBoxQty} capsules)`
                    : ''}{' '}
                  &middot; Mother Box: Box:{' '}
                  {viewingProduct.packagingOptions.hasMotherBox
                    ? `Yes (${viewingProduct.packagingOptions.motherBoxNos} nos)`
                    : 'No'}{' '}
                  &middot; Shrink:{' '}
                  {viewingProduct.packagingOptions.hasShrink
                    ? `Yes (${viewingProduct.packagingOptions.shrinkNos} nos)`
                    : 'No'}{' '}
                  &middot; Insert: {viewingProduct.packagingOptions.insert ? 'Yes' : 'No'}
                </p>
                {viewingProduct.packagingOptions.hasBatchNo &&
                  viewingProduct.packagingOptions.batches.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                        Batches
                      </p>
                      {viewingProduct.packagingOptions.batches.map((b, i) => (
                        <p key={`${b.batchNo}-${i}`} className="font-mono text-ink">
                          {b.batchNo} &mdash; Mfg {b.mfgDate} / Exp {b.expDate}
                        </p>
                      ))}
                    </div>
                  )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
