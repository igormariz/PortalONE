import {
  normalizeWarehouseCode,
  type CaseCapacityShortage,
  type WarehouseAsset,
  type WarehouseAvailableAssetsQuery,
  type WarehouseCase,
  type WarehouseCaseBatchCreateRequest,
  type WarehouseCaseDetail,
  type WarehouseCaseExtraItem,
  type WarehouseCaseLinkAssetsRequest,
  type WarehouseCaseListQuery,
  type WarehouseCaseMissingItem,
  type WarehouseCaseType,
  type WarehouseCaseUpdateRequest,
  type WarehouseCasesResponse,
} from '@portalone/shared';
import { and, asc, count, eq, ilike, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  cities,
  logisticsAllocations,
  states,
  warehouseAssetHistory,
  warehouseAssets,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCaseQuantityItems,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouseMaintenanceOrders,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import {
  codeExactOrderSql,
  warehouseCodeSearchSql,
} from '../../lib/code-search.js';
import {
  addWarehouseHistory,
  getCaseModelOrThrow,
  loadWarehouseHistory,
  nextWarehouseCodes,
  reserveWarehouseCode,
  type WarehouseDb,
} from './warehouse-shared.service.js';
import {
  emptyEquipmentCapacitySnapshot,
  formatCaseCapacityShortageMessage,
  loadEquipmentCapacitySnapshots,
  lockEquipmentModelsForCapacity,
} from './warehouse-capacity.service.js';
import { loadWarehouseAssetsByIds } from './warehouse-assets.service.js';
import {
  loadQuantityAvailability,
  loadQuantityAvailabilityForModel,
} from './warehouse-quantity.service.js';
import {
  assertActiveWarehouse,
  getWarehouseLocation,
  getWarehouseName,
  warehouseReferenceFromRow,
  type WarehouseJoinRow,
} from '../warehouses/warehouses.service.js';
import {
  assertCaseNotTerminal,
  assertNotAllocatedInField,
  recalculateCaseIntegrity,
} from './warehouse-state.service.js';

type CaseRow = WarehouseJoinRow & {
  case: typeof warehouseCases.$inferSelect;
  caseModelName: string;
  caseType: string;
  categoryId: string;
  categoryName: string;
  categoryPrefix: string;
  categoryColor: string;
  imagePath: string | null;
  thumbPath: string | null;
};

type CaseAggregate = {
  linkedAssetCount: number;
  linkedQuantityCount: number;
  activeItemCount: number;
  expectedItemCount: number;
  expectedEquipmentCount: number;
  missingItems: WarehouseCaseMissingItem[];
  extraItems: WarehouseCaseExtraItem[];
};

function toCase(row: CaseRow, agg: CaseAggregate): WarehouseCase {
  return {
    id: row.case.id,
    caseCode: row.case.caseCode,
    caseModelId: row.case.caseModelId,
    caseModelName: row.caseModelName,
    caseType: row.caseType as WarehouseCaseType,
    warehouseId: row.case.warehouseId,
    warehouse: warehouseReferenceFromRow(row),
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    categoryPrefix: row.categoryPrefix,
    categoryColor: row.categoryColor,
    status: row.case.status as WarehouseCase['status'],
    integrityStatus:
      row.case.integrityStatus as WarehouseCase['integrityStatus'],
    nickname: row.case.nickname,
    serialNumber: null,
    locationLabel: row.case.locationLabel,
    notes: row.case.notes,
    retiredAt: row.case.retiredAt?.toISOString() ?? null,
    retiredReason: row.case.retiredReason,
    imagePath: row.imagePath,
    thumbPath: row.thumbPath,
    linkedAssetCount: agg.linkedAssetCount,
    linkedQuantityCount: agg.linkedQuantityCount,
    activeItemCount: agg.activeItemCount,
    expectedItemCount: agg.expectedItemCount,
    expectedEquipmentCount: agg.expectedEquipmentCount,
    missingItems: agg.missingItems,
    extraItems: agg.extraItems,
    createdAt: row.case.createdAt.toISOString(),
    updatedAt: row.case.updatedAt.toISOString(),
  };
}

function baseCaseQuery() {
  return db
    .select({
      case: warehouseCases,
      caseModelName: warehouseCaseModels.name,
      caseType: warehouseCaseModels.caseType,
      categoryId: warehouseCaseModels.categoryId,
      categoryName: warehouseCategories.name,
      categoryPrefix: warehouseCategories.prefix,
      categoryColor: warehouseCategories.color,
      imagePath: warehouseCaseModels.imagePath,
      thumbPath: warehouseCaseModels.thumbPath,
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
    .leftJoin(states, eq(states.id, warehouses.addressStateId));
}

async function loadCaseAggregates(
  cases: Array<{ id: string; caseModelId: string }>,
): Promise<Map<string, CaseAggregate>> {
  const result = new Map<string, CaseAggregate>();
  if (cases.length === 0) return result;

  const caseIds = cases.map((item) => item.id);
  const caseModelIds = [...new Set(cases.map((item) => item.caseModelId))];

  const [assetRows, quantityRows, compositionRows] = await Promise.all([
    db
      .select({
        caseId: warehouseAssets.caseId,
        itemModelId: warehouseAssets.itemModelId,
        itemModelName: warehouseItemModels.name,
        itemModelKind: warehouseItemModels.itemKind,
        status: warehouseAssets.status,
      })
      .from(warehouseAssets)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseAssets.itemModelId),
      )
      .where(inArray(warehouseAssets.caseId, caseIds)),
    db
      .select({
        caseId: warehouseCaseQuantityItems.caseId,
        itemModelId: warehouseCaseQuantityItems.equipmentModelId,
        itemModelName: warehouseItemModels.name,
        itemModelKind: warehouseItemModels.itemKind,
        quantity: warehouseCaseQuantityItems.quantity,
      })
      .from(warehouseCaseQuantityItems)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseQuantityItems.equipmentModelId),
      )
      .where(inArray(warehouseCaseQuantityItems.caseId, caseIds)),
    db
      .select({
        caseModelId: warehouseCaseModelItems.caseModelId,
        itemModelId: warehouseCaseModelItems.itemModelId,
        itemModelName: warehouseItemModels.name,
        itemModelKind: warehouseItemModels.itemKind,
        trackByAsset: warehouseItemModels.trackByAsset,
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      })
      .from(warehouseCaseModelItems)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
      )
      .where(inArray(warehouseCaseModelItems.caseModelId, caseModelIds))
      .orderBy(asc(warehouseItemModels.name)),
  ]);

  const totalAssetsByCase = new Map<string, number>();
  const totalQuantitiesByCase = new Map<string, number>();
  const availableAssetsByCaseModel = new Map<string, number>();
  const quantityByCaseModel = new Map<string, number>();
  const linkedAssetsByCase = new Map<
    string,
    Map<string, { name: string; kind: 'EQUIPAMENTO'; count: number }>
  >();
  for (const row of assetRows) {
    if (!row.caseId) continue;
    totalAssetsByCase.set(
      row.caseId,
      (totalAssetsByCase.get(row.caseId) ?? 0) + 1,
    );
    if (row.status === 'DISPONIVEL') {
      const key = `${row.caseId}:${row.itemModelId}`;
      availableAssetsByCaseModel.set(
        key,
        (availableAssetsByCaseModel.get(key) ?? 0) + 1,
      );
    }
    const byModel = linkedAssetsByCase.get(row.caseId) ?? new Map();
    const current = byModel.get(row.itemModelId);
    byModel.set(row.itemModelId, {
      name: row.itemModelName,
      kind: row.itemModelKind as 'EQUIPAMENTO',
      count: (current?.count ?? 0) + 1,
    });
    linkedAssetsByCase.set(row.caseId, byModel);
  }
  for (const row of quantityRows) {
    totalQuantitiesByCase.set(
      row.caseId,
      (totalQuantitiesByCase.get(row.caseId) ?? 0) + row.quantity,
    );
    quantityByCaseModel.set(
      `${row.caseId}:${row.itemModelId}`,
      (quantityByCaseModel.get(`${row.caseId}:${row.itemModelId}`) ?? 0) +
        row.quantity,
    );
    const byModel = linkedAssetsByCase.get(row.caseId) ?? new Map();
    const current = byModel.get(row.itemModelId);
    byModel.set(row.itemModelId, {
      name: row.itemModelName,
      kind: row.itemModelKind as 'EQUIPAMENTO',
      count: (current?.count ?? 0) + row.quantity,
    });
    linkedAssetsByCase.set(row.caseId, byModel);
  }

  const compositionByModel = new Map<
    string,
    Array<{
      itemModelId: string;
      itemModelName: string;
      itemModelKind: 'EQUIPAMENTO';
      trackByAsset: boolean;
      expectedQuantity: number;
    }>
  >();
  for (const row of compositionRows) {
    const list = compositionByModel.get(row.caseModelId) ?? [];
    list.push({
      itemModelId: row.itemModelId,
      itemModelName: row.itemModelName,
      itemModelKind: row.itemModelKind as 'EQUIPAMENTO',
      trackByAsset: row.trackByAsset,
      expectedQuantity: row.expectedQuantity,
    });
    compositionByModel.set(row.caseModelId, list);
  }

  for (const caseItem of cases) {
    const composition = compositionByModel.get(caseItem.caseModelId) ?? [];
    const compositionIds = new Set(
      composition.map((line) => line.itemModelId),
    );
    let expectedItemCount = 0;
    let expectedEquipmentCount = 0;
    let activeItemCount = 0;
    const missingItems: WarehouseCaseMissingItem[] = [];
    const extraItems: WarehouseCaseExtraItem[] = [];

    for (const line of composition) {
      expectedItemCount += line.expectedQuantity;
      expectedEquipmentCount += line.expectedQuantity;

      const key = `${caseItem.id}:${line.itemModelId}`;
      const current = line.trackByAsset
        ? (availableAssetsByCaseModel.get(key) ?? 0)
        : (quantityByCaseModel.get(key) ?? 0);

      activeItemCount += Math.min(current, line.expectedQuantity);

      if (current < line.expectedQuantity) {
        missingItems.push({
          itemModelId: line.itemModelId,
          itemModelName: line.itemModelName,
          itemModelKind: line.itemModelKind,
          expectedQuantity: line.expectedQuantity,
          currentQuantity: current,
          missingQuantity: line.expectedQuantity - current,
        });
      }
    }

    const linkedAssets = linkedAssetsByCase.get(caseItem.id);
    if (linkedAssets) {
      for (const [itemModelId, linked] of linkedAssets) {
        if (compositionIds.has(itemModelId)) continue;
        extraItems.push({
          itemModelId,
          itemModelName: linked.name,
          itemModelKind: linked.kind,
          currentQuantity: linked.count,
          expectedQuantity: 0,
          reason: 'REMOVED_FROM_RECIPE',
        });
      }
    }

    extraItems.sort((a, b) => a.itemModelName.localeCompare(b.itemModelName));

    result.set(caseItem.id, {
      linkedAssetCount: totalAssetsByCase.get(caseItem.id) ?? 0,
      linkedQuantityCount: totalQuantitiesByCase.get(caseItem.id) ?? 0,
      activeItemCount,
      expectedItemCount,
      expectedEquipmentCount,
      missingItems,
      extraItems,
    });
  }

  return result;
}

function emptyCaseAggregate(): CaseAggregate {
  return {
    linkedAssetCount: 0,
    linkedQuantityCount: 0,
    activeItemCount: 0,
    expectedItemCount: 0,
    expectedEquipmentCount: 0,
    missingItems: [],
    extraItems: [],
  };
}

export async function listWarehouseCases(
  query: WarehouseCaseListQuery,
): Promise<WarehouseCasesResponse> {
  const conditions = [];
  if (query.categoryId) {
    conditions.push(eq(warehouseCaseModels.categoryId, query.categoryId));
  }
  if (query.caseModelId) conditions.push(eq(warehouseCases.caseModelId, query.caseModelId));
  if (query.warehouseId === 'NONE') {
    conditions.push(isNull(warehouseCases.warehouseId));
  } else if (query.warehouseId) {
    conditions.push(eq(warehouseCases.warehouseId, query.warehouseId));
  }
  if (query.status !== 'ALL') {
    conditions.push(eq(warehouseCases.status, query.status));
  } else {
    conditions.push(ne(warehouseCases.status, 'BAIXADO'));
  }
  if (query.integrityStatus !== 'ALL') {
    conditions.push(eq(warehouseCases.integrityStatus, query.integrityStatus));
  }
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouseCases.caseCode, pattern),
        warehouseCodeSearchSql(query.q, warehouseCases.caseCode),
        ilike(warehouseCases.nickname, pattern),
        ilike(warehouseCases.locationLabel, pattern),
        ilike(warehouseCaseModels.name, pattern),
        ilike(warehouseCategories.name, pattern),
        ilike(warehouseCategories.prefix, pattern),
        ilike(warehouses.name, pattern),
        ilike(cities.name, pattern),
      )!,
    );
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.pageSize;

  const [rows, totalRow] = await Promise.all([
    baseCaseQuery()
      .where(where)
      .orderBy(
        codeExactOrderSql(query.q, warehouseCases.caseCode, 'warehouse'),
        asc(warehouseCases.caseCode),
      )
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ value: count() })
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
      .where(where),
  ]);

  const aggregates = await loadCaseAggregates(
    rows.map((row) => ({
      id: row.case.id,
      caseModelId: row.case.caseModelId,
    })),
  );

  return {
    items: rows.map((row) =>
      toCase(
        row as CaseRow,
        aggregates.get(row.case.id) ?? emptyCaseAggregate(),
      ),
    ),
    total: totalRow[0]?.value ?? 0,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function loadWarehouseCasesByIds(ids: string[]): Promise<WarehouseCase[]> {
  if (ids.length === 0) return [];
  const rows = await baseCaseQuery()
    .where(inArray(warehouseCases.id, ids))
    .orderBy(asc(warehouseCases.caseCode));
  const aggregates = await loadCaseAggregates(
    rows.map((row) => ({
      id: row.case.id,
      caseModelId: row.case.caseModelId,
    })),
  );

  return rows.map((row) =>
    toCase(row as CaseRow, aggregates.get(row.case.id) ?? emptyCaseAggregate()),
  );
}

async function loadCaseRow(caseId: string): Promise<CaseRow> {
  const rows = await baseCaseQuery()
    .where(eq(warehouseCases.id, caseId))
    .limit(1);
  if (!rows[0]) {
    throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case não encontrado.');
  }
  return rows[0] as CaseRow;
}

async function loadCaseCompositionWithLinked(caseId: string, caseModelId: string) {
  const [composition, linkedRows, linkedQuantityRows] = await Promise.all([
    db
      .select({
        id: warehouseCaseModelItems.id,
        itemModelId: warehouseCaseModelItems.itemModelId,
        itemModelName: warehouseItemModels.name,
        itemModelKind: warehouseItemModels.itemKind,
        trackByAsset: warehouseItemModels.trackByAsset,
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      })
      .from(warehouseCaseModelItems)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
      )
      .where(eq(warehouseCaseModelItems.caseModelId, caseModelId))
      .orderBy(asc(warehouseItemModels.name)),
    db
      .select({
        itemModelId: warehouseAssets.itemModelId,
        status: warehouseAssets.status,
      })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.caseId, caseId)),
    db
      .select({
        equipmentModelId: warehouseCaseQuantityItems.equipmentModelId,
        quantity: warehouseCaseQuantityItems.quantity,
      })
      .from(warehouseCaseQuantityItems)
      .where(eq(warehouseCaseQuantityItems.caseId, caseId)),
  ]);

  const linkedMap = new Map<string, number>();
  const availableMap = new Map<string, number>();
  for (const row of linkedRows) {
    linkedMap.set(row.itemModelId, (linkedMap.get(row.itemModelId) ?? 0) + 1);
    if (row.status === 'DISPONIVEL') {
      availableMap.set(
        row.itemModelId,
        (availableMap.get(row.itemModelId) ?? 0) + 1,
      );
    }
  }
  const quantityMap = new Map<string, number>();
  for (const row of linkedQuantityRows) {
    quantityMap.set(
      row.equipmentModelId,
      (quantityMap.get(row.equipmentModelId) ?? 0) + row.quantity,
    );
  }

  return composition.map((line) => {
    const isTracked = line.trackByAsset;
    const linked = isTracked
      ? (linkedMap.get(line.itemModelId) ?? 0)
      : (quantityMap.get(line.itemModelId) ?? 0);
    const available = isTracked
      ? (availableMap.get(line.itemModelId) ?? 0)
      : (quantityMap.get(line.itemModelId) ?? 0);
    return {
      ...line,
      itemModelKind: line.itemModelKind as 'EQUIPAMENTO',
      trackByAsset: isTracked,
      linkedQuantity: linked,
      availableQuantity: available,
      notes: null,
    };
  });
}

export async function getWarehouseCaseDetail(
  caseId: string,
): Promise<WarehouseCaseDetail> {
  const row = await loadCaseRow(caseId);
  const quantityRows = await db
    .select({
      id: warehouseCaseQuantityItems.id,
      equipmentModelId: warehouseCaseQuantityItems.equipmentModelId,
      quantity: warehouseCaseQuantityItems.quantity,
      equipmentModelName: warehouseItemModels.name,
      modelCode: warehouseItemModels.bulkCode,
      bulkStockQuantity: warehouseItemModels.bulkStockQuantity,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      thumbPath: warehouseItemModels.thumbPath,
    })
    .from(warehouseCaseQuantityItems)
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseCaseQuantityItems.equipmentModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .where(eq(warehouseCaseQuantityItems.caseId, caseId))
    .orderBy(asc(warehouseItemModels.name));

  const quantityAvailability = await loadQuantityAvailability(
    db,
    quantityRows.map((item) => item.equipmentModelId),
  );

  const [composition, aggregates, linkedAssets, history] = await Promise.all([
    loadCaseCompositionWithLinked(caseId, row.case.caseModelId),
    loadCaseAggregates([{ id: caseId, caseModelId: row.case.caseModelId }]),
    loadWarehouseAssetsByIds(
      (
        await db
          .select({ id: warehouseAssets.id })
          .from(warehouseAssets)
          .where(eq(warehouseAssets.caseId, caseId))
      ).map((item) => item.id),
    ),
    loadWarehouseHistory('CASE', caseId),
  ]);

  return {
    ...toCase(row, aggregates.get(caseId) ?? emptyCaseAggregate()),
    warehouse: row.case.warehouseId
      ? await getWarehouseLocation(row.case.warehouseId)
      : null,
    expectedComposition: composition,
    linkedAssets,
    quantityItems: quantityRows.map((item) => ({
      id: item.id,
      equipmentModelId: item.equipmentModelId,
      equipmentModelName: item.equipmentModelName,
      modelCode: item.modelCode,
      categoryName: item.categoryName,
      categoryColor: item.categoryColor,
      thumbPath: item.thumbPath,
      quantity: item.quantity,
      bulkStockQuantity: item.bulkStockQuantity,
      availableStandaloneStock: Math.max(
        0,
        quantityAvailability.get(item.equipmentModelId)
          ?.availableForReservationQuantity ?? 0,
      ),
    })),
    history,
  };
}

export async function listWarehouseCaseAvailableAssets(
  caseId: string,
  query: WarehouseAvailableAssetsQuery,
  unitId?: string,
): Promise<WarehouseAsset[]> {
  const row = await loadCaseRow(caseId);
  if (row.case.status === 'BAIXADO') return [];

  const conditions = [
    isNull(warehouseAssets.caseId),
    eq(warehouseAssets.status, 'DISPONIVEL'),
    eq(warehouseItemModels.trackByAsset, true),
    ...(query.itemModelId
      ? [eq(warehouseAssets.itemModelId, query.itemModelId)]
      : []),
    ...(unitId ? [eq(warehouseAssets.warehouseId, unitId)] : []),
    sql`not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = ${warehouseAssets.id} and "la"."status" in ('ALOCADO', 'RETIRADO'))`,
    sql`not exists (select 1 from "warehouse_maintenance_orders" "mo" where "mo"."asset_id" = ${warehouseAssets.id} and "mo"."status" in ('OPEN', 'IN_PROGRESS'))`,
  ];

  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouseAssets.assetCode, pattern),
        warehouseCodeSearchSql(query.q, warehouseAssets.assetCode),
        ilike(warehouseAssets.serialNumber, pattern),
        ilike(warehouseAssets.locationLabel, pattern),
        ilike(warehouseItemModels.name, pattern),
        ilike(warehouseCategories.name, pattern),
        ilike(warehouseCategories.prefix, pattern),
      )!,
    );
  }

  const idRows = await db
    .select({ id: warehouseAssets.id })
    .from(warehouseAssets)
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseAssets.itemModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .where(and(...conditions))
    .orderBy(
      codeExactOrderSql(query.q, warehouseAssets.assetCode, 'warehouse'),
      asc(warehouseAssets.assetCode),
    )
    .limit(query.limit);

  return loadWarehouseAssetsByIds(idRows.map((item) => item.id));
}

export async function createWarehouseCasesBatch(
  input: WarehouseCaseBatchCreateRequest,
  actorUserId: string,
): Promise<WarehouseCase[]> {
  const createdIds = await db.transaction(async (tx) => {
    if (!input.warehouseId) {
      throw new HttpError(
        400,
        'WAREHOUSE_UNIT_REQUIRED',
        'Selecione a unidade ativa do Armazém para cadastrar cases.',
      );
    }
    const caseModel = await getCaseModelOrThrow(tx, input.caseModelId);
    const warehouse = await assertActiveWarehouse(tx, input.warehouseId);
    if (!warehouse.hasWarehouse) {
      throw new HttpError(
        400,
        'WAREHOUSE_UNIT_INVALID',
        'A unidade selecionada não opera como Armazém.',
      );
    }
    if (caseModel.warehouseId !== warehouse.id) {
      throw new HttpError(
        400,
        'WAREHOUSE_CASE_MODEL_UNIT_MISMATCH',
        'O modelo de case selecionado pertence a outra unidade de armazém.',
      );
    }

    if (!caseModel.isActive) {
      throw new HttpError(
        409,
        'WAREHOUSE_CASE_MODEL_ARCHIVED',
        'Não é possível criar cases de um modelo arquivado.',
      );
    }

    const composition = await tx
      .select({
        itemModelId: warehouseCaseModelItems.itemModelId,
        itemModelName: warehouseItemModels.name,
        itemModelKind: warehouseItemModels.itemKind,
        trackByAsset: warehouseItemModels.trackByAsset,
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
        itemModelWarehouseId: warehouseItemModels.warehouseId,
      })
      .from(warehouseCaseModelItems)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
      )
      .where(eq(warehouseCaseModelItems.caseModelId, caseModel.id))
      .orderBy(asc(warehouseItemModels.name));

    if (
      composition.some(
        (line) => line.itemModelWarehouseId !== warehouse.id,
      )
    ) {
      throw new HttpError(
        400,
        'WAREHOUSE_CASE_ITEM_UNIT_MISMATCH',
        'A receita deste modelo de case contém equipamentos de outra unidade de armazém.',
      );
    }

    const trackedComposition = composition.filter(
      (line) => line.trackByAsset,
    );
    const quantityComposition = composition.filter(
      (line) => !line.trackByAsset,
    );
    const equipmentModelIds = composition.map((line) => line.itemModelId);

    if (equipmentModelIds.length > 0) {
      await lockEquipmentModelsForCapacity(tx, equipmentModelIds);
      const snapshots = await loadEquipmentCapacitySnapshots(
        tx,
        equipmentModelIds,
      );

      const shortages: CaseCapacityShortage[] = [];
      for (const line of composition) {
        const cap =
          snapshots.get(line.itemModelId) ?? emptyEquipmentCapacitySnapshot();
        const requestedTotal = input.quantity * line.expectedQuantity;
        const availableForNewCases = Math.min(
          cap.remainingEquipmentCapacity,
          cap.unlinkedAvailableAssets,
        );

        if (requestedTotal > availableForNewCases) {
          shortages.push({
            itemModelId: line.itemModelId,
            itemModelName: line.itemModelName,
            requiredPerCase: line.expectedQuantity,
            requestedTotal,
            totalActiveEquipment: cap.totalActiveEquipment,
            allocatedSlotsAcrossActiveCases:
              cap.allocatedSlotsAcrossActiveCases,
            remainingEquipmentCapacity: cap.remainingEquipmentCapacity,
            unlinkedAvailableAssets: cap.unlinkedAvailableAssets,
            availableForNewCases,
            missingQuantity: requestedTotal - availableForNewCases,
            maxAllowedCases: Math.floor(
              availableForNewCases / line.expectedQuantity,
            ),
          });
        }
      }

      if (shortages.length > 0) {
        throw new HttpError(
          409,
          'INSUFFICIENT_EQUIPMENT_FOR_CASES',
          formatCaseCapacityShortageMessage(input.quantity, shortages),
          { shortages },
        );
      }
    }

    // Validate optional explicit asset selections and reserve free physical equipment units (never invent ghost assets).
    const explicitAssetsByModel = new Map<
      string,
      Array<typeof warehouseAssets.$inferSelect>
    >();
    const explicitAssetIds = [...new Set(input.assetIds ?? [])];
    if (explicitAssetIds.length > 0) {
      const expectedByModel = new Map(
        trackedComposition.map((line) => [
          line.itemModelId,
          line.expectedQuantity * input.quantity,
        ]),
      );
      const selectedRows = await tx
        .select()
        .from(warehouseAssets)
        .where(inArray(warehouseAssets.id, explicitAssetIds))
        .for('update');

      if (selectedRows.length !== explicitAssetIds.length) {
        throw new HttpError(
          400,
          'WAREHOUSE_ASSET_NOT_FOUND',
          'Um ou mais equipamentos selecionados não existem.',
        );
      }

      const openMaintenanceRows = await tx
        .select({ assetId: warehouseMaintenanceOrders.assetId })
        .from(warehouseMaintenanceOrders)
        .where(
          and(
            inArray(warehouseMaintenanceOrders.assetId, explicitAssetIds),
            inArray(warehouseMaintenanceOrders.status, [
              'OPEN',
              'IN_PROGRESS',
            ]),
          ),
        );
      const assetsInMaintenance = new Set(
        openMaintenanceRows
          .map((row) => row.assetId)
          .filter((id): id is string => Boolean(id)),
      );

      for (const asset of selectedRows) {
        await assertNotAllocatedInField(tx, 'ASSET', asset.id);
        if (asset.warehouseId !== warehouse.id) {
          throw new HttpError(
            400,
            'WAREHOUSE_ASSET_UNIT_MISMATCH',
            `O equipamento ${asset.assetCode} pertence a outra unidade de armazém e não pode entrar neste case.`,
          );
        }
        if (asset.caseId) {
          throw new HttpError(
            409,
            'ASSET_ALREADY_LINKED',
            `O equipamento ${asset.assetCode} já está vinculado a outro case.`,
          );
        }
        if (asset.status === 'BAIXADO') {
          throw new HttpError(
            409,
            'WAREHOUSE_TERMINAL_STATUS',
            `O equipamento ${asset.assetCode} está baixado e não pode ser vinculado.`,
          );
        }
        if (asset.status !== 'DISPONIVEL') {
          throw new HttpError(
            409,
            'WAREHOUSE_ASSET_UNAVAILABLE',
            `O equipamento ${asset.assetCode} não está disponível para reserva no momento.`,
          );
        }
        if (assetsInMaintenance.has(asset.id)) {
          throw new HttpError(
            409,
            'WAREHOUSE_ASSET_UNAVAILABLE',
            `O equipamento ${asset.assetCode} possui manutenção em aberto e não pode ser vinculado a um case.`,
          );
        }
        const maxNeeded = expectedByModel.get(asset.itemModelId);
        if (!maxNeeded) {
          throw new HttpError(
            409,
            'CASE_COMPOSITION_MISMATCH',
            `O equipamento ${asset.assetCode} não faz parte da composição deste modelo de case.`,
          );
        }
        const bucket = explicitAssetsByModel.get(asset.itemModelId) ?? [];
        if (bucket.length + 1 > maxNeeded) {
          throw new HttpError(
            409,
            'CASE_CAPACITY_EXCEEDED',
            `Foram selecionados mais equipamentos do que o necessário para os ${input.quantity} case(s).`,
          );
        }
        bucket.push(asset);
        explicitAssetsByModel.set(asset.itemModelId, bucket);
      }
    }

    const poolByModel = new Map<
      string,
      Array<typeof warehouseAssets.$inferSelect>
    >();
    for (const line of trackedComposition) {
      const totalNeeded = input.quantity * line.expectedQuantity;
      const chosen = [...(explicitAssetsByModel.get(line.itemModelId) ?? [])];
      const remainingToPick = totalNeeded - chosen.length;

      if (remainingToPick > 0) {
        const alreadyPickedIds = chosen.map((asset) => asset.id);
        const candidates = await tx
          .select()
          .from(warehouseAssets)
          .where(
            and(
              eq(warehouseAssets.itemModelId, line.itemModelId),
              eq(warehouseAssets.warehouseId, warehouse.id),
              isNull(warehouseAssets.caseId),
              eq(warehouseAssets.status, 'DISPONIVEL'),
              alreadyPickedIds.length > 0
                ? sql`${warehouseAssets.id} not in (${sql.join(
                    alreadyPickedIds.map((id) => sql`${id}`),
                    sql`, `,
                  )})`
                : undefined,
              sql`not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = ${warehouseAssets.id} and "la"."status" in ('ALOCADO', 'RETIRADO'))`,
              sql`not exists (select 1 from "warehouse_maintenance_orders" "mo" where "mo"."asset_id" = ${warehouseAssets.id} and "mo"."status" in ('OPEN', 'IN_PROGRESS'))`,
            ),
          )
          .orderBy(asc(warehouseAssets.assetCode))
          .limit(remainingToPick)
          .for('update');

        chosen.push(...candidates);
      }

      if (chosen.length < totalNeeded) {
        const shortage: CaseCapacityShortage = {
          itemModelId: line.itemModelId,
          itemModelName: line.itemModelName,
          requiredPerCase: line.expectedQuantity,
          requestedTotal: totalNeeded,
          totalActiveEquipment: chosen.length,
          allocatedSlotsAcrossActiveCases: 0,
          remainingEquipmentCapacity: chosen.length,
          unlinkedAvailableAssets: chosen.length,
          availableForNewCases: chosen.length,
          missingQuantity: totalNeeded - chosen.length,
          maxAllowedCases: Math.floor(chosen.length / line.expectedQuantity),
        };
        throw new HttpError(
          409,
          'INSUFFICIENT_EQUIPMENT_FOR_CASES',
          formatCaseCapacityShortageMessage(input.quantity, [shortage]),
          { shortages: [shortage] },
        );
      }

      poolByModel.set(line.itemModelId, chosen);
    }

    const codes = input.code
      ? [await reserveWarehouseCode(tx, input.code)]
      : await nextWarehouseCodes(tx, input.quantity);

    const insertedCases = await tx
      .insert(warehouseCases)
      .values(
        codes.map((caseCode, index) => ({
          caseCode,
          caseModelId: caseModel.id,
          warehouseId: warehouse.id,
          nickname:
            input.nickname
              ? input.quantity > 1
                ? `${input.nickname} #${index + 1}`
                : input.nickname
              : null,
          serialNumber: null,
          locationLabel: input.locationLabel ?? null,
          notes: input.notes ?? null,
          updatedAt: new Date(),
        })),
      )
      .returning({ id: warehouseCases.id, caseCode: warehouseCases.caseCode });

    const poolCursorByModel = new Map<string, number>();

    for (const caseRow of insertedCases) {
      await addWarehouseHistory(tx, {
        entityType: 'CASE',
        caseId: caseRow.id,
        action: 'CREATED',
        toStatus: 'DISPONIVEL',
        notes: warehouse
          ? `Case físico criado no armazém ${warehouse.name}.`
          : 'Case físico criado.',
        actorUserId,
      });

      for (const line of trackedComposition) {
        const pool = poolByModel.get(line.itemModelId) ?? [];
        const start = poolCursorByModel.get(line.itemModelId) ?? 0;
        const slice = pool.slice(start, start + line.expectedQuantity);
        poolCursorByModel.set(
          line.itemModelId,
          start + line.expectedQuantity,
        );

        for (const asset of slice) {
          await tx
            .update(warehouseAssets)
            .set({
              caseId: caseRow.id,
              warehouseId: warehouse.id,
              updatedAt: new Date(),
            })
            .where(eq(warehouseAssets.id, asset.id));

          await addWarehouseHistory(tx, {
            entityType: 'ASSET',
            assetId: asset.id,
            action: 'LINKED_TO_CASE',
            toStatus: asset.status,
            relatedCaseId: caseRow.id,
            notes: `Equipamento vinculado automaticamente ao case ${caseRow.caseCode}.`,
            actorUserId,
          });
        }
      }

      if (quantityComposition.length > 0) {
        await tx.insert(warehouseCaseQuantityItems).values(
          quantityComposition.map((line) => ({
            caseId: caseRow.id,
            equipmentModelId: line.itemModelId,
            quantity: line.expectedQuantity,
            updatedAt: new Date(),
          })),
        );
      }

      await recalculateCaseIntegrity(tx, caseRow.id);
    }

    return insertedCases.map((row) => row.id);
  });

  return loadWarehouseCasesByIds(createdIds);
}

export async function updateWarehouseCase(
  caseId: string,
  input: WarehouseCaseUpdateRequest,
  actorUserId: string,
): Promise<WarehouseCaseDetail> {
  await db.transaction(async (tx) => {
    const caseRow = await assertCaseNotTerminal(tx, caseId);
    const nextCaseCode =
      input.code !== undefined
        ? await reserveWarehouseCode(tx, input.code, {
            table: 'case',
            id: caseId,
          })
        : caseRow.caseCode;
    const warehouseChanged =
      input.warehouseId !== undefined && input.warehouseId !== caseRow.warehouseId;
    const nextWarehouseId = warehouseChanged
      ? input.warehouseId ?? null
      : caseRow.warehouseId;
    let fromWarehouseName: string | null = null;
    let toWarehouseName: string | null = null;

    if (warehouseChanged) {
      await assertNotAllocatedInField(tx, 'CASE', caseId);
      fromWarehouseName = caseRow.warehouseId
        ? await getWarehouseName(tx, caseRow.warehouseId)
        : null;

      if (nextWarehouseId) {
        const warehouse = await assertActiveWarehouse(tx, nextWarehouseId);
        toWarehouseName = warehouse.name;
      }
    }

    await tx
      .update(warehouseCases)
      .set({
        caseCode: nextCaseCode,
        ...(warehouseChanged ? { warehouseId: nextWarehouseId } : {}),
        ...(input.nickname !== undefined ? { nickname: input.nickname } : {}),
        serialNumber: null,
        ...(input.locationLabel !== undefined
          ? { locationLabel: input.locationLabel }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(warehouseCases.id, caseId));

    const codeNote =
      nextCaseCode !== caseRow.caseCode
        ? `Código alterado de ${caseRow.caseCode} para ${nextCaseCode}. `
        : '';
    let historyNote =
      `${codeNote}${warehouseChanged
        ? `Armazém alterado: ${fromWarehouseName ?? 'Sem armazém'} → ${
            toWarehouseName ?? 'Sem armazém'
          }.`
        : 'Dados cadastrais do case atualizados.'}`;

    if (input.syncLinkedAssetsWarehouse) {
      if (!warehouseChanged) {
        fromWarehouseName = caseRow.warehouseId
          ? await getWarehouseName(tx, caseRow.warehouseId)
          : null;
        toWarehouseName = fromWarehouseName;
      }

      const linkedAssets = await tx
        .select({
          id: warehouseAssets.id,
          warehouseId: warehouseAssets.warehouseId,
        })
        .from(warehouseAssets)
        .where(eq(warehouseAssets.caseId, caseId));

      let synced = 0;
      for (const asset of linkedAssets) {
        if (asset.warehouseId === nextWarehouseId) continue;

        await assertNotAllocatedInField(tx, 'ASSET', asset.id);
        const assetFromName = asset.warehouseId
          ? await getWarehouseName(tx, asset.warehouseId)
          : null;

        await tx
          .update(warehouseAssets)
          .set({ warehouseId: nextWarehouseId, updatedAt: new Date() })
          .where(eq(warehouseAssets.id, asset.id));

        await addWarehouseHistory(tx, {
          entityType: 'ASSET',
          assetId: asset.id,
          action: 'UPDATED',
          notes: `Armazém alterado: ${assetFromName ?? 'Sem armazém'} → ${
            toWarehouseName ?? 'Sem armazém'
          } (sincronizado com o case ${caseRow.caseCode}).`,
          actorUserId,
        });
        synced += 1;
      }

      historyNote += ` ${synced} equipamento(s) vinculado(s) sincronizado(s).`;
    } else if (warehouseChanged) {
      historyNote += ' Equipamentos vinculados mantidos no armazém anterior.';
    }

    await addWarehouseHistory(tx, {
      entityType: 'CASE',
      caseId,
      action: 'UPDATED',
      notes: historyNote,
      actorUserId,
    });
  });

  return getWarehouseCaseDetail(caseId);
}

export async function linkWarehouseAssetsToCase(
  caseId: string,
  input: WarehouseCaseLinkAssetsRequest,
  actorUserId: string,
): Promise<WarehouseCaseDetail> {
  await db.transaction(async (tx) => {
    const [caseRow] = await tx
      .select()
      .from(warehouseCases)
      .where(eq(warehouseCases.id, caseId))
      .limit(1)
      .for('update');

    if (!caseRow) {
      throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case não encontrado.');
    }

    await assertNotAllocatedInField(tx, 'CASE', caseId);

    if (caseRow.status !== 'DISPONIVEL') {
      throw new HttpError(
        409,
        'CASE_UNAVAILABLE_FOR_LINK',
        'Somente cases disponíveis podem receber equipamentos.',
      );
    }

    const uniqueIds = [...new Set(input.assetIds)];
    const assets = await tx
      .select()
      .from(warehouseAssets)
      .where(inArray(warehouseAssets.id, uniqueIds))
      .for('update');

    if (assets.length !== uniqueIds.length) {
      throw new HttpError(
        400,
        'WAREHOUSE_ASSET_NOT_FOUND',
        'Um ou mais equipamentos informados não existem.',
      );
    }

    const openMaintenanceRows = await tx
      .select({ assetId: warehouseMaintenanceOrders.assetId })
      .from(warehouseMaintenanceOrders)
      .where(
        and(
          inArray(warehouseMaintenanceOrders.assetId, uniqueIds),
          inArray(warehouseMaintenanceOrders.status, [
            'OPEN',
            'IN_PROGRESS',
          ]),
        ),
      );
    const assetsInMaintenance = new Set(
      openMaintenanceRows
        .map((row) => row.assetId)
        .filter((id): id is string => Boolean(id)),
    );

    for (const asset of assets) {
      if (asset.caseId === caseId) continue;

      await assertNotAllocatedInField(tx, 'ASSET', asset.id);

      if (asset.warehouseId !== caseRow.warehouseId) {
        throw new HttpError(
          400,
          'WAREHOUSE_ASSET_UNIT_MISMATCH',
          `O equipamento ${asset.assetCode} pertence a outra unidade de armazém e não pode ser vinculado a este case.`,
        );
      }

      if (asset.caseId) {
        throw new HttpError(
          409,
          'ASSET_ALREADY_LINKED',
          `O equipamento ${asset.assetCode} já está vinculado a outro case.`,
        );
      }

      if (asset.status === 'BAIXADO') {
        throw new HttpError(
          409,
          'WAREHOUSE_TERMINAL_STATUS',
          `O equipamento ${asset.assetCode} está baixado e não pode ser vinculado.`,
        );
      }

      if (asset.status !== 'DISPONIVEL') {
        throw new HttpError(
          409,
          'WAREHOUSE_ASSET_UNAVAILABLE',
          `O equipamento ${asset.assetCode} não está disponível para reserva no momento.`,
        );
      }

      if (assetsInMaintenance.has(asset.id)) {
        throw new HttpError(
          409,
          'WAREHOUSE_ASSET_UNAVAILABLE',
          `O equipamento ${asset.assetCode} possui manutenção em aberto e não pode ser vinculado a um case.`,
        );
      }

      await tx
        .update(warehouseAssets)
        .set({ caseId, updatedAt: new Date() })
        .where(eq(warehouseAssets.id, asset.id));

      await addWarehouseHistory(tx, {
        entityType: 'ASSET',
        assetId: asset.id,
        action: 'LINKED_TO_CASE',
        toStatus: asset.status,
        relatedCaseId: caseId,
        notes: `Equipamento vinculado ao case ${caseRow.caseCode}.`,
        actorUserId,
      });
    }

    await recalculateCaseIntegrity(tx, caseId);
  });

  return getWarehouseCaseDetail(caseId);
}

export async function unlinkWarehouseAssetFromCase(
  caseId: string,
  assetId: string,
  actorUserId: string,
): Promise<WarehouseCaseDetail> {
  await db.transaction(async (tx) => {
    const caseRow = await assertCaseNotTerminal(tx, caseId);
    const [lockedCase] = await tx
      .select({ id: warehouseCases.id })
      .from(warehouseCases)
      .where(eq(warehouseCases.id, caseId))
      .limit(1)
      .for('update');
    if (!lockedCase) {
      throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case n�o encontrado.');
    }
    await assertNotAllocatedInField(tx, 'CASE', caseId);

    const [asset] = await tx
      .select()
      .from(warehouseAssets)
      .where(eq(warehouseAssets.id, assetId))
      .limit(1)
      .for('update');

    if (!asset) {
      throw new HttpError(
        404,
        'WAREHOUSE_ASSET_NOT_FOUND',
        'Equipamento não encontrado.',
      );
    }

    if (asset.caseId !== caseId) {
      throw new HttpError(
        409,
        'WAREHOUSE_ASSET_NOT_LINKED',
        'Este equipamento não está vinculado ao case informado.',
      );
    }

    await assertNotAllocatedInField(tx, 'ASSET', assetId);

    await tx
      .update(warehouseAssets)
      .set({ caseId: null, updatedAt: new Date() })
      .where(eq(warehouseAssets.id, assetId));

    await addWarehouseHistory(tx, {
      entityType: 'ASSET',
      assetId,
      action: 'UNLINKED_FROM_CASE',
      fromStatus: asset.status,
      toStatus: asset.status,
      relatedCaseId: caseId,
      notes: `Equipamento desvinculado do case ${caseRow.caseCode}.`,
      actorUserId,
    });

    await recalculateCaseIntegrity(tx, caseId);
  });

  return getWarehouseCaseDetail(caseId);
}

export async function getWarehouseCaseByCode(
  executor: WarehouseDb,
  caseCode: string,
) {
  const normalized = normalizeWarehouseCode(caseCode) ?? caseCode.trim();
  const [caseRow] = await executor
    .select()
    .from(warehouseCases)
    .where(eq(warehouseCases.caseCode, normalized))
    .limit(1);
  return caseRow ?? null;
}

export async function setWarehouseCaseQuantityItem(
  caseId: string,
  input: { equipmentModelId: string; quantity: number },
  actorUserId: string,
): Promise<WarehouseCaseDetail> {
  await db.transaction(async (tx) => {
    const [caseRow] = await tx
      .select()
      .from(warehouseCases)
      .where(eq(warehouseCases.id, caseId))
      .limit(1)
      .for('update');
    if (!caseRow) {
      throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case não encontrado.');
    }
    if (caseRow.status === 'BAIXADO') {
      throw new HttpError(
        409,
        'WAREHOUSE_TERMINAL_STATUS',
        'Este case está baixado e não pode mais ser editado.',
      );
    }

    const [model] = await tx
      .select()
      .from(warehouseItemModels)
      .where(eq(warehouseItemModels.id, input.equipmentModelId))
      .limit(1)
      .for('update');
    if (!model) {
      throw new HttpError(
        404,
        'WAREHOUSE_ITEM_MODEL_NOT_FOUND',
        'Modelo de equipamento não encontrado.',
      );
    }
    if (model.warehouseId !== caseRow.warehouseId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Este modelo de equipamento pertence a outra unidade de armazém e não pode ser vinculado a este case.',
      );
    }
    if (model.itemKind !== 'EQUIPAMENTO') {
      throw new HttpError(
        400,
        'WAREHOUSE_ITEM_MODEL_INVALID',
        'Somente modelos de equipamento podem ser vinculados ao case.',
      );
    }
    if (model.trackByAsset) {
      throw new HttpError(
        409,
        'MODEL_TRACKING_MODE_INVALID',
        `O modelo "${model.name}" é controlado por código individual. Vincule as unidades físicas livres em vez de quantidade.`,
        { equipmentModelId: model.id },
      );
    }

    await assertNotAllocatedInField(tx, 'CASE', caseId);

    const [existing] = await tx
      .select()
      .from(warehouseCaseQuantityItems)
      .where(
        and(
          eq(warehouseCaseQuantityItems.caseId, caseId),
          eq(warehouseCaseQuantityItems.equipmentModelId, model.id),
        ),
      )
      .limit(1)
      .for('update');
    const currentQuantity = existing?.quantity ?? 0;
    const delta = input.quantity - currentQuantity;

    if (delta > 0) {
      if (caseRow.status !== 'DISPONIVEL') {
        throw new HttpError(
          409,
          'CASE_UNAVAILABLE_FOR_LINK',
          'Somente cases disponíveis podem receber quantidades de equipamentos.',
        );
      }
      const availability = await loadQuantityAvailabilityForModel(tx, model.id);
      const availableStandaloneStock =
        availability.availableForReservationQuantity;
      if (delta > availableStandaloneStock) {
        throw new HttpError(
          409,
          'INSUFFICIENT_STANDALONE_STOCK',
          `Não há unidades avulsas suficientes de "${model.name}" para colocar neste Case: ${availableStandaloneStock} unidade(s) avulsa(s) livre(s), solicitado aumentar ${delta} un. (quantidade atual neste Case: ${currentQuantity}).`,
          {
            availableStandaloneStock,
            requestedDelta: delta,
            currentCaseQuantity: currentQuantity,
            requestedQuantity: input.quantity,
            inCasesQuantity: availability.inCasesQuantity,
          },
        );
      }
    }

    const now = new Date();
    if (existing) {
      await tx
        .update(warehouseCaseQuantityItems)
        .set({ quantity: input.quantity, updatedAt: now })
        .where(eq(warehouseCaseQuantityItems.id, existing.id));
    } else {
      await tx.insert(warehouseCaseQuantityItems).values({
        caseId,
        equipmentModelId: model.id,
        quantity: input.quantity,
        updatedAt: now,
      });
    }

    await addWarehouseHistory(tx, {
      entityType: 'CASE',
      caseId,
      action: 'UPDATED',
      notes: `Quantidade de "${model.name}" vinculada ao case atualizada para ${input.quantity} un. (${delta >= 0 ? '+' : ''}${delta}).`,
      actorUserId,
    });
    await recalculateCaseIntegrity(tx, caseId);
  });

  return getWarehouseCaseDetail(caseId);
}

export async function deleteWarehouseCaseQuantityItem(
  caseId: string,
  equipmentModelId: string,
  actorUserId: string,
): Promise<WarehouseCaseDetail> {
  await db.transaction(async (tx) => {
    const [caseRow] = await tx
      .select()
      .from(warehouseCases)
      .where(eq(warehouseCases.id, caseId))
      .limit(1)
      .for('update');
    if (!caseRow) {
      throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case não encontrado.');
    }
    if (caseRow.status === 'BAIXADO') {
      throw new HttpError(
        409,
        'WAREHOUSE_TERMINAL_STATUS',
        'Este case está baixado e não pode mais ser editado.',
      );
    }
    await assertNotAllocatedInField(tx, 'CASE', caseId);

    const [existing] = await tx
      .select({
        link: warehouseCaseQuantityItems,
        modelName: warehouseItemModels.name,
      })
      .from(warehouseCaseQuantityItems)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseQuantityItems.equipmentModelId),
      )
      .where(
        and(
          eq(warehouseCaseQuantityItems.caseId, caseId),
          eq(
            warehouseCaseQuantityItems.equipmentModelId,
            equipmentModelId,
          ),
        ),
      )
      .limit(1)
      .for('update');
    if (!existing) {
      throw new HttpError(
        409,
        'WAREHOUSE_CASE_QUANTITY_ITEM_NOT_LINKED',
        'Este modelo não está vinculado por quantidade ao case informado.',
      );
    }

    await tx
      .delete(warehouseCaseQuantityItems)
      .where(eq(warehouseCaseQuantityItems.id, existing.link.id));
    await addWarehouseHistory(tx, {
      entityType: 'CASE',
      caseId,
      action: 'UPDATED',
      notes: `Vínculo de quantidade de "${existing.modelName}" removido do case (${existing.link.quantity} un. liberadas).`,
      actorUserId,
    });
    await recalculateCaseIntegrity(tx, caseId);
  });

  return getWarehouseCaseDetail(caseId);
}

export async function deleteWarehouseCase(
  caseId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [existing] = await db
    .select({
      item: warehouseCases,
      caseModelName: warehouseCaseModels.name,
    })
    .from(warehouseCases)
    .innerJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseCases.caseModelId),
    )
    .where(eq(warehouseCases.id, caseId))
    .limit(1);

  if (!existing) {
    throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case não encontrado.');
  }

  const { item: caseRow, caseModelName } = existing;

  try {
    await db.transaction(async (tx) => {
      const [activeAlloc] = await tx
        .select({ value: count() })
        .from(logisticsAllocations)
        .where(
          and(
            eq(logisticsAllocations.caseId, caseId),
            inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
          ),
        );

      if (Number(activeAlloc?.value ?? 0) > 0) {
        throw new HttpError(
          409,
          'DELETE_CONFLICT',
          `Não é possível excluir o case '${caseRow.caseCode}' porque ele está alocado ou em campo em um evento ativo.`,
        );
      }

      const [anyAlloc] = await tx
        .select({ value: count() })
        .from(logisticsAllocations)
        .where(eq(logisticsAllocations.caseId, caseId));

      if (Number(anyAlloc?.value ?? 0) > 0) {
        throw new HttpError(
          409,
          'DELETE_CONFLICT',
          `Não é possível excluir o case '${caseRow.caseCode}' porque ele possui ${Number(anyAlloc?.value ?? 0)} registro(s) de alocação em eventos. Exclua os eventos vinculados ou dê baixa no case.`,
        );
      }

      const linkedAssets = await tx
        .select({ id: warehouseAssets.id, assetCode: warehouseAssets.assetCode })
        .from(warehouseAssets)
        .where(eq(warehouseAssets.caseId, caseId));

      if (linkedAssets.length > 0) {
        const linkedAssetIds = linkedAssets.map((a) => a.id);
        const [activeChildAlloc] = await tx
          .select({ value: count() })
          .from(logisticsAllocations)
          .where(
            and(
              inArray(logisticsAllocations.assetId, linkedAssetIds),
              inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
            ),
          );

        if (Number(activeChildAlloc?.value ?? 0) > 0) {
          throw new HttpError(
            409,
            'DELETE_CONFLICT',
            `Não é possível excluir o case '${caseRow.caseCode}' porque um ou mais equipamentos internos estão alocados ou em campo.`,
          );
        }

        await tx
          .update(warehouseAssets)
          .set({ caseId: null, updatedAt: new Date() })
          .where(eq(warehouseAssets.caseId, caseId));
      }

      const quantityLinks = await tx
        .select({
          equipmentModelId: warehouseCaseQuantityItems.equipmentModelId,
          quantity: warehouseCaseQuantityItems.quantity,
        })
        .from(warehouseCaseQuantityItems)
        .where(eq(warehouseCaseQuantityItems.caseId, caseId));

      await tx
        .update(warehouseAssetHistory)
        .set({ relatedCaseId: null })
        .where(eq(warehouseAssetHistory.relatedCaseId, caseId));
      await tx
        .delete(warehouseAssetHistory)
        .where(eq(warehouseAssetHistory.caseId, caseId));
      await tx.delete(warehouseCases).where(eq(warehouseCases.id, caseId));

      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'equipment',
        entityType: 'warehouse_case',
        entityId: caseRow.id,
        snapshot: {
          id: caseRow.id,
          caseCode: caseRow.caseCode,
          nickname: caseRow.nickname,
          caseModelId: caseRow.caseModelId,
          caseModelName,
          status: caseRow.status,
          unlinkedAssetCodes: linkedAssets.map((a) => a.assetCode),
          releasedQuantityItems: quantityLinks,
        },
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o case '${caseRow.caseCode}' porque existem registros vinculados a ele.`,
      );
    }
    throw error;
  }
}
