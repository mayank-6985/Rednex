import { type OrderBrandSnapshot } from '@sanolet/contracts';

interface SnapshotField {
  label: string;
  value: string;
}

function buildSnapshotFields(snapshot: OrderBrandSnapshot): SnapshotField[] {
  const pkg = snapshot.packagingOptions;
  const fields: SnapshotField[] = [
    { label: 'Brand Name', value: snapshot.brandName || '—' },
    { label: 'Generic Name', value: snapshot.genericName },
    { label: 'Plant', value: snapshot.plant },
    { label: 'Product Type', value: snapshot.productType },
    { label: 'Package Style', value: snapshot.packageStyle },
  ];

  if (snapshot.packingMaster) {
    fields.push(
      { label: 'Packing Type', value: snapshot.packingMaster.packingType },
      { label: 'Packing ID No.', value: snapshot.packingMaster.idNo },
      { label: 'Pack Size (MM)', value: snapshot.packingMaster.packSizeMm },
    );
  }
  if (snapshot.tabletShapeMaster) {
    fields.push({
      label: 'Tablet Shape & Size',
      value: `${snapshot.tabletShapeMaster.shape} (${snapshot.tabletShapeMaster.size})`,
    });
  }
  if (snapshot.capsuleSize) {
    fields.push(
      { label: 'Capsule Size', value: snapshot.capsuleSize },
      { label: 'Capsule Color', value: snapshot.capsuleColor ?? '—' },
    );
  }
  if (snapshot.bottleSpec) {
    fields.push(
      { label: 'Size of Bottle', value: snapshot.bottleSpec.sizeOfBottle },
      { label: 'Type of Bottle', value: snapshot.bottleSpec.typeOfBottle },
      { label: 'Color of Bottle', value: snapshot.bottleSpec.colorOfBottle },
      { label: 'Bottle Remark', value: snapshot.bottleSpec.bottleRemark || '—' },
    );
  }
  if (snapshot.drySyrupCapSpec) {
    fields.push(
      { label: 'Type of Cap', value: snapshot.drySyrupCapSpec.typeOfCap },
      { label: 'Cap Finish', value: snapshot.drySyrupCapSpec.plainOrPrinted ?? '—' },
      {
        label: 'Diameter of Cap',
        value:
          snapshot.drySyrupCapSpec.diameterOfCap === 'Other'
            ? (snapshot.drySyrupCapSpec.customDiameter ?? 'Other')
            : (snapshot.drySyrupCapSpec.diameterOfCap ?? '—'),
      },
    );
  }
  if (snapshot.sealingCapSpec) {
    fields.push({ label: 'Sealing Cap', value: snapshot.sealingCapSpec.typeOfCap });
  }
  if (snapshot.measuringCapSpec) {
    fields.push(
      { label: 'Measuring Cap Color', value: snapshot.measuringCapSpec.measuringCapColor },
      {
        label: 'Measuring Cap Diameter',
        value:
          snapshot.measuringCapSpec.diameterOfMeasuringCap === 'Other'
            ? (snapshot.measuringCapSpec.customDiameter ?? 'Other')
            : snapshot.measuringCapSpec.diameterOfMeasuringCap,
      },
    );
  }
  if (snapshot.lotionCapSpec) {
    fields.push({ label: 'Lotion Cap', value: snapshot.lotionCapSpec.typeOfCap });
  }
  if (snapshot.labelSpec) {
    fields.push(
      { label: 'Label Length (MM)', value: snapshot.labelSpec.lengthMm },
      { label: 'Label Height (MM)', value: snapshot.labelSpec.heightMm },
    );
    if (snapshot.labelSpec.wfi !== undefined) {
      fields.push({ label: 'WFI', value: snapshot.labelSpec.wfi ? 'Yes' : 'No' });
    }
  }
  if (snapshot.externalSpec) {
    fields.push(
      { label: 'External Property', value: snapshot.externalSpec.externalProperty },
      { label: 'Container Type', value: snapshot.externalSpec.containerType ?? '—' },
    );
  }

  fields.push(
    {
      label: 'Licence No.',
      value: snapshot.hasLicenceNo ? snapshot.manufacturer.licenceNo : '—',
    },
    {
      label: 'Neutral Code',
      value: snapshot.hasNeutralCode ? snapshot.manufacturer.neutralCode : '—',
    },
    { label: 'Market', value: snapshot.market },
    { label: 'Shelf Life', value: `${snapshot.shelfLifeMonths} months` },
    { label: 'MRP', value: snapshot.mrp || '—' },
    { label: 'Mono Box', value: pkg.monoBox ? 'Yes' : 'No' },
  );
  if (snapshot.productType === 'Capsule' && pkg.monoBox && pkg.monoBoxQty) {
    fields.push({ label: 'Number of Capsules', value: String(pkg.monoBoxQty) });
  }
  fields.push(
    { label: 'Mother Box', value: pkg.hasMotherBox ? 'Yes' : 'No' },
    {
      label: pkg.monoBox ? 'No. of Mono Box in One Motherbox' : 'No. of Nos in One Mother Box',
      value: pkg.hasMotherBox && pkg.motherBoxNos ? String(pkg.motherBoxNos) : '—',
    },
    { label: 'Shrink', value: pkg.hasShrink ? 'Yes' : 'No' },
    {
      label: 'No. of Nos in One Shrink',
      value: pkg.hasShrink && pkg.shrinkNos ? String(pkg.shrinkNos) : '—',
    },
    { label: 'Insert', value: pkg.insert ? 'Yes' : 'No' },
    { label: 'Color', value: pkg.hasColor ? (pkg.colorName ?? 'Yes') : 'No' },
    { label: 'Flavour', value: pkg.hasFlavour ? (pkg.flavourName ?? 'Yes') : 'No' },
    {
      label: 'Batch No.',
      value:
        pkg.hasBatchNo && pkg.batches.length > 0
          ? pkg.batches.map((b) => `${b.batchNo} (${b.mfgDate}–${b.expDate})`).join(', ')
          : 'No',
    },
  );
  return fields;
}

export function BrandSnapshotGrid({ snapshot }: { snapshot: OrderBrandSnapshot }) {
  const fields = buildSnapshotFields(snapshot);

  return (
    <div className="border-t border-border-subtle pt-5">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
        Brand Details (From Brand Master)
      </p>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => (
          <div key={field.label} className="min-w-0">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
              {field.label}
            </dt>
            <dd className="mt-0.5 break-words text-sm text-ink">{field.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
