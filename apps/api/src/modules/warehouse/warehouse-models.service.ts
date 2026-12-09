import type {
  WarehouseCaseModel,
  WarehouseCaseModelCreateRequest,
  WarehouseCaseModelUpdateRequest,
  WarehouseCaseType,
  WarehouseItemKind,
  WarehouseItemModel,
  WarehouseItemModelCreateRequest,
  WarehouseItemModelUpdateRequest,
} from '@portalone/shared';
import { and, asc, count, eq, gt, ilike, inArray, ne, notInArray, or, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  logisticsAllocations,
  logisticsBulkCheckouts,
  logisticsDemands,
  warehouseAssets,
  warehouseBundleItems,
  warehouseCaseAccessories,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  getCaseModelOrThrow,
  getCategoryOrThrow,
  getItemModelOrThrow,
  toNullableNumber,
  type WarehouseDb,
} from './warehouse-shared.service.js';
import { recalculateCaseIntegrity } from './warehouse-state.service.js';

type ItemModelRow = {
  itemModel: typeof warehouseItemModels.$inferSelect;
  categoryName: string;
  categoryPrefix: string;
  categoryColor: string;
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
    .where(inArray(warehouseAssets.itemModelId, uniqueIds))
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
    counts.total += row.value;
    if (row.status === 'DISPONIVEL') counts.available += row.value;
    if (row.status === 'MANUTENCAO') counts.maintenance += row.value;
    if (row.status === 'AVARIADO') counts.damaged += row.value;
    if (row.status === 'BAIXADO') counts.retired += row.value;
  }

  return map;
}

async function loadCaseAccessoryQuantitiesByModel(itemModelIds: string[]) {
  const uniqueIds = [...new Set(itemModelIds)];
  const map = new Map<string, number>();
  if (uniqueIds.length === 0) return map;

  const rows = await db
    .select({
      itemModelId: warehouseCaseAccessories.itemModelId,
      total: sql<number>`coalesce(sum(${warehouseCaseAccessories.currentQuantity}), 0)::int`,
    })
    .from(warehouseCaseAccessories)
    .innerJoin(
      warehouseCases,
      eq(warehouseCases.id, warehouseCaseAccessories.caseId),
    )
    .where(
      and(
        inArray(warehouseCaseAccessories.itemModelId, uniqueIds),
        ne(warehouseCases.status, 'BAIXADO'),
      ),
    )
    .groupBy(warehouseCaseAccessories.itemModelId);

  for (const row of rows) {
    map.set(row.itemModelId, Number(row.total));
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
  caseAccessoryQuantity = 0,
): WarehouseItemModel {
  return {
    id: row.itemModel.id,
    categoryId: row.itemModel.categoryId,
    categoryName: row.categoryName,
    categoryPrefix: row.categoryPrefix,
    categoryColor: row.categoryColor,
    name: row.itemModel.name,
    brand: row.itemModel.brand,
    modelCode: row.itemModel.modelCode,
    itemKind: row.itemModel.itemKind as WarehouseItemModel['itemKind'],
    trackByAsset: row.itemModel.trackByAsset,
    bulkStockQuantity: row.itemModel.bulkStockQuantity,
    caseAccessoryQuantity,
    description: row.itemModel.description,
    weightKg: toNullableNumber(row.itemModel.weightKg),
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
    trackByAsset?: boolean;
    limit?: number;
    pageSize?: number;
  },
  ids?: string[],
): Promise<ItemModelRow[]> {
  const conditions = [];
  if (ids) conditions.push(inArray(warehouseItemModels.id, ids));
  if (query.categoryId) conditions.push(eq(warehouseItemModels.categoryId, query.categoryId));
  if (query.isActive === 'true') conditions.push(eq(warehouseItemModels.isActive, true));
  if (query.isActive === 'false') conditions.push(eq(warehouseItemModels.isActive, false));
  if (query.itemKind) {
    conditions.push(eq(warehouseItemModels.itemKind, query.itemKind));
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
    })
    .from(warehouseItemModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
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
  trackByAsset?: boolean;
  limit?: number;
  pageSize?: number;
}): Promise<WarehouseItemModel[]> {
  const rows = await loadItemModelRows(query);
  const modelIds = rows.map((row) => row.itemModel.id);
  const [counts, accessoryQuantities] = await Promise.all([
    loadAssetCountsByModel(modelIds),
    loadCaseAccessoryQuantitiesByModel(modelIds),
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
      accessoryQuantities.get(row.itemModel.id) ?? 0,
    ),
  );
}

export async function getWarehouseItemModel(id: string): Promise<WarehouseItemModel> {
  const rows = await loadItemModelRows({ isActive: 'all' }, [id]);
  const row = rows[0];

  if (!row) {
    throw new HttpError(
      404,
      'WAREHOUSE_ITEM_MODEL_NOT_FOUND',
      'Modelo de item não encontrado.',
    );
  }

  const [counts, accessoryQuantities] = await Promise.all([
    loadAssetCountsByModel([id]),
    loadCaseAccessoryQuantitiesByModel([id]),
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
    accessoryQuantities.get(id) ?? 0,
  );
}

export async function createWarehouseItemModel(
  input: WarehouseItemModelCreateRequest,
): Promise<WarehouseItemModel> {
  await getCategoryOrThrow(db, input.categoryId);
  const isAccessory = input.itemKind === 'ACESSORIO';

  const [created] = await db
    .insert(warehouseItemModels)
    .values({
      categoryId: input.categoryId,
      name: input.name,
      brand: input.brand ?? null,
      modelCode: input.modelCode ?? null,
      itemKind: input.itemKind,
      trackByAsset: isAccessory ? false : input.trackByAsset,
      bulkStockQuantity: isAccessory ? 0 : input.bulkStockQuantity,
      description: input.description ?? null,
      weightKg: input.weightKg === null || input.weightKg === undefined
        ? null
        : String(input.weightKg),
      powerWatts: input.powerWatts ?? null,
      updatedAt: new Date(),
    })
    .returning();

  if (!created) throw new Error('Unable to create warehouse item model');
  return getWarehouseItemModel(created.id);
}

async function assertTrackingModeChangeAllowed(
  executor: WarehouseDb,
  itemModel: typeof warehouseItemModels.$inferSelect,
  nextTrackByAsset: boolean,
): Promise<void> {
  if (itemModel.trackByAsset === nextTrackByAsset) return;

  if (!nextTrackByAsset) {
    const [assetCount] = await executor
      .select({ value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.itemModelId, itemModel.id));
    const [compositionCount] = await executor
      .select({ value: count() })
      .from(warehouseCaseModelItems)
      .where(eq(warehouseCaseModelItems.itemModelId, itemModel.id));
    const [allocationCount] = await executor
      .select({ value: count() })
      .from(logisticsAllocations)
      .innerJoin(
        logisticsDemands,
        eq(logisticsDemands.id, logisticsAllocations.demandId),
      )
      .where(eq(logisticsDemands.itemModelId, itemModel.id));

    if (
      (assetCount?.value ?? 0) > 0 ||
      (compositionCount?.value ?? 0) > 0 ||
      (allocationCount?.value ?? 0) > 0
    ) {
      throw new HttpError(
        409,
        'MODEL_TRACKING_MODE_LOCKED',
        'Este modelo já possui patrimônios, composição de case ou alocações e não pode passar a ser controlado por quantidade.',
      );
    }
    return;
  }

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
      'Este modelo possui saídas por quantidade em aberto e não pode passar a ser controlado por patrimônio.',
    );
  }
}

export async function updateWarehouseItemModel(
  id: string,
  input: WarehouseItemModelUpdateRequest,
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

    if (input.categoryId && input.categoryId !== existing.categoryId) {
      await getCategoryOrThrow(tx, input.categoryId);
    }

    const nextItemKind = (input.itemKind ??
      existing.itemKind) as WarehouseItemKind;
    let nextTrackByAsset = existing.trackByAsset;
    let nextBulkStockQuantity =
      input.bulkStockQuantity ?? existing.bulkStockQuantity;

    if (nextItemKind === 'ACESSORIO') {
      if (input.itemKind === undefined && input.trackByAsset === true) {
        throw new HttpError(
          409,
          'ACCESSORY_CANNOT_HAVE_ASSET',
          'Modelos do tipo Acessório não possuem número de patrimônio.',
        );
      }

      if (existing.itemKind !== 'ACESSORIO') {
        const [assetCount] = await tx
          .select({ value: count() })
          .from(warehouseAssets)
          .where(eq(warehouseAssets.itemModelId, existing.id));
        const [bundleCount] = await tx
          .select({ value: count() })
          .from(warehouseBundleItems)
          .where(eq(warehouseBundleItems.itemModelId, existing.id));
        const [demandCount] = await tx
          .select({ value: count() })
          .from(logisticsDemands)
          .where(eq(logisticsDemands.itemModelId, existing.id));
        const [activeBulk] = await tx
          .select({ id: logisticsBulkCheckouts.id })
          .from(logisticsBulkCheckouts)
          .where(
            and(
              eq(logisticsBulkCheckouts.itemModelId, existing.id),
              gt(logisticsBulkCheckouts.checkedOutQuantity, 0),
            ),
          )
          .limit(1);

        if (
          (assetCount?.value ?? 0) > 0 ||
          (bundleCount?.value ?? 0) > 0 ||
          (demandCount?.value ?? 0) > 0 ||
          Boolean(activeBulk)
        ) {
          throw new HttpError(
            409,
            'MODEL_CANNOT_BECOME_ACCESSORY',
            'Este modelo já possui patrimônios, kits ou demandas avulsas e não pode ser convertido em Acessório.',
          );
        }
      }

      nextTrackByAsset = false;
      nextBulkStockQuantity = 0;
    } else {
      nextTrackByAsset =
        input.trackByAsset ??
        (existing.itemKind === 'ACESSORIO' ? true : existing.trackByAsset);

      if (existing.itemKind === 'ACESSORIO') {
        const [accessoryUsage] = await tx
          .select({ value: count() })
          .from(warehouseCaseAccessories)
          .where(
            and(
              eq(warehouseCaseAccessories.itemModelId, existing.id),
              gt(warehouseCaseAccessories.currentQuantity, 0),
            ),
          );
        if ((accessoryUsage?.value ?? 0) > 0) {
          throw new HttpError(
            409,
            'MODEL_HAS_CASE_ACCESSORIES',
            'Este acessório já possui quantidades conferidas em cases físicos e não pode ser convertido em Equipamento.',
          );
        }

        if (!nextTrackByAsset) {
          const [compCount] = await tx
            .select({ value: count() })
            .from(warehouseCaseModelItems)
            .where(eq(warehouseCaseModelItems.itemModelId, existing.id));
          if ((compCount?.value ?? 0) > 0) {
            throw new HttpError(
              409,
              'CASE_MODEL_REQUIRES_TRACKED_ITEM',
              'Equipamentos em composição de case devem ser controlados por patrimônio.',
            );
          }
        }
      } else if (input.trackByAsset !== undefined) {
        await assertTrackingModeChangeAllowed(tx, existing, nextTrackByAsset);
      }
      if (nextTrackByAsset) {
        nextBulkStockQuantity = 0;
      }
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
        trackByAsset: nextTrackByAsset,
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
        ...(input.powerWatts !== undefined
          ? { powerWatts: input.powerWatts }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(warehouseItemModels.id, id));
  });

  return getWarehouseItemModel(id);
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
): Promise<CaseModelRow[]> {
  const conditions = [];
  if (ids) conditions.push(inArray(warehouseCaseModels.id, ids));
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
    })
    .from(warehouseCaseModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseCaseModels.categoryId),
    )
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(warehouseCategories.name), asc(warehouseCaseModels.name));

  const limit = query.limit ?? query.pageSize;
  return limit ? statement.limit(limit) : statement;
}

async function loadCaseComposition(caseModelIds: string[]) {
  const uniqueIds = [...new Set(caseModelIds)];
  const map = new Map<
    string,
    Array<{
      id: string;
      itemModelId: string;
      itemModelName: string;
      itemModelKind: 'EQUIPAMENTO' | 'ACESSORIO';
      expectedQuantity: number;
    }>
  >();

  if (uniqueIds.length === 0) return map;

  const rows = await db
    .select({
      id: warehouseCaseModelItems.id,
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
    .where(inArray(warehouseCaseModelItems.caseModelId, uniqueIds))
    .orderBy(asc(warehouseItemModels.name));

  for (const row of rows) {
    const list = map.get(row.caseModelId) ?? [];
    list.push({
      id: row.id,
      itemModelId: row.itemModelId,
      itemModelName: row.itemModelName,
      itemModelKind: row.itemModelKind as 'EQUIPAMENTO' | 'ACESSORIO',
      expectedQuantity: row.expectedQuantity,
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
      maintenance: number;
      damaged: number;
      retired: number;
      complete: number;
      incomplete: number;
      integrityDamaged: number;
    }
  >();

  if (uniqueIds.length === 0) return map;

  const rows = await db
    .select({
      caseModelId: warehouseCases.caseModelId,
      status: warehouseCases.status,
      integrityStatus: warehouseCases.integrityStatus,
    })
    .from(warehouseCases)
    .where(inArray(warehouseCases.caseModelId, uniqueIds));

  for (const id of uniqueIds) {
    map.set(id, {
      total: 0,
      available: 0,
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
    counts.total += 1;
    if (row.status === 'DISPONIVEL') counts.available += 1;
    if (row.status === 'MANUTENCAO') counts.maintenance += 1;
    if (row.status === 'AVARIADO') counts.damaged += 1;
    if (row.status === 'BAIXADO') counts.retired += 1;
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
  items: Array<{
    id: string;
    itemModelId: string;
    itemModelName: string;
    itemModelKind: 'EQUIPAMENTO' | 'ACESSORIO';
    expectedQuantity: number;
  }>,
  counts: ReturnType<typeof emptyCaseCounts>,
): WarehouseCaseModel {
  return {
    id: row.caseModel.id,
    categoryId: row.caseModel.categoryId,
    categoryName: row.categoryName,
    categoryPrefix: row.categoryPrefix,
    categoryColor: row.categoryColor,
    name: row.caseModel.name,
    caseType: row.caseModel.caseType as WarehouseCaseType,
    description: row.caseModel.description,
    tareWeightKg: toNullableNumber(row.caseModel.tareWeightKg),
    imagePath: row.caseModel.imagePath,
    thumbPath: row.caseModel.thumbPath,
    isActive: row.caseModel.isActive,
    items,
    caseCounts: counts,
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
}): Promise<WarehouseCaseModel[]> {
  const rows = await loadCaseModelRows(query);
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

export async function getWarehouseCaseModel(id: string): Promise<WarehouseCaseModel> {
  const rows = await loadCaseModelRows({ isActive: 'all' }, [id]);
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
): Promise<Array<{ itemModelId: string; expectedQuantity: number }>> {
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

  if (unique.size > 0) {
    const existing = await executor
      .select({
        id: warehouseItemModels.id,
        itemKind: warehouseItemModels.itemKind,
        trackByAsset: warehouseItemModels.trackByAsset,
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

    const untrackedEquipment = existing.find(
      (item) => item.itemKind === 'EQUIPAMENTO' && !item.trackByAsset,
    );
    if (untrackedEquipment) {
      throw new HttpError(
        409,
        'CASE_MODEL_REQUIRES_TRACKED_ITEM',
        'Equipamentos controlados por quantidade avulsa não entram na composição de case. Use Equipamento com patrimônio ou Acessório.',
        { itemModelId: untrackedEquipment.id },
      );
    }
  }

  return [...unique.entries()].map(([itemModelId, expectedQuantity]) => ({
    itemModelId,
    expectedQuantity,
  }));
}

export async function createWarehouseCaseModel(
  input: WarehouseCaseModelCreateRequest,
): Promise<WarehouseCaseModel> {
  await getCategoryOrThrow(db, input.categoryId);
  const composition = await validateComposition(db, input.items);

  const createdId = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(warehouseCaseModels)
      .values({
        categoryId: input.categoryId,
        name: input.name,
        caseType: input.caseType,
        description: input.description ?? null,
        tareWeightKg:
          input.tareWeightKg === null || input.tareWeightKg === undefined
            ? null
            : String(input.tareWeightKg),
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

  return getWarehouseCaseModel(createdId);
}

export async function updateWarehouseCaseModel(
  id: string,
  input: WarehouseCaseModelUpdateRequest,
): Promise<WarehouseCaseModel> {
  const existing = await getCaseModelOrThrow(db, id);
  if (input.categoryId && input.categoryId !== existing.categoryId) {
    await getCategoryOrThrow(db, input.categoryId);
  }
  const composition =
    input.items !== undefined ? await validateComposition(db, input.items) : null;

  await db.transaction(async (tx) => {
    await tx
      .update(warehouseCaseModels)
      .set({
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.caseType !== undefined ? { caseType: input.caseType } : {}),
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
        updatedAt: new Date(),
      })
      .where(eq(warehouseCaseModels.id, id));

    if (composition !== null) {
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
        .where(eq(warehouseCases.caseModelId, id));

      if (affectedCases.length > 0) {
        const affectedCaseIds = affectedCases.map((c) => c.id);
        const keptIds = composition.map((item) => item.itemModelId);
        if (keptIds.length === 0) {
          await tx
            .delete(warehouseCaseAccessories)
            .where(inArray(warehouseCaseAccessories.caseId, affectedCaseIds));
        } else {
          await tx
            .delete(warehouseCaseAccessories)
            .where(
              and(
                inArray(warehouseCaseAccessories.caseId, affectedCaseIds),
                notInArray(warehouseCaseAccessories.itemModelId, keptIds),
              ),
            );
        }
      }

      for (const caseRow of affectedCases) {
        await recalculateCaseIntegrity(tx, caseRow.id);
      }
    }
  });

  return getWarehouseCaseModel(id);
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
