import type {
  CaseCapacityShortage,
  WarehouseAsset,
  WarehouseAvailableAssetsQuery,
  WarehouseCase,
  WarehouseCaseAccessoriesUpdateRequest,
  WarehouseCaseBatchCreateRequest,
  WarehouseCaseDetail,
  WarehouseCaseExtraItem,
  WarehouseCaseLinkAssetsRequest,
  WarehouseCaseListQuery,
  WarehouseCaseMissingItem,
  WarehouseCaseType,
  WarehouseCaseUpdateRequest,
  WarehouseCasesResponse,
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
  warehouseCaseAccessories,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import {
  addWarehouseHistory,
  allocateWarehouseNumbers,
  formatWarehouseCode,
  getCaseModelOrThrow,
  getCategoryOrThrow,
  loadWarehouseHistory,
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
  linkedAccessoryCount: number;
  activeItemCount: number;
  expectedItemCount: number;
  expectedEquipmentCount: number;
  expectedAccessoryCount: number;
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
    linkedAccessoryCount: agg.linkedAccessoryCount,
    activeItemCount: agg.activeItemCount,
    expectedItemCount: agg.expectedItemCount,
    expectedEquipmentCount: agg.expectedEquipmentCount,
    expectedAccessoryCount: agg.expectedAccessoryCount,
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

  const [assetRows, accessoryRows, compositionRows] = await Promise.all([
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
        caseId: warehouseCaseAccessories.caseId,
        itemModelId: warehouseCaseAccessories.itemModelId,
        itemModelName: warehouseItemModels.name,
        currentQuantity: warehouseCaseAccessories.currentQuantity,
      })
      .from(warehouseCaseAccessories)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseAccessories.itemModelId),
      )
      .where(inArray(warehouseCaseAccessories.caseId, caseIds)),
    db
      .select({
        caseModelId: warehouseCaseModelItems.caseModelId,
        itemModelId: warehouseCaseModelItems.itemModelId,
        itemModelName: warehouseItemModels.name,
        itemModelKind: warehouseItemModels.itemKind,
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
  const availableAssetsByCaseModel = new Map<string, number>();
  const linkedAssetsByCase = new Map<
    string,
    Map<string, { name: string; kind: 'EQUIPAMENTO' | 'ACESSORIO'; count: number }>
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
      kind: row.itemModelKind as 'EQUIPAMENTO' | 'ACESSORIO',
      count: (current?.count ?? 0) + 1,
    });
    linkedAssetsByCase.set(row.caseId, byModel);
  }

  const accessoryByCaseModel = new Map<string, number>();
  const linkedAccessoriesByCase = new Map<
    string,
    Map<string, { name: string; quantity: number }>
  >();
  for (const row of accessoryRows) {
    accessoryByCaseModel.set(
      `${row.caseId}:${row.itemModelId}`,
      row.currentQuantity,
    );
    const byModel = linkedAccessoriesByCase.get(row.caseId) ?? new Map();
    byModel.set(row.itemModelId, {
      name: row.itemModelName,
      quantity: row.currentQuantity,
    });
    linkedAccessoriesByCase.set(row.caseId, byModel);
  }

  const compositionByModel = new Map<
    string,
    Array<{
      itemModelId: string;
      itemModelName: string;
      itemModelKind: 'EQUIPAMENTO' | 'ACESSORIO';
      expectedQuantity: number;
    }>
  >();
  for (const row of compositionRows) {
    const list = compositionByModel.get(row.caseModelId) ?? [];
    list.push({
      itemModelId: row.itemModelId,
      itemModelName: row.itemModelName,
      itemModelKind: row.itemModelKind as 'EQUIPAMENTO' | 'ACESSORIO',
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
    let expectedAccessoryCount = 0;
    let activeItemCount = 0;
    const missingItems: WarehouseCaseMissingItem[] = [];
    const extraItems: WarehouseCaseExtraItem[] = [];

    for (const line of composition) {
      expectedItemCount += line.expectedQuantity;
      if (line.itemModelKind === 'ACESSORIO') {
        expectedAccessoryCount += line.expectedQuantity;
      } else {
        expectedEquipmentCount += line.expectedQuantity;
      }

      const key = `${caseItem.id}:${line.itemModelId}`;
      const current =
        line.itemModelKind === 'ACESSORIO'
          ? (accessoryByCaseModel.get(key) ?? 0)
          : (availableAssetsByCaseModel.get(key) ?? 0);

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
      } else if (
        line.itemModelKind === 'ACESSORIO' &&
        current > line.expectedQuantity
      ) {
        extraItems.push({
          itemModelId: line.itemModelId,
          itemModelName: line.itemModelName,
          itemModelKind: line.itemModelKind,
          currentQuantity: current - line.expectedQuantity,
          expectedQuantity: line.expectedQuantity,
          reason: 'ABOVE_RECIPE',
        });
      }
    }

    const linkedAssets = linkedAssetsByCase.get(caseItem.id);
    if (linkedAssets) {
      for (const [itemModelId, asset] of linkedAssets) {
        if (compositionIds.has(itemModelId)) continue;
        extraItems.push({
          itemModelId,
          itemModelName: asset.name,
          itemModelKind: asset.kind,
          currentQuantity: asset.count,
          expectedQuantity: 0,
          reason: 'REMOVED_FROM_RECIPE',
        });
      }
    }

    const linkedAccessories = linkedAccessoriesByCase.get(caseItem.id);
    let linkedAccessoryCount = 0;
    if (linkedAccessories) {
      for (const [itemModelId, accessory] of linkedAccessories) {
        linkedAccessoryCount += accessory.quantity;
        if (compositionIds.has(itemModelId) || accessory.quantity <= 0) {
          continue;
        }
        extraItems.push({
          itemModelId,
          itemModelName: accessory.name,
          itemModelKind: 'ACESSORIO',
          currentQuantity: accessory.quantity,
          expectedQuantity: 0,
          reason: 'REMOVED_FROM_RECIPE',
        });
      }
    }

    extraItems.sort((a, b) => a.itemModelName.localeCompare(b.itemModelName));

    result.set(caseItem.id, {
      linkedAssetCount: totalAssetsByCase.get(caseItem.id) ?? 0,
      linkedAccessoryCount,
      activeItemCount,
      expectedItemCount,
      expectedEquipmentCount,
      expectedAccessoryCount,
      missingItems,
      extraItems,
    });
  }

  return result;
}

function emptyCaseAggregate(): CaseAggregate {
  return {
    linkedAssetCount: 0,
    linkedAccessoryCount: 0,
    activeItemCount: 0,
    expectedItemCount: 0,
    expectedEquipmentCount: 0,
    expectedAccessoryCount: 0,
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
      .orderBy(asc(warehouseCases.caseCode))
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
  const [composition, linkedRows, accessoryRows] = await Promise.all([
    db
      .select({
        id: warehouseCaseModelItems.id,
        itemModelId: warehouseCaseModelItems.itemModelId,
        itemModelName: warehouseItemModels.name,
        itemModelKind: warehouseItemModels.itemKind,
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
        itemModelId: warehouseCaseAccessories.itemModelId,
        currentQuantity: warehouseCaseAccessories.currentQuantity,
        notes: warehouseCaseAccessories.notes,
      })
      .from(warehouseCaseAccessories)
      .where(eq(warehouseCaseAccessories.caseId, caseId)),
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

  const accessoryMap = new Map(
    accessoryRows.map((row) => [row.itemModelId, row]),
  );

  return composition.map((line) => {
    const kind = line.itemModelKind as 'EQUIPAMENTO' | 'ACESSORIO';
    if (kind === 'ACESSORIO') {
      const acc = accessoryMap.get(line.itemModelId);
      const qty = acc?.currentQuantity ?? 0;
      return {
        ...line,
        itemModelKind: kind,
        linkedQuantity: qty,
        availableQuantity: qty,
        notes: acc?.notes ?? null,
      };
    }

    return {
      ...line,
      itemModelKind: kind,
      linkedQuantity: linkedMap.get(line.itemModelId) ?? 0,
      availableQuantity: availableMap.get(line.itemModelId) ?? 0,
      notes: null,
    };
  });
}

export async function getWarehouseCaseDetail(
  caseId: string,
): Promise<WarehouseCaseDetail> {
  const row = await loadCaseRow(caseId);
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
    history,
  };
}

export async function listWarehouseCaseAvailableAssets(
  caseId: string,
  query: WarehouseAvailableAssetsQuery,
): Promise<WarehouseAsset[]> {
  const row = await loadCaseRow(caseId);
  const composition = await db
    .select({
      itemModelId: warehouseCaseModelItems.itemModelId,
      itemModelKind: warehouseItemModels.itemKind,
      expectedQuantity: warehouseCaseModelItems.expectedQuantity,
    })
    .from(warehouseCaseModelItems)
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
    )
    .where(
      and(
        eq(warehouseCaseModelItems.caseModelId, row.case.caseModelId),
        eq(warehouseItemModels.itemKind, 'EQUIPAMENTO'),
      ),
    );

  const linkedRows = await db
    .select({ itemModelId: warehouseAssets.itemModelId, value: count() })
    .from(warehouseAssets)
    .where(eq(warehouseAssets.caseId, caseId))
    .groupBy(warehouseAssets.itemModelId);
  const linkedByModel = new Map(
    linkedRows.map((linked) => [linked.itemModelId, linked.value]),
  );

  const eligibleModelIds = composition
    .filter(
      (line) =>
        line.expectedQuantity - (linkedByModel.get(line.itemModelId) ?? 0) > 0,
    )
    .map((line) => line.itemModelId);

  if (eligibleModelIds.length === 0) return [];

  if (query.itemModelId && !eligibleModelIds.includes(query.itemModelId)) {
    return [];
  }

  const conditions = [
    isNull(warehouseAssets.caseId),
    ne(warehouseAssets.status, 'BAIXADO'),
    inArray(
      warehouseAssets.itemModelId,
      query.itemModelId ? [query.itemModelId] : eligibleModelIds,
    ),
  ];

  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouseAssets.assetCode, pattern),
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
    .orderBy(asc(warehouseAssets.assetCode))
    .limit(query.limit);

  return loadWarehouseAssetsByIds(idRows.map((item) => item.id));
}

export async function createWarehouseCasesBatch(
  input: WarehouseCaseBatchCreateRequest,
  actorUserId: string,
): Promise<WarehouseCase[]> {
  const createdIds = await db.transaction(async (tx) => {
    const caseModel = await getCaseModelOrThrow(tx, input.caseModelId);
    const category = await getCategoryOrThrow(tx, caseModel.categoryId);
    const warehouse = input.warehouseId
      ? await assertActiveWarehouse(tx, input.warehouseId)
      : null;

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
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      })
      .from(warehouseCaseModelItems)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
      )
      .where(eq(warehouseCaseModelItems.caseModelId, caseModel.id))
      .orderBy(asc(warehouseItemModels.name));

    const equipmentComposition = composition.filter(
      (line) => line.itemModelKind === 'EQUIPAMENTO',
    );
    const accessoryComposition = composition.filter(
      (line) => line.itemModelKind === 'ACESSORIO',
    );
    const equipmentModelIds = equipmentComposition.map(
      (line) => line.itemModelId,
    );

    if (equipmentModelIds.length > 0) {
      await lockEquipmentModelsForCapacity(tx, equipmentModelIds);
      const snapshots = await loadEquipmentCapacitySnapshots(
        tx,
        equipmentModelIds,
      );

      const shortages: CaseCapacityShortage[] = [];
      for (const line of equipmentComposition) {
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
        equipmentComposition.map((line) => [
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

      for (const asset of selectedRows) {
        await assertNotAllocatedInField(tx, 'ASSET', asset.id);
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
    for (const line of equipmentComposition) {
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
              isNull(warehouseAssets.caseId),
              ne(warehouseAssets.status, 'BAIXADO'),
              alreadyPickedIds.length > 0
                ? sql`${warehouseAssets.id} not in (${sql.join(
                    alreadyPickedIds.map((id) => sql`${id}`),
                    sql`, `,
                  )})`
                : undefined,
              sql`not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = ${warehouseAssets.id} and "la"."status" in ('ALOCADO', 'RETIRADO'))`,
            ),
          )
          .orderBy(
            ...(warehouse
              ? [
                  sql`case when ${warehouseAssets.warehouseId} = ${warehouse.id} then 0 when ${warehouseAssets.warehouseId} is null then 1 else 2 end asc`,
                ]
              : []),
            sql`case when ${warehouseAssets.status} = 'DISPONIVEL' then 0 else 1 end asc`,
            asc(warehouseAssets.assetCode),
          )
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

    const numbers = await allocateWarehouseNumbers(
      tx,
      category.id,
      'CASE',
      input.quantity,
    );

    const insertedCases = await tx
      .insert(warehouseCases)
      .values(
        numbers.map((number, index) => ({
          caseCode: formatWarehouseCode(category.prefix, number, 'CASE'),
          caseModelId: caseModel.id,
          warehouseId: warehouse?.id ?? null,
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

      for (const line of equipmentComposition) {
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
              ...(warehouse && asset.warehouseId !== warehouse.id
                ? { warehouseId: warehouse.id }
                : {}),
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

      if (accessoryComposition.length > 0) {
        await tx.insert(warehouseCaseAccessories).values(
          accessoryComposition.map((line) => ({
            caseId: caseRow.id,
            itemModelId: line.itemModelId,
            currentQuantity: line.expectedQuantity,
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

    let historyNote = warehouseChanged
      ? `Armazém alterado: ${fromWarehouseName ?? 'Sem armazém'} → ${
          toWarehouseName ?? 'Sem armazém'
        }.`
      : 'Dados cadastrais do case atualizados.';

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

    const compositionRows = await tx
      .select({
        itemModelId: warehouseCaseModelItems.itemModelId,
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      })
      .from(warehouseCaseModelItems)
      .where(eq(warehouseCaseModelItems.caseModelId, caseRow.caseModelId));
    const expectedByModel = new Map(
      compositionRows.map((row) => [row.itemModelId, row.expectedQuantity]),
    );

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

    const linkedRows = await tx
      .select({ itemModelId: warehouseAssets.itemModelId, value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.caseId, caseId))
      .groupBy(warehouseAssets.itemModelId);
    const linkedByModel = new Map(
      linkedRows.map((row) => [row.itemModelId, row.value]),
    );

    for (const asset of assets) {
      if (asset.caseId === caseId) continue;

      await assertNotAllocatedInField(tx, 'ASSET', asset.id);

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

      const expected = expectedByModel.get(asset.itemModelId);
      if (!expected) {
        throw new HttpError(
          409,
          'CASE_COMPOSITION_MISMATCH',
          `O equipamento ${asset.assetCode} não faz parte da composição deste case.`,
        );
      }

      const current = linkedByModel.get(asset.itemModelId) ?? 0;
      if (current + 1 > expected) {
        throw new HttpError(
          409,
          'CASE_CAPACITY_EXCEEDED',
          `A quantidade esperada de ${asset.itemModelId} neste case já foi atingida.`,
        );
      }

      linkedByModel.set(asset.itemModelId, current + 1);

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
  const [caseRow] = await executor
    .select()
    .from(warehouseCases)
    .where(eq(warehouseCases.caseCode, caseCode))
    .limit(1);
  return caseRow ?? null;
}

export async function updateWarehouseCaseAccessories(
  caseId: string,
  input: WarehouseCaseAccessoriesUpdateRequest,
  actorUserId: string,
): Promise<WarehouseCaseDetail> {
  await db.transaction(async (tx) => {
    const caseRow = await assertCaseNotTerminal(tx, caseId);
    await tx
      .select({ id: warehouseCases.id })
      .from(warehouseCases)
      .where(eq(warehouseCases.id, caseId))
      .limit(1)
      .for('update');

    await assertNotAllocatedInField(tx, 'CASE', caseId);

    const compositionAccessories = await tx
      .select({
        itemModelId: warehouseCaseModelItems.itemModelId,
        itemModelName: warehouseItemModels.name,
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      })
      .from(warehouseCaseModelItems)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
      )
      .where(
        and(
          eq(warehouseCaseModelItems.caseModelId, caseRow.caseModelId),
          eq(warehouseItemModels.itemKind, 'ACESSORIO'),
        ),
      );

    const allowedMap = new Map(
      compositionAccessories.map((line) => [line.itemModelId, line]),
    );
    const existingAccessories = await tx
      .select({
        itemModelId: warehouseCaseAccessories.itemModelId,
        itemModelName: warehouseItemModels.name,
        currentQuantity: warehouseCaseAccessories.currentQuantity,
      })
      .from(warehouseCaseAccessories)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseAccessories.itemModelId),
      )
      .where(eq(warehouseCaseAccessories.caseId, caseId));
    const existingMap = new Map(
      existingAccessories.map((line) => [line.itemModelId, line]),
    );

    const seen = new Set<string>();
    const summaryParts: string[] = [];

    for (const item of input.items) {
      if (seen.has(item.itemModelId)) continue;
      seen.add(item.itemModelId);

      const allowed = allowedMap.get(item.itemModelId);
      const existing = existingMap.get(item.itemModelId);
      if (!allowed && !existing) {
        throw new HttpError(
          409,
          'CASE_ACCESSORY_NOT_IN_COMPOSITION',
          'Um ou mais acessórios informados não pertencem à receita deste modelo de case.',
        );
      }

      await tx
        .insert(warehouseCaseAccessories)
        .values({
          caseId,
          itemModelId: item.itemModelId,
          currentQuantity: item.currentQuantity,
          notes: item.notes ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            warehouseCaseAccessories.caseId,
            warehouseCaseAccessories.itemModelId,
          ],
          set: {
            currentQuantity: item.currentQuantity,
            notes: item.notes ?? null,
            updatedAt: new Date(),
          },
        });

      summaryParts.push(
        allowed
          ? `${allowed.itemModelName}: ${item.currentQuantity}/${allowed.expectedQuantity}`
          : `${existing?.itemModelName ?? 'Acessório removido da receita'}: ${item.currentQuantity} (fora da receita)`,
      );
    }

    if (summaryParts.length > 0) {
      await addWarehouseHistory(tx, {
        entityType: 'CASE',
        caseId,
        action: 'UPDATED',
        notes: `Conferência de acessórios internos (${summaryParts.join(', ')}).`,
        actorUserId,
      });
    }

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

      await tx
        .delete(warehouseCaseAccessories)
        .where(eq(warehouseCaseAccessories.caseId, caseId));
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
