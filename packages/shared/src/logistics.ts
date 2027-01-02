import { z } from 'zod';
import {
  equipmentListSchema,
  pendingEquipmentDeltaSchema,
} from './equipment-lists.js';
import { technicalProjectCurrentVersionSchema } from './technical-projects.js';
import { eventLifecycleFieldsShape } from './event-lifecycle.js';
import {
  equipmentStatusFilterSchema,
  equipmentStatusSchema,
  eventStatusSummarySchema,
  fieldStatusSchema,
} from './equipment-status.js';
import {
  eventLogisticsWindowFilterSchema,
  eventStatusFilterSchema,
  eventStatusSchema,
} from './events.js';
import {
  warehouseBundleCreateRequestSchema,
  warehouseBundleItemSchema,
  warehouseBundleSchema,
  warehouseBundleUpdateRequestSchema,
  warehouseCaseTypeSchema,
  warehouseIntegrityStatusSchema,
  warehouseReferenceSchema,
  warehouseStatusSchema,
} from './warehouse.js';

export const logisticsTargetTypeSchema = z.enum(['ITEM_MODEL', 'CASE_MODEL']);
export const logisticsEntityTypeSchema = z.enum(['ASSET', 'CASE']);
export const logisticsAllocationStatusSchema = z.enum([
  'ALOCADO',
  'RETIRADO',
  'DEVOLVIDO',
  'AVARIADO',
  'CANCELADO',
]);
export const logisticsAllocationProgressFilterSchema = z.enum([
  'ALL',
  'UNPLANNED',
  'PARTIAL',
  'COMPLETE',
  'IN_FIELD',
]);
export const logisticsListStatusSchema = z.enum(['RASCUNHO', 'ENVIADA']);
export const logisticsListStatusFilterSchema = z.enum([
  'ALL',
  'RASCUNHO',
  'ENVIADA',
]);
export const warehouseDispatchStatusSchema = z.enum([
  'AGUARDANDO_SEPARACAO',
  'EM_SEPARACAO',
  'PRONTO_SAIDA',
  'EM_CAMPO',
  'DEVOLVIDO',
  'COM_AVARIA',
]);
export const warehouseDispatchStatusFilterSchema = z.enum([
  'ALL',
  'AGUARDANDO_SEPARACAO',
  'EM_SEPARACAO',
  'PRONTO_SAIDA',
  'EM_CAMPO',
  'DEVOLVIDO',
  'COM_AVARIA',
]);

const optionalQueryText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => (value ? value : undefined));

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))
  .refine((value) => value === undefined || !Number.isNaN(Date.parse(value)), {
    message: 'Data inválida.',
  });

const optionalText = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .transform((value) => (value === null || value === '' ? null : value))
    .optional();

export const logisticsEventListQuerySchema = z.object({
  q: optionalQueryText,
  status: eventStatusFilterSchema.default('ALL'),
  equipmentStatus: equipmentStatusFilterSchema.default('ALL'),
  listStatus: logisticsListStatusFilterSchema.default('ALL'),
  logisticsWindow: eventLogisticsWindowFilterSchema.default('ALL'),
  allocationProgress: logisticsAllocationProgressFilterSchema.default('ALL'),
  dateFrom: optionalDate,
  dateTo: optionalDate,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const logisticsAvailableUnitsQuerySchema = z.object({
  demandId: z.uuid(),
  q: optionalQueryText,
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const logisticsCatalogModelsQuerySchema = z.object({
  targetType: logisticsTargetTypeSchema,
  categoryId: z.uuid().optional(),
  unitId: z.uuid().optional(),
  q: optionalQueryText,
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const logisticsDemandCreateRequestSchema = z
  .object({
    targetType: logisticsTargetTypeSchema,
    itemModelId: z.uuid().nullable().optional(),
    caseModelId: z.uuid().nullable().optional(),
    quantity: z.coerce.number().int().min(1).max(999),
    notes: optionalText(2_000),
  })
  .superRefine((value, context) => {
    if (value.targetType === 'ITEM_MODEL') {
      if (!value.itemModelId || value.caseModelId) {
        context.addIssue({
          code: 'custom',
          path: ['itemModelId'],
          message: 'Selecione um modelo de item para esta demanda.',
        });
      }
      return;
    }

    if (!value.caseModelId || value.itemModelId) {
      context.addIssue({
        code: 'custom',
        path: ['caseModelId'],
        message: 'Selecione um modelo de case para esta demanda.',
      });
    }
  });

export const logisticsDemandUpdateRequestSchema = z
  .object({
    quantity: z.coerce.number().int().min(0).max(999).optional(),
    notes: optionalText(2_000),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const logisticsKitApplyRequestSchema = z.object({
  kitId: z.uuid(),
  multiplier: z.coerce.number().int().min(1).max(99).default(1),
});

export const logisticsAllocationCreateRequestSchema = z
  .object({
    assetId: z.uuid().nullable().optional(),
    caseId: z.uuid().nullable().optional(),
    allowIncomplete: z.boolean().default(false),
  })
  .superRefine((value, context) => {
    const filled =
      Number(Boolean(value.assetId)) + Number(Boolean(value.caseId));
    if (filled !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['assetId'],
        message: 'Selecione um equipamento ou um case físico.',
      });
    }
  });

export const logisticsCheckoutBatchRequestSchema = z.object({}).default({});

export const logisticsDamagedChildSchema = z.object({
  allocationId: z.uuid(),
  damageNotes: z.string().trim().min(2, 'Descreva a avaria do item.').max(2_000),
});

export const logisticsCheckinRequestSchema = z.object({
  damagedChildren: z.array(logisticsDamagedChildSchema).max(200).default([]),
});

export const warehouseAutoAllocateRequestSchema = z
  .object({
    demandId: z.uuid().optional(),
  })
  .default({});

export const logisticsDamageRequestSchema = z.object({
  damageNotes: z.string().trim().min(2, 'Descreva a avaria identificada.').max(2_000),
});

export const logisticsAvailabilityFieldsSchema = z.object({
  operationalStock: z.number().int().nonnegative(),
  reservedByOtherEvents: z.number().int().nonnegative(),
  availableForEvent: z.number().int(),
  availableToAdd: z.number().int().nonnegative().optional(),
  shortage: z.number().int().nonnegative(),
});

export const logisticsBulkCheckoutSchema = z.object({
  checkedOutQuantity: z.number().int().nonnegative(),
  checkedInQuantity: z.number().int().nonnegative(),
  damagedOrMissingQuantity: z.number().int().nonnegative(),
  checkedOutAt: z.iso.datetime().nullable(),
  checkedInAt: z.iso.datetime().nullable(),
  notes: z.string().nullable(),
});

export const warehouseBulkCheckoutRequestSchema = z.object({
  checkedOutQuantity: z.coerce.number().int().min(0).max(9999),
  notes: optionalText(2_000),
});

export const warehouseBulkCheckinRequestSchema = z
  .object({
    checkedInQuantity: z.coerce.number().int().min(0).max(9999),
    damagedOrMissingQuantity: z.coerce
      .number()
      .int()
      .min(0)
      .max(9999)
      .default(0),
    notes: optionalText(2_000),
  })
  .superRefine((value, context) => {
    if (value.damagedOrMissingQuantity > 0 && !value.notes) {
      context.addIssue({
        code: 'custom',
        path: ['notes'],
        message:
          'Descreva a observação das unidades faltantes ou avariadas.',
      });
    }
  });

export const warehouseBulkCheckoutResponseSchema = z.object({
  success: z.literal(true),
  bulkCheckout: logisticsBulkCheckoutSchema,
});

export const warehouseScanModeSchema = z.enum(['CHECKOUT', 'CHECKIN']);

const optionalScanCode = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((value) => (value ? value : undefined));

export const warehouseScanRequestSchema = z
  .object({
    mode: warehouseScanModeSchema,
    code: optionalScanCode,
    assetId: z.uuid().optional(),
    caseId: z.uuid().optional(),
    allowIncomplete: z.boolean().default(false),
  })
  .superRefine((value, context) => {
    if (value.assetId && value.caseId) {
      context.addIssue({
        code: 'custom',
        path: ['assetId'],
        message: 'Informe apenas um equipamento ou um case.',
      });
    }
    if (!value.code && !value.assetId && !value.caseId) {
      context.addIssue({
        code: 'custom',
        path: ['code'],
        message: 'Informe o código, o equipamento ou o case.',
      });
    }
  });

export const warehouseScanActionSchema = z.enum([
  'CHECKED_OUT',
  'ALLOCATED_AND_CHECKED_OUT',
  'CHECKED_IN',
]);

export const warehouseScanResponseSchema = z.object({
  action: warehouseScanActionSchema,
  entityType: logisticsEntityTypeSchema,
  code: z.string().min(1),
  modelName: z.string().min(1),
  allocationId: z.uuid().nullable(),
  childrenCount: z.number().int().nonnegative(),
  message: z.string().min(1),
});

export const warehouseScanOptionsQuerySchema = z.object({
  mode: warehouseScanModeSchema,
  q: optionalQueryText,
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const warehouseScanOptionSchema = z.object({
  entityType: logisticsEntityTypeSchema,
  id: z.uuid(),
  code: z.string().min(1),
  modelId: z.uuid(),
  modelName: z.string().min(1),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable().default(null),
  thumbPath: z.string().nullable(),
  nickname: z.string().nullable().default(null),
  serialNumber: z.string().nullable(),
  locationLabel: z.string().nullable(),
  integrityStatus: warehouseIntegrityStatusSchema.nullable(),
  linkedAssetCount: z.number().int().nonnegative().nullable(),
  activeItemCount: z.number().int().nonnegative().nullable().default(null),
  expectedItemCount: z.number().int().nonnegative().nullable().default(null),
  warehouse: warehouseReferenceSchema.nullable(),
  availabilityStatus: z.enum(['ALLOCATED', 'AVAILABLE']),
  allocationId: z.uuid().nullable(),
  allocationStatus: logisticsAllocationStatusSchema.nullable(),
});

export const warehouseScanOptionsResponseSchema = z.object({
  items: z.array(warehouseScanOptionSchema),
});

export const logisticsEventCountsSchema = z.object({
  demandedUnits: z.number().int().nonnegative(),
  allocatedUnits: z.number().int().nonnegative(),
  checkedOutUnits: z.number().int().nonnegative(),
  returnedUnits: z.number().int().nonnegative(),
  damagedUnits: z.number().int().nonnegative(),
});

export const logisticsEventSummarySchema = z.object({
  id: z.uuid(),
  eventNumber: z.number().int().positive(),
  eventCode: z.string().min(1),
  name: z.string().min(1),
  status: eventStatusSchema,
  equipmentStatus: equipmentStatusSchema,
  fieldStatus: fieldStatusSchema.nullable(),
  statusSummary: eventStatusSummarySchema,
  ...eventLifecycleFieldsShape,
  clientDisplayName: z.string().min(1),
  venueName: z.string().min(1),
  venueCityUf: z.string().nullable(),
  isTravel: z.boolean(),
  eventStartAt: z.iso.datetime(),
  eventEndAt: z.iso.datetime(),
  logisticsDepartureAt: z.iso.datetime().nullable(),
  logisticsReturnAt: z.iso.datetime().nullable(),
  logisticsListStatus: logisticsListStatusSchema,
  logisticsListSentAt: z.iso.datetime().nullable(),
  logisticsListUpdatedAt: z.iso.datetime().nullable(),
  hasTeam: z.boolean(),
  coordinatorName: z.string().nullable(),
  teamDaysCount: z.number().int().nonnegative(),
  teamMembersCount: z.number().int().nonnegative(),
  counts: logisticsEventCountsSchema,
  technicalProjectCurrentVersion:
    technicalProjectCurrentVersionSchema.nullable(),
});

export const logisticsEventListResponseSchema = z.object({
  items: z.array(logisticsEventSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export const logisticsKpiSummarySchema = z.object({
  pendingWindow: z.number().int().nonnegative(),
  draftLists: z.number().int().nonnegative(),
  sentToWarehouse: z.number().int().nonnegative(),
  inField: z.number().int().nonnegative(),
  recentDamages: z.number().int().nonnegative(),
});

export const logisticsKpiSummaryResponseSchema = z.object({
  summary: logisticsKpiSummarySchema,
});

export const logisticsDemandSchema = logisticsAvailabilityFieldsSchema.extend({
  id: z.uuid(),
  eventId: z.uuid(),
  targetType: logisticsTargetTypeSchema,
  itemModelId: z.uuid().nullable(),
  itemModelName: z.string().nullable(),
  itemModelThumbPath: z.string().nullable(),
  caseModelId: z.uuid().nullable(),
  caseModelName: z.string().nullable(),
  caseModelThumbPath: z.string().nullable(),
  caseType: warehouseCaseTypeSchema.nullable().default(null),
  categoryId: z.uuid().nullable().default(null),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable().default(null),
  trackByAsset: z.boolean(),
  bulkCheckout: logisticsBulkCheckoutSchema.nullable(),
  quantity: z.number().int().positive(),
  allocatedCount: z.number().int().nonnegative(),
  activeAllocationCount: z.number().int().nonnegative(),
  notes: z.string().nullable(),
  sourceBundleId: z.uuid().nullable(),
  sourceBundleName: z.string().nullable(),
  bundleGroupId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const logisticsAllocationBaseSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  demandId: z.uuid(),
  parentAllocationId: z.uuid().nullable(),
  entityType: logisticsEntityTypeSchema,
  assetId: z.uuid().nullable(),
  caseId: z.uuid().nullable(),
  entityCode: z.string().min(1),
  caseNickname: z.string().nullable().default(null),
  modelId: z.uuid(),
  modelName: z.string().min(1),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable().default(null),
  thumbPath: z.string().nullable(),
  warehouseStatus: warehouseStatusSchema.nullable(),
  integrityStatus: warehouseIntegrityStatusSchema.nullable(),
  warehouse: warehouseReferenceSchema.nullable(),
  status: logisticsAllocationStatusSchema,
  checkedOutAt: z.iso.datetime().nullable(),
  checkedOutBy: z
    .object({ id: z.uuid(), name: z.string().min(1) })
    .nullable(),
  checkedInAt: z.iso.datetime().nullable(),
  checkedInBy: z
    .object({ id: z.uuid(), name: z.string().min(1) })
    .nullable(),
  damageNotes: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const logisticsAllocationSchema = logisticsAllocationBaseSchema.extend({
  children: z.array(logisticsAllocationBaseSchema),
});

export const logisticsEventDetailResponseSchema = z.object({
  event: logisticsEventSummarySchema,
  demands: z.array(logisticsDemandSchema),
  allocations: z.array(logisticsAllocationSchema),
  canManage: z.boolean(),
  listRevisedAfterSend: z.boolean(),
});

export const logisticsCatalogModelSchema =
  logisticsAvailabilityFieldsSchema.extend({
    targetType: logisticsTargetTypeSchema,
    id: z.uuid(),
    unitId: z.uuid().nullable().default(null),
    unitName: z.string().nullable().default(null),
    unitType: z.enum(['MATRIZ', 'FILIAL', 'UNIDADE']).nullable().default(null),
    name: z.string().min(1),
    caseType: warehouseCaseTypeSchema.nullable().default(null),
    categoryId: z.uuid().nullable().default(null),
    categoryName: z.string().nullable(),
    categoryColor: z.string().nullable().default(null),
    thumbPath: z.string().nullable(),
    trackByAsset: z.boolean(),
    bulkCode: z.string().nullable().default(null),
    requestedQuantity: z.number().int().nonnegative(),
    availableQuantity: z.number().int().nonnegative().default(0),
    totalStandaloneQuantity: z.number().int().nonnegative().default(0),
    totalReservableQuantity: z.number().int().nonnegative().default(0),
    totalPhysicalQuantity: z.number().int().nonnegative().default(0),
    reservedOtherEventsQuantity: z.number().int().nonnegative().default(0),
    reservedCurrentEventQuantity: z.number().int().nonnegative().default(0),
    inMaintenanceQuantity: z.number().int().nonnegative().default(0),
    inCasesQuantity: z.number().int().nonnegative().default(0),
    hasUnavailability: z.boolean().default(false),
  });

export const logisticsCatalogModelsResponseSchema = z.object({
  items: z.array(logisticsCatalogModelSchema),
});

export const logisticsModelAvailabilityResponseSchema = z.object({
  items: z.array(logisticsCatalogModelSchema),
});

export const logisticsKitItemSchema = warehouseBundleItemSchema;

export const logisticsKitSchema = warehouseBundleSchema;

export const logisticsKitsResponseSchema = z.object({
  kits: z.array(logisticsKitSchema),
});

export const logisticsKitResponseSchema = z.object({
  kit: logisticsKitSchema,
});

export const logisticsKitsQuerySchema = z.object({
  q: optionalQueryText,
  categoryId: z.uuid().optional(),
  unitId: z.uuid().optional(),
  eventId: z.uuid().optional(),
  isActive: z.enum(['all', 'true', 'false']).default('true'),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const logisticsKitCreateRequestSchema =
  warehouseBundleCreateRequestSchema;

export const logisticsKitUpdateRequestSchema =
  warehouseBundleUpdateRequestSchema;

export const warehouseDispatchEventListQuerySchema = z.object({
  q: optionalQueryText,
  eventStatus: eventStatusFilterSchema.default('ALL'),
  dispatchStatus: warehouseDispatchStatusFilterSchema.default('ALL'),
  dateFrom: optionalDate,
  dateTo: optionalDate,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const warehouseDispatchKpiSchema = z.object({
  awaitingSeparation: z.number().int().nonnegative(),
  readyForCheckout: z.number().int().nonnegative(),
  inField: z.number().int().nonnegative(),
  withDamage: z.number().int().nonnegative(),
});

export const warehouseDispatchEventSummarySchema = z.object({
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  clientDisplayName: z.string().min(1),
  venueName: z.string().min(1),
  venueCityUf: z.string().nullable(),
  eventStatus: eventStatusSchema,
  equipmentStatus: equipmentStatusSchema,
  fieldStatus: fieldStatusSchema.nullable(),
  statusSummary: eventStatusSummarySchema,
  ...eventLifecycleFieldsShape,
  eventStartAt: z.iso.datetime(),
  eventEndAt: z.iso.datetime(),
  logisticsDepartureAt: z.iso.datetime().nullable(),
  logisticsReturnAt: z.iso.datetime().nullable(),
  logisticsListSentAt: z.iso.datetime().nullable(),
  logisticsListUpdatedAt: z.iso.datetime().nullable(),
  demandedUnits: z.number().int().nonnegative(),
  allocatedUnits: z.number().int().nonnegative(),
  checkedOutUnits: z.number().int().nonnegative(),
  returnedUnits: z.number().int().nonnegative(),
  damagedUnits: z.number().int().nonnegative(),
  dispatchStatus: warehouseDispatchStatusSchema,
  isLockedForLogisticsEdit: z.boolean(),
  editingListNumber: z.number().int().positive().nullable(),
});

export const warehouseDispatchEventListResponseSchema = z.object({
  items: z.array(warehouseDispatchEventSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  kpis: warehouseDispatchKpiSchema,
});

export const warehouseDispatchEventDetailResponseSchema = z.object({
  event: warehouseDispatchEventSummarySchema,
  demands: z.array(logisticsDemandSchema),
  allocations: z.array(logisticsAllocationSchema),
  equipmentLists: z.array(equipmentListSchema).default([]),
  pendingDelta: pendingEquipmentDeltaSchema.optional(),
  isLockedForLogisticsEdit: z.boolean(),
  editingListNumber: z.number().int().positive().nullable(),
  canManage: z.boolean(),
  listRevisedAfterSend: z.boolean(),
});

export const logisticsAvailableUnitSchema = z.object({
  entityType: logisticsEntityTypeSchema,
  id: z.uuid(),
  code: z.string().min(1),
  modelId: z.uuid(),
  modelName: z.string().min(1),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable().default(null),
  thumbPath: z.string().nullable(),
  nickname: z.string().nullable().default(null),
  serialNumber: z.string().nullable(),
  locationLabel: z.string().nullable(),
  integrityStatus: warehouseIntegrityStatusSchema.nullable(),
  linkedAssetCount: z.number().int().nonnegative().nullable(),
  activeItemCount: z.number().int().nonnegative().nullable().default(null),
  expectedItemCount: z.number().int().nonnegative().nullable().default(null),
  warehouse: warehouseReferenceSchema.nullable(),
});

export const logisticsAvailableUnitsResponseSchema = z.object({
  items: z.array(logisticsAvailableUnitSchema),
});

export const logisticsAvailabilityBreakdownTargetTypeSchema = z.enum([
  'ITEM_MODEL',
  'CASE_MODEL',
  'KIT',
]);

export const logisticsAvailabilityBreakdownQuerySchema = z.object({
  targetType: logisticsAvailabilityBreakdownTargetTypeSchema,
  targetId: z.uuid(),
});

export const logisticsAvailabilityBreakdownSummarySchema = z.object({
  totalPhysicalQuantity: z.number().int().nonnegative(),
  totalStandaloneQuantity: z.number().int().nonnegative().default(0),
  totalReservableQuantity: z.number().int().nonnegative().default(0),
  availableQuantity: z.number().int().nonnegative(),
  reservedOtherEventsQuantity: z.number().int().nonnegative(),
  reservedCurrentEventQuantity: z.number().int().nonnegative(),
  inMaintenanceQuantity: z.number().int().nonnegative(),
  inCasesQuantity: z.number().int().nonnegative(),
});

export const logisticsAvailabilityBreakdownEventSchema = z.object({
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  venueName: z.string().nullable().default(null),
  eventDate: z.iso.datetime(),
  windowStart: z.iso.datetime(),
  windowEnd: z.iso.datetime(),
  lifecycleLabel: z.string().min(1),
  quantity: z.number().int().positive(),
  breakdownNote: z.string().min(1),
  allocatedItemCodes: z.array(z.string()).default([]),
});

export const logisticsAvailabilityBreakdownCurrentEventSchema = z.object({
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  quantity: z.number().int().positive(),
  breakdownNote: z.string().min(1),
});

export const logisticsAvailabilityBreakdownMaintenanceOrderSchema = z.object({
  orderId: z.uuid(),
  orderCode: z.string().min(1),
  status: z.enum(['OPEN', 'IN_PROGRESS']),
  maintenanceType: z.enum(['INTERNAL', 'EXTERNAL']),
  externalProviderName: z.string().nullable().default(null),
  expectedReturnDate: z.string().nullable().default(null),
  quantity: z.number().int().positive(),
  itemCodes: z.array(z.string()).default([]),
});

export const logisticsAvailabilityBreakdownCaseLinkSchema = z.object({
  caseId: z.uuid(),
  caseModelId: z.uuid().nullable().default(null),
  caseCode: z.string().min(1),
  caseName: z.string().min(1),
  caseStatus: warehouseStatusSchema,
  quantity: z.number().int().positive(),
  assetCodes: z.array(z.string()).default([]),
});

export const logisticsAvailabilityBreakdownItemSchema = z.object({
  targetType: z.enum(['ITEM_MODEL', 'CASE_MODEL']),
  targetId: z.uuid(),
  name: z.string().min(1),
  photoUrl: z.string().nullable().default(null),
  categoryName: z.string().nullable().default(null),
  unitId: z.uuid().nullable().default(null),
  unitName: z.string().nullable().default(null),
  trackByAsset: z.boolean(),
  bulkCode: z.string().nullable().default(null),
});

export const logisticsAvailabilityBreakdownSingleSchema = z.object({
  targetType: z.enum(['ITEM_MODEL', 'CASE_MODEL']),
  targetId: z.uuid(),
  item: logisticsAvailabilityBreakdownItemSchema,
  eventWindow: z.object({
    start: z.iso.datetime(),
    end: z.iso.datetime(),
  }),
  summary: logisticsAvailabilityBreakdownSummarySchema,
  otherEvents: z.array(logisticsAvailabilityBreakdownEventSchema),
  currentEvent: logisticsAvailabilityBreakdownCurrentEventSchema.nullable(),
  maintenanceOrders: z.array(
    logisticsAvailabilityBreakdownMaintenanceOrderSchema,
  ),
  caseLinks: z.array(logisticsAvailabilityBreakdownCaseLinkSchema).default([]),
});

export const logisticsKitAvailabilityBreakdownComponentSchema =
  logisticsAvailabilityBreakdownItemSchema.extend({
    requiredPerKit: z.number().int().positive(),
    maxKitsFromComponent: z.number().int().nonnegative(),
    summary: logisticsAvailabilityBreakdownSummarySchema,
    otherEvents: z.array(logisticsAvailabilityBreakdownEventSchema),
    currentEvent: logisticsAvailabilityBreakdownCurrentEventSchema.nullable(),
    maintenanceOrders: z.array(
      logisticsAvailabilityBreakdownMaintenanceOrderSchema,
    ),
    caseLinks: z.array(logisticsAvailabilityBreakdownCaseLinkSchema).default([]),
  });

export const logisticsKitAvailabilityBreakdownSchema = z.object({
  targetType: z.literal('KIT'),
  targetId: z.uuid(),
  kitId: z.uuid(),
  kitName: z.string().min(1),
  unitId: z.uuid().nullable().default(null),
  unitName: z.string().nullable().default(null),
  maxAvailableKits: z.number().int().nonnegative(),
  eventWindow: z.object({
    start: z.iso.datetime(),
    end: z.iso.datetime(),
  }),
  components: z.array(logisticsKitAvailabilityBreakdownComponentSchema),
});

export const logisticsAvailabilityBreakdownResponseSchema = z.union([
  logisticsAvailabilityBreakdownSingleSchema,
  logisticsKitAvailabilityBreakdownSchema,
]);

export const logisticsActionResponseSchema = z.object({
  success: z.literal(true),
  affectedCount: z.number().int().nonnegative().optional(),
});

export type LogisticsTargetType = z.infer<typeof logisticsTargetTypeSchema>;
export type LogisticsEntityType = z.infer<typeof logisticsEntityTypeSchema>;
export type LogisticsAllocationStatus = z.infer<
  typeof logisticsAllocationStatusSchema
>;
export type LogisticsAllocationProgressFilter = z.infer<
  typeof logisticsAllocationProgressFilterSchema
>;
export type LogisticsListStatus = z.infer<typeof logisticsListStatusSchema>;
export type LogisticsListStatusFilter = z.infer<
  typeof logisticsListStatusFilterSchema
>;
export type WarehouseDispatchStatus = z.infer<
  typeof warehouseDispatchStatusSchema
>;
export type WarehouseDispatchStatusFilter = z.infer<
  typeof warehouseDispatchStatusFilterSchema
>;
export type LogisticsEventListQuery = z.infer<
  typeof logisticsEventListQuerySchema
>;
export type LogisticsAvailableUnitsQuery = z.infer<
  typeof logisticsAvailableUnitsQuerySchema
>;
export type LogisticsCatalogModelsQuery = z.infer<
  typeof logisticsCatalogModelsQuerySchema
>;
export type LogisticsDemandCreateRequest = z.infer<
  typeof logisticsDemandCreateRequestSchema
>;
export type LogisticsDemandUpdateRequest = z.infer<
  typeof logisticsDemandUpdateRequestSchema
>;
export type LogisticsKitApplyRequest = z.infer<
  typeof logisticsKitApplyRequestSchema
>;
export type LogisticsAllocationCreateRequest = z.infer<
  typeof logisticsAllocationCreateRequestSchema
>;
export type LogisticsCheckinRequest = z.infer<
  typeof logisticsCheckinRequestSchema
>;
export type LogisticsDamageRequest = z.infer<typeof logisticsDamageRequestSchema>;
export type LogisticsAvailabilityFields = z.infer<
  typeof logisticsAvailabilityFieldsSchema
>;
export type LogisticsBulkCheckout = z.infer<typeof logisticsBulkCheckoutSchema>;
export type WarehouseBulkCheckoutRequest = z.infer<
  typeof warehouseBulkCheckoutRequestSchema
>;
export type WarehouseBulkCheckinRequest = z.infer<
  typeof warehouseBulkCheckinRequestSchema
>;
export type WarehouseBulkCheckoutResponse = z.infer<
  typeof warehouseBulkCheckoutResponseSchema
>;
export type WarehouseScanMode = z.infer<typeof warehouseScanModeSchema>;
export type WarehouseScanRequest = z.infer<typeof warehouseScanRequestSchema>;
export type WarehouseScanAction = z.infer<typeof warehouseScanActionSchema>;
export type WarehouseScanResponse = z.infer<typeof warehouseScanResponseSchema>;
export type WarehouseScanOptionsQuery = z.infer<
  typeof warehouseScanOptionsQuerySchema
>;
export type WarehouseScanOption = z.infer<typeof warehouseScanOptionSchema>;
export type WarehouseScanOptionsResponse = z.infer<
  typeof warehouseScanOptionsResponseSchema
>;
export type LogisticsEventCounts = z.infer<typeof logisticsEventCountsSchema>;
export type LogisticsEventSummary = z.infer<typeof logisticsEventSummarySchema>;
export type LogisticsEventListResponse = z.infer<
  typeof logisticsEventListResponseSchema
>;
export type LogisticsKpiSummary = z.infer<typeof logisticsKpiSummarySchema>;
export type LogisticsKpiSummaryResponse = z.infer<
  typeof logisticsKpiSummaryResponseSchema
>;
export type LogisticsDemand = z.infer<typeof logisticsDemandSchema>;
export type LogisticsAllocationBase = z.infer<
  typeof logisticsAllocationBaseSchema
>;
export type WarehouseAutoAllocateRequest = z.infer<
  typeof warehouseAutoAllocateRequestSchema
>;
export type LogisticsAllocation = z.infer<typeof logisticsAllocationSchema>;
export type LogisticsEventDetailResponse = z.infer<
  typeof logisticsEventDetailResponseSchema
>;
export type LogisticsCatalogModel = z.infer<typeof logisticsCatalogModelSchema>;
export type LogisticsCatalogModelsResponse = z.infer<
  typeof logisticsCatalogModelsResponseSchema
>;
export type LogisticsModelAvailabilityResponse = z.infer<
  typeof logisticsModelAvailabilityResponseSchema
>;
export type LogisticsKitItem = z.infer<typeof logisticsKitItemSchema>;
export type LogisticsKit = z.infer<typeof logisticsKitSchema>;
export type LogisticsKitsResponse = z.infer<typeof logisticsKitsResponseSchema>;
export type LogisticsKitResponse = z.infer<typeof logisticsKitResponseSchema>;
export type LogisticsKitsQuery = z.infer<typeof logisticsKitsQuerySchema>;
export type LogisticsKitCreateRequest = z.infer<
  typeof logisticsKitCreateRequestSchema
>;
export type LogisticsKitUpdateRequest = z.infer<
  typeof logisticsKitUpdateRequestSchema
>;
export type WarehouseDispatchEventListQuery = z.infer<
  typeof warehouseDispatchEventListQuerySchema
>;
export type WarehouseDispatchKpi = z.infer<typeof warehouseDispatchKpiSchema>;
export type WarehouseDispatchEventSummary = z.infer<
  typeof warehouseDispatchEventSummarySchema
>;
export type WarehouseDispatchEventListResponse = z.infer<
  typeof warehouseDispatchEventListResponseSchema
>;
export type WarehouseDispatchEventDetailResponse = z.infer<
  typeof warehouseDispatchEventDetailResponseSchema
>;
export type LogisticsAvailableUnit = z.infer<typeof logisticsAvailableUnitSchema>;
export type LogisticsAvailableUnitsResponse = z.infer<
  typeof logisticsAvailableUnitsResponseSchema
>;
export type LogisticsAvailabilityBreakdownTargetType = z.infer<
  typeof logisticsAvailabilityBreakdownTargetTypeSchema
>;
export type LogisticsAvailabilityBreakdownQuery = z.infer<
  typeof logisticsAvailabilityBreakdownQuerySchema
>;
export type LogisticsAvailabilityBreakdownSummary = z.infer<
  typeof logisticsAvailabilityBreakdownSummarySchema
>;
export type LogisticsAvailabilityBreakdownEvent = z.infer<
  typeof logisticsAvailabilityBreakdownEventSchema
>;
export type LogisticsAvailabilityBreakdownCurrentEvent = z.infer<
  typeof logisticsAvailabilityBreakdownCurrentEventSchema
>;
export type LogisticsAvailabilityBreakdownMaintenanceOrder = z.infer<
  typeof logisticsAvailabilityBreakdownMaintenanceOrderSchema
>;
export type LogisticsAvailabilityBreakdownCaseLink = z.infer<
  typeof logisticsAvailabilityBreakdownCaseLinkSchema
>;
export type LogisticsAvailabilityBreakdownItem = z.infer<
  typeof logisticsAvailabilityBreakdownItemSchema
>;
export type LogisticsAvailabilityBreakdownSingle = z.infer<
  typeof logisticsAvailabilityBreakdownSingleSchema
>;
export type LogisticsKitAvailabilityBreakdownComponent = z.infer<
  typeof logisticsKitAvailabilityBreakdownComponentSchema
>;
export type LogisticsKitAvailabilityBreakdown = z.infer<
  typeof logisticsKitAvailabilityBreakdownSchema
>;
export type LogisticsAvailabilityBreakdownResponse = z.infer<
  typeof logisticsAvailabilityBreakdownResponseSchema
>;
export type LogisticsActionResponse = z.infer<typeof logisticsActionResponseSchema>;
