import type {
  LogisticsAllocation,
  WarehouseScanOption,
  WarehouseScanOptionsQuery,
  WarehouseScanOptionsResponse,
  WarehouseScanRequest,
  WarehouseScanResponse,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  desc,
  type AnyColumn,
  eq,
  ilike,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  cities,
  logisticsAllocations,
  logisticsDemands,
  states,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { normalizeCodeSearch, normalizeWarehouseCode } from '@portalone/shared';
import { HttpError } from '../../lib/http-error.js';
import { warehouseCodeSearchSql } from '../../lib/code-search.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import { broadcastEventLifecycleUpdate } from '../events/event-lifecycle-realtime.service.js';
import {
  findOverlappingAllocations,
  loadEventForLogistics,
  lockEventForLogistics,
  type LogisticsActor,
  type LogisticsDb,
} from '../logistics/logistics-shared.service.js';
import {
  checkinAllocationInTransaction,
  checkoutAllocationInTransaction,
  createLogisticsAllocationInTransaction,
} from '../logistics/logistics-allocations.service.js';
import { assertWarehouseCanSeparateEvent } from '../logistics/event-equipment-lists.service.js';
import { warehouseReferenceFromRow } from '../warehouses/warehouses.service.js';

type AllocationRow = typeof logisticsAllocations.$inferSelect;

type ScanEntity =
  | {
      entityType: 'ASSET';
      asset: typeof warehouseAssets.$inferSelect;
      code: string;
      modelId: string;
      modelName: string;
      categoryName: string | null;
      thumbPath: string | null;
      integrityStatus: null;
      linkedAssetCount: null;
      trackByAsset: boolean;
    }
  | {
      entityType: 'CASE';
      caseRow: typeof warehouseCases.$inferSelect;
      code: string;
      modelId: string;
      modelName: string;
      categoryName: string | null;
      thumbPath: string | null;
      integrityStatus: string;
      linkedAssetCount: number;
      trackByAsset: true;
    };

export function normalizeScanCode(value: string): string {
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
      // Keep the raw value and try the generic code extraction below.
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

async function loadAsset(
  executor: LogisticsDb,
  input: WarehouseScanRequest,
  lock = false,
): Promise<typeof warehouseAssets.$inferSelect | null> {
  const condition = input.assetId
    ? eq(warehouseAssets.id, input.assetId)
    : input.code
      ? eq(warehouseAssets.assetCode, normalizeScanCode(input.code))
      : null;
  if (!condition) return null;

  const base = executor
    .select()
    .from(warehouseAssets)
    .where(condition)
    .limit(1);
  const [asset] = lock ? await base.for('update') : await base;
  return asset ?? null;
}

async function loadCase(
  executor: LogisticsDb,
  input: WarehouseScanRequest,
  lock = false,
): Promise<typeof warehouseCases.$inferSelect | null> {
  const condition = input.caseId
    ? eq(warehouseCases.id, input.caseId)
    : input.code
      ? eq(warehouseCases.caseCode, normalizeScanCode(input.code))
      : null;
  if (!condition) return null;

  const base = executor
    .select()
    .from(warehouseCases)
    .where(condition)
    .limit(1);
  const [caseRow] = lock ? await base.for('update') : await base;
  return caseRow ?? null;
}

function assertScanEntityInWarehouseUnit(
  warehouseId: string | null,
  unitId?: string,
): void {
  if (unitId && warehouseId && warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este item pertence a outra unidade de armazém.',
    );
  }
}

async function resolveScanEntity(
  executor: LogisticsDb,
  input: WarehouseScanRequest,
  unitId?: string,
): Promise<ScanEntity> {
  const asset = await loadAsset(executor, input, true);
  if (asset) {
    assertScanEntityInWarehouseUnit(asset.warehouseId, unitId);
    const [row] = await executor
      .select({
        model: warehouseItemModels,
        categoryName: warehouseCategories.name,
      })
      .from(warehouseItemModels)
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .where(eq(warehouseItemModels.id, asset.itemModelId))
      .limit(1);

    return {
      entityType: 'ASSET',
      asset,
      code: asset.assetCode,
      modelId: asset.itemModelId,
      modelName: row?.model.name ?? 'Equipamento',
      categoryName: row?.categoryName ?? null,
      thumbPath: row?.model.thumbPath ?? null,
      integrityStatus: null,
      linkedAssetCount: null,
      trackByAsset: row?.model.trackByAsset ?? true,
    };
  }

  const caseRow = await loadCase(executor, input, true);
  if (caseRow) {
    assertScanEntityInWarehouseUnit(caseRow.warehouseId, unitId);
    const [row] = await executor
      .select({
        model: warehouseCaseModels,
        categoryName: warehouseCategories.name,
      })
      .from(warehouseCaseModels)
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseCaseModels.categoryId),
      )
      .where(eq(warehouseCaseModels.id, caseRow.caseModelId))
      .limit(1);

    const [linked] = await executor
      .select({ value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.caseId, caseRow.id));

    return {
      entityType: 'CASE',
      caseRow,
      code: caseRow.caseCode,
      modelId: caseRow.caseModelId,
      modelName: row?.model.name ?? 'Case',
      categoryName: row?.categoryName ?? null,
      thumbPath: row?.model.thumbPath ?? null,
      integrityStatus: caseRow.integrityStatus,
      linkedAssetCount: linked?.value ?? 0,
      trackByAsset: true,
    };
  }

  const code = input.code ? normalizeScanCode(input.code) : '';
  throw new HttpError(
    404,
    'WAREHOUSE_CODE_NOT_FOUND',
    `Código '${code || input.assetId || input.caseId || ''}' não encontrado no Armazém.`,
  );
}

async function findRootAllocation(
  executor: LogisticsDb,
  eventId: string,
  entity: ScanEntity,
  lock = false,
): Promise<AllocationRow | null> {
  const base = executor
    .select()
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        entity.entityType === 'ASSET'
          ? eq(logisticsAllocations.assetId, entity.asset.id)
          : eq(logisticsAllocations.caseId, entity.caseRow.id),
        isNull(logisticsAllocations.parentAllocationId),
        ne(logisticsAllocations.status, 'CANCELADO'),
      ),
    )
    .orderBy(desc(logisticsAllocations.createdAt))
    .limit(1);
  const [allocation] = lock ? await base.for('update') : await base;
  return allocation ?? null;
}

async function loadAllocationById(
  executor: LogisticsDb,
  allocationId: string,
): Promise<AllocationRow> {
  const [allocation] = await executor
    .select()
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.id, allocationId))
    .limit(1)
    .for('update');

  if (!allocation) {
    throw new HttpError(
      404,
      'LOGISTICS_ALLOCATION_NOT_FOUND',
      'Alocação de logística não encontrada.',
    );
  }

  return allocation;
}

async function countChildren(
  executor: LogisticsDb,
  allocationId: string,
): Promise<number> {
  const [row] = await executor
    .select({ value: count() })
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.parentAllocationId, allocationId));
  return row?.value ?? 0;
}

async function findOpenDemand(
  executor: LogisticsDb,
  eventId: string,
  entity: ScanEntity,
): Promise<{ id: string }> {
  if (entity.entityType === 'ASSET' && !entity.trackByAsset) {
    throw new HttpError(
      409,
      'SCAN_NOT_IN_EVENT_LIST',
      `${entity.code} (${entity.modelName}) não está na lista enviada pela Logística para este evento.`,
    );
  }

  const rows = await executor
    .select({
      id: logisticsDemands.id,
      quantity: logisticsDemands.quantity,
      allocated: sql<number>`(select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."parent_allocation_id" is null and "la"."status" <> 'CANCELADO')::int`,
    })
    .from(logisticsDemands)
    .where(
      and(
        eq(logisticsDemands.eventId, eventId),
        entity.entityType === 'ASSET'
          ? and(
              eq(logisticsDemands.targetType, 'ITEM_MODEL'),
              eq(logisticsDemands.itemModelId, entity.modelId),
            )
          : and(
              eq(logisticsDemands.targetType, 'CASE_MODEL'),
              eq(logisticsDemands.caseModelId, entity.modelId),
            ),
      ),
    )
    .orderBy(asc(logisticsDemands.createdAt), asc(logisticsDemands.id));

  if (rows.length === 0) {
    throw new HttpError(
      409,
      'SCAN_NOT_IN_EVENT_LIST',
      `${entity.code} (${entity.modelName}) não está na lista enviada pela Logística para este evento.`,
    );
  }

  const open = rows.find((row) => Number(row.allocated) < row.quantity);
  if (!open) {
    throw new HttpError(
      409,
      'SCAN_DEMAND_ALREADY_FULFILLED',
      `A quantidade solicitada de ${entity.modelName} já foi totalmente separada/retirada neste evento.`,
    );
  }

  return { id: open.id };
}

async function scanCheckout(
  tx: LogisticsDb,
  eventId: string,
  input: WarehouseScanRequest,
  actor: LogisticsActor,
  unitId?: string,
): Promise<WarehouseScanResponse> {
  const event = await lockEventForLogistics(tx, eventId);
  await assertWarehouseCanSeparateEvent(tx, eventId, undefined, {
    allowAfterCompleted: true,
  });

  const entity = await resolveScanEntity(tx, input, unitId);

  if (entity.entityType === 'ASSET' && entity.asset.caseId) {
    const [parent] = await tx
      .select({ caseCode: warehouseCases.caseCode })
      .from(warehouseCases)
      .where(eq(warehouseCases.id, entity.asset.caseId))
      .limit(1);
    throw new HttpError(
      409,
      'SCAN_ASSET_INSIDE_CASE',
      `O equipamento ${entity.code} pertence ao case ${parent?.caseCode ?? 'informado'}. Bipe o código do Case para dar saída no case completo.`,
    );
  }

  const existing = await findRootAllocation(tx, eventId, entity, true);
  let allocation: AllocationRow;
  let action: WarehouseScanResponse['action'];

  if (existing) {
    if (existing.status === 'RETIRADO') {
      throw new HttpError(
        409,
        'ALREADY_CHECKED_OUT',
        `${entity.code} já teve saída registrada neste evento.`,
      );
    }
    if (existing.status !== 'ALOCADO') {
      throw new HttpError(
        409,
        'ALREADY_CHECKED_OUT',
        `${entity.code} já teve saída e retorno registrados neste evento.`,
      );
    }
    await checkoutAllocationInTransaction(tx, event, existing, actor);
    allocation = existing;
    action = 'CHECKED_OUT';
  } else {
    const demand = await findOpenDemand(tx, eventId, entity);
    const allocationId = await createLogisticsAllocationInTransaction(
      tx,
      demand.id,
      entity.entityType === 'ASSET'
        ? { assetId: entity.asset.id, caseId: null, allowIncomplete: false }
        : {
            assetId: null,
            caseId: entity.caseRow.id,
            allowIncomplete: input.allowIncomplete,
          },
      actor,
    );
    allocation = await loadAllocationById(tx, allocationId);
    await checkoutAllocationInTransaction(tx, event, allocation, actor);
    action = 'ALLOCATED_AND_CHECKED_OUT';
  }

  const childrenCount =
    entity.entityType === 'CASE'
      ? await countChildren(tx, allocation.id)
      : 0;

  return {
    action,
    entityType: entity.entityType,
    code: entity.code,
    modelName: entity.modelName,
    allocationId: allocation.id,
    childrenCount,
    message:
      action === 'CHECKED_OUT'
        ? `${entity.code} saiu do Armazém.`
        : `${entity.code} foi alocado e saiu do Armazém.`,
  };
}

async function scanCheckin(
  tx: LogisticsDb,
  eventId: string,
  input: WarehouseScanRequest,
  actor: LogisticsActor,
  unitId?: string,
): Promise<WarehouseScanResponse> {
  await lockEventForLogistics(tx, eventId);
  await assertWarehouseCanSeparateEvent(tx, eventId, undefined, {
    allowAfterCompleted: true,
  });

  const entity = await resolveScanEntity(tx, input, unitId);

  if (entity.entityType === 'ASSET' && entity.asset.caseId) {
    const [parent] = await tx
      .select({ caseCode: warehouseCases.caseCode })
      .from(warehouseCases)
      .where(eq(warehouseCases.id, entity.asset.caseId))
      .limit(1);
    throw new HttpError(
      409,
      'SCAN_CHILD_OF_CASE',
      `O equipamento ${entity.code} pertence ao case ${parent?.caseCode ?? 'informado'}. Bipe o código do Case para conferir o case completo.`,
    );
  }

  const allocation = await findRootAllocation(tx, eventId, entity, true);
  if (!allocation) {
    throw new HttpError(
      409,
      'SCAN_NOT_IN_EVENT_LIST',
      `${entity.code} (${entity.modelName}) não está na lista deste evento.`,
    );
  }

  if (allocation.status === 'DEVOLVIDO' || allocation.status === 'AVARIADO') {
    throw new HttpError(
      409,
      'ALREADY_CHECKED_IN',
      `${entity.code} já teve o retorno registrado neste evento.`,
    );
  }

  if (allocation.status === 'ALOCADO') {
    throw new HttpError(
      409,
      'SCAN_NOT_CHECKED_OUT',
      `${entity.code} ainda não teve saída registrada neste evento.`,
    );
  }

  if (allocation.status !== 'RETIRADO') {
    throw new HttpError(
      409,
      'SCAN_NOT_IN_EVENT_LIST',
      `${entity.code} não possui saída ativa neste evento.`,
    );
  }

  await checkinAllocationInTransaction(
    tx,
    eventId,
    allocation,
    { damagedChildren: [] },
    actor,
  );

  const childrenCount =
    entity.entityType === 'CASE'
      ? await countChildren(tx, allocation.id)
      : 0;

  return {
    action: 'CHECKED_IN',
    entityType: entity.entityType,
    code: entity.code,
    modelName: entity.modelName,
    allocationId: allocation.id,
    childrenCount,
    message: `${entity.code} retornou ao Armazém.`,
  };
}

export async function scanWarehouseEvent(
  eventId: string,
  input: WarehouseScanRequest,
  actor: LogisticsActor,
  unitId?: string,
): Promise<WarehouseScanResponse> {
  const response = await db.transaction(async (tx) => {
    if (input.mode === 'CHECKOUT') {
      return scanCheckout(tx, eventId, input, actor, unitId);
    }
    return scanCheckin(tx, eventId, input, actor, unitId);
  });
  publishRealtime({
    domain: 'warehouse_inventory',
    action: 'inventory.updated',
    eventId,
    actorUserId: actor.userId,
  });
  publishRealtime({
    domain: 'equipment_lists',
    action: 'list.item_updated',
    eventId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'warehouse.scan',
    eventId,
    entityId: eventId,
    actorUserId: actor.userId,
  });
  return response;
}

function openModelIds(
  rows: Array<{
    modelId: string | null;
    quantity: number;
    allocated: number;
    trackByAsset?: boolean | null;
  }>,
  targetType: 'ITEM_MODEL' | 'CASE_MODEL',
): string[] {
  const totals = new Map<string, { requested: number; allocated: number }>();
  for (const row of rows) {
    if (!row.modelId) continue;
    if (targetType === 'ITEM_MODEL' && row.trackByAsset === false) continue;
    const current = totals.get(row.modelId) ?? { requested: 0, allocated: 0 };
    current.requested += row.quantity;
    current.allocated += Number(row.allocated);
    totals.set(row.modelId, current);
  }
  return [...totals.entries()]
    .filter(([, value]) => value.allocated < value.requested)
    .map(([modelId]) => modelId);
}

async function loadOpenModelIds(
  executor: LogisticsDb,
  eventId: string,
  targetType: 'ITEM_MODEL' | 'CASE_MODEL',
): Promise<string[]> {
  const allocatedSql = sql<number>`(select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."parent_allocation_id" is null and "la"."status" <> 'CANCELADO')::int`;

  if (targetType === 'ITEM_MODEL') {
    const rows = await executor
      .select({
        modelId: logisticsDemands.itemModelId,
        quantity: logisticsDemands.quantity,
        allocated: allocatedSql,
        trackByAsset: warehouseItemModels.trackByAsset,
      })
      .from(logisticsDemands)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, logisticsDemands.itemModelId),
      )
      .where(
        and(
          eq(logisticsDemands.eventId, eventId),
          eq(logisticsDemands.targetType, 'ITEM_MODEL'),
        ),
      );
    return openModelIds(rows, targetType);
  }

  const rows = await executor
    .select({
      modelId: logisticsDemands.caseModelId,
      quantity: logisticsDemands.quantity,
      allocated: allocatedSql,
    })
    .from(logisticsDemands)
    .where(
      and(
        eq(logisticsDemands.eventId, eventId),
        eq(logisticsDemands.targetType, 'CASE_MODEL'),
      ),
    );
  return openModelIds(rows, targetType);
}

function textFilter(query: string | undefined, columns: AnyColumn[]) {
  if (!query) return undefined;
  const pattern = `%${query}%`;
  return or(...columns.map((column) => ilike(column, pattern)));
}

function warehouseCodeFilter(query: string | undefined, columns: AnyColumn[]) {
  if (!query) return undefined;
  return or(
    ...columns.map((column) => warehouseCodeSearchSql(query, column)),
  );
}

function compareScanOptions(
  query: string | undefined,
  left: WarehouseScanOption,
  right: WarehouseScanOption,
): number {
  const parsed = normalizeCodeSearch(query);
  if (parsed.warehouseCode) {
    const leftExact = left.code === parsed.warehouseCode ? 0 : 1;
    const rightExact = right.code === parsed.warehouseCode ? 0 : 1;
    if (leftExact !== rightExact) return leftExact - rightExact;
  }
  return left.code.localeCompare(right.code);
}

async function loadCaseLinkedCounts(
  executor: LogisticsDb,
  caseIds: string[],
): Promise<Map<string, number>> {
  if (caseIds.length === 0) return new Map();
  const rows = await executor
    .select({ caseId: warehouseAssets.caseId, value: count() })
    .from(warehouseAssets)
    .where(inArray(warehouseAssets.caseId, caseIds))
    .groupBy(warehouseAssets.caseId);
  return new Map(
    rows
      .filter((row) => row.caseId)
      .map((row) => [row.caseId!, Number(row.value)]),
  );
}

function scanUnitCondition(
  column: typeof warehouseAssets.warehouseId | typeof warehouseCases.warehouseId,
  unitId?: string,
) {
  if (!unitId) return undefined;
  return or(eq(column, unitId), isNull(column));
}

async function checkoutOptions(
  executor: LogisticsDb,
  eventId: string,
  query: WarehouseScanOptionsQuery,
  event: { logisticsDepartureAt: Date | null; logisticsReturnAt: Date | null },
  unitId?: string,
): Promise<WarehouseScanOption[]> {
  const openItemModels = await loadOpenModelIds(executor, eventId, 'ITEM_MODEL');
  const openCaseModels = await loadOpenModelIds(executor, eventId, 'CASE_MODEL');
  const search = textFilter(query.q, [
    warehouseAssets.assetCode,
    warehouseAssets.serialNumber,
    warehouseAssets.locationLabel,
    warehouseItemModels.name,
    warehouseCategories.name,
  ]);
  const caseSearch = textFilter(query.q, [
    warehouseCases.caseCode,
    warehouseCases.nickname,
    warehouseCases.serialNumber,
    warehouseCases.locationLabel,
    warehouseCaseModels.name,
    warehouseCategories.name,
  ]);
  const assetSearch = or(
    search,
    warehouseCodeFilter(query.q, [warehouseAssets.assetCode]),
    warehouseCodeFilter(query.q, [warehouseCases.caseCode]),
  );
  const caseSearchCombined = or(
    caseSearch,
    warehouseCodeFilter(query.q, [warehouseCases.caseCode]),
  );

  const allocatedAssets = await executor
    .select({
      allocation: logisticsAllocations,
      asset: warehouseAssets,
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      warehouse: warehouses,
      cityName: cities.name,
      stateUf: states.uf,
      stateName: states.name,
    })
    .from(logisticsAllocations)
    .innerJoin(
      warehouseAssets,
      eq(warehouseAssets.id, logisticsAllocations.assetId),
    )
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseAssets.itemModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseAssets.warehouseId))
    .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
    .leftJoin(states, eq(states.id, warehouses.addressStateId))
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        eq(logisticsAllocations.status, 'ALOCADO'),
        isNull(logisticsAllocations.parentAllocationId),
        scanUnitCondition(warehouseAssets.warehouseId, unitId),
        assetSearch,
      ),
    )
    .limit(query.limit);

  const allocatedCases = await executor
    .select({
      allocation: logisticsAllocations,
      caseRow: warehouseCases,
      model: warehouseCaseModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      warehouse: warehouses,
      cityName: cities.name,
      stateUf: states.uf,
      stateName: states.name,
    })
    .from(logisticsAllocations)
    .innerJoin(
      warehouseCases,
      eq(warehouseCases.id, logisticsAllocations.caseId),
    )
    .innerJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseCases.caseModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseCaseModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseCases.warehouseId))
    .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
    .leftJoin(states, eq(states.id, warehouses.addressStateId))
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        eq(logisticsAllocations.status, 'ALOCADO'),
        isNull(logisticsAllocations.parentAllocationId),
        scanUnitCondition(warehouseCases.warehouseId, unitId),
        caseSearchCombined,
      ),
    )
    .limit(query.limit);

  const usedRows = await executor
    .select({
      assetId: logisticsAllocations.assetId,
      caseId: logisticsAllocations.caseId,
    })
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        ne(logisticsAllocations.status, 'CANCELADO'),
      ),
    );

  const usedAssetIds = new Set(
    usedRows
      .map((row) => row.assetId)
      .filter((value): value is string => Boolean(value)),
  );
  const usedCaseIds = new Set(
    usedRows
      .map((row) => row.caseId)
      .filter((value): value is string => Boolean(value)),
  );

  const availableAssets =
    openItemModels.length > 0
      ? await executor
          .select({
            asset: warehouseAssets,
            model: warehouseItemModels,
            categoryName: warehouseCategories.name,
            categoryColor: warehouseCategories.color,
            warehouse: warehouses,
            cityName: cities.name,
            stateUf: states.uf,
            stateName: states.name,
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
          .leftJoin(warehouses, eq(warehouses.id, warehouseAssets.warehouseId))
          .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
          .leftJoin(states, eq(states.id, warehouses.addressStateId))
          .where(
            and(
              eq(warehouseAssets.status, 'DISPONIVEL'),
              isNull(warehouseAssets.caseId),
              inArray(warehouseAssets.itemModelId, openItemModels),
              assetSearch,
            ),
          )
          .limit(query.limit * 2)
      : [];

  const availableCases =
    openCaseModels.length > 0
      ? await executor
          .select({
            caseRow: warehouseCases,
            model: warehouseCaseModels,
            categoryName: warehouseCategories.name,
            categoryColor: warehouseCategories.color,
            warehouse: warehouses,
            cityName: cities.name,
            stateUf: states.uf,
            stateName: states.name,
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
          .leftJoin(warehouses, eq(warehouses.id, warehouseCases.warehouseId))
          .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
          .leftJoin(states, eq(states.id, warehouses.addressStateId))
          .where(
            and(
              eq(warehouseCases.status, 'DISPONIVEL'),
              ne(warehouseCases.integrityStatus, 'AVARIADO'),
              inArray(warehouseCases.caseModelId, openCaseModels),
              caseSearchCombined,
            ),
          )
          .limit(query.limit * 2)
      : [];

  let conflictAssetIds = new Set<string>();
  let conflictCaseIds = new Set<string>();
  if (
    event.logisticsDepartureAt &&
    event.logisticsReturnAt &&
    (availableAssets.length > 0 || availableCases.length > 0)
  ) {
    const conflicts = await findOverlappingAllocations(executor, {
      assetIds: availableAssets.map((row) => row.asset.id),
      caseIds: availableCases.map((row) => row.caseRow.id),
      departure: event.logisticsDepartureAt,
      ret: event.logisticsReturnAt,
      excludeEventId: eventId,
    });
    conflictAssetIds = new Set(
      conflicts
        .map((row) => row.assetId)
        .filter((value): value is string => Boolean(value)),
    );
    conflictCaseIds = new Set(
      conflicts
        .map((row) => row.caseId)
        .filter((value): value is string => Boolean(value)),
    );
  }

  const caseIds = [
    ...allocatedCases.map((row) => row.caseRow.id),
    ...availableCases.map((row) => row.caseRow.id),
  ];
  const linkedCounts = await loadCaseLinkedCounts(executor, caseIds);

  const options: WarehouseScanOption[] = [
    ...allocatedAssets.map((row) => ({
      entityType: 'ASSET' as const,
      id: row.asset.id,
      code: row.asset.assetCode,
      modelId: row.model.id,
      modelName: row.model.name,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      thumbPath: row.model.thumbPath,
      nickname: null,
      serialNumber: row.asset.serialNumber,
      locationLabel: row.asset.locationLabel,
      integrityStatus: null,
      linkedAssetCount: null,
      activeItemCount: null,
      expectedItemCount: null,
      warehouse: warehouseReferenceFromRow(row),
      availabilityStatus: 'ALLOCATED' as const,
      allocationId: row.allocation.id,
      allocationStatus: row.allocation.status as LogisticsAllocation['status'],
    })),
    ...allocatedCases.map((row) => ({
      entityType: 'CASE' as const,
      id: row.caseRow.id,
      code: row.caseRow.caseCode,
      modelId: row.model.id,
      modelName: row.model.name,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      thumbPath: row.model.thumbPath,
      nickname: row.caseRow.nickname,
      serialNumber: null,
      locationLabel: row.caseRow.locationLabel,
      integrityStatus:
        row.caseRow.integrityStatus as WarehouseScanOption['integrityStatus'],
      linkedAssetCount: linkedCounts.get(row.caseRow.id) ?? 0,
      activeItemCount: null,
      expectedItemCount: null,
      warehouse: warehouseReferenceFromRow(row),
      availabilityStatus: 'ALLOCATED' as const,
      allocationId: row.allocation.id,
      allocationStatus: row.allocation.status as LogisticsAllocation['status'],
    })),
    ...availableAssets
      .filter(
        (row) =>
          !usedAssetIds.has(row.asset.id) &&
          !conflictAssetIds.has(row.asset.id),
      )
      .map((row) => ({
        entityType: 'ASSET' as const,
        id: row.asset.id,
        code: row.asset.assetCode,
        modelId: row.model.id,
        modelName: row.model.name,
        categoryName: row.categoryName,
        categoryColor: row.categoryColor,
        thumbPath: row.model.thumbPath,
        nickname: null,
        serialNumber: row.asset.serialNumber,
        locationLabel: row.asset.locationLabel,
        integrityStatus: null,
        linkedAssetCount: null,
        activeItemCount: null,
        expectedItemCount: null,
        warehouse: warehouseReferenceFromRow(row),
        availabilityStatus: 'AVAILABLE' as const,
        allocationId: null,
        allocationStatus: null,
      })),
    ...availableCases
      .filter(
        (row) =>
          !usedCaseIds.has(row.caseRow.id) &&
          !conflictCaseIds.has(row.caseRow.id),
      )
      .map((row) => ({
        entityType: 'CASE' as const,
        id: row.caseRow.id,
        code: row.caseRow.caseCode,
        modelId: row.model.id,
        modelName: row.model.name,
        categoryName: row.categoryName,
        categoryColor: row.categoryColor,
        thumbPath: row.model.thumbPath,
        nickname: row.caseRow.nickname,
        serialNumber: null,
        locationLabel: row.caseRow.locationLabel,
        integrityStatus:
          row.caseRow.integrityStatus as WarehouseScanOption['integrityStatus'],
        linkedAssetCount: linkedCounts.get(row.caseRow.id) ?? 0,
        activeItemCount: null,
        expectedItemCount: null,
        warehouse: warehouseReferenceFromRow(row),
        availabilityStatus: 'AVAILABLE' as const,
        allocationId: null,
        allocationStatus: null,
      })),
  ];

  return options
    .sort((left, right) => compareScanOptions(query.q, left, right))
    .slice(0, query.limit);
}

async function checkinOptions(
  executor: LogisticsDb,
  eventId: string,
  query: WarehouseScanOptionsQuery,
  unitId?: string,
): Promise<WarehouseScanOption[]> {
  const search = textFilter(query.q, [
    warehouseAssets.assetCode,
    warehouseAssets.serialNumber,
    warehouseAssets.locationLabel,
    warehouseItemModels.name,
    warehouseCategories.name,
  ]);
  const caseSearch = textFilter(query.q, [
    warehouseCases.caseCode,
    warehouseCases.nickname,
    warehouseCases.serialNumber,
    warehouseCases.locationLabel,
    warehouseCaseModels.name,
    warehouseCategories.name,
  ]);
  const assetSearch = or(
    search,
    warehouseCodeFilter(query.q, [warehouseAssets.assetCode]),
    warehouseCodeFilter(query.q, [warehouseCases.caseCode]),
  );
  const caseSearchCombined = or(
    caseSearch,
    warehouseCodeFilter(query.q, [warehouseCases.caseCode]),
  );

  const assets = await executor
    .select({
      allocation: logisticsAllocations,
      asset: warehouseAssets,
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      warehouse: warehouses,
      cityName: cities.name,
      stateUf: states.uf,
      stateName: states.name,
    })
    .from(logisticsAllocations)
    .innerJoin(
      warehouseAssets,
      eq(warehouseAssets.id, logisticsAllocations.assetId),
    )
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseAssets.itemModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseAssets.warehouseId))
    .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
    .leftJoin(states, eq(states.id, warehouses.addressStateId))
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        eq(logisticsAllocations.status, 'RETIRADO'),
        isNull(logisticsAllocations.parentAllocationId),
        scanUnitCondition(warehouseAssets.warehouseId, unitId),
        assetSearch,
      ),
    )
    .limit(query.limit);

  const cases = await executor
    .select({
      allocation: logisticsAllocations,
      caseRow: warehouseCases,
      model: warehouseCaseModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      warehouse: warehouses,
      cityName: cities.name,
      stateUf: states.uf,
      stateName: states.name,
    })
    .from(logisticsAllocations)
    .innerJoin(
      warehouseCases,
      eq(warehouseCases.id, logisticsAllocations.caseId),
    )
    .innerJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseCases.caseModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseCaseModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseCases.warehouseId))
    .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
    .leftJoin(states, eq(states.id, warehouses.addressStateId))
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        eq(logisticsAllocations.status, 'RETIRADO'),
        isNull(logisticsAllocations.parentAllocationId),
        scanUnitCondition(warehouseCases.warehouseId, unitId),
        caseSearchCombined,
      ),
    )
    .limit(query.limit);

  const linkedCounts = await loadCaseLinkedCounts(
    executor,
    cases.map((row) => row.caseRow.id),
  );

  return [
    ...assets.map((row) => ({
      entityType: 'ASSET' as const,
      id: row.asset.id,
      code: row.asset.assetCode,
      modelId: row.model.id,
      modelName: row.model.name,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      thumbPath: row.model.thumbPath,
      nickname: null,
      serialNumber: row.asset.serialNumber,
      locationLabel: row.asset.locationLabel,
      integrityStatus: null,
      linkedAssetCount: null,
      activeItemCount: null,
      expectedItemCount: null,
      warehouse: warehouseReferenceFromRow(row),
      availabilityStatus: 'ALLOCATED' as const,
      allocationId: row.allocation.id,
      allocationStatus: row.allocation.status as LogisticsAllocation['status'],
    })),
    ...cases.map((row) => ({
      entityType: 'CASE' as const,
      id: row.caseRow.id,
      code: row.caseRow.caseCode,
      modelId: row.model.id,
      modelName: row.model.name,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      thumbPath: row.model.thumbPath,
      nickname: row.caseRow.nickname,
      serialNumber: null,
      locationLabel: row.caseRow.locationLabel,
      integrityStatus:
        row.caseRow.integrityStatus as WarehouseScanOption['integrityStatus'],
      linkedAssetCount: linkedCounts.get(row.caseRow.id) ?? 0,
      activeItemCount: null,
      expectedItemCount: null,
      warehouse: warehouseReferenceFromRow(row),
      availabilityStatus: 'ALLOCATED' as const,
      allocationId: row.allocation.id,
      allocationStatus: row.allocation.status as LogisticsAllocation['status'],
    })),
  ]
    .sort((left, right) => compareScanOptions(query.q, left, right))
    .slice(0, query.limit);
}

export async function listWarehouseScanOptions(
  eventId: string,
  query: WarehouseScanOptionsQuery,
  unitId?: string,
): Promise<WarehouseScanOptionsResponse> {
  return db.transaction(async (tx) => {
    const event = await loadEventForLogistics(tx, eventId);
    await assertWarehouseCanSeparateEvent(tx, eventId, undefined, {
      allowAfterCompleted: true,
    });

    const items =
      query.mode === 'CHECKOUT'
        ? await checkoutOptions(tx, eventId, query, event, unitId)
        : await checkinOptions(tx, eventId, query, unitId);

    return { items };
  });
}
