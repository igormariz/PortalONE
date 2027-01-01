import { z } from 'zod';

export const warehouseReturnCheckModeSchema = z.enum(['EVENT', 'FREE']);
export const warehouseReturnCheckOutcomeSchema = z.enum(['OK', 'MAINTENANCE']);
export const warehouseReturnCheckTargetTypeSchema = z.enum([
  'CASE',
  'ASSET',
  'MODEL_QUANTITY',
]);
export const warehouseMaintenanceOrderStatusSchema = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'DISCARDED',
]);
export const warehouseReturnCheckHistoryFilterSchema = z.enum([
  'ALL',
  'OK',
  'MAINTENANCE',
]);

const optionalQueryText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => (value ? value : undefined));

const optionalText = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .transform((value) => (value === null || value === '' ? null : value))
    .optional();

export const warehouseReturnCheckEventsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const warehouseReturnCheckEventSchema = z.object({
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  eventDate: z.iso.datetime(),
  coordinatorName: z.string().nullable(),
  producerName: z.string().nullable(),
  totalOut: z.number().int().nonnegative(),
  checkedCount: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
});

export const warehouseReturnCheckEventsResponseSchema = z.object({
  items: z.array(warehouseReturnCheckEventSchema),
  pendingTotal: z.number().int().nonnegative(),
});

export const warehouseReturnCheckItemsQuerySchema = z
  .object({
    mode: warehouseReturnCheckModeSchema.default('EVENT'),
    eventId: z.uuid().optional(),
    search: optionalQueryText,
    limit: z.coerce.number().int().min(1).max(200).default(100),
  })
  .superRefine((value, context) => {
    if (value.mode === 'EVENT' && !value.eventId) {
      context.addIssue({
        code: 'custom',
        path: ['eventId'],
        message: 'Selecione um evento para listar os itens pendentes.',
      });
    }
  });

export const warehouseReturnCheckItemSchema = z.object({
  allocationId: z.uuid().nullable(),
  targetType: warehouseReturnCheckTargetTypeSchema,
  caseId: z.uuid().nullable(),
  assetId: z.uuid().nullable(),
  equipmentModelId: z.uuid().nullable().default(null),
  quantity: z.number().int().positive().default(1),
  code: z.string().min(1),
  name: z.string().min(1),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable().default(null),
  photoUrl: z.string().nullable(),
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  eventDate: z.iso.datetime(),
});

export const warehouseReturnCheckItemsResponseSchema = z.object({
  items: z.array(warehouseReturnCheckItemSchema),
});

export const warehouseReturnCheckLookupQuerySchema = z
  .object({
    mode: warehouseReturnCheckModeSchema.default('EVENT'),
    eventId: z.uuid().optional(),
    code: z
      .string()
      .trim()
      .min(1, 'Informe o código ou leia o QR Code.')
      .max(500),
  })
  .superRefine((value, context) => {
    if (value.mode === 'EVENT' && !value.eventId) {
      context.addIssue({
        code: 'custom',
        path: ['eventId'],
        message: 'Selecione o evento para localizar o item.',
      });
    }
  });

export const warehouseReturnCheckPendingEventSchema = z.object({
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  eventDate: z.iso.datetime(),
  pendingQuantity: z.number().int().nonnegative().default(0),
});
export type WarehouseReturnCheckPendingEvent = z.infer<
  typeof warehouseReturnCheckPendingEventSchema
>;

export const warehouseReturnCheckQuantityModelSchema = z.object({
  equipmentModelId: z.uuid(),
  code: z.string().min(1),
  name: z.string().min(1),
  photoUrl: z.string().nullable(),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable(),
});
export type WarehouseReturnCheckQuantityModel = z.infer<
  typeof warehouseReturnCheckQuantityModelSchema
>;

export const warehouseReturnCheckLookupResponseSchema = z.object({
  item: warehouseReturnCheckItemSchema.nullable(),
  pendingEvents: z
    .array(warehouseReturnCheckPendingEventSchema)
    .default([]),
  modelQuantity: warehouseReturnCheckQuantityModelSchema
    .nullable()
    .default(null),
});

export const warehouseReturnCheckConfirmRequestSchema = z
  .object({
    mode: warehouseReturnCheckModeSchema,
    eventId: z.uuid().nullable().optional(),
    allocationId: z.uuid().nullable().optional(),
    equipmentModelId: z.uuid().nullable().optional(),
    code: z
      .union([z.string().trim().max(500), z.null()])
      .transform((value) => (value === null || value === '' ? null : value))
      .optional(),
    quantity: z.coerce.number().int().min(1).max(9_999).optional(),
    outcome: warehouseReturnCheckOutcomeSchema,
    notes: optionalText(2_000),
  })
  .superRefine((value, context) => {
    if (value.mode === 'EVENT' && !value.eventId) {
      context.addIssue({
        code: 'custom',
        path: ['eventId'],
        message: 'Selecione o evento para confirmar o retorno.',
      });
    }
    if (!value.allocationId && !value.code && !value.equipmentModelId) {
      context.addIssue({
        code: 'custom',
        path: ['allocationId'],
        message: 'Informe a alocação ou o código do equipamento.',
      });
    }
  });

export const warehouseReturnCheckRecordSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  allocationId: z.uuid().nullable(),
  targetType: warehouseReturnCheckTargetTypeSchema,
  caseId: z.uuid().nullable(),
  assetId: z.uuid().nullable(),
  equipmentModelId: z.uuid().nullable().default(null),
  quantity: z.number().int().positive().default(1),
  itemCode: z.string().min(1),
  itemName: z.string().min(1),
  mode: warehouseReturnCheckModeSchema,
  outcome: warehouseReturnCheckOutcomeSchema,
  notes: z.string().nullable(),
  checkedByUserId: z.uuid().nullable(),
  checkedByName: z.string().min(1),
  checkedAt: z.iso.datetime(),
});

export const warehouseMaintenanceOrderSchema = z.object({
  id: z.uuid(),
  targetType: warehouseReturnCheckTargetTypeSchema,
  caseId: z.uuid().nullable(),
  assetId: z.uuid().nullable(),
  equipmentModelId: z.uuid().nullable().default(null),
  quantity: z.number().int().positive().default(1),
  itemCode: z.string().min(1),
  itemName: z.string().min(1),
  orderNumber: z.number().int().positive(),
  orderCode: z.string().min(1),
  origin: z.enum(['RETURN_CHECK', 'MANUAL']),
  maintenanceType: z.enum(['INTERNAL', 'EXTERNAL']),
  unitId: z.uuid().nullable(),
  externalProviderPersonId: z.uuid().nullable(),
  costCenterUnitId: z.uuid().nullable(),
  assignedTechnicianName: z.string().nullable(),
  sentToExternalAt: z.iso.datetime().nullable(),
  expectedReturnDate: z.string().nullable(),
  returnedFromExternalAt: z.iso.datetime().nullable(),
  diagnosisNotes: z.string().nullable(),
  totalCostCents: z.number().int().nonnegative(),
  sourceEventId: z.uuid().nullable(),
  returnCheckId: z.uuid().nullable(),
  status: warehouseMaintenanceOrderStatusSchema,
  reportedNotes: z.string().nullable(),
  reportedByUserId: z.uuid().nullable(),
  reportedByName: z.string().min(1),
  reportedAt: z.iso.datetime(),
  resolvedByUserId: z.uuid().nullable(),
  resolvedByName: z.string().nullable(),
  resolvedAt: z.iso.datetime().nullable(),
  resolutionNotes: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const warehouseReturnCheckConfirmResponseSchema = z.object({
  success: z.literal(true),
  check: warehouseReturnCheckRecordSchema,
  maintenanceOrder: warehouseMaintenanceOrderSchema.nullable(),
});

export const warehouseReturnCheckHistoryQuerySchema = z.object({
  eventId: z.uuid().optional(),
  outcome: z
    .union([warehouseReturnCheckHistoryFilterSchema, z.literal('')])
    .transform((value) => (value === '' ? 'ALL' : value))
    .default('ALL'),
  search: optionalQueryText,
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const warehouseReturnCheckHistoryItemSchema =
  warehouseReturnCheckRecordSchema.extend({
    eventCode: z.string().min(1),
    eventName: z.string().min(1),
    eventDate: z.iso.datetime(),
  });

export const warehouseReturnCheckHistoryResponseSchema = z.object({
  items: z.array(warehouseReturnCheckHistoryItemSchema),
});

export type WarehouseReturnCheckMode = z.infer<
  typeof warehouseReturnCheckModeSchema
>;
export type WarehouseReturnCheckOutcome = z.infer<
  typeof warehouseReturnCheckOutcomeSchema
>;
export type WarehouseReturnCheckTargetType = z.infer<
  typeof warehouseReturnCheckTargetTypeSchema
>;
export type WarehouseMaintenanceOrderStatus = z.infer<
  typeof warehouseMaintenanceOrderStatusSchema
>;
export type WarehouseReturnCheckHistoryFilter = z.infer<
  typeof warehouseReturnCheckHistoryFilterSchema
>;
export type WarehouseReturnCheckEventsQuery = z.infer<
  typeof warehouseReturnCheckEventsQuerySchema
>;
export type WarehouseReturnCheckEvent = z.infer<
  typeof warehouseReturnCheckEventSchema
>;
export type WarehouseReturnCheckEventsResponse = z.infer<
  typeof warehouseReturnCheckEventsResponseSchema
>;
export type WarehouseReturnCheckItemsQuery = z.infer<
  typeof warehouseReturnCheckItemsQuerySchema
>;
export type WarehouseReturnCheckItem = z.infer<
  typeof warehouseReturnCheckItemSchema
>;
export type WarehouseReturnCheckItemsResponse = z.infer<
  typeof warehouseReturnCheckItemsResponseSchema
>;
export type WarehouseReturnCheckLookupQuery = z.infer<
  typeof warehouseReturnCheckLookupQuerySchema
>;
export type WarehouseReturnCheckLookupResponse = z.infer<
  typeof warehouseReturnCheckLookupResponseSchema
>;
export type WarehouseReturnCheckConfirmRequest = z.infer<
  typeof warehouseReturnCheckConfirmRequestSchema
>;
export type WarehouseReturnCheckRecord = z.infer<
  typeof warehouseReturnCheckRecordSchema
>;
export type WarehouseMaintenanceOrder = z.infer<
  typeof warehouseMaintenanceOrderSchema
>;
export type WarehouseReturnCheckConfirmResponse = z.infer<
  typeof warehouseReturnCheckConfirmResponseSchema
>;
export type WarehouseReturnCheckHistoryQuery = z.infer<
  typeof warehouseReturnCheckHistoryQuerySchema
>;
export type WarehouseReturnCheckHistoryItem = z.infer<
  typeof warehouseReturnCheckHistoryItemSchema
>;
export type WarehouseReturnCheckHistoryResponse = z.infer<
  typeof warehouseReturnCheckHistoryResponseSchema
>;
