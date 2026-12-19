import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type OrderBrandSnapshot,
  type OrderProcessStepDto,
  buildDefaultOrderProcessFlow,
  calculateRequiredFoils,
  isBoxStripProductType,
  normalizeOrderProcessSteps,
} from '@sanolet/contracts';
import mongoose, { type Types } from 'mongoose';
import { connectToDatabase, disconnectDatabase } from './connection';
import { hashPassword } from '../lib/crypto';
import { invalidatePermissionCache } from '../lib/permissionCache';
import { OrderModel, toOrderProcessStepDocs } from '../repositories/order.repository';
import {
  type ManufacturerMasterDoc,
  ManufacturerMasterModel,
  type PackingMasterDoc,
  PackingMasterModel,
  type ProductDoc,
  ProductModel,
  type TabletShapeMasterDoc,
  TabletShapeMasterModel,
  toProductBrandDto,
} from '../repositories/product.repository';
import { RoleModel } from '../repositories/role.repository';
import {
  type StageDefinitionDoc,
  StageDefinitionModel,
  toStageDto,
} from '../repositories/stage.repository';
import { UserModel } from '../repositories/user.repository';
import {
  DEMO_ROLE_PERMISSIONS,
  DEMO_STAGES,
  SEED_MANUFACTURERS,
  SEED_ORDERS,
  SEED_PACKINGS,
  SEED_ROLES,
  SEED_STAGES,
  SEED_TABLET_SHAPES,
  SEED_USERS,
  getDemoOrderBlueprints,
} from './seedData';

export interface SeedRunOptions {
  /**
   * When true, also seeds sample editable processes, matching role permissions,
   * and sample sales orders across all SLA states. Defaults to `false` for blank
   * client onboarding and unit/E2E baselines, and `true` when `seed.ts` runs from CLI.
   */
  includeDemo?: boolean;
}

function buildBrandSnapshotFromProduct(
  product: ProductDoc,
  masters: {
    packing: PackingMasterDoc | null;
    tabletShape: TabletShapeMasterDoc | null;
    manufacturer: ManufacturerMasterDoc;
  },
): OrderBrandSnapshot {
  const dto = toProductBrandDto(product, masters);
  return {
    productId: dto.id,
    plant: dto.plant,
    productType: dto.productType,
    brandName: dto.brandName,
    genericName: dto.genericName,
    packageStyle: dto.packageStyle,
    packingMaster: dto.packingMaster,
    tabletShapeMaster: dto.tabletShapeMaster,
    capsuleSize: dto.capsuleSize,
    capsuleColor: dto.capsuleColor,
    capsuleRemark: dto.capsuleRemark,
    bottleSpec: dto.bottleSpec,
    drySyrupCapSpec: dto.drySyrupCapSpec,
    sealingCapSpec: dto.sealingCapSpec,
    measuringCapSpec: dto.measuringCapSpec,
    lotionCapSpec: dto.lotionCapSpec,
    labelSpec: dto.labelSpec,
    externalSpec: dto.externalSpec,
    manufacturer: dto.manufacturer,
    hasLicenceNo: dto.hasLicenceNo,
    hasNeutralCode: dto.hasNeutralCode,
    market: dto.market,
    mrp: dto.mrp,
    shelfLifeMonths: dto.shelfLifeMonths,
    packagingOptions: dto.packagingOptions,
  };
}

export async function runSeed(options: SeedRunOptions = {}): Promise<void> {
  const roleIdByKey = new Map<string, string>();
  for (const role of SEED_ROLES) {
    const doc = await RoleModel.findOneAndUpdate(
      { key: role.key },
      { $setOnInsert: role },
      { upsert: true, new: true },
    );
    roleIdByKey.set(role.key, doc._id.toHexString());
  }

  for (const stage of SEED_STAGES) {
    await StageDefinitionModel.findOneAndUpdate(
      { key: stage.key },
      { $setOnInsert: stage },
      { upsert: true },
    );
  }

  const usersByEmail = new Map<string, { id: Types.ObjectId; name: string; email: string }>();
  for (const user of SEED_USERS) {
    let userDoc = await UserModel.findOne({ email: user.email });
    if (!userDoc) {
      const roleId = roleIdByKey.get(user.roleKey);
      if (!roleId) continue;
      const passwordHash = await hashPassword(user.password);
      userDoc = await UserModel.create({
        name: user.name,
        email: user.email,
        passwordHash,
        roleId,
        plantScope: user.plantScope,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
      });
    }
    usersByEmail.set(userDoc.email, {
      id: userDoc._id,
      name: userDoc.name,
      email: userDoc.email,
    });
  }

  for (const order of SEED_ORDERS) {
    await OrderModel.findOneAndUpdate(
      { orderNo: order.orderNo },
      { $setOnInsert: order },
      { upsert: true },
    );
  }

  const packingIds = new Map<string, Types.ObjectId>();
  const packingsById = new Map<string, PackingMasterDoc>();
  for (const pk of SEED_PACKINGS) {
    const doc = await PackingMasterModel.findOneAndUpdate(
      { idNo: pk.idNo },
      { $setOnInsert: pk },
      { upsert: true, new: true },
    ).lean<PackingMasterDoc>();
    packingIds.set(pk.idNo, doc._id);
    packingsById.set(doc._id.toHexString(), doc);
  }

  const shapeIds = new Map<string, Types.ObjectId>();
  const shapesById = new Map<string, TabletShapeMasterDoc>();
  for (const sh of SEED_TABLET_SHAPES) {
    const doc = await TabletShapeMasterModel.findOneAndUpdate(
      { idNo: sh.idNo },
      { $setOnInsert: sh },
      { upsert: true, new: true },
    ).lean<TabletShapeMasterDoc>();
    shapeIds.set(sh.idNo, doc._id);
    shapesById.set(doc._id.toHexString(), doc);
  }

  const mfgIds = new Map<string, Types.ObjectId>();
  const mfgsById = new Map<string, ManufacturerMasterDoc>();
  for (const mfg of SEED_MANUFACTURERS) {
    const doc = await ManufacturerMasterModel.findOneAndUpdate(
      { name: mfg.name },
      { $setOnInsert: mfg },
      { upsert: true, new: true },
    ).lean<ManufacturerMasterDoc>();
    mfgIds.set(mfg.licenceNo, doc._id);
    mfgsById.set(doc._id.toHexString(), doc);
  }

  const seedProducts = [
    {
      plant: 'Beta' as const,
      productType: 'Tablet' as const,
      isBrandNameAvailable: true,
      brandName: 'VYCEF 250MG',
      genericName: 'Cefuroxime Axetil Tablets 250mg',
      packageStyle: '10 X 10 Alu-Alu',
      packingMasterId: packingIds.get('SNL_2A_044')!,
      tabletShapeMasterId: shapeIds.get('SHAPE_002')!,
      manufacturerId: mfgIds.get('GUJ/DRUGS/G/28/1888')!,
      hasLicenceNo: true,
      hasNeutralCode: true,
      market: 'Export' as const,
      shelfLifeMonths: 36 as const,
      packagingOptions: {
        monoBox: true,
        hasMotherBox: true,
        motherBoxNos: 100,
        hasShrink: true,
        shrinkNos: 10,
        insert: true,
        hasColor: false,
        hasFlavour: false,
        hasBatchNo: false,
        batches: [],
      },
      status: 'active' as const,
    },
    {
      plant: 'Beta' as const,
      productType: 'Capsule' as const,
      isBrandNameAvailable: true,
      brandName: 'AFRIMOX 500MG CAPSULES',
      genericName: 'Amoxicillin 500mg Capsules BP',
      packageStyle: '10 X 10 Blister',
      packingMasterId: packingIds.get('SNL_BL_018')!,
      capsuleSize: 'Size 0',
      capsuleColor: 'Red / White',
      capsuleRemark: 'Hard gelatin capsule',
      manufacturerId: mfgIds.get('GUJ/DRUGS/G/28/1888')!,
      hasLicenceNo: true,
      hasNeutralCode: false,
      market: 'Export' as const,
      shelfLifeMonths: 36 as const,
      packagingOptions: {
        monoBox: true,
        monoBoxQty: 100,
        hasMotherBox: true,
        motherBoxNos: 60,
        hasShrink: false,
        insert: true,
        hasColor: false,
        hasFlavour: false,
        hasBatchNo: false,
        batches: [],
      },
      status: 'active' as const,
    },
    {
      plant: 'Beta' as const,
      productType: 'Dry Syrup' as const,
      isBrandNameAvailable: true,
      brandName: 'AFRIMOX 250MG DRY SYRUP',
      genericName: 'Amoxicillin Oral Suspension 250mg',
      packageStyle: '100ML',
      bottleSpec: {
        sizeOfBottle: '100ML',
        typeOfBottle: 'HDPE' as const,
        colorOfBottle: 'CLEAR',
        bottleRemark: 'Graduated 100ml neck',
      },
      drySyrupCapSpec: {
        typeOfCap: 'Plastic' as const,
        plainOrPrinted: 'Plain' as const,
        diameterOfCap: '28' as const,
      },
      labelSpec: { lengthMm: '110', heightMm: '50', wfi: false },
      manufacturerId: mfgIds.get('GUJ/DRUGS/G/28/1888')!,
      hasLicenceNo: false,
      hasNeutralCode: true,
      market: 'Export' as const,
      shelfLifeMonths: 36 as const,
      packagingOptions: {
        monoBox: true,
        hasMotherBox: true,
        motherBoxNos: 50,
        hasShrink: false,
        insert: true,
        hasColor: false,
        hasFlavour: true,
        flavourName: 'Mixed Fruit',
        hasBatchNo: true,
        batches: [{ batchNo: 'AFR2601', mfgDate: '12/2026', expDate: '11/2029' }],
      },
      status: 'active' as const,
    },
    {
      plant: 'General' as const,
      productType: 'Tablet' as const,
      isBrandNameAvailable: true,
      brandName: 'WELLMET-500',
      genericName: 'Metformin Hydrochloride Tablets BP 500mg',
      packageStyle: '10 X 10 Blister',
      packingMasterId: packingIds.get('HC BLISS SNL 022')!,
      tabletShapeMasterId: shapeIds.get('SHAPE_001')!,
      manufacturerId: mfgIds.get('GUJ/DRUGS/G/28A/7512-A')!,
      hasLicenceNo: true,
      hasNeutralCode: false,
      market: 'Export' as const,
      shelfLifeMonths: 36 as const,
      packagingOptions: {
        monoBox: true,
        hasMotherBox: true,
        motherBoxNos: 100,
        hasShrink: true,
        shrinkNos: 10,
        insert: true,
        hasColor: true,
        colorName: 'Film Coated White',
        hasFlavour: false,
        hasBatchNo: false,
        batches: [],
      },
      status: 'active' as const,
    },
    {
      plant: 'General' as const,
      productType: 'Capsule' as const,
      isBrandNameAvailable: true,
      brandName: 'PANOMILL-D',
      genericName: 'Pantoprazole 40mg + Domperidone 30mg SR',
      packageStyle: '10 X 10 Alu-Alu',
      packingMasterId: packingIds.get('SNL_2A_044')!,
      capsuleSize: 'Size 2',
      capsuleColor: 'Blue / White',
      capsuleRemark: 'Enteric coated pellets',
      manufacturerId: mfgIds.get('GUJ/DRUGS/G/25/2688')!,
      hasLicenceNo: true,
      hasNeutralCode: true,
      market: 'Domestic' as const,
      mrp: '145.00',
      shelfLifeMonths: 24 as const,
      packagingOptions: {
        monoBox: true,
        monoBoxQty: 100,
        hasMotherBox: false,
        hasShrink: true,
        shrinkNos: 10,
        insert: false,
        hasColor: false,
        hasFlavour: false,
        hasBatchNo: false,
        batches: [],
      },
      status: 'active' as const,
    },
    {
      plant: 'General' as const,
      productType: 'Liquid' as const,
      isBrandNameAvailable: true,
      brandName: 'WELLODIN SOLUTION 10%',
      genericName: 'Povidone Iodine Solution 10% w/v BP',
      packageStyle: '200ML PET Bottle',
      bottleSpec: {
        sizeOfBottle: '200ML',
        typeOfBottle: 'PET' as const,
        colorOfBottle: 'AMBER',
      },
      sealingCapSpec: { typeOfCap: 'Plastic' as const, remark: 'Tamper evident screw cap' },
      measuringCapSpec: {
        measuringCapColor: 'Transparent',
        diameterOfMeasuringCap: '25' as const,
        remark: '15ml markings',
      },
      labelSpec: { lengthMm: '125', heightMm: '65' },
      manufacturerId: mfgIds.get('GUJ/DRUGS/G/28A/7512-A')!,
      hasLicenceNo: true,
      hasNeutralCode: false,
      market: 'Export' as const,
      shelfLifeMonths: 36 as const,
      packagingOptions: {
        monoBox: false,
        hasMotherBox: true,
        motherBoxNos: 24,
        hasShrink: false,
        insert: false,
        hasColor: true,
        colorName: 'Dark Brown Liquid',
        hasFlavour: false,
        hasBatchNo: false,
        batches: [],
      },
      status: 'active' as const,
    },
    {
      plant: 'General' as const,
      productType: 'External' as const,
      isBrandNameAvailable: false,
      brandName: null,
      genericName: 'Diclofenac Diethylamine Gel 1.16% w/w',
      packageStyle: '30G Lamitube',
      externalSpec: { externalProperty: 'Gel' as const, containerType: 'Lamitube' as const },
      manufacturerId: mfgIds.get('GUJ/DRUGS/G/25A/6144-A')!,
      hasLicenceNo: true,
      hasNeutralCode: true,
      market: 'Domestic' as const,
      mrp: '95.00',
      shelfLifeMonths: 24 as const,
      packagingOptions: {
        monoBox: true,
        hasMotherBox: true,
        motherBoxNos: 120,
        hasShrink: true,
        shrinkNos: 12,
        insert: true,
        hasColor: true,
        colorName: 'Translucent White',
        hasFlavour: false,
        hasBatchNo: false,
        batches: [],
      },
      status: 'active' as const,
    },
  ];

  const productsByLookup = new Map<string, ProductDoc>();
  for (const product of seedProducts) {
    const doc = await ProductModel.findOneAndUpdate(
      {
        plant: product.plant,
        genericName: product.genericName,
        packageStyle: product.packageStyle,
      },
      { $setOnInsert: product },
      { upsert: true, new: true },
    ).lean<ProductDoc>();
    const lookupKey = `${doc.plant}::${doc.productType}::${doc.brandName ?? doc.genericName}`;
    productsByLookup.set(lookupKey, doc);
  }

  if (options.includeDemo) {
    await seedDemoData(usersByEmail, productsByLookup, {
      packingsById,
      shapesById,
      mfgsById,
    });
  }
}

async function seedDemoData(
  usersByEmail: Map<string, { id: Types.ObjectId; name: string; email: string }>,
  productsByLookup: Map<string, ProductDoc>,
  masters: {
    packingsById: Map<string, PackingMasterDoc>;
    shapesById: Map<string, TabletShapeMasterDoc>;
    mfgsById: Map<string, ManufacturerMasterDoc>;
  },
): Promise<void> {
  const existingStages = await StageDefinitionModel.find({}).lean();
  const existingStageKeys = new Set(existingStages.map((s) => s.key));
  const usedDisplayOrders = new Set(existingStages.map((s) => s.displayOrder));
  let nextAvailableOrder =
    existingStages.reduce((max, s) => Math.max(max, s.displayOrder, s.sequence), 0) + 1;

  for (const stage of DEMO_STAGES) {
    if (existingStageKeys.has(stage.key)) continue;
    const assignedOrder = usedDisplayOrders.has(stage.displayOrder)
      ? nextAvailableOrder++
      : stage.displayOrder;
    usedDisplayOrders.add(assignedOrder);
    if (assignedOrder >= nextAvailableOrder) {
      nextAvailableOrder = assignedOrder + 1;
    }

    await StageDefinitionModel.create({
      ...stage,
      sequence: assignedOrder,
      displayOrder: assignedOrder,
    });
    existingStageKeys.add(stage.key);
  }

  for (const [roleKey, perms] of Object.entries(DEMO_ROLE_PERMISSIONS)) {
    if (perms.length === 0) continue;
    await RoleModel.updateOne(
      { key: roleKey },
      { $addToSet: { permissions: { $each: [...perms] } } },
    );
  }
  invalidatePermissionCache();

  const allStageDocs = await StageDefinitionModel.find({})
    .sort({ displayOrder: 1 })
    .lean<StageDefinitionDoc[]>();
  const stageDtos = allStageDocs.map((doc) => toStageDto(doc));
  const stageDtoByKey = new Map(stageDtos.map((dto) => [dto.key, dto]));
  const defaultOrderFlow = buildDefaultOrderProcessFlow(stageDtos);

  const adminUser = usersByEmail.get('admin@sanolet.com');
  for (const blueprint of getDemoOrderBlueprints()) {
    const product = productsByLookup.get(blueprint.brandLookup);
    if (!product) continue;

    const manufacturer = masters.mfgsById.get(product.manufacturerId.toHexString());
    if (!manufacturer) continue;

    const packing = product.packingMasterId
      ? (masters.packingsById.get(product.packingMasterId.toHexString()) ?? null)
      : null;
    const tabletShape = product.tabletShapeMasterId
      ? (masters.shapesById.get(product.tabletShapeMasterId.toHexString()) ?? null)
      : null;

    const brandSnapshot = buildBrandSnapshotFromProduct(product, {
      packing,
      tabletShape,
      manufacturer,
    });

    const foils = isBoxStripProductType(blueprint.productType)
      ? calculateRequiredFoils(blueprint.qtyNos, brandSnapshot.packingMaster)
      : { printedFoilKg: null, baseFoilKg: null };

    const amount =
      blueprint.rate !== null ? Math.round(blueprint.rate * blueprint.qtyNos * 100) / 100 : null;

    const displayBrand = brandSnapshot.brandName
      ? `${brandSnapshot.brandName} (${brandSnapshot.genericName})`
      : brandSnapshot.genericName;

    const mappedCustomSteps: OrderProcessStepDto[] | null = blueprint.processFlowKeys
      ? blueprint.processFlowKeys
          .map((spec, idx): OrderProcessStepDto | null => {
            const stageDto = stageDtoByKey.get(spec.stageKey);
            if (!stageDto) return null;
            return {
              stageKey: stageDto.key,
              label: stageDto.label,
              description: stageDto.description,
              sequence: idx + 1,
              displayOrder: idx + 1,
              isParallel: Boolean(spec.isParallel),
              parallelGroupId: spec.isParallel ? (spec.parallelGroupId ?? null) : null,
              isTerminal: stageDto.isTerminal,
              isActive: stageDto.isActive,
              colorToken: stageDto.colorToken,
              targetDays: stageDto.isTerminal
                ? null
                : spec.targetDays !== undefined
                  ? spec.targetDays
                  : stageDto.targetDays,
              fields: stageDto.fields,
              startedAt: null,
              completedAt: null,
            };
          })
          .filter((item): item is OrderProcessStepDto => item !== null)
      : null;

    const baseFlow: OrderProcessStepDto[] = mappedCustomSteps
      ? normalizeOrderProcessSteps(mappedCustomSteps)
      : defaultOrderFlow.map((step) => ({ ...step }));

    const orderDateIso = blueprint.orderDate.toISOString();
    const stageStartedIso = blueprint.stageStartedAt.toISOString();
    const resolvedFlow = baseFlow.map((step) => {
      const status = blueprint.stageStatuses[step.stageKey];
      if (status === 'completed') {
        return { ...step, startedAt: orderDateIso, completedAt: stageStartedIso };
      }
      if (status === 'in_progress') {
        return { ...step, startedAt: stageStartedIso, completedAt: null };
      }
      return { ...step, startedAt: null, completedAt: null };
    });

    const resolvedActiveKeys =
      blueprint.activeStageKeys && blueprint.activeStageKeys.length > 0
        ? blueprint.activeStageKeys
        : blueprint.status === 'ACTIVE' &&
            blueprint.stageKey !== 'unassigned' &&
            blueprint.stageKey !== 'cancelled'
          ? [blueprint.stageKey]
          : [];

    const docPayload = {
      orderNo: blueprint.orderNo,
      party: blueprint.party,
      brand: displayBrand,
      plant: blueprint.plant,
      productType: blueprint.productType,
      productId: product._id,
      brandSnapshot,
      qtyBox: blueprint.qtyBox,
      qtyStrip: blueprint.qtyStrip,
      qtyNos: blueprint.qtyNos,
      printedFoilKg: foils.printedFoilKg,
      baseFoilKg: foils.baseFoilKg,
      shelfLifeMonths: blueprint.shelfLifeMonths,
      mfgCode: blueprint.mfgCode,
      mrp: brandSnapshot.mrp,
      rate: blueprint.rate,
      amount,
      remarks: blueprint.remarks,
      cancelReason: blueprint.cancelReason,
      stageKey: blueprint.stageKey,
      activeStageKeys: resolvedActiveKeys,
      processFlow: toOrderProcessStepDocs(resolvedFlow),
      status: blueprint.status,
      qaStatus: blueprint.qaStatus,
      orderDate: blueprint.orderDate,
      stageStartedAt: blueprint.stageStartedAt,
      stageCompletionDays: blueprint.stageCompletionDays,
      stageStatuses: blueprint.stageStatuses,
      stageData: blueprint.stageData,
      history: blueprint.history.map((entry) => ({
        _id: new mongoose.Types.ObjectId(),
        ...entry,
      })),
      comments: blueprint.comments
        .map((comment) => {
          const author = usersByEmail.get(comment.authorEmail) ?? adminUser;
          if (!author) return null;
          return {
            _id: new mongoose.Types.ObjectId(),
            body: comment.body,
            authorId: author.id,
            authorName: author.name,
            authorEmail: author.email,
            createdAt: comment.createdAt,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
      version: 0,
    };

    await OrderModel.findOneAndUpdate(
      { orderNo: blueprint.orderNo },
      { $setOnInsert: docPayload },
      { upsert: true },
    );
  }
}

function loadLocalEnvFile(): void {
  const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env');
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = line
      .slice(0, eqIdx)
      .trim()
      .replace(/^export\s+/, '');
    let value = line.slice(eqIdx + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

const isDirectRun =
  typeof process !== 'undefined' && process.argv[1]?.replace(/\\/g, '/').endsWith('src/db/seed.ts');

if (isDirectRun) {
  loadLocalEnvFile();
  const includeDemo = !process.argv.includes('--clean');
  connectToDatabase()
    .then(async (conn) => {
      const dbName = conn.connection.name;
      console.log(
        `Seeding database "${dbName}" (${includeDemo ? 'with demo processes & sales orders' : 'clean baseline only'}; existing records preserved)...`,
      );
      await runSeed({ includeDemo });
      const [roles, users, packings, shapes, manufacturers, products, stages, orders] =
        await Promise.all([
          RoleModel.countDocuments(),
          UserModel.countDocuments(),
          PackingMasterModel.countDocuments(),
          TabletShapeMasterModel.countDocuments(),
          ManufacturerMasterModel.countDocuments(),
          ProductModel.countDocuments(),
          StageDefinitionModel.countDocuments(),
          OrderModel.countDocuments(),
        ]);
      console.log(
        `Seed completed cleanly on "${dbName}": roles=${roles}, users=${users}, stages=${stages}, orders=${orders}, packings=${packings}, shapes=${shapes}, manufacturers=${manufacturers}, products=${products}.`,
      );
      return disconnectDatabase();
    })
    .catch((err: unknown) => {
      // Avoid Node 24 util.inspect crash on ZodError and never print raw env/secret values.
      if (err && typeof err === 'object' && 'issues' in err && Array.isArray(err.issues)) {
        const summary = err.issues
          .map((issue: unknown) => {
            if (issue && typeof issue === 'object' && 'path' in issue && 'message' in issue) {
              const pathLabel = Array.isArray(issue.path) ? issue.path.join('.') : 'env';
              const msg = typeof issue.message === 'string' ? issue.message : 'Invalid value';
              return `${pathLabel || 'env'}: ${msg}`;
            }
            return 'Invalid configuration value';
          })
          .join('; ');
        console.error(`Seed failed (invalid env config): ${summary}`);
      } else if (err instanceof Error) {
        console.error(`Seed failed: ${err.name}: ${err.message}`);
      } else {
        console.error('Seed failed with an unexpected error.');
      }
      process.exit(1);
    });
}
