import type {
  WarehouseBundle,
  WarehouseBundleCreateRequest,
  WarehouseBundleUpdateRequest,
} from '@portalone/shared';
import { and, asc, eq, ilike, inArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  warehouseBundleItems,
  warehouseBundles,
  warehouseCaseModels,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';

async function loadBundleItems(bundleIds: string[]) {
  if (bundleIds.length === 0) return new Map<string, WarehouseBundle['items']>();

  const rows = await db
    .select({
      id: warehouseBundleItems.id,
      bundleId: warehouseBundleItems.bundleId,
      itemModelId: warehouseBundleItems.itemModelId,
      itemModelName: warehouseItemModels.name,
      caseModelId: warehouseBundleItems.caseModelId,
      caseModelName: warehouseCaseModels.name,
      quantity: warehouseBundleItems.quantity,
    })
    .from(warehouseBundleItems)
    .leftJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseBundleItems.itemModelId),
    )
    .leftJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseBundleItems.caseModelId),
    )
    .where(inArray(warehouseBundleItems.bundleId, bundleIds))
    .orderBy(asc(warehouseBundleItems.id));

  const map = new Map<string, WarehouseBundle['items']>();
  for (const row of rows) {
    const list = map.get(row.bundleId) ?? [];
    list.push({
      id: row.id,
      itemModelId: row.itemModelId,
      itemModelName: row.itemModelName,
      caseModelId: row.caseModelId,
      caseModelName: row.caseModelName,
      quantity: row.quantity,
    });
    map.set(row.bundleId, list);
  }
  return map;
}

async function validateBundleItems(
  items: Array<{
    itemModelId: string | null;
    caseModelId: string | null;
    quantity: number;
  }>,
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
          .select({ id: warehouseItemModels.id })
          .from(warehouseItemModels)
          .where(inArray(warehouseItemModels.id, itemIds))
      : Promise.resolve([]),
    caseIds.length > 0
      ? db
          .select({ id: warehouseCaseModels.id })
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
}

function mapBundleError(error: unknown): never {
  if (getPostgresErrorCode(error) === '23505') {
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
    .select()
    .from(warehouseBundles)
    .where(
      and(
        activeCondition,
        query.q ? ilike(warehouseBundles.name, `%${query.q}%`) : undefined,
      ),
    )
    .orderBy(asc(warehouseBundles.name));
  const rows = query.limit ? await statement.limit(query.limit) : await statement;

  const itemsByBundle = await loadBundleItems(rows.map((row) => row.id));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: row.isActive,
    items: itemsByBundle.get(row.id) ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function getWarehouseBundle(id: string): Promise<WarehouseBundle> {
  const [row] = await db
    .select()
    .from(warehouseBundles)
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

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: row.isActive,
    items: itemsByBundle.get(id) ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function createWarehouseBundle(
  input: WarehouseBundleCreateRequest,
): Promise<WarehouseBundle> {
  await validateBundleItems(input.items);

  try {
    const bundleId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(warehouseBundles)
        .values({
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
  await getWarehouseBundle(id);
  if (input.items !== undefined) {
    await validateBundleItems(input.items);
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(warehouseBundles)
        .set({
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
