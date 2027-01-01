import { z } from 'zod';
import { eventStatusSummarySchema } from './equipment-status.js';

export const equipmentListStatusSchema = z.enum([
  'EDITING',
  'SENT',
  'IN_SEPARATION',
  'COMPLETED',
]);
export type EquipmentListStatus = z.infer<typeof equipmentListStatusSchema>;

export const EQUIPMENT_LIST_STATUS_LABELS: Record<
  EquipmentListStatus,
  string
> = {
  EDITING: 'Em edição',
  SENT: 'Enviada ao Armazém',
  IN_SEPARATION: 'Em separação',
  COMPLETED: 'Concluída',
};

export const equipmentListActionTypeSchema = z.enum(['ADDED', 'REMOVED']);
export type EquipmentListActionType = z.infer<
  typeof equipmentListActionTypeSchema
>;

export const EQUIPMENT_LIST_ACTION_LABELS: Record<
  EquipmentListActionType,
  string
> = {
  ADDED: 'Adicionado',
  REMOVED: 'Retirado',
};

export const equipmentListTargetTypeSchema = z.enum([
  'ITEM_MODEL',
  'CASE_MODEL',
]);
export type EquipmentListTargetType = z.infer<
  typeof equipmentListTargetTypeSchema
>;

export const equipmentListUserRefSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
});
export type EquipmentListUserRef = z.infer<typeof equipmentListUserRefSchema>;

export const equipmentListItemSchema = z.object({
  id: z.uuid(),
  listId: z.uuid(),
  targetType: equipmentListTargetTypeSchema,
  equipmentId: z.uuid().nullable(),
  caseModelId: z.uuid().nullable(),
  equipmentName: z.string().min(1),
  actionType: equipmentListActionTypeSchema,
  quantity: z.number().int().positive(),
  processedQuantity: z.number().int().nonnegative(),
  isChecked: z.boolean(),
  processedAt: z.iso.datetime().nullable(),
  processedBy: equipmentListUserRefSchema.nullable(),
  createdAt: z.iso.datetime(),
});
export type EquipmentListItem = z.infer<typeof equipmentListItemSchema>;

export const equipmentListSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  listNumber: z.number().int().positive(),
  listLabel: z.string().min(1),
  status: equipmentListStatusSchema,
  isDelta: z.boolean(),
  addedTotalQty: z.number().int().nonnegative(),
  removedTotalQty: z.number().int().nonnegative(),
  totalQty: z.number().int().nonnegative(),
  processedQty: z.number().int().nonnegative(),
  summaryText: z.string().min(1),
  progressText: z.string().min(1),
  sentAt: z.iso.datetime().nullable(),
  sentBy: equipmentListUserRefSchema.nullable(),
  editingStartedAt: z.iso.datetime().nullable(),
  editingStartedBy: equipmentListUserRefSchema.nullable(),
  separationStartedAt: z.iso.datetime().nullable(),
  separationStartedBy: equipmentListUserRefSchema.nullable(),
  separationCompletedAt: z.iso.datetime().nullable(),
  separationCompletedBy: equipmentListUserRefSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  items: z.array(equipmentListItemSchema),
});
export type EquipmentList = z.infer<typeof equipmentListSchema>;

export const equipmentDeltaItemSchema = z.object({
  targetType: equipmentListTargetTypeSchema,
  equipmentId: z.uuid().nullable(),
  caseModelId: z.uuid().nullable(),
  equipmentName: z.string().min(1),
  quantity: z.number().int().positive(),
});
export type EquipmentDeltaItem = z.infer<typeof equipmentDeltaItemSchema>;

export const pendingEquipmentDeltaSchema = z.object({
  hasChanges: z.boolean(),
  nextListNumber: z.number().int().positive(),
  addedItems: z.array(equipmentDeltaItemSchema),
  removedItems: z.array(equipmentDeltaItemSchema),
  addedTotalQty: z.number().int().nonnegative(),
  removedTotalQty: z.number().int().nonnegative(),
});
export type PendingEquipmentDelta = z.infer<
  typeof pendingEquipmentDeltaSchema
>;

export const warehouseSeparationListQueueStatusFilterSchema = z.enum([
  'ALL',
  'SENT',
  'EDITING',
  'IN_SEPARATION',
  'COMPLETED',
]);
export type WarehouseSeparationListQueueStatusFilter = z.infer<
  typeof warehouseSeparationListQueueStatusFilterSchema
>;

export const warehouseSeparationListQueueQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: warehouseSeparationListQueueStatusFilterSchema.optional(),
});
export type WarehouseSeparationListQueueQuery = z.infer<
  typeof warehouseSeparationListQueueQuerySchema
>;

export const warehouseSeparationListQueueItemSchema = z.object({
  listId: z.uuid(),
  listNumber: z.number().int().positive(),
  listLabel: z.string().min(1),
  listSummary: z.string().min(1),
  isDelta: z.boolean(),
  status: equipmentListStatusSchema,
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  eventDate: z.iso.datetime(),
  coordinatorName: z.string().nullable(),
  producerName: z.string().nullable(),
  eventLineName: z.string().nullable(),
  sentAt: z.iso.datetime().nullable(),
  sentByName: z.string().nullable(),
  editingStartedAt: z.iso.datetime().nullable(),
  editingByName: z.string().nullable(),
  separationStartedAt: z.iso.datetime().nullable(),
  separationStartedByName: z.string().nullable(),
  separationCompletedAt: z.iso.datetime().nullable(),
  separationCompletedByName: z.string().nullable(),
  addedTotalQty: z.number().int().nonnegative(),
  removedTotalQty: z.number().int().nonnegative(),
  checkedItemsCount: z.number().int().nonnegative(),
  totalItemsCount: z.number().int().nonnegative(),
});
export type WarehouseSeparationListQueueItem = z.infer<
  typeof warehouseSeparationListQueueItemSchema
>;

export const warehouseSeparationListQueueResponseSchema = z.object({
  items: z.array(warehouseSeparationListQueueItemSchema),
  total: z.number().int().nonnegative(),
});
export type WarehouseSeparationListQueueResponse = z.infer<
  typeof warehouseSeparationListQueueResponseSchema
>;

export const equipmentListSeparatedUnitSchema = z.object({
  id: z.uuid(),
  unitCode: z.string().min(1),
  unitName: z.string(),
  processedAt: z.iso.datetime(),
  processedByName: z.string().nullable(),
});
export type EquipmentListSeparatedUnit = z.infer<
  typeof equipmentListSeparatedUnitSchema
>;

export const equipmentListRemovedInLaterListSchema = z.object({
  listId: z.uuid(),
  listNumber: z.number().int().positive(),
  listLabel: z.string().min(1),
  quantity: z.number().int().positive(),
});
export type EquipmentListRemovedInLaterList = z.infer<
  typeof equipmentListRemovedInLaterListSchema
>;

export const warehouseSeparationListDetailItemSchema = z.object({
  id: z.uuid(),
  targetType: equipmentListTargetTypeSchema.default('ITEM_MODEL'),
  equipmentId: z.uuid().nullable(),
  caseModelId: z.uuid().nullable(),
  equipmentNameSnapshot: z.string().min(1),
  categoryId: z.uuid().nullable().default(null),
  categoryName: z.string().nullable().default(null),
  modelCode: z.string().nullable().default(null),
  notes: z.string().nullable().default(null),
  actionType: equipmentListActionTypeSchema,
  quantity: z.number().int().positive(),
  processedQuantity: z.number().int().nonnegative(),
  isChecked: z.boolean(),
  processedAt: z.iso.datetime().nullable(),
  processedByName: z.string().nullable(),
  separatedUnits: z.array(equipmentListSeparatedUnitSchema),
  removedInLaterLists: z.array(equipmentListRemovedInLaterListSchema),
  laterRemovedTotalQty: z.number().int().nonnegative(),
});
export type WarehouseSeparationListDetailItem = z.infer<
  typeof warehouseSeparationListDetailItemSchema
>;

export const warehouseSeparationListDetailSchema = z.object({
  id: z.uuid(),
  listNumber: z.number().int().positive(),
  listLabel: z.string().min(1),
  listSummary: z.string().min(1),
  isDelta: z.boolean(),
  status: equipmentListStatusSchema,
  addedTotalQty: z.number().int().nonnegative(),
  removedTotalQty: z.number().int().nonnegative(),
  checkedItemsCount: z.number().int().nonnegative(),
  totalItemsCount: z.number().int().nonnegative(),
  sentAt: z.iso.datetime().nullable(),
  sentByName: z.string().nullable(),
  editingStartedAt: z.iso.datetime().nullable(),
  editingByName: z.string().nullable(),
  separationStartedAt: z.iso.datetime().nullable(),
  separationStartedByName: z.string().nullable(),
  separationCompletedAt: z.iso.datetime().nullable(),
  separationCompletedByName: z.string().nullable(),
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventName: z.string().min(1),
  eventDate: z.iso.datetime(),
  venueName: z.string().nullable(),
  coordinatorName: z.string().nullable(),
  producerName: z.string().nullable(),
  eventLineName: z.string().nullable(),
  items: z.array(warehouseSeparationListDetailItemSchema),
});
export type WarehouseSeparationListDetail = z.infer<
  typeof warehouseSeparationListDetailSchema
>;

export const equipmentListsResponseSchema = z.object({
  lists: z.array(equipmentListSchema),
  pendingDelta: pendingEquipmentDeltaSchema,
  statusSummary: eventStatusSummarySchema,
});
export type EquipmentListsResponse = z.infer<
  typeof equipmentListsResponseSchema
>;

export const equipmentListActionResponseSchema = z.object({
  success: z.literal(true),
  list: equipmentListSchema,
  pendingDelta: pendingEquipmentDeltaSchema,
  statusSummary: eventStatusSummarySchema,
});
export type EquipmentListActionResponse = z.infer<
  typeof equipmentListActionResponseSchema
>;

export const warehouseEquipmentListItemUpdateRequestSchema = z
  .object({
    isChecked: z.boolean().optional(),
    processedQuantity: z.coerce.number().int().min(0).max(9999).optional(),
  })
  .refine(
    (value) =>
      value.isChecked !== undefined || value.processedQuantity !== undefined,
    {
      message: 'Informe isChecked ou processedQuantity.',
    },
  );
export type WarehouseEquipmentListItemUpdateRequest = z.infer<
  typeof warehouseEquipmentListItemUpdateRequestSchema
>;

export const warehouseEquipmentListItemUpdateResponseSchema = z.object({
  success: z.literal(true),
  item: equipmentListItemSchema,
  list: equipmentListSchema,
  statusSummary: eventStatusSummarySchema,
});
export type WarehouseEquipmentListItemUpdateResponse = z.infer<
  typeof warehouseEquipmentListItemUpdateResponseSchema
>;

export const warehouseEquipmentListLookupQuerySchema = z.object({
  code: z.string().trim().min(1).max(300),
  mode: equipmentListActionTypeSchema.default('ADDED'),
});
export type WarehouseEquipmentListLookupQuery = z.infer<
  typeof warehouseEquipmentListLookupQuerySchema
>;

export const warehouseEquipmentListLookupStatusSchema = z.enum([
  'READY',
  'MODEL_QUANTITY',
  'ALREADY_SELECTED',
  'NOT_IN_LIST',
  'ALREADY_FULFILLED',
  'NOT_FOUND',
]);
export type WarehouseEquipmentListLookupStatus = z.infer<
  typeof warehouseEquipmentListLookupStatusSchema
>;

export const warehouseEquipmentListLookupUnitSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  name: z.string().min(1),
  photoUrl: z.string().min(1).nullable(),
  modelName: z.string().min(1),
  categoryName: z.string().nullable(),
  contentsSummary: z.string().nullable(),
});
export type WarehouseEquipmentListLookupUnit = z.infer<
  typeof warehouseEquipmentListLookupUnitSchema
>;

export const warehouseEquipmentListLookupResponseSchema = z.object({
  status: warehouseEquipmentListLookupStatusSchema,
  code: z.string(),
  listId: z.uuid(),
  listNumber: z.number().int().positive(),
  listLabel: z.string().min(1),
  mode: equipmentListActionTypeSchema,
  message: z.string().min(1),
  listItemId: z.uuid().nullable(),
  equipmentName: z.string().nullable(),
  neededQuantity: z.number().int().nonnegative().nullable(),
  separatedQuantity: z.number().int().nonnegative().nullable(),
  modelId: z.uuid().nullable().default(null),
  name: z.string().nullable().default(null),
  photoUrl: z.string().nullable().default(null),
  requestedQuantity: z.number().int().nonnegative().nullable().default(null),
  remainingQuantity: z.number().int().nonnegative().nullable().default(null),
  availableStockQuantity: z.number().int().nonnegative().nullable().default(null),
  unit: warehouseEquipmentListLookupUnitSchema.nullable(),
  alreadySelectedReason: z.string().nullable(),
});
export type WarehouseEquipmentListLookupResponse = z.infer<
  typeof warehouseEquipmentListLookupResponseSchema
>;

export const warehouseEquipmentListConfirmUnitRequestSchema = z.object({
  code: z.string().trim().min(1).max(300),
  mode: equipmentListActionTypeSchema.default('ADDED'),
  quantity: z.coerce.number().int().min(1).max(9_999).optional(),
});
export type WarehouseEquipmentListConfirmUnitRequest = z.infer<
  typeof warehouseEquipmentListConfirmUnitRequestSchema
>;

export const warehouseEquipmentListUnitMutationResponseSchema = z.object({
  success: z.literal(true),
  item: warehouseSeparationListDetailItemSchema,
  list: equipmentListSchema,
  statusSummary: eventStatusSummarySchema,
});
export type WarehouseEquipmentListUnitMutationResponse = z.infer<
  typeof warehouseEquipmentListUnitMutationResponseSchema
>;

export const warehouseEquipmentListAvailableModeSchema = z.enum([
  'SERIALIZED',
  'BULK',
]);
export type WarehouseEquipmentListAvailableMode = z.infer<
  typeof warehouseEquipmentListAvailableModeSchema
>;

export const warehouseEquipmentListAvailableItemSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  serialNumber: z.string().nullable().default(null),
  notes: z.string().nullable().default(null),
  status: z.string().min(1),
});
export type WarehouseEquipmentListAvailableItem = z.infer<
  typeof warehouseEquipmentListAvailableItemSchema
>;

export const warehouseEquipmentListAvailableItemsResponseSchema = z.object({
  listItemId: z.uuid(),
  itemName: z.string().min(1),
  targetType: equipmentListTargetTypeSchema,
  mode: warehouseEquipmentListAvailableModeSchema,
  categoryName: z.string().nullable(),
  neededQty: z.number().int().nonnegative(),
  separatedQty: z.number().int().nonnegative(),
  remainingQty: z.number().int().nonnegative(),
  availableQuantity: z.number().int().nonnegative(),
  items: z.array(warehouseEquipmentListAvailableItemSchema),
});
export type WarehouseEquipmentListAvailableItemsResponse = z.infer<
  typeof warehouseEquipmentListAvailableItemsResponseSchema
>;

export const warehouseEquipmentListConfirmSelectionRequestSchema = z
  .object({
    codes: z
      .array(z.string().trim().min(1).max(300))
      .max(999)
      .optional(),
    quantity: z.coerce.number().int().min(1).max(9_999).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const hasCodes = value.codes !== undefined;
    const hasQuantity = value.quantity !== undefined;
    if (!hasCodes && !hasQuantity) {
      context.addIssue({
        code: 'custom',
        message:
          'Informe os códigos dos itens ou a quantidade para confirmar a saída.',
      });
      return;
    }
    if (hasCodes && hasQuantity) {
      context.addIssue({
        code: 'custom',
        message:
          'Informe apenas os códigos dos itens ou a quantidade, não ambos.',
      });
      return;
    }
    if (hasCodes && value.codes?.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['codes'],
        message: 'Selecione ao menos um item para confirmar a saída.',
      });
    }
  });
export type WarehouseEquipmentListConfirmSelectionRequest = z.infer<
  typeof warehouseEquipmentListConfirmSelectionRequestSchema
>;

export const warehouseEquipmentListConfirmSelectionResponseSchema = z.object({
  success: z.literal(true),
  item: warehouseSeparationListDetailItemSchema,
  list: equipmentListSchema,
  statusSummary: eventStatusSummarySchema,
  separatedQty: z.number().int().nonnegative(),
  remainingQty: z.number().int().nonnegative(),
  confirmedCodes: z.array(z.string().min(1)),
});
export type WarehouseEquipmentListConfirmSelectionResponse = z.infer<
  typeof warehouseEquipmentListConfirmSelectionResponseSchema
>;

export const eventStatusLogCategorySchema = z.enum([
  'EQUIPMENT_LIST',
  'WAREHOUSE',
  'FIELD_STATUS',
  'SYSTEM',
]);
export type EventStatusLogCategory = z.infer<
  typeof eventStatusLogCategorySchema
>;

export const EVENT_STATUS_LOG_CATEGORY_LABELS: Record<
  EventStatusLogCategory,
  string
> = {
  EQUIPMENT_LIST: 'Lista de equipamentos',
  WAREHOUSE: 'Armazém',
  FIELD_STATUS: 'Status de campo',
  SYSTEM: 'Sistema',
};

export const eventStatusLogSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  category: eventStatusLogCategorySchema,
  statusCode: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable(),
  listId: z.uuid().nullable(),
  listNumber: z.number().int().positive().nullable(),
  listLabel: z.string().nullable(),
  teamDayId: z.uuid().nullable(),
  occurredAt: z.iso.datetime(),
  recordedAt: z.iso.datetime(),
  isManualDatetime: z.boolean(),
  recordedBy: equipmentListUserRefSchema.nullable(),
});
export type EventStatusLog = z.infer<typeof eventStatusLogSchema>;

export const eventStatusLogsResponseSchema = z.object({
  items: z.array(eventStatusLogSchema),
  logs: z.array(eventStatusLogSchema),
  total: z.number().int().nonnegative(),
});
export type EventStatusLogsResponse = z.infer<
  typeof eventStatusLogsResponseSchema
>;

export function pluralizePt(
  quantity: number,
  singular: string,
  plural: string,
): string {
  return `${quantity} ${quantity === 1 ? singular : plural}`;
}

export function formatEquipmentListLabel(listNumber: number): string {
  return `Lista ${String(Math.max(1, listNumber)).padStart(2, '0')}`;
}

export function formatEquipmentListSummary(input: {
  listNumber: number;
  status: EquipmentListStatus;
  isDelta: boolean;
  addedTotalQty: number;
  removedTotalQty: number;
}): string {
  const label = formatEquipmentListLabel(input.listNumber);

  if (input.isDelta) {
    const hasRemoved = input.removedTotalQty > 0;
    const hasAdded = input.addedTotalQty > 0;
    if (hasRemoved && hasAdded) {
      return `${label} — ${pluralizePt(
        input.removedTotalQty,
        'equipamento removido',
        'equipamentos removidos',
      )} e ${pluralizePt(
        input.addedTotalQty,
        'adicionado',
        'adicionados',
      )}`;
    }
    if (hasRemoved) {
      return `${label} — ${pluralizePt(
        input.removedTotalQty,
        'equipamento removido',
        'equipamentos removidos',
      )}`;
    }
    if (hasAdded) {
      return `${label} — ${pluralizePt(
        input.addedTotalQty,
        'equipamento adicionado',
        'equipamentos adicionados',
      )}`;
    }
    return `${label} — sem alterações`;
  }

  if (input.status === 'COMPLETED') {
    return `${label} — ${pluralizePt(
      input.addedTotalQty,
      'equipamento separado',
      'equipamentos separados',
    )}`;
  }

  return `${label} — ${pluralizePt(
    input.addedTotalQty,
    'equipamento',
    'equipamentos',
  )}`;
}

export function formatEquipmentListProgress(input: {
  isDelta: boolean;
  processedQty: number;
  totalQty: number;
}): string {
  return `${input.processedQty}/${input.totalQty} ${
    input.isDelta ? 'processados' : 'separados'
  }`;
}
