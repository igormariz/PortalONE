import type {
  LogisticsAvailabilityFields,
  LogisticsCatalogModel,
  LogisticsCatalogModelsQuery,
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
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';

type ModelRef = {
  targetType: LogisticsTargetType;
  modelId: string;
  requestedQuantity: number;
};

const modelKey = (targetType: LogisticsTargetType, modelId: string) =>
  `${targetType}:${modelId}`;

const allocatedRootCountSql = sql<number>`coalesce((select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."status" <> 'CANCELADO' and "la"."parent_allocation_id" is null), 0)::int`;

export async function loadModelAvailability(
  eventId: string,
  models: ModelRef[],
): Promise<Map<string, LogisticsAvailabilityFields>> {
  const result = new Map<string, LogisticsAvailabilityFields>();
  if (models.length === 0) return result;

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

  const itemModelIds = [
    ...new Set(
      models
        .filter((model) => model.targetType === 'ITEM_MODEL')
        .map((model) => model.modelId),
    ),
  ];
  const caseModelIds = [
    ...new Set(
      models
        .filter((model) => model.targetType === 'CASE_MODEL')
        .map((model) => model.modelId),
    ),
  ];

  const itemModelRows =
    itemModelIds.length > 0
      ? await db
          .select({
            id: warehouseItemModels.id,
            trackByAsset: warehouseItemModels.trackByAsset,
            bulkStockQuantity: warehouseItemModels.bulkStockQuantity,
          })
          .from(warehouseItemModels)
          .where(inArray(warehouseItemModels.id, itemModelIds))
      : [];
  const trackedItemModelIds = itemModelRows
    .filter((model) => model.trackByAsset)
    .map((model) => model.id);

  const [itemStockRows, caseStockRows] = await Promise.all([
    trackedItemModelIds.length > 0
      ? db
          .select({
            modelId: warehouseAssets.itemModelId,
            value: count(),
          })
          .from(warehouseAssets)
          .where(
            and(
              inArray(warehouseAssets.itemModelId, trackedItemModelIds),
              eq(warehouseAssets.status, 'DISPONIVEL'),
              sql`${warehouseAssets.caseId} is null`,
            ),
          )
          .groupBy(warehouseAssets.itemModelId)
      : Promise.resolve([]),
    caseModelIds.length > 0
      ? db
          .select({
            modelId: warehouseCases.caseModelId,
            value: count(),
          })
          .from(warehouseCases)
          .where(
            and(
              inArray(warehouseCases.caseModelId, caseModelIds),
              eq(warehouseCases.status, 'DISPONIVEL'),
              sql`${warehouseCases.integrityStatus} <> 'AVARIADO'`,
            ),
          )
          .groupBy(warehouseCases.caseModelId)
      : Promise.resolve([]),
  ]);

  const operationalStock = new Map<string, number>();
  for (const model of itemModelRows) {
    operationalStock.set(
      modelKey('ITEM_MODEL', model.id),
      model.trackByAsset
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

  const reservedByOtherEvents = new Map<string, number>();

  if (event.departure && event.ret && (itemModelIds.length > 0 || caseModelIds.length > 0)) {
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

    const rows = await db
      .select({
        targetType: logisticsDemands.targetType,
        itemModelId: logisticsDemands.itemModelId,
        caseModelId: logisticsDemands.caseModelId,
        reserved: sql<number>`sum(greatest(${logisticsDemands.quantity}, ${allocatedRootCountSql}))::int`,
      })
      .from(logisticsDemands)
      .innerJoin(events, eq(events.id, logisticsDemands.eventId))
      .where(
        and(
          sql`${events.id} <> ${eventId}`,
          sql`${events.status} not in ('FINALIZADO', 'CANCELADO')`,
          isNotNull(events.logisticsDepartureAt),
          isNotNull(events.logisticsReturnAt),
          sql`tstzrange(${events.logisticsDepartureAt}, ${events.logisticsReturnAt}, '[)') && tstzrange(${event.departure}::timestamptz, ${event.ret}::timestamptz, '[)')`,
          sql`(${events.logisticsListStatus} = 'ENVIADA' or exists (select 1 from "logistics_allocations" "active_la" where "active_la"."event_id" = ${events.id} and "active_la"."status" in ('ALOCADO', 'RETIRADO')))`,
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

  for (const model of models) {
    const key = modelKey(model.targetType, model.modelId);
    const stock = operationalStock.get(key) ?? 0;
    const reserved = reservedByOtherEvents.get(key) ?? 0;
    const availableForEvent = stock - reserved;
    result.set(key, {
      operationalStock: stock,
      reservedByOtherEvents: reserved,
      availableForEvent,
      shortage: Math.max(0, model.requestedQuantity - availableForEvent),
    });
  }

  return result;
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
      })
      .from(warehouseItemModels)
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .where(
        and(
          eq(warehouseItemModels.isActive, true),
          eq(warehouseItemModels.itemKind, 'EQUIPAMENTO'),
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

    return rows.map((row) => ({
      targetType: 'ITEM_MODEL' as const,
      id: row.id,
      name: row.name,
      caseType: null,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      thumbPath: row.thumbPath,
      trackByAsset: row.trackByAsset,
      requestedQuantity:
        requested.get(modelKey('ITEM_MODEL', row.id)) ?? 0,
      ...(availability.get(modelKey('ITEM_MODEL', row.id)) ?? {
        operationalStock: 0,
        reservedByOtherEvents: 0,
        availableForEvent: 0,
        shortage: 0,
      }),
    }));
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
    })
    .from(warehouseCaseModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseCaseModels.categoryId),
    )
    .where(
      and(
        eq(warehouseCaseModels.isActive, true),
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

  return rows.map((row) => ({
    targetType: 'CASE_MODEL' as const,
    id: row.id,
    name: row.name,
    caseType: row.caseType as WarehouseCaseType,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    categoryColor: row.categoryColor,
    thumbPath: row.thumbPath,
    trackByAsset: true,
    requestedQuantity: requested.get(modelKey('CASE_MODEL', row.id)) ?? 0,
    ...(availability.get(modelKey('CASE_MODEL', row.id)) ?? {
      operationalStock: 0,
      reservedByOtherEvents: 0,
      availableForEvent: 0,
      shortage: 0,
    }),
  }));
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
      itemCategoryId: warehouseItemModels.categoryId,
      itemCategoryName: itemCategory.name,
      itemCategoryColor: itemCategory.color,
      caseModelName: warehouseCaseModels.name,
      caseModelType: warehouseCaseModels.caseType,
      caseModelThumbPath: warehouseCaseModels.thumbPath,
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
      warehouseItemModels.categoryId,
      itemCategory.name,
      itemCategory.color,
      warehouseCaseModels.name,
      warehouseCaseModels.caseType,
      warehouseCaseModels.thumbPath,
      warehouseCaseModels.categoryId,
      caseCategory.name,
      caseCategory.color,
    );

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
      return {
        targetType,
        id: modelId,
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
        ...(availability.get(key) ?? {
          operationalStock: 0,
          reservedByOtherEvents: 0,
          availableForEvent: 0,
          shortage: 0,
        }),
      };
    })
    .filter((item): item is LogisticsCatalogModel => Boolean(item));
}
