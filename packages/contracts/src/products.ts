import { z } from 'zod';
import {
  OBJECT_ID_REGEX,
  PaginationQuerySchema,
  PlantFilterSchema,
  PlantSchema,
  SafeSearchStringSchema,
} from './common.js';

export const ProductTypeSchema = z.enum(['Tablet', 'Capsule', 'Dry Syrup', 'Liquid', 'External'], {
  errorMap: () => ({ message: 'Please select a product type' }),
});
export type ProductType = z.infer<typeof ProductTypeSchema>;

export const PLANT_PRODUCT_TYPES: Record<'Beta' | 'General', readonly ProductType[]> = {
  Beta: ['Tablet', 'Capsule', 'Dry Syrup'],
  General: ['Tablet', 'Capsule', 'Liquid', 'External'],
};

export const BottleTypeSchema = z.enum(['Glass', 'HDPE', 'PET'], {
  errorMap: () => ({ message: 'Please select bottle type' }),
});
export type BottleType = z.infer<typeof BottleTypeSchema>;

export const CapTypeSchema = z.enum(['Plastic', 'ROPP'], {
  errorMap: () => ({ message: 'Please select cap type' }),
});
export type CapType = z.infer<typeof CapTypeSchema>;

export const CapPrintModeSchema = z.enum(['Plain', 'Printed'], {
  errorMap: () => ({ message: 'Please select Plain or Printed' }),
});
export type CapPrintMode = z.infer<typeof CapPrintModeSchema>;

export const CapDiameterSchema = z.enum(['25', '28', 'Other'], {
  errorMap: () => ({ message: 'Please select diameter of cap' }),
});
export type CapDiameter = z.infer<typeof CapDiameterSchema>;

export const ExternalPropertySchema = z.enum(['Gel', 'Cream', 'Ointment', 'Lotion'], {
  errorMap: () => ({ message: 'Please select external property' }),
});
export type ExternalProperty = z.infer<typeof ExternalPropertySchema>;

export const ExternalContainerTypeSchema = z.enum(['Lamitube', 'Jar'], {
  errorMap: () => ({ message: 'Please select container type' }),
});
export type ExternalContainerType = z.infer<typeof ExternalContainerTypeSchema>;

export const MarketTypeSchema = z.enum(['Domestic', 'Export'], {
  errorMap: () => ({ message: 'Please select a market' }),
});
export type MarketType = z.infer<typeof MarketTypeSchema>;

export const SHELF_LIFE_MONTHS_OPTIONS = [12, 18, 24, 36, 48] as const;
export const ShelfLifeMonthsSchema = z.union(
  [z.literal(12), z.literal(18), z.literal(24), z.literal(36), z.literal(48)],
  { errorMap: () => ({ message: 'Please select shelf life' }) },
);
export type ShelfLifeMonths = z.infer<typeof ShelfLifeMonthsSchema>;

export const ProductStatusSchema = z.enum(['active', 'inactive']);
export type ProductStatus = z.infer<typeof ProductStatusSchema>;

export const MfgExpDateSchema = z
  .string()
  .trim()
  .regex(/^(0[1-9]|1[0-2])\/\d{4}$/, 'Enter month and year in MM/YYYY format');

export const PackingMasterDtoSchema = z.object({
  id: z.string().min(1),
  idNo: z.string().min(1),
  packingType: z.string().min(1),
  packSizeMm: z.string().min(1),
  printedFoilSizeMm: z.string().min(1),
  baseFoilSizeMm: z.string().min(1),
  printedFoilPerKg: z.string().min(1),
  baseFoilPerKg: z.string().min(1),
});
export type PackingMasterDto = z.infer<typeof PackingMasterDtoSchema>;

export const TabletShapeMasterDtoSchema = z.object({
  id: z.string().min(1),
  idNo: z.string().min(1),
  shape: z.string().min(1),
  size: z.string().min(1),
});
export type TabletShapeMasterDto = z.infer<typeof TabletShapeMasterDtoSchema>;

export const ManufacturerMasterDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  neutralCode: z.string().min(1),
  licenceNo: z.string().min(1),
});
export type ManufacturerMasterDto = z.infer<typeof ManufacturerMasterDtoSchema>;

export const ProductLookupsDtoSchema = z.object({
  packings: z.array(PackingMasterDtoSchema),
  tabletShapes: z.array(TabletShapeMasterDtoSchema),
  manufacturers: z.array(ManufacturerMasterDtoSchema),
});
export type ProductLookupsDto = z.infer<typeof ProductLookupsDtoSchema>;

export const BottleSpecSchema = z
  .object({
    sizeOfBottle: z.string().trim().min(1, 'Size of bottle is required').max(60),
    typeOfBottle: BottleTypeSchema,
    colorOfBottle: z.string().trim().min(1, 'Color of bottle is required').max(60),
    bottleRemark: z.string().trim().max(200).optional(),
  })
  .strict();

export const DrySyrupCapSpecSchema = z
  .object({
    typeOfCap: CapTypeSchema,
    plainOrPrinted: CapPrintModeSchema.optional(),
    printedRemark: z.string().trim().max(200).optional(),
    diameterOfCap: CapDiameterSchema.optional(),
    customDiameter: z.string().trim().max(40).optional(),
  })
  .strict();

export const SealingCapSpecSchema = z
  .object({
    typeOfCap: CapTypeSchema,
    remark: z.string().trim().max(200).optional(),
  })
  .strict();

export const MeasuringCapSpecSchema = z
  .object({
    measuringCapColor: z.string().trim().min(1, 'Measuring cap color is required').max(60),
    diameterOfMeasuringCap: CapDiameterSchema,
    customDiameter: z.string().trim().max(40).optional(),
    remark: z.string().trim().max(200).optional(),
  })
  .strict();

export const LotionCapSpecSchema = z
  .object({
    typeOfCap: CapTypeSchema,
  })
  .strict();

export const LabelSpecSchema = z
  .object({
    lengthMm: z.string().trim().min(1, 'Label length (MM) is required').max(30),
    heightMm: z.string().trim().min(1, 'Label height (MM) is required').max(30),
    wfi: z.boolean().optional(),
  })
  .strict();

export const ExternalSpecSchema = z
  .object({
    externalProperty: ExternalPropertySchema,
    containerType: ExternalContainerTypeSchema.optional(),
  })
  .strict();

export const ProductBatchItemSchema = z
  .object({
    batchNo: z.string().trim().min(1, 'Batch no. is required').max(60),
    mfgDate: MfgExpDateSchema,
    expDate: MfgExpDateSchema,
  })
  .strict();

export const PackagingOptionsSchema = z
  .object({
    monoBox: z.boolean(),
    monoBoxQty: z.coerce.number().int().min(1).max(100000).optional(),
    hasMotherBox: z.boolean(),
    motherBoxNos: z.coerce.number().int().min(1).max(100000).optional(),
    hasShrink: z.boolean(),
    shrinkNos: z.coerce.number().int().min(1).max(100000).optional(),
    insert: z.boolean(),
    hasColor: z.boolean(),
    colorName: z.string().trim().max(80).optional(),
    hasFlavour: z.boolean(),
    flavourName: z.string().trim().max(80).optional(),
    hasBatchNo: z.boolean(),
    batches: z.array(ProductBatchItemSchema).max(20).default([]),
  })
  .strict();

const ProductBrandCoreSchema = z
  .object({
    plant: PlantSchema,
    productType: ProductTypeSchema,
    isBrandNameAvailable: z.boolean(),
    brandName: z.string().trim().max(120).nullable().optional(),
    genericName: z.string().trim().min(1, 'Generic name is required').max(160),
    packageStyle: z.string().trim().min(1, 'Package style is required').max(80),

    // Tablet & Capsule master references
    packingMasterId: z
      .string()
      .regex(OBJECT_ID_REGEX, 'Please select packing type & size')
      .optional(),
    tabletShapeMasterId: z
      .string()
      .regex(OBJECT_ID_REGEX, 'Please select tablet shape & size')
      .optional(),

    // Capsule-only specs
    capsuleSize: z.string().trim().max(60).optional(),
    capsuleColor: z.string().trim().max(80).optional(),
    capsuleRemark: z.string().trim().max(200).optional(),

    // Dry Syrup / Liquid / External Lotion specs
    bottleSpec: BottleSpecSchema.optional(),
    drySyrupCapSpec: DrySyrupCapSpecSchema.optional(),
    sealingCapSpec: SealingCapSpecSchema.optional(),
    measuringCapSpec: MeasuringCapSpecSchema.optional(),
    lotionCapSpec: LotionCapSpecSchema.optional(),
    labelSpec: LabelSpecSchema.optional(),
    externalSpec: ExternalSpecSchema.optional(),

    // Manufacturer & compliance disclosures
    manufacturerId: z
      .string()
      .min(1, 'Please select a manufacturer')
      .regex(OBJECT_ID_REGEX, 'Please select a valid manufacturer'),
    hasLicenceNo: z.boolean(),
    hasNeutralCode: z.boolean(),

    // Market & Shelf Life
    market: MarketTypeSchema,
    mrp: z.string().trim().max(40).nullable().optional(),
    shelfLifeMonths: ShelfLifeMonthsSchema,

    // Packaging Options
    packagingOptions: PackagingOptionsSchema,
  })
  .strict();

function validateProductBrandRules(
  data: z.infer<typeof ProductBrandCoreSchema>,
  ctx: z.RefinementCtx,
): void {
  const allowedTypes = PLANT_PRODUCT_TYPES[data.plant];
  if (!allowedTypes.includes(data.productType)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['productType'],
      message: `${data.productType} is not supported for ${data.plant} plant.`,
    });
  }

  if (data.isBrandNameAvailable && (!data.brandName || !data.brandName.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['brandName'],
      message: 'Brand name is required when brand name is available.',
    });
  }

  if (data.productType === 'Tablet') {
    if (!data.packingMasterId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['packingMasterId'],
        message: 'Packing type & size is required for Tablet products.',
      });
    }
    if (!data.tabletShapeMasterId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['tabletShapeMasterId'],
        message: 'Tablet shape & size is required for Tablet products.',
      });
    }
  }

  if (data.productType === 'Capsule') {
    if (!data.capsuleSize?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['capsuleSize'],
        message: 'Capsule size is required.',
      });
    }
    if (!data.capsuleColor?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['capsuleColor'],
        message: 'Capsule color is required.',
      });
    }
    if (!data.packingMasterId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['packingMasterId'],
        message: 'Packing type & size is required for Capsule products.',
      });
    }
  }

  if (data.productType === 'Dry Syrup') {
    if (!data.bottleSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bottleSpec'],
        message: 'Bottle specification is required for Dry Syrup.',
      });
    }
    if (!data.drySyrupCapSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['drySyrupCapSpec'],
        message: 'Cap specification is required for Dry Syrup.',
      });
    } else if (data.drySyrupCapSpec.typeOfCap === 'Plastic') {
      if (!data.drySyrupCapSpec.plainOrPrinted) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['drySyrupCapSpec', 'plainOrPrinted'],
          message: 'Select Plain or Printed for Plastic cap.',
        });
      }
      if (
        data.drySyrupCapSpec.plainOrPrinted === 'Printed' &&
        !data.drySyrupCapSpec.printedRemark?.trim()
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['drySyrupCapSpec', 'printedRemark'],
          message: 'Remark for printed cap is required.',
        });
      }
      if (!data.drySyrupCapSpec.diameterOfCap) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['drySyrupCapSpec', 'diameterOfCap'],
          message: 'Diameter of cap is required.',
        });
      } else if (
        data.drySyrupCapSpec.diameterOfCap === 'Other' &&
        !data.drySyrupCapSpec.customDiameter?.trim()
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['drySyrupCapSpec', 'customDiameter'],
          message: 'Enter custom diameter when Other is selected.',
        });
      }
    }
    if (!data.labelSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['labelSpec'],
        message: 'Label specification is required for Dry Syrup.',
      });
    } else if (data.labelSpec.wfi === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['labelSpec', 'wfi'],
        message: 'Select WFI Yes or No.',
      });
    }
  }

  if (data.productType === 'Liquid') {
    if (!data.bottleSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bottleSpec'],
        message: 'Bottle specification is required for Liquid.',
      });
    }
    if (!data.sealingCapSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sealingCapSpec'],
        message: 'Ceiling cap specification is required for Liquid.',
      });
    }
    if (!data.measuringCapSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['measuringCapSpec'],
        message: 'Measuring cap specification is required for Liquid.',
      });
    } else if (
      data.measuringCapSpec.diameterOfMeasuringCap === 'Other' &&
      !data.measuringCapSpec.customDiameter?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['measuringCapSpec', 'customDiameter'],
        message: 'Custom measuring cap diameter is required.',
      });
    }
    if (!data.labelSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['labelSpec'],
        message: 'Label specification is required for Liquid.',
      });
    }
  }

  if (data.productType === 'External') {
    if (!data.externalSpec) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['externalSpec'],
        message: 'External property is required.',
      });
    } else if (data.externalSpec.externalProperty === 'Lotion') {
      if (!data.bottleSpec) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bottleSpec'],
          message: 'Bottle specification is required for Lotion.',
        });
      }
      if (!data.lotionCapSpec) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lotionCapSpec'],
          message: 'Cap specification is required for Lotion.',
        });
      }
      if (!data.labelSpec) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['labelSpec'],
          message: 'Label specification is required for Lotion.',
        });
      }
    } else if (!data.externalSpec.containerType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['externalSpec', 'containerType'],
        message: 'Select container type (Lamitube or Jar).',
      });
    }
  }

  if (data.market === 'Domestic' && (!data.mrp || !data.mrp.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['mrp'],
      message: 'MRP is required for Domestic market.',
    });
  }

  const pkg = data.packagingOptions;
  if (data.productType === 'Capsule' && pkg.monoBox && (!pkg.monoBoxQty || pkg.monoBoxQty < 1)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['packagingOptions', 'monoBoxQty'],
      message: 'Number of capsules is required when Mono box is Yes.',
    });
  }
  if (pkg.hasMotherBox && (!pkg.motherBoxNos || pkg.motherBoxNos < 1)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['packagingOptions', 'motherBoxNos'],
      message: 'No. of nos in one mother box is required.',
    });
  }
  if (pkg.hasShrink && (!pkg.shrinkNos || pkg.shrinkNos < 1)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['packagingOptions', 'shrinkNos'],
      message: 'No. of nos in one shrink is required.',
    });
  }
  if (pkg.hasColor && !pkg.colorName?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['packagingOptions', 'colorName'],
      message: 'Color name is required.',
    });
  }
  if (pkg.hasFlavour && !pkg.flavourName?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['packagingOptions', 'flavourName'],
      message: 'Flavour name is required.',
    });
  }
  if (pkg.hasBatchNo && pkg.batches.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['packagingOptions', 'batches'],
      message: 'Add at least one batch entry.',
    });
  }
}

export const CreateProductBrandInputSchema =
  ProductBrandCoreSchema.superRefine(validateProductBrandRules);
export type CreateProductBrandInput = z.infer<typeof CreateProductBrandInputSchema>;

export const UpdateProductBrandInputSchema = ProductBrandCoreSchema.extend({
  version: z.number().int().min(0),
})
  .strict()
  .superRefine(validateProductBrandRules);
export type UpdateProductBrandInput = z.infer<typeof UpdateProductBrandInputSchema>;

export const UpdateProductStatusInputSchema = z
  .object({
    status: ProductStatusSchema,
  })
  .strict();
export type UpdateProductStatusInput = z.infer<typeof UpdateProductStatusInputSchema>;

export const ProductListQuerySchema = PaginationQuerySchema.extend({
  search: SafeSearchStringSchema.optional(),
  plant: PlantFilterSchema,
  productType: ProductTypeSchema.optional(),
  market: MarketTypeSchema.optional(),
  status: ProductStatusSchema.optional(),
}).strict();
export type ProductListQuery = z.infer<typeof ProductListQuerySchema>;

export const ProductBrandDtoSchema = z.object({
  id: z.string().min(1),
  plant: PlantSchema,
  productType: ProductTypeSchema,
  isBrandNameAvailable: z.boolean(),
  brandName: z.string().nullable(),
  genericName: z.string().min(1),
  packageStyle: z.string().min(1),
  packingMaster: PackingMasterDtoSchema.nullable(),
  tabletShapeMaster: TabletShapeMasterDtoSchema.nullable(),
  capsuleSize: z.string().nullable(),
  capsuleColor: z.string().nullable(),
  capsuleRemark: z.string().nullable(),
  bottleSpec: BottleSpecSchema.nullable(),
  drySyrupCapSpec: DrySyrupCapSpecSchema.nullable(),
  sealingCapSpec: SealingCapSpecSchema.nullable(),
  measuringCapSpec: MeasuringCapSpecSchema.nullable(),
  lotionCapSpec: LotionCapSpecSchema.nullable(),
  labelSpec: LabelSpecSchema.nullable(),
  externalSpec: ExternalSpecSchema.nullable(),
  manufacturer: ManufacturerMasterDtoSchema,
  hasLicenceNo: z.boolean(),
  hasNeutralCode: z.boolean(),
  market: MarketTypeSchema,
  mrp: z.string().nullable().default(null),
  shelfLifeMonths: ShelfLifeMonthsSchema,
  packagingOptions: PackagingOptionsSchema,
  status: ProductStatusSchema,
  version: z.number().int().min(0),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});
export type ProductBrandDto = z.infer<typeof ProductBrandDtoSchema>;
