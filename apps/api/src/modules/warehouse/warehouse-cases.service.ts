import type {
  WarehouseAsset,
  WarehouseAvailableAssetsQuery,
  WarehouseCase,
  WarehouseCaseBatchCreateRequest,
  WarehouseCaseDetail,
  WarehouseCaseLinkAssetsRequest,
  WarehouseCaseListQuery,
  WarehouseCaseUpdateRequest,
  WarehouseCasesResponse,
} from '@portalone/shared';
import { and, asc, count, eq, ilike, inArray, isNull, ne, or } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  cities,
  states,
  warehouseAssets,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  addWarehouseHistory,
  allocateWarehouseNumbers,
  formatWarehouseCode,
  getCaseModelOrThrow,
  getCategoryOrThrow,
  getItemModelOrThrow,
  loadWarehouseHistory,
  type WarehouseDb,
} from './warehouse-shared.service.js';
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
  categoryId: string;
  categoryName: string;
  categoryPrefix: string;
  imagePath: string | null;
  thumbPath: string | null;
};

function toCase(
  row: CaseRow,
  linkedAssetCount: number,
  expectedItemCount: number,
): WarehouseCase {
  return {
    id: row.case.id,
    caseCode: row.case.caseCode,
    caseModelId: row.case.caseModelId,
    caseModelName: row.caseModelName,
    warehouseId: row.case.warehouseId,
    warehouse: warehouseReferenceFromRow(row),
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    categoryPrefix: row.categoryPrefix,
    status: row.case.status as WarehouseCase['status'],
    integrityStatus:
      row.case.integrityStatus as WarehouseCase['integrityStatus'],
    serialNumber: row.case.serialNumber,
    locationLabel: row.case.locationLabel,
    notes: row.case.notes,
    retiredAt: row.case.retiredAt?.toISOString() ?? null,
    retiredReason: row.case.retiredReason,
    imagePath: row.imagePath,
    thumbPath: row.thumbPath,
    linkedAssetCount,
    expectedItemCount,
    createdAt: row.case.createdAt.toISOString(),
    updatedAt: row.case.updatedAt.toISOString(),
  };
}

function baseCaseQuery() {
  return db
    .select({
      case: warehouseCases,
      caseModelName: warehouseCaseModels.name,
      categoryId: warehouseCaseModels.categoryId,
      categoryName: warehouseCategories.name,
      categoryPrefix: warehouseCategories.prefix,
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

async function loadCaseAggregates(caseIds: string[], caseModelIds: string[]) {
  const linkedMap = new Map<string, number>();
  const expectedMap = new Map<string, number>();

  if (caseIds.length > 0) {
    const linkedRows = await db
      .select({ caseId: warehouseAssets.caseId, value: count() })
      .from(warehouseAssets)
      .where(inArray(warehouseAssets.caseId, caseIds))
      .groupBy(warehouseAssets.caseId);
    for (const row of linkedRows) {
      if (row.caseId) linkedMap.set(row.caseId, row.value);
    }
  }

  if (caseModelIds.length > 0) {
    const expectedRows = await db
      .select({
        caseModelId: warehouseCaseModelItems.caseModelId,
        value: count(),
      })
      .from(warehouseCaseModelItems)
      .where(inArray(warehouseCaseModelItems.caseModelId, caseModelIds))
      .groupBy(warehouseCaseModelItems.caseModelId);
    for (const row of expectedRows) {
      expectedMap.set(row.caseModelId, row.value);
    }

    const quantityRows = await db
      .select({
        caseModelId: warehouseCaseModelItems.caseModelId,
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      })
      .from(warehouseCaseModelItems)
      .where(inArray(warehouseCaseModelItems.caseModelId, caseModelIds));
    const quantityMap = new Map<string, number>();
    for (const row of quantityRows) {
      quantityMap.set(
        row.caseModelId,
        (quantityMap.get(row.caseModelId) ?? 0) + row.expectedQuantity,
      );
    }
    for (const [id, value] of quantityMap.entries()) {
      expectedMap.set(id, value);
    }
  }

  return { linkedMap, expectedMap };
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
  if (query.status !== 'ALL') conditions.push(eq(warehouseCases.status, query.status));
  if (query.integrityStatus !== 'ALL') {
    conditions.push(eq(warehouseCases.integrityStatus, query.integrityStatus));
  }
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      or(
        ilike(warehouseCases.caseCode, pattern),
        ilike(warehouseCases.serialNumber, pattern),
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

  const caseIds = rows.map((row) => row.case.id);
  const caseModelIds = [...new Set(rows.map((row) => row.case.caseModelId))];
  const { linkedMap, expectedMap } = await loadCaseAggregates(
    caseIds,
    caseModelIds,
  );

  return {
    items: rows.map((row) =>
      toCase(
        row as CaseRow,
        linkedMap.get(row.case.id) ?? 0,
        expectedMap.get(row.case.caseModelId) ?? 0,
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
  const caseIds = rows.map((row) => row.case.id);
  const caseModelIds = [...new Set(rows.map((row) => row.case.caseModelId))];
  const { linkedMap, expectedMap } = await loadCaseAggregates(
    caseIds,
    caseModelIds,
  );

  return rows.map((row) =>
    toCase(
      row as CaseRow,
      linkedMap.get(row.case.id) ?? 0,
      expectedMap.get(row.case.caseModelId) ?? 0,
    ),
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
  const composition = await db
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
    .orderBy(asc(warehouseItemModels.name));

  const linkedRows = await db
    .select({ itemModelId: warehouseAssets.itemModelId, value: count() })
    .from(warehouseAssets)
    .where(eq(warehouseAssets.caseId, caseId))
    .groupBy(warehouseAssets.itemModelId);
  const linkedMap = new Map(linkedRows.map((row) => [row.itemModelId, row.value]));

  return composition.map((line) => ({
    ...line,
    itemModelKind: line.itemModelKind as 'EQUIPAMENTO' | 'ACESSORIO',
    linkedQuantity: linkedMap.get(line.itemModelId) ?? 0,
  }));
}

export async function getWarehouseCaseDetail(
  caseId: string,
): Promise<WarehouseCaseDetail> {
  const row = await loadCaseRow(caseId);
  const [composition, linkedAssets, history] = await Promise.all([
    loadCaseCompositionWithLinked(caseId, row.case.caseModelId),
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

  const expectedItemCount = composition.reduce(
    (sum, line) => sum + line.expectedQuantity,
    0,
  );

  return {
    ...toCase(row, linkedAssets.length, expectedItemCount),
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
      expectedQuantity: warehouseCaseModelItems.expectedQuantity,
    })
    .from(warehouseCaseModelItems)
    .where(eq(warehouseCaseModelItems.caseModelId, row.case.caseModelId));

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
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      })
      .from(warehouseCaseModelItems)
      .where(eq(warehouseCaseModelItems.caseModelId, caseModel.id));

    const numbers = await allocateWarehouseNumbers(
      tx,
      category.id,
      'CASE',
      input.quantity,
    );
    const serialNumber =
      input.quantity === 1 ? (input.serialNumbers?.[0] ?? null) : null;

    const insertedCases = await tx
      .insert(warehouseCases)
      .values(
        numbers.map((number) => ({
          caseCode: formatWarehouseCode(category.prefix, number, 'CASE'),
          caseModelId: caseModel.id,
          warehouseId: warehouse?.id ?? null,
          serialNumber,
          locationLabel: input.locationLabel ?? null,
          notes: input.notes ?? null,
          updatedAt: new Date(),
        })),
      )
      .returning({ id: warehouseCases.id });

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
    }

    if (input.autoCreateAssets && composition.length > 0) {
      for (const caseRow of insertedCases) {
        for (const line of composition) {
          const itemModel = await getItemModelOrThrow(tx, line.itemModelId);
          const itemCategory = await getCategoryOrThrow(tx, itemModel.categoryId);
          const assetNumbers = await allocateWarehouseNumbers(
            tx,
            itemCategory.id,
            'ASSET',
            line.expectedQuantity,
          );

          const createdAssets = await tx
            .insert(warehouseAssets)
            .values(
              assetNumbers.map((number) => ({
                assetCode: formatWarehouseCode(
                  itemCategory.prefix,
                  number,
                  'ASSET',
                ),
                itemModelId: itemModel.id,
                caseId: caseRow.id,
                warehouseId: warehouse?.id ?? null,
                status: 'DISPONIVEL' as const,
                updatedAt: new Date(),
              })),
            )
            .returning({ id: warehouseAssets.id });

          for (const asset of createdAssets) {
            await addWarehouseHistory(tx, {
              entityType: 'ASSET',
              assetId: asset.id,
              action: 'CREATED',
              toStatus: 'DISPONIVEL',
              notes: warehouse
                ? `Patrimônio criado automaticamente com o case no armazém ${warehouse.name}.`
                : 'Patrimônio criado automaticamente com o case.',
              actorUserId,
            });
            await addWarehouseHistory(tx, {
              entityType: 'ASSET',
              assetId: asset.id,
              action: 'LINKED_TO_CASE',
              toStatus: 'DISPONIVEL',
              relatedCaseId: caseRow.id,
              notes: 'Patrimônio vinculado automaticamente ao case.',
              actorUserId,
            });
          }
        }

        await recalculateCaseIntegrity(tx, caseRow.id);
      }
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
        ...(input.serialNumber !== undefined
          ? { serialNumber: input.serialNumber }
          : {}),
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

      historyNote += ` ${synced} patrimônio(s) vinculado(s) sincronizado(s).`;
    } else if (warehouseChanged) {
      historyNote += ' Patrimônios vinculados mantidos no armazém anterior.';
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
        'Somente cases disponíveis podem receber patrimônios.',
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
        'Um ou mais patrimônios informados não existem.',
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
          `O patrimônio ${asset.assetCode} já está vinculado a outro case.`,
        );
      }

      if (asset.status === 'BAIXADO') {
        throw new HttpError(
          409,
          'WAREHOUSE_TERMINAL_STATUS',
          `O patrimônio ${asset.assetCode} está baixado e não pode ser vinculado.`,
        );
      }

      const expected = expectedByModel.get(asset.itemModelId);
      if (!expected) {
        throw new HttpError(
          409,
          'CASE_COMPOSITION_MISMATCH',
          `O patrimônio ${asset.assetCode} não faz parte da composição deste case.`,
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
        notes: `Patrimônio vinculado ao case ${caseRow.caseCode}.`,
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
        'Patrimônio não encontrado.',
      );
    }

    if (asset.caseId !== caseId) {
      throw new HttpError(
        409,
        'WAREHOUSE_ASSET_NOT_LINKED',
        'Este patrimônio não está vinculado ao case informado.',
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
      notes: `Patrimônio desvinculado do case ${caseRow.id}.`,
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
