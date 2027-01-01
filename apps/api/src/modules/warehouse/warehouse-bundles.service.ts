import type {
  LogisticsTargetType,
  WarehouseBundle,
  WarehouseBundleCreateRequest,
  WarehouseBundleLimitingItem,
  WarehouseBundleUpdateRequest,
} from '@portalone/shared';
import { and, asc, count, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  codeExactOrderSql,
  warehouseCodeSearchSql,
} from '../../lib/code-search.js';
import {
  logisticsDemands,
  warehouseAssets,
  warehouseBundleItems,
  warehouseBundles,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { loadModelAvailability } from '../logistics/logistics-model-availability.service.js';
import { assertActiveWarehouse } from '../warehouses/warehouses.service.js';
import {
  getCategoryOrThrow,
  nextWarehouseCodes,
  reserveWarehouseCode,
} from './warehouse-shared.service.js';
import { loadQuantityAvailability } from './warehouse-quantity.service.js';

async function loadBundleItems(bundleIds: string[]) {
  if (bundleIds.length === 0) return new Map<string, WarehouseBundle['items']>();

  const itemCategory = alias(warehouseCategories, 'bundle_item_cat');
  const caseCategory = alias(warehouseCategories, 'bundle_case_cat');

  const rows = await db
    .select({
      id: warehouseBundleItems.id,
      bundleId: warehouseBundleItems.bundleId,
      itemModelId: warehouseBundleItems.itemModelId,
      itemModelName: warehouseItemModels.name,
      itemModelKind: warehouseItemModels.itemKind,
      itemModelEquipmentMode: warehouseItemModels.equipmentMode,
      itemModelThumbPath: warehouseItemModels.thumbPath,
      itemModelTrackByAsset: warehouseItemModels.trackByAsset,
      itemModelBulkStock: warehouseItemModels.bulkStockQuantity,
      itemCategoryName: itemCategory.name,
      itemCategoryColor: itemCategory.color,
      caseModelId: warehouseBundleItems.caseModelId,
      caseModelName: warehouseCaseModels.name,
      caseModelThumbPath: warehouseCaseModels.thumbPath,
      caseCategoryName: caseCategory.name,
      caseCategoryColor: caseCategory.color,
      quantity: warehouseBundleItems.quantity,
    })
    .from(warehouseBundleItems)
    .leftJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseBundleItems.itemModelId),
    )
    .leftJoin(itemCategory, eq(itemCategory.id, warehouseItemModels.categoryId))
    .leftJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseBundleItems.caseModelId),
    )
    .leftJoin(caseCategory, eq(caseCategory.id, warehouseCaseModels.categoryId))
    .where(inArray(warehouseBundleItems.bundleId, bundleIds))
    .orderBy(asc(warehouseBundleItems.id));

  const trackedItemIds = [
    ...new Set(
      rows
        .filter(
          (r) =>
            r.itemModelId &&
            r.itemModelKind === 'EQUIPAMENTO' &&
            r.itemModelEquipmentMode === 'INDIVIDUAL' &&
            r.itemModelTrackByAsset,
        )
        .map((r) => r.itemModelId!),
    ),
  ];
  const caseModelIds = [
    ...new Set(
      rows.filter((r) => r.caseModelId).map((r) => r.caseModelId!),
    ),
  ];

  const [assetStockRows, caseStockRows] = await Promise.all([
    trackedItemIds.length > 0
      ? db
          .select({
            itemModelId: warehouseAssets.itemModelId,
            value: count(),
          })
          .from(warehouseAssets)
          .innerJoin(
            warehouseItemModels,
            eq(warehouseItemModels.id, warehouseAssets.itemModelId),
          )
          .where(
            and(
              inArray(warehouseAssets.itemModelId, trackedItemIds),
              sql`${warehouseAssets.status} not in ('MANUTENCAO', 'BAIXADO')`,
              isNull(warehouseAssets.caseId),
              sql`${warehouseAssets.warehouseId} is not distinct from ${warehouseItemModels.warehouseId}`,
            ),
          )
          .groupBy(warehouseAssets.itemModelId)
      : Promise.resolve([]),
    caseModelIds.length > 0
      ? db
          .select({
            caseModelId: warehouseCases.caseModelId,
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

  const bulkQuantityModelIds = [
    ...new Set(
      rows
        .filter(
          (row) =>
            row.itemModelId &&
            row.itemModelKind === 'EQUIPAMENTO' &&
            row.itemModelEquipmentMode === 'INDIVIDUAL' &&
            !row.itemModelTrackByAsset,
        )
        .map((row) => row.itemModelId!),
    ),
  ];
  const bulkQuantityAvailability = await loadQuantityAvailability(
    db,
    bulkQuantityModelIds,
  );

  const assetStockByModel = new Map(
    assetStockRows.map((row) => [row.itemModelId, Number(row.value)]),
  );
  const caseStockByModel = new Map(
    caseStockRows.map((row) => [row.caseModelId, Number(row.value)]),
  );

  const map = new Map<string, WarehouseBundle['items']>();
  for (const row of rows) {
    const list = map.get(row.bundleId) ?? [];
    const isItem = Boolean(row.itemModelId);
    const isIndividual =
      row.itemModelKind === 'EQUIPAMENTO' &&
      row.itemModelEquipmentMode === 'INDIVIDUAL';
    const operationalStock = isItem
      ? !isIndividual
        ? 0
        : row.itemModelTrackByAsset
          ? (assetStockByModel.get(row.itemModelId!) ?? 0)
          : (bulkQuantityAvailability.get(row.itemModelId!)
              ?.availableStockQuantity ??
            row.itemModelBulkStock ??
            0)
      : (caseStockByModel.get(row.caseModelId!) ?? 0);

    list.push({
      id: row.id,
      itemModelId: row.itemModelId,
      itemModelName: row.itemModelName,
      caseModelId: row.caseModelId,
      caseModelName: row.caseModelName,
      categoryName: row.itemCategoryName ?? row.caseCategoryName ?? null,
      categoryColor: row.itemCategoryColor ?? row.caseCategoryColor ?? null,
      thumbPath: row.itemModelThumbPath ?? row.caseModelThumbPath ?? null,
      trackByAsset: isItem ? Boolean(row.itemModelTrackByAsset) : true,
      operationalStock,
      quantity: row.quantity,
    });
    map.set(row.bundleId, list);
  }
  return map;
}

function computeMaxKits(
  items: WarehouseBundle['items'],
  stockOf: (item: WarehouseBundle['items'][number]) => number,
): number {
  if (items.length === 0) return 0;
  return Math.min(
    ...items.map((item) =>
      Math.floor(Math.max(0, stockOf(item)) / item.quantity),
    ),
  );
}

async function validateBundleItems(
  items: Array<{
    itemModelId: string | null;
    caseModelId: string | null;
    quantity: number;
  }>,
  unitId?: string,
) {
  const itemIds = items
    .map((item) => item.itemModelId)
    .filter((id): id is string => Boolean(id));
  const caseIds = items
    .map((item) => item.caseModelId)
    .filter((id): id is string => Boolean(id));

  const [itemRows, caseRows] = await Promise.all([
    itemIds.length > 0
      ? db
          .select({
            id: warehouseItemModels.id,
            name: warehouseItemModels.name,
            equipmentMode: warehouseItemModels.equipmentMode,
            warehouseId: warehouseItemModels.warehouseId,
          })
          .from(warehouseItemModels)
          .where(inArray(warehouseItemModels.id, itemIds))
      : Promise.resolve([]),
    caseIds.length > 0
      ? db
          .select({
            id: warehouseCaseModels.id,
            name: warehouseCaseModels.name,
            warehouseId: warehouseCaseModels.warehouseId,
          })
          .from(warehouseCaseModels)
          .where(inArray(warehouseCaseModels.id, caseIds))
      : Promise.resolve([]),
  ]);

  if (itemRows.length !== new Set(itemIds).size) {
    throw new HttpError(
      400,
      'WAREHOUSE_BUNDLE_INVALID_ITEM_MODEL',
      'Um ou mais modelos de item do kit não existem.',
    );
  }

  if (caseRows.length !== new Set(caseIds).size) {
    throw new HttpError(
      400,
      'WAREHOUSE_BUNDLE_INVALID_CASE_MODEL',
      'Um ou mais modelos de case do kit não existem.',
    );
  }

  if (unitId !== undefined) {
    const mismatched =
      itemRows.find((row) => row.warehouseId !== unitId) ??
      caseRows.find((row) => row.warehouseId !== unitId);
    if (mismatched) {
      throw new HttpError(
        400,
        'KIT_ITEM_UNIT_MISMATCH',
        `O item "${mismatched.name}" pertence a outra unidade de armazém. Um Kit de equipamentos só pode conter modelos da própria unidade.`,
      );
    }
  }

  const caseOnlyEquipment = itemRows.find(
    (row) => row.equipmentMode === 'EM_CASE',
  );
  if (caseOnlyEquipment) {
    throw new HttpError(
      400,
      'EQUIPMENT_ONLY_ALLOWED_IN_CASES',
      `Equipamentos do tipo 'Em Case' não podem compor Kits de equipamentos (${caseOnlyEquipment.name}). Utilize o Case correspondente.`,
      { itemModelId: caseOnlyEquipment.id },
    );
  }
}

async function assertValidKitUnit(unitId: string) {
  const warehouse = await assertActiveWarehouse(db, unitId);
  if (!warehouse.hasWarehouse) {
    throw new HttpError(
      400,
      'WAREHOUSE_UNIT_INVALID',
      'A unidade selecionada não opera como Armazém.',
    );
  }
  return warehouse;
}

function mapBundleError(error: unknown): never {
  if (getPostgresErrorCode(error) === '23505') {
    const constraint =
      typeof error === 'object' && error !== null && 'constraint' in error
        ? String((error as { constraint?: unknown }).constraint ?? '')
        : '';
    if (constraint.toLowerCase().includes('code')) {
      throw new HttpError(
        409,
        'WAREHOUSE_BUNDLE_CODE_DUPLICATE',
        'Já existe um kit com este código.',
      );
    }
    throw new HttpError(
      409,
      'WAREHOUSE_BUNDLE_DUPLICATE',
      'Já existe um kit com este nome.',
    );
  }
  throw error;
}

export async function listWarehouseBundles(query: {
  q?: string;
  categoryId?: string;
  unitId?: string;
  eventId?: string;
  includeArchived?: boolean;
  isActive?: 'all' | 'true' | 'false';
  limit?: number;
}): Promise<WarehouseBundle[]> {
  const activeCondition =
    query.isActive === 'all' || query.includeArchived
      ? undefined
      : query.isActive === 'false'
        ? eq(warehouseBundles.isActive, false)
        : eq(warehouseBundles.isActive, true);
  const statement = db
    .select({
      bundle: warehouseBundles,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      unitName: warehouses.name,
      unitType: warehouses.unitType,
    })
    .from(warehouseBundles)
    .leftJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseBundles.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseBundles.warehouseId))
    .where(
      and(
        activeCondition,
        query.unitId
          ? eq(warehouseBundles.warehouseId, query.unitId)
          : undefined,
        query.categoryId
          ? eq(warehouseBundles.categoryId, query.categoryId)
          : undefined,
        query.q
          ? or(
              ilike(warehouseBundles.name, `%${query.q}%`),
              ilike(warehouseBundles.code, `%${query.q}%`),
              warehouseCodeSearchSql(query.q, warehouseBundles.code),
            )
          : undefined,
      ),
    )
    .orderBy(
      codeExactOrderSql(query.q, warehouseBundles.code, 'warehouse'),
      asc(warehouseBundles.name),
    );
  const rows = query.limit ? await statement.limit(query.limit) : await statement;

  const itemsByBundle = await loadBundleItems(rows.map((row) => row.bundle.id));

  let availabilityByKey: Map<
    string,
    { availableForEvent: number; availableToAdd: number }
  > | null = null;
  if (query.eventId) {
    const uniqueRefs = new Map<
      string,
      { targetType: LogisticsTargetType; modelId: string; requestedQuantity: number }
    >();
    for (const items of itemsByBundle.values()) {
      for (const item of items) {
        const targetType: LogisticsTargetType = item.itemModelId
          ? 'ITEM_MODEL'
          : 'CASE_MODEL';
        const modelId = item.itemModelId ?? item.caseModelId;
        if (!modelId) continue;
        const key = `${targetType}:${modelId}`;
        if (!uniqueRefs.has(key)) {
          uniqueRefs.set(key, { targetType, modelId, requestedQuantity: 0 });
        }
      }
    }
    availabilityByKey = await loadModelAvailability(query.eventId, [
      ...uniqueRefs.values(),
    ]);
  }

  return rows.map((row) => {
    const items = itemsByBundle.get(row.bundle.id) ?? [];
    const maxPhysicalKits = computeMaxKits(
      items,
      (item) => item.operationalStock,
    );

    let availableKitsInWindow: number | undefined;
    let limitingItems: WarehouseBundleLimitingItem[] = [];

    if (availabilityByKey) {
      const evaluated = items.map((item) => {
        const targetType: LogisticsTargetType = item.itemModelId
          ? 'ITEM_MODEL'
          : 'CASE_MODEL';
        const modelId = (item.itemModelId ?? item.caseModelId)!;
        const modelName = item.itemModelName ?? item.caseModelName ?? 'Item';
        const availableToAdd =
          availabilityByKey?.get(`${targetType}:${modelId}`)?.availableToAdd ??
          0;
        const maxKitsFromItem = Math.floor(
          Math.max(0, availableToAdd) / item.quantity,
        );
        return {
          targetType,
          modelId,
          modelName,
          requiredPerKit: item.quantity,
          availableToAdd,
          maxKitsFromItem,
        };
      });

      availableKitsInWindow =
        evaluated.length === 0
          ? 0
          : Math.min(...evaluated.map((entry) => entry.maxKitsFromItem));

      limitingItems = evaluated
        .filter(
          (entry) =>
            entry.maxKitsFromItem === availableKitsInWindow ||
            entry.maxKitsFromItem === 0,
        )
        .sort((a, b) => a.maxKitsFromItem - b.maxKitsFromItem);
    }

    return {
      id: row.bundle.id,
      code: row.bundle.code,
      warehouseId: row.bundle.warehouseId,
      unitId: row.bundle.warehouseId,
      unitName: row.unitName ?? null,
      unitType: row.unitType as WarehouseBundle['unitType'],
      categoryId: row.bundle.categoryId,
      categoryName: row.categoryName ?? null,
      categoryColor: row.categoryColor ?? null,
      name: row.bundle.name,
      description: row.bundle.description,
      isActive: row.bundle.isActive,
      maxPhysicalKits,
      ...(availableKitsInWindow !== undefined
        ? {
            availableForEvent: availableKitsInWindow,
            availableKitsInWindow,
          }
        : {}),
      limitingItems,
      items,
      createdAt: row.bundle.createdAt.toISOString(),
      updatedAt: row.bundle.updatedAt.toISOString(),
    };
  });
}

export async function getWarehouseBundle(id: string): Promise<WarehouseBundle> {
  const [row] = await db
    .select({
      bundle: warehouseBundles,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      unitName: warehouses.name,
      unitType: warehouses.unitType,
    })
    .from(warehouseBundles)
    .leftJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseBundles.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseBundles.warehouseId))
    .where(eq(warehouseBundles.id, id))
    .limit(1);

  if (!row) {
    throw new HttpError(
      404,
      'WAREHOUSE_BUNDLE_NOT_FOUND',
      'Kit não encontrado.',
    );
  }

  const itemsByBundle = await loadBundleItems([id]);
  const items = itemsByBundle.get(id) ?? [];

  return {
    id: row.bundle.id,
    code: row.bundle.code,
    warehouseId: row.bundle.warehouseId,
    unitId: row.bundle.warehouseId,
    unitName: row.unitName ?? null,
    unitType: row.unitType as WarehouseBundle['unitType'],
    categoryId: row.bundle.categoryId,
    categoryName: row.categoryName ?? null,
    categoryColor: row.categoryColor ?? null,
    name: row.bundle.name,
    description: row.bundle.description,
    isActive: row.bundle.isActive,
    maxPhysicalKits: computeMaxKits(items, (item) => item.operationalStock),
    limitingItems: [],
    items,
    createdAt: row.bundle.createdAt.toISOString(),
    updatedAt: row.bundle.updatedAt.toISOString(),
  };
}

export async function createWarehouseBundle(
  input: WarehouseBundleCreateRequest,
): Promise<WarehouseBundle> {
  await assertValidKitUnit(input.unitId);
  if (input.categoryId) {
    await getCategoryOrThrow(db, input.categoryId);
  }
  await validateBundleItems(input.items, input.unitId);

  try {
    const bundleId = await db.transaction(async (tx) => {
      const code = input.code
        ? await reserveWarehouseCode(tx, input.code)
        : (await nextWarehouseCodes(tx, 1))[0];
      if (!code) throw new Error('Unable to allocate warehouse bundle code');
      const [created] = await tx
        .insert(warehouseBundles)
        .values({
          code,
          warehouseId: input.unitId,
          categoryId: input.categoryId ?? null,
          name: input.name,
          description: input.description ?? null,
          updatedAt: new Date(),
        })
        .returning({ id: warehouseBundles.id });

      if (!created) throw new Error('Unable to create warehouse bundle');

      if (input.items.length > 0) {
        await tx.insert(warehouseBundleItems).values(
          input.items.map((item) => ({
            bundleId: created.id,
            itemModelId: item.itemModelId,
            caseModelId: item.caseModelId,
            quantity: item.quantity,
          })),
        );
      }

      return created.id;
    });

    return getWarehouseBundle(bundleId);
  } catch (error) {
    mapBundleError(error);
  }
}

export async function updateWarehouseBundle(
  id: string,
  input: WarehouseBundleUpdateRequest,
): Promise<WarehouseBundle> {
  const existing = await getWarehouseBundle(id);
  const targetUnitId = input.unitId ?? existing.unitId;
  if (!targetUnitId) {
    throw new HttpError(
      400,
      'KIT_UNIT_REQUIRED',
      'Selecione a unidade do Kit de equipamentos.',
    );
  }
  await assertValidKitUnit(targetUnitId);
  if (input.categoryId) {
    await getCategoryOrThrow(db, input.categoryId);
  }
  if (input.items !== undefined) {
    await validateBundleItems(input.items, targetUnitId);
  } else if (targetUnitId !== existing.unitId) {
    await validateBundleItems(
      existing.items.map((item) => ({
        itemModelId: item.itemModelId,
        caseModelId: item.caseModelId,
        quantity: item.quantity,
      })),
      targetUnitId,
    );
  }

  try {
    await db.transaction(async (tx) => {
      const nextCode =
        input.code !== undefined
          ? await reserveWarehouseCode(tx, input.code, {
              table: 'bundle',
              id,
            })
          : undefined;
      await tx
        .update(warehouseBundles)
        .set({
          ...(nextCode !== undefined ? { code: nextCode } : {}),
          warehouseId: targetUnitId,
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId }
            : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(warehouseBundles.id, id));

      if (input.items !== undefined) {
        await tx
          .delete(warehouseBundleItems)
          .where(eq(warehouseBundleItems.bundleId, id));

        if (input.items.length > 0) {
          await tx.insert(warehouseBundleItems).values(
            input.items.map((item) => ({
              bundleId: id,
              itemModelId: item.itemModelId,
              caseModelId: item.caseModelId,
              quantity: item.quantity,
            })),
          );
        }
      }
    });

    return getWarehouseBundle(id);
  } catch (error) {
    mapBundleError(error);
  }
}

export async function setWarehouseBundleActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseBundle> {
  await getWarehouseBundle(id);
  await db
    .update(warehouseBundles)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(warehouseBundles.id, id));
  return getWarehouseBundle(id);
}

export async function deleteWarehouseBundle(
  id: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const bundle = await getWarehouseBundle(id);

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(logisticsDemands)
        .set({ sourceBundleId: null })
        .where(eq(logisticsDemands.sourceBundleId, id));
      await tx
        .delete(warehouseBundleItems)
        .where(eq(warehouseBundleItems.bundleId, id));
      await tx.delete(warehouseBundles).where(eq(warehouseBundles.id, id));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'logistics',
        entityType: 'logistics_kit',
        entityId: bundle.id,
        snapshot: {
          id: bundle.id,
          code: bundle.code,
          name: bundle.name,
          categoryId: bundle.categoryId,
          itemsCount: bundle.items.length,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o kit '${bundle.name}' porque existem vínculos ativos.`,
      );
    }
    throw error;
  }
}
