import { z } from 'zod';
import {
  warehouseImportPreviewRowSchema,
  warehouseImportSummarySchema,
} from './imports.js';
import { personDocumentLookupSchema } from './people.js';
import {
  warehouseEquipmentModelsBulkBlockedModelSchema,
  warehouseEquipmentModelsBulkConvertibleModelSchema,
} from './warehouse.js';

/**
 * Successful health check response.
 * Also used by the web app to validate the API payload at runtime.
 */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  database: z.literal('connected'),
  timestamp: z.iso.datetime(),
});

/**
 * Health check response used when the API is reachable but PostgreSQL is not.
 */
export const healthErrorResponseSchema = z.object({
  status: z.literal('error'),
  database: z.literal('disconnected'),
  timestamp: z.iso.datetime(),
});

export const healthStatusSchema = z.discriminatedUnion('status', [
  healthResponseSchema,
  healthErrorResponseSchema,
]);

export const caseCapacityShortageSchema = z.object({
  itemModelId: z.uuid(),
  itemModelName: z.string().min(1),
  requiredPerCase: z.number().int().positive(),
  requestedTotal: z.number().int().positive(),
  totalActiveEquipment: z.number().int().nonnegative(),
  allocatedSlotsAcrossActiveCases: z.number().int().nonnegative(),
  remainingEquipmentCapacity: z.number().int().nonnegative(),
  unlinkedAvailableAssets: z.number().int().nonnegative(),
  availableForNewCases: z.number().int().nonnegative(),
  missingQuantity: z.number().int().positive(),
  maxAllowedCases: z.number().int().nonnegative(),
});

export const logisticsStockShortageSchema = z.object({
  targetType: z.enum(['ITEM_MODEL', 'CASE_MODEL']),
  modelId: z.uuid(),
  modelName: z.string().min(1),
  requestedQuantity: z.number().int().positive(),
  alreadyInEventQuantity: z.number().int().nonnegative(),
  availableInWindow: z.number().int().nonnegative(),
  availableToAdd: z.number().int().nonnegative(),
  missingQuantity: z.number().int().positive(),
});

export const apiErrorShortageSchema = z.union([
  logisticsStockShortageSchema,
  caseCapacityShortageSchema,
]);

/** Standard error envelope returned by the API. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    field: z.string().optional(),
    existingPerson: personDocumentLookupSchema.optional(),
    registeredUnitsCount: z.number().int().nonnegative().optional(),
    suggestedStockQuantity: z.number().int().nonnegative().optional(),
    convertibleModels: z
      .array(warehouseEquipmentModelsBulkConvertibleModelSchema)
      .optional(),
    alreadyQuantityModelsCount: z.number().int().nonnegative().optional(),
    totalIndividualUnitsToDelete: z.number().int().nonnegative().optional(),
    blockedModels: z
      .array(warehouseEquipmentModelsBulkBlockedModelSchema)
      .optional(),
    updatedCount: z.number().int().nonnegative().optional(),
    inCasesCount: z.number().int().nonnegative().optional(),
    inCasesUnitsCount: z.number().int().nonnegative().optional(),
    availableStandaloneStock: z.number().int().nonnegative().optional(),
    requestedDelta: z.number().int().optional(),
    currentCaseQuantity: z.number().int().nonnegative().optional(),
    requestedQuantity: z.number().int().positive().optional(),
    inCasesQuantity: z.number().int().nonnegative().optional(),
    activeMaintenanceQuantity: z.number().int().nonnegative().optional(),
    activeAllocatedUnreturnedQuantity: z.number().int().nonnegative().optional(),
    minimumStockQuantity: z.number().int().nonnegative().optional(),
    shortages: z.array(apiErrorShortageSchema).optional(),
    summary: warehouseImportSummarySchema.optional(),
    errors: z.array(warehouseImportPreviewRowSchema).optional(),
  }),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type HealthErrorResponse = z.infer<typeof healthErrorResponseSchema>;
export type HealthStatus = z.infer<typeof healthStatusSchema>;
export type CaseCapacityShortage = z.infer<typeof caseCapacityShortageSchema>;
export type LogisticsStockShortage = z.infer<typeof logisticsStockShortageSchema>;
export type ApiErrorShortage = z.infer<typeof apiErrorShortageSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
