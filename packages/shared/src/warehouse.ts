import { z } from 'zod';
import { isValidCnpj, onlyDigits } from './brazil.js';
import {
  warehouseCodeSchema,
  warehouseManualCodeInputSchema,
} from './common.js';

export const companyUnitTypeSchema = z.enum(['MATRIZ', 'FILIAL', 'UNIDADE']);
export type CompanyUnitType = z.infer<typeof companyUnitTypeSchema>;

export const COMPANY_UNIT_TYPE_LABELS: Record<CompanyUnitType, string> = {
  MATRIZ: 'Matriz',
  FILIAL: 'Filial',
  UNIDADE: 'Unidade',
};

export const companyUnitModulePermissionsSchema = z.record(
  z.string(),
  z.unknown(),
);
export type CompanyUnitModulePermissions = z.infer<
  typeof companyUnitModulePermissionsSchema
>;

export const warehouseStatusSchema = z.enum([
  'DISPONIVEL',
  'MANUTENCAO',
  'AVARIADO',
  'BAIXADO',
]);

export const warehouseIntegrityStatusSchema = z.enum([
  'COMPLETO',
  'INCOMPLETO',
  'AVARIADO',
]);

export const warehouseItemKindSchema = z.enum(['EQUIPAMENTO']);

export const warehouseEquipmentModeSchema = z.enum(['INDIVIDUAL', 'EM_CASE']);

export const warehouseCaseTypeSchema = z.enum([
  'INDIVIDUAL',
  'MULTIPLO_IGUAL',
  'MULTIPLO_MISTO',
]);

export const warehouseHistoryActionSchema = z.enum([
  'CREATED',
  'UPDATED',
  'STATUS_CHANGED',
  'LINKED_TO_CASE',
  'UNLINKED_FROM_CASE',
  'RETIRED',
  'INTEGRITY_CHANGED',
  'ALLOCATED',
  'DEALLOCATED',
  'CHECKED_OUT',
  'CHECKED_IN',
  'DAMAGED_IN_EVENT',
]);

const optionalText = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .transform((value) => (value === null || value === '' ? null : value))
    .optional();

const optionalQueryText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const nullableWeight = z
  .union([z.number().min(0).max(999_999), z.string(), z.null()])
  .transform((value) => {
    if (value === null || value === '') return null;
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  })
  .optional();

const nullableDimension = z
  .union([z.number(), z.string(), z.null()])
  .transform((value) => {
    if (value === null) return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    const parsed =
      typeof value === 'number'
        ? value
        : Number(value.trim().replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  })
  .refine(
    (value) =>
      value === null ||
      (Number.isFinite(value) && value > 0 && value <= 999_999.99),
    {
      message: 'Informe uma dimensão positiva em centímetros (até 999999.99).',
    },
  )
  .optional();

const booleanQuery = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

const pageQuery = z.coerce.number().int().min(1).default(1);
const pageSizeQuery = z.coerce.number().int().min(1).max(100).default(25);

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Informe uma cor hexadecimal válida (#RRGGBB).');

const optionalIsoDateString = z
  .union([
    z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida (AAAA-MM-DD).'),
    z.literal(''),
    z.null(),
  ])
  .transform((value) => (value === null || value === '' ? null : value))
  .optional();

export const warehouseCategorySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  prefix: z.string().min(2).max(8),
  color: hexColorSchema,
  description: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const warehouseCategoryCreateRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da categoria.').max(120),
  prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9]{2,8}$/,
      'Use de 2 a 8 caracteres alfanuméricos no prefixo (A-Z e 0-9).',
    ),
  color: hexColorSchema.default('#f59e0b'),
  description: optionalText(2_000),
});

export const warehouseCategoryUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    prefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        /^[A-Z0-9]{2,8}$/,
        'Use de 2 a 8 caracteres alfanuméricos no prefixo (A-Z e 0-9).',
      )
      .optional(),
    color: hexColorSchema.optional(),
    description: optionalText(2_000),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const warehouseCategoriesResponseSchema = z.object({
  categories: z.array(warehouseCategorySchema),
});

export const warehouseModelsQuerySchema = z.object({
  categoryId: z.uuid().optional(),
  unitId: z.uuid().optional(),
  q: z.string().trim().max(200).optional(),
  isActive: z.enum(['all', 'true', 'false']).default('true'),
  itemKind: warehouseItemKindSchema.optional(),
  equipmentMode: warehouseEquipmentModeSchema.optional(),
  trackByAsset: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

export const warehouseBundleListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  includeArchived: booleanQuery,
});

export const warehouseCategoryResponseSchema = z.object({
  category: warehouseCategorySchema,
});

export const warehouseContactUserSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  phone: z.string().nullable(),
  isActive: z.boolean(),
});

export const warehouseReferenceSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  city: z.string().min(1),
  state: z.string().min(1),
  addressSummary: z.string().min(1),
});

export const warehouseLocationSchema = warehouseReferenceSchema.extend({
  unitType: companyUnitTypeSchema,
  hasWarehouse: z.boolean(),
  isCostCenter: z.boolean(),
  costCenterCode: z.string().nullable(),
  cnpj: z.string().nullable(),
  zipCode: z.string().nullable(),
  stateId: z.number().int().positive(),
  stateUf: z.string().min(2).max(2),
  stateName: z.string().min(1),
  cityId: z.number().int().positive(),
  cityName: z.string().min(1),
  street: z.string().min(1),
  number: z.string().nullable(),
  neighborhood: z.string().min(1),
  complement: z.string().nullable(),
  notes: z.string().nullable(),
  isActive: z.boolean(),
  contacts: z.array(warehouseContactUserSchema),
  assetCount: z.number().int().nonnegative(),
  caseCount: z.number().int().nonnegative(),
  userCount: z.number().int().nonnegative(),
  createdBy: z
    .object({ id: z.uuid(), name: z.string().min(1) })
    .nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const companyUnitUsersResponseSchema = z.object({
  unitId: z.uuid(),
  users: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string().min(1),
      email: z.string().min(1),
      isActive: z.boolean(),
      linked: z.boolean(),
      canAccessWarehouse: z.boolean(),
      modulePermissions: companyUnitModulePermissionsSchema,
    }),
  ),
});

export const companyUnitUsersUpdateItemSchema = z.object({
  userId: z.uuid(),
  canAccessWarehouse: z.boolean().default(true),
  modulePermissions: companyUnitModulePermissionsSchema.optional(),
});

export const companyUnitUsersUpdateRequestSchema = z.object({
  users: z
    .array(companyUnitUsersUpdateItemSchema)
    .max(1000)
    .transform((items) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        if (seen.has(item.userId)) return false;
        seen.add(item.userId);
        return true;
      });
    }),
});

export const userCompanyUnitsResponseSchema = z.object({
  userId: z.uuid(),
  units: z.array(
    z.object({
      unitId: z.uuid(),
      name: z.string().min(1),
      unitType: companyUnitTypeSchema,
      hasWarehouse: z.boolean(),
      isCostCenter: z.boolean(),
      isActive: z.boolean(),
      linked: z.boolean(),
      canAccessWarehouse: z.boolean(),
      modulePermissions: companyUnitModulePermissionsSchema,
    }),
  ),
});

export const userCompanyUnitsUpdateItemSchema = z.object({
  unitId: z.uuid(),
  canAccessWarehouse: z.boolean().default(true),
  modulePermissions: companyUnitModulePermissionsSchema.optional(),
});

export const userCompanyUnitsUpdateRequestSchema = z.object({
  units: z
    .array(userCompanyUnitsUpdateItemSchema)
    .max(500)
    .transform((items) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        if (seen.has(item.unitId)) return false;
        seen.add(item.unitId);
        return true;
      });
    }),
});

export const warehouseUserUnitSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  unitType: companyUnitTypeSchema,
  city: z.string().min(1),
  state: z.string().min(1),
  addressSummary: z.string().min(1),
  caseCount: z.number().int().nonnegative(),
  assetCount: z.number().int().nonnegative(),
});

export const warehouseMyUnitsResponseSchema = z.object({
  units: z.array(warehouseUserUnitSchema),
});

export const warehouseUnitContextQuerySchema = z.object({
  unitId: z.uuid().optional(),
});

export const companyUnitsResponseSchema = z.object({
  units: z.array(warehouseLocationSchema),
});

export const companyUnitResponseSchema = z.object({
  unit: warehouseLocationSchema,
});

export const warehouseLocationQuerySchema = z.object({
  q: optionalQueryText,
  isActive: z.enum(['all', 'true', 'false']).default('all'),
  unitType: companyUnitTypeSchema.optional(),
  hasWarehouse: booleanQuery,
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const warehouseContactOptionsQuerySchema = z.object({
  q: optionalQueryText,
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const warehouseContactOptionsResponseSchema = z.object({
  users: z.array(warehouseContactUserSchema),
});

export const warehousesResponseSchema = z.object({
  warehouses: z.array(warehouseLocationSchema),
});

export const warehouseResponseSchema = z.object({
  warehouse: warehouseLocationSchema,
});

const warehouseAddressInputSchema = z.object({
  addressZipCode: optionalText(12),
  addressStateId: z.coerce.number().int().positive(),
  addressCityId: z.coerce.number().int().positive(),
  addressStreet: z.string().trim().min(1, 'Informe a rua.').max(200),
  addressNumber: optionalText(30),
  addressNeighborhood: z
    .string()
    .trim()
    .min(1, 'Informe o bairro.')
    .max(120),
  addressComplement: optionalText(120),
});

const warehouseContactIdsSchema = z
  .array(z.uuid())
  .max(50)
  .default([])
  .transform((ids) => [...new Set(ids)]);

const nullableCnpjInputSchema = z
  .union([z.string().trim().max(24), z.null()])
  .transform((value) => (value === null ? null : onlyDigits(value) || null))
  .refine((value) => value === null || isValidCnpj(value), {
    message: 'CNPJ inválido.',
  });

const warehouseAddressUpdateInputSchema = z.object({
  addressZipCode: optionalText(12),
  addressStateId: z.coerce.number().int().positive().optional(),
  addressCityId: z.coerce.number().int().positive().optional(),
  addressStreet: z
    .string()
    .trim()
    .min(1, 'Informe a rua.')
    .max(200)
    .optional(),
  addressNumber: optionalText(30),
  addressNeighborhood: z
    .string()
    .trim()
    .min(1, 'Informe o bairro.')
    .max(120)
    .optional(),
  addressComplement: optionalText(120),
});

export const warehouseLocationCreateRequestSchema =
  warehouseAddressInputSchema.extend({
    name: z.string().trim().min(2, 'Informe o nome da unidade.').max(160),
    unitType: companyUnitTypeSchema.default('FILIAL'),
    hasWarehouse: z.boolean().default(true),
    isCostCenter: z.boolean().default(false),
    costCenterCode: optionalText(40),
    cnpj: nullableCnpjInputSchema.optional().default(null),
    isActive: z.boolean().optional(),
    notes: optionalText(5_000),
    contactUserIds: warehouseContactIdsSchema,
  });

export const warehouseLocationUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    unitType: companyUnitTypeSchema.optional(),
    hasWarehouse: z.boolean().optional(),
    isCostCenter: z.boolean().optional(),
    costCenterCode: optionalText(40),
    cnpj: nullableCnpjInputSchema.optional(),
    isActive: z.boolean().optional(),
    ...warehouseAddressUpdateInputSchema.shape,
    notes: optionalText(5_000),
    contactUserIds: z
      .array(z.uuid())
      .max(50)
      .transform((ids) => [...new Set(ids)])
      .optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const warehouseArchiveRequestSchema = z.object({
  isActive: z.boolean(),
});

export const warehouseAssetCountsSchema = z.object({
  total: z.number().int().nonnegative(),
  available: z.number().int().nonnegative(),
  maintenance: z.number().int().nonnegative(),
  damaged: z.number().int().nonnegative(),
  retired: z.number().int().nonnegative(),
});

export const warehouseItemModelSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  categoryName: z.string().min(1),
  categoryPrefix: z.string().min(1),
  categoryColor: hexColorSchema,
  warehouseId: z.uuid().nullable(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  unitType: companyUnitTypeSchema.nullable(),
  name: z.string().min(1),
  brand: z.string().nullable(),
  modelCode: z.string().nullable(),
  itemKind: warehouseItemKindSchema,
  trackByAsset: z.boolean(),
  bulkCode: z.string().nullable().default(null),
  code: z.string().nullable().default(null),
  qrPayload: z.string().nullable().default(null),
  bulkStockQuantity: z.number().int().nonnegative(),
  stockQuantity: z.number().int().nonnegative().default(0),
  availableStockQuantity: z.number().int().nonnegative().default(0),
  totalCount: z.number().int().nonnegative().default(0),
  standaloneTotalCount: z.number().int().nonnegative().default(0),
  availableForReservationCount: z.number().int().nonnegative().default(0),
  inCasesCount: z.number().int().nonnegative().default(0),
  inMaintenanceCount: z.number().int().nonnegative().default(0),
  allocatedStandaloneCount: z.number().int().nonnegative().default(0),
  description: z.string().nullable(),
  weightKg: z.number().nullable(),
  heightCm: z.number().nullable(),
  lengthCm: z.number().nullable(),
  widthCm: z.number().nullable(),
  powerWatts: z.number().int().nullable(),
  imagePath: z.string().nullable(),
  thumbPath: z.string().nullable(),
  isActive: z.boolean(),
  assetCounts: warehouseAssetCountsSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const warehouseItemModelsResponseSchema = z.object({
  items: z.array(warehouseItemModelSchema),
});

export const warehouseItemModelResponseSchema = z.object({
  itemModel: warehouseItemModelSchema,
});

export const warehouseItemModelLinkedCaseModelSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  codePrefix: z.string().min(1),
  categoryName: z.string().min(1),
  categoryColor: hexColorSchema,
  requiredQuantity: z.number().int().positive(),
  activeCaseCount: z.number().int().nonnegative(),
  isActive: z.boolean(),
});

export const warehouseItemModelSummarySchema = z.object({
  totalAssets: z.number().int().nonnegative(),
  availableAssets: z.number().int().nonnegative(),
  allocatedAssets: z.number().int().nonnegative(),
  checkedOutAssets: z.number().int().nonnegative(),
  maintenanceAssets: z.number().int().nonnegative(),
  damagedAssets: z.number().int().nonnegative(),
  retiredAssets: z.number().int().nonnegative(),
  linkedToCaseAssets: z.number().int().nonnegative(),
  unlinkedActiveAssets: z.number().int().nonnegative(),
});

export const warehouseItemModelCaseLinkAssetSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  status: warehouseStatusSchema,
});

export const warehouseItemModelCaseLinkSchema = z.object({
  caseId: z.uuid(),
  caseCode: z.string().min(1),
  caseName: z.string().min(1),
  caseStatus: warehouseStatusSchema,
  quantity: z.number().int().positive(),
  linkId: z.uuid().optional(),
  assets: z.array(warehouseItemModelCaseLinkAssetSchema).optional(),
});

export const warehouseItemModelDetailSchema = warehouseItemModelSchema.extend({
  codePrefix: z.string().min(1),
  notes: z.string().nullable(),
  summary: warehouseItemModelSummarySchema,
  linkedCaseModels: z.array(warehouseItemModelLinkedCaseModelSchema),
  caseLinks: z.array(warehouseItemModelCaseLinkSchema).default([]),
});

export const warehouseItemModelDetailResponseSchema = z.object({
  itemModel: warehouseItemModelDetailSchema,
});

export const warehouseItemModelCreateRequestSchema = z
  .object({
    categoryId: z.uuid(),
    warehouseId: z.uuid().nullable().optional(),
    name: z.string().trim().min(2, 'Informe o nome do modelo.').max(160),
    brand: optionalText(120),
    modelCode: optionalText(120),
    itemKind: warehouseItemKindSchema.default('EQUIPAMENTO'),
    equipmentMode: warehouseEquipmentModeSchema.optional(),
    trackByAsset: z.boolean().optional(),
    bulkStockQuantity: z.coerce
      .number()
      .int()
      .min(0)
      .max(1_000_000)
      .optional(),
    stockQuantity: z.coerce
      .number()
      .int()
      .min(0)
      .max(1_000_000)
      .optional(),
    description: optionalText(3_000),
    weightKg: nullableWeight,
    heightCm: nullableDimension,
    lengthCm: nullableDimension,
    widthCm: nullableDimension,
    powerWatts: z
      .union([z.number().int().min(0).max(10_000_000), z.string(), z.null()])
      .transform((value) => {
        if (value === null || value === '') return null;
        const parsed = typeof value === 'number' ? value : Number(value);
        return Number.isInteger(parsed) ? parsed : null;
      })
      .optional(),
  })
  .transform((value) => {
    const trackByAsset = value.trackByAsset ?? true;
    const bulkStockQuantity = trackByAsset
      ? 0
      : (value.bulkStockQuantity ?? value.stockQuantity ?? 0);

    return {
      ...value,
      trackByAsset,
      bulkStockQuantity,
    };
  });

export const warehouseItemModelUpdateRequestSchema = z
  .object({
    categoryId: z.uuid().optional(),
    warehouseId: z.uuid().nullable().optional(),
    name: z.string().trim().min(2).max(160).optional(),
    brand: optionalText(120),
    modelCode: optionalText(120),
    itemKind: warehouseItemKindSchema.optional(),
    equipmentMode: warehouseEquipmentModeSchema.optional(),
    trackByAsset: z.boolean().optional(),
    bulkStockQuantity: z.coerce
      .number()
      .int()
      .min(0)
      .max(1_000_000)
      .optional(),
    stockQuantity: z.coerce
      .number()
      .int()
      .min(0)
      .max(1_000_000)
      .optional(),
    confirmConvertToQuantity: z.boolean().optional(),
    description: optionalText(3_000),
    weightKg: nullableWeight,
    heightCm: nullableDimension,
    lengthCm: nullableDimension,
    widthCm: nullableDimension,
    powerWatts: z
      .union([z.number().int().min(0).max(10_000_000), z.string(), z.null()])
      .transform((value) => {
        if (value === null || value === '') return null;
        const parsed = typeof value === 'number' ? value : Number(value);
        return Number.isInteger(parsed) ? parsed : null;
      })
      .optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const warehouseEquipmentModelsBulkStockQuantityModeSchema = z.enum([
  'KEEP_REGISTERED_COUNT',
  'SET_FIXED',
]);
export type WarehouseEquipmentModelsBulkStockQuantityMode = z.infer<
  typeof warehouseEquipmentModelsBulkStockQuantityModeSchema
>;

const bulkPowerWattsInput = z
  .union([z.number().int().min(0).max(10_000_000), z.string(), z.null()])
  .transform((value) => {
    if (value === null || value === '') return null;
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isInteger(parsed) ? parsed : null;
  })
  .optional();

export const warehouseEquipmentModelsBulkUpdateChangesSchema = z
  .object({
    categoryId: z.uuid().optional(),
    equipmentMode: warehouseEquipmentModeSchema.optional(),
    brand: optionalText(120),
    modelCode: optionalText(120),
    description: optionalText(3_000),
    weightKg: nullableWeight,
    heightCm: nullableDimension,
    lengthCm: nullableDimension,
    widthCm: nullableDimension,
    powerWatts: bulkPowerWattsInput,
    trackByAsset: z.boolean().optional(),
    stockQuantityMode: warehouseEquipmentModelsBulkStockQuantityModeSchema.optional(),
    fixedStockQuantity: z.number().int().min(0).max(1_000_000).optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para alterar.',
  })
  .superRefine((value, context) => {
    if (
      value.stockQuantityMode === 'SET_FIXED' &&
      value.fixedStockQuantity === undefined
    ) {
      context.addIssue({
        code: 'custom',
        path: ['fixedStockQuantity'],
        message: 'Informe a quantidade fixa em estoque.',
      });
      return;
    }
    if (
      value.stockQuantityMode === 'SET_FIXED' &&
      value.trackByAsset === true
    ) {
      context.addIssue({
        code: 'custom',
        path: ['stockQuantityMode'],
        message:
          'Modelos controlados por código individual não usam quantidade em estoque.',
      });
    }
  });

export const warehouseEquipmentModelsBulkUpdateRequestSchema = z
  .object({
    modelIds: z
      .array(z.uuid())
      .min(1, 'Selecione ao menos um modelo.')
      .max(500, 'Selecione no máximo 500 modelos por vez.')
      .transform((ids) => [...new Set(ids)]),
    changes: warehouseEquipmentModelsBulkUpdateChangesSchema,
    confirmConvertToQuantity: z.boolean().default(false),
    skipBlockedModels: z.boolean().default(false),
  })
  .strict();

export const warehouseEquipmentModelsBulkBlockedModelSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  reasonCode: z.string().min(1),
  reasonMessage: z.string().min(1),
});

export const warehouseEquipmentModelsBulkConvertibleModelSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  registeredUnitsCount: z.number().int().nonnegative(),
  suggestedStockQuantity: z.number().int().nonnegative(),
  inCasesCount: z.number().int().nonnegative().default(0),
  inCasesUnitsCount: z.number().int().nonnegative().default(0),
});

export const warehouseEquipmentModelsBulkGeneratedCodeSchema = z.object({
  modelId: z.uuid(),
  name: z.string().min(1),
  code: z.string().min(1),
});

export const warehouseEquipmentModelsBulkUpdateResponseSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
  convertedCount: z.number().int().nonnegative(),
  deletedIndividualUnitsCount: z.number().int().nonnegative(),
  generatedCodes: z.array(warehouseEquipmentModelsBulkGeneratedCodeSchema),
  skippedBlockedModels: z.array(
    warehouseEquipmentModelsBulkBlockedModelSchema,
  ),
});

export const warehouseEquipmentModelsBulkConversionPreviewSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  convertibleModels: z.array(
    warehouseEquipmentModelsBulkConvertibleModelSchema,
  ),
  alreadyQuantityModelsCount: z.number().int().nonnegative(),
  totalIndividualUnitsToDelete: z.number().int().nonnegative(),
  blockedModels: z.array(warehouseEquipmentModelsBulkBlockedModelSchema),
  updatedCount: z.number().int().nonnegative().optional(),
});

export const warehouseCaseModelItemSchema = z.object({
  id: z.uuid(),
  itemModelId: z.uuid(),
  itemModelName: z.string().min(1),
  itemModelKind: warehouseItemKindSchema,
  itemModelTrackByAsset: z.boolean().default(true),
  expectedQuantity: z.number().int().positive(),
  totalActiveEquipment: z.number().int().nonnegative().default(0),
  allocatedSlotsAcrossActiveCases: z.number().int().nonnegative().default(0),
  remainingEquipmentCapacity: z.number().int().nonnegative().default(0),
  unlinkedAvailableAssets: z.number().int().nonnegative().default(0),
});

export const warehouseCaseCountsSchema = z.object({
  total: z.number().int().nonnegative(),
  available: z.number().int().nonnegative(),
  maintenance: z.number().int().nonnegative(),
  damaged: z.number().int().nonnegative(),
  retired: z.number().int().nonnegative(),
  complete: z.number().int().nonnegative(),
  incomplete: z.number().int().nonnegative(),
  integrityDamaged: z.number().int().nonnegative(),
});

export const warehouseCaseModelSummarySchema = z.object({
  totalCases: z.number().int().nonnegative(),
  availableCases: z.number().int().nonnegative(),
  allocatedCases: z.number().int().nonnegative(),
  checkedOutCases: z.number().int().nonnegative(),
  maintenanceCases: z.number().int().nonnegative(),
  retiredCases: z.number().int().nonnegative(),
  incompleteCases: z.number().int().nonnegative(),
  damagedCases: z.number().int().nonnegative(),
});

export const warehouseCaseModelSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  categoryName: z.string().min(1),
  categoryPrefix: z.string().min(1),
  categoryColor: hexColorSchema,
  warehouseId: z.uuid().nullable(),
  unitId: z.uuid().nullable(),
  unitName: z.string().nullable(),
  unitType: companyUnitTypeSchema.nullable(),
  codePrefix: z.string().min(1),
  name: z.string().min(1),
  caseType: warehouseCaseTypeSchema,
  description: z.string().nullable(),
  notes: z.string().nullable(),
  tareWeightKg: z.number().nullable(),
  heightCm: z.number().nullable(),
  lengthCm: z.number().nullable(),
  widthCm: z.number().nullable(),
  imagePath: z.string().nullable(),
  thumbPath: z.string().nullable(),
  isActive: z.boolean(),
  items: z.array(warehouseCaseModelItemSchema),
  caseCounts: warehouseCaseCountsSchema,
  summary: warehouseCaseModelSummarySchema,
  maxCreatableCases: z.number().int().nonnegative().nullable().default(null),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const warehouseCaseModelsResponseSchema = z.object({
  items: z.array(warehouseCaseModelSchema),
});

export const warehouseCaseModelResponseSchema = z.object({
  caseModel: warehouseCaseModelSchema,
});

const compositionInputSchema = z.array(
  z.object({
    itemModelId: z.uuid(),
    expectedQuantity: z.number().int().min(1).max(999),
  }),
);

export const warehouseCaseModelCreateRequestSchema = z.object({
  categoryId: z.uuid(),
  warehouseId: z.uuid().nullable().optional(),
  name: z.string().trim().min(2, 'Informe o nome do modelo de case.').max(160),
  caseType: warehouseCaseTypeSchema.optional(),
  description: optionalText(3_000),
  tareWeightKg: nullableWeight,
  heightCm: nullableDimension,
  lengthCm: nullableDimension,
  widthCm: nullableDimension,
  items: compositionInputSchema.default([]),
});

export const warehouseCaseModelUpdateRequestSchema = z
  .object({
    categoryId: z.uuid().optional(),
    warehouseId: z.uuid().nullable().optional(),
    name: z.string().trim().min(2).max(160).optional(),
    caseType: warehouseCaseTypeSchema.optional(),
    description: optionalText(3_000),
    tareWeightKg: nullableWeight,
    heightCm: nullableDimension,
    lengthCm: nullableDimension,
    widthCm: nullableDimension,
    items: compositionInputSchema.optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const warehouseAssetSchema = z.object({
  id: z.uuid(),
  assetCode: warehouseCodeSchema,
  itemModelId: z.uuid(),
  itemModelName: z.string().min(1),
  itemModelKind: warehouseItemKindSchema,
  categoryId: z.uuid(),
  categoryName: z.string().min(1),
  categoryPrefix: z.string().min(1),
  categoryColor: hexColorSchema,
  caseId: z.uuid().nullable(),
  caseCode: z.string().nullable(),
  caseName: z.string().nullable().default(null),
  caseNickname: z.string().nullable().default(null),
  allocationStatus: z.enum(['ALOCADO', 'RETIRADO']).nullable().default(null),
  warehouseId: z.uuid().nullable(),
  warehouse: warehouseReferenceSchema.nullable(),
  status: warehouseStatusSchema,
  serialNumber: z.string().nullable(),
  acquiredAt: z.string().nullable(),
  locationLabel: z.string().nullable(),
  notes: z.string().nullable(),
  retiredAt: z.iso.datetime().nullable(),
  retiredReason: z.string().nullable(),
  imagePath: z.string().nullable(),
  thumbPath: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const warehouseAssetHistorySchema = z.object({
  id: z.uuid(),
  seq: z.number().int().positive(),
  entityType: z.enum(['ASSET', 'CASE']),
  assetId: z.uuid().nullable(),
  caseId: z.uuid().nullable(),
  action: warehouseHistoryActionSchema,
  fromStatus: z.string().nullable(),
  toStatus: z.string().nullable(),
  relatedCaseId: z.uuid().nullable(),
  relatedCaseCode: z.string().nullable(),
  relatedEventId: z.uuid().nullable(),
  relatedEventCode: z.string().nullable(),
  notes: z.string().nullable(),
  actor: z
    .object({ id: z.uuid(), name: z.string().min(1) })
    .nullable(),
  createdAt: z.iso.datetime(),
});

export const warehouseAssetStatusFilterSchema = z.enum([
  'ALL',
  'DISPONIVEL',
  'ALOCADO',
  'RETIRADO',
  'EM_CAMPO',
  'MANUTENCAO',
  'AVARIADO',
  'BAIXADO',
]);

export const warehouseAssetCaseLinkFilterSchema = z.enum([
  'ALL',
  'LINKED',
  'UNLINKED',
]);

export const warehouseAssetListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  categoryId: z.uuid().optional(),
  itemModelId: z.uuid().optional(),
  warehouseId: z.union([z.uuid(), z.literal('NONE')]).optional(),
  equipmentMode: z.enum(['ALL', 'INDIVIDUAL', 'EM_CASE']).default('ALL'),
  status: z
    .union([warehouseAssetStatusFilterSchema, z.literal('')])
    .transform((value) => (value === '' ? 'ALL' : value))
    .default('ALL'),
  inCase: z.enum(['ALL', 'YES', 'NO']).default('ALL'),
  caseLink: warehouseAssetCaseLinkFilterSchema.default('ALL'),
  page: pageQuery,
  pageSize: pageSizeQuery,
});

export const warehouseAssetsResponseSchema = z.object({
  items: z.array(warehouseAssetSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export const warehouseAssetDetailSchema = warehouseAssetSchema.extend({
  warehouse: warehouseLocationSchema.nullable(),
  history: z.array(warehouseAssetHistorySchema),
});

export const warehouseAssetResponseSchema = z.object({
  asset: warehouseAssetDetailSchema,
});

export const warehouseAssetBatchCreateRequestSchema = z
  .object({
    itemModelId: z.uuid(),
    quantity: z.number().int().min(1).max(200).default(1),
    code: warehouseManualCodeInputSchema.optional(),
    warehouseId: z.uuid().nullable().optional(),
    acquiredAt: optionalIsoDateString,
    locationLabel: optionalText(200),
    notes: optionalText(3_000),
    serialNumbers: z.array(z.string().trim().min(1).max(200)).max(1).optional(),
  })
  .superRefine((value, context) => {
    if (value.serialNumbers && value.quantity !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['serialNumbers'],
        message: 'Número de série só pode ser informado na criação de 1 unidade.',
      });
    }
    if (value.code && value.quantity !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['code'],
        message: 'Código manual só pode ser informado na criação de 1 unidade.',
      });
    }
  });

export const warehouseAssetsBatchResponseSchema = z.object({
  assets: z.array(warehouseAssetSchema),
});

export const warehouseAssetUpdateRequestSchema = z
  .object({
    code: warehouseManualCodeInputSchema.optional(),
    warehouseId: z.uuid().nullable().optional(),
    serialNumber: optionalText(200),
    acquiredAt: optionalIsoDateString,
    locationLabel: optionalText(200),
    notes: optionalText(3_000),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const warehouseStatusChangeRequestSchema = z.object({
  status: warehouseStatusSchema,
  reason: optionalText(2_000),
});

export const warehouseCaseMissingItemSchema = z.object({
  itemModelId: z.uuid(),
  itemModelName: z.string().min(1),
  itemModelKind: warehouseItemKindSchema,
  expectedQuantity: z.number().int().positive(),
  currentQuantity: z.number().int().nonnegative(),
  missingQuantity: z.number().int().positive(),
});

export const warehouseCaseExtraItemSchema = z.object({
  itemModelId: z.uuid(),
  itemModelName: z.string().min(1),
  itemModelKind: warehouseItemKindSchema,
  currentQuantity: z.number().int().positive(),
  expectedQuantity: z.number().int().nonnegative().default(0),
  reason: z
    .enum(['REMOVED_FROM_RECIPE', 'ABOVE_RECIPE'])
    .default('REMOVED_FROM_RECIPE'),
});

export const warehouseCaseRemovedRecipeItemSchema = z.object({
  itemModelId: z.uuid(),
  itemModelName: z.string().min(1),
  itemModelKind: warehouseItemKindSchema,
  previousExpectedQuantity: z.number().int().positive(),
});

export const warehouseCaseIntegrityNotificationSchema = z.object({
  caseId: z.uuid(),
  caseCode: z.string().min(1),
  nickname: z.string().nullable(),
  integrityStatus: warehouseIntegrityStatusSchema,
  missingItems: z.array(warehouseCaseMissingItemSchema).default([]),
  extraItems: z.array(warehouseCaseExtraItemSchema).default([]),
});

export const warehouseCaseModelUpdateResponseSchema = z.object({
  caseModel: warehouseCaseModelSchema,
  affectedCasesCount: z.number().int().nonnegative().default(0),
  removedItems: z.array(warehouseCaseRemovedRecipeItemSchema).default([]),
  integrityNotifications: z
    .array(warehouseCaseIntegrityNotificationSchema)
    .default([]),
});

export const warehouseCaseSchema = z.object({
  id: z.uuid(),
  caseCode: warehouseCodeSchema,
  caseModelId: z.uuid(),
  caseModelName: z.string().min(1),
  caseType: warehouseCaseTypeSchema,
  warehouseId: z.uuid().nullable(),
  warehouse: warehouseReferenceSchema.nullable(),
  categoryId: z.uuid(),
  categoryName: z.string().min(1),
  categoryPrefix: z.string().min(1),
  categoryColor: hexColorSchema,
  status: warehouseStatusSchema,
  integrityStatus: warehouseIntegrityStatusSchema,
  nickname: z.string().nullable(),
  serialNumber: z.string().nullable(),
  locationLabel: z.string().nullable(),
  notes: z.string().nullable(),
  retiredAt: z.iso.datetime().nullable(),
  retiredReason: z.string().nullable(),
  imagePath: z.string().nullable(),
  thumbPath: z.string().nullable(),
  linkedAssetCount: z.number().int().nonnegative(),
  linkedQuantityCount: z.number().int().nonnegative().default(0),
  activeItemCount: z.number().int().nonnegative().default(0),
  expectedItemCount: z.number().int().nonnegative(),
  expectedEquipmentCount: z.number().int().nonnegative().default(0),
  missingItems: z.array(warehouseCaseMissingItemSchema).default([]),
  extraItems: z.array(warehouseCaseExtraItemSchema).default([]),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const warehouseCaseCompositionLineSchema = z.object({
  id: z.uuid(),
  itemModelId: z.uuid(),
  itemModelName: z.string().min(1),
  itemModelKind: warehouseItemKindSchema,
  trackByAsset: z.boolean().default(true),
  expectedQuantity: z.number().int().positive(),
  linkedQuantity: z.number().int().nonnegative(),
  availableQuantity: z.number().int().nonnegative().default(0),
  notes: z.string().nullable().default(null),
});

export const warehouseCaseListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  categoryId: z.uuid().optional(),
  caseModelId: z.uuid().optional(),
  warehouseId: z.union([z.uuid(), z.literal('NONE')]).optional(),
  status: z
    .union([
      z.enum(['ALL', 'DISPONIVEL', 'MANUTENCAO', 'AVARIADO', 'BAIXADO']),
      z.literal(''),
    ])
    .transform((value) => (value === '' ? 'ALL' : value))
    .default('ALL'),
  integrityStatus: z
    .enum(['ALL', 'COMPLETO', 'INCOMPLETO', 'AVARIADO'])
    .default('ALL'),
  page: pageQuery,
  pageSize: pageSizeQuery,
});

export const warehouseCasesResponseSchema = z.object({
  items: z.array(warehouseCaseSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export const warehouseCaseQuantityItemSchema = z.object({
  id: z.uuid(),
  equipmentModelId: z.uuid(),
  equipmentModelName: z.string().min(1),
  modelCode: z.string().nullable().default(null),
  categoryName: z.string().nullable().default(null),
  categoryColor: z.string().nullable().default(null),
  thumbPath: z.string().nullable().default(null),
  quantity: z.number().int().positive(),
  bulkStockQuantity: z.number().int().nonnegative().default(0),
  availableStandaloneStock: z.number().int().nonnegative().default(0),
});

export const warehouseCaseQuantityItemSetRequestSchema = z.object({
  equipmentModelId: z.uuid(),
  quantity: z.number().int().min(1).max(1_000_000),
});

export const warehouseCaseDetailSchema = warehouseCaseSchema.extend({
  warehouse: warehouseLocationSchema.nullable(),
  expectedComposition: z.array(warehouseCaseCompositionLineSchema),
  linkedAssets: z.array(warehouseAssetSchema),
  quantityItems: z.array(warehouseCaseQuantityItemSchema).default([]),
  history: z.array(warehouseAssetHistorySchema),
});

export const warehouseAvailableAssetsQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  itemModelId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const warehouseAvailableAssetsResponseSchema = z.object({
  assets: z.array(warehouseAssetSchema),
});

export const warehouseCaseResponseSchema = z.object({
  case: warehouseCaseDetailSchema,
});

export const warehouseCaseBatchCreateRequestSchema = z
  .object({
    caseModelId: z.uuid(),
    quantity: z.number().int().min(1).max(50).default(1),
    code: warehouseManualCodeInputSchema.optional(),
    warehouseId: z.uuid().nullable().optional(),
    nickname: optionalText(160),
    locationLabel: optionalText(200),
    notes: optionalText(3_000),
    assetIds: z.array(z.uuid()).max(200).optional(),
    autoCreateAssets: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    if (value.code && value.quantity !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['code'],
        message: 'Código manual só pode ser informado na criação de 1 case.',
      });
    }
  });

export const warehouseCasesBatchResponseSchema = z.object({
  cases: z.array(warehouseCaseSchema),
});

export const warehouseCaseUpdateRequestSchema = z
  .object({
    code: warehouseManualCodeInputSchema.optional(),
    warehouseId: z.uuid().nullable().optional(),
    syncLinkedAssetsWarehouse: z.boolean().optional(),
    nickname: optionalText(160),
    locationLabel: optionalText(200),
    notes: optionalText(3_000),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const warehouseCaseLinkAssetsRequestSchema = z.object({
  assetIds: z.array(z.uuid()).min(1).max(200),
});

export const warehouseBundleItemSchema = z.object({
  id: z.uuid(),
  itemModelId: z.uuid().nullable(),
  itemModelName: z.string().nullable(),
  caseModelId: z.uuid().nullable(),
  caseModelName: z.string().nullable(),
  categoryName: z.string().nullable().default(null),
  categoryColor: z.string().nullable().default(null),
  thumbPath: z.string().nullable().default(null),
  trackByAsset: z.boolean().default(true),
  operationalStock: z.number().int().nonnegative().default(0),
  quantity: z.number().int().positive(),
});

export const warehouseBundleLimitingItemSchema = z.object({
  targetType: z.enum(['ITEM_MODEL', 'CASE_MODEL']),
  modelId: z.uuid(),
  modelName: z.string().min(1),
  requiredPerKit: z.number().int().positive(),
  availableToAdd: z.number().int().nonnegative(),
  maxKitsFromItem: z.number().int().nonnegative(),
});

export const warehouseBundleSchema = z.object({
  id: z.uuid(),
  code: warehouseCodeSchema,
  warehouseId: z.uuid().nullable().default(null),
  unitId: z.uuid().nullable().default(null),
  unitName: z.string().nullable().default(null),
  unitType: companyUnitTypeSchema.nullable().default(null),
  categoryId: z.uuid().nullable().default(null),
  categoryName: z.string().nullable().default(null),
  categoryColor: z.string().nullable().default(null),
  name: z.string().min(1),
  description: z.string().nullable(),
  isActive: z.boolean(),
  maxPhysicalKits: z.number().int().nonnegative().default(0),
  availableForEvent: z.number().int().nonnegative().nullable().optional(),
  availableKitsInWindow: z.number().int().nonnegative().nullable().optional(),
  hasUnavailability: z.boolean().default(false),
  limitingItems: z.array(warehouseBundleLimitingItemSchema).default([]),
  items: z.array(warehouseBundleItemSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const warehouseBundlesResponseSchema = z.object({
  bundles: z.array(warehouseBundleSchema),
});

export const warehouseBundleResponseSchema = z.object({
  bundle: warehouseBundleSchema,
});

const bundleItemInputSchema = z
  .object({
    itemModelId: z.uuid().nullable().default(null),
    caseModelId: z.uuid().nullable().default(null),
    quantity: z.number().int().min(1).max(999),
  })
  .strict();

const bundleItemsInputSchema = z
  .array(bundleItemInputSchema)
  .superRefine((items, context) => {
    const itemIds = new Set<string>();
    const caseIds = new Set<string>();

    for (const [index, item] of items.entries()) {
      const filled = Number(Boolean(item.itemModelId)) + Number(Boolean(item.caseModelId));
      if (filled !== 1) {
        context.addIssue({
          code: 'custom',
          path: [index],
          message: 'Cada linha deve referenciar um modelo de item ou um modelo de case.',
        });
      }
      if (item.itemModelId) {
        if (itemIds.has(item.itemModelId)) {
          context.addIssue({
            code: 'custom',
            path: [index, 'itemModelId'],
            message: 'Modelo de item repetido no kit.',
          });
        }
        itemIds.add(item.itemModelId);
      }
      if (item.caseModelId) {
        if (caseIds.has(item.caseModelId)) {
          context.addIssue({
            code: 'custom',
            path: [index, 'caseModelId'],
            message: 'Modelo de case repetido no kit.',
          });
        }
        caseIds.add(item.caseModelId);
      }
    }
  });

export const warehouseBundleCreateRequestSchema = z
  .object({
    code: warehouseManualCodeInputSchema.optional(),
    unitId: z.uuid(),
    categoryId: z.uuid().nullable().optional(),
    name: z.string().trim().min(2, 'Informe o nome do kit.').max(160),
    description: optionalText(3_000),
    items: bundleItemsInputSchema.default([]),
  })
  .strict();

export const warehouseBundleUpdateRequestSchema = z
  .object({
    code: warehouseManualCodeInputSchema.optional(),
    unitId: z.uuid().optional(),
    categoryId: z.uuid().nullable().optional(),
    name: z.string().trim().min(2).max(160).optional(),
    description: optionalText(3_000),
    items: bundleItemsInputSchema.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const warehouseSummarySchema = z.object({
  categories: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
  }),
  itemModels: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
  }),
  caseModels: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
  }),
  assets: z.object({
    total: z.number().int().nonnegative(),
    available: z.number().int().nonnegative(),
    maintenance: z.number().int().nonnegative(),
    damaged: z.number().int().nonnegative(),
    retired: z.number().int().nonnegative(),
  }),
  cases: z.object({
    total: z.number().int().nonnegative(),
    available: z.number().int().nonnegative(),
    maintenance: z.number().int().nonnegative(),
    damaged: z.number().int().nonnegative(),
    retired: z.number().int().nonnegative(),
    complete: z.number().int().nonnegative(),
    incomplete: z.number().int().nonnegative(),
    integrityDamaged: z.number().int().nonnegative(),
  }),
  bundles: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
  }),
});

export const warehouseSummaryResponseSchema = z.object({
  summary: warehouseSummarySchema,
});

export type WarehouseStatus = z.infer<typeof warehouseStatusSchema>;
export type WarehouseContactUser = z.infer<typeof warehouseContactUserSchema>;
export type WarehouseReference = z.infer<typeof warehouseReferenceSchema>;
export type WarehouseLocation = z.infer<typeof warehouseLocationSchema>;
export type WarehouseLocationQuery = z.infer<typeof warehouseLocationQuerySchema>;
export type WarehouseContactOptionsQuery = z.infer<
  typeof warehouseContactOptionsQuerySchema
>;
export type WarehouseContactOptionsResponse = z.infer<
  typeof warehouseContactOptionsResponseSchema
>;
export type WarehousesResponse = z.infer<typeof warehousesResponseSchema>;
export type WarehouseResponse = z.infer<typeof warehouseResponseSchema>;
export type WarehouseLocationCreateRequest = z.infer<
  typeof warehouseLocationCreateRequestSchema
>;
export type WarehouseLocationUpdateRequest = z.infer<
  typeof warehouseLocationUpdateRequestSchema
>;
export type WarehouseIntegrityStatus = z.infer<typeof warehouseIntegrityStatusSchema>;
export type WarehouseItemKind = z.infer<typeof warehouseItemKindSchema>;
export type WarehouseEquipmentMode = z.infer<typeof warehouseEquipmentModeSchema>;
export type WarehouseCaseType = z.infer<typeof warehouseCaseTypeSchema>;
export type WarehouseBundleLimitingItem = z.infer<
  typeof warehouseBundleLimitingItemSchema
>;
export type WarehouseCaseMissingItem = z.infer<
  typeof warehouseCaseMissingItemSchema
>;
export type WarehouseCaseExtraItem = z.infer<
  typeof warehouseCaseExtraItemSchema
>;
export type WarehouseCaseRemovedRecipeItem = z.infer<
  typeof warehouseCaseRemovedRecipeItemSchema
>;
export type WarehouseCaseIntegrityNotification = z.infer<
  typeof warehouseCaseIntegrityNotificationSchema
>;
export type WarehouseCaseModelUpdateResponse = z.infer<
  typeof warehouseCaseModelUpdateResponseSchema
>;
export type WarehouseCaseModelSummary = z.infer<
  typeof warehouseCaseModelSummarySchema
>;
export type WarehouseCategory = z.infer<typeof warehouseCategorySchema>;
export type WarehouseItemModel = z.infer<typeof warehouseItemModelSchema>;
export type WarehouseItemModelLinkedCaseModel = z.infer<
  typeof warehouseItemModelLinkedCaseModelSchema
>;
export type WarehouseItemModelCaseLinkAsset = z.infer<
  typeof warehouseItemModelCaseLinkAssetSchema
>;
export type WarehouseItemModelCaseLink = z.infer<
  typeof warehouseItemModelCaseLinkSchema
>;
export type WarehouseItemModelSummary = z.infer<
  typeof warehouseItemModelSummarySchema
>;
export type WarehouseItemModelDetail = z.infer<
  typeof warehouseItemModelDetailSchema
>;
export type WarehouseItemModelDetailResponse = z.infer<
  typeof warehouseItemModelDetailResponseSchema
>;
export type WarehouseAssetStatusFilter = z.infer<
  typeof warehouseAssetStatusFilterSchema
>;
export type WarehouseAssetCaseLinkFilter = z.infer<
  typeof warehouseAssetCaseLinkFilterSchema
>;
export type WarehouseCaseModel = z.infer<typeof warehouseCaseModelSchema>;
export type WarehouseCaseModelItem = z.infer<typeof warehouseCaseModelItemSchema>;
export type WarehouseAsset = z.infer<typeof warehouseAssetSchema>;
export type WarehouseAssetDetail = z.infer<typeof warehouseAssetDetailSchema>;
export type WarehouseAssetHistory = z.infer<typeof warehouseAssetHistorySchema>;
export type WarehouseCase = z.infer<typeof warehouseCaseSchema>;
export type WarehouseCaseDetail = z.infer<typeof warehouseCaseDetailSchema>;
export type WarehouseCaseQuantityItem = z.infer<
  typeof warehouseCaseQuantityItemSchema
>;
export type WarehouseCaseQuantityItemSetRequest = z.infer<
  typeof warehouseCaseQuantityItemSetRequestSchema
>;
export type WarehouseCaseCompositionLine = z.infer<
  typeof warehouseCaseCompositionLineSchema
>;
export type WarehouseBundle = z.infer<typeof warehouseBundleSchema>;
export type WarehouseBundleItem = z.infer<typeof warehouseBundleItemSchema>;
export type WarehouseSummary = z.infer<typeof warehouseSummarySchema>;
export type WarehouseAssetsResponse = z.infer<typeof warehouseAssetsResponseSchema>;
export type WarehouseAssetResponse = z.infer<typeof warehouseAssetResponseSchema>;
export type WarehouseCasesResponse = z.infer<typeof warehouseCasesResponseSchema>;
export type WarehouseCaseResponse = z.infer<typeof warehouseCaseResponseSchema>;
export type WarehouseItemModelsResponse = z.infer<
  typeof warehouseItemModelsResponseSchema
>;
export type WarehouseItemModelResponse = z.infer<
  typeof warehouseItemModelResponseSchema
>;
export type WarehouseCaseModelsResponse = z.infer<
  typeof warehouseCaseModelsResponseSchema
>;
export type WarehouseCaseModelResponse = z.infer<
  typeof warehouseCaseModelResponseSchema
>;
export type WarehouseBundlesResponse = z.infer<typeof warehouseBundlesResponseSchema>;
export type WarehouseBundleResponse = z.infer<typeof warehouseBundleResponseSchema>;
export type WarehouseCategoriesResponse = z.infer<
  typeof warehouseCategoriesResponseSchema
>;
export type WarehouseCategoryResponse = z.infer<typeof warehouseCategoryResponseSchema>;
export type WarehouseSummaryResponse = z.infer<
  typeof warehouseSummaryResponseSchema
>;
export type WarehouseAssetListQuery = z.infer<typeof warehouseAssetListQuerySchema>;
export type WarehouseCaseListQuery = z.infer<typeof warehouseCaseListQuerySchema>;
export type WarehouseModelsQuery = z.infer<typeof warehouseModelsQuerySchema>;
export type WarehouseAvailableAssetsQuery = z.infer<
  typeof warehouseAvailableAssetsQuerySchema
>;
export type WarehouseAvailableAssetsResponse = z.infer<
  typeof warehouseAvailableAssetsResponseSchema
>;
export type WarehouseBundleListQuery = z.infer<typeof warehouseBundleListQuerySchema>;
export type WarehouseCategoryCreateRequest = z.infer<
  typeof warehouseCategoryCreateRequestSchema
>;
export type WarehouseCategoryUpdateRequest = z.infer<
  typeof warehouseCategoryUpdateRequestSchema
>;
export type WarehouseItemModelCreateRequest = z.infer<
  typeof warehouseItemModelCreateRequestSchema
>;
export type WarehouseItemModelUpdateRequest = z.infer<
  typeof warehouseItemModelUpdateRequestSchema
>;
export type WarehouseEquipmentModelsBulkBlockedModel = z.infer<
  typeof warehouseEquipmentModelsBulkBlockedModelSchema
>;
export type WarehouseEquipmentModelsBulkConvertibleModel = z.infer<
  typeof warehouseEquipmentModelsBulkConvertibleModelSchema
>;
export type WarehouseEquipmentModelsBulkGeneratedCode = z.infer<
  typeof warehouseEquipmentModelsBulkGeneratedCodeSchema
>;
export type WarehouseEquipmentModelsBulkUpdateRequest = z.infer<
  typeof warehouseEquipmentModelsBulkUpdateRequestSchema
>;
export type WarehouseEquipmentModelsBulkUpdateResponse = z.infer<
  typeof warehouseEquipmentModelsBulkUpdateResponseSchema
>;
export type WarehouseEquipmentModelsBulkConversionPreview = z.infer<
  typeof warehouseEquipmentModelsBulkConversionPreviewSchema
>;
export type WarehouseCaseModelCreateRequest = z.infer<
  typeof warehouseCaseModelCreateRequestSchema
>;
export type WarehouseCaseModelUpdateRequest = z.infer<
  typeof warehouseCaseModelUpdateRequestSchema
>;
export type WarehouseAssetBatchCreateRequest = z.infer<
  typeof warehouseAssetBatchCreateRequestSchema
>;
export type WarehouseAssetUpdateRequest = z.infer<
  typeof warehouseAssetUpdateRequestSchema
>;
export type WarehouseCaseBatchCreateRequest = z.infer<
  typeof warehouseCaseBatchCreateRequestSchema
>;
export type WarehouseCaseUpdateRequest = z.infer<
  typeof warehouseCaseUpdateRequestSchema
>;
export type WarehouseCaseLinkAssetsRequest = z.infer<
  typeof warehouseCaseLinkAssetsRequestSchema
>;
export type WarehouseStatusChangeRequest = z.infer<
  typeof warehouseStatusChangeRequestSchema
>;
export type WarehouseBundleCreateRequest = z.infer<
  typeof warehouseBundleCreateRequestSchema
>;
export type WarehouseBundleUpdateRequest = z.infer<
  typeof warehouseBundleUpdateRequestSchema
>;
export type WarehouseArchiveRequest = z.infer<typeof warehouseArchiveRequestSchema>;
export type CompanyUnitUsersResponse = z.infer<
  typeof companyUnitUsersResponseSchema
>;
export type CompanyUnitUsersUpdateRequest = z.infer<
  typeof companyUnitUsersUpdateRequestSchema
>;
export type UserCompanyUnitsResponse = z.infer<
  typeof userCompanyUnitsResponseSchema
>;
export type UserCompanyUnitsUpdateRequest = z.infer<
  typeof userCompanyUnitsUpdateRequestSchema
>;
export type WarehouseUserUnit = z.infer<typeof warehouseUserUnitSchema>;
export type WarehouseMyUnitsResponse = z.infer<
  typeof warehouseMyUnitsResponseSchema
>;
export type CompanyUnitsResponse = z.infer<typeof companyUnitsResponseSchema>;
export type CompanyUnitResponse = z.infer<typeof companyUnitResponseSchema>;
