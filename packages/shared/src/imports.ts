import { z } from 'zod';

export const WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;
export const WAREHOUSE_IMPORT_MAX_ROWS = 50_000;

export const warehouseImportDuplicateStrategySchema = z.enum(['SKIP', 'UPDATE']);

export const warehouseImportFileFormatSchema = z.enum(['xlsx', 'csv']);

export const warehouseImportTemplateQuerySchema = z.object({
  format: warehouseImportFileFormatSchema,
});

export const warehouseImportExportQuerySchema = z.object({
  format: warehouseImportFileFormatSchema,
});

export const warehouseImportPreviewFieldsSchema = z.object({
  duplicateStrategy: warehouseImportDuplicateStrategySchema.default('SKIP'),
});

export const warehouseImportExecuteFieldsSchema = z.object({
  duplicateStrategy: warehouseImportDuplicateStrategySchema.default('SKIP'),
  ignoreInvalidRows: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => value === true || value === 'true')
    .default(false),
});

export const warehouseImportEntityTypeSchema = z.enum([
  'CASE',
  'EQUIPAMENTO',
  'KIT',
  'INVALID',
]);

export const warehouseImportRowActionSchema = z.enum([
  'CREATE',
  'UPDATE',
  'SKIP',
  'ERROR',
]);

export const warehouseImportSummarySchema = z.object({
  casesToCreate: z.number().int().nonnegative(),
  casesToUpdate: z.number().int().nonnegative(),
  casesToSkip: z.number().int().nonnegative(),
  equipmentModelsToCreate: z.number().int().nonnegative(),
  equipmentModelsToUpdate: z.number().int().nonnegative(),
  equipmentUnitsToCreate: z.number().int().nonnegative(),
  equipmentToSkip: z.number().int().nonnegative(),
  linksToCreate: z.number().int().nonnegative(),
  kitsToCreate: z.number().int().nonnegative(),
  kitsToUpdate: z.number().int().nonnegative(),
  kitsToSkip: z.number().int().nonnegative(),
  kitItemsToCreate: z.number().int().nonnegative(),
  warningCount: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(),
});

export const warehouseImportPreviewRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  sheetName: z.string().min(1).optional(),
  entityType: warehouseImportEntityTypeSchema,
  code: z.string(),
  name: z.string(),
  quantity: z.number().int(),
  caseRef: z.string().nullable(),
  unitName: z.string().nullable().optional(),
  trackByAsset: z.boolean().optional(),
  stockQuantity: z.number().int().nonnegative().nullable().optional(),
  itemRef: z.string().nullable().optional(),
  itemType: z.enum(['CASE', 'EQUIPAMENTO']).nullable().optional(),
  action: warehouseImportRowActionSchema,
  messages: z.array(z.string()),
});

export const warehouseImportPreviewResponseSchema = z.object({
  fileName: z.string().min(1),
  fileFormat: warehouseImportFileFormatSchema,
  totalRows: z.number().int().nonnegative(),
  summary: warehouseImportSummarySchema,
  rows: z.array(warehouseImportPreviewRowSchema),
});

export const warehouseImportExecuteSummarySchema = z.object({
  casesCreated: z.number().int().nonnegative(),
  casesUpdated: z.number().int().nonnegative(),
  casesSkipped: z.number().int().nonnegative(),
  equipmentModelsCreated: z.number().int().nonnegative(),
  equipmentModelsUpdated: z.number().int().nonnegative(),
  equipmentUnitsCreated: z.number().int().nonnegative(),
  equipmentSkipped: z.number().int().nonnegative(),
  linksCreated: z.number().int().nonnegative(),
  kitsCreated: z.number().int().nonnegative(),
  kitsUpdated: z.number().int().nonnegative(),
  kitsSkipped: z.number().int().nonnegative(),
  kitItemsCreated: z.number().int().nonnegative(),
  invalidRowsIgnored: z.number().int().nonnegative(),
});

export const warehouseImportExecuteResponseSchema = z.object({
  fileName: z.string().min(1),
  fileFormat: warehouseImportFileFormatSchema,
  duplicateStrategy: warehouseImportDuplicateStrategySchema,
  ignoreInvalidRows: z.boolean(),
  summary: warehouseImportExecuteSummarySchema,
  skippedRows: z.array(warehouseImportPreviewRowSchema),
  ignoredRows: z.array(warehouseImportPreviewRowSchema),
});

export const warehouseImportStatsSchema = z.object({
  casesCount: z.number().int().nonnegative(),
  equipmentModelsCount: z.number().int().nonnegative(),
  equipmentUnitsCount: z.number().int().nonnegative(),
  kitsCount: z.number().int().nonnegative(),
  categoriesCount: z.number().int().nonnegative(),
  linkedEventItemsCount: z.number().int().nonnegative(),
});

export const warehouseImportPurgeRequestSchema = z.object({
  confirmationText: z
    .string()
    .trim()
    .refine((value) => value === 'APAGAR TUDO', {
      message:
        'Confirmação inválida. Digite APAGAR TUDO para confirmar a exclusão total.',
    }),
});

export const warehouseImportPurgeSummarySchema = z.object({
  casesDeleted: z.number().int().nonnegative(),
  caseModelsDeleted: z.number().int().nonnegative(),
  caseModelItemsDeleted: z.number().int().nonnegative(),
  equipmentModelsDeleted: z.number().int().nonnegative(),
  equipmentUnitsDeleted: z.number().int().nonnegative(),
  kitsDeleted: z.number().int().nonnegative(),
  kitItemsDeleted: z.number().int().nonnegative(),
  categoriesDeleted: z.number().int().nonnegative(),
  codeCountersDeleted: z.number().int().nonnegative(),
  historyDeleted: z.number().int().nonnegative(),
  eventEquipmentListUnitsDeleted: z.number().int().nonnegative(),
  eventEquipmentListItemsDeleted: z.number().int().nonnegative(),
  eventEquipmentListsDeleted: z.number().int().nonnegative(),
  logisticsDemandsDeleted: z.number().int().nonnegative(),
  logisticsAllocationsDeleted: z.number().int().nonnegative(),
  logisticsBulkCheckoutsDeleted: z.number().int().nonnegative(),
  linkedEventItemsDeleted: z.number().int().nonnegative(),
});

export const warehouseImportPurgeResponseSchema = z.object({
  success: z.literal(true),
  summary: warehouseImportPurgeSummarySchema,
});

export type WarehouseImportDuplicateStrategy = z.infer<
  typeof warehouseImportDuplicateStrategySchema
>;
export type WarehouseImportFileFormat = z.infer<
  typeof warehouseImportFileFormatSchema
>;
export type WarehouseImportTemplateQuery = z.infer<
  typeof warehouseImportTemplateQuerySchema
>;
export type WarehouseImportExportQuery = z.infer<
  typeof warehouseImportExportQuerySchema
>;
export type WarehouseImportPreviewFields = z.infer<
  typeof warehouseImportPreviewFieldsSchema
>;
export type WarehouseImportExecuteFields = z.infer<
  typeof warehouseImportExecuteFieldsSchema
>;
export type WarehouseImportEntityType = z.infer<
  typeof warehouseImportEntityTypeSchema
>;
export type WarehouseImportRowAction = z.infer<
  typeof warehouseImportRowActionSchema
>;
export type WarehouseImportSummary = z.infer<
  typeof warehouseImportSummarySchema
>;
export type WarehouseImportPreviewRow = z.infer<
  typeof warehouseImportPreviewRowSchema
>;
export type WarehouseImportPreviewResponse = z.infer<
  typeof warehouseImportPreviewResponseSchema
>;
export type WarehouseImportExecuteSummary = z.infer<
  typeof warehouseImportExecuteSummarySchema
>;
export type WarehouseImportExecuteResponse = z.infer<
  typeof warehouseImportExecuteResponseSchema
>;
export type WarehouseImportStats = z.infer<typeof warehouseImportStatsSchema>;
export type WarehouseImportPurgeRequest = z.infer<
  typeof warehouseImportPurgeRequestSchema
>;
export type WarehouseImportPurgeSummary = z.infer<
  typeof warehouseImportPurgeSummarySchema
>;
export type WarehouseImportPurgeResponse = z.infer<
  typeof warehouseImportPurgeResponseSchema
>;
