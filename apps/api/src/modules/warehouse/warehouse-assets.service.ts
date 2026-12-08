import type {
  WarehouseAsset,
  WarehouseAssetBatchCreateRequest,
  WarehouseAssetDetail,
  WarehouseAssetListQuery,
  WarehouseAssetUpdateRequest,
  WarehouseAssetsResponse,
} from '@portalone/shared';
import { and, asc, count, eq, ilike, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  warehouseAssets,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  addWarehouseHistory,
  allocateWarehouseNumbers,
  formatWarehouseCode,
  getCategoryOrThrow,
  getItemModelOrThrow,
  loadWarehouseHistory,
  type WarehouseDb,
} from './warehouse-shared.service.js';
import { assertAssetNotTerminal } from './warehouse-state.service.js';

type AssetRow = {
  asset: typeof warehouseAssets.$inferSelect;
  itemModelName: string;
  itemModelKind: string;
  categoryId: string;
  categoryName: string;
  categoryPrefix: string;
  caseCode: string | null;
  imagePath: string | null;
  thumbPath: string | null;
};

function toAsset(row: AssetRow): WarehouseAsset {
  return {
    id: row.asset.id,
    assetCode: row.asset.assetCode,
    itemModelId: row.asset.itemModelId,
    itemModelName: row.itemModelName,
    itemModelKind: row.itemModelKind as WarehouseAsset['itemModelKind'],
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    categoryPrefix: row.categoryPrefix,
    caseId: row.asset.caseId,
    caseCode: row.caseCode,
    status: row.asset.status as WarehouseAsset['status'],
    serialNumber: row.asset.serialNumber,
    locationLabel: row.asset.locationLabel,
    notes: row.asset.notes,
    retiredAt: row.asset.retiredAt?.toISOString() ?? null,
    retiredReason: row.asset.retiredReason,
    imagePath: row.imagePath,
    thumbPath: row.thumbPath,
    createdAt: row.asset.createdAt.toISOString(),
    updatedAt: row.asset.updatedAt.toISOString(),
  };
}

function baseAssetQuery() {
  return db
    .select({
      asset: warehouseAssets,
      itemModelName: warehouseItemModels.name,
      itemModelKind: warehouseItemModels.itemKind,
      categoryId: warehouseItemModels.categoryId,
      categoryName: warehouseCategories.name,
      categoryPrefix: warehouseCategories.prefix,
      caseCode: warehouseCases.caseCode,
      imagePath: warehouseItemModels.imagePath,
      thumbPath: warehouseItemModels.thumbPath,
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
    .leftJoin(warehouseCases, eq(warehouseCases.id, warehouseAssets.caseId));
}

function buildAssetConditions(query: WarehouseAssetListQuery) {
  const conditions = [];
  if (query.categoryId) conditions.push(eq(warehouseItemModels.categoryId, query.categoryId));
  if (query.itemModelId) conditions.push(eq(warehouseAssets.itemModelId, query.itemModelId));
  if (query.status !== 'ALL') conditions.push(eq(warehouseAssets.status, query.status));
  if (query.inCase === 'YES') conditions.push(isNotNull(warehouseAssets.caseId));
  if (query.inCase === 'NO') conditions.push(isNull(warehouseAssets.caseId));
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouseAssets.assetCode, pattern),
        ilike(warehouseAssets.serialNumber, pattern),
        ilike(warehouseAssets.locationLabel, pattern),
        ilike(warehouseItemModels.name, pattern),
        ilike(warehouseItemModels.brand, pattern),
        ilike(warehouseCategories.name, pattern),
        ilike(warehouseCategories.prefix, pattern),
      )!,
    );
  }
  return conditions;
}

export async function listWarehouseAssets(
  query: WarehouseAssetListQuery,
): Promise<WarehouseAssetsResponse> {
  const conditions = buildAssetConditions(query);
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.pageSize;

  const [rows, totalRow] = await Promise.all([
    baseAssetQuery()
      .where(where)
      .orderBy(asc(warehouseAssets.assetCode))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ value: count() })
      .from(warehouseAssets)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseAssets.itemModelId),
      )
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .where(where),
  ]);

  return {
    items: rows.map((row) => toAsset(row as AssetRow)),
    total: totalRow[0]?.value ?? 0,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function loadWarehouseAssetsByIds(ids: string[]): Promise<WarehouseAsset[]> {
  if (ids.length === 0) return [];
  const rows = await baseAssetQuery()
    .where(inArray(warehouseAssets.id, ids))
    .orderBy(asc(warehouseAssets.assetCode));
  return rows.map((row) => toAsset(row as AssetRow));
}

async function loadAssetDetailRow(assetId: string): Promise<AssetRow> {
  const rows = await baseAssetQuery()
    .where(eq(warehouseAssets.id, assetId))
    .limit(1);
  if (!rows[0]) {
    throw new HttpError(
      404,
      'WAREHOUSE_ASSET_NOT_FOUND',
      'Patrimônio não encontrado.',
    );
  }
  return rows[0] as AssetRow;
}

export async function getWarehouseAssetDetail(
  assetId: string,
): Promise<WarehouseAssetDetail> {
  const row = await loadAssetDetailRow(assetId);
  return {
    ...toAsset(row),
    history: await loadWarehouseHistory('ASSET', assetId),
  };
}

export async function createWarehouseAssetsBatch(
  input: WarehouseAssetBatchCreateRequest,
  actorUserId: string,
): Promise<WarehouseAsset[]> {
  const createdIds = await db.transaction(async (tx) => {
    const itemModel = await getItemModelOrThrow(tx, input.itemModelId);
    const category = await getCategoryOrThrow(tx, itemModel.categoryId);

    if (!itemModel.isActive) {
      throw new HttpError(
        409,
        'WAREHOUSE_ITEM_MODEL_ARCHIVED',
        'Não é possível criar patrimônios para um modelo arquivado.',
      );
    }

    if (!itemModel.trackByAsset) {
      throw new HttpError(
        409,
        'MODEL_NOT_ASSET_TRACKED',
        'Este modelo não é controlado por patrimônio. Ajuste a quantidade em estoque no cadastro do modelo.',
      );
    }

    const numbers = await allocateWarehouseNumbers(
      tx,
      category.id,
      'ASSET',
      input.quantity,
    );
    const serialNumber =
      input.quantity === 1 ? (input.serialNumbers?.[0] ?? null) : null;

    const inserted = await tx
      .insert(warehouseAssets)
      .values(
        numbers.map((number) => ({
          assetCode: formatWarehouseCode(category.prefix, number, 'ASSET'),
          itemModelId: itemModel.id,
          status: 'DISPONIVEL' as const,
          serialNumber,
          locationLabel: input.locationLabel ?? null,
          notes: input.notes ?? null,
          updatedAt: new Date(),
        })),
      )
      .returning({ id: warehouseAssets.id });

    for (const asset of inserted) {
      await addWarehouseHistory(tx, {
        entityType: 'ASSET',
        assetId: asset.id,
        action: 'CREATED',
        toStatus: 'DISPONIVEL',
        notes: 'Patrimônio criado.',
        actorUserId,
      });
    }

    return inserted.map((row) => row.id);
  });

  return loadWarehouseAssetsByIds(createdIds);
}

export async function updateWarehouseAsset(
  assetId: string,
  input: WarehouseAssetUpdateRequest,
  actorUserId: string,
): Promise<WarehouseAssetDetail> {
  await db.transaction(async (tx) => {
    await assertAssetNotTerminal(tx, assetId);
    await tx
      .update(warehouseAssets)
      .set({
        ...(input.serialNumber !== undefined
          ? { serialNumber: input.serialNumber }
          : {}),
        ...(input.locationLabel !== undefined
          ? { locationLabel: input.locationLabel }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(warehouseAssets.id, assetId));

    await addWarehouseHistory(tx, {
      entityType: 'ASSET',
      assetId,
      action: 'UPDATED',
      notes: 'Dados cadastrais do patrimônio atualizados.',
      actorUserId,
    });
  });

  return getWarehouseAssetDetail(assetId);
}

export async function getWarehouseAssetByCode(
  executor: WarehouseDb,
  assetCode: string,
) {
  const [asset] = await executor
    .select()
    .from(warehouseAssets)
    .where(eq(warehouseAssets.assetCode, assetCode))
    .limit(1);
  return asset ?? null;
}
