import { describe, expect, it } from 'vitest';
import {
  CreateProductBrandInputSchema,
  PLANT_PRODUCT_TYPES,
  ProductListQuerySchema,
} from './products';

const basePackagingNo = {
  monoBox: false,
  hasMotherBox: false,
  hasShrink: false,
  insert: true,
  hasColor: false,
  hasFlavour: false,
  hasBatchNo: false,
  batches: [],
};

describe('Product Master contracts', () => {
  it('exposes exact plant-scoped product types matching plant capability', () => {
    expect(PLANT_PRODUCT_TYPES.Beta).toEqual(['Tablet', 'Capsule', 'Dry Syrup']);
    expect(PLANT_PRODUCT_TYPES.General).toEqual(['Tablet', 'Capsule', 'Liquid', 'External']);
  });

  it('rejects unsupported product types for selected plant', () => {
    const result = CreateProductBrandInputSchema.safeParse({
      plant: 'Beta',
      productType: 'Liquid',
      isBrandNameAvailable: false,
      genericName: 'Paracetamol Oral Suspension',
      packageStyle: '60ML',
      manufacturerId: '659000000000000000000301',
      hasLicenceNo: true,
      hasNeutralCode: true,
      market: 'Domestic',
      mrp: '85.00',
      shelfLifeMonths: 24,
      packagingOptions: basePackagingNo,
    });
    expect(result.success).toBe(false);
  });

  it('requires brandName only when isBrandNameAvailable is true and validates Tablet master links', () => {
    const missingBrand = CreateProductBrandInputSchema.safeParse({
      plant: 'Beta',
      productType: 'Tablet',
      isBrandNameAvailable: true,
      genericName: 'Cefixime 200mg',
      packageStyle: '10x10',
      packingMasterId: '659000000000000000000101',
      tabletShapeMasterId: '659000000000000000000201',
      manufacturerId: '659000000000000000000301',
      hasLicenceNo: true,
      hasNeutralCode: false,
      market: 'Export',
      shelfLifeMonths: 36,
      packagingOptions: basePackagingNo,
    });
    expect(missingBrand.success).toBe(false);

    const validTablet = CreateProductBrandInputSchema.parse({
      plant: 'Beta',
      productType: 'Tablet',
      isBrandNameAvailable: true,
      brandName: 'FIXIMAX 200',
      genericName: 'Cefixime 200mg',
      packageStyle: '10x10',
      packingMasterId: '659000000000000000000101',
      tabletShapeMasterId: '659000000000000000000201',
      manufacturerId: '659000000000000000000301',
      hasLicenceNo: true,
      hasNeutralCode: true,
      market: 'Export',
      shelfLifeMonths: 36,
      packagingOptions: {
        monoBox: true,
        hasMotherBox: true,
        motherBoxNos: 20,
        hasShrink: true,
        shrinkNos: 10,
        insert: true,
        hasColor: true,
        colorName: 'Sunset Yellow',
        hasFlavour: true,
        flavourName: 'Vanilla',
        hasBatchNo: true,
        batches: [{ batchNo: 'BT-2601', mfgDate: '12/2026', expDate: '11/2029' }],
      },
    });
    expect(validTablet.brandName).toBe('FIXIMAX 200');
  });

  it('validates Dry Syrup conditional Plastic Printed cap and Other diameter', () => {
    const missingRemark = CreateProductBrandInputSchema.safeParse({
      plant: 'Beta',
      productType: 'Dry Syrup',
      isBrandNameAvailable: false,
      genericName: 'Amoxicillin Oral Suspension 250mg',
      packageStyle: '100ML',
      bottleSpec: {
        sizeOfBottle: '100ML',
        typeOfBottle: 'HDPE',
        colorOfBottle: 'AMBER',
      },
      drySyrupCapSpec: {
        typeOfCap: 'Plastic',
        plainOrPrinted: 'Printed',
        diameterOfCap: 'Other',
      },
      labelSpec: {
        lengthMm: '110',
        heightMm: '50',
        wfi: false,
      },
      manufacturerId: '659000000000000000000301',
      hasLicenceNo: false,
      hasNeutralCode: true,
      market: 'Export',
      shelfLifeMonths: 36,
      packagingOptions: basePackagingNo,
    });
    expect(missingRemark.success).toBe(false);

    const validDrySyrup = CreateProductBrandInputSchema.parse({
      plant: 'Beta',
      productType: 'Dry Syrup',
      isBrandNameAvailable: true,
      brandName: 'AFRIMOX 250MG DRY SYRUP',
      genericName: 'Amoxicillin Oral Suspension 250mg',
      packageStyle: '100ML',
      bottleSpec: {
        sizeOfBottle: '100ML',
        typeOfBottle: 'HDPE',
        colorOfBottle: 'CLEAR',
      },
      drySyrupCapSpec: {
        typeOfCap: 'Plastic',
        plainOrPrinted: 'Printed',
        printedRemark: 'Child lock logo',
        diameterOfCap: '28',
      },
      labelSpec: {
        lengthMm: '110',
        heightMm: '50',
        wfi: false,
      },
      manufacturerId: '659000000000000000000304',
      hasLicenceNo: false,
      hasNeutralCode: true,
      market: 'Export',
      shelfLifeMonths: 36,
      packagingOptions: basePackagingNo,
    });
    expect(validDrySyrup.drySyrupCapSpec?.diameterOfCap).toBe('28');
  });

  it('validates General Liquid and External (Gel vs Lotion) conditional specs & batch format', () => {
    const validLiquid = CreateProductBrandInputSchema.parse({
      plant: 'General',
      productType: 'Liquid',
      isBrandNameAvailable: false,
      genericName: 'Paracetamol Suspension',
      packageStyle: '60ML',
      bottleSpec: {
        sizeOfBottle: '60ML',
        typeOfBottle: 'PET',
        colorOfBottle: 'Amber',
      },
      sealingCapSpec: {
        typeOfCap: 'ROPP',
        remark: '25mm gold',
      },
      measuringCapSpec: {
        measuringCapColor: 'Clear',
        diameterOfMeasuringCap: '25',
      },
      labelSpec: {
        lengthMm: '95',
        heightMm: '42',
      },
      manufacturerId: '659000000000000000000301',
      hasLicenceNo: true,
      hasNeutralCode: true,
      market: 'Domestic',
      mrp: '120.00',
      shelfLifeMonths: 24,
      packagingOptions: basePackagingNo,
    });
    expect(validLiquid.productType).toBe('Liquid');

    const validGel = CreateProductBrandInputSchema.parse({
      plant: 'General',
      productType: 'External',
      isBrandNameAvailable: true,
      brandName: 'DICLOREL GEL',
      genericName: 'Diclofenac Diethylamine Gel',
      packageStyle: '30GM',
      externalSpec: {
        externalProperty: 'Gel',
        containerType: 'Lamitube',
      },
      manufacturerId: '659000000000000000000301',
      hasLicenceNo: true,
      hasNeutralCode: true,
      market: 'Domestic',
      mrp: '95.00',
      shelfLifeMonths: 24,
      packagingOptions: basePackagingNo,
    });
    expect(validGel.externalSpec?.containerType).toBe('Lamitube');

    const validLotion = CreateProductBrandInputSchema.parse({
      plant: 'General',
      productType: 'External',
      isBrandNameAvailable: false,
      genericName: 'Calamine Lotion',
      packageStyle: '100ML',
      externalSpec: {
        externalProperty: 'Lotion',
      },
      bottleSpec: {
        sizeOfBottle: '100ML',
        typeOfBottle: 'HDPE',
        colorOfBottle: 'White',
      },
      lotionCapSpec: {
        typeOfCap: 'Plastic',
      },
      labelSpec: {
        lengthMm: '110',
        heightMm: '55',
      },
      manufacturerId: '659000000000000000000301',
      hasLicenceNo: false,
      hasNeutralCode: true,
      market: 'Export',
      shelfLifeMonths: 36,
      packagingOptions: basePackagingNo,
    });
    expect(validLotion.externalSpec?.externalProperty).toBe('Lotion');

    const badBatchDate = CreateProductBrandInputSchema.safeParse({
      ...validGel,
      packagingOptions: {
        ...basePackagingNo,
        hasBatchNo: true,
        batches: [{ batchNo: 'B1', mfgDate: '2026-12', expDate: '11/2028' }],
      },
    });
    expect(badBatchDate.success).toBe(false);

    expect(ProductListQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
      plant: 'All',
    });
  });

  it('rejects missing required fields across Capsule, Tablet, Dry Syrup, Liquid, External, and Packaging branches', () => {
    const baseCommon = {
      plant: 'Beta' as const,
      isBrandNameAvailable: false,
      genericName: 'Amoxicillin',
      packageStyle: '10x10',
      manufacturerId: '659000000000000000000301',
      hasLicenceNo: true,
      hasNeutralCode: false,
      market: 'Domestic' as const,
      mrp: '110.00',
      shelfLifeMonths: 24 as const,
      packagingOptions: basePackagingNo,
    };

    // Missing Domestic MRP rejected
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        productType: 'Tablet',
        packingMasterId: '659000000000000000000101',
        tabletShapeMasterId: '659000000000000000000201',
        mrp: '',
      }).success,
    ).toBe(false);

    // Capsule + Mono box Yes requires Number of capsules (monoBoxQty)
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        productType: 'Capsule',
        capsuleSize: 'Size 2',
        capsuleColor: 'Blue',
        packingMasterId: '659000000000000000000101',
        packagingOptions: { ...basePackagingNo, monoBox: true },
      }).success,
    ).toBe(false);

    // Missing Tablet packingMasterId & tabletShapeMasterId
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        productType: 'Tablet',
      }).success,
    ).toBe(false);

    // Valid Capsule & Capsule missing fields
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        productType: 'Capsule',
      }).success,
    ).toBe(false);

    expect(
      CreateProductBrandInputSchema.parse({
        ...baseCommon,
        productType: 'Capsule',
        capsuleSize: 'Size 0',
        capsuleColor: 'Red/White',
        capsuleRemark: 'Hard gelatin',
        packingMasterId: '659000000000000000000101',
      }).capsuleSize,
    ).toBe('Size 0');

    // Dry Syrup missing specs, missing plastic fields, missing custom diameter, missing WFI
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        productType: 'Dry Syrup',
      }).success,
    ).toBe(false);

    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        productType: 'Dry Syrup',
        bottleSpec: { sizeOfBottle: '60ML', typeOfBottle: 'Glass', colorOfBottle: 'Amber' },
        drySyrupCapSpec: { typeOfCap: 'Plastic' },
        labelSpec: { lengthMm: '90', heightMm: '40' },
      }).success,
    ).toBe(false);

    // Liquid missing bottle/sealing/measuring/label/customDiameter
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        plant: 'General',
        productType: 'Liquid',
        measuringCapSpec: { measuringCapColor: 'Clear', diameterOfMeasuringCap: 'Other' },
      }).success,
    ).toBe(false);

    // External missing externalSpec, Lotion missing specs, Gel missing containerType
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        plant: 'General',
        productType: 'External',
      }).success,
    ).toBe(false);
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        plant: 'General',
        productType: 'External',
        externalSpec: { externalProperty: 'Gel' },
      }).success,
    ).toBe(false);
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        plant: 'General',
        productType: 'External',
        externalSpec: { externalProperty: 'Lotion' },
      }).success,
    ).toBe(false);

    // Packaging options missing motherBoxNos, shrinkNos, colorName, flavourName, batches
    expect(
      CreateProductBrandInputSchema.safeParse({
        ...baseCommon,
        productType: 'Capsule',
        capsuleSize: 'Size 0',
        capsuleColor: 'White',
        packingMasterId: '659000000000000000000101',
        packagingOptions: {
          monoBox: true,
          hasMotherBox: true,
          hasShrink: true,
          insert: true,
          hasColor: true,
          hasFlavour: true,
          hasBatchNo: true,
          batches: [],
        },
      }).success,
    ).toBe(false);

    // Friendly human-readable select messages instead of Zod's default enum errors
    const emptySelects = CreateProductBrandInputSchema.safeParse({
      plant: '',
      productType: '',
      isBrandNameAvailable: false,
      genericName: 'Paracetamol',
      packageStyle: '10x10',
      manufacturerId: '',
      hasLicenceNo: true,
      hasNeutralCode: false,
      packagingOptions: basePackagingNo,
    });
    expect(emptySelects.success).toBe(false);
    if (!emptySelects.success) {
      const messages = emptySelects.error.issues.map((i) => i.message);
      expect(messages).toContain('Please select a plant');
      expect(messages).toContain('Please select a product type');
      expect(messages).toContain('Please select a manufacturer');
      expect(messages).toContain('Please select a market');
      expect(messages).toContain('Please select shelf life');
      expect(messages.join(' ')).not.toMatch(/Invalid enum value/i);
    }
  });
});
