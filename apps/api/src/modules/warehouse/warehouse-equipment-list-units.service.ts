import type {
  EquipmentListActionType,
  WarehouseEquipmentListAvailableItem,
  WarehouseEquipmentListAvailableItemsResponse,
  WarehouseEquipmentListConfirmSelectionRequest,
  WarehouseEquipmentListConfirmSelectionResponse,
  WarehouseEquipmentListConfirmUnitRequest,
  WarehouseEquipmentListLookupQuery,
  WarehouseEquipmentListLookupResponse,
  WarehouseEquipmentListLookupUnit,
  WarehouseEquipmentListUnitMutationResponse,
} from '@portalone/shared';
import { formatEquipmentListLabel } from '@portalone/shared';
import { and, asc, desc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  eventEquipmentListItemUnits,
  eventEquipmentListItems,
  eventEquipmentLists,
  events,
  logisticsAllocations,
  logisticsDemands,
  warehouseAssets,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { formatEventCode } from '../events/event-lookup.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';
import {
  applyEquipmentListProgress,
  assertWarehouseCanSeparateEvent,
  getEventEquipmentLists,
} from '../logistics/event-equipment-lists.service.js';
import {
  checkinAllocationInTransaction,
  checkoutAllocationInTransaction,
  createLogisticsAllocationInTransaction,
} from '../logistics/logistics-allocations.service.js';
import {
  lockEventForLogistics,
  mapOverbookingDatabaseError,
  type LogisticsActor,
} from '../logistics/logistics-shared.service.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import { broadcastEventLifecycleUpdate } from '../events/event-lifecycle-realtime.service.js';
import { normalizeScanCode } from './warehouse-scan.service.js';
import { getWarehouseSeparationListDetail } from './warehouse-separation-queue.service.js';
import type { WarehouseDb } from './warehouse-shared.service.js';
import {
  assertQuantityModelInUnit,
  consumeEventModelOutstanding,
  increaseEventModelCheckout,
  loadQuantityAvailabilityForModel,
  lockQuantityModelRow,
  resolveQuantityModelByCode,
} from './warehouse-quantity.service.js';

type Executor = WarehouseDb;
type ListRow = typeof eventEquipmentLists.$inferSelect;
type ListItemRow = typeof eventEquipmentListItems.$inferSelect;
type AllocationRow = typeof logisticsAllocations.$inferSelect;

type PhysicalUnit = {
  entityType: 'CASE' | 'ASSET';
  id: string;
  code: string;
  name: string;
  modelId: string;
  modelName: string;
  categoryName: string | null;
  photoUrl: string | null;
  contentsSummary: string | null;
  status: string;
  caseId: string | null;
  warehouseId: string | null;
};

function assertPhysicalUnitInWarehouse(
  physical: PhysicalUnit,
  unitId?: string,
): void {
  if (!unitId) return;
  // Itens legados sem localização definida continuam operáveis na unidade
  // ativa; itens vinculados a outra unidade nunca podem ser operados aqui.
  if (physical.warehouseId && physical.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este item pertence a outra unidade de armazém.',
    );
  }
}

type ListContext = {
  list: ListRow;
  eventId: string;
  eventNumber: number;
  eventCode: string;
  eventStatus: string;
};

type DuplicateCheck = {
  alreadySelected: boolean;
  reason: string | null;
  statusCode: 'UNIT_ALREADY_SELECTED' | 'UNIT_NOT_CHECKED_OUT';
};

function mediaPhotoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const filename = path.split('/').pop();
  if (!filename) return null;
  return `/api/private/warehouse/media/${encodeURIComponent(filename)}`;
}

function normalizeUnitCode(value: string): string {
  const normalized = normalizeScanCode(value);
  return normalized || value.trim().toUpperCase();
}

function toLookupUnit(unit: PhysicalUnit): WarehouseEquipmentListLookupUnit {
  return {
    id: unit.id,
    code: unit.code,
    name: unit.name,
    photoUrl: unit.photoUrl,
    modelName: unit.modelName,
    categoryName: unit.categoryName,
    contentsSummary: unit.contentsSummary,
  };
}

async function loadListContext(
  executor: Executor,
  listId: string,
  lock = false,
): Promise<ListContext> {
  const listQuery = executor
    .select()
    .from(eventEquipmentLists)
    .where(eq(eventEquipmentLists.id, listId))
    .limit(1);
  const [list] = lock ? await listQuery.for('update') : await listQuery;
  if (!list) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_NOT_FOUND',
      'Lista de equipamentos não encontrada.',
    );
  }
  const [eventRow] = await executor
    .select({
      id: events.id,
      eventNumber: events.eventNumber,
      status: events.status,
    })
    .from(events)
    .where(and(eq(events.id, list.eventId), eventLeadNotLostCondition))
    .limit(1);
  if (!eventRow || eventRow.status === 'CANCELADO') {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }
  return {
    list,
    eventId: eventRow.id,
    eventNumber: eventRow.eventNumber,
    eventCode: formatEventCode(eventRow.eventNumber),
    eventStatus: eventRow.status,
  };
}

async function loadCaseContentsSummary(
  executor: Executor,
  caseModelId: string,
): Promise<string | null> {
  const rows = await executor
    .select({
      expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      name: warehouseItemModels.name,
    })
    .from(warehouseCaseModelItems)
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
    )
    .where(eq(warehouseCaseModelItems.caseModelId, caseModelId))
    .orderBy(asc(warehouseItemModels.name));
  if (rows.length === 0) return null;
  return rows
    .map((row) => `${row.expectedQuantity}x ${row.name}`)
    .join(', ')
    .slice(0, 500);
}

async function resolvePhysicalUnit(
  executor: Executor,
  normalizedCode: string,
  lock = false,
): Promise<PhysicalUnit | null> {
  const caseQuery = executor
    .select({
      caseRow: warehouseCases,
      model: warehouseCaseModels,
      categoryName: warehouseCategories.name,
    })
    .from(warehouseCases)
    .innerJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseCases.caseModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseCaseModels.categoryId),
    )
    .where(eq(warehouseCases.caseCode, normalizedCode))
    .limit(1);
  const [caseRow] = lock ? await caseQuery.for('update') : await caseQuery;
  if (caseRow) {
    const contentsSummary = await loadCaseContentsSummary(
      executor,
      caseRow.caseRow.caseModelId,
    );
    const nickname = caseRow.caseRow.nickname?.trim();
    return {
      entityType: 'CASE',
      id: caseRow.caseRow.id,
      code: caseRow.caseRow.caseCode,
      name: nickname
        ? `${caseRow.model.name} — ${nickname}`
        : caseRow.model.name,
      modelId: caseRow.caseRow.caseModelId,
      modelName: caseRow.model.name,
      categoryName: caseRow.categoryName ?? null,
      photoUrl: mediaPhotoUrl(
        caseRow.model.imagePath ?? caseRow.model.thumbPath,
      ),
      contentsSummary,
      status: caseRow.caseRow.status,
      caseId: null,
      warehouseId: caseRow.caseRow.warehouseId,
    };
  }

  const assetQuery = executor
    .select({
      assetRow: warehouseAssets,
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
    })
    .from(warehouseAssets)
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseAssets.itemModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .where(eq(warehouseAssets.assetCode, normalizedCode))
    .limit(1);
  const [assetRow] = lock ? await assetQuery.for('update') : await assetQuery;
  if (!assetRow) return null;

  return {
    entityType: 'ASSET',
    id: assetRow.assetRow.id,
    code: assetRow.assetRow.assetCode,
    name: assetRow.model.name,
    modelId: assetRow.assetRow.itemModelId,
    modelName: assetRow.model.name,
    categoryName: assetRow.categoryName ?? null,
    photoUrl: mediaPhotoUrl(assetRow.model.imagePath ?? assetRow.model.thumbPath),
    contentsSummary: null,
    status: assetRow.assetRow.status,
    caseId: assetRow.assetRow.caseId,
    warehouseId: assetRow.assetRow.warehouseId,
  };
}

async function findListItemsForQuantityModel(
  executor: Executor,
  listId: string,
  mode: EquipmentListActionType,
  modelId: string,
  lock = false,
): Promise<ListItemRow[]> {
  const query = executor
    .select()
    .from(eventEquipmentListItems)
    .where(
      and(
        eq(eventEquipmentListItems.listId, listId),
        eq(eventEquipmentListItems.actionType, mode),
        eq(eventEquipmentListItems.targetType, 'ITEM_MODEL'),
        eq(eventEquipmentListItems.equipmentId, modelId),
      ),
    )
    .orderBy(asc(eventEquipmentListItems.createdAt));
  return lock ? await query.for('update') : await query;
}

async function findListItemsForPhysical(
  executor: Executor,
  listId: string,
  mode: EquipmentListActionType,
  physical: PhysicalUnit,
  lock = false,
): Promise<ListItemRow[]> {
  const query = executor
    .select()
    .from(eventEquipmentListItems)
    .where(
      and(
        eq(eventEquipmentListItems.listId, listId),
        eq(eventEquipmentListItems.actionType, mode),
        physical.entityType === 'CASE'
          ? and(
              eq(eventEquipmentListItems.targetType, 'CASE_MODEL'),
              eq(eventEquipmentListItems.caseModelId, physical.modelId),
            )
          : and(
              eq(eventEquipmentListItems.targetType, 'ITEM_MODEL'),
              eq(eventEquipmentListItems.equipmentId, physical.modelId),
            ),
      ),
    )
    .orderBy(asc(eventEquipmentListItems.createdAt));
  return lock ? await query.for('update') : await query;
}

async function loadUnitSelectionRecords(
  executor: Executor,
  eventId: string,
  physical: PhysicalUnit,
) {
  return executor
    .select({
      id: eventEquipmentListItemUnits.id,
      actionType: eventEquipmentListItemUnits.actionType,
      processedAt: eventEquipmentListItemUnits.processedAt,
      listItemId: eventEquipmentListItemUnits.listItemId,
      listId: eventEquipmentLists.id,
      listNumber: eventEquipmentLists.listNumber,
    })
    .from(eventEquipmentListItemUnits)
    .innerJoin(
      eventEquipmentListItems,
      eq(eventEquipmentListItems.id, eventEquipmentListItemUnits.listItemId),
    )
    .innerJoin(
      eventEquipmentLists,
      eq(eventEquipmentLists.id, eventEquipmentListItems.listId),
    )
    .where(
      and(
        eq(eventEquipmentListItemUnits.eventId, eventId),
        or(
          eq(eventEquipmentListItemUnits.unitCode, physical.code),
          physical.entityType === 'CASE'
            ? eq(eventEquipmentListItemUnits.physicalCaseId, physical.id)
            : eq(eventEquipmentListItemUnits.equipmentUnitId, physical.id),
        ),
      ),
    )
    .orderBy(asc(eventEquipmentListItemUnits.processedAt));
}

async function findActiveAllocationInEvent(
  executor: Executor,
  eventId: string,
  physical: PhysicalUnit,
  statuses: string[],
  lock = false,
): Promise<AllocationRow | null> {
  const query = executor
    .select()
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        isNull(logisticsAllocations.parentAllocationId),
        inArray(logisticsAllocations.status, statuses),
        physical.entityType === 'CASE'
          ? eq(logisticsAllocations.entityType, 'CASE')
          : eq(logisticsAllocations.entityType, 'ASSET'),
        physical.entityType === 'CASE'
          ? eq(logisticsAllocations.caseId, physical.id)
          : eq(logisticsAllocations.assetId, physical.id),
      ),
    )
    .orderBy(desc(logisticsAllocations.createdAt), desc(logisticsAllocations.id))
    .limit(1);
  const [allocation] = lock ? await query.for('update') : await query;
  return allocation ?? null;
}

async function checkUnitDuplicate(
  executor: Executor,
  ctx: ListContext,
  physical: PhysicalUnit,
  mode: EquipmentListActionType,
): Promise<DuplicateCheck> {
  const records = await loadUnitSelectionRecords(
    executor,
    ctx.eventId,
    physical,
  );
  const addedCount = records.filter((row) => row.actionType === 'ADDED').length;
  const removedCount = records.filter(
    (row) => row.actionType === 'REMOVED',
  ).length;

  if (mode === 'ADDED') {
    if (addedCount > removedCount) {
      const added = [...records]
        .reverse()
        .find((row) => row.actionType === 'ADDED');
      const listLabel = added
        ? formatEquipmentListLabel(added.listNumber)
        : formatEquipmentListLabel(ctx.list.listNumber);
      return {
        alreadySelected: true,
        reason: `Este equipamento já foi selecionado na ${listLabel} deste evento.`,
        statusCode: 'UNIT_ALREADY_SELECTED',
      };
    }

    const [activeElsewhere] = await executor
      .select({
        id: logisticsAllocations.id,
        eventId: logisticsAllocations.eventId,
        status: logisticsAllocations.status,
        eventNumber: events.eventNumber,
      })
      .from(logisticsAllocations)
      .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
      .where(
        and(
          isNull(logisticsAllocations.parentAllocationId),
          inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
          ne(events.status, 'CANCELADO'),
          ne(events.status, 'FINALIZADO'),
          physical.entityType === 'CASE'
            ? eq(logisticsAllocations.entityType, 'CASE')
            : eq(logisticsAllocations.entityType, 'ASSET'),
          physical.entityType === 'CASE'
            ? eq(logisticsAllocations.caseId, physical.id)
            : eq(logisticsAllocations.assetId, physical.id),
        ),
      )
      .orderBy(desc(logisticsAllocations.createdAt))
      .limit(1);
    if (activeElsewhere) {
      const eventCode = formatEventCode(activeElsewhere.eventNumber);
      return {
        alreadySelected: true,
        reason:
          activeElsewhere.eventId === ctx.eventId
            ? activeElsewhere.status === 'RETIRADO'
              ? `Este equipamento já está em saída ativa no evento ${eventCode}.`
              : `Este equipamento já está alocado no Armazém para o evento ${eventCode}.`
            : `Este equipamento já está em saída ativa no evento ${eventCode}.`,
        statusCode: 'UNIT_ALREADY_SELECTED',
      };
    }
    return {
      alreadySelected: false,
      reason: null,
      statusCode: 'UNIT_ALREADY_SELECTED',
    };
  }

  // REMOVED mode: the unit must be checked out in this event, and cannot have
  // been returned for this same list item already.
  const removedForSameItem = records.some(
    (row) =>
      row.actionType === 'REMOVED' &&
      records.some((added) => added.actionType === 'ADDED') &&
      row.listNumber >= ctx.list.listNumber,
  );
  if (removedForSameItem && removedCount >= addedCount) {
    return {
      alreadySelected: true,
      reason: 'Este equipamento já foi devolvido ao estoque neste evento.',
      statusCode: 'UNIT_ALREADY_SELECTED',
    };
  }

  const latestNonCancelled = await findActiveAllocationInEvent(
    executor,
    ctx.eventId,
    physical,
    ['ALOCADO', 'RETIRADO', 'DEVOLVIDO', 'AVARIADO'],
  );
  if (!latestNonCancelled) {
    return {
      alreadySelected: true,
      reason: 'Este equipamento não está com saída ativa neste evento.',
      statusCode: 'UNIT_NOT_CHECKED_OUT',
    };
  }
  if (latestNonCancelled.status === 'DEVOLVIDO') {
    return {
      alreadySelected: true,
      reason:
        removedCount > 0
          ? 'Este equipamento já foi devolvido ao estoque neste evento.'
          : 'Este equipamento já foi devolvido ao estoque.',
      statusCode: 'UNIT_ALREADY_SELECTED',
    };
  }
  if (latestNonCancelled.status !== 'RETIRADO') {
    return {
      alreadySelected: true,
      reason:
        latestNonCancelled.status === 'AVARIADO'
          ? 'Este equipamento está avariado e não pode ser devolvido por esta lista.'
          : 'Este equipamento ainda não teve saída registrada para devolução.',
      statusCode: 'UNIT_ALREADY_SELECTED',
    };
  }
  return {
    alreadySelected: false,
    reason: null,
    statusCode: 'UNIT_ALREADY_SELECTED',
  };
}

function buildLookupResponse(input: {
  status: WarehouseEquipmentListLookupResponse['status'];
  ctx: ListContext;
  mode: EquipmentListActionType;
  code: string;
  message: string;
  item?: ListItemRow | null;
  unit?: PhysicalUnit | null;
  alreadySelectedReason?: string | null;
  quantity?: {
    modelId: string;
    name: string;
    photoUrl: string | null;
    requestedQuantity: number;
    separatedQuantity: number;
    remainingQuantity: number;
    availableStockQuantity: number;
  } | null;
}): WarehouseEquipmentListLookupResponse {
  const item = input.item ?? null;
  const quantity = input.quantity ?? null;
  return {
    status: input.status,
    code: input.code,
    listId: input.ctx.list.id,
    listNumber: input.ctx.list.listNumber,
    listLabel: formatEquipmentListLabel(input.ctx.list.listNumber),
    mode: input.mode,
    message: input.message,
    listItemId: item?.id ?? null,
    equipmentName: item?.equipmentName ?? input.unit?.name ?? null,
    neededQuantity: item?.quantity ?? null,
    separatedQuantity: item?.processedQuantity ?? null,
    modelId: quantity?.modelId ?? null,
    name: quantity?.name ?? null,
    photoUrl: quantity?.photoUrl ?? null,
    requestedQuantity: quantity?.requestedQuantity ?? null,
    remainingQuantity: quantity?.remainingQuantity ?? null,
    availableStockQuantity: quantity?.availableStockQuantity ?? null,
    unit: input.unit ? toLookupUnit(input.unit) : null,
    alreadySelectedReason: input.alreadySelectedReason ?? null,
  };
}

export async function lookupWarehouseEquipmentListUnit(
  listId: string,
  query: WarehouseEquipmentListLookupQuery,
  unitId?: string,
): Promise<WarehouseEquipmentListLookupResponse> {
  const ctx = await loadListContext(db, listId);
  await assertWarehouseCanSeparateEvent(db, ctx.eventId, listId);

  const code = normalizeUnitCode(query.code);
  const mode = query.mode;
  const physical = await resolvePhysicalUnit(db, code);
  if (physical) assertPhysicalUnitInWarehouse(physical, unitId);
  if (!physical) {
    const quantityModel = await resolveQuantityModelByCode(db, code);
    if (quantityModel) {
      await assertQuantityModelInUnit(quantityModel, unitId);
      const quantityItems = await findListItemsForQuantityModel(
        db,
        listId,
        mode,
        quantityModel.id,
      );
      const quantityItem = quantityItems[0] ?? null;
      const availability = await loadQuantityAvailabilityForModel(
        db,
        quantityModel.id,
      );
      const requestedQuantity = quantityItem?.quantity ?? 0;
      const separatedQuantity = quantityItem?.processedQuantity ?? 0;
      const remainingQuantity = Math.max(
        0,
        requestedQuantity - separatedQuantity,
      );
      const quantityInfo = {
        modelId: quantityModel.id,
        name: quantityModel.name,
        photoUrl: quantityModel.photoUrl,
        requestedQuantity,
        separatedQuantity,
        remainingQuantity,
        availableStockQuantity: availability.availableStockQuantity,
      };
      if (!quantityItem) {
        return buildLookupResponse({
          status: 'NOT_IN_LIST',
          ctx,
          mode,
          code: quantityModel.code,
          message:
            mode === 'ADDED'
              ? `O equipamento ${quantityModel.code} (${quantityModel.name}) não pertence à ${formatEquipmentListLabel(ctx.list.listNumber)} para separação.`
              : `O equipamento ${quantityModel.code} (${quantityModel.name}) não pertence à ${formatEquipmentListLabel(ctx.list.listNumber)} para devolução.`,
          quantity: quantityInfo,
        });
      }
      if (remainingQuantity <= 0) {
        return buildLookupResponse({
          status: 'ALREADY_FULFILLED',
          ctx,
          mode,
          code: quantityModel.code,
          message: `A quantidade necessária de ${quantityModel.name} na ${formatEquipmentListLabel(ctx.list.listNumber)} já foi 100% ${
            mode === 'ADDED' ? 'separada' : 'devolvida'
          }.`,
          item: quantityItem,
          quantity: quantityInfo,
        });
      }
      return buildLookupResponse({
        status: 'MODEL_QUANTITY',
        ctx,
        mode,
        code: quantityModel.code,
        message:
          mode === 'ADDED'
            ? `Equipamento ${quantityModel.code} (${quantityModel.name}) controlado por quantidade. Informe de 1 a ${remainingQuantity} unidade(s) para separar.`
            : `Equipamento ${quantityModel.code} (${quantityModel.name}) controlado por quantidade. Informe de 1 a ${remainingQuantity} unidade(s) para devolver.`,
        item: quantityItem,
        quantity: quantityInfo,
      });
    }
    return buildLookupResponse({
      status: 'NOT_FOUND',
      ctx,
      mode,
      code,
      message: `Código "${code}" não encontrado no cadastro do Armazém.`,
    });
  }

  const items = await findListItemsForPhysical(db, listId, mode, physical);
  const item = items[0] ?? null;
  if (!item) {
    const listLabel = formatEquipmentListLabel(ctx.list.listNumber);
    return buildLookupResponse({
      status: 'NOT_IN_LIST',
      ctx,
      mode,
      code: physical.code,
      message:
        mode === 'ADDED'
          ? `O equipamento ${physical.code} (${physical.name}) não pertence à ${listLabel} para separação.`
          : `O equipamento ${physical.code} (${physical.name}) não pertence à ${listLabel} para devolução.`,
      unit: physical,
      alreadySelectedReason: null,
    });
  }

  const duplicate = await checkUnitDuplicate(db, ctx, physical, mode);
  if (duplicate.alreadySelected) {
    return buildLookupResponse({
      status: 'ALREADY_SELECTED',
      ctx,
      mode,
      code: physical.code,
      message: duplicate.reason ?? 'Este equipamento já foi selecionado.',
      item,
      unit: physical,
      alreadySelectedReason:
        duplicate.reason ?? 'Este equipamento já foi selecionado.',
    });
  }

  if (item.processedQuantity >= item.quantity) {
    return buildLookupResponse({
      status: 'ALREADY_FULFILLED',
      ctx,
      mode,
      code: physical.code,
      message: `A quantidade necessária de ${item.equipmentName} na ${formatEquipmentListLabel(ctx.list.listNumber)} já foi 100% ${
        mode === 'ADDED' ? 'separada' : 'devolvida'
      }.`,
      item,
      unit: physical,
    });
  }

  if (physical.status !== 'DISPONIVEL' && mode === 'ADDED') {
    return buildLookupResponse({
      status: 'ALREADY_SELECTED',
      ctx,
      mode,
      code: physical.code,
      message: `O equipamento ${physical.code} não está disponível no Armazém (status ${physical.status}).`,
      item,
      unit: physical,
      alreadySelectedReason: `O equipamento ${physical.code} não está disponível no Armazém (status ${physical.status}).`,
    });
  }

  return buildLookupResponse({
    status: 'READY',
    ctx,
    mode,
    code: physical.code,
    message:
      mode === 'ADDED'
        ? `Equipamento ${physical.code} pronto para confirmação de saída.`
        : `Equipamento ${physical.code} pronto para confirmação de devolução ao estoque.`,
    item,
    unit: physical,
  });
}

async function ensureDemandForPhysicalUnit(
  tx: Executor,
  eventId: string,
  physical: PhysicalUnit,
  actor: LogisticsActor,
): Promise<string> {
  const [existing] = await tx
    .select({ id: logisticsDemands.id })
    .from(logisticsDemands)
    .where(
      and(
        eq(logisticsDemands.eventId, eventId),
        eq(
          logisticsDemands.targetType,
          physical.entityType === 'CASE' ? 'CASE_MODEL' : 'ITEM_MODEL',
        ),
        physical.entityType === 'CASE'
          ? eq(logisticsDemands.caseModelId, physical.modelId)
          : eq(logisticsDemands.itemModelId, physical.modelId),
      ),
    )
    .orderBy(asc(logisticsDemands.createdAt))
    .limit(1)
    .for('update');
  if (existing) return existing.id;

  const [created] = await tx
    .insert(logisticsDemands)
    .values({
      eventId,
      targetType: physical.entityType === 'CASE' ? 'CASE_MODEL' : 'ITEM_MODEL',
      itemModelId: physical.entityType === 'ASSET' ? physical.modelId : null,
      caseModelId: physical.entityType === 'CASE' ? physical.modelId : null,
      quantity: 0,
      createdBy: actor.userId,
    })
    .returning({ id: logisticsDemands.id });
  if (!created) {
    throw new HttpError(
      500,
      'LOGISTICS_DEMAND_CREATE_FAILED',
      'Não foi possível registrar a demanda de origem do equipamento.',
    );
  }
  return created.id;
}

async function loadUnitMutationResponse(
  eventId: string,
  listId: string,
  itemId: string,
): Promise<WarehouseEquipmentListUnitMutationResponse> {
  const [detail, listsData] = await Promise.all([
    getWarehouseSeparationListDetail(listId),
    getEventEquipmentLists(eventId),
  ]);
  const item = detail.items.find((entry) => entry.id === itemId);
  const list = listsData.lists.find((entry) => entry.id === listId);
  if (!item || !list) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_ITEM_NOT_FOUND',
      'Item da lista de equipamentos não encontrado.',
    );
  }
  return {
    success: true,
    item,
    list,
    statusSummary: listsData.statusSummary,
  };
}

function publishUnitMutation(
  eventId: string,
  listId: string,
  actorUserId: string,
): void {
  publishRealtime({
    domain: 'equipment_lists',
    action: 'list.item_updated',
    eventId,
    entityId: listId,
    actorUserId,
  });
  publishRealtime({
    domain: 'warehouse_inventory',
    action: 'inventory.updated',
    eventId,
    actorUserId,
  });
  publishRealtime({
    domain: 'warehouse',
    action: 'inventory.updated',
    eventId,
    actorUserId,
  });
  publishRealtime({
    domain: 'logistics_events',
    action: 'list.item_updated',
    eventId,
    actorUserId,
  });
  publishRealtime({
    domain: 'events',
    action: 'list.item_updated',
    eventId,
    entityId: listId,
    actorUserId,
  });
  broadcastEventLifecycleUpdate({
    action: 'list.item_updated',
    eventId,
    entityId: listId,
    actorUserId,
  });
}

async function checkoutOrAllocateUnit(
  tx: Executor,
  ctx: ListContext,
  physical: PhysicalUnit,
  actor: LogisticsActor,
): Promise<void> {
  const demandId = await ensureDemandForPhysicalUnit(
    tx,
    ctx.eventId,
    physical,
    actor,
  );
  const allocationId = await createLogisticsAllocationInTransaction(
    tx,
    demandId,
    {
      assetId: physical.entityType === 'ASSET' ? physical.id : null,
      caseId: physical.entityType === 'CASE' ? physical.id : null,
      allowIncomplete: true,
    },
    actor,
    { skipEquipmentListSync: true, ignoreDemandCapacity: true },
  );
  const [allocation] = await tx
    .select()
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.id, allocationId))
    .limit(1)
    .for('update');
  if (!allocation) {
    throw new HttpError(
      500,
      'LOGISTICS_ALLOCATION_CREATE_FAILED',
      'Não foi possível localizar a alocação criada.',
    );
  }
  await checkoutAllocationInTransaction(
    tx,
    { id: ctx.eventId },
    allocation,
    actor,
  );
}

async function checkinSelectedUnit(
  tx: Executor,
  ctx: ListContext,
  physical: PhysicalUnit,
  actor: LogisticsActor,
): Promise<void> {
  const allocation = await findActiveAllocationInEvent(
    tx,
    ctx.eventId,
    physical,
    ['ALOCADO', 'RETIRADO'],
    true,
  );
  if (!allocation || allocation.status !== 'RETIRADO') {
    throw new HttpError(
      409,
      'UNIT_ALREADY_SELECTED',
      allocation
        ? 'Este equipamento ainda não teve saída registrada para devolução.'
        : 'Este equipamento não está com saída ativa neste evento.',
    );
  }
  await checkinAllocationInTransaction(
    tx,
    ctx.eventId,
    allocation,
    { damagedChildren: [] },
    actor,
    { skipEquipmentListSync: true },
  );
}

export async function confirmWarehouseEquipmentListUnit(
  listId: string,
  input: WarehouseEquipmentListConfirmUnitRequest,
  actor: LogisticsActor,
  unitId?: string,
): Promise<WarehouseEquipmentListUnitMutationResponse> {
  let eventId: string;
  let itemId: string;
  try {
    const result = await db.transaction(async (tx) => {
      const initial = await loadListContext(tx, listId);
      await lockEventForLogistics(tx, initial.eventId);
      await assertWarehouseCanSeparateEvent(tx, initial.eventId, listId);
      const ctx = await loadListContext(tx, listId, true);

      const code = normalizeUnitCode(input.code);
      const mode = input.mode;
      const physical = await resolvePhysicalUnit(tx, code, true);
      if (!physical) {
        const quantityModel = await resolveQuantityModelByCode(
          tx,
          input.code,
          true,
        );
        if (!quantityModel) {
          throw new HttpError(
            404,
            'UNIT_NOT_FOUND',
            `Código "${code}" não encontrado no cadastro do Armazém.`,
          );
        }
        await assertQuantityModelInUnit(quantityModel, unitId);
        if (input.quantity === undefined) {
          throw new HttpError(
            400,
            'SELECTION_QUANTITY_REQUIRED',
            'Informe a quantidade para confirmar a movimentação deste equipamento controlado por quantidade.',
          );
        }
        const quantity = input.quantity;
        const quantityItems = await findListItemsForQuantityModel(
          tx,
          listId,
          mode,
          quantityModel.id,
          true,
        );
        const quantityItem = quantityItems[0];
        if (!quantityItem) {
          throw new HttpError(
            400,
            'UNIT_NOT_IN_LIST',
            `O equipamento ${quantityModel.code} (${quantityModel.name}) não pertence à ${formatEquipmentListLabel(ctx.list.listNumber)}.`,
          );
        }
        if (quantityItem.processedQuantity >= quantityItem.quantity) {
          throw new HttpError(
            409,
            'ITEM_ALREADY_FULFILLED',
            `A quantidade necessária de ${quantityItem.equipmentName} já foi 100% ${
              mode === 'ADDED' ? 'separada' : 'devolvida'
            }.`,
          );
        }
        const remaining = Math.max(
          0,
          quantityItem.quantity - quantityItem.processedQuantity,
        );
        if (quantity > remaining) {
          throw new HttpError(
            400,
            'SELECTION_EXCEEDS_REMAINING',
            `Informe no máximo ${remaining} unidade(s) para esta linha.`,
          );
        }
        await lockQuantityModelRow(tx, quantityModel.id);
        const now = new Date();
        if (mode === 'ADDED') {
          const availability = await loadQuantityAvailabilityForModel(
            tx,
            quantityModel.id,
          );
          if (quantity > availability.availableStockQuantity) {
            throw new HttpError(
              409,
              'BULK_STOCK_INSUFFICIENT',
              `A quantidade solicitada (${quantity}) excede o saldo disponível (${availability.availableStockQuantity}).`,
              { availableQuantity: availability.availableStockQuantity },
            );
          }
          await increaseEventModelCheckout(tx, {
            eventId: ctx.eventId,
            modelId: quantityModel.id,
            quantity,
            actorUserId: actor.userId,
            now,
            minDemandQuantity: quantityItem.quantity,
          });
        } else {
          await consumeEventModelOutstanding(tx, {
            eventId: ctx.eventId,
            modelId: quantityModel.id,
            quantity,
            actorUserId: actor.userId,
            now,
            errorCode: 'BULK_RETURN_EXCEEDS_OUTSTANDING',
            errorMessage: `A quantidade informada (${quantity}) excede o saldo em saída neste evento.`,
          });
        }
        const nextProcessed = Math.min(
          quantityItem.quantity,
          quantityItem.processedQuantity + quantity,
        );
        await applyEquipmentListProgress(tx, {
          eventId: ctx.eventId,
          listId,
          itemId: quantityItem.id,
          nextProcessed,
          nextChecked: nextProcessed >= quantityItem.quantity,
          actorUserId: actor.userId,
          now,
        });
        return { eventId: ctx.eventId, itemId: quantityItem.id };
      }
      assertPhysicalUnitInWarehouse(physical, unitId);

      const items = await findListItemsForPhysical(
        tx,
        listId,
        mode,
        physical,
        true,
      );
      const item = items[0];
      if (!item) {
        throw new HttpError(
          400,
          'UNIT_NOT_IN_LIST',
          `O equipamento ${physical.code} (${physical.name}) não pertence à ${formatEquipmentListLabel(ctx.list.listNumber)}.`,
        );
      }
      const duplicate = await checkUnitDuplicate(tx, ctx, physical, mode);
      if (duplicate.alreadySelected) {
        throw new HttpError(
          409,
          'UNIT_ALREADY_SELECTED',
          duplicate.reason ?? 'Este equipamento já foi selecionado.',
        );
      }

      if (item.processedQuantity >= item.quantity) {
        throw new HttpError(
          409,
          'ITEM_ALREADY_FULFILLED',
          `A quantidade necessária de ${item.equipmentName} já foi 100% ${
            mode === 'ADDED' ? 'separada' : 'devolvida'
          }.`,
        );
      }

      if (mode === 'ADDED') {
        if (physical.entityType === 'ASSET' && physical.caseId) {
          throw new HttpError(
            400,
            'UNIT_NOT_IN_LIST',
            'Este equipamento pertence a um case. Bipe o código do case.',
          );
        }
        if (physical.status !== 'DISPONIVEL') {
          throw new HttpError(
            409,
            'WAREHOUSE_UNIT_UNAVAILABLE',
            `O equipamento ${physical.code} não está disponível no Armazém.`,
          );
        }
        await checkoutOrAllocateUnit(tx, ctx, physical, actor);
      } else {
        await checkinSelectedUnit(tx, ctx, physical, actor);
      }

      const now = new Date();
      await tx.insert(eventEquipmentListItemUnits).values({
        listItemId: item.id,
        eventId: ctx.eventId,
        unitCode: physical.code,
        physicalCaseId: physical.entityType === 'CASE' ? physical.id : null,
        equipmentUnitId: physical.entityType === 'ASSET' ? physical.id : null,
        unitNameSnapshot: physical.name,
        actionType: mode,
        processedAt: now,
        processedByUserId: actor.userId,
      });

      const nextProcessed = Math.min(item.quantity, item.processedQuantity + 1);
      await applyEquipmentListProgress(tx, {
        eventId: ctx.eventId,
        listId,
        itemId: item.id,
        nextProcessed,
        nextChecked: nextProcessed >= item.quantity,
        actorUserId: actor.userId,
        now,
      });

      return { eventId: ctx.eventId, itemId: item.id };
    });
    eventId = result.eventId;
    itemId = result.itemId;
  } catch (error) {
    mapOverbookingDatabaseError(error);
  }

  publishUnitMutation(eventId, listId, actor.userId);
  return loadUnitMutationResponse(eventId, listId, itemId);
}

async function cancelAllocationTree(
  tx: Executor,
  allocation: AllocationRow,
  now: Date,
): Promise<void> {
  const children = await tx
    .select({ id: logisticsAllocations.id })
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.parentAllocationId, allocation.id))
    .for('update');
  await tx
    .update(logisticsAllocations)
    .set({ status: 'CANCELADO', updatedAt: now })
    .where(
      inArray(logisticsAllocations.id, [
        allocation.id,
        ...children.map((child) => child.id),
      ]),
    );
}

async function restoreAllocationCheckout(
  tx: Executor,
  allocation: AllocationRow,
  now: Date,
): Promise<void> {
  const children = await tx
    .select({ id: logisticsAllocations.id })
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.parentAllocationId, allocation.id))
    .for('update');
  await tx
    .update(logisticsAllocations)
    .set({
      status: 'RETIRADO',
      checkedInAt: null,
      checkedInBy: null,
      updatedAt: now,
    })
    .where(
      inArray(logisticsAllocations.id, [
        allocation.id,
        ...children.map((child) => child.id),
      ]),
    );
}

async function undoPhysicalUnitEffect(
  tx: Executor,
  ctx: ListContext,
  unitRecord: { actionType: string; unitCode: string; physicalCaseId: string | null; equipmentUnitId: string | null },
  actor: LogisticsActor,
  now: Date,
): Promise<void> {
  const physical = await resolvePhysicalUnit(tx, unitRecord.unitCode, true);
  if (!physical) return;
  if (unitRecord.actionType === 'ADDED') {
    const allocation = await findActiveAllocationInEvent(
      tx,
      ctx.eventId,
      physical,
      ['ALOCADO', 'RETIRADO'],
      true,
    );
    if (!allocation) return;
    if (allocation.status === 'RETIRADO') {
      await checkinAllocationInTransaction(
        tx,
        ctx.eventId,
        allocation,
        { damagedChildren: [] },
        actor,
        { skipEquipmentListSync: true },
      );
      const [current] = await tx
        .select()
        .from(logisticsAllocations)
        .where(eq(logisticsAllocations.id, allocation.id))
        .limit(1);
      if (current) await cancelAllocationTree(tx, current, now);
    } else {
      await cancelAllocationTree(tx, allocation, now);
    }
    return;
  }

  const returned = await findActiveAllocationInEvent(
    tx,
    ctx.eventId,
    physical,
    ['DEVOLVIDO'],
    true,
  );
  if (returned) {
    await restoreAllocationCheckout(tx, returned, now);
  }
}

export async function removeWarehouseEquipmentListUnit(
  listId: string,
  itemId: string,
  unitRecordId: string,
  actor: LogisticsActor,
): Promise<WarehouseEquipmentListUnitMutationResponse> {
  const result = await db.transaction(async (tx) => {
    const initial = await loadListContext(tx, listId);
    await lockEventForLogistics(tx, initial.eventId);
    await assertWarehouseCanSeparateEvent(tx, initial.eventId, listId);
    const ctx = await loadListContext(tx, listId, true);

    const [item] = await tx
      .select()
      .from(eventEquipmentListItems)
      .where(
        and(
          eq(eventEquipmentListItems.id, itemId),
          eq(eventEquipmentListItems.listId, listId),
        ),
      )
      .limit(1)
      .for('update');
    if (!item) {
      throw new HttpError(
        404,
        'EQUIPMENT_LIST_ITEM_NOT_FOUND',
        'Item da lista de equipamentos não encontrado.',
      );
    }

    const [unitRecord] = await tx
      .select()
      .from(eventEquipmentListItemUnits)
      .where(
        and(
          eq(eventEquipmentListItemUnits.id, unitRecordId),
          eq(eventEquipmentListItemUnits.listItemId, itemId),
        ),
      )
      .limit(1)
      .for('update');
    if (!unitRecord) {
      throw new HttpError(
        404,
        'UNIT_NOT_FOUND',
        'Unidade selecionada não encontrada nesta linha.',
      );
    }

    const now = new Date();
    await undoPhysicalUnitEffect(tx, ctx, unitRecord, actor, now);

    await tx
      .delete(eventEquipmentListItemUnits)
      .where(eq(eventEquipmentListItemUnits.id, unitRecord.id));

    const nextProcessed = Math.max(0, item.processedQuantity - 1);
    await applyEquipmentListProgress(tx, {
      eventId: ctx.eventId,
      listId,
      itemId,
      nextProcessed,
      nextChecked: nextProcessed >= item.quantity,
      actorUserId: actor.userId,
      now,
    });

    return { eventId: ctx.eventId };
  });

  publishUnitMutation(result.eventId, listId, actor.userId);
  return loadUnitMutationResponse(result.eventId, listId, itemId);
}

type SeparationItemContext = {
  ctx: ListContext;
  item: ListItemRow;
  targetType: 'CASE_MODEL' | 'ITEM_MODEL';
  modelId: string;
  categoryName: string | null;
  trackByAsset: boolean;
  bulkStockQuantity: number;
  warehouseId: string | null;
};

async function loadSeparationItemContext(
  executor: Executor,
  listId: string,
  itemId: string,
  lock = false,
): Promise<SeparationItemContext> {
  const ctx = await loadListContext(executor, listId, lock);
  const itemQuery = executor
    .select()
    .from(eventEquipmentListItems)
    .where(
      and(
        eq(eventEquipmentListItems.listId, listId),
        eq(eventEquipmentListItems.id, itemId),
      ),
    )
    .limit(1);
  const [item] = lock ? await itemQuery.for('update') : await itemQuery;
  if (!item) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_ITEM_NOT_FOUND',
      'Item da lista de equipamentos não encontrado.',
    );
  }
  if (item.actionType !== 'ADDED') {
    throw new HttpError(
      400,
      'ITEM_NOT_ADDED',
      'Apenas linhas de adição (separar para o evento) permitem selecionar itens para saída.',
    );
  }

  if (item.targetType === 'CASE_MODEL') {
    if (!item.caseModelId) {
      throw new HttpError(
        400,
        'CASE_MODEL_REQUIRED',
        'A linha não possui um modelo de case válido.',
      );
    }
    const [model] = await executor
      .select({
        categoryName: warehouseCategories.name,
        warehouseId: warehouseCaseModels.warehouseId,
      })
      .from(warehouseCaseModels)
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseCaseModels.categoryId),
      )
      .where(eq(warehouseCaseModels.id, item.caseModelId))
      .limit(1);
    return {
      ctx,
      item,
      targetType: 'CASE_MODEL',
      modelId: item.caseModelId,
      categoryName: model?.categoryName ?? null,
      trackByAsset: true,
      bulkStockQuantity: 0,
      warehouseId: model?.warehouseId ?? null,
    };
  }

  if (!item.equipmentId) {
    throw new HttpError(
      400,
      'ITEM_MODEL_REQUIRED',
      'A linha não possui um modelo de equipamento válido.',
    );
  }
  const [model] = await executor
    .select({
      categoryName: warehouseCategories.name,
      trackByAsset: warehouseItemModels.trackByAsset,
      bulkStockQuantity: warehouseItemModels.bulkStockQuantity,
      warehouseId: warehouseItemModels.warehouseId,
    })
    .from(warehouseItemModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .where(eq(warehouseItemModels.id, item.equipmentId))
    .limit(1);
  if (!model) {
    throw new HttpError(
      404,
      'WAREHOUSE_ITEM_MODEL_NOT_FOUND',
      'Modelo de item do Armazém não encontrado.',
    );
  }
  return {
    ctx,
    item,
    targetType: 'ITEM_MODEL',
    modelId: item.equipmentId,
    categoryName: model.categoryName ?? null,
    trackByAsset: model.trackByAsset,
    bulkStockQuantity: model.bulkStockQuantity,
    warehouseId: model.warehouseId,
  };
}

async function loadEventUnitNetCounts(
  executor: Executor,
  eventId: string,
): Promise<{
  cases: Map<string, number>;
  assets: Map<string, number>;
  codes: Map<string, number>;
}> {
  const rows = await executor
    .select({
      unitCode: eventEquipmentListItemUnits.unitCode,
      physicalCaseId: eventEquipmentListItemUnits.physicalCaseId,
      equipmentUnitId: eventEquipmentListItemUnits.equipmentUnitId,
      actionType: eventEquipmentListItemUnits.actionType,
    })
    .from(eventEquipmentListItemUnits)
    .where(eq(eventEquipmentListItemUnits.eventId, eventId));
  const cases = new Map<string, number>();
  const assets = new Map<string, number>();
  const codes = new Map<string, number>();
  for (const row of rows) {
    const delta = row.actionType === 'ADDED' ? 1 : -1;
    if (row.physicalCaseId) {
      cases.set(
        row.physicalCaseId,
        (cases.get(row.physicalCaseId) ?? 0) + delta,
      );
    }
    if (row.equipmentUnitId) {
      assets.set(
        row.equipmentUnitId,
        (assets.get(row.equipmentUnitId) ?? 0) + delta,
      );
    }
    if (row.unitCode) {
      codes.set(row.unitCode, (codes.get(row.unitCode) ?? 0) + delta);
    }
  }
  return { cases, assets, codes };
}

async function loadActiveAllocatedCaseIds(
  executor: Executor,
  caseIds: string[],
): Promise<Set<string>> {
  if (caseIds.length === 0) return new Set();
  const rows = await executor
    .select({ entityId: logisticsAllocations.caseId })
    .from(logisticsAllocations)
    .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
    .where(
      and(
        isNull(logisticsAllocations.parentAllocationId),
        inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
        ne(events.status, 'CANCELADO'),
        ne(events.status, 'FINALIZADO'),
        eq(logisticsAllocations.entityType, 'CASE'),
        inArray(logisticsAllocations.caseId, caseIds),
      ),
    );
  return new Set(
    rows
      .map((row) => row.entityId)
      .filter((entityId): entityId is string => Boolean(entityId)),
  );
}

async function loadActiveAllocatedAssetIds(
  executor: Executor,
  assetIds: string[],
): Promise<Set<string>> {
  if (assetIds.length === 0) return new Set();
  const rows = await executor
    .select({ entityId: logisticsAllocations.assetId })
    .from(logisticsAllocations)
    .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
    .where(
      and(
        isNull(logisticsAllocations.parentAllocationId),
        inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
        ne(events.status, 'CANCELADO'),
        ne(events.status, 'FINALIZADO'),
        eq(logisticsAllocations.entityType, 'ASSET'),
        inArray(logisticsAllocations.assetId, assetIds),
      ),
    );
  return new Set(
    rows
      .map((row) => row.entityId)
      .filter((entityId): entityId is string => Boolean(entityId)),
  );
}

function sortAvailableEquipmentListItems(
  items: WarehouseEquipmentListAvailableItem[],
): WarehouseEquipmentListAvailableItem[] {
  return [...items].sort(
    (left, right) =>
      left.code.localeCompare(right.code, undefined, { numeric: true }) ||
      left.id.localeCompare(right.id),
  );
}

export async function listAvailableWarehouseEquipmentListItems(
  listId: string,
  itemId: string,
  unitId?: string,
): Promise<WarehouseEquipmentListAvailableItemsResponse> {
  const context = await loadSeparationItemContext(db, listId, itemId);
  const neededQty = context.item.quantity;
  const separatedQty = context.item.processedQuantity;
  const remainingQty = Math.max(0, neededQty - separatedQty);
  const baseResponse = {
    listItemId: context.item.id,
    itemName: context.item.equipmentName,
    targetType: context.targetType,
    categoryName: context.categoryName,
    neededQty,
    separatedQty,
    remainingQty,
  } as const;

  if (context.targetType === 'ITEM_MODEL' && !context.trackByAsset) {
    if (
      unitId &&
      context.warehouseId &&
      context.warehouseId !== unitId
    ) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Este modelo pertence a outra unidade de armazém.',
      );
    }
    const availability = await loadQuantityAvailabilityForModel(
      db,
      context.modelId,
    );
    return {
      ...baseResponse,
      mode: 'BULK',
      availableQuantity: availability.availableStockQuantity,
      items: [],
    };
  }

  const isCase = context.targetType === 'CASE_MODEL';
  const candidates = isCase
    ? await db
        .select({
          id: warehouseCases.id,
          code: warehouseCases.caseCode,
          serialNumber: warehouseCases.serialNumber,
          notes: warehouseCases.notes,
          status: warehouseCases.status,
        })
        .from(warehouseCases)
        .where(
          and(
            eq(warehouseCases.caseModelId, context.modelId),
            eq(warehouseCases.status, 'DISPONIVEL'),
            ...(unitId
              ? [
                  or(
                    eq(warehouseCases.warehouseId, unitId),
                    isNull(warehouseCases.warehouseId),
                  )!,
                ]
              : []),
          ),
        )
        .orderBy(asc(warehouseCases.caseCode))
    : await db
        .select({
          id: warehouseAssets.id,
          code: warehouseAssets.assetCode,
          serialNumber: warehouseAssets.serialNumber,
          notes: warehouseAssets.notes,
          status: warehouseAssets.status,
        })
        .from(warehouseAssets)
        .where(
          and(
            eq(warehouseAssets.itemModelId, context.modelId),
            eq(warehouseAssets.status, 'DISPONIVEL'),
            isNull(warehouseAssets.caseId),
            ...(unitId
              ? [
                  or(
                    eq(warehouseAssets.warehouseId, unitId),
                    isNull(warehouseAssets.warehouseId),
                  )!,
                ]
              : []),
          ),
        )
        .orderBy(asc(warehouseAssets.assetCode));

  if (candidates.length === 0) {
    return {
      ...baseResponse,
      mode: 'SERIALIZED',
      availableQuantity: 0,
      items: [],
    };
  }

  const candidateIds = candidates.map((candidate) => candidate.id);
  const [netCounts, allocatedIds] = await Promise.all([
    loadEventUnitNetCounts(db, context.ctx.eventId),
    isCase
      ? loadActiveAllocatedCaseIds(db, candidateIds)
      : loadActiveAllocatedAssetIds(db, candidateIds),
  ]);
  const netById = isCase ? netCounts.cases : netCounts.assets;
  const items = sortAvailableEquipmentListItems(
    candidates
      .filter((candidate) => {
        if (allocatedIds.has(candidate.id)) return false;
        if ((netById.get(candidate.id) ?? 0) > 0) return false;
        if ((netCounts.codes.get(candidate.code) ?? 0) > 0) return false;
        return true;
      })
      .map((candidate) => ({
        id: candidate.id,
        code: candidate.code,
        serialNumber: candidate.serialNumber ?? null,
        notes: candidate.notes ?? null,
        status: candidate.status,
      })),
  );

  return {
    ...baseResponse,
    mode: 'SERIALIZED',
    availableQuantity: items.length,
    items,
  };
}

export async function confirmWarehouseEquipmentListSelection(
  listId: string,
  itemId: string,
  input: WarehouseEquipmentListConfirmSelectionRequest,
  actor: LogisticsActor,
  unitId?: string,
): Promise<WarehouseEquipmentListConfirmSelectionResponse> {
  let eventId = '';
  let confirmedCodes: string[] = [];
  try {
    const result = await db.transaction(async (tx) => {
      const initial = await loadListContext(tx, listId);
      await lockEventForLogistics(tx, initial.eventId);
      try {
        await assertWarehouseCanSeparateEvent(tx, initial.eventId, listId);
      } catch (error) {
        if (
          error instanceof HttpError &&
          error.statusCode === 409 &&
          ['LIST_BEING_EDITED', 'SEPARATION_NOT_STARTED', 'LIST_NOT_SENT'].includes(
            error.code,
          )
        ) {
          throw new HttpError(400, error.code, error.message);
        }
        throw error;
      }

      const context = await loadSeparationItemContext(
        tx,
        listId,
        itemId,
        true,
      );
      const { ctx, item } = context;
      const remainingQty = Math.max(0, item.quantity - item.processedQuantity);
      const now = new Date();

      if (context.targetType === 'ITEM_MODEL' && !context.trackByAsset) {
        if (input.quantity === undefined) {
          throw new HttpError(
            400,
            'SELECTION_QUANTITY_REQUIRED',
            'Informe a quantidade para confirmar a saída deste item controlado por quantidade.',
          );
        }
        if (
          unitId &&
          context.warehouseId &&
          context.warehouseId !== unitId
        ) {
          throw new HttpError(
            403,
            'WAREHOUSE_UNIT_FORBIDDEN',
            'Este modelo pertence a outra unidade de armazém.',
          );
        }
        const quantity = input.quantity;
        if (quantity > remainingQty) {
          throw new HttpError(
            400,
            'SELECTION_EXCEEDS_REMAINING',
            `Você selecionou ${quantity} item(ns), mas esta linha precisa de no máximo ${remainingQty}.`,
          );
        }
        await lockQuantityModelRow(tx, context.modelId);
        const availability = await loadQuantityAvailabilityForModel(
          tx,
          context.modelId,
        );
        const availableQuantity = availability.availableStockQuantity;
        if (quantity > availableQuantity) {
          throw new HttpError(
            409,
            'BULK_STOCK_INSUFFICIENT',
            `A quantidade solicitada (${quantity}) excede o saldo disponível (${availableQuantity}).`,
            { availableQuantity },
          );
        }
        await increaseEventModelCheckout(tx, {
          eventId: ctx.eventId,
          modelId: context.modelId,
          quantity,
          actorUserId: actor.userId,
          now,
          minDemandQuantity: item.quantity,
        });
        const nextProcessed = Math.min(
          item.quantity,
          item.processedQuantity + quantity,
        );
        await applyEquipmentListProgress(tx, {
          eventId: ctx.eventId,
          listId,
          itemId: item.id,
          nextProcessed,
          nextChecked: nextProcessed >= item.quantity,
          actorUserId: actor.userId,
          now,
        });
        return { eventId: ctx.eventId, confirmedCodes: [] as string[] };
      }

      if (!input.codes || input.codes.length === 0) {
        throw new HttpError(
          400,
          'SELECTION_CODES_REQUIRED',
          'Informe os códigos dos itens para confirmar a saída.',
        );
      }

      const normalizedCodes: string[] = [];
      const seenCodes = new Set<string>();
      for (const rawCode of input.codes) {
        const code = normalizeUnitCode(rawCode);
        if (!code) {
          throw new HttpError(
            400,
            'SELECTION_CODE_INVALID',
            'Informe códigos válidos para confirmar a saída.',
          );
        }
        if (seenCodes.has(code)) {
          throw new HttpError(
            400,
            'SELECTION_DUPLICATE_CODES',
            `O código ${code} foi informado mais de uma vez.`,
          );
        }
        seenCodes.add(code);
        normalizedCodes.push(code);
      }
      normalizedCodes.sort((left, right) =>
        left.localeCompare(right, undefined, { numeric: true }),
      );

      if (normalizedCodes.length > remainingQty) {
        throw new HttpError(
          400,
          'SELECTION_EXCEEDS_REMAINING',
          `Você selecionou ${normalizedCodes.length} item(ns), mas esta linha precisa de no máximo ${remainingQty}.`,
        );
      }

      const isCaseLine = context.targetType === 'CASE_MODEL';
      const confirmed: string[] = [];
      for (const code of normalizedCodes) {
        const physical = await resolvePhysicalUnit(tx, code, true);
        if (!physical) {
          throw new HttpError(
            409,
            'UNIT_UNAVAILABLE',
            `O item ${code} não está mais disponível para saída.`,
          );
        }
        assertPhysicalUnitInWarehouse(physical, unitId);
        const belongsToLineModel = isCaseLine
          ? physical.entityType === 'CASE' &&
            physical.modelId === context.modelId
          : physical.entityType === 'ASSET' &&
            physical.modelId === context.modelId;
        if (!belongsToLineModel) {
          throw new HttpError(
            400,
            'UNIT_NOT_IN_LIST',
            `O item ${physical.code} não pertence ao modelo desta linha.`,
          );
        }
        if (!isCaseLine && physical.caseId) {
          throw new HttpError(
            400,
            'UNIT_NOT_IN_LIST',
            'Este equipamento pertence a um case. Selecione o case correspondente.',
          );
        }
        const duplicate = await checkUnitDuplicate(tx, ctx, physical, 'ADDED');
        if (duplicate.alreadySelected) {
          throw new HttpError(
            409,
            'UNIT_ALREADY_SELECTED',
            duplicate.reason
              ? `O item ${physical.code} não está disponível: ${duplicate.reason}`
              : `O item ${physical.code} já foi selecionado para este evento.`,
          );
        }
        if (physical.status !== 'DISPONIVEL') {
          throw new HttpError(
            409,
            'WAREHOUSE_UNIT_UNAVAILABLE',
            `O item ${physical.code} não está disponível no Armazém.`,
          );
        }

        try {
          await checkoutOrAllocateUnit(tx, ctx, physical, actor);
        } catch (error) {
          if (error instanceof HttpError) {
            throw new HttpError(
              error.statusCode,
              error.code,
              `O item ${physical.code} não está disponível para saída: ${error.message}`,
            );
          }
          throw error;
        }
        await tx.insert(eventEquipmentListItemUnits).values({
          listItemId: item.id,
          eventId: ctx.eventId,
          unitCode: physical.code,
          physicalCaseId: physical.entityType === 'CASE' ? physical.id : null,
          equipmentUnitId: physical.entityType === 'ASSET' ? physical.id : null,
          unitNameSnapshot: physical.name,
          actionType: 'ADDED',
          processedAt: now,
          processedByUserId: actor.userId,
        });
        confirmed.push(physical.code);
      }

      const nextProcessed = Math.min(
        item.quantity,
        item.processedQuantity + confirmed.length,
      );
      await applyEquipmentListProgress(tx, {
        eventId: ctx.eventId,
        listId,
        itemId: item.id,
        nextProcessed,
        nextChecked: nextProcessed >= item.quantity,
        actorUserId: actor.userId,
        now,
      });
      return { eventId: ctx.eventId, confirmedCodes: confirmed };
    });
    eventId = result.eventId;
    confirmedCodes = result.confirmedCodes;
  } catch (error) {
    mapOverbookingDatabaseError(error);
  }

  publishUnitMutation(eventId, listId, actor.userId);
  const base = await loadUnitMutationResponse(eventId, listId, itemId);
  return {
    success: true,
    item: base.item,
    list: base.list,
    statusSummary: base.statusSummary,
    separatedQty: base.item.processedQuantity,
    remainingQty: Math.max(0, base.item.quantity - base.item.processedQuantity),
    confirmedCodes,
  };
}
