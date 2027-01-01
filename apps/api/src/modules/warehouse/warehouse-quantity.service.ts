import {
  formatEventCode,
  normalizeWarehouseCode,
  type WarehouseReturnCheckPendingEvent,
  type WarehouseReturnCheckQuantityModel,
} from '@portalone/shared';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import {
  events,
  logisticsBulkCheckouts,
  logisticsDemands,
  warehouseCaseQuantityItems,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouseMaintenanceOrders,
  type LogisticsBulkCheckout,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';
import type { WarehouseDb } from './warehouse-shared.service.js';

export type QuantityAvailability = {
  stockQuantity: number;
  inCasesQuantity: number;
  standaloneStockQuantity: number;
  activeMaintenanceQuantity: number;
  activeAllocatedUnreturnedQuantity: number;
  availableStockQuantity: number;
  availableForReservationQuantity: number;
};

export type QuantityModelInfo = {
  id: string;
  code: string;
  name: string;
  modelCode: string | null;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  imagePath: string | null;
  thumbPath: string | null;
  photoUrl: string | null;
  stockQuantity: number;
  warehouseId: string | null;
  isActive: boolean;
};

export type QuantityPendingEvent = WarehouseReturnCheckPendingEvent;

export function mediaPhotoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const filename = path.split('/').pop();
  if (!filename) return null;
  return `/api/private/warehouse/media/${encodeURIComponent(filename)}`;
}

export function normalizeQuantityCode(value: string): string {
  let raw = value.trim();
  if (!raw) return '';

  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      raw =
        url.searchParams.get('code') ??
        url.searchParams.get('codigo') ??
        url.pathname.split('/').filter(Boolean).at(-1) ??
        raw;
    } catch {
      // Keep the raw value and try the generic extraction below.
    }
  }

  if (raw.includes(':')) {
    raw = raw.split(':').filter(Boolean).at(-1) ?? raw;
  }

  const compact = raw.replace(/\s+/g, '');
  const normalized = normalizeWarehouseCode(compact);
  if (normalized) return normalized;
  return compact.toUpperCase();
}

export async function loadQuantityAvailability(
  executor: WarehouseDb,
  modelIds: string[],
): Promise<Map<string, QuantityAvailability>> {
  const uniqueIds = [...new Set(modelIds.filter(Boolean))];
  const result = new Map<string, QuantityAvailability>();
  if (uniqueIds.length === 0) return result;

  const [modelRows, inCasesRows, maintenanceRows, outstandingRows] =
    await Promise.all([
    executor
      .select({
        id: warehouseItemModels.id,
        bulkStockQuantity: warehouseItemModels.bulkStockQuantity,
      })
      .from(warehouseItemModels)
      .where(inArray(warehouseItemModels.id, uniqueIds)),
    executor
      .select({
        modelId: warehouseCaseQuantityItems.equipmentModelId,
        value: sql<number>`coalesce(sum(${warehouseCaseQuantityItems.quantity}), 0)::int`,
      })
      .from(warehouseCaseQuantityItems)
      .innerJoin(
        warehouseCases,
        eq(warehouseCases.id, warehouseCaseQuantityItems.caseId),
      )
      .where(
        and(
          inArray(warehouseCaseQuantityItems.equipmentModelId, uniqueIds),
          ne(warehouseCases.status, 'BAIXADO'),
        ),
      )
      .groupBy(warehouseCaseQuantityItems.equipmentModelId),
    executor
      .select({
        modelId: warehouseMaintenanceOrders.equipmentModelId,
        value: sql<number>`coalesce(sum(${warehouseMaintenanceOrders.quantity}), 0)::int`,
      })
      .from(warehouseMaintenanceOrders)
      .where(
        and(
          inArray(warehouseMaintenanceOrders.equipmentModelId, uniqueIds),
          eq(warehouseMaintenanceOrders.targetType, 'MODEL_QUANTITY'),
          inArray(warehouseMaintenanceOrders.status, ['OPEN', 'IN_PROGRESS']),
        ),
      )
      .groupBy(warehouseMaintenanceOrders.equipmentModelId),
    executor
      .select({
        modelId: logisticsBulkCheckouts.itemModelId,
        value: sql<number>`coalesce(sum(greatest(${logisticsBulkCheckouts.checkedOutQuantity} - ${logisticsBulkCheckouts.checkedInQuantity} - ${logisticsBulkCheckouts.damagedOrMissingQuantity}, 0)), 0)::int`,
      })
      .from(logisticsBulkCheckouts)
      .innerJoin(events, eq(events.id, logisticsBulkCheckouts.eventId))
      .where(
        and(
          inArray(logisticsBulkCheckouts.itemModelId, uniqueIds),
          ne(events.status, 'CANCELADO'),
        ),
      )
      .groupBy(logisticsBulkCheckouts.itemModelId),
  ]);

  const inCasesByModel = new Map(
    inCasesRows.map((row) => [row.modelId, Number(row.value ?? 0)]),
  );
  const maintenanceByModel = new Map(
    maintenanceRows
      .filter((row) => Boolean(row.modelId))
      .map((row) => [row.modelId!, Number(row.value ?? 0)]),
  );
  const outstandingByModel = new Map(
    outstandingRows.map((row) => [row.modelId, Number(row.value ?? 0)]),
  );

  for (const model of modelRows) {
    const stockQuantity = Number(model.bulkStockQuantity ?? 0);
    const inCasesQuantity = inCasesByModel.get(model.id) ?? 0;
    const standaloneStockQuantity = Math.max(0, stockQuantity - inCasesQuantity);
    const activeMaintenanceQuantity = maintenanceByModel.get(model.id) ?? 0;
    const activeAllocatedUnreturnedQuantity =
      outstandingByModel.get(model.id) ?? 0;
    const availableForReservationQuantity = Math.max(
      0,
      stockQuantity -
        inCasesQuantity -
        activeMaintenanceQuantity -
        activeAllocatedUnreturnedQuantity,
    );
    result.set(model.id, {
      stockQuantity,
      inCasesQuantity,
      standaloneStockQuantity,
      activeMaintenanceQuantity,
      activeAllocatedUnreturnedQuantity,
      availableStockQuantity: availableForReservationQuantity,
      availableForReservationQuantity,
    });
  }

  return result;
}

export async function loadQuantityAvailabilityForModel(
  executor: WarehouseDb,
  modelId: string,
): Promise<QuantityAvailability> {
  const map = await loadQuantityAvailability(executor, [modelId]);
  return (
    map.get(modelId) ?? {
      stockQuantity: 0,
      inCasesQuantity: 0,
      standaloneStockQuantity: 0,
      activeMaintenanceQuantity: 0,
      activeAllocatedUnreturnedQuantity: 0,
      availableStockQuantity: 0,
      availableForReservationQuantity: 0,
    }
  );
}

async function loadQuantityModelSelect(
  executor: WarehouseDb,
  whereCondition: ReturnType<typeof eq>,
  lock = false,
) {
  const base = executor
    .select({
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
    })
    .from(warehouseItemModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .where(whereCondition)
    .limit(1);
  const [row] = lock ? await base.for('update') : await base;
  return row ?? null;
}

export function quantityModelRowToInfo(row: {
  model: typeof warehouseItemModels.$inferSelect;
  categoryName: string;
  categoryColor: string;
}): QuantityModelInfo {
  return {
    id: row.model.id,
    code: row.model.bulkCode ?? '',
    name: row.model.name,
    modelCode: row.model.modelCode,
    categoryId: row.model.categoryId,
    categoryName: row.categoryName,
    categoryColor: row.categoryColor,
    imagePath: row.model.imagePath,
    thumbPath: row.model.thumbPath,
    photoUrl: mediaPhotoUrl(row.model.imagePath ?? row.model.thumbPath),
    stockQuantity: row.model.bulkStockQuantity,
    warehouseId: row.model.warehouseId,
    isActive: row.model.isActive,
  };
}

export async function resolveQuantityModelByCode(
  executor: WarehouseDb,
  rawCode: string,
  lock = false,
): Promise<QuantityModelInfo | null> {
  const code = normalizeQuantityCode(rawCode);
  if (!code || !/^\d{5,}$/.test(code)) return null;
  const row = await loadQuantityModelSelect(
    executor,
    and(
      eq(warehouseItemModels.bulkCode, code),
      eq(warehouseItemModels.trackByAsset, false),
    ) as ReturnType<typeof eq>,
    lock,
  );
  return row ? quantityModelRowToInfo(row) : null;
}

export async function resolveQuantityModelById(
  executor: WarehouseDb,
  modelId: string,
  lock = false,
): Promise<QuantityModelInfo | null> {
  const row = await loadQuantityModelSelect(
    executor,
    eq(warehouseItemModels.id, modelId),
    lock,
  );
  if (!row || row.model.trackByAsset) return null;
  return quantityModelRowToInfo(row);
}

export async function resolveQuantityModelByName(
  executor: WarehouseDb,
  rawName: string,
): Promise<QuantityModelInfo | null> {
  const term = rawName.trim();
  if (!term) return null;
  const [exact] = await executor
    .select({
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
    })
    .from(warehouseItemModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .where(
      and(
        eq(warehouseItemModels.trackByAsset, false),
        eq(warehouseItemModels.isActive, true),
        sql`lower(${warehouseItemModels.name}) = lower(${term})`,
      ),
    )
    .orderBy(asc(warehouseItemModels.name), asc(warehouseItemModels.id))
    .limit(1);
  if (exact) return quantityModelRowToInfo(exact);
  const [partial] = await executor
    .select({
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
    })
    .from(warehouseItemModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .where(
      and(
        eq(warehouseItemModels.trackByAsset, false),
        eq(warehouseItemModels.isActive, true),
        sql`lower(${warehouseItemModels.name}) like lower(${`%${term}%`})`,
      ),
    )
    .orderBy(asc(warehouseItemModels.name), asc(warehouseItemModels.id))
    .limit(1);
  return partial ? quantityModelRowToInfo(partial) : null;
}

export function quantityModelToShared(
  model: QuantityModelInfo,
): WarehouseReturnCheckQuantityModel {
  return {
    equipmentModelId: model.id,
    code: model.code,
    name: model.name,
    photoUrl: model.photoUrl,
    categoryName: model.categoryName,
    categoryColor: model.categoryColor,
  };
}

export async function loadQuantityPendingEvents(
  executor: WarehouseDb,
  modelId: string,
): Promise<QuantityPendingEvent[]> {
  const rows = await executor
    .select({
      eventId: events.id,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventStartAt: events.eventStartAt,
      pendingQuantity: sql<number>`coalesce(sum(greatest(${logisticsBulkCheckouts.checkedOutQuantity} - ${logisticsBulkCheckouts.checkedInQuantity} - ${logisticsBulkCheckouts.damagedOrMissingQuantity}, 0)), 0)::int`,
    })
    .from(logisticsBulkCheckouts)
    .innerJoin(events, eq(events.id, logisticsBulkCheckouts.eventId))
    .where(
      and(
        eq(logisticsBulkCheckouts.itemModelId, modelId),
        ne(events.status, 'CANCELADO'),
        eventLeadNotLostCondition,
        sql`${logisticsBulkCheckouts.checkedOutQuantity} > ${logisticsBulkCheckouts.checkedInQuantity} + ${logisticsBulkCheckouts.damagedOrMissingQuantity}`,
      ),
    )
    .groupBy(events.id, events.eventNumber, events.name, events.eventStartAt)
    .orderBy(
      sql`case when ${events.status} = 'FINALIZADO' then 1 else 0 end`,
      asc(events.eventStartAt),
      asc(events.eventNumber),
    );
  return rows.map((row) => ({
    eventId: row.eventId,
    eventCode: formatEventCode(row.eventNumber),
    eventName: row.eventName,
    eventDate: row.eventStartAt.toISOString(),
    pendingQuantity: Number(row.pendingQuantity ?? 0),
  }));
}

export async function loadEventQuantityPendingByEvent(
  executor: WarehouseDb,
  eventIds: string[],
): Promise<
  Array<{
    eventId: string;
    modelId: string;
    pendingQuantity: number;
    eventNumber: number;
    eventName: string;
    eventStartAt: Date;
    model: QuantityModelInfo;
  }>
> {
  const uniqueIds = [...new Set(eventIds.filter(Boolean))];
  if (uniqueIds.length === 0) return [];
  const rows = await executor
    .select({
      eventId: events.id,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventStartAt: events.eventStartAt,
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      pendingQuantity: sql<number>`coalesce(sum(greatest(${logisticsBulkCheckouts.checkedOutQuantity} - ${logisticsBulkCheckouts.checkedInQuantity} - ${logisticsBulkCheckouts.damagedOrMissingQuantity}, 0)), 0)::int`,
    })
    .from(logisticsBulkCheckouts)
    .innerJoin(events, eq(events.id, logisticsBulkCheckouts.eventId))
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, logisticsBulkCheckouts.itemModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .where(
      and(
        inArray(events.id, uniqueIds),
        ne(events.status, 'CANCELADO'),
        eventLeadNotLostCondition,
        eq(warehouseItemModels.trackByAsset, false),
        sql`${logisticsBulkCheckouts.checkedOutQuantity} > ${logisticsBulkCheckouts.checkedInQuantity} + ${logisticsBulkCheckouts.damagedOrMissingQuantity}`,
      ),
    )
    .groupBy(
      events.id,
      events.eventNumber,
      events.name,
      events.eventStartAt,
      warehouseItemModels.id,
      warehouseCategories.name,
      warehouseCategories.color,
    );
  return rows.map((row) => ({
    eventId: row.eventId,
    modelId: row.model.id,
    pendingQuantity: Number(row.pendingQuantity ?? 0),
    eventNumber: row.eventNumber,
    eventName: row.eventName,
    eventStartAt: row.eventStartAt,
    model: quantityModelRowToInfo({
      model: row.model,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
    }),
  }));
}

export async function loadEventModelOutstandingMap(
  executor: WarehouseDb,
  eventIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const rows = await loadEventQuantityPendingByEvent(executor, eventIds);
  for (const row of rows) {
    map.set(
      `${row.eventId}:${row.modelId}`,
      (map.get(`${row.eventId}:${row.modelId}`) ?? 0) + row.pendingQuantity,
    );
  }
  return map;
}

export async function getEventModelPendingQuantity(
  executor: WarehouseDb,
  eventId: string,
  modelId: string,
): Promise<number> {
  const [row] = await executor
    .select({
      value: sql<number>`coalesce(sum(greatest(${logisticsBulkCheckouts.checkedOutQuantity} - ${logisticsBulkCheckouts.checkedInQuantity} - ${logisticsBulkCheckouts.damagedOrMissingQuantity}, 0)), 0)::int`,
    })
    .from(logisticsBulkCheckouts)
    .where(
      and(
        eq(logisticsBulkCheckouts.eventId, eventId),
        eq(logisticsBulkCheckouts.itemModelId, modelId),
      ),
    );
  return Number(row?.value ?? 0);
}

export async function lockEventModelBulkRows(
  executor: WarehouseDb,
  eventId: string,
  modelId: string,
): Promise<Array<LogisticsBulkCheckout>> {
  return executor
    .select()
    .from(logisticsBulkCheckouts)
    .where(
      and(
        eq(logisticsBulkCheckouts.eventId, eventId),
        eq(logisticsBulkCheckouts.itemModelId, modelId),
      ),
    )
    .orderBy(asc(logisticsBulkCheckouts.createdAt), asc(logisticsBulkCheckouts.id))
    .for('update');
}

function bulkOutstanding(row: LogisticsBulkCheckout): number {
  return Math.max(
    0,
    row.checkedOutQuantity -
      row.checkedInQuantity -
      row.damagedOrMissingQuantity,
  );
}

export async function consumeEventModelOutstanding(
  executor: WarehouseDb,
  input: {
    eventId: string;
    modelId: string;
    quantity: number;
    actorUserId: string;
    now: Date;
    errorCode?: string;
    errorMessage?: string;
  },
): Promise<Array<{ row: LogisticsBulkCheckout; taken: number }>> {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new HttpError(
      400,
      'QUANTITY_INVALID',
      'Informe uma quantidade inteira maior que zero.',
    );
  }
  const rows = await lockEventModelBulkRows(
    executor,
    input.eventId,
    input.modelId,
  );
  const totalPending = rows.reduce((sum, row) => sum + bulkOutstanding(row), 0);
  if (totalPending < input.quantity) {
    throw new HttpError(
      409,
      input.errorCode ?? 'BULK_RETURN_EXCEEDS_OUTSTANDING',
      input.errorMessage ??
        `A quantidade informada (${input.quantity}) excede o saldo pendente de retorno neste evento (${totalPending}).`,
      { pendingQuantity: totalPending },
    );
  }

  let remaining = input.quantity;
  const applied: Array<{ row: LogisticsBulkCheckout; taken: number }> = [];
  for (const row of rows) {
    if (remaining <= 0) break;
    const available = bulkOutstanding(row);
    if (available <= 0) continue;
    const taken = Math.min(remaining, available);
    const [updated] = await executor
      .update(logisticsBulkCheckouts)
      .set({
        checkedInQuantity: row.checkedInQuantity + taken,
        checkedInAt: input.now,
        checkedInBy: input.actorUserId,
        updatedAt: input.now,
      })
      .where(eq(logisticsBulkCheckouts.id, row.id))
      .returning();
    if (updated) applied.push({ row: updated, taken });
    remaining -= taken;
  }
  if (remaining > 0) {
    throw new HttpError(
      409,
      input.errorCode ?? 'BULK_RETURN_EXCEEDS_OUTSTANDING',
      input.errorMessage ??
        `A quantidade informada excede o saldo pendente de retorno neste evento.`,
      { pendingQuantity: totalPending },
    );
  }
  return applied;
}

export async function increaseEventModelCheckout(
  executor: WarehouseDb,
  input: {
    eventId: string;
    modelId: string;
    quantity: number;
    actorUserId: string;
    now: Date;
    minDemandQuantity?: number;
  },
): Promise<Array<{ row: LogisticsBulkCheckout; taken: number }>> {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new HttpError(
      400,
      'QUANTITY_INVALID',
      'Informe uma quantidade inteira maior que zero.',
    );
  }

  let demands = await executor
    .select()
    .from(logisticsDemands)
    .where(
      and(
        eq(logisticsDemands.eventId, input.eventId),
        eq(logisticsDemands.targetType, 'ITEM_MODEL'),
        eq(logisticsDemands.itemModelId, input.modelId),
      ),
    )
    .orderBy(asc(logisticsDemands.createdAt), asc(logisticsDemands.id))
    .for('update');

  if (demands.length === 0) {
    const [created] = await executor
      .insert(logisticsDemands)
      .values({
        eventId: input.eventId,
        targetType: 'ITEM_MODEL',
        itemModelId: input.modelId,
        caseModelId: null,
        quantity: Math.max(input.quantity, input.minDemandQuantity ?? 0),
        createdBy: input.actorUserId,
      })
      .returning();
    if (created) demands = [created];
  }

  if (demands.length === 0) {
    throw new HttpError(
      409,
      'LOGISTICS_DEMAND_NOT_FOUND',
      'Não foi possível localizar a demanda por quantidade deste evento.',
    );
  }

  const demandIds = demands.map((demand) => demand.id);
  const existingRows = await executor
    .select()
    .from(logisticsBulkCheckouts)
    .where(inArray(logisticsBulkCheckouts.demandId, demandIds))
    .orderBy(asc(logisticsBulkCheckouts.createdAt), asc(logisticsBulkCheckouts.id))
    .for('update');
  const rowByDemandId = new Map(existingRows.map((row) => [row.demandId, row]));

  let remaining = input.quantity;
  const applied: Array<{ row: LogisticsBulkCheckout; taken: number }> = [];
  for (const demand of demands) {
    if (remaining <= 0) break;
    const current = rowByDemandId.get(demand.id) ?? null;
    const currentCheckedOut = current?.checkedOutQuantity ?? 0;
    const capacity = Math.max(0, demand.quantity - currentCheckedOut);
    if (capacity <= 0) continue;
    const taken = Math.min(remaining, capacity);

    if (current) {
      const [updated] = await executor
        .update(logisticsBulkCheckouts)
        .set({
          checkedOutQuantity: current.checkedOutQuantity + taken,
          checkedOutAt: current.checkedOutAt ?? input.now,
          checkedOutBy: current.checkedOutBy ?? input.actorUserId,
          updatedAt: input.now,
        })
        .where(eq(logisticsBulkCheckouts.id, current.id))
        .returning();
      if (updated) applied.push({ row: updated, taken });
    } else {
      const [created] = await executor
        .insert(logisticsBulkCheckouts)
        .values({
          eventId: input.eventId,
          demandId: demand.id,
          itemModelId: input.modelId,
          checkedOutQuantity: taken,
          checkedInQuantity: 0,
          damagedOrMissingQuantity: 0,
          checkedOutAt: input.now,
          checkedOutBy: input.actorUserId,
          updatedAt: input.now,
        })
        .returning();
      if (created) applied.push({ row: created, taken });
    }
    remaining -= taken;
  }

  if (remaining > 0) {
    const totalDemand = demands.reduce((sum, demand) => sum + demand.quantity, 0);
    const totalCheckedOut = demands.reduce(
      (sum, demand) => sum + (rowByDemandId.get(demand.id)?.checkedOutQuantity ?? 0),
      0,
    );
    throw new HttpError(
      409,
      'BULK_CHECKOUT_EXCEEDS_DEMAND',
      `A quantidade de saída excede o planejado para este evento (${totalDemand} un.; já separado: ${totalCheckedOut} un.).`,
      { demandQuantity: totalDemand, checkedOutQuantity: totalCheckedOut },
    );
  }

  return applied;
}

export async function assertQuantityModelInUnit(
  model: Pick<QuantityModelInfo, 'warehouseId'>,
  unitId?: string,
): Promise<void> {
  if (unitId && model.warehouseId && model.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este modelo pertence a outra unidade de armazém.',
    );
  }
}

/**
 * Verifica se o código pertence a um modelo por quantidade em qualquer
 * unidade. Usado para mensagens de erro consistentes em Serviços.
 */
export async function loadQuantityModelByCodeOrFail(
  executor: WarehouseDb,
  rawCode: string,
  options?: { unitId?: string; lock?: boolean; notFoundMessage?: string },
): Promise<QuantityModelInfo> {
  const model = await resolveQuantityModelByCode(
    executor,
    rawCode,
    options?.lock ?? false,
  );
  if (!model) {
    throw new HttpError(
      404,
      'WAREHOUSE_CODE_NOT_FOUND',
      options?.notFoundMessage ??
        `Código '${normalizeQuantityCode(rawCode)}' não encontrado no Armazém.`,
    );
  }
  await assertQuantityModelInUnit(model, options?.unitId);
  return model;
}

export async function lockQuantityModelRow(
  executor: WarehouseDb,
  modelId: string,
): Promise<boolean> {
  const [row] = await executor
    .select({ id: warehouseItemModels.id })
    .from(warehouseItemModels)
    .where(
      and(
        eq(warehouseItemModels.id, modelId),
        eq(warehouseItemModels.trackByAsset, false),
      ),
    )
    .limit(1)
    .for('update');
  return Boolean(row);
}
