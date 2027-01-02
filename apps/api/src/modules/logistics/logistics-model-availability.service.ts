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
  people,
  venues,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouseMaintenanceOrders,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';
import { loadQuantityAvailability } from '../warehouse/warehouse-quantity.service.js';
import type { LogisticsDb } from './logistics-shared.service.js';

export type ModelRef = {
  targetType: LogisticsTargetType;
  modelId: string;
  requestedQuantity: number;
};

export type AvailabilityTarget = ModelRef;

export type WindowModelAvailability = LogisticsAvailabilityFields & {
  modelName: string;
  trackByAsset: boolean;
  unitId: string | null;
  bulkCode: string | null;
  totalPhysicalQuantity: number;
  totalStandaloneQuantity: number;
  totalReservableQuantity: number;
  availableQuantity: number;
  reservedOtherEventsQuantity: number;
  reservedCurrentEventQuantity: number;
  inMaintenanceQuantity: number;
  inCasesQuantity: number;
  hasUnavailability: boolean;
  alreadyInEvent: number;
  availableInWindow: number;
};

export type AvailabilityEventBlock = {
  eventId: string;
  eventNumber: number;
  eventName: string;
  venueName: string | null;
  eventStartAt: Date;
  windowStart: Date;
  windowEnd: Date;
  quantity: number;
  returnedAny: boolean;
  separated: boolean;
  breakdownNote: string;
};

export type AvailabilityMaintenanceRow = {
  orderId: string;
  orderNumber: number;
  orderCode: string;
  status: 'OPEN' | 'IN_PROGRESS';
  maintenanceType: 'INTERNAL' | 'EXTERNAL';
  externalProviderName: string | null;
  expectedReturnDate: string | null;
  quantity: number;
  itemCodes: string[];
};

export type AvailabilityCurrentBlock = {
  quantity: number;
  returnedAny: boolean;
  separated: boolean;
  breakdownNote: string;
};

export type WindowAvailabilitySnapshot = {
  facts: Map<string, WindowModelAvailability>;
  otherBlocks: Map<string, AvailabilityEventBlock[]>;
  currentBlocks: Map<string, AvailabilityCurrentBlock>;
  maintenanceOrders: Map<string, AvailabilityMaintenanceRow[]>;
};

export function availabilityModelKey(
  targetType: LogisticsTargetType,
  modelId: string,
): string {
  return `${targetType}:${modelId}`;
}

const modelKey = availabilityModelKey;

const allocatedRootCountSql = sql<number>`coalesce((select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."status" <> 'CANCELADO' and "la"."parent_allocation_id" is null), 0)::int`;
// Unidades já devolvidas fisicamente (inclusive pela conferência de retorno)
// deixam de reservar estoque para os demais eventos cuja janela logística
// sobrepõe a janela original, liberando disponibilidade imediata na Logística.
const returnedRootCountSql = sql<number>`coalesce((select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."status" = 'DEVOLVIDO' and "la"."parent_allocation_id" is null), 0)::int`;

const bulkCheckedOutQuantitySql = sql<number>`coalesce((select sum("bc"."checked_out_quantity") from "logistics_bulk_checkouts" "bc" where "bc"."demand_id" = "logistics_demands"."id"), 0)::int`;

const bulkReturnedQuantitySql = sql<number>`coalesce((select sum("bc"."checked_in_quantity" + "bc"."damaged_or_missing_quantity") from "logistics_bulk_checkouts" "bc" where "bc"."demand_id" = "logistics_demands"."id"), 0)::int`;

type DemandReservationRow = {
  demandId?: string;
  eventId?: string;
  eventNumber?: number;
  eventName?: string;
  venueName?: string | null;
  eventStartAt?: Date | null;
  windowStart?: Date | null;
  windowEnd?: Date | null;
  targetType: string;
  itemModelId: string | null;
  caseModelId: string | null;
  demandQuantity: number;
  allocatedRootCount: number;
  returnedRootCount: number;
  bulkCheckedOutQuantity: number;
  bulkReturnedQuantity: number;
};

function isQuantityTarget(
  targetType: LogisticsTargetType,
  modelId: string,
  itemModelById: Map<string, { itemKind: string; trackByAsset: boolean }>,
): boolean {
  if (targetType !== 'ITEM_MODEL') return false;
  const model = itemModelById.get(modelId);
  return Boolean(model && model.itemKind === 'EQUIPAMENTO' && !model.trackByAsset);
}

function computeDemandReservation(
  row: DemandReservationRow,
  quantityTarget: boolean,
): {
  netQuantity: number;
  returnedAny: boolean;
  separated: boolean;
} {
  const demandQuantity = Math.max(0, Number(row.demandQuantity ?? 0));
  const allocatedRootCount = Math.max(0, Number(row.allocatedRootCount ?? 0));
  const returnedRootCount = Math.max(0, Number(row.returnedRootCount ?? 0));
  const bulkCheckedOutQuantity = Math.max(
    0,
    Number(row.bulkCheckedOutQuantity ?? 0),
  );
  const bulkReturnedQuantity = Math.max(
    0,
    Number(row.bulkReturnedQuantity ?? 0),
  );

  if (quantityTarget) {
    const base = Math.max(demandQuantity, bulkCheckedOutQuantity);
    return {
      netQuantity: Math.max(0, base - bulkReturnedQuantity),
      returnedAny: bulkReturnedQuantity > 0,
      separated: bulkCheckedOutQuantity > 0,
    };
  }

  const base = Math.max(demandQuantity, allocatedRootCount);
  return {
    netQuantity: Math.max(0, base - returnedRootCount),
    returnedAny: returnedRootCount > 0,
    separated: allocatedRootCount > 0,
  };
}

export function breakdownNoteFor(block: {
  returnedAny: boolean;
  separated: boolean;
}): string {
  if (block.returnedAny) return 'Parcialmente devolvido';
  if (block.separated) return 'Separado / em campo';
  return 'Planejado na lista';
}

export function emptyWindowAvailability(
  modelName: string,
  trackByAsset: boolean,
  unitId: string | null,
  bulkCode: string | null,
): WindowModelAvailability {
  return {
    modelName,
    trackByAsset,
    unitId,
    bulkCode,
    operationalStock: 0,
    reservedByOtherEvents: 0,
    availableForEvent: 0,
    availableToAdd: 0,
    shortage: 0,
    totalPhysicalQuantity: 0,
    totalStandaloneQuantity: 0,
    totalReservableQuantity: 0,
    availableQuantity: 0,
    reservedOtherEventsQuantity: 0,
    reservedCurrentEventQuantity: 0,
    inMaintenanceQuantity: 0,
    inCasesQuantity: 0,
    hasUnavailability: false,
    alreadyInEvent: 0,
    availableInWindow: 0,
  };
}

export async function loadWindowAvailabilitySnapshot(
  executor: LogisticsDb,
  params: {
    eventId: string;
    departure: Date | null;
    ret: Date | null;
    targets: ModelRef[];
    excludeDemandId?: string;
    ignoreCurrentEventDemands?: boolean;
  },
): Promise<WindowAvailabilitySnapshot> {
  const targetMap = new Map<string, AvailabilityTarget>();
  for (const target of params.targets) {
    if (!target.modelId) continue;
    targetMap.set(
      availabilityModelKey(target.targetType, target.modelId),
      target,
    );
  }
  const targets = [...targetMap.values()];
  const facts = new Map<string, WindowModelAvailability>();
  const otherBlocks = new Map<string, AvailabilityEventBlock[]>();
  const currentBlocks = new Map<string, AvailabilityCurrentBlock>();
  const maintenanceOrders = new Map<string, AvailabilityMaintenanceRow[]>();
  if (targets.length === 0) {
    return { facts, otherBlocks, currentBlocks, maintenanceOrders };
  }

  const itemModelIds = [
    ...new Set(
      targets
        .filter((target) => target.targetType === 'ITEM_MODEL')
        .map((target) => target.modelId),
    ),
  ];
  const caseModelIds = [
    ...new Set(
      targets
        .filter((target) => target.targetType === 'CASE_MODEL')
        .map((target) => target.modelId),
    ),
  ];

  const [itemModelRows, caseModelRows] = await Promise.all([
    itemModelIds.length > 0
      ? executor
          .select({
            id: warehouseItemModels.id,
            name: warehouseItemModels.name,
            itemKind: warehouseItemModels.itemKind,
            trackByAsset: warehouseItemModels.trackByAsset,
            bulkStockQuantity: warehouseItemModels.bulkStockQuantity,
            bulkCode: warehouseItemModels.bulkCode,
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

  const itemModelById = new Map(itemModelRows.map((row) => [row.id, row]));
  const caseModelById = new Map(caseModelRows.map((row) => [row.id, row]));

  const trackedItemModelIds = itemModelRows
    .filter((row) => row.itemKind === 'EQUIPAMENTO' && row.trackByAsset)
    .map((row) => row.id);
  const quantityItemModelIds = itemModelRows
    .filter((row) => row.itemKind === 'EQUIPAMENTO' && !row.trackByAsset)
    .map((row) => row.id);

  const modelConditions = [
    ...(itemModelIds.length > 0
      ? [
          and(
            eq(logisticsDemands.targetType, 'ITEM_MODEL'),
            inArray(logisticsDemands.itemModelId, itemModelIds),
          )!,
        ]
      : []),
    ...(caseModelIds.length > 0
      ? [
          and(
            eq(logisticsDemands.targetType, 'CASE_MODEL'),
            inArray(logisticsDemands.caseModelId, caseModelIds),
          )!,
        ]
      : []),
  ];

  const maintenanceConditions = [
    ...(quantityItemModelIds.length > 0
      ? [
          and(
            eq(warehouseMaintenanceOrders.targetType, 'MODEL_QUANTITY'),
            inArray(
              warehouseMaintenanceOrders.equipmentModelId,
              quantityItemModelIds,
            ),
          )!,
        ]
      : []),
    ...(trackedItemModelIds.length > 0
      ? [
          and(
            eq(warehouseMaintenanceOrders.targetType, 'ASSET'),
            inArray(warehouseAssets.itemModelId, trackedItemModelIds),
          )!,
        ]
      : []),
    ...(caseModelIds.length > 0
      ? [
          and(
            eq(warehouseMaintenanceOrders.targetType, 'CASE'),
            inArray(warehouseCases.caseModelId, caseModelIds),
          )!,
        ]
      : []),
  ];

  const shouldLoadOtherDemands = Boolean(
    params.departure && params.ret && modelConditions.length > 0,
  );
  const shouldLoadCurrentDemands = Boolean(
    !params.ignoreCurrentEventDemands && modelConditions.length > 0,
  );

  const [
    quantityAvailability,
    assetStatsRows,
    caseStatsRows,
    maintenanceRows,
    otherDemandRows,
    currentDemandRows,
  ] = await Promise.all([
    quantityItemModelIds.length > 0
      ? loadQuantityAvailability(executor, quantityItemModelIds)
      : Promise.resolve(
          new Map<
            string,
            Awaited<ReturnType<typeof loadQuantityAvailability>> extends Map<
              string,
              infer V
            >
              ? V
              : never
          >(),
        ),
    trackedItemModelIds.length > 0
      ? executor
          .select({
            modelId: warehouseAssets.itemModelId,
            totalPhysical: sql<number>`count(*) filter (where ${warehouseAssets.status} <> 'BAIXADO')::int`,
            inCases: sql<number>`count(*) filter (where ${warehouseAssets.status} <> 'BAIXADO' and ${warehouseAssets.caseId} is not null)::int`,
            standalone: sql<number>`count(*) filter (where ${warehouseAssets.status} = 'DISPONIVEL' and ${warehouseAssets.caseId} is null and not exists (select 1 from "warehouse_maintenance_orders" "mo" where "mo"."asset_id" = "warehouse_assets"."id" and "mo"."status" in ('OPEN', 'IN_PROGRESS')))::int`,
          })
          .from(warehouseAssets)
          .innerJoin(
            warehouseItemModels,
            eq(warehouseItemModels.id, warehouseAssets.itemModelId),
          )
          .where(
            and(
              inArray(warehouseAssets.itemModelId, trackedItemModelIds),
              sql`${warehouseAssets.warehouseId} is not distinct from ${warehouseItemModels.warehouseId}`,
            ),
          )
          .groupBy(warehouseAssets.itemModelId)
      : Promise.resolve([]),
    caseModelIds.length > 0
      ? executor
          .select({
            modelId: warehouseCases.caseModelId,
            totalPhysical: sql<number>`count(*) filter (where ${warehouseCases.status} <> 'BAIXADO')::int`,
            standalone: sql<number>`count(*) filter (where ${warehouseCases.status} not in ('MANUTENCAO', 'BAIXADO'))::int`,
          })
          .from(warehouseCases)
          .innerJoin(
            warehouseCaseModels,
            eq(warehouseCaseModels.id, warehouseCases.caseModelId),
          )
          .where(
            and(
              inArray(warehouseCases.caseModelId, caseModelIds),
              sql`${warehouseCases.warehouseId} is not distinct from ${warehouseCaseModels.warehouseId}`,
            ),
          )
          .groupBy(warehouseCases.caseModelId)
      : Promise.resolve([]),
    maintenanceConditions.length > 0
      ? executor
          .select({
            orderId: warehouseMaintenanceOrders.id,
            orderNumber: warehouseMaintenanceOrders.orderNumber,
            orderCode: warehouseMaintenanceOrders.orderCode,
            status: warehouseMaintenanceOrders.status,
            maintenanceType: warehouseMaintenanceOrders.maintenanceType,
            expectedReturnDate: warehouseMaintenanceOrders.expectedReturnDate,
            quantity: warehouseMaintenanceOrders.quantity,
            targetType: warehouseMaintenanceOrders.targetType,
            equipmentModelId: warehouseMaintenanceOrders.equipmentModelId,
            itemCode: warehouseMaintenanceOrders.itemCode,
            assetItemModelId: warehouseAssets.itemModelId,
            assetCode: warehouseAssets.assetCode,
            caseModelId: warehouseCases.caseModelId,
            caseCode: warehouseCases.caseCode,
            providerName: people.name,
            providerTradeName: people.tradeName,
            providerLegalName: people.legalName,
            providerIsPf: people.isPf,
            providerIsPj: people.isPj,
          })
          .from(warehouseMaintenanceOrders)
          .leftJoin(
            warehouseAssets,
            eq(warehouseAssets.id, warehouseMaintenanceOrders.assetId),
          )
          .leftJoin(
            warehouseCases,
            eq(warehouseCases.id, warehouseMaintenanceOrders.caseId),
          )
          .leftJoin(
            people,
            eq(people.id, warehouseMaintenanceOrders.externalProviderPersonId),
          )
          .where(
            and(
              inArray(warehouseMaintenanceOrders.status, [
                'OPEN',
                'IN_PROGRESS',
              ]),
              or(...maintenanceConditions)!,
            ),
          )
          .orderBy(asc(warehouseMaintenanceOrders.orderNumber))
      : Promise.resolve([]),
    shouldLoadOtherDemands
      ? executor
          .select({
            demandId: logisticsDemands.id,
            eventId: events.id,
            eventNumber: events.eventNumber,
            eventName: events.name,
            venueName: venues.name,
            eventStartAt: events.eventStartAt,
            windowStart: events.logisticsDepartureAt,
            windowEnd: events.logisticsReturnAt,
            targetType: logisticsDemands.targetType,
            itemModelId: logisticsDemands.itemModelId,
            caseModelId: logisticsDemands.caseModelId,
            demandQuantity: logisticsDemands.quantity,
            allocatedRootCount: allocatedRootCountSql,
            returnedRootCount: returnedRootCountSql,
            bulkCheckedOutQuantity: bulkCheckedOutQuantitySql,
            bulkReturnedQuantity: bulkReturnedQuantitySql,
          })
          .from(logisticsDemands)
          .innerJoin(events, eq(events.id, logisticsDemands.eventId))
          .leftJoin(venues, eq(venues.id, events.venueId))
          .where(
            and(
              ne(logisticsDemands.eventId, params.eventId),
              ne(events.status, 'FINALIZADO'),
              ne(events.status, 'CANCELADO'),
              eventLeadNotLostCondition,
              isNotNull(events.logisticsDepartureAt),
              isNotNull(events.logisticsReturnAt),
              sql`tstzrange(${events.logisticsDepartureAt}, ${events.logisticsReturnAt}, '[)') && tstzrange(${params.departure}::timestamptz, ${params.ret}::timestamptz, '[)')`,
              or(...modelConditions)!,
            ),
          )
      : Promise.resolve([]),
    shouldLoadCurrentDemands
      ? executor
          .select({
            demandId: logisticsDemands.id,
            targetType: logisticsDemands.targetType,
            itemModelId: logisticsDemands.itemModelId,
            caseModelId: logisticsDemands.caseModelId,
            demandQuantity: logisticsDemands.quantity,
            allocatedRootCount: allocatedRootCountSql,
            returnedRootCount: returnedRootCountSql,
            bulkCheckedOutQuantity: bulkCheckedOutQuantitySql,
            bulkReturnedQuantity: bulkReturnedQuantitySql,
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
      : Promise.resolve([]),
  ]);

  const assetStatsByModel = new Map(
    assetStatsRows.map((row) => [row.modelId, row]),
  );
  const caseStatsByModel = new Map(
    caseStatsRows.map((row) => [row.modelId, row]),
  );

  const maintenanceTotalsByKey = new Map<string, number>();
  for (const row of maintenanceRows) {
    let key: string | null = null;
    if (row.targetType === 'MODEL_QUANTITY' && row.equipmentModelId) {
      key = availabilityModelKey('ITEM_MODEL', row.equipmentModelId);
    } else if (row.targetType === 'ASSET' && row.assetItemModelId) {
      key = availabilityModelKey('ITEM_MODEL', row.assetItemModelId);
    } else if (row.targetType === 'CASE' && row.caseModelId) {
      key = availabilityModelKey('CASE_MODEL', row.caseModelId);
    }
    if (!key || !targetMap.has(key)) continue;

    const quantity = Math.max(1, Number(row.quantity ?? 1));
    maintenanceTotalsByKey.set(
      key,
      (maintenanceTotalsByKey.get(key) ?? 0) + quantity,
    );

    const rawItemCodes: Array<string | null | undefined> = [
      ...(row.targetType === 'ASSET'
        ? [row.assetCode]
        : row.targetType === 'CASE'
          ? [row.caseCode]
          : []),
      row.itemCode,
    ];
    const itemCodes = [
      ...new Set(
        rawItemCodes
          .map((code) => code?.trim())
          .filter((code): code is string => Boolean(code)),
      ),
    ];
    const isExternal = row.maintenanceType === 'EXTERNAL';
    const externalProviderName = isExternal
      ? row.providerIsPj
        ? (row.providerTradeName ??
          row.providerLegalName ??
          row.providerName ??
          null)
        : (row.providerName ??
          row.providerTradeName ??
          row.providerLegalName ??
          null)
      : null;
    const list = maintenanceOrders.get(key) ?? [];
    list.push({
      orderId: row.orderId,
      orderNumber: Number(row.orderNumber),
      orderCode: row.orderCode,
      status: row.status as 'OPEN' | 'IN_PROGRESS',
      maintenanceType: row.maintenanceType as 'INTERNAL' | 'EXTERNAL',
      externalProviderName,
      expectedReturnDate: row.expectedReturnDate ?? null,
      quantity,
      itemCodes,
    });
    maintenanceOrders.set(key, list);
  }

  const groupedBlocks = new Map<
    string,
    Map<
      string,
      {
        eventId: string;
        eventNumber: number;
        eventName: string;
        venueName: string | null;
        eventStartAt: Date;
        windowStart: Date;
        windowEnd: Date;
        quantity: number;
        returnedAny: boolean;
        separated: boolean;
      }
    >
  >();
  for (const row of otherDemandRows) {
    if (!row.windowStart || !row.windowEnd) continue;
    const targetType = row.targetType as LogisticsTargetType;
    const modelId = row.itemModelId ?? row.caseModelId;
    if (!modelId) continue;
    const key = availabilityModelKey(targetType, modelId);
    if (!targetMap.has(key)) continue;
    const reservation = computeDemandReservation(
      row,
      isQuantityTarget(targetType, modelId, itemModelById),
    );
    if (reservation.netQuantity <= 0) continue;

    const eventMap = groupedBlocks.get(key) ?? new Map();
    const existing = eventMap.get(row.eventId!);
    if (existing) {
      existing.quantity += reservation.netQuantity;
      existing.returnedAny = existing.returnedAny || reservation.returnedAny;
      existing.separated = existing.separated || reservation.separated;
    } else {
      eventMap.set(row.eventId!, {
        eventId: row.eventId!,
        eventNumber: Number(row.eventNumber ?? 0),
        eventName: row.eventName ?? 'Evento',
        venueName: row.venueName ?? null,
        eventStartAt: row.eventStartAt ?? row.windowStart,
        windowStart: row.windowStart,
        windowEnd: row.windowEnd,
        quantity: reservation.netQuantity,
        returnedAny: reservation.returnedAny,
        separated: reservation.separated,
      });
    }
    groupedBlocks.set(key, eventMap);
  }

  const reservedOtherByKey = new Map<string, number>();
  for (const [key, eventMap] of groupedBlocks.entries()) {
    const blocks: AvailabilityEventBlock[] = [...eventMap.values()]
      .sort(
        (left, right) =>
          left.eventStartAt.getTime() - right.eventStartAt.getTime() ||
          left.eventNumber - right.eventNumber,
      )
      .map((block) => ({
        ...block,
        breakdownNote: breakdownNoteFor(block),
      }));
    otherBlocks.set(key, blocks);
    reservedOtherByKey.set(
      key,
      blocks.reduce((total, block) => total + block.quantity, 0),
    );
  }

  const currentAggregated = new Map<
    string,
    { quantity: number; returnedAny: boolean; separated: boolean }
  >();
  for (const row of currentDemandRows) {
    const targetType = row.targetType as LogisticsTargetType;
    const modelId = row.itemModelId ?? row.caseModelId;
    if (!modelId) continue;
    const key = availabilityModelKey(targetType, modelId);
    if (!targetMap.has(key)) continue;
    const reservation = computeDemandReservation(
      row,
      isQuantityTarget(targetType, modelId, itemModelById),
    );
    if (reservation.netQuantity <= 0) continue;
    const existing = currentAggregated.get(key);
    if (existing) {
      existing.quantity += reservation.netQuantity;
      existing.returnedAny = existing.returnedAny || reservation.returnedAny;
      existing.separated = existing.separated || reservation.separated;
    } else {
      currentAggregated.set(key, {
        quantity: reservation.netQuantity,
        returnedAny: reservation.returnedAny,
        separated: reservation.separated,
      });
    }
  }
  for (const [key, block] of currentAggregated.entries()) {
    currentBlocks.set(key, {
      ...block,
      breakdownNote: breakdownNoteFor(block),
    });
  }

  for (const [key, target] of targetMap.entries()) {
    const itemRow = itemModelById.get(target.modelId);
    const caseRow = caseModelById.get(target.modelId);
    const isItemTarget = target.targetType === 'ITEM_MODEL';
    const trackByAsset = isItemTarget
      ? (itemRow?.trackByAsset ?? true)
      : true;
    const modelName =
      (isItemTarget ? itemRow?.name : caseRow?.name) ?? 'Equipamento';
    const unitId = isItemTarget
      ? (itemRow?.warehouseId ?? null)
      : (caseRow?.warehouseId ?? null);
    const bulkCode = isItemTarget ? (itemRow?.bulkCode ?? null) : null;

    let totalPhysicalQuantity = 0;
    let totalStandaloneQuantity = 0;
    let inCasesQuantity = 0;
    let inMaintenanceQuantity = maintenanceTotalsByKey.get(key) ?? 0;

    if (isItemTarget && itemRow?.itemKind === 'EQUIPAMENTO') {
      if (trackByAsset) {
        const stats = assetStatsByModel.get(target.modelId);
        totalPhysicalQuantity = Number(stats?.totalPhysical ?? 0);
        inCasesQuantity = Number(stats?.inCases ?? 0);
        totalStandaloneQuantity = Number(stats?.standalone ?? 0);
      } else {
        const quantityAvail = quantityAvailability.get(target.modelId);
        totalPhysicalQuantity = Number(
          quantityAvail?.stockQuantity ?? itemRow.bulkStockQuantity ?? 0,
        );
        inCasesQuantity = Number(quantityAvail?.inCasesQuantity ?? 0);
        inMaintenanceQuantity = Number(
          quantityAvail?.activeMaintenanceQuantity ?? inMaintenanceQuantity,
        );
        totalStandaloneQuantity = Math.max(
          0,
          totalPhysicalQuantity - inCasesQuantity - inMaintenanceQuantity,
        );
      }
    } else if (!isItemTarget) {
      const stats = caseStatsByModel.get(target.modelId);
      totalPhysicalQuantity = Number(stats?.totalPhysical ?? 0);
      totalStandaloneQuantity = Number(stats?.standalone ?? 0);
      inCasesQuantity = 0;
    } else {
      totalStandaloneQuantity = 0;
    }

    const reservedOtherEventsQuantity =
      reservedOtherByKey.get(key) ?? 0;
    const reservedCurrentEventQuantity =
      currentBlocks.get(key)?.quantity ?? 0;
    const availableForEvent = Math.max(
      0,
      totalStandaloneQuantity - reservedOtherEventsQuantity,
    );
    const availableQuantity = Math.max(
      0,
      totalStandaloneQuantity -
        reservedOtherEventsQuantity -
        reservedCurrentEventQuantity,
    );
    const totalRequested = params.ignoreCurrentEventDemands
      ? target.requestedQuantity
      : Math.max(target.requestedQuantity, reservedCurrentEventQuantity);
    const shortage = Math.max(0, totalRequested - availableForEvent);
    const hasUnavailability =
      reservedOtherEventsQuantity > 0 ||
      reservedCurrentEventQuantity > 0 ||
      inMaintenanceQuantity > 0 ||
      inCasesQuantity > 0 ||
      availableQuantity < totalPhysicalQuantity;

    facts.set(key, {
      modelName,
      trackByAsset,
      unitId,
      bulkCode,
      operationalStock: totalStandaloneQuantity,
      reservedByOtherEvents: reservedOtherEventsQuantity,
      availableForEvent,
      availableToAdd: availableQuantity,
      shortage,
      totalPhysicalQuantity,
      totalStandaloneQuantity,
      totalReservableQuantity: totalStandaloneQuantity,
      availableQuantity,
      reservedOtherEventsQuantity,
      reservedCurrentEventQuantity,
      inMaintenanceQuantity,
      inCasesQuantity,
      hasUnavailability,
      alreadyInEvent: reservedCurrentEventQuantity,
      availableInWindow: availableForEvent,
    });
  }

  return { facts, otherBlocks, currentBlocks, maintenanceOrders };
}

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
  if (params.models.length === 0) return new Map();
  const snapshot = await loadWindowAvailabilitySnapshot(executor, {
    eventId: params.eventId,
    departure: params.departure,
    ret: params.ret,
    targets: params.models,
    excludeDemandId: params.excludeDemandId,
    ignoreCurrentEventDemands: params.ignoreCurrentEventDemands,
  });
  return snapshot.facts;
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

function availabilityToCatalogFields(
  avail: WindowModelAvailability | undefined,
): Pick<
  LogisticsCatalogModel,
  | 'operationalStock'
  | 'reservedByOtherEvents'
  | 'availableForEvent'
  | 'availableToAdd'
  | 'shortage'
  | 'availableQuantity'
  | 'totalStandaloneQuantity'
  | 'totalReservableQuantity'
  | 'totalPhysicalQuantity'
  | 'reservedOtherEventsQuantity'
  | 'reservedCurrentEventQuantity'
  | 'inMaintenanceQuantity'
  | 'inCasesQuantity'
  | 'hasUnavailability'
> {
  return {
    operationalStock: avail?.operationalStock ?? 0,
    reservedByOtherEvents: avail?.reservedByOtherEvents ?? 0,
    availableForEvent: avail?.availableForEvent ?? 0,
    availableToAdd: avail?.availableToAdd ?? 0,
    shortage: avail?.shortage ?? 0,
    availableQuantity: avail?.availableQuantity ?? 0,
    totalStandaloneQuantity: avail?.totalStandaloneQuantity ?? 0,
    totalReservableQuantity:
      avail?.totalReservableQuantity ?? avail?.totalStandaloneQuantity ?? 0,
    totalPhysicalQuantity: avail?.totalPhysicalQuantity ?? 0,
    reservedOtherEventsQuantity: avail?.reservedOtherEventsQuantity ?? 0,
    reservedCurrentEventQuantity:
      avail?.reservedCurrentEventQuantity ?? 0,
    inMaintenanceQuantity: avail?.inMaintenanceQuantity ?? 0,
    inCasesQuantity: avail?.inCasesQuantity ?? 0,
    hasUnavailability: avail?.hasUnavailability ?? false,
  };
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
        bulkCode: warehouseItemModels.bulkCode,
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
        bulkCode: row.bulkCode ?? null,
        requestedQuantity:
          requested.get(modelKey('ITEM_MODEL', row.id)) ?? 0,
        ...availabilityToCatalogFields(avail),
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
      bulkCode: null,
      requestedQuantity:
        requested.get(modelKey('CASE_MODEL', row.id)) ?? 0,
      ...availabilityToCatalogFields(avail),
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
      itemModelBulkCode: warehouseItemModels.bulkCode,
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
      warehouseItemModels.bulkCode,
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
        bulkCode:
          targetType === 'ITEM_MODEL' ? (row.itemModelBulkCode ?? null) : null,
        requestedQuantity: Number(row.quantity),
        ...availabilityToCatalogFields(avail),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}
