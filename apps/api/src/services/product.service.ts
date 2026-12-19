import {
  type AuthUserDto,
  type CreateProductBrandInput,
  type ProductBrandDto,
  type ProductListQuery,
  type ProductLookupsDto,
  type UpdateProductBrandInput,
  type UpdateProductStatusInput,
} from '@sanolet/contracts';
import mongoose, { type FilterQuery } from 'mongoose';
import { withTransaction } from '@/db/transaction';
import { AppError } from '@/lib/errors';
import { escapeRegex } from '@/lib/queryHelpers';
import {
  type ManufacturerMasterDoc,
  type PackingMasterDoc,
  type ProductDoc,
  productRepository,
  type TabletShapeMasterDoc,
  toManufacturerDto,
  toPackingDto,
  toProductBrandDto,
  toTabletShapeDto,
} from '@/repositories/product.repository';

function assertPlantScopeAllowed(actor: AuthUserDto, plant: string): void {
  if (actor.plantScope !== 'All' && plant !== actor.plantScope) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'You cannot access or modify products outside your assigned plant.',
    });
  }
}

async function resolveAndValidateMasters(input: {
  packingMasterId?: string;
  tabletShapeMasterId?: string;
  manufacturerId: string;
}) {
  const { packing, tabletShape, manufacturer } = await productRepository.findMastersForIds(input);
  if (!manufacturer) {
    throw new AppError({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Selected manufacturer not found.',
    });
  }
  if (input.packingMasterId && !packing) {
    throw new AppError({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Selected packing specification not found.',
    });
  }
  if (input.tabletShapeMasterId && !tabletShape) {
    throw new AppError({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Selected tablet shape not found.',
    });
  }
  return { packing, tabletShape, manufacturer };
}

function buildPersistencePayload(input: CreateProductBrandInput) {
  return {
    plant: input.plant,
    productType: input.productType,
    isBrandNameAvailable: input.isBrandNameAvailable,
    brandName: input.isBrandNameAvailable ? (input.brandName?.trim() ?? null) : null,
    genericName: input.genericName.trim(),
    packageStyle: input.packageStyle.trim(),
    packingMasterId: input.packingMasterId
      ? new mongoose.Types.ObjectId(input.packingMasterId)
      : null,
    tabletShapeMasterId: input.tabletShapeMasterId
      ? new mongoose.Types.ObjectId(input.tabletShapeMasterId)
      : null,
    capsuleSize: input.capsuleSize ?? null,
    capsuleColor: input.capsuleColor ?? null,
    capsuleRemark: input.capsuleRemark ?? null,
    bottleSpec: input.bottleSpec ?? null,
    drySyrupCapSpec: input.drySyrupCapSpec ?? null,
    sealingCapSpec: input.sealingCapSpec ?? null,
    measuringCapSpec: input.measuringCapSpec ?? null,
    lotionCapSpec: input.lotionCapSpec ?? null,
    labelSpec: input.labelSpec ?? null,
    externalSpec: input.externalSpec ?? null,
    manufacturerId: new mongoose.Types.ObjectId(input.manufacturerId),
    hasLicenceNo: input.hasLicenceNo,
    hasNeutralCode: input.hasNeutralCode,
    market: input.market,
    mrp: input.market === 'Domestic' ? (input.mrp?.trim() ?? null) : null,
    shelfLifeMonths: input.shelfLifeMonths,
    packagingOptions: {
      monoBox: input.packagingOptions.monoBox,
      ...(input.productType === 'Capsule' &&
      input.packagingOptions.monoBox &&
      input.packagingOptions.monoBoxQty !== undefined
        ? { monoBoxQty: input.packagingOptions.monoBoxQty }
        : {}),
      hasMotherBox: input.packagingOptions.hasMotherBox,
      ...(input.packagingOptions.motherBoxNos !== undefined
        ? { motherBoxNos: input.packagingOptions.motherBoxNos }
        : {}),
      hasShrink: input.packagingOptions.hasShrink,
      ...(input.packagingOptions.shrinkNos !== undefined
        ? { shrinkNos: input.packagingOptions.shrinkNos }
        : {}),
      insert: input.packagingOptions.insert,
      hasColor: input.packagingOptions.hasColor,
      ...(input.packagingOptions.colorName !== undefined
        ? { colorName: input.packagingOptions.colorName }
        : {}),
      hasFlavour: input.packagingOptions.hasFlavour,
      ...(input.packagingOptions.flavourName !== undefined
        ? { flavourName: input.packagingOptions.flavourName }
        : {}),
      hasBatchNo: input.packagingOptions.hasBatchNo,
      batches: input.packagingOptions.hasBatchNo ? input.packagingOptions.batches : [],
    },
  };
}

export const productService = {
  async getLookups(): Promise<ProductLookupsDto> {
    const lookups = await productRepository.listLookups();
    return {
      packings: lookups.packings.map(toPackingDto),
      tabletShapes: lookups.tabletShapes.map(toTabletShapeDto),
      manufacturers: lookups.manufacturers.map(toManufacturerDto),
    };
  },

  async listProducts(
    actor: AuthUserDto,
    query: ProductListQuery,
  ): Promise<{ items: ProductBrandDto[]; total: number }> {
    const effectivePlant = actor.plantScope !== 'All' ? actor.plantScope : query.plant;
    const filter: FilterQuery<ProductDoc> = {};
    if (effectivePlant !== 'All') filter.plant = effectivePlant;
    if (query.productType) filter.productType = query.productType;
    if (query.market) filter.market = query.market;
    if (query.status) filter.status = query.status;
    if (query.search) {
      const pattern = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ brandName: pattern }, { genericName: pattern }, { packageStyle: pattern }];
    }

    const skip = (query.page - 1) * query.limit;
    const [{ items, total }, lookups] = await Promise.all([
      productRepository.list({ filter, skip, limit: query.limit }),
      productRepository.listLookups(),
    ]);

    const packingById = new Map<string, PackingMasterDoc>(
      lookups.packings.map((p) => [p._id.toHexString(), p]),
    );
    const shapeById = new Map<string, TabletShapeMasterDoc>(
      lookups.tabletShapes.map((s) => [s._id.toHexString(), s]),
    );
    const mfgById = new Map<string, ManufacturerMasterDoc>(
      lookups.manufacturers.map((m) => [m._id.toHexString(), m]),
    );

    const mapped = items
      .map((doc) => {
        const manufacturer = mfgById.get(doc.manufacturerId.toHexString());
        if (!manufacturer) return null;
        return toProductBrandDto(doc, {
          packing: doc.packingMasterId
            ? (packingById.get(doc.packingMasterId.toHexString()) ?? null)
            : null,
          tabletShape: doc.tabletShapeMasterId
            ? (shapeById.get(doc.tabletShapeMasterId.toHexString()) ?? null)
            : null,
          manufacturer,
        });
      })
      .filter((dto): dto is ProductBrandDto => dto !== null);

    return { items: mapped, total };
  },

  async getProductById(actor: AuthUserDto, id: string): Promise<ProductBrandDto> {
    const doc = await productRepository.findById(id);
    if (!doc) {
      throw new AppError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Product brand not found.',
      });
    }
    assertPlantScopeAllowed(actor, doc.plant);
    const masters = await resolveAndValidateMasters({
      packingMasterId: doc.packingMasterId?.toHexString(),
      tabletShapeMasterId: doc.tabletShapeMasterId?.toHexString(),
      manufacturerId: doc.manufacturerId.toHexString(),
    });
    return toProductBrandDto(doc, masters);
  },

  async createProduct(
    actor: AuthUserDto,
    input: CreateProductBrandInput,
  ): Promise<ProductBrandDto> {
    assertPlantScopeAllowed(actor, input.plant);
    const masters = await resolveAndValidateMasters({
      packingMasterId: input.packingMasterId,
      tabletShapeMasterId: input.tabletShapeMasterId,
      manufacturerId: input.manufacturerId,
    });

    const createdDoc = await withTransaction(async (session) => {
      return productRepository.create(
        { ...buildPersistencePayload(input), status: 'active' },
        session,
      );
    });

    return toProductBrandDto(createdDoc, masters);
  },

  async updateProduct(
    actor: AuthUserDto,
    id: string,
    input: UpdateProductBrandInput,
  ): Promise<ProductBrandDto> {
    assertPlantScopeAllowed(actor, input.plant);
    const masters = await resolveAndValidateMasters({
      packingMasterId: input.packingMasterId,
      tabletShapeMasterId: input.tabletShapeMasterId,
      manufacturerId: input.manufacturerId,
    });

    const updatedDoc = await withTransaction(async (session) => {
      const doc = await productRepository.findByIdDocument(id, session);
      if (!doc) {
        throw new AppError({
          status: 404,
          code: 'NOT_FOUND',
          message: 'Product brand not found.',
        });
      }
      assertPlantScopeAllowed(actor, doc.plant);
      if (doc.__v !== input.version) {
        throw new AppError({
          status: 409,
          code: 'CONCURRENCY_CONFLICT',
          message: 'Product was modified by another request. Refresh and try again.',
        });
      }

      const payload = buildPersistencePayload(input);
      Object.assign(doc, payload);
      const saved = await doc.save({ session });

      return saved.toObject<ProductDoc>();
    });

    return toProductBrandDto(updatedDoc, masters);
  },

  async updateProductStatus(
    actor: AuthUserDto,
    id: string,
    input: UpdateProductStatusInput,
  ): Promise<ProductBrandDto> {
    const updatedDoc = await withTransaction(async (session) => {
      const doc = await productRepository.findByIdDocument(id, session);
      if (!doc) {
        throw new AppError({
          status: 404,
          code: 'NOT_FOUND',
          message: 'Product brand not found.',
        });
      }
      assertPlantScopeAllowed(actor, doc.plant);

      doc.status = input.status;
      const saved = await doc.save({ session });

      return saved.toObject<ProductDoc>();
    });

    const masters = await resolveAndValidateMasters({
      packingMasterId: updatedDoc.packingMasterId?.toHexString(),
      tabletShapeMasterId: updatedDoc.tabletShapeMasterId?.toHexString(),
      manufacturerId: updatedDoc.manufacturerId.toHexString(),
    });
    return toProductBrandDto(updatedDoc, masters);
  },
};
