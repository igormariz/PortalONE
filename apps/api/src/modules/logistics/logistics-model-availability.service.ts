import type {
  LogisticsAvailabilityFields,
  LogisticsCatalogModel,
  LogisticsCatalogModelsQuery,
  LogisticsStockShortage,
  LogisticsTargetType,
  WarehouseCaseType,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  eq,
  ilike,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  events,
  logisticsDemands,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { loadQuantityAvailability } from '../warehouse/warehouse-quantity.service.js';
import type { LogisticsDb } from './logistics-shared.service.js';

type ModelRef = {
  targetType: LogisticsTargetType;
  modelId: string;
  requestedQuantity: number;
};

export type WindowModelAvailability = LogisticsAvailabilityFields & {
  modelName: string;
  alreadyInEvent: number;
  availableInWindow: number;
  availableToAdd: number;
};

const modelKey = (targetType: LogisticsTargetType, modelId: string) =>
  `${targetType}:${modelId}`;

const allocatedRootCountSql = sql<number>`coalesce((select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."status" <> 'CANCELADO' and "la"."parent_allocation_id" is null), 0)::int`;
// Unidades já devolvidas fisicamente (inclusive pela conferência de retorno)
// deixam de reservar estoque para os demais eventos cuja janela logística
// sobrepõe a janela original, liberando disponibilidade imediata na Logística.
const returnedRootCountSql = sql<number>`coalesce((select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."status" = 'DEVOLVIDO' and "la"."parent_allocation_id" is null), 0)::int`;

function formatShortageList(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  if (parts.length === 2) return `${parts[0]} e ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

export async function loadModelAvailabilityForWindow(
  executor: LogisticsDb,
  params: {
    eventId: string;
    departure: Date | null;
    ret: Date | null;
    models: ModelRef[];
    excludeDemandId?: string;
    ignoreCurrentEventDemands?: boolean;
  },
): Promise<Map<string, WindowModelAvailability>> {
  const result = new Map<string, WindowModelAvailability>();
  if (params.models.length === 0) return result;

  const itemModelIds = [
    ...new Set(
      params.models
        .filter((model) => model.targetType === 'ITEM_MODEL')
        .map((model) => model.modelId),
    ),
  ];
  const caseModelIds = [
    ...new Set(
      params.models
        .filter((model) => model.targetType === 'CASE_MODEL')
        .map((model) => model.modelId),
    ),
  ];

  const [itemModelRows, caseModelRows] = await Promise.all([
    itemModelIds.length > 0
      ? executor
          .select({
            id: warehouseItemModels.id,
            name: warehouseItemModels.name,
            itemKind: warehouseItemModels.itemKind,
            equipmentMode: warehouseItemModels.equipmentMode,
            trackByAsset: warehouseItemModels.trackByAsset,
            bulkStockQuantity: warehouseItemModels.bulkStockQuantity,
            warehouseId: warehouseItemModels.warehouseId,
          })
          .from(warehouseItemModels)
          .where(inArray(warehouseItemModels.id, itemModelIds))
      : Promise.resolve([]),
    caseModelIds.length > 0
      ? executor
          .select({
            id: warehouseCaseModels.id,
            name: warehouseCaseModels.name,
            warehouseId: warehouseCaseModels.warehouseId,
          })
          .from(warehouseCaseModels)
          .where(inArray(warehouseCaseModels.id, caseModelIds))
      : Promise.resolve([]),
  ]);

  const modelNames = new Map<string, string>();
  for (const row of itemModelRows) {
    modelNames.set(modelKey('ITEM_MODEL', row.id), row.name);
  }
  for (const row of caseModelRows) {
    modelNames.set(modelKey('CASE_MODEL', row.id), row.name);
  }

  const trackedIndividualItemModelIds = itemModelRows
    .filter(
      (model) =>
        model.itemKind === 'EQUIPAMENTO' &&
        model.equipmentMode === 'INDIVIDUAL' &&
        model.trackByAsset,
    )
    .map((model) => model.id);

  const [itemStockRows, caseStockRows] = await Promise.all([
    trackedIndividualItemModelIds.length > 0
      ? executor
          .select({
            modelId: warehouseAssets.itemModelId,
            value: count(),
          })
          .from(warehouseAssets)
          .innerJoin(
            warehouseItemModels,
            eq(warehouseItemModels.id, warehouseAssets.itemModelId),
          )
          .where(
            and(
              inArray(warehouseAssets.itemModelId, trackedIndividualItemModelIds),
              sql`${warehouseAssets.status} not in ('MANUTENCAO', 'BAIXADO')`,
              sql`${warehouseAssets.caseId} is null`,
              sql`${warehouseAssets.warehouseId} is not distinct from ${warehouseItemModels.warehouseId}`,
            ),
          )
          .groupBy(warehouseAssets.itemModelId)
      : Promise.resolve([]),
    caseModelIds.length > 0
      ? executor
          .select({
            modelId: warehouseCases.caseModelId,
            value: count(),
          })
          .from(warehouseCases)
          .innerJoin(
            warehouseCaseModels,
            eq(warehouseCaseModels.id, warehouseCases.caseModelId),
          )
          .where(
            and(
              inArray(warehouseCases.caseModelId, caseModelIds),
              sql`${warehouseCases.status} not in ('MANUTENCAO', 'BAIXADO')`,
              sql`${warehouseCases.warehouseId} is not distinct from ${warehouseCaseModels.warehouseId}`,
            ),
          )
          .groupBy(warehouseCases.caseModelId)
      : Promise.resolve([]),
  ]);

  const bulkQuantityModelIds = new Set(
    itemModelRows
      .filter(
        (model) =>
          model.itemKind === 'EQUIPAMENTO' &&
          model.equipmentMode === 'INDIVIDUAL' &&
          !model.trackByAsset,
      )
      .map((model) => model.id),
  );
  const bulkQuantityAvailability = await loadQuantityAvailability(
    executor,
    [...bulkQuantityModelIds],
  );

  const operationalStock = new Map<string, number>();
  for (const model of itemModelRows) {
    const isIndividual =
      model.itemKind === 'EQUIPAMENTO' && model.equipmentMode === 'INDIVIDUAL';
    operationalStock.set(
      modelKey('ITEM_MODEL', model.id),
      !isIndividual
        ? 0
        : model.trackByAsset
          ? Number(
              itemStockRows.find((row) => row.modelId === model.id)?.value ?? 0,
            )
          : model.bulkStockQuantity,
    );
  }
  for (const row of caseStockRows) {
    operationalStock.set(
      modelKey('CASE_MODEL', row.modelId),
      Number(row.value),
    );
  }

  const modelConditions = [
    ...(itemModelIds.length > 0
      ? [
          and(
            eq(logisticsDemands.targetType, 'ITEM_MODEL'),
            inArray(logisticsDemands.itemModelId, itemModelIds),
          ),
        ]
      : []),
    ...(caseModelIds.length > 0
      ? [
          and(
            eq(logisticsDemands.targetType, 'CASE_MODEL'),
            inArray(logisticsDemands.caseModelId, caseModelIds),
          ),
        ]
      : []),
  ];

  const reservedByOtherEvents = new Map<string, number>();
  if (params.departure && params.ret && modelConditions.length > 0) {
    const rows = await executor
      .select({
        targetType: logisticsDemands.targetType,
        itemModelId: logisticsDemands.itemModelId,
        caseModelId: logisticsDemands.caseModelId,
        reserved: sql<number>`sum(greatest(0, greatest(${logisticsDemands.quantity}, ${allocatedRootCountSql}) - ${returnedRootCountSql}))::int`,
      })
      .from(logisticsDemands)
      .innerJoin(events, eq(events.id, logisticsDemands.eventId))
      .where(
        and(
          sql`${events.id} <> ${params.eventId}`,
          sql`${events.status} not in ('FINALIZADO', 'CANCELADO')`,
          isNotNull(events.logisticsDepartureAt),
          isNotNull(events.logisticsReturnAt),
          sql`tstzrange(${events.logisticsDepartureAt}, ${events.logisticsReturnAt}, '[)') && tstzrange(${params.departure}::timestamptz, ${params.ret}::timestamptz, '[)')`,
          or(...modelConditions)!,
        ),
      )
      .groupBy(
        logisticsDemands.targetType,
        logisticsDemands.itemModelId,
        logisticsDemands.caseModelId,
      );

    for (const row of rows) {
      const targetType = row.targetType as LogisticsTargetType;
      const modelId = row.itemModelId ?? row.caseModelId;
      if (!modelId) continue;
      reservedByOtherEvents.set(
        modelKey(targetType, modelId),
        Number(row.reserved),
      );
    }
  }

  const alreadyInThisEvent = new Map<string, number>();
  if (!params.ignoreCurrentEventDemands && modelConditions.length > 0) {
    const ownRows = await executor
      .select({
        targetType: logisticsDemands.targetType,
        itemModelId: logisticsDemands.itemModelId,
        caseModelId: logisticsDemands.caseModelId,
        quantity: sql<number>`sum(${logisticsDemands.quantity})::int`,
      })
      .from(logisticsDemands)
      .where(
        and(
          eq(logisticsDemands.eventId, params.eventId),
          params.excludeDemandId
            ? ne(logisticsDemands.id, params.excludeDemandId)
            : undefined,
          or(...modelConditions)!,
        ),
      )
      .groupBy(
        logisticsDemands.targetType,
        logisticsDemands.itemModelId,
        logisticsDemands.caseModelId,
      );

    for (const row of ownRows) {
      const targetType = row.targetType as LogisticsTargetType;
      const modelId = row.itemModelId ?? row.caseModelId;
      if (!modelId) continue;
      alreadyInThisEvent.set(
        modelKey(targetType, modelId),
        Number(row.quantity),
      );
    }
  }

  for (const model of params.models) {
    const key = modelKey(model.targetType, model.modelId);
    const modelName = modelNames.get(key) ?? 'Equipamento';
    const alreadyInEvent = alreadyInThisEvent.get(key) ?? 0;

    if (
      model.targetType === 'ITEM_MODEL' &&
      bulkQuantityModelIds.has(model.modelId)
    ) {
      const availability = bulkQuantityAvailability.get(model.modelId);
      const stock = availability?.stockQuantity ?? 0;
      const reserved =
        (availability?.activeMaintenanceQuantity ?? 0) +
        (availability?.activeAllocatedUnreturnedQuantity ?? 0);
      const availableForEvent = Math.max(0, stock - reserved);
      const availableToAdd = Math.max(0, availableForEvent - alreadyInEvent);
      const totalRequested = params.ignoreCurrentEventDemands
        ? model.requestedQuantity
        : Math.max(model.requestedQuantity, alreadyInEvent);
      result.set(key, {
        modelName,
        operationalStock: stock,
        reservedByOtherEvents: reserved,
        availableForEvent,
        availableInWindow: availableForEvent,
        alreadyInEvent,
        availableToAdd,
        shortage: Math.max(0, totalRequested - availableForEvent),
      });
      continue;
    }

    const stock = operationalStock.get(key) ?? 0;
    const reserved = reservedByOtherEvents.get(key) ?? 0;
    const availableForEvent = stock - reserved;
    const availableInWindow = Math.max(0, availableForEvent);
    const availableToAdd = Math.max(0, stock - reserved - alreadyInEvent);
    const totalRequested = params.ignoreCurrentEventDemands
      ? model.requestedQuantity
      : Math.max(model.requestedQuantity, alreadyInEvent);

    result.set(key, {
      modelName,
      operationalStock: stock,
      reservedByOtherEvents: reserved,
      availableForEvent,
      availableInWindow,
      alreadyInEvent,
      availableToAdd,
      shortage: Math.max(0, totalRequested - availableForEvent),
    });
  }

  return result;
}

export async function assertLogisticsWindowStock(
  tx: LogisticsDb,
  params: {
    eventId: string;
    departure: Date;
    ret: Date;
    deltas: Array<{
      targetType: LogisticsTargetType;
      modelId: string;
      requestedQuantity: number;
    }>;
    excludeDemandId?: string;
    ignoreCurrentEventDemands?: boolean;
    kitName?: string;
    actionContext?: 'demand' | 'kit' | 'window';
  },
): Promise<void> {
  if (params.deltas.length === 0) return;

  // Aggregate duplicate model deltas (e.g., when verifying multiple demands of the same model)
  const aggregated = new Map<
    string,
    { targetType: LogisticsTargetType; modelId: string; requestedQuantity: number }
  >();
  for (const delta of params.deltas) {
    if (delta.requestedQuantity <= 0) continue;
    const key = modelKey(delta.targetType, delta.modelId);
    const existing = aggregated.get(key);
    if (existing) {
      existing.requestedQuantity += delta.requestedQuantity;
    } else {
      aggregated.set(key, { ...delta });
    }
  }
  const refs = [...aggregated.values()];
  if (refs.length === 0) return;

  // Lock involved item models and case models in deterministic order to prevent concurrent over-reservation races
  const itemIds = [
    ...new Set(
      refs
        .filter((ref) => ref.targetType === 'ITEM_MODEL')
        .map((ref) => ref.modelId),
    ),
  ].sort();
  const caseIds = [
    ...new Set(
      refs
        .filter((ref) => ref.targetType === 'CASE_MODEL')
        .map((ref) => ref.modelId),
    ),
  ].sort();

  if (itemIds.length > 0) {
    await tx
      .select({ id: warehouseItemModels.id })
      .from(warehouseItemModels)
      .where(inArray(warehouseItemModels.id, itemIds))
      .orderBy(asc(warehouseItemModels.id))
      .for('update');
  }
  if (caseIds.length > 0) {
    await tx
      .select({ id: warehouseCaseModels.id })
      .from(warehouseCaseModels)
      .where(inArray(warehouseCaseModels.id, caseIds))
      .orderBy(asc(warehouseCaseModels.id))
      .for('update');
  }

  const availability = await loadModelAvailabilityForWindow(tx, {
    eventId: params.eventId,
    departure: params.departure,
    ret: params.ret,
    models: refs,
    excludeDemandId: params.excludeDemandId,
    ignoreCurrentEventDemands: params.ignoreCurrentEventDemands,
  });

  const shortages: LogisticsStockShortage[] = [];
  for (const ref of refs) {
    const key = modelKey(ref.targetType, ref.modelId);
    const info = availability.get(key);
    const availableInWindow = info?.availableInWindow ?? 0;
    const availableToAdd = info?.availableToAdd ?? 0;
    const alreadyInEventQuantity = info?.alreadyInEvent ?? 0;
    const modelName = info?.modelName ?? 'Equipamento';

    if (ref.requestedQuantity > availableToAdd) {
      shortages.push({
        targetType: ref.targetType,
        modelId: ref.modelId,
        modelName,
        requestedQuantity: ref.requestedQuantity,
        alreadyInEventQuantity,
        availableInWindow,
        availableToAdd,
        missingQuantity: ref.requestedQuantity - availableToAdd,
      });
    }
  }

  if (shortages.length === 0) return;

  let message: string;
  if (params.kitName) {
    const parts = shortages.map(
      (s) =>
        `${s.missingQuantity} un. de ${s.modelName} (disponível: ${s.availableToAdd}, necessário: ${s.requestedQuantity})`,
    );
    message = `Não foi possível adicionar o kit '${params.kitName}' nesta janela logística: faltam ${formatShortageList(parts)}.`;
  } else if (params.actionContext === 'window') {
    const parts = shortages.map(
      (s) =>
        `${s.missingQuantity} un. de ${s.modelName} (disponível na nova janela: ${s.availableToAdd}, reservado neste evento: ${s.requestedQuantity})`,
    );
    message = `Não é possível alterar a janela logística por falta de estoque no novo período: faltam ${formatShortageList(parts)}.`;
  } else {
    const parts = shortages.map(
      (s) =>
        `${s.missingQuantity} un. de ${s.modelName} (disponível para reservar: ${s.availableToAdd}, solicitado: ${s.requestedQuantity})`,
    );
    message = `Estoque insuficiente na janela logística: faltam ${formatShortageList(parts)}.`;
  }

  throw new HttpError(
    params.actionContext === 'window' ? 409 : 400,
    'LOGISTICS_INSUFFICIENT_STOCK',
    message,
    { shortages },
  );
}

export async function loadModelAvailability(
  eventId: string,
  models: ModelRef[],
): Promise<Map<string, WindowModelAvailability>> {
  if (models.length === 0) return new Map();

  const [event] = await db
    .select({
      id: events.id,
      departure: events.logisticsDepartureAt,
      ret: events.logisticsReturnAt,
    })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  return loadModelAvailabilityForWindow(db, {
    eventId,
    departure: event.departure,
    ret: event.ret,
    models,
  });
}

export async function listLogisticsCatalogModels(
  eventId: string,
  query: LogisticsCatalogModelsQuery,
): Promise<LogisticsCatalogModel[]> {
  const [event] = await db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const pattern = query.q ? `%${query.q}%` : null;
  const requestedRows = await db
    .select({
      targetType: logisticsDemands.targetType,
      itemModelId: logisticsDemands.itemModelId,
      caseModelId: logisticsDemands.caseModelId,
      quantity: sql<number>`sum(${logisticsDemands.quantity})::int`,
    })
    .from(logisticsDemands)
    .where(eq(logisticsDemands.eventId, eventId))
    .groupBy(
      logisticsDemands.targetType,
      logisticsDemands.itemModelId,
      logisticsDemands.caseModelId,
    );

  const requested = new Map<string, number>();
  for (const row of requestedRows) {
    const modelId = row.itemModelId ?? row.caseModelId;
    if (!modelId) continue;
    requested.set(
      modelKey(row.targetType as LogisticsTargetType, modelId),
      Number(row.quantity),
    );
  }

  if (query.targetType === 'ITEM_MODEL') {
    const rows = await db
      .select({
        id: warehouseItemModels.id,
        name: warehouseItemModels.name,
        categoryId: warehouseItemModels.categoryId,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        thumbPath: warehouseItemModels.thumbPath,
        trackByAsset: warehouseItemModels.trackByAsset,
        warehouseId: warehouseItemModels.warehouseId,
        unitName: warehouses.name,
        unitType: warehouses.unitType,
      })
      .from(warehouseItemModels)
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .leftJoin(warehouses, eq(warehouses.id, warehouseItemModels.warehouseId))
      .where(
        and(
          eq(warehouseItemModels.isActive, true),
          eq(warehouseItemModels.itemKind, 'EQUIPAMENTO'),
          eq(warehouseItemModels.equipmentMode, 'INDIVIDUAL'),
          query.unitId
            ? eq(warehouseItemModels.warehouseId, query.unitId)
            : undefined,
          query.categoryId
            ? eq(warehouseItemModels.categoryId, query.categoryId)
            : undefined,
          pattern
            ? or(
                ilike(warehouseItemModels.name, pattern),
                ilike(warehouseItemModels.brand, pattern),
                ilike(warehouseItemModels.modelCode, pattern),
                ilike(warehouseCategories.name, pattern),
                ilike(warehouseCategories.prefix, pattern),
              )
            : undefined,
        ),
      )
      .orderBy(asc(warehouseItemModels.name))
      .limit(query.limit);

    const models: ModelRef[] = rows.map((row) => ({
      targetType: 'ITEM_MODEL',
      modelId: row.id,
      requestedQuantity: requested.get(modelKey('ITEM_MODEL', row.id)) ?? 0,
    }));
    const availability = await loadModelAvailability(eventId, models);

    return rows.map((row) => {
      const avail = availability.get(modelKey('ITEM_MODEL', row.id));
      return {
        targetType: 'ITEM_MODEL' as const,
        id: row.id,
        unitId: row.warehouseId,
        unitName: row.unitName ?? null,
        unitType: row.unitType as LogisticsCatalogModel['unitType'],
        name: row.name,
        caseType: null,
        categoryId: row.categoryId,
        categoryName: row.categoryName,
        categoryColor: row.categoryColor,
        thumbPath: row.thumbPath,
        trackByAsset: row.trackByAsset,
        requestedQuantity:
          requested.get(modelKey('ITEM_MODEL', row.id)) ?? 0,
        operationalStock: avail?.operationalStock ?? 0,
        reservedByOtherEvents: avail?.reservedByOtherEvents ?? 0,
        availableForEvent: avail?.availableForEvent ?? 0,
        availableToAdd: avail?.availableToAdd ?? 0,
        shortage: avail?.shortage ?? 0,
      };
    });
  }

  const rows = await db
    .select({
      id: warehouseCaseModels.id,
      name: warehouseCaseModels.name,
      caseType: warehouseCaseModels.caseType,
      categoryId: warehouseCaseModels.categoryId,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      thumbPath: warehouseCaseModels.thumbPath,
      warehouseId: warehouseCaseModels.warehouseId,
      unitName: warehouses.name,
      unitType: warehouses.unitType,
    })
    .from(warehouseCaseModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseCaseModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseCaseModels.warehouseId))
    .where(
      and(
        eq(warehouseCaseModels.isActive, true),
        query.unitId
          ? eq(warehouseCaseModels.warehouseId, query.unitId)
          : undefined,
        query.categoryId
          ? eq(warehouseCaseModels.categoryId, query.categoryId)
          : undefined,
        pattern
          ? or(
              ilike(warehouseCaseModels.name, pattern),
              ilike(warehouseCaseModels.description, pattern),
              ilike(warehouseCategories.name, pattern),
              ilike(warehouseCategories.prefix, pattern),
            )
          : undefined,
      ),
    )
    .orderBy(asc(warehouseCaseModels.name))
    .limit(query.limit);

  const models: ModelRef[] = rows.map((row) => ({
    targetType: 'CASE_MODEL',
    modelId: row.id,
    requestedQuantity: requested.get(modelKey('CASE_MODEL', row.id)) ?? 0,
  }));
  const availability = await loadModelAvailability(eventId, models);

  return rows.map((row) => {
    const avail = availability.get(modelKey('CASE_MODEL', row.id));
    return {
      targetType: 'CASE_MODEL' as const,
      id: row.id,
      unitId: row.warehouseId,
      unitName: row.unitName ?? null,
      unitType: row.unitType as LogisticsCatalogModel['unitType'],
      name: row.name,
      caseType: row.caseType as WarehouseCaseType,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      thumbPath: row.thumbPath,
      trackByAsset: true,
      requestedQuantity: requested.get(modelKey('CASE_MODEL', row.id)) ?? 0,
      operationalStock: avail?.operationalStock ?? 0,
      reservedByOtherEvents: avail?.reservedByOtherEvents ?? 0,
      availableForEvent: avail?.availableForEvent ?? 0,
      availableToAdd: avail?.availableToAdd ?? 0,
      shortage: avail?.shortage ?? 0,
    };
  });
}

export async function listEventModelAvailability(
  eventId: string,
): Promise<LogisticsCatalogModel[]> {
  const itemCategory = alias(warehouseCategories, 'avail_item_cat');
  const caseCategory = alias(warehouseCategories, 'avail_case_cat');

  const demandRows = await db
    .select({
      targetType: logisticsDemands.targetType,
      itemModelId: logisticsDemands.itemModelId,
      caseModelId: logisticsDemands.caseModelId,
      quantity: sql<number>`sum(${logisticsDemands.quantity})::int`,
      itemModelName: warehouseItemModels.name,
      itemModelThumbPath: warehouseItemModels.thumbPath,
      itemModelTrackByAsset: warehouseItemModels.trackByAsset,
      itemModelWarehouseId: warehouseItemModels.warehouseId,
      itemCategoryId: warehouseItemModels.categoryId,
      itemCategoryName: itemCategory.name,
      itemCategoryColor: itemCategory.color,
      caseModelName: warehouseCaseModels.name,
      caseModelType: warehouseCaseModels.caseType,
      caseModelThumbPath: warehouseCaseModels.thumbPath,
      caseModelWarehouseId: warehouseCaseModels.warehouseId,
      caseCategoryId: warehouseCaseModels.categoryId,
      caseCategoryName: caseCategory.name,
      caseCategoryColor: caseCategory.color,
    })
    .from(logisticsDemands)
    .leftJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, logisticsDemands.itemModelId),
    )
    .leftJoin(
      itemCategory,
      eq(itemCategory.id, warehouseItemModels.categoryId),
    )
    .leftJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, logisticsDemands.caseModelId),
    )
    .leftJoin(
      caseCategory,
      eq(caseCategory.id, warehouseCaseModels.categoryId),
    )
    .where(eq(logisticsDemands.eventId, eventId))
    .groupBy(
      logisticsDemands.targetType,
      logisticsDemands.itemModelId,
      logisticsDemands.caseModelId,
      warehouseItemModels.name,
      warehouseItemModels.thumbPath,
      warehouseItemModels.trackByAsset,
      warehouseItemModels.warehouseId,
      warehouseItemModels.categoryId,
      itemCategory.name,
      itemCategory.color,
      warehouseCaseModels.name,
      warehouseCaseModels.caseType,
      warehouseCaseModels.thumbPath,
      warehouseCaseModels.warehouseId,
      warehouseCaseModels.categoryId,
      caseCategory.name,
      caseCategory.color,
    );

  const unitIds = [
    ...new Set(
      demandRows
        .map((row) =>
          row.targetType === 'ITEM_MODEL'
            ? row.itemModelWarehouseId
            : row.caseModelWarehouseId,
        )
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const unitRows =
    unitIds.length > 0
      ? await db
          .select({
            id: warehouses.id,
            name: warehouses.name,
            unitType: warehouses.unitType,
          })
          .from(warehouses)
          .where(inArray(warehouses.id, unitIds))
      : [];
  const unitById = new Map(unitRows.map((row) => [row.id, row]));

  const models: ModelRef[] = demandRows
    .map((row) => {
      const modelId = row.itemModelId ?? row.caseModelId;
      return modelId
        ? {
            targetType: row.targetType as LogisticsTargetType,
            modelId,
            requestedQuantity: Number(row.quantity),
          }
        : null;
    })
    .filter((model): model is ModelRef => Boolean(model));

  const availability = await loadModelAvailability(eventId, models);

  return demandRows
    .map((row) => {
      const targetType = row.targetType as LogisticsTargetType;
      const modelId = row.itemModelId ?? row.caseModelId;
      if (!modelId) return null;
      const key = modelKey(targetType, modelId);
      const avail = availability.get(key);
      const unitId =
        targetType === 'ITEM_MODEL'
          ? (row.itemModelWarehouseId ?? null)
          : (row.caseModelWarehouseId ?? null);
      const unitRow = unitId ? unitById.get(unitId) : null;
      return {
        targetType,
        id: modelId,
        unitId,
        unitName: unitRow?.name ?? null,
        unitType: (unitRow?.unitType ?? null) as LogisticsCatalogModel['unitType'],
        name:
          targetType === 'ITEM_MODEL'
            ? (row.itemModelName ?? 'Modelo')
            : (row.caseModelName ?? 'Modelo'),
        caseType:
          targetType === 'CASE_MODEL'
            ? ((row.caseModelType as WarehouseCaseType | null) ?? null)
            : null,
        categoryId:
          targetType === 'ITEM_MODEL'
            ? (row.itemCategoryId ?? null)
            : (row.caseCategoryId ?? null),
        categoryName:
          targetType === 'ITEM_MODEL'
            ? row.itemCategoryName
            : row.caseCategoryName,
        categoryColor:
          targetType === 'ITEM_MODEL'
            ? (row.itemCategoryColor ?? null)
            : (row.caseCategoryColor ?? null),
        thumbPath:
          targetType === 'ITEM_MODEL'
            ? row.itemModelThumbPath
            : row.caseModelThumbPath,
        trackByAsset:
          targetType === 'ITEM_MODEL' ? Boolean(row.itemModelTrackByAsset) : true,
        requestedQuantity: Number(row.quantity),
        operationalStock: avail?.operationalStock ?? 0,
        reservedByOtherEvents: avail?.reservedByOtherEvents ?? 0,
        availableForEvent: avail?.availableForEvent ?? 0,
        availableToAdd: avail?.availableToAdd ?? 0,
        shortage: avail?.shortage ?? 0,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}
