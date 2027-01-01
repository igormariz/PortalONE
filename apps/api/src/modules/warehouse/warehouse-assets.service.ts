import {
  normalizeWarehouseCode,
  type WarehouseAsset,
  type WarehouseAssetBatchCreateRequest,
  type WarehouseAssetDetail,
  type WarehouseAssetListQuery,
  type WarehouseAssetUpdateRequest,
  type WarehouseAssetsResponse,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  eq,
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
  cities,
  logisticsAllocations,
  states,
  warehouseAssetHistory,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import {
  codeExactOrderSql,
  warehouseCodeSearchSql,
} from '../../lib/code-search.js';
import {
  loadEquipmentCapacitySnapshots,
  lockEquipmentModelsForCapacity,
} from './warehouse-capacity.service.js';
import {
  addWarehouseHistory,
  getItemModelOrThrow,
  loadWarehouseHistory,
  nextWarehouseCodes,
  reserveWarehouseCode,
  type WarehouseDb,
} from './warehouse-shared.service.js';
import {
  assertActiveWarehouse,
  getWarehouseName,
  getWarehouseLocation,
  warehouseReferenceFromRow,
  type WarehouseJoinRow,
} from '../warehouses/warehouses.service.js';
import { assertAssetNotTerminal, assertNotAllocatedInField } from './warehouse-state.service.js';

type AssetRow = WarehouseJoinRow & {
  asset: typeof warehouseAssets.$inferSelect;
  itemModelName: string;
  itemModelKind: string;
  categoryId: string;
  categoryName: string;
  categoryPrefix: string;
  categoryColor: string;
  caseCode: string | null;
  caseName: string | null;
  caseNickname: string | null;
  allocationStatus: 'ALOCADO' | 'RETIRADO' | null;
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
    categoryColor: row.categoryColor,
    caseId: row.asset.caseId,
    caseCode: row.caseCode,
    caseName: row.caseName,
    caseNickname: row.caseNickname,
    allocationStatus: row.allocationStatus,
    warehouseId: row.asset.warehouseId,
    warehouse: warehouseReferenceFromRow(row),
    status: row.asset.status as WarehouseAsset['status'],
    serialNumber: row.asset.serialNumber,
    acquiredAt: row.asset.acquiredAt,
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
      categoryColor: warehouseCategories.color,
      caseCode: warehouseCases.caseCode,
      caseName: warehouseCaseModels.name,
      caseNickname: warehouseCases.nickname,
      allocationStatus: sql<'ALOCADO' | 'RETIRADO' | null>`case when exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" = 'RETIRADO') then 'RETIRADO' when exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" = 'ALOCADO') then 'ALOCADO' else null end`,
      imagePath: warehouseItemModels.imagePath,
      thumbPath: warehouseItemModels.thumbPath,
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
    .leftJoin(warehouseCases, eq(warehouseCases.id, warehouseAssets.caseId))
    .leftJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseCases.caseModelId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseAssets.warehouseId))
    .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
    .leftJoin(states, eq(states.id, warehouses.addressStateId));
}

function buildAssetConditions(query: WarehouseAssetListQuery) {
  const conditions = [];
  if (query.categoryId) conditions.push(eq(warehouseItemModels.categoryId, query.categoryId));
  if (query.itemModelId) conditions.push(eq(warehouseAssets.itemModelId, query.itemModelId));
  if (query.warehouseId === 'NONE') {
    conditions.push(isNull(warehouseAssets.warehouseId));
  } else if (query.warehouseId) {
    conditions.push(eq(warehouseAssets.warehouseId, query.warehouseId));
  }
  if (query.status === 'ALOCADO') {
    conditions.push(ne(warehouseAssets.status, 'BAIXADO'));
    conditions.push(
      sql`exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" = 'ALOCADO')`,
    );
    conditions.push(
      sql`not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" = 'RETIRADO')`,
    );
  } else if (query.status === 'RETIRADO' || query.status === 'EM_CAMPO') {
    conditions.push(ne(warehouseAssets.status, 'BAIXADO'));
    conditions.push(
      sql`exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" = 'RETIRADO')`,
    );
  } else if (query.status === 'DISPONIVEL') {
    conditions.push(eq(warehouseAssets.status, 'DISPONIVEL'));
    conditions.push(
      sql`not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" in ('ALOCADO', 'RETIRADO'))`,
    );
    conditions.push(
      sql`not exists (select 1 from "warehouse_maintenance_orders" "mo" where "mo"."asset_id" = "warehouse_assets"."id" and "mo"."status" in ('OPEN', 'IN_PROGRESS'))`,
    );
  } else if (query.status !== 'ALL') {
    conditions.push(eq(warehouseAssets.status, query.status));
  } else {
    conditions.push(ne(warehouseAssets.status, 'BAIXADO'));
  }
  if (query.caseLink === 'LINKED' || query.inCase === 'YES') {
    conditions.push(isNotNull(warehouseAssets.caseId));
  } else if (query.caseLink === 'UNLINKED' || query.inCase === 'NO') {
    conditions.push(isNull(warehouseAssets.caseId));
  }
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouseAssets.assetCode, pattern),
        warehouseCodeSearchSql(query.q, warehouseAssets.assetCode),
        ilike(warehouseCases.caseCode, pattern),
        warehouseCodeSearchSql(query.q, warehouseCases.caseCode),
        ilike(warehouseAssets.serialNumber, pattern),
        ilike(warehouseAssets.locationLabel, pattern),
        ilike(warehouseItemModels.name, pattern),
        ilike(warehouseItemModels.brand, pattern),
        ilike(warehouseCategories.name, pattern),
        ilike(warehouseCategories.prefix, pattern),
        ilike(warehouseCases.nickname, pattern),
        ilike(warehouses.name, pattern),
        ilike(cities.name, pattern),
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
      .orderBy(
        codeExactOrderSql(query.q, warehouseAssets.assetCode, 'warehouse'),
        asc(warehouseAssets.assetCode),
      )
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
      .leftJoin(warehouseCases, eq(warehouseCases.id, warehouseAssets.caseId))
      .leftJoin(warehouses, eq(warehouses.id, warehouseAssets.warehouseId))
      .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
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
      'Equipamento não encontrado.',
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
    warehouse: row.asset.warehouseId
      ? await getWarehouseLocation(row.asset.warehouseId)
      : null,
    history: await loadWarehouseHistory('ASSET', assetId),
  };
}

export async function createWarehouseAssetsBatch(
  input: WarehouseAssetBatchCreateRequest,
  actorUserId: string,
): Promise<WarehouseAsset[]> {
  const createdIds = await db.transaction(async (tx) => {
    if (!input.warehouseId) {
      throw new HttpError(
        400,
        'WAREHOUSE_UNIT_REQUIRED',
        'Selecione a unidade ativa do Armazém para cadastrar equipamentos.',
      );
    }
    const itemModel = await getItemModelOrThrow(tx, input.itemModelId);
    const warehouse = await assertActiveWarehouse(tx, input.warehouseId);
    if (!warehouse.hasWarehouse) {
      throw new HttpError(
        400,
        'WAREHOUSE_UNIT_INVALID',
        'A unidade selecionada não opera como Armazém.',
      );
    }
    if (itemModel.warehouseId !== warehouse.id) {
      throw new HttpError(
        400,
        'WAREHOUSE_ITEM_MODEL_UNIT_MISMATCH',
        'O modelo de equipamento selecionado pertence a outra unidade de armazém.',
      );
    }

    if (!itemModel.isActive) {
      throw new HttpError(
        409,
        'WAREHOUSE_ITEM_MODEL_ARCHIVED',
        'Não é possível criar equipamentos para um modelo arquivado.',
      );
    }

    if (!itemModel.trackByAsset) {
      throw new HttpError(
        409,
        'MODEL_NOT_ASSET_TRACKED',
        'Este modelo é controlado por quantidade. Ajuste o saldo total em estoque no cadastro do modelo.',
      );
    }

    const codes = input.code
      ? [await reserveWarehouseCode(tx, input.code)]
      : await nextWarehouseCodes(tx, input.quantity);
    const serialNumber =
      input.quantity === 1 ? (input.serialNumbers?.[0] ?? null) : null;

    const inserted = await tx
      .insert(warehouseAssets)
      .values(
        codes.map((assetCode) => ({
          assetCode,
          itemModelId: itemModel.id,
          warehouseId: warehouse.id,
          status: 'DISPONIVEL' as const,
          serialNumber,
          acquiredAt: input.acquiredAt ?? null,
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
        notes: warehouse
          ? `Equipamento criado no armazém ${warehouse.name}.`
          : 'Equipamento criado.',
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
    const asset = await assertAssetNotTerminal(tx, assetId);
    const nextAssetCode =
      input.code !== undefined
        ? await reserveWarehouseCode(tx, input.code, {
            table: 'asset',
            id: assetId,
          })
        : asset.assetCode;
    let nextWarehouseId: string | null | undefined;
    let warehouseNote: string | null = null;

    if (
      input.warehouseId !== undefined &&
      input.warehouseId !== asset.warehouseId
    ) {
      await assertNotAllocatedInField(tx, 'ASSET', assetId);
      if (asset.caseId) {
        await assertNotAllocatedInField(tx, 'CASE', asset.caseId);
      }
      const fromName = asset.warehouseId
        ? await getWarehouseName(tx, asset.warehouseId)
        : null;
      let toName: string | null = null;

      if (input.warehouseId) {
        const warehouse = await assertActiveWarehouse(tx, input.warehouseId);
        toName = warehouse.name;
      }

      nextWarehouseId = input.warehouseId;
      warehouseNote = `Armazém alterado: ${fromName ?? 'Sem armazém'} → ${
        toName ?? 'Sem armazém'
      }.`;
    }

    await tx
      .update(warehouseAssets)
      .set({
        assetCode: nextAssetCode,
        ...(nextWarehouseId !== undefined
          ? { warehouseId: nextWarehouseId }
          : {}),
        ...(input.serialNumber !== undefined
          ? { serialNumber: input.serialNumber }
          : {}),
        ...(input.acquiredAt !== undefined
          ? { acquiredAt: input.acquiredAt }
          : {}),
        ...(input.locationLabel !== undefined
          ? { locationLabel: input.locationLabel }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(warehouseAssets.id, assetId));

    const codeNote =
      nextAssetCode !== asset.assetCode
        ? `Código alterado de ${asset.assetCode} para ${nextAssetCode}. `
        : '';
    await addWarehouseHistory(tx, {
      entityType: 'ASSET',
      assetId,
      action: 'UPDATED',
      notes:
        `${codeNote}${warehouseNote ?? 'Dados cadastrais do equipamento atualizados.'}`,
      actorUserId,
    });
  });

  return getWarehouseAssetDetail(assetId);
}

export async function getWarehouseAssetByCode(
  executor: WarehouseDb,
  assetCode: string,
) {
  const normalized = normalizeWarehouseCode(assetCode) ?? assetCode.trim();
  const [asset] = await executor
    .select()
    .from(warehouseAssets)
    .where(eq(warehouseAssets.assetCode, normalized))
    .limit(1);
  return asset ?? null;
}

export async function deleteWarehouseAsset(
  assetId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [existing] = await db
    .select({
      asset: warehouseAssets,
      modelName: warehouseItemModels.name,
      itemKind: warehouseItemModels.itemKind,
    })
    .from(warehouseAssets)
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, warehouseAssets.itemModelId),
    )
    .where(eq(warehouseAssets.id, assetId))
    .limit(1);

  if (!existing) {
    throw new HttpError(404, 'WAREHOUSE_ASSET_NOT_FOUND', 'Equipamento não encontrado.');
  }

  const { asset, modelName, itemKind } = existing;

  if (asset.caseId) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o equipamento '${asset.assetCode}' porque ele está vinculado a um case. Desvincule-o do case antes de excluir.`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await lockEquipmentModelsForCapacity(tx, [asset.itemModelId]);

      const [activeAlloc] = await tx
        .select({ value: count() })
        .from(logisticsAllocations)
        .where(
          and(
            eq(logisticsAllocations.assetId, assetId),
            inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
          ),
        );

      if (Number(activeAlloc?.value ?? 0) > 0) {
        throw new HttpError(
          409,
          'DELETE_CONFLICT',
          `Não é possível excluir o equipamento '${asset.assetCode}' porque ele está alocado ou em campo em um evento ativo.`,
        );
      }

      const [anyAlloc] = await tx
        .select({ value: count() })
        .from(logisticsAllocations)
        .where(eq(logisticsAllocations.assetId, assetId));

      if (Number(anyAlloc?.value ?? 0) > 0) {
        throw new HttpError(
          409,
          'DELETE_CONFLICT',
          `Não é possível excluir o equipamento '${asset.assetCode}' porque ele possui ${Number(anyAlloc?.value ?? 0)} registro(s) de alocação em eventos. Exclua os eventos vinculados ou dê baixa no equipamento.`,
        );
      }

      if (itemKind === 'EQUIPAMENTO' && asset.status !== 'BAIXADO') {
        const snapshots = await loadEquipmentCapacitySnapshots(tx, [asset.itemModelId]);
        const cap = snapshots.get(asset.itemModelId);
        if (cap && cap.totalActiveEquipment - 1 < cap.allocatedSlotsAcrossActiveCases) {
          throw new HttpError(
            409,
            'DELETE_CONFLICT',
            `Não é possível excluir '${asset.assetCode}' (${modelName}): existem ${cap.allocatedSlotsAcrossActiveCases} vaga(s) exigida(s) por cases ativos e restariam apenas ${Math.max(0, cap.totalActiveEquipment - 1)} unidade(s). Exclua ou dê baixa no case correspondente primeiro.`,
          );
        }
      }

      await tx
        .delete(warehouseAssetHistory)
        .where(eq(warehouseAssetHistory.assetId, assetId));
      await tx.delete(warehouseAssets).where(eq(warehouseAssets.id, assetId));

      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'equipment',
        entityType: 'warehouse_asset',
        entityId: asset.id,
        snapshot: {
          id: asset.id,
          assetCode: asset.assetCode,
          itemModelId: asset.itemModelId,
          modelName,
          status: asset.status,
          serialNumber: asset.serialNumber,
          warehouseId: asset.warehouseId,
        },
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o equipamento '${asset.assetCode}' porque existem registros vinculados a ele.`,
      );
    }
    throw error;
  }
}
