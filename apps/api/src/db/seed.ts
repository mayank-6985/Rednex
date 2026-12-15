import { type Types } from 'mongoose';
import { connectToDatabase, disconnectDatabase } from './connection';
import { hashPassword } from '../lib/crypto';
import { OrderModel } from '../repositories/order.repository';
import {
  ManufacturerMasterModel,
  PackingMasterModel,
  ProductModel,
  TabletShapeMasterModel,
} from '../repositories/product.repository';
import { RoleModel } from '../repositories/role.repository';
import { StageDefinitionModel } from '../repositories/stage.repository';
import { UserModel } from '../repositories/user.repository';
import {
  SEED_MANUFACTURERS,
  SEED_ORDERS,
  SEED_PACKINGS,
  SEED_ROLES,
  SEED_STAGES,
  SEED_TABLET_SHAPES,
  SEED_USERS,
} from './seedData';

export async function runSeed(): Promise<void> {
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

  for (const user of SEED_USERS) {
    const existing = await UserModel.findOne({ email: user.email });
    if (!existing) {
      const roleId = roleIdByKey.get(user.roleKey);
      if (!roleId) continue;
      const passwordHash = await hashPassword(user.password);
      await UserModel.create({
        name: user.name,
        email: user.email,
        passwordHash,
        roleId,
        plantScope: user.plantScope,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
      });
    }
  }

  for (const order of SEED_ORDERS) {
    await OrderModel.findOneAndUpdate(
      { orderNo: order.orderNo },
      { $setOnInsert: order },
      { upsert: true },
    );
  }

  const packingIds = new Map<string, Types.ObjectId>();
  for (const pk of SEED_PACKINGS) {
    const doc = await PackingMasterModel.findOneAndUpdate(
      { idNo: pk.idNo },
      { $setOnInsert: pk },
      { upsert: true, new: true },
    );
    packingIds.set(pk.idNo, doc._id);
  }

  const shapeIds = new Map<string, Types.ObjectId>();
  for (const sh of SEED_TABLET_SHAPES) {
    const doc = await TabletShapeMasterModel.findOneAndUpdate(
      { idNo: sh.idNo },
      { $setOnInsert: sh },
      { upsert: true, new: true },
    );
    shapeIds.set(sh.idNo, doc._id);
  }

  const mfgIds = new Map<string, Types.ObjectId>();
  for (const mfg of SEED_MANUFACTURERS) {
    const doc = await ManufacturerMasterModel.findOneAndUpdate(
      { name: mfg.name },
      { $setOnInsert: mfg },
      { upsert: true, new: true },
    );
    mfgIds.set(mfg.licenceNo, doc._id);
  }

  const seedProducts = [
    {
      plant: 'Beta' as const,
      productType: 'Tablet' as const,
      isBrandNameAvailable: true,
      brandName: 'VYCEF 250MG',
      genericName: 'Cefuroxime Axetil Tablets 250mg',
      packageStyle: '10 X 10 Alu-Alu',
      packingMasterId: packingIds.get('RENX_2A_044')!,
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
      packingMasterId: packingIds.get('RENX_BL_018')!,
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
      packingMasterId: packingIds.get('HC BLISS REDN 022')!,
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
      packingMasterId: packingIds.get('RENX_2A_044')!,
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

  for (const product of seedProducts) {
    await ProductModel.findOneAndUpdate(
      {
        plant: product.plant,
        genericName: product.genericName,
        packageStyle: product.packageStyle,
      },
      { $setOnInsert: product },
      { upsert: true },
    );
  }
}

const isDirectRun =
  typeof process !== 'undefined' && process.argv[1]?.replace(/\\/g, '/').endsWith('src/db/seed.ts');

if (isDirectRun) {
  connectToDatabase()
    .then(() => runSeed())
    .then(() => {
      console.log('Seed completed cleanly.');
      return disconnectDatabase();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
