import {
  type BottleType,
  type CapDiameter,
  type CapPrintMode,
  type CapType,
  type ExternalContainerType,
  type ExternalProperty,
  type ManufacturerMasterDto,
  type MarketType,
  type PackingMasterDto,
  type Plant,
  type ProductBrandDto,
  type ProductStatus,
  type ProductType,
  type ShelfLifeMonths,
  type TabletShapeMasterDto,
} from '@sanolet/contracts';
import mongoose, { type FilterQuery, type Model, Schema, type Types } from 'mongoose';

export interface PackingMasterDoc {
  _id: Types.ObjectId;
  idNo: string;
  packingType: string;
  packSizeMm: string;
  printedFoilSizeMm: string;
  baseFoilSizeMm: string;
  printedFoilPerKg: string;
  baseFoilPerKg: string;
}

const PackingMasterSchema = new Schema<PackingMasterDoc>(
  {
    idNo: { type: String, required: true, trim: true },
    packingType: { type: String, required: true, trim: true },
    packSizeMm: { type: String, required: true, trim: true },
    printedFoilSizeMm: { type: String, required: true, trim: true },
    baseFoilSizeMm: { type: String, required: true, trim: true },
    printedFoilPerKg: { type: String, required: true, trim: true },
    baseFoilPerKg: { type: String, required: true, trim: true },
  },
  { collection: 'packing_masters', versionKey: false },
);

export const PackingMasterModel: Model<PackingMasterDoc> =
  (mongoose.models.PackingMaster as Model<PackingMasterDoc> | undefined) ??
  mongoose.model<PackingMasterDoc>('PackingMaster', PackingMasterSchema);

export interface TabletShapeMasterDoc {
  _id: Types.ObjectId;
  idNo: string;
  shape: string;
  size: string;
}

const TabletShapeMasterSchema = new Schema<TabletShapeMasterDoc>(
  {
    idNo: { type: String, required: true, trim: true },
    shape: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
  },
  { collection: 'tablet_shape_masters', versionKey: false },
);

export const TabletShapeMasterModel: Model<TabletShapeMasterDoc> =
  (mongoose.models.TabletShapeMaster as Model<TabletShapeMasterDoc> | undefined) ??
  mongoose.model<TabletShapeMasterDoc>('TabletShapeMaster', TabletShapeMasterSchema);

export interface ManufacturerMasterDoc {
  _id: Types.ObjectId;
  name: string;
  neutralCode: string;
  licenceNo: string;
}

const ManufacturerMasterSchema = new Schema<ManufacturerMasterDoc>(
  {
    name: { type: String, required: true, trim: true },
    neutralCode: { type: String, required: true, trim: true },
    licenceNo: { type: String, required: true, trim: true },
  },
  { collection: 'manufacturer_masters', versionKey: false },
);

export const ManufacturerMasterModel: Model<ManufacturerMasterDoc> =
  (mongoose.models.ManufacturerMaster as Model<ManufacturerMasterDoc> | undefined) ??
  mongoose.model<ManufacturerMasterDoc>('ManufacturerMaster', ManufacturerMasterSchema);

export interface ProductDoc {
  _id: Types.ObjectId;
  plant: Plant;
  productType: ProductType;
  isBrandNameAvailable: boolean;
  brandName: string | null;
  genericName: string;
  packageStyle: string;
  packingMasterId: Types.ObjectId | null;
  tabletShapeMasterId: Types.ObjectId | null;
  capsuleSize: string | null;
  capsuleColor: string | null;
  capsuleRemark: string | null;
  bottleSpec: {
    sizeOfBottle: string;
    typeOfBottle: BottleType;
    colorOfBottle: string;
    bottleRemark?: string;
  } | null;
  drySyrupCapSpec: {
    typeOfCap: CapType;
    plainOrPrinted?: CapPrintMode;
    printedRemark?: string;
    diameterOfCap?: CapDiameter;
    customDiameter?: string;
  } | null;
  sealingCapSpec: {
    typeOfCap: CapType;
    remark?: string;
  } | null;
  measuringCapSpec: {
    measuringCapColor: string;
    diameterOfMeasuringCap: CapDiameter;
    customDiameter?: string;
    remark?: string;
  } | null;
  lotionCapSpec: {
    typeOfCap: CapType;
  } | null;
  labelSpec: {
    lengthMm: string;
    heightMm: string;
    wfi?: boolean;
  } | null;
  externalSpec: {
    externalProperty: ExternalProperty;
    containerType?: ExternalContainerType;
  } | null;
  manufacturerId: Types.ObjectId;
  hasLicenceNo: boolean;
  hasNeutralCode: boolean;
  market: MarketType;
  mrp: string | null;
  shelfLifeMonths: ShelfLifeMonths;
  packagingOptions: {
    monoBox: boolean;
    monoBoxQty?: number;
    hasMotherBox: boolean;
    motherBoxNos?: number;
    hasShrink: boolean;
    shrinkNos?: number;
    insert: boolean;
    hasColor: boolean;
    colorName?: string;
    hasFlavour: boolean;
    flavourName?: string;
    hasBatchNo: boolean;
    batches: Array<{ batchNo: string; mfgDate: string; expDate: string }>;
  };
  status: ProductStatus;
  __v: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<ProductDoc>(
  {
    plant: { type: String, enum: ['Beta', 'General'], required: true },
    productType: {
      type: String,
      enum: ['Tablet', 'Capsule', 'Dry Syrup', 'Liquid', 'External'],
      required: true,
    },
    isBrandNameAvailable: { type: Boolean, required: true },
    brandName: { type: String, default: null, trim: true },
    genericName: { type: String, required: true, trim: true },
    packageStyle: { type: String, required: true, trim: true },
    packingMasterId: { type: Schema.Types.ObjectId, default: null },
    tabletShapeMasterId: { type: Schema.Types.ObjectId, default: null },
    capsuleSize: { type: String, default: null, trim: true },
    capsuleColor: { type: String, default: null, trim: true },
    capsuleRemark: { type: String, default: null, trim: true },
    bottleSpec: { type: Schema.Types.Mixed, default: null },
    drySyrupCapSpec: { type: Schema.Types.Mixed, default: null },
    sealingCapSpec: { type: Schema.Types.Mixed, default: null },
    measuringCapSpec: { type: Schema.Types.Mixed, default: null },
    lotionCapSpec: { type: Schema.Types.Mixed, default: null },
    labelSpec: { type: Schema.Types.Mixed, default: null },
    externalSpec: { type: Schema.Types.Mixed, default: null },
    manufacturerId: { type: Schema.Types.ObjectId, required: true },
    hasLicenceNo: { type: Boolean, required: true },
    hasNeutralCode: { type: Boolean, required: true },
    market: { type: String, enum: ['Domestic', 'Export'], required: true },
    mrp: { type: String, default: null, trim: true },
    shelfLifeMonths: { type: Number, enum: [12, 18, 24, 36, 48], required: true },
    packagingOptions: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  {
    collection: 'products',
    timestamps: true,
    optimisticConcurrency: true,
    versionKey: '__v',
  },
);

export const ProductModel: Model<ProductDoc> =
  (mongoose.models.Product as Model<ProductDoc> | undefined) ??
  mongoose.model<ProductDoc>('Product', ProductSchema);

export function toPackingDto(doc: PackingMasterDoc): PackingMasterDto {
  return {
    id: doc._id.toHexString(),
    idNo: doc.idNo,
    packingType: doc.packingType,
    packSizeMm: doc.packSizeMm,
    printedFoilSizeMm: doc.printedFoilSizeMm,
    baseFoilSizeMm: doc.baseFoilSizeMm,
    printedFoilPerKg: doc.printedFoilPerKg,
    baseFoilPerKg: doc.baseFoilPerKg,
  };
}

export function toTabletShapeDto(doc: TabletShapeMasterDoc): TabletShapeMasterDto {
  return {
    id: doc._id.toHexString(),
    idNo: doc.idNo,
    shape: doc.shape,
    size: doc.size,
  };
}

export function toManufacturerDto(doc: ManufacturerMasterDoc): ManufacturerMasterDto {
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    neutralCode: doc.neutralCode,
    licenceNo: doc.licenceNo,
  };
}

export function toProductBrandDto(
  doc: ProductDoc,
  masters: {
    packing: PackingMasterDoc | null;
    tabletShape: TabletShapeMasterDoc | null;
    manufacturer: ManufacturerMasterDoc;
  },
): ProductBrandDto {
  return {
    id: doc._id.toHexString(),
    plant: doc.plant,
    productType: doc.productType,
    isBrandNameAvailable: doc.isBrandNameAvailable,
    brandName: doc.brandName ?? null,
    genericName: doc.genericName,
    packageStyle: doc.packageStyle,
    packingMaster: masters.packing ? toPackingDto(masters.packing) : null,
    tabletShapeMaster: masters.tabletShape ? toTabletShapeDto(masters.tabletShape) : null,
    capsuleSize: doc.capsuleSize ?? null,
    capsuleColor: doc.capsuleColor ?? null,
    capsuleRemark: doc.capsuleRemark ?? null,
    bottleSpec: doc.bottleSpec ?? null,
    drySyrupCapSpec: doc.drySyrupCapSpec ?? null,
    sealingCapSpec: doc.sealingCapSpec ?? null,
    measuringCapSpec: doc.measuringCapSpec ?? null,
    lotionCapSpec: doc.lotionCapSpec ?? null,
    labelSpec: doc.labelSpec ?? null,
    externalSpec: doc.externalSpec ?? null,
    manufacturer: toManufacturerDto(masters.manufacturer),
    hasLicenceNo: doc.hasLicenceNo,
    hasNeutralCode: doc.hasNeutralCode,
    market: doc.market,
    mrp: doc.mrp ?? null,
    shelfLifeMonths: doc.shelfLifeMonths,
    packagingOptions: sanitizePackagingOptions(doc.packagingOptions),
    status: doc.status,
    version: doc.__v,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function sanitizePackagingOptions(
  opts: ProductDoc['packagingOptions'],
): ProductBrandDto['packagingOptions'] {
  return {
    monoBox: Boolean(opts.monoBox),
    ...(opts.monoBoxQty !== undefined && opts.monoBoxQty !== null
      ? { monoBoxQty: opts.monoBoxQty }
      : {}),
    hasMotherBox: Boolean(opts.hasMotherBox),
    ...(opts.motherBoxNos !== undefined && opts.motherBoxNos !== null
      ? { motherBoxNos: opts.motherBoxNos }
      : {}),
    hasShrink: Boolean(opts.hasShrink),
    ...(opts.shrinkNos !== undefined && opts.shrinkNos !== null
      ? { shrinkNos: opts.shrinkNos }
      : {}),
    insert: Boolean(opts.insert),
    hasColor: Boolean(opts.hasColor),
    ...(opts.colorName !== undefined && opts.colorName !== null
      ? { colorName: opts.colorName }
      : {}),
    hasFlavour: Boolean(opts.hasFlavour),
    ...(opts.flavourName !== undefined && opts.flavourName !== null
      ? { flavourName: opts.flavourName }
      : {}),
    hasBatchNo: Boolean(opts.hasBatchNo),
    batches: opts.batches ?? [],
  };
}

export const productRepository = {
  async listLookups() {
    const [packings, tabletShapes, manufacturers] = await Promise.all([
      PackingMasterModel.find({}).sort({ idNo: 1 }).lean<PackingMasterDoc[]>(),
      TabletShapeMasterModel.find({}).sort({ idNo: 1 }).lean<TabletShapeMasterDoc[]>(),
      ManufacturerMasterModel.find({}).sort({ name: 1 }).lean<ManufacturerMasterDoc[]>(),
    ]);
    return { packings, tabletShapes, manufacturers };
  },

  async findMastersForIds(ids: {
    packingMasterId?: string | Types.ObjectId | null;
    tabletShapeMasterId?: string | Types.ObjectId | null;
    manufacturerId: string | Types.ObjectId;
  }) {
    const [packing, tabletShape, manufacturer] = await Promise.all([
      ids.packingMasterId
        ? PackingMasterModel.findById(ids.packingMasterId).lean<PackingMasterDoc | null>()
        : null,
      ids.tabletShapeMasterId
        ? TabletShapeMasterModel.findById(
            ids.tabletShapeMasterId,
          ).lean<TabletShapeMasterDoc | null>()
        : null,
      ManufacturerMasterModel.findById(ids.manufacturerId).lean<ManufacturerMasterDoc | null>(),
    ]);
    return { packing, tabletShape, manufacturer };
  },

  async list(params: { filter: FilterQuery<ProductDoc>; skip: number; limit: number }) {
    const [items, total] = await Promise.all([
      ProductModel.find(params.filter)
        .sort({ createdAt: -1 })
        .skip(params.skip)
        .limit(params.limit)
        .lean<ProductDoc[]>(),
      ProductModel.countDocuments(params.filter),
    ]);
    return { items, total };
  },

  async findById(id: string, session?: mongoose.ClientSession) {
    return ProductModel.findById(id, null, { session }).lean<ProductDoc | null>();
  },

  async findByIdDocument(id: string, session?: mongoose.ClientSession) {
    return ProductModel.findById(id, null, { session });
  },

  async create(
    data: Omit<ProductDoc, '_id' | '__v' | 'createdAt' | 'updatedAt'>,
    session: mongoose.ClientSession,
  ) {
    const [created] = await ProductModel.create([data], { session });
    return created!.toObject<ProductDoc>();
  },
};
