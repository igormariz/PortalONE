import {
  buildEventLifecycleFields,
  formatEventCode,
  type LogisticsAvailabilityBreakdownCaseLink,
  type LogisticsAvailabilityBreakdownCurrentEvent,
  type LogisticsAvailabilityBreakdownEvent,
  type LogisticsAvailabilityBreakdownItem,
  type LogisticsAvailabilityBreakdownMaintenanceOrder,
  type LogisticsAvailabilityBreakdownQuery,
  type LogisticsAvailabilityBreakdownResponse,
  type LogisticsAvailabilityBreakdownSingle,
  type LogisticsAvailabilityBreakdownSummary,
  type LogisticsKitAvailabilityBreakdown,
  type LogisticsKitAvailabilityBreakdownComponent,
  type LogisticsTargetType,
  type WarehouseStatus,
} from '@portalone/shared';
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  events,
  logisticsAllocations,
  warehouseAssets,
  warehouseBundleItems,
  warehouseBundles,
  warehouseCaseModels,
  warehouseCases,
  warehouseCaseQuantityItems,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';
import { loadEventLifecycles } from '../events/event-lifecycle.service.js';
import {
  mediaPhotoUrl,
} from '../warehouse/warehouse-quantity.service.js';
import type { LogisticsDb } from './logistics-shared.service.js';
import {
  availabilityModelKey,
  emptyWindowAvailability,
  loadWindowAvailabilitySnapshot,
  type AvailabilityMaintenanceRow,
  type WindowAvailabilitySnapshot,
  type WindowModelAvailability,
} from './logistics-model-availability.service.js';

type ModelMetadata = {
  targetType: 'ITEM_MODEL' | 'CASE_MODEL';
  targetId: string;
  name: string;
  photoUrl: string | null;
  categoryName: string | null;
  unitId: string | null;
  unitName: string | null;
  trackByAsset: boolean;
  bulkCode: string | null;
};

type EventWindowContext = {
  id: string;
  eventNumber: number;
  eventName: string;
  departure: Date;
  ret: Date;
};

function toSummary(
  facts: WindowModelAvailability,
): LogisticsAvailabilityBreakdownSummary {
  return {
    totalPhysicalQuantity: facts.totalPhysicalQuantity,
    totalStandaloneQuantity: facts.totalStandaloneQuantity,
    totalReservableQuantity: facts.totalStandaloneQuantity,
    availableQuantity: facts.availableQuantity,
    reservedOtherEventsQuantity: facts.reservedOtherEventsQuantity,
    reservedCurrentEventQuantity: facts.reservedCurrentEventQuantity,
    inMaintenanceQuantity: facts.inMaintenanceQuantity,
    inCasesQuantity: facts.inCasesQuantity,
  };
}

function toMaintenanceOrder(
  row: AvailabilityMaintenanceRow,
): LogisticsAvailabilityBreakdownMaintenanceOrder {
  return {
    orderId: row.orderId,
    orderCode: row.orderCode,
    status: row.status,
    maintenanceType: row.maintenanceType,
    externalProviderName: row.externalProviderName,
    expectedReturnDate: row.expectedReturnDate,
    quantity: row.quantity,
    itemCodes: row.itemCodes,
  };
}

function sortMaintenanceOrders(
  rows: AvailabilityMaintenanceRow[],
): AvailabilityMaintenanceRow[] {
  return [...rows].sort(
    (left, right) =>
      left.orderNumber - right.orderNumber ||
      left.orderCode.localeCompare(right.orderCode, 'pt-BR'),
  );
}

function toBreakdownItem(metadata: ModelMetadata): LogisticsAvailabilityBreakdownItem {
  return {
    targetType: metadata.targetType,
    targetId: metadata.targetId,
    name: metadata.name,
    photoUrl: metadata.photoUrl,
    categoryName: metadata.categoryName,
    unitId: metadata.unitId,
    unitName: metadata.unitName,
    trackByAsset: metadata.trackByAsset,
    bulkCode: metadata.bulkCode,
  };
}

async function loadEventContext(
  executor: LogisticsDb,
  eventId: string,
): Promise<{
  id: string;
  eventNumber: number;
  eventName: string;
  departure: Date | null;
  ret: Date | null;
}> {
  const [eventRow] = await executor
    .select({
      id: events.id,
      eventNumber: events.eventNumber,
      eventName: events.name,
      departure: events.logisticsDepartureAt,
      ret: events.logisticsReturnAt,
    })
    .from(events)
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1);
  if (!eventRow) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }
  return eventRow;
}

async function loadCurrentEventContext(
  executor: LogisticsDb,
  eventId: string,
): Promise<EventWindowContext> {
  const eventRow = await loadEventContext(executor, eventId);
  if (!eventRow.departure || !eventRow.ret) {
    throw new HttpError(
      409,
      'LOGISTICS_WINDOW_REQUIRED',
      'Defina a janela logística (saída e retorno do armazém) antes de consultar a disponibilidade.',
    );
  }
  return {
    id: eventRow.id,
    eventNumber: eventRow.eventNumber,
    eventName: eventRow.eventName,
    departure: eventRow.departure,
    ret: eventRow.ret,
  };
}

async function loadModelMetadataMap(
  executor: LogisticsDb,
  refs: Array<{ targetType: LogisticsTargetType; modelId: string }>,
): Promise<Map<string, ModelMetadata>> {
  const itemIds = [
    ...new Set(
      refs
        .filter((ref) => ref.targetType === 'ITEM_MODEL')
        .map((ref) => ref.modelId),
    ),
  ];
  const caseIds = [
    ...new Set(
      refs
        .filter((ref) => ref.targetType === 'CASE_MODEL')
        .map((ref) => ref.modelId),
    ),
  ];
  const [itemRows, caseRows] = await Promise.all([
    itemIds.length > 0
      ? executor
          .select({
            id: warehouseItemModels.id,
            name: warehouseItemModels.name,
            thumbPath: warehouseItemModels.thumbPath,
            imagePath: warehouseItemModels.imagePath,
            bulkCode: warehouseItemModels.bulkCode,
            trackByAsset: warehouseItemModels.trackByAsset,
            warehouseId: warehouseItemModels.warehouseId,
            categoryName: warehouseCategories.name,
            unitName: warehouses.name,
          })
          .from(warehouseItemModels)
          .leftJoin(
            warehouseCategories,
            eq(warehouseCategories.id, warehouseItemModels.categoryId),
          )
          .leftJoin(
            warehouses,
            eq(warehouses.id, warehouseItemModels.warehouseId),
          )
          .where(inArray(warehouseItemModels.id, itemIds))
      : Promise.resolve([]),
    caseIds.length > 0
      ? executor
          .select({
            id: warehouseCaseModels.id,
            name: warehouseCaseModels.name,
            thumbPath: warehouseCaseModels.thumbPath,
            imagePath: warehouseCaseModels.imagePath,
            warehouseId: warehouseCaseModels.warehouseId,
            categoryName: warehouseCategories.name,
            unitName: warehouses.name,
          })
          .from(warehouseCaseModels)
          .leftJoin(
            warehouseCategories,
            eq(warehouseCategories.id, warehouseCaseModels.categoryId),
          )
          .leftJoin(
            warehouses,
            eq(warehouses.id, warehouseCaseModels.warehouseId),
          )
          .where(inArray(warehouseCaseModels.id, caseIds))
      : Promise.resolve([]),
  ]);

  const result = new Map<string, ModelMetadata>();
  for (const row of itemRows) {
    result.set(availabilityModelKey('ITEM_MODEL', row.id), {
      targetType: 'ITEM_MODEL',
      targetId: row.id,
      name: row.name,
      photoUrl: mediaPhotoUrl(row.thumbPath ?? row.imagePath),
      categoryName: row.categoryName ?? null,
      unitId: row.warehouseId,
      unitName: row.unitName ?? null,
      trackByAsset: row.trackByAsset,
      bulkCode: row.bulkCode ?? null,
    });
  }
  for (const row of caseRows) {
    result.set(availabilityModelKey('CASE_MODEL', row.id), {
      targetType: 'CASE_MODEL',
      targetId: row.id,
      name: row.name,
      photoUrl: mediaPhotoUrl(row.thumbPath ?? row.imagePath),
      categoryName: row.categoryName ?? null,
      unitId: row.warehouseId,
      unitName: row.unitName ?? null,
      trackByAsset: true,
      bulkCode: null,
    });
  }
  return result;
}

async function enrichOtherEventBlocks(
  executor: LogisticsDb,
  snapshot: WindowAvailabilitySnapshot,
  targetKeys: string[],
  metadataByKey: Map<string, ModelMetadata>,
): Promise<Map<string, LogisticsAvailabilityBreakdownEvent[]>> {
  const result = new Map<string, LogisticsAvailabilityBreakdownEvent[]>();
  const allBlocks = targetKeys.flatMap((key) => snapshot.otherBlocks.get(key) ?? []);
  if (allBlocks.length === 0) {
    for (const key of targetKeys) result.set(key, []);
    return result;
  }

  const eventIds = [...new Set(allBlocks.map((block) => block.eventId))];
  const itemModelIds = [
    ...new Set(
      targetKeys
        .filter((key) => key.startsWith('ITEM_MODEL:'))
        .map((key) => key.slice('ITEM_MODEL:'.length)),
    ),
  ];
  const caseModelIds = [
    ...new Set(
      targetKeys
        .filter((key) => key.startsWith('CASE_MODEL:'))
        .map((key) => key.slice('CASE_MODEL:'.length)),
    ),
  ];

  const allocationConditions = [
    ...(itemModelIds.length > 0
      ? [
          and(
            eq(logisticsAllocations.entityType, 'ASSET'),
            inArray(warehouseAssets.itemModelId, itemModelIds),
          )!,
        ]
      : []),
    ...(caseModelIds.length > 0
      ? [
          and(
            eq(logisticsAllocations.entityType, 'CASE'),
            inArray(warehouseCases.caseModelId, caseModelIds),
          )!,
        ]
      : []),
  ];

  const [lifecycles, allocationRows] = await Promise.all([
    loadEventLifecycles(eventIds),
    allocationConditions.length > 0
      ? executor
          .select({
            eventId: logisticsAllocations.eventId,
            assetItemModelId: warehouseAssets.itemModelId,
            assetCode: warehouseAssets.assetCode,
            caseModelId: warehouseCases.caseModelId,
            caseCode: warehouseCases.caseCode,
          })
          .from(logisticsAllocations)
          .leftJoin(
            warehouseAssets,
            eq(warehouseAssets.id, logisticsAllocations.assetId),
          )
          .leftJoin(
            warehouseCases,
            eq(warehouseCases.id, logisticsAllocations.caseId),
          )
          .where(
            and(
              inArray(logisticsAllocations.eventId, eventIds),
              isNull(logisticsAllocations.parentAllocationId),
              inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
              or(...allocationConditions)!,
            ),
          )
      : Promise.resolve([]),
  ]);

  const codesByKeyAndEvent = new Map<string, string[]>();
  for (const row of allocationRows) {
    const entries: Array<{ key: string; code: string | null }> = [];
    if (row.assetItemModelId) {
      entries.push({
        key: availabilityModelKey('ITEM_MODEL', row.assetItemModelId),
        code: row.assetCode,
      });
    }
    if (row.caseModelId) {
      entries.push({
        key: availabilityModelKey('CASE_MODEL', row.caseModelId),
        code: row.caseCode,
      });
    }
    for (const entry of entries) {
      if (!entry.code) continue;
      const composite = `${entry.key}|${row.eventId}`;
      const codes = codesByKeyAndEvent.get(composite) ?? [];
      if (!codes.includes(entry.code)) codes.push(entry.code);
      codesByKeyAndEvent.set(composite, codes);
    }
  }

  for (const key of targetKeys) {
    const metadata = metadataByKey.get(key);
    const blocks = snapshot.otherBlocks.get(key) ?? [];
    result.set(
      key,
      blocks.map((block) => {
        const lifecycle =
          lifecycles.get(block.eventId) ??
          buildEventLifecycleFields({
            lifecycleStatus: 'AWAITING_EQUIPMENT_LIST',
          });
        const codes = [
          ...(codesByKeyAndEvent.get(`${key}|${block.eventId}`) ?? []),
        ];
        if (
          block.separated &&
          metadata?.targetType === 'ITEM_MODEL' &&
          !metadata.trackByAsset &&
          metadata.bulkCode
        ) {
          codes.push(metadata.bulkCode);
        }
        const uniqueCodes = [
          ...new Set(codes.filter((code): code is string => Boolean(code))),
        ].sort((left, right) => left.localeCompare(right, 'pt-BR'));
        return {
          eventId: block.eventId,
          eventCode: formatEventCode(block.eventNumber),
          eventName: block.eventName,
          venueName: block.venueName,
          eventDate: block.eventStartAt.toISOString(),
          windowStart: block.windowStart.toISOString(),
          windowEnd: block.windowEnd.toISOString(),
          lifecycleLabel: lifecycle.lifecycleLabel,
          quantity: block.quantity,
          breakdownNote: block.breakdownNote,
          allocatedItemCodes: uniqueCodes,
        };
      }),
    );
  }
  return result;
}

async function loadCaseLinksForModels(
  executor: LogisticsDb,
  itemModelIds: string[],
): Promise<Map<string, LogisticsAvailabilityBreakdownCaseLink[]>> {
  const result = new Map<string, LogisticsAvailabilityBreakdownCaseLink[]>();
  const uniqueIds = [...new Set(itemModelIds.filter(Boolean))];
  for (const id of uniqueIds) {
    result.set(availabilityModelKey('ITEM_MODEL', id), []);
  }
  if (uniqueIds.length === 0) return result;

  const modelRows = await executor
    .select({
      id: warehouseItemModels.id,
      trackByAsset: warehouseItemModels.trackByAsset,
    })
    .from(warehouseItemModels)
    .where(inArray(warehouseItemModels.id, uniqueIds));
  const trackedIds = modelRows
    .filter((row) => row.trackByAsset)
    .map((row) => row.id);
  const quantityIds = modelRows
    .filter((row) => !row.trackByAsset)
    .map((row) => row.id);

  const [assetRows, quantityRows] = await Promise.all([
    trackedIds.length > 0
      ? executor
          .select({
            itemModelId: warehouseAssets.itemModelId,
            caseId: warehouseCases.id,
            caseModelId: warehouseCaseModels.id,
            caseCode: warehouseCases.caseCode,
            caseName: warehouseCaseModels.name,
            caseStatus: warehouseCases.status,
            assetCode: warehouseAssets.assetCode,
          })
          .from(warehouseAssets)
          .innerJoin(
            warehouseItemModels,
            eq(warehouseItemModels.id, warehouseAssets.itemModelId),
          )
          .innerJoin(
            warehouseCases,
            eq(warehouseCases.id, warehouseAssets.caseId),
          )
          .innerJoin(
            warehouseCaseModels,
            eq(warehouseCaseModels.id, warehouseCases.caseModelId),
          )
          .where(
            and(
              inArray(warehouseAssets.itemModelId, trackedIds),
              sql`${warehouseAssets.status} <> 'BAIXADO'`,
              isNotNull(warehouseAssets.caseId),
              sql`${warehouseCases.status} <> 'BAIXADO'`,
              sql`${warehouseAssets.warehouseId} is not distinct from ${warehouseItemModels.warehouseId}`,
            ),
          )
          .orderBy(asc(warehouseCases.caseCode), asc(warehouseAssets.assetCode))
      : Promise.resolve([]),
    quantityIds.length > 0
      ? executor
          .select({
            itemModelId: warehouseCaseQuantityItems.equipmentModelId,
            caseId: warehouseCases.id,
            caseModelId: warehouseCaseModels.id,
            caseCode: warehouseCases.caseCode,
            caseName: warehouseCaseModels.name,
            caseStatus: warehouseCases.status,
            quantity: warehouseCaseQuantityItems.quantity,
          })
          .from(warehouseCaseQuantityItems)
          .innerJoin(
            warehouseCases,
            eq(warehouseCases.id, warehouseCaseQuantityItems.caseId),
          )
          .innerJoin(
            warehouseCaseModels,
            eq(warehouseCaseModels.id, warehouseCases.caseModelId),
          )
          .where(
            and(
              inArray(warehouseCaseQuantityItems.equipmentModelId, quantityIds),
              sql`${warehouseCases.status} <> 'BAIXADO'`,
            ),
          )
          .orderBy(asc(warehouseCases.caseCode))
      : Promise.resolve([]),
  ]);

  const trackedByModel = new Map<
    string,
    Map<string, LogisticsAvailabilityBreakdownCaseLink>
  >();
  for (const row of assetRows) {
    const key = availabilityModelKey('ITEM_MODEL', row.itemModelId);
    const caseMap = trackedByModel.get(key) ?? new Map();
    const existing = caseMap.get(row.caseId);
    if (existing) {
      existing.quantity += 1;
      existing.assetCodes.push(row.assetCode);
    } else {
      caseMap.set(row.caseId, {
        caseId: row.caseId,
        caseModelId: row.caseModelId,
        caseCode: row.caseCode,
        caseName: row.caseName,
        caseStatus: row.caseStatus as WarehouseStatus,
        quantity: 1,
        assetCodes: [row.assetCode],
      });
    }
    trackedByModel.set(key, caseMap);
  }
  for (const [key, caseMap] of trackedByModel.entries()) {
    const list = [...caseMap.values()]
      .map((entry) => ({
        ...entry,
        assetCodes: [...entry.assetCodes].sort((left, right) =>
          left.localeCompare(right, 'pt-BR'),
        ),
      }))
      .sort((left, right) => left.caseCode.localeCompare(right.caseCode, 'pt-BR'));
    result.set(key, list);
  }

  const quantityByModel = new Map<
    string,
    Map<string, LogisticsAvailabilityBreakdownCaseLink>
  >();
  for (const row of quantityRows) {
    const key = availabilityModelKey('ITEM_MODEL', row.itemModelId);
    const caseMap = quantityByModel.get(key) ?? new Map();
    const existing = caseMap.get(row.caseId);
    if (existing) {
      existing.quantity += Number(row.quantity);
    } else {
      caseMap.set(row.caseId, {
        caseId: row.caseId,
        caseModelId: row.caseModelId,
        caseCode: row.caseCode,
        caseName: row.caseName,
        caseStatus: row.caseStatus as WarehouseStatus,
        quantity: Number(row.quantity),
        assetCodes: [],
      });
    }
    quantityByModel.set(key, caseMap);
  }
  for (const [key, caseMap] of quantityByModel.entries()) {
    const existingList = result.get(key) ?? [];
    const merged = [...existingList];
    for (const entry of caseMap.values()) {
      const sameCase = merged.find((item) => item.caseId === entry.caseId);
      if (sameCase) {
        sameCase.quantity += entry.quantity;
      } else {
        merged.push(entry);
      }
    }
    merged.sort((left, right) => left.caseCode.localeCompare(right.caseCode, 'pt-BR'));
    result.set(key, merged);
  }
  return result;
}

function buildCurrentEventBlock(
  eventCtx: EventWindowContext,
  block:
    | {
        quantity: number;
        returnedAny: boolean;
        separated: boolean;
        breakdownNote: string;
      }
    | undefined,
): LogisticsAvailabilityBreakdownCurrentEvent | null {
  if (!block || block.quantity <= 0) return null;
  return {
    eventId: eventCtx.id,
    eventCode: formatEventCode(eventCtx.eventNumber),
    eventName: eventCtx.eventName,
    quantity: block.quantity,
    breakdownNote: block.breakdownNote,
  };
}

async function buildSingleBreakdown(
  executor: LogisticsDb,
  eventCtx: EventWindowContext,
  targetType: 'ITEM_MODEL' | 'CASE_MODEL',
  targetId: string,
): Promise<LogisticsAvailabilityBreakdownSingle> {
  const key = availabilityModelKey(targetType, targetId);
  const metadataByKey = await loadModelMetadataMap(executor, [
    { targetType, modelId: targetId },
  ]);
  const metadata = metadataByKey.get(key);
  if (!metadata) {
    throw new HttpError(
      404,
      'LOGISTICS_MODEL_NOT_FOUND',
      targetType === 'ITEM_MODEL'
        ? 'Modelo de equipamento não encontrado.'
        : 'Modelo de case não encontrado.',
    );
  }

  const snapshot = await loadWindowAvailabilitySnapshot(executor, {
    eventId: eventCtx.id,
    departure: eventCtx.departure,
    ret: eventCtx.ret,
    targets: [{ targetType, modelId: targetId, requestedQuantity: 0 }],
  });
  const facts =
    snapshot.facts.get(key) ??
    emptyWindowAvailability(
      metadata.name,
      metadata.trackByAsset,
      metadata.unitId,
      metadata.bulkCode,
    );
  const [otherEventsByKey, caseLinksByKey] = await Promise.all([
    enrichOtherEventBlocks(executor, snapshot, [key], metadataByKey),
    targetType === 'ITEM_MODEL'
      ? loadCaseLinksForModels(executor, [targetId])
      : Promise.resolve(
          new Map<string, LogisticsAvailabilityBreakdownCaseLink[]>(),
        ),
  ]);
  const maintenanceOrders = sortMaintenanceOrders(
    snapshot.maintenanceOrders.get(key) ?? [],
  ).map(toMaintenanceOrder);

  return {
    targetType,
    targetId,
    item: toBreakdownItem(metadata),
    eventWindow: {
      start: eventCtx.departure.toISOString(),
      end: eventCtx.ret.toISOString(),
    },
    summary: toSummary(facts),
    otherEvents: otherEventsByKey.get(key) ?? [],
    currentEvent: buildCurrentEventBlock(
      eventCtx,
      snapshot.currentBlocks.get(key),
    ),
    maintenanceOrders,
    caseLinks:
      targetType === 'ITEM_MODEL'
        ? (caseLinksByKey.get(key) ?? [])
        : [],
  };
}

async function buildKitBreakdown(
  executor: LogisticsDb,
  eventCtx: EventWindowContext,
  kitId: string,
): Promise<LogisticsKitAvailabilityBreakdown> {
  const [[kitRow], itemRows] = await Promise.all([
    executor
      .select({
        id: warehouseBundles.id,
        name: warehouseBundles.name,
        warehouseId: warehouseBundles.warehouseId,
        unitName: warehouses.name,
      })
      .from(warehouseBundles)
      .leftJoin(warehouses, eq(warehouses.id, warehouseBundles.warehouseId))
      .where(eq(warehouseBundles.id, kitId))
      .limit(1),
    executor
      .select({
        itemModelId: warehouseBundleItems.itemModelId,
        caseModelId: warehouseBundleItems.caseModelId,
        quantity: warehouseBundleItems.quantity,
      })
      .from(warehouseBundleItems)
      .where(eq(warehouseBundleItems.bundleId, kitId))
      .orderBy(asc(warehouseBundleItems.id)),
  ]);
  if (!kitRow) {
    throw new HttpError(
      404,
      'LOGISTICS_KIT_NOT_FOUND',
      'Kit de equipamentos não encontrado.',
    );
  }

  const componentDefs = new Map<
    string,
    {
      targetType: 'ITEM_MODEL' | 'CASE_MODEL';
      modelId: string;
      requiredPerKit: number;
    }
  >();
  for (const item of itemRows) {
    const targetType: 'ITEM_MODEL' | 'CASE_MODEL' = item.itemModelId
      ? 'ITEM_MODEL'
      : 'CASE_MODEL';
    const modelId = item.itemModelId ?? item.caseModelId;
    if (!modelId) continue;
    const key = availabilityModelKey(targetType, modelId);
    const existing = componentDefs.get(key);
    if (existing) {
      existing.requiredPerKit += Number(item.quantity);
    } else {
      componentDefs.set(key, {
        targetType,
        modelId,
        requiredPerKit: Number(item.quantity),
      });
    }
  }
  const componentsDefs = [...componentDefs.values()];
  if (componentsDefs.length === 0) {
    return {
      targetType: 'KIT',
      targetId: kitId,
      kitId: kitRow.id,
      kitName: kitRow.name,
      unitId: kitRow.warehouseId,
      unitName: kitRow.unitName ?? null,
      maxAvailableKits: 0,
      eventWindow: {
        start: eventCtx.departure.toISOString(),
        end: eventCtx.ret.toISOString(),
      },
      components: [],
    };
  }

  const refs = componentsDefs.map((component) => ({
    targetType: component.targetType,
    modelId: component.modelId,
  }));
  const metadataByKey = await loadModelMetadataMap(executor, refs);
  for (const component of componentsDefs) {
    const key = availabilityModelKey(component.targetType, component.modelId);
    if (!metadataByKey.has(key)) {
      throw new HttpError(
        404,
        'LOGISTICS_KIT_COMPONENT_NOT_FOUND',
        'Um componente do Kit de equipamentos não foi encontrado.',
      );
    }
  }

  const snapshot = await loadWindowAvailabilitySnapshot(executor, {
    eventId: eventCtx.id,
    departure: eventCtx.departure,
    ret: eventCtx.ret,
    targets: componentsDefs.map((component) => ({
      targetType: component.targetType,
      modelId: component.modelId,
      requestedQuantity: 0,
    })),
  });

  const keys = componentsDefs.map((component) =>
    availabilityModelKey(component.targetType, component.modelId),
  );
  const [otherEventsByKey, caseLinksByKey] = await Promise.all([
    enrichOtherEventBlocks(executor, snapshot, keys, metadataByKey),
    loadCaseLinksForModels(
      executor,
      componentsDefs
        .filter((component) => component.targetType === 'ITEM_MODEL')
        .map((component) => component.modelId),
    ),
  ]);

  let maxAvailableKits: number | null = null;
  const components: LogisticsKitAvailabilityBreakdownComponent[] = [];
  for (const component of componentsDefs) {
    const key = availabilityModelKey(
      component.targetType,
      component.modelId,
    );
    const metadata = metadataByKey.get(key)!;
    const facts =
      snapshot.facts.get(key) ??
      emptyWindowAvailability(
        metadata.name,
        metadata.trackByAsset,
        metadata.unitId,
        metadata.bulkCode,
      );
    const maxKitsFromComponent = Math.floor(
      Math.max(0, facts.availableQuantity) / component.requiredPerKit,
    );
    maxAvailableKits =
      maxAvailableKits === null
        ? maxKitsFromComponent
        : Math.min(maxAvailableKits, maxKitsFromComponent);

    if (!facts.hasUnavailability) continue;
    const maintenanceOrders = sortMaintenanceOrders(
      snapshot.maintenanceOrders.get(key) ?? [],
    ).map(toMaintenanceOrder);
    components.push({
      ...toBreakdownItem(metadata),
      requiredPerKit: component.requiredPerKit,
      maxKitsFromComponent,
      summary: toSummary(facts),
      otherEvents: otherEventsByKey.get(key) ?? [],
      currentEvent: buildCurrentEventBlock(
        eventCtx,
        snapshot.currentBlocks.get(key),
      ),
      maintenanceOrders,
      caseLinks:
        component.targetType === 'ITEM_MODEL'
          ? (caseLinksByKey.get(key) ?? [])
          : [],
    });
  }

  return {
    targetType: 'KIT',
    targetId: kitId,
    kitId: kitRow.id,
    kitName: kitRow.name,
    unitId: kitRow.warehouseId,
    unitName: kitRow.unitName ?? null,
    maxAvailableKits: maxAvailableKits ?? 0,
    eventWindow: {
      start: eventCtx.departure.toISOString(),
      end: eventCtx.ret.toISOString(),
    },
    components,
  };
}

export async function getLogisticsAvailabilityBreakdown(
  eventId: string,
  query: LogisticsAvailabilityBreakdownQuery,
): Promise<LogisticsAvailabilityBreakdownResponse> {
  const eventCtx = await loadCurrentEventContext(db, eventId);
  if (query.targetType === 'KIT') {
    return buildKitBreakdown(db, eventCtx, query.targetId);
  }
  return buildSingleBreakdown(db, eventCtx, query.targetType, query.targetId);
}
