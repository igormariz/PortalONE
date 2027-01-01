import type {
  CaseCapacityShortage,
  WarehouseCaseIntegrityNotification,
  WarehouseCaseModel,
  WarehouseCaseModelCreateRequest,
  WarehouseCaseModelItem,
  WarehouseCaseModelUpdateRequest,
  WarehouseCaseModelUpdateResponse,
  WarehouseCaseRemovedRecipeItem,
  WarehouseCaseType,
  WarehouseEquipmentMode,
  WarehouseItemKind,
  WarehouseItemModel,
  WarehouseItemModelCreateRequest,
  WarehouseItemModelDetail,
  WarehouseItemModelUpdateRequest,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  auditLogs,
  eventEquipmentListItems,
  eventEquipmentLists,
  eventEquipmentListItemUnits,
  events,
  logisticsAllocations,
  logisticsBulkCheckouts,
  logisticsDemands,
  warehouseAssetHistory,
  warehouseAssets,
  warehouseBundleItems,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouseMaintenanceOrders,
  warehouseReturnChecks,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { removeWarehouseImage } from './warehouse-media.service.js';
import {
  computeMaxCreatableCases,
  emptyEquipmentCapacitySnapshot,
  loadEquipmentCapacitySnapshots,
  lockEquipmentModelsForCapacity,
} from './warehouse-capacity.service.js';
import {
  getCaseModelOrThrow,
  getCategoryOrThrow,
  getItemModelOrThrow,
  nextWarehouseCodes,
  toNullableNumber,
  type WarehouseDb,
} from './warehouse-shared.service.js';
import { loadQuantityAvailability } from './warehouse-quantity.service.js';
import { recalculateCaseIntegrity } from './warehouse-state.service.js';
import { loadWarehouseCasesByIds } from './warehouse-cases.service.js';

type ItemModelRow = {
  itemModel: typeof warehouseItemModels.$inferSelect;
  categoryName: string;
  categoryPrefix: string;
  categoryColor: string;
  unitName: string | null;
  unitType: string | null;
};

async function loadAssetCountsByModel(itemModelIds: string[]) {
  const uniqueIds = [...new Set(itemModelIds)];
  const map = new Map<
    string,
    { total: number; available: number; maintenance: number; damaged: number; retired: number }
  >();

  if (uniqueIds.length === 0) return map;

  const rows = await db
    .select({
      itemModelId: warehouseAssets.itemModelId,
      status: warehouseAssets.status,
      value: count(),
    })
    .from(warehouseAssets)
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseAssets.itemModelId),
    )
    .where(
      and(
        inArray(warehouseAssets.itemModelId, uniqueIds),
        sql`${warehouseAssets.warehouseId} is not distinct from ${warehouseItemModels.warehouseId}`,
      ),
    )
    .groupBy(warehouseAssets.itemModelId, warehouseAssets.status);

  for (const id of uniqueIds) {
    map.set(id, {
      total: 0,
      available: 0,
      maintenance: 0,
      damaged: 0,
      retired: 0,
    });
  }

  for (const row of rows) {
    const counts = map.get(row.itemModelId);
    if (!counts) continue;
    if (row.status === 'BAIXADO') {
      counts.retired += row.value;
      continue;
    }
    counts.total += row.value;
    if (row.status === 'DISPONIVEL') counts.available += row.value;
    if (row.status === 'MANUTENCAO') counts.maintenance += row.value;
    if (row.status === 'AVARIADO') counts.damaged += row.value;
  }

  return map;
}

function toItemModel(
  row: ItemModelRow,
  counts: {
    total: number;
    available: number;
    maintenance: number;
    damaged: number;
    retired: number;
  },
  availableStockQuantity = 0,
): WarehouseItemModel {
  return {
    id: row.itemModel.id,
    categoryId: row.itemModel.categoryId,
    categoryName: row.categoryName,
    categoryPrefix: row.categoryPrefix,
    categoryColor: row.categoryColor,
    warehouseId: row.itemModel.warehouseId,
    unitId: row.itemModel.warehouseId,
    unitName: row.unitName,
    unitType: row.unitType as WarehouseItemModel['unitType'],
    name: row.itemModel.name,
    brand: row.itemModel.brand,
    modelCode: row.itemModel.modelCode,
    itemKind: row.itemModel.itemKind as WarehouseItemModel['itemKind'],
    equipmentMode: row.itemModel.equipmentMode as WarehouseEquipmentMode,
    trackByAsset: row.itemModel.trackByAsset,
    bulkCode: row.itemModel.bulkCode,
    code: row.itemModel.bulkCode,
    qrPayload: row.itemModel.bulkCode,
    bulkStockQuantity: row.itemModel.bulkStockQuantity,
    availableStockQuantity,
    description: row.itemModel.description,
    weightKg: toNullableNumber(row.itemModel.weightKg),
    heightCm: toNullableNumber(row.itemModel.heightCm),
    lengthCm: toNullableNumber(row.itemModel.lengthCm),
    widthCm: toNullableNumber(row.itemModel.widthCm),
    powerWatts: row.itemModel.powerWatts,
    imagePath: row.itemModel.imagePath,
    thumbPath: row.itemModel.thumbPath,
    isActive: row.itemModel.isActive,
    assetCounts: counts,
    createdAt: row.itemModel.createdAt.toISOString(),
    updatedAt: row.itemModel.updatedAt.toISOString(),
  };
}

async function loadItemModelRows(
  query: {
    categoryId?: string;
    q?: string;
    isActive?: 'all' | 'true' | 'false';
    itemKind?: WarehouseItemKind;
    equipmentMode?: WarehouseEquipmentMode;
    trackByAsset?: boolean;
    limit?: number;
    pageSize?: number;
  },
  ids?: string[],
  unitId?: string,
): Promise<ItemModelRow[]> {
  const conditions = [];
  if (ids) conditions.push(inArray(warehouseItemModels.id, ids));
  if (unitId) conditions.push(eq(warehouseItemModels.warehouseId, unitId));
  if (query.categoryId) conditions.push(eq(warehouseItemModels.categoryId, query.categoryId));
  if (query.isActive === 'true') conditions.push(eq(warehouseItemModels.isActive, true));
  if (query.isActive === 'false') conditions.push(eq(warehouseItemModels.isActive, false));
  if (query.itemKind) {
    conditions.push(eq(warehouseItemModels.itemKind, query.itemKind));
  }
  if (query.equipmentMode) {
    conditions.push(eq(warehouseItemModels.equipmentMode, query.equipmentMode));
  }
  if (query.trackByAsset !== undefined) {
    conditions.push(eq(warehouseItemModels.trackByAsset, query.trackByAsset));
  }
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouseItemModels.name, pattern),
        ilike(warehouseItemModels.brand, pattern),
        ilike(warehouseItemModels.modelCode, pattern),
        ilike(warehouseItemModels.bulkCode, pattern),
        ilike(warehouseCategories.name, pattern),
        ilike(warehouseCategories.prefix, pattern),
      )!,
    );
  }

  const statement = db
    .select({
      itemModel: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryPrefix: warehouseCategories.prefix,
      categoryColor: warehouseCategories.color,
      unitName: warehouses.name,
      unitType: warehouses.unitType,
    })
    .from(warehouseItemModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseItemModels.warehouseId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(warehouseCategories.name), asc(warehouseItemModels.name));

  const limit = query.limit ?? query.pageSize;
  return limit ? statement.limit(limit) : statement;
}

export async function listWarehouseItemModels(query: {
  categoryId?: string;
  q?: string;
  isActive?: 'all' | 'true' | 'false';
  itemKind?: WarehouseItemKind;
  equipmentMode?: WarehouseEquipmentMode;
  trackByAsset?: boolean;
  limit?: number;
  pageSize?: number;
}, unitId?: string): Promise<WarehouseItemModel[]> {
  const rows = await loadItemModelRows(query, undefined, unitId);
  const modelIds = rows.map((row) => row.itemModel.id);
  const [counts, availability] = await Promise.all([
    loadAssetCountsByModel(modelIds),
    loadQuantityAvailability(db, modelIds),
  ]);

  return rows.map((row) =>
    toItemModel(
      row,
      counts.get(row.itemModel.id) ?? {
        total: 0,
        available: 0,
        maintenance: 0,
        damaged: 0,
        retired: 0,
      },
      row.itemModel.trackByAsset
        ? 0
        : (availability.get(row.itemModel.id)?.availableStockQuantity ?? 0),
    ),
  );
}

export async function getWarehouseItemModel(id: string, unitId?: string): Promise<WarehouseItemModel> {
  const rows = await loadItemModelRows({ isActive: 'all' }, [id], unitId);
  const row = rows[0];

  if (!row) {
    throw new HttpError(
      404,
      'WAREHOUSE_ITEM_MODEL_NOT_FOUND',
      'Modelo de item não encontrado.',
    );
  }

  const [counts, availability] = await Promise.all([
    loadAssetCountsByModel([id]),
    loadQuantityAvailability(db, [id]),
  ]);
  return toItemModel(
    row,
    counts.get(id) ?? {
      total: 0,
      available: 0,
      maintenance: 0,
      damaged: 0,
      retired: 0,
    },
    row.itemModel.trackByAsset
      ? 0
      : (availability.get(id)?.availableStockQuantity ?? 0),
  );
}

export async function getWarehouseItemModelDetail(
  id: string,
  unitId?: string,
): Promise<WarehouseItemModelDetail> {
  const base = await getWarehouseItemModel(id, unitId);
  const assetUnitCondition = base.warehouseId
    ? eq(warehouseAssets.warehouseId, base.warehouseId)
    : isNull(warehouseAssets.warehouseId);
  const linkedCaseUnitCondition = base.warehouseId
    ? eq(warehouseCaseModels.warehouseId, base.warehouseId)
    : isNull(warehouseCaseModels.warehouseId);

  const [summaryRows, linkedCaseRows] = await Promise.all([
    db
      .select({
        totalAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} <> 'BAIXADO')::int`,
        availableAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} = 'DISPONIVEL' and not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" in ('ALOCADO', 'RETIRADO')))::int`,
        allocatedAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} <> 'BAIXADO' and exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" = 'ALOCADO') and not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" = 'RETIRADO'))::int`,
        checkedOutAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} <> 'BAIXADO' and exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" = 'RETIRADO'))::int`,
        maintenanceAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} = 'MANUTENCAO')::int`,
        damagedAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} = 'AVARIADO')::int`,
        retiredAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} = 'BAIXADO')::int`,
        linkedToCaseAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} <> 'BAIXADO' and ${warehouseAssets.caseId} is not null)::int`,
        unlinkedActiveAssets: sql<number>`count(*) filter (where ${warehouseAssets.status} <> 'BAIXADO' and ${warehouseAssets.caseId} is null)::int`,
      })
      .from(warehouseAssets)
      .where(and(eq(warehouseAssets.itemModelId, id), assetUnitCondition)),
    db
      .select({
        id: warehouseCaseModels.id,
        name: warehouseCaseModels.name,
        codePrefix: warehouseCategories.prefix,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        requiredQuantity: warehouseCaseModelItems.expectedQuantity,
        isActive: warehouseCaseModels.isActive,
        activeCaseCount: sql<number>`(select count(*)::int from "warehouse_cases" "wc" where "wc"."case_model_id" = "warehouse_case_models"."id" and "wc"."status" <> 'BAIXADO')`,
      })
      .from(warehouseCaseModelItems)
      .innerJoin(
        warehouseCaseModels,
        eq(warehouseCaseModels.id, warehouseCaseModelItems.caseModelId),
      )
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseCaseModels.categoryId),
      )
      .where(
        and(
          eq(warehouseCaseModelItems.itemModelId, id),
          linkedCaseUnitCondition,
        ),
      )
      .orderBy(desc(warehouseCaseModels.isActive), asc(warehouseCaseModels.name)),
  ]);

  const rawSummary = summaryRows[0];

  return {
    ...base,
    codePrefix: base.categoryPrefix,
    notes: base.description,
    summary: {
      totalAssets: Number(rawSummary?.totalAssets ?? 0),
      availableAssets: Number(rawSummary?.availableAssets ?? 0),
      allocatedAssets: Number(rawSummary?.allocatedAssets ?? 0),
      checkedOutAssets: Number(rawSummary?.checkedOutAssets ?? 0),
      maintenanceAssets: Number(rawSummary?.maintenanceAssets ?? 0),
      damagedAssets: Number(rawSummary?.damagedAssets ?? 0),
      retiredAssets: Number(rawSummary?.retiredAssets ?? 0),
      linkedToCaseAssets: Number(rawSummary?.linkedToCaseAssets ?? 0),
      unlinkedActiveAssets: Number(rawSummary?.unlinkedActiveAssets ?? 0),
    },
    linkedCaseModels: linkedCaseRows.map((row) => ({
      id: row.id,
      name: row.name,
      codePrefix: row.codePrefix,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      requiredQuantity: row.requiredQuantity,
      activeCaseCount: Number(row.activeCaseCount ?? 0),
      isActive: row.isActive,
    })),
  };
}

export async function createWarehouseItemModel(
  input: WarehouseItemModelCreateRequest,
  unitId: string,
): Promise<WarehouseItemModel> {
  if (input.warehouseId && input.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Não é possível criar um modelo de equipamento em outra unidade.',
    );
  }
  await getCategoryOrThrow(db, input.categoryId);
  const equipmentMode: WarehouseEquipmentMode = input.equipmentMode ?? 'INDIVIDUAL';
  const trackByAsset =
    equipmentMode === 'EM_CASE' ? true : input.trackByAsset;
  const bulkStockQuantity =
    equipmentMode === 'EM_CASE' || trackByAsset ? 0 : input.bulkStockQuantity;

  const createdId = await db.transaction(async (tx) => {
    let bulkCode: string | null = null;
    if (!trackByAsset) {
      const [generated] = await nextWarehouseCodes(tx, 1);
      bulkCode = generated ?? null;
      if (!bulkCode) {
        throw new HttpError(
          500,
          'WAREHOUSE_CODE_GENERATION_FAILED',
          'Não foi possível gerar o código único do modelo.',
        );
      }
    }
    const [created] = await tx
      .insert(warehouseItemModels)
      .values({
        categoryId: input.categoryId,
        warehouseId: unitId,
        name: input.name,
        brand: input.brand ?? null,
        modelCode: input.modelCode ?? null,
        itemKind: input.itemKind,
        equipmentMode,
        trackByAsset,
        bulkCode,
        bulkStockQuantity,
        description: input.description ?? null,
        weightKg: input.weightKg === null || input.weightKg === undefined
          ? null
          : String(input.weightKg),
        heightCm:
          input.heightCm === null || input.heightCm === undefined
            ? null
            : String(input.heightCm),
        lengthCm:
          input.lengthCm === null || input.lengthCm === undefined
            ? null
            : String(input.lengthCm),
        widthCm:
          input.widthCm === null || input.widthCm === undefined
            ? null
            : String(input.widthCm),
        powerWatts: input.powerWatts ?? null,
        updatedAt: new Date(),
      })
      .returning({ id: warehouseItemModels.id });

    if (!created) throw new Error('Unable to create warehouse item model');
    return created.id;
  });

  return getWarehouseItemModel(createdId, unitId);
}

type ModelConversionResult = {
  deletedIndividualUnitsCount: number;
  newStockQuantity: number;
  bulkCode: string;
};

type ModelConversionAuditContext = {
  actorUserId: string | null;
  ipAddress: string | null;
};

async function assertBulkToAssetChangeAllowed(
  executor: WarehouseDb,
  itemModel: typeof warehouseItemModels.$inferSelect,
): Promise<void> {
  const [activeBulk] = await executor
    .select({ id: logisticsBulkCheckouts.id })
    .from(logisticsBulkCheckouts)
    .where(
      and(
        eq(logisticsBulkCheckouts.itemModelId, itemModel.id),
        gt(logisticsBulkCheckouts.checkedOutQuantity, 0),
      ),
    )
    .limit(1);

  if (activeBulk) {
    throw new HttpError(
      409,
      'MODEL_TRACKING_MODE_LOCKED',
      'Este modelo possui saídas por quantidade em aberto e não pode passar a ser controlado por código individual.',
    );
  }
}

async function convertItemModelToQuantity(
  executor: WarehouseDb,
  itemModel: typeof warehouseItemModels.$inferSelect,
  params: {
    confirm: boolean;
    requestedStockQuantity: number | undefined;
    targetEquipmentMode: WarehouseEquipmentMode;
  },
): Promise<ModelConversionResult> {
  const modelAssetScope = itemModel.warehouseId
    ? and(
        eq(warehouseAssets.itemModelId, itemModel.id),
        eq(warehouseAssets.warehouseId, itemModel.warehouseId),
      )
    : and(
        eq(warehouseAssets.itemModelId, itemModel.id),
        isNull(warehouseAssets.warehouseId),
      );

  const compositionRows = await executor
    .select({
      id: warehouseCaseModels.id,
      name: warehouseCaseModels.name,
    })
    .from(warehouseCaseModelItems)
    .innerJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseCaseModelItems.caseModelId),
    )
    .where(eq(warehouseCaseModelItems.itemModelId, itemModel.id));

  const assets = await executor
    .select({
      id: warehouseAssets.id,
      assetCode: warehouseAssets.assetCode,
      status: warehouseAssets.status,
      caseId: warehouseAssets.caseId,
    })
    .from(warehouseAssets)
    .where(modelAssetScope)
    .for('update');

  const linkedCaseIds = [
    ...new Set(
      assets
        .map((asset) => asset.caseId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const linkedCases =
    linkedCaseIds.length > 0
      ? await executor
          .select({ id: warehouseCases.id, caseCode: warehouseCases.caseCode })
          .from(warehouseCases)
          .where(inArray(warehouseCases.id, linkedCaseIds))
      : [];

  if (compositionRows.length > 0 || linkedCaseIds.length > 0) {
    const reasons: string[] = [];
    const uniqueComposition = [
      ...new Map(compositionRows.map((row) => [row.id, row])).values(),
    ];
    if (uniqueComposition.length > 0) {
      const names = uniqueComposition.slice(0, 3).map((row) => row.name);
      reasons.push(
        `faz parte da composição de ${uniqueComposition.length} modelo(s) de Case${names.length > 0 ? ` (${names.join(', ')})` : ''}`,
      );
    }
    if (linkedCases.length > 0) {
      const codes = linkedCases
        .map((row) => row.caseCode)
        .sort()
        .slice(0, 3);
      reasons.push(
        `possui ${linkedCases.length} Case(s) físico(s) com unidades vinculadas${codes.length > 0 ? ` (${codes.join(', ')})` : ''}`,
      );
    }
    throw new HttpError(
      409,
      'MODEL_CONVERSION_BLOCKED_BY_CASE',
      `Este modelo não pode ser convertido para controle por quantidade porque ${reasons.join(' e ')}. Desvincule o modelo dos Cases antes de converter.`,
      {
        caseModelCount: uniqueComposition.length,
        physicalCaseCount: linkedCases.length,
      },
    );
  }

  const assetIds = assets.map((asset) => asset.id);
  if (assetIds.length > 0) {
    const [activeAllocations, activeSeparationRows, openOrders] =
      await Promise.all([
        executor
          .select({
            id: logisticsAllocations.id,
            eventName: events.name,
          })
          .from(logisticsAllocations)
          .innerJoin(
            events,
            eq(events.id, logisticsAllocations.eventId),
          )
          .where(
            and(
              inArray(logisticsAllocations.assetId, assetIds),
              inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
            ),
          ),
        executor
          .select({ listId: eventEquipmentLists.id })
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
              inArray(eventEquipmentListItemUnits.equipmentUnitId, assetIds),
              inArray(eventEquipmentLists.status, ['SENT', 'IN_SEPARATION']),
            ),
          ),
        executor
          .select({ orderCode: warehouseMaintenanceOrders.orderCode })
          .from(warehouseMaintenanceOrders)
          .where(
            and(
              inArray(warehouseMaintenanceOrders.assetId, assetIds),
              inArray(warehouseMaintenanceOrders.status, [
                'OPEN',
                'IN_PROGRESS',
              ]),
            ),
          ),
      ]);

    const separationListIds = [
      ...new Set(activeSeparationRows.map((row) => row.listId)),
    ];
    if (activeAllocations.length > 0 || separationListIds.length > 0) {
      const reasons: string[] = [];
      if (activeAllocations.length > 0) {
        const eventNames = [
          ...new Set(
            activeAllocations
              .map((row) => row.eventName)
              .filter((name): name is string => Boolean(name)),
          ),
        ];
        reasons.push(
          `possui ${activeAllocations.length} unidade(s) alocada(s) ou em campo em evento ainda não devolvida(s)${eventNames.length > 0 ? ` (${eventNames.slice(0, 3).join(', ')})` : ''}`,
        );
      }
      if (separationListIds.length > 0) {
        reasons.push(
          `está em separação em andamento em ${separationListIds.length} lista(s) de equipamentos`,
        );
      }
      throw new HttpError(
        409,
        'MODEL_CONVERSION_BLOCKED_BY_ALLOCATION',
        `Este modelo não pode ser convertido para controle por quantidade porque ${reasons.join(' e ')}. Finalize a devolução ou a separação antes de converter.`,
        {
          activeAllocationsCount: activeAllocations.length,
          activeSeparationListCount: separationListIds.length,
        },
      );
    }

    if (openOrders.length > 0) {
      const orderCodes = [
        ...new Set(openOrders.map((row) => row.orderCode)),
      ].sort();
      throw new HttpError(
        409,
        'MODEL_CONVERSION_BLOCKED_BY_MAINTENANCE',
        `Este modelo não pode ser convertido para controle por quantidade porque possui ordem(ns) de serviço em aberto: ${orderCodes.join(', ')}. Finalize ou cancele a manutenção antes de converter.`,
        { maintenanceOrderCodes: orderCodes },
      );
    }
  }

  if (params.targetEquipmentMode === 'EM_CASE') {
    throw new HttpError(
      409,
      'MODEL_TRACKING_MODE_LOCKED',
      'Equipamentos do tipo Em Case exigem controle por código individual no Armazém.',
    );
  }

  const registeredUnitsCount = assets.length;
  const suggestedStockQuantity = assets.filter(
    (asset) => asset.status !== 'BAIXADO',
  ).length;

  if (registeredUnitsCount > 0 && !params.confirm) {
    throw new HttpError(
      409,
      'MODEL_CONVERSION_CONFIRMATION_REQUIRED',
      `Este modelo possui ${registeredUnitsCount} equipamento(s) individual(is) cadastrado(s). Ao confirmar, esses cadastros individuais (e seus códigos/QR Codes) serão excluídos e o modelo passará a ser controlado por quantidade única em estoque (Nome × Quantidade). Saldo sugerido: ${suggestedStockQuantity}.`,
      { registeredUnitsCount, suggestedStockQuantity },
    );
  }

  const newStockQuantity =
    params.requestedStockQuantity ?? itemModel.bulkStockQuantity ?? 0;
  if (!Number.isInteger(newStockQuantity) || newStockQuantity < 0) {
    throw new HttpError(
      400,
      'WAREHOUSE_STOCK_QUANTITY_INVALID',
      'Informe a quantidade total em estoque como inteiro maior ou igual a zero.',
    );
  }

  if (assetIds.length > 0) {
    await executor
      .update(warehouseReturnChecks)
      .set({ assetId: null })
      .where(inArray(warehouseReturnChecks.assetId, assetIds));
    await executor
      .update(warehouseMaintenanceOrders)
      .set({ assetId: null })
      .where(
        and(
          inArray(warehouseMaintenanceOrders.assetId, assetIds),
          inArray(warehouseMaintenanceOrders.status, [
            'RESOLVED',
            'DISCARDED',
          ]),
        ),
      );
    await executor
      .update(logisticsAllocations)
      .set({ assetId: null, updatedAt: new Date() })
      .where(
        and(
          inArray(logisticsAllocations.assetId, assetIds),
          inArray(logisticsAllocations.status, [
            'DEVOLVIDO',
            'AVARIADO',
            'CANCELADO',
          ]),
        ),
      );
    await executor
      .update(eventEquipmentListItemUnits)
      .set({ equipmentUnitId: null })
      .where(inArray(eventEquipmentListItemUnits.equipmentUnitId, assetIds));
    await executor
      .delete(warehouseAssetHistory)
      .where(inArray(warehouseAssetHistory.assetId, assetIds));
    await executor
      .delete(warehouseAssets)
      .where(inArray(warehouseAssets.id, assetIds));
  }

  let bulkCode = itemModel.bulkCode;
  if (!bulkCode) {
    const [generated] = await nextWarehouseCodes(executor, 1);
    if (!generated) {
      throw new HttpError(
        500,
        'WAREHOUSE_CODE_GENERATION_FAILED',
        'Não foi possível gerar o código único do modelo.',
      );
    }
    bulkCode = generated;
  }

  return {
    deletedIndividualUnitsCount: registeredUnitsCount,
    newStockQuantity,
    bulkCode,
  };
}

async function assertEquipmentModeChangeAllowed(
  executor: WarehouseDb,
  itemModel: typeof warehouseItemModels.$inferSelect,
  nextEquipmentMode: WarehouseEquipmentMode,
): Promise<void> {
  if (itemModel.equipmentMode === nextEquipmentMode) return;

  if (nextEquipmentMode === 'INDIVIDUAL') {
    const [compositionCount] = await executor
      .select({ value: count() })
      .from(warehouseCaseModelItems)
      .where(eq(warehouseCaseModelItems.itemModelId, itemModel.id));
    if ((compositionCount?.value ?? 0) > 0) {
      throw new HttpError(
        409,
        'MODEL_EQUIPMENT_MODE_LOCKED',
        'Este equipamento faz parte da receita de um ou mais Modelos de Case e não pode ser alterado para Individual.',
      );
    }

    const [linkedAssetCount] = await executor
      .select({ value: count() })
      .from(warehouseAssets)
      .where(
        and(
          eq(warehouseAssets.itemModelId, itemModel.id),
          isNotNull(warehouseAssets.caseId),
        ),
      );
    if ((linkedAssetCount?.value ?? 0) > 0) {
      throw new HttpError(
        409,
        'MODEL_EQUIPMENT_MODE_LOCKED',
        'Existem unidades deste equipamento vinculadas a Cases físicos. Desvincule-as antes de alterar para Individual.',
      );
    }
    return;
  }

  // Switching INDIVIDUAL -> EM_CASE
  if (!itemModel.trackByAsset) {
    throw new HttpError(
      409,
      'MODEL_EQUIPMENT_MODE_LOCKED',
      'Modelos controlados por quantidade não podem ser alterados para Em Case. Equipamentos em case exigem controle por código individual.',
    );
  }

  const [bundleCount] = await executor
    .select({ value: count() })
    .from(warehouseBundleItems)
    .where(eq(warehouseBundleItems.itemModelId, itemModel.id));
  if ((bundleCount?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'MODEL_EQUIPMENT_MODE_LOCKED',
      'Este equipamento está presente em um ou mais Kits e não pode ser alterado para Em Case. Remova-o dos Kits primeiro.',
    );
  }

  const [activeDemandCount] = await executor
    .select({ value: count() })
    .from(logisticsDemands)
    .innerJoin(events, eq(events.id, logisticsDemands.eventId))
    .where(
      and(
        eq(logisticsDemands.itemModelId, itemModel.id),
        sql`${events.status} not in ('FINALIZADO', 'CANCELADO')`,
      ),
    );
  if ((activeDemandCount?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'MODEL_EQUIPMENT_MODE_LOCKED',
      'Este equipamento possui reservas avulsas em eventos ativos e não pode ser alterado para Em Case.',
    );
  }
}

export async function updateWarehouseItemModel(
  id: string,
  input: WarehouseItemModelUpdateRequest,
  unitId?: string,
  auditContext?: ModelConversionAuditContext,
): Promise<WarehouseItemModel> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(warehouseItemModels)
      .where(eq(warehouseItemModels.id, id))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new HttpError(
        404,
        'WAREHOUSE_ITEM_MODEL_NOT_FOUND',
        'Modelo de item não encontrado.',
      );
    }

    if (unitId !== undefined && existing.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Este modelo de equipamento pertence a outra unidade de armazém.',
      );
    }
    if (input.warehouseId !== undefined && input.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Não é possível mover um modelo de equipamento para outra unidade.',
      );
    }

    if (input.categoryId && input.categoryId !== existing.categoryId) {
      await getCategoryOrThrow(tx, input.categoryId);
    }

    const nextItemKind = (input.itemKind ??
      existing.itemKind) as WarehouseItemKind;
    const existingEquipmentMode =
      existing.equipmentMode as WarehouseEquipmentMode;
    const nextEquipmentMode =
      input.equipmentMode ?? existingEquipmentMode;
    const requestedStockQuantity =
      input.bulkStockQuantity ?? input.stockQuantity;
    let nextTrackByAsset = existing.trackByAsset;
    let nextBulkStockQuantity =
      requestedStockQuantity ?? existing.bulkStockQuantity;
    let nextBulkCode: string | null = existing.bulkCode;
    let conversionResult: ModelConversionResult | null = null;

    if (existing.trackByAsset && input.trackByAsset === false) {
      conversionResult = await convertItemModelToQuantity(tx, existing, {
        confirm: input.confirmConvertToQuantity === true,
        requestedStockQuantity,
        targetEquipmentMode: nextEquipmentMode,
      });
      nextTrackByAsset = false;
      nextBulkStockQuantity = conversionResult.newStockQuantity;
      nextBulkCode = conversionResult.bulkCode;
    } else {
      if (nextEquipmentMode !== existingEquipmentMode) {
        await assertEquipmentModeChangeAllowed(tx, existing, nextEquipmentMode);
      }

      if (nextEquipmentMode === 'EM_CASE') {
        if (input.trackByAsset === false) {
          throw new HttpError(
            409,
            'MODEL_TRACKING_MODE_LOCKED',
            'Equipamentos do tipo Em Case exigem controle por código individual no Armazém.',
          );
        }
        nextTrackByAsset = true;
        nextBulkStockQuantity = 0;
      } else {
        nextTrackByAsset = input.trackByAsset ?? existing.trackByAsset;
        if (nextTrackByAsset) {
          if (input.trackByAsset === true && !existing.trackByAsset) {
            await assertBulkToAssetChangeAllowed(tx, existing);
          }
          nextBulkStockQuantity = 0;
        } else {
          nextBulkStockQuantity =
            requestedStockQuantity ?? existing.bulkStockQuantity;
        }
      }
    }

    if (!nextTrackByAsset && !nextBulkCode) {
      const [generated] = await nextWarehouseCodes(tx, 1);
      if (!generated) {
        throw new HttpError(
          500,
          'WAREHOUSE_CODE_GENERATION_FAILED',
          'Não foi possível gerar o código único do modelo.',
        );
      }
      nextBulkCode = generated;
    }

    await tx
      .update(warehouseItemModels)
      .set({
        ...(input.categoryId !== undefined
          ? { categoryId: input.categoryId }
          : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.brand !== undefined ? { brand: input.brand } : {}),
        ...(input.modelCode !== undefined
          ? { modelCode: input.modelCode }
          : {}),
        itemKind: nextItemKind,
        equipmentMode: nextEquipmentMode,
        trackByAsset: nextTrackByAsset,
        bulkCode: nextBulkCode,
        bulkStockQuantity: nextBulkStockQuantity,
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.weightKg !== undefined
          ? {
              weightKg:
                input.weightKg === null ? null : String(input.weightKg),
            }
          : {}),
        ...(input.heightCm !== undefined
          ? {
              heightCm:
                input.heightCm === null ? null : String(input.heightCm),
            }
          : {}),
        ...(input.lengthCm !== undefined
          ? {
              lengthCm:
                input.lengthCm === null ? null : String(input.lengthCm),
            }
          : {}),
        ...(input.widthCm !== undefined
          ? {
              widthCm:
                input.widthCm === null ? null : String(input.widthCm),
            }
          : {}),
        ...(input.powerWatts !== undefined
          ? { powerWatts: input.powerWatts }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(warehouseItemModels.id, id));

    if (conversionResult) {
      await tx.insert(auditLogs).values({
        actorUserId: auditContext?.actorUserId ?? null,
        action: 'warehouse.equipment_model.converted_to_quantity',
        resource: 'warehouse_item_models',
        resourceId: id,
        metadata: {
          modelId: id,
          warehouseId: existing.warehouseId,
          deletedIndividualUnitsCount:
            conversionResult.deletedIndividualUnitsCount,
          newStockQuantity: conversionResult.newStockQuantity,
          code: conversionResult.bulkCode,
        },
        ipAddress: auditContext?.ipAddress ?? null,
      });
    }
  });

  return getWarehouseItemModel(id, unitId);
}

export async function setWarehouseItemModelActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseItemModel> {
  await getItemModelOrThrow(db, id);
  await db
    .update(warehouseItemModels)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(warehouseItemModels.id, id));
  return getWarehouseItemModel(id);
}

export async function setWarehouseItemModelImage(
  id: string,
  imagePath: string | null,
  thumbPath: string | null,
): Promise<WarehouseItemModel> {
  await getItemModelOrThrow(db, id);
  await db
    .update(warehouseItemModels)
    .set({ imagePath, thumbPath, updatedAt: new Date() })
    .where(eq(warehouseItemModels.id, id));
  return getWarehouseItemModel(id);
}

type CaseModelRow = {
  caseModel: typeof warehouseCaseModels.$inferSelect;
  categoryName: string;
  categoryPrefix: string;
  categoryColor: string;
  unitName: string | null;
  unitType: string | null;
};

async function loadCaseModelRows(
  query: {
    categoryId?: string;
    q?: string;
    isActive?: 'all' | 'true' | 'false';
    limit?: number;
    pageSize?: number;
  },
  ids?: string[],
  unitId?: string,
): Promise<CaseModelRow[]> {
  const conditions = [];
  if (ids) conditions.push(inArray(warehouseCaseModels.id, ids));
  if (unitId) conditions.push(eq(warehouseCaseModels.warehouseId, unitId));
  if (query.categoryId) conditions.push(eq(warehouseCaseModels.categoryId, query.categoryId));
  if (query.isActive === 'true') conditions.push(eq(warehouseCaseModels.isActive, true));
  if (query.isActive === 'false') conditions.push(eq(warehouseCaseModels.isActive, false));
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouseCaseModels.name, pattern),
        ilike(warehouseCategories.name, pattern),
        ilike(warehouseCategories.prefix, pattern),
      )!,
    );
  }

  const statement = db
    .select({
      caseModel: warehouseCaseModels,
      categoryName: warehouseCategories.name,
      categoryPrefix: warehouseCategories.prefix,
      categoryColor: warehouseCategories.color,
      unitName: warehouses.name,
      unitType: warehouses.unitType,
    })
    .from(warehouseCaseModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseCaseModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseCaseModels.warehouseId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(warehouseCategories.name), asc(warehouseCaseModels.name));

  const limit = query.limit ?? query.pageSize;
  return limit ? statement.limit(limit) : statement;
}

async function loadCaseComposition(caseModelIds: string[]) {
  const uniqueIds = [...new Set(caseModelIds)];
  const map = new Map<string, WarehouseCaseModelItem[]>();

  if (uniqueIds.length === 0) return map;

  const rows = await db
    .select({
      id: warehouseCaseModelItems.id,
      caseModelId: warehouseCaseModelItems.caseModelId,
      itemModelId: warehouseCaseModelItems.itemModelId,
      itemModelName: warehouseItemModels.name,
      itemModelKind: warehouseItemModels.itemKind,
      itemModelEquipmentMode: warehouseItemModels.equipmentMode,
      expectedQuantity: warehouseCaseModelItems.expectedQuantity,
    })
    .from(warehouseCaseModelItems)
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
    )
    .innerJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseCaseModelItems.caseModelId),
    )
    .where(
      and(
        inArray(warehouseCaseModelItems.caseModelId, uniqueIds),
        sql`${warehouseItemModels.warehouseId} is not distinct from ${warehouseCaseModels.warehouseId}`,
      ),
    )
    .orderBy(asc(warehouseItemModels.name));

  const equipmentModelIds = rows.map((row) => row.itemModelId);
  const snapshots = await loadEquipmentCapacitySnapshots(db, equipmentModelIds);

  for (const row of rows) {
    const list = map.get(row.caseModelId) ?? [];
    const cap =
      snapshots.get(row.itemModelId) ?? emptyEquipmentCapacitySnapshot();
    list.push({
      id: row.id,
      itemModelId: row.itemModelId,
      itemModelName: row.itemModelName,
      itemModelKind: row.itemModelKind as 'EQUIPAMENTO',
      itemModelEquipmentMode:
        row.itemModelEquipmentMode as WarehouseEquipmentMode,
      expectedQuantity: row.expectedQuantity,
      totalActiveEquipment: cap.totalActiveEquipment,
      allocatedSlotsAcrossActiveCases: cap.allocatedSlotsAcrossActiveCases,
      remainingEquipmentCapacity: cap.remainingEquipmentCapacity,
      unlinkedAvailableAssets: cap.unlinkedAvailableAssets,
    });
    map.set(row.caseModelId, list);
  }

  return map;
}

async function loadCaseCountsByModel(caseModelIds: string[]) {
  const uniqueIds = [...new Set(caseModelIds)];
  const map = new Map<
    string,
    {
      total: number;
      available: number;
      allocated: number;
      checkedOut: number;
      maintenance: number;
      damaged: number;
      retired: number;
      complete: number;
      incomplete: number;
      integrityDamaged: number;
    }
  >();

  if (uniqueIds.length === 0) return map;

  const [rows, allocationRows] = await Promise.all([
    db
      .select({
        id: warehouseCases.id,
        caseModelId: warehouseCases.caseModelId,
        status: warehouseCases.status,
        integrityStatus: warehouseCases.integrityStatus,
      })
      .from(warehouseCases)
      .innerJoin(
        warehouseCaseModels,
        eq(warehouseCaseModels.id, warehouseCases.caseModelId),
      )
      .where(
        and(
          inArray(warehouseCases.caseModelId, uniqueIds),
          sql`${warehouseCases.warehouseId} is not distinct from ${warehouseCaseModels.warehouseId}`,
        ),
      ),
    db
      .select({
        caseId: logisticsAllocations.caseId,
        status: logisticsAllocations.status,
      })
      .from(logisticsAllocations)
      .innerJoin(
        warehouseCases,
        eq(warehouseCases.id, logisticsAllocations.caseId),
      )
      .where(
        and(
          inArray(warehouseCases.caseModelId, uniqueIds),
          inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
        ),
      ),
  ]);

  const allocatedCaseIds = new Set<string>();
  const checkedOutCaseIds = new Set<string>();
  for (const allocation of allocationRows) {
    if (!allocation.caseId) continue;
    if (allocation.status === 'ALOCADO') allocatedCaseIds.add(allocation.caseId);
    if (allocation.status === 'RETIRADO') checkedOutCaseIds.add(allocation.caseId);
  }

  for (const id of uniqueIds) {
    map.set(id, {
      total: 0,
      available: 0,
      allocated: 0,
      checkedOut: 0,
      maintenance: 0,
      damaged: 0,
      retired: 0,
      complete: 0,
      incomplete: 0,
      integrityDamaged: 0,
    });
  }

  for (const row of rows) {
    const counts = map.get(row.caseModelId);
    if (!counts) continue;
    if (row.status === 'BAIXADO') {
      counts.retired += 1;
      continue;
    }
    counts.total += 1;
    if (row.status === 'DISPONIVEL') {
      if (
        !allocatedCaseIds.has(row.id) &&
        !checkedOutCaseIds.has(row.id)
      ) {
        counts.available += 1;
      }
    }
    if (allocatedCaseIds.has(row.id)) counts.allocated += 1;
    if (checkedOutCaseIds.has(row.id)) counts.checkedOut += 1;
    if (row.status === 'MANUTENCAO') counts.maintenance += 1;
    if (row.status === 'AVARIADO') counts.damaged += 1;
    if (row.integrityStatus === 'COMPLETO') counts.complete += 1;
    if (row.integrityStatus === 'INCOMPLETO') counts.incomplete += 1;
    if (row.integrityStatus === 'AVARIADO') counts.integrityDamaged += 1;
  }

  return map;
}

function emptyCaseCounts() {
  return {
    total: 0,
    available: 0,
    allocated: 0,
    checkedOut: 0,
    maintenance: 0,
    damaged: 0,
    retired: 0,
    complete: 0,
    incomplete: 0,
    integrityDamaged: 0,
  };
}

function toCaseModel(
  row: CaseModelRow,
  items: WarehouseCaseModelItem[],
  counts: ReturnType<typeof emptyCaseCounts>,
): WarehouseCaseModel {
  const snapshotMap = new Map(
    items.map((item) => [
      item.itemModelId,
      {
        totalActiveEquipment: item.totalActiveEquipment,
        allocatedSlotsAcrossActiveCases: item.allocatedSlotsAcrossActiveCases,
        remainingEquipmentCapacity: item.remainingEquipmentCapacity,
        unlinkedAvailableAssets: item.unlinkedAvailableAssets,
      },
    ]),
  );

  return {
    id: row.caseModel.id,
    categoryId: row.caseModel.categoryId,
    categoryName: row.categoryName,
    categoryPrefix: row.categoryPrefix,
    categoryColor: row.categoryColor,
    warehouseId: row.caseModel.warehouseId,
    unitId: row.caseModel.warehouseId,
    unitName: row.unitName,
    unitType: row.unitType as WarehouseCaseModel['unitType'],
    codePrefix: row.categoryPrefix,
    name: row.caseModel.name,
    caseType: row.caseModel.caseType as WarehouseCaseType,
    description: row.caseModel.description,
    notes: row.caseModel.description,
    tareWeightKg: toNullableNumber(row.caseModel.tareWeightKg),
    heightCm: toNullableNumber(row.caseModel.heightCm),
    lengthCm: toNullableNumber(row.caseModel.lengthCm),
    widthCm: toNullableNumber(row.caseModel.widthCm),
    imagePath: row.caseModel.imagePath,
    thumbPath: row.caseModel.thumbPath,
    isActive: row.caseModel.isActive,
    items,
    caseCounts: {
      total: counts.total,
      available: counts.available,
      maintenance: counts.maintenance,
      damaged: counts.damaged,
      retired: counts.retired,
      complete: counts.complete,
      incomplete: counts.incomplete,
      integrityDamaged: counts.integrityDamaged,
    },
    summary: {
      totalCases: counts.total,
      availableCases: counts.available,
      allocatedCases: counts.allocated,
      checkedOutCases: counts.checkedOut,
      maintenanceCases: counts.maintenance,
      retiredCases: counts.retired,
      incompleteCases: counts.incomplete,
      damagedCases: counts.damaged,
    },
    maxCreatableCases: computeMaxCreatableCases(items, snapshotMap),
    createdAt: row.caseModel.createdAt.toISOString(),
    updatedAt: row.caseModel.updatedAt.toISOString(),
  };
}

export async function listWarehouseCaseModels(query: {
  categoryId?: string;
  q?: string;
  isActive?: 'all' | 'true' | 'false';
  limit?: number;
  pageSize?: number;
}, unitId?: string): Promise<WarehouseCaseModel[]> {
  const rows = await loadCaseModelRows(query, undefined, unitId);
  const ids = rows.map((row) => row.caseModel.id);
  const [composition, counts] = await Promise.all([
    loadCaseComposition(ids),
    loadCaseCountsByModel(ids),
  ]);

  return rows.map((row) =>
    toCaseModel(
      row,
      composition.get(row.caseModel.id) ?? [],
      counts.get(row.caseModel.id) ?? emptyCaseCounts(),
    ),
  );
}

export async function getWarehouseCaseModel(id: string, unitId?: string): Promise<WarehouseCaseModel> {
  const rows = await loadCaseModelRows({ isActive: 'all' }, [id], unitId);
  const row = rows[0];

  if (!row) {
    throw new HttpError(
      404,
      'WAREHOUSE_CASE_MODEL_NOT_FOUND',
      'Modelo de case não encontrado.',
    );
  }

  const [composition, counts] = await Promise.all([
    loadCaseComposition([id]),
    loadCaseCountsByModel([id]),
  ]);

  return toCaseModel(
    row,
    composition.get(id) ?? [],
    counts.get(id) ?? emptyCaseCounts(),
  );
}

async function validateComposition(
  executor: WarehouseDb,
  items: Array<{ itemModelId: string; expectedQuantity: number }>,
  unitId?: string,
): Promise<
  Array<{
    itemModelId: string;
    itemModelName: string;
    itemModelKind: 'EQUIPAMENTO';
    expectedQuantity: number;
  }>
> {
  const unique = new Map<string, number>();
  for (const item of items) {
    if (unique.has(item.itemModelId)) {
      throw new HttpError(
        400,
        'WAREHOUSE_CASE_MODEL_DUPLICATE_ITEM',
        'Um modelo de item não pode aparecer mais de uma vez na composição.',
      );
    }
    unique.set(item.itemModelId, item.expectedQuantity);
  }

  const metaById = new Map<
    string,
    { name: string; itemKind: 'EQUIPAMENTO' }
  >();

  if (unique.size > 0) {
    const existing = await executor
      .select({
        id: warehouseItemModels.id,
        name: warehouseItemModels.name,
        itemKind: warehouseItemModels.itemKind,
        equipmentMode: warehouseItemModels.equipmentMode,
        trackByAsset: warehouseItemModels.trackByAsset,
        warehouseId: warehouseItemModels.warehouseId,
      })
      .from(warehouseItemModels)
      .where(inArray(warehouseItemModels.id, [...unique.keys()]));

    if (existing.length !== unique.size) {
      throw new HttpError(
        400,
        'WAREHOUSE_CASE_MODEL_INVALID_ITEM',
        'Um ou mais modelos de item da composição não existem.',
      );
    }

    if (
      unitId !== undefined &&
      existing.some((item) => item.warehouseId !== unitId)
    ) {
      throw new HttpError(
        400,
        'WAREHOUSE_CASE_MODEL_ITEM_UNIT_MISMATCH',
        'A composição do modelo de case contém equipamentos de outra unidade. Selecione apenas modelos da unidade ativa.',
      );
    }

    const individualEquipment = existing.find(
      (item) =>
        item.itemKind === 'EQUIPAMENTO' && item.equipmentMode !== 'EM_CASE',
    );
    if (individualEquipment) {
      throw new HttpError(
        409,
        'CASE_MODEL_REQUIRES_CASE_EQUIPMENT',
        `O equipamento "${individualEquipment.name}" é do tipo Individual e não pode compor um Modelo de Case. Altere o modelo para "Em Case" caso pertença a cases.`,
        { itemModelId: individualEquipment.id },
      );
    }

    const untrackedEquipment = existing.find(
      (item) => !item.trackByAsset,
    );
    if (untrackedEquipment) {
      throw new HttpError(
        409,
        'CASE_MODEL_REQUIRES_TRACKED_ITEM',
        'Equipamentos controlados por quantidade avulsa não entram na composição de case. Use Equipamento "Em Case".',
        { itemModelId: untrackedEquipment.id },
      );
    }

    for (const row of existing) {
      metaById.set(row.id, {
        name: row.name,
        itemKind: 'EQUIPAMENTO',
      });
    }
  }

  return [...unique.entries()].map(([itemModelId, expectedQuantity]) => ({
    itemModelId,
    itemModelName: metaById.get(itemModelId)?.name ?? 'Equipamento',
    itemModelKind: 'EQUIPAMENTO' as const,
    expectedQuantity,
  }));
}

export async function createWarehouseCaseModel(
  input: WarehouseCaseModelCreateRequest,
  unitId: string,
): Promise<WarehouseCaseModel> {
  if (input.warehouseId && input.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Não é possível criar um modelo de case em outra unidade.',
    );
  }
  await getCategoryOrThrow(db, input.categoryId);
  const composition = await validateComposition(db, input.items, unitId);

  const createdId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(warehouseCaseModels)
      .values({
        categoryId: input.categoryId,
        warehouseId: unitId,
        name: input.name,
        description: input.description ?? null,
        tareWeightKg:
          input.tareWeightKg === null || input.tareWeightKg === undefined
            ? null
            : String(input.tareWeightKg),
        heightCm:
          input.heightCm === null || input.heightCm === undefined
            ? null
            : String(input.heightCm),
        lengthCm:
          input.lengthCm === null || input.lengthCm === undefined
            ? null
            : String(input.lengthCm),
        widthCm:
          input.widthCm === null || input.widthCm === undefined
            ? null
            : String(input.widthCm),
        updatedAt: new Date(),
      })
      .returning({ id: warehouseCaseModels.id });

    if (!created) throw new Error('Unable to create warehouse case model');

    if (composition.length > 0) {
      await tx.insert(warehouseCaseModelItems).values(
        composition.map((item) => ({
          caseModelId: created.id,
          itemModelId: item.itemModelId,
          expectedQuantity: item.expectedQuantity,
        })),
      );
    }

    return created.id;
  });

  return getWarehouseCaseModel(createdId, unitId);
}

export async function updateWarehouseCaseModel(
  id: string,
  input: WarehouseCaseModelUpdateRequest,
  unitId?: string,
): Promise<WarehouseCaseModelUpdateResponse> {
  const existing = await getCaseModelOrThrow(db, id);
  if (unitId !== undefined && existing.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este modelo de case pertence a outra unidade de armazém.',
    );
  }
  if (input.warehouseId !== undefined && input.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Não é possível mover um modelo de case para outra unidade.',
    );
  }
  if (input.categoryId && input.categoryId !== existing.categoryId) {
    await getCategoryOrThrow(db, input.categoryId);
  }
  const composition =
    input.items !== undefined
      ? await validateComposition(db, input.items, unitId)
      : null;
  const previousComposition =
    composition !== null
      ? await db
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
          .where(eq(warehouseCaseModelItems.caseModelId, id))
      : [];

  let affectedCaseIds: string[] = [];
  let removedItems: WarehouseCaseRemovedRecipeItem[] = [];

  await db.transaction(async (tx) => {
    await tx
      .update(warehouseCaseModels)
      .set({
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.tareWeightKg !== undefined
          ? {
              tareWeightKg:
                input.tareWeightKg === null
                  ? null
                  : String(input.tareWeightKg),
            }
          : {}),
        ...(input.heightCm !== undefined
          ? {
              heightCm:
                input.heightCm === null ? null : String(input.heightCm),
            }
          : {}),
        ...(input.lengthCm !== undefined
          ? {
              lengthCm:
                input.lengthCm === null ? null : String(input.lengthCm),
            }
          : {}),
        ...(input.widthCm !== undefined
          ? {
              widthCm:
                input.widthCm === null ? null : String(input.widthCm),
            }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(warehouseCaseModels.id, id));

    if (composition !== null) {
      const [activeCaseCountRow] = await tx
        .select({ value: count() })
        .from(warehouseCases)
        .where(
          and(
            eq(warehouseCases.caseModelId, id),
            ne(warehouseCases.status, 'BAIXADO'),
          ),
        );
      const activeCasesOfThisModel = activeCaseCountRow?.value ?? 0;

      const equipmentLines = composition;
      if (activeCasesOfThisModel > 0 && equipmentLines.length > 0) {
        const equipmentIds = equipmentLines.map((line) => line.itemModelId);
        await lockEquipmentModelsForCapacity(tx, equipmentIds);
        const snapshotsExcludingThisModel =
          await loadEquipmentCapacitySnapshots(tx, equipmentIds, {
            excludeCaseModelId: id,
          });

        const shortages: CaseCapacityShortage[] = [];
        for (const line of equipmentLines) {
          const cap =
            snapshotsExcludingThisModel.get(line.itemModelId) ??
            emptyEquipmentCapacitySnapshot();
          const requiredForThisModel =
            activeCasesOfThisModel * line.expectedQuantity;
          const totalRequiredAcrossAllCases =
            cap.allocatedSlotsAcrossActiveCases + requiredForThisModel;
          const availableForThisModel = Math.max(
            0,
            cap.totalActiveEquipment - cap.allocatedSlotsAcrossActiveCases,
          );

          if (totalRequiredAcrossAllCases > cap.totalActiveEquipment) {
            shortages.push({
              itemModelId: line.itemModelId,
              itemModelName: line.itemModelName,
              requiredPerCase: line.expectedQuantity,
              requestedTotal: requiredForThisModel,
              totalActiveEquipment: cap.totalActiveEquipment,
              allocatedSlotsAcrossActiveCases:
                cap.allocatedSlotsAcrossActiveCases,
              remainingEquipmentCapacity: availableForThisModel,
              unlinkedAvailableAssets: cap.unlinkedAvailableAssets,
              availableForNewCases: availableForThisModel,
              missingQuantity:
                totalRequiredAcrossAllCases - cap.totalActiveEquipment,
              maxAllowedCases: Math.floor(
                availableForThisModel / line.expectedQuantity,
              ),
            });
          }
        }

        if (shortages.length > 0) {
          const details = shortages
            .map(
              (s) =>
                `${s.itemModelName} exigiria ${s.requestedTotal} un. para os ${activeCasesOfThisModel} case(s) ativos, mas há apenas ${s.availableForNewCases} un. disponíveis no armazém (faltam ${s.missingQuantity} un.)`,
            )
            .join('; ');
          throw new HttpError(
            409,
            'INSUFFICIENT_EQUIPMENT_FOR_CASES',
            `Não é possível atualizar a receita deste Modelo de Case: ${details}.`,
            { shortages },
          );
        }
      }

      await tx
        .delete(warehouseCaseModelItems)
        .where(eq(warehouseCaseModelItems.caseModelId, id));

      if (composition.length > 0) {
        await tx.insert(warehouseCaseModelItems).values(
          composition.map((item) => ({
            caseModelId: id,
            itemModelId: item.itemModelId,
            expectedQuantity: item.expectedQuantity,
          })),
        );
      }

      const affectedCases = await tx
        .select({ id: warehouseCases.id })
        .from(warehouseCases)
        .where(
          and(
            eq(warehouseCases.caseModelId, id),
            ne(warehouseCases.status, 'BAIXADO'),
          ),
        );

      affectedCaseIds = affectedCases.map((caseRow) => caseRow.id);
      for (const caseRow of affectedCases) {
        await recalculateCaseIntegrity(tx, caseRow.id);
      }

      const keptIds = new Set(composition.map((item) => item.itemModelId));
      removedItems = previousComposition
        .filter((item) => !keptIds.has(item.itemModelId))
        .map((item) => ({
          itemModelId: item.itemModelId,
          itemModelName: item.itemModelName,
          itemModelKind: item.itemModelKind as WarehouseItemKind,
          previousExpectedQuantity: item.expectedQuantity,
        }));
    }
  });

  const caseModel = await getWarehouseCaseModel(id, unitId);

  if (affectedCaseIds.length === 0) {
    return {
      caseModel,
      affectedCasesCount: 0,
      removedItems,
      integrityNotifications: [],
    };
  }

  const affectedCases = await loadWarehouseCasesByIds(affectedCaseIds);
  const integrityNotifications: WarehouseCaseIntegrityNotification[] =
    affectedCases
      .filter(
        (caseItem) =>
          caseItem.missingItems.length > 0 || caseItem.extraItems.length > 0,
      )
      .map((caseItem) => ({
        caseId: caseItem.id,
        caseCode: caseItem.caseCode,
        nickname: caseItem.nickname,
        integrityStatus: caseItem.integrityStatus,
        missingItems: caseItem.missingItems,
        extraItems: caseItem.extraItems,
      }));

  return {
    caseModel,
    affectedCasesCount: integrityNotifications.length,
    removedItems,
    integrityNotifications,
  };
}

export async function setWarehouseCaseModelActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseCaseModel> {
  await getCaseModelOrThrow(db, id);
  await db
    .update(warehouseCaseModels)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(warehouseCaseModels.id, id));
  return getWarehouseCaseModel(id);
}

export async function setWarehouseCaseModelImage(
  id: string,
  imagePath: string | null,
  thumbPath: string | null,
): Promise<WarehouseCaseModel> {
  await getCaseModelOrThrow(db, id);
  await db
    .update(warehouseCaseModels)
    .set({ imagePath, thumbPath, updatedAt: new Date() })
    .where(eq(warehouseCaseModels.id, id));
  return getWarehouseCaseModel(id);
}

export async function deleteWarehouseItemModel(
  id: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const model = await getItemModelOrThrow(db, id);

  const [
    [assetsCount],
    [caseModelsCount],
    [bundleItemsCount],
    [demandsCount],
    [bulkCount],
  ] = await Promise.all([
    db
      .select({ value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.itemModelId, id)),
    db
      .select({ value: count() })
      .from(warehouseCaseModelItems)
      .where(eq(warehouseCaseModelItems.itemModelId, id)),
    db
      .select({ value: count() })
      .from(warehouseBundleItems)
      .where(eq(warehouseBundleItems.itemModelId, id)),
    db
      .select({ value: count() })
      .from(logisticsDemands)
      .where(eq(logisticsDemands.itemModelId, id)),
    db
      .select({ value: count() })
      .from(logisticsBulkCheckouts)
      .where(eq(logisticsBulkCheckouts.itemModelId, id)),
  ]);

  const reasons: string[] = [];
  if (Number(assetsCount?.value ?? 0) > 0) {
    reasons.push(`${Number(assetsCount?.value ?? 0)} equipamento(s) cadastrado(s)`);
  }
  if (Number(caseModelsCount?.value ?? 0) > 0) {
    reasons.push(`${Number(caseModelsCount?.value ?? 0)} modelo(s) de case`);
  }
  if (Number(bundleItemsCount?.value ?? 0) > 0) {
    reasons.push(`${Number(bundleItemsCount?.value ?? 0)} kit(s)`);
  }
  if (Number(demandsCount?.value ?? 0) > 0 || Number(bulkCount?.value ?? 0) > 0) {
    reasons.push(
      `${Math.max(Number(demandsCount?.value ?? 0), Number(bulkCount?.value ?? 0))} reserva(s) logística(s)`,
    );
  }

  if (reasons.length > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o modelo '${model.name}' porque possui ${reasons.join(', ')} vinculado(s). Remova esses vínculos antes de excluir.`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(warehouseItemModels).where(eq(warehouseItemModels.id, id));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'equipment',
        entityType: 'warehouse_item_model',
        entityId: model.id,
        snapshot: {
          id: model.id,
          name: model.name,
          itemKind: model.itemKind,
          equipmentMode: model.equipmentMode,
          categoryId: model.categoryId,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o modelo '${model.name}' porque existem registros vinculados a ele.`,
      );
    }
    throw error;
  }

  await removeWarehouseImage(model.imagePath);
  await removeWarehouseImage(model.thumbPath);
}

export async function deleteWarehouseCaseModel(
  id: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const caseModel = await getCaseModelOrThrow(db, id);

  const [[casesCount], [bundleItemsCount], [demandsCount]] = await Promise.all([
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.caseModelId, id)),
    db
      .select({ value: count() })
      .from(warehouseBundleItems)
      .where(eq(warehouseBundleItems.caseModelId, id)),
    db
      .select({ value: count() })
      .from(logisticsDemands)
      .where(eq(logisticsDemands.caseModelId, id)),
  ]);

  const reasons: string[] = [];
  if (Number(casesCount?.value ?? 0) > 0) {
    reasons.push(`${Number(casesCount?.value ?? 0)} case(s) físico(s)`);
  }
  if (Number(bundleItemsCount?.value ?? 0) > 0) {
    reasons.push(`${Number(bundleItemsCount?.value ?? 0)} kit(s)`);
  }
  if (Number(demandsCount?.value ?? 0) > 0) {
    reasons.push(`${Number(demandsCount?.value ?? 0)} reserva(s) logística(s)`);
  }

  if (reasons.length > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o modelo de case '${caseModel.name}' porque existem ${reasons.join(', ')} vinculado(s).`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(warehouseCaseModelItems)
        .where(eq(warehouseCaseModelItems.caseModelId, id));
      await tx.delete(warehouseCaseModels).where(eq(warehouseCaseModels.id, id));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'equipment',
        entityType: 'warehouse_case_model',
        entityId: caseModel.id,
        snapshot: {
          id: caseModel.id,
          name: caseModel.name,
          caseType: caseModel.caseType,
          categoryId: caseModel.categoryId,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o modelo de case '${caseModel.name}' porque existem registros vinculados.`,
      );
    }
    throw error;
  }

  await removeWarehouseImage(caseModel.imagePath);
  await removeWarehouseImage(caseModel.thumbPath);
}
