import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { formatEventCode, formatWarehouseCode } from '@portalone/shared';
import type { WarehouseAssetHistory } from '@portalone/shared';
import { db } from '../../db/client.js';
import {
  events,
  people,
  users,
  warehouseAssetHistory,
  warehouseAssets,
  warehouseBundles,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseCodeCounters,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';

export type WarehouseDb = Pick<
  typeof db,
  'select' | 'insert' | 'update' | 'delete' | 'execute'
>;

export type WarehouseActor = {
  userId: string;
};

export const WAREHOUSE_CODE_SCOPE = 'WAREHOUSE';

export function toNullableNumber(value: string | number | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function lockWarehouseCodeSequence(
  executor: WarehouseDb,
): Promise<void> {
  await executor.execute(
    sql`select pg_advisory_xact_lock(hashtext('warehouse_code_sequence'))`,
  );
}

export async function advanceWarehouseCodeCounter(
  executor: WarehouseDb,
  lastNumber: number,
): Promise<void> {
  if (!Number.isSafeInteger(lastNumber) || lastNumber < 0) {
    throw new HttpError(
      400,
      'WAREHOUSE_CODE_INVALID',
      'O código deve conter apenas números (ex.: 00001).',
    );
  }
  await executor
    .insert(warehouseCodeCounters)
    .values({ scope: WAREHOUSE_CODE_SCOPE, lastNumber })
    .onConflictDoUpdate({
      target: warehouseCodeCounters.scope,
      set: {
        lastNumber: sql`greatest(${warehouseCodeCounters.lastNumber}, ${lastNumber})`,
      },
    });
}

export async function nextWarehouseCodes(
  executor: WarehouseDb,
  count = 1,
): Promise<string[]> {
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new HttpError(
      400,
      'WAREHOUSE_CODE_QUANTITY_INVALID',
      'A quantidade de códigos deve ser um número inteiro maior que zero.',
    );
  }

  await lockWarehouseCodeSequence(executor);
  const [counter] = await executor
    .insert(warehouseCodeCounters)
    .values({ scope: WAREHOUSE_CODE_SCOPE, lastNumber: count })
    .onConflictDoUpdate({
      target: warehouseCodeCounters.scope,
      set: {
        lastNumber: sql`${warehouseCodeCounters.lastNumber} + ${count}`,
      },
    })
    .returning({ lastNumber: warehouseCodeCounters.lastNumber });

  if (!counter) {
    throw new HttpError(
      500,
      'WAREHOUSE_COUNTER_FAILED',
      'Não foi possível gerar os códigos do armazém.',
    );
  }

  const start = counter.lastNumber - count + 1;
  return Array.from({ length: count }, (_, index) =>
    formatWarehouseCode(start + index),
  );
}

export function normalizeManualWarehouseCode(raw: string): string {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new HttpError(
      400,
      'WAREHOUSE_CODE_INVALID',
      'O código deve conter apenas números (ex.: 00001).',
    );
  }
  const code = formatWarehouseCode(trimmed);
  const numeric = Number(code);
  if (!Number.isSafeInteger(numeric) || numeric > 2_147_483_647) {
    throw new HttpError(
      400,
      'WAREHOUSE_CODE_INVALID',
      'O código numérico informado é inválido.',
    );
  }
  return code;
}

export async function isWarehouseCodeInUse(
  executor: WarehouseDb,
  code: string,
  exclude?: {
    table: 'case' | 'asset' | 'bundle' | 'item-model';
    id: string;
  },
): Promise<boolean> {
  const checks: Promise<Array<{ id: string }>>[] = [];
  if (exclude?.table !== 'case') {
    checks.push(
      executor
        .select({ id: warehouseCases.id })
        .from(warehouseCases)
        .where(eq(warehouseCases.caseCode, code))
        .limit(1),
    );
  }
  if (exclude?.table !== 'asset') {
    checks.push(
      executor
        .select({ id: warehouseAssets.id })
        .from(warehouseAssets)
        .where(eq(warehouseAssets.assetCode, code))
        .limit(1),
    );
  }
  if (exclude?.table !== 'bundle') {
    checks.push(
      executor
        .select({ id: warehouseBundles.id })
        .from(warehouseBundles)
        .where(eq(warehouseBundles.code, code))
        .limit(1),
    );
  }
  if (exclude?.table !== 'item-model') {
    checks.push(
      executor
        .select({ id: warehouseItemModels.id })
        .from(warehouseItemModels)
        .where(eq(warehouseItemModels.bulkCode, code))
        .limit(1),
    );
  }
  const results = await Promise.all(checks);
  return results.some((rows) => rows.length > 0);
}

export async function reserveWarehouseCode(
  executor: WarehouseDb,
  raw: string,
  exclude?: {
    table: 'case' | 'asset' | 'bundle' | 'item-model';
    id: string;
  },
): Promise<string> {
  const code = normalizeManualWarehouseCode(raw);
  await lockWarehouseCodeSequence(executor);
  if (await isWarehouseCodeInUse(executor, code, exclude)) {
    throw new HttpError(
      409,
      'WAREHOUSE_CODE_DUPLICATE',
      `O código ${code} já está em uso no Armazém.`,
    );
  }
  await advanceWarehouseCodeCounter(executor, Number(code));
  return code;
}

export async function getCategoryOrThrow(
  executor: WarehouseDb,
  categoryId: string,
) {
  const [category] = await executor
    .select()
    .from(warehouseCategories)
    .where(eq(warehouseCategories.id, categoryId))
    .limit(1);

  if (!category) {
    throw new HttpError(
      404,
      'WAREHOUSE_CATEGORY_NOT_FOUND',
      'Categoria do armazém não encontrada.',
    );
  }

  return category;
}

export async function getItemModelOrThrow(
  executor: WarehouseDb,
  itemModelId: string,
) {
  const [itemModel] = await executor
    .select()
    .from(warehouseItemModels)
    .where(eq(warehouseItemModels.id, itemModelId))
    .limit(1);

  if (!itemModel) {
    throw new HttpError(
      404,
      'WAREHOUSE_ITEM_MODEL_NOT_FOUND',
      'Modelo de item não encontrado.',
    );
  }

  return itemModel;
}

export async function getCaseModelOrThrow(
  executor: WarehouseDb,
  caseModelId: string,
) {
  const [caseModel] = await executor
    .select()
    .from(warehouseCaseModels)
    .where(eq(warehouseCaseModels.id, caseModelId))
    .limit(1);

  if (!caseModel) {
    throw new HttpError(
      404,
      'WAREHOUSE_CASE_MODEL_NOT_FOUND',
      'Modelo de case não encontrado.',
    );
  }

  return caseModel;
}

export async function addWarehouseHistory(
  executor: WarehouseDb,
  input: {
    entityType: 'ASSET' | 'CASE';
    assetId?: string | null;
    caseId?: string | null;
    action:
      | 'CREATED'
      | 'UPDATED'
      | 'STATUS_CHANGED'
      | 'LINKED_TO_CASE'
      | 'UNLINKED_FROM_CASE'
      | 'RETIRED'
      | 'INTEGRITY_CHANGED'
      | 'ALLOCATED'
      | 'DEALLOCATED'
      | 'CHECKED_OUT'
      | 'CHECKED_IN'
      | 'DAMAGED_IN_EVENT';
    fromStatus?: string | null;
    toStatus?: string | null;
    relatedCaseId?: string | null;
    relatedEventId?: string | null;
    notes?: string | null;
    actorUserId?: string | null;
  },
): Promise<void> {
  await executor.insert(warehouseAssetHistory).values({
    entityType: input.entityType,
    assetId: input.assetId ?? null,
    caseId: input.caseId ?? null,
    action: input.action,
    fromStatus: input.fromStatus ?? null,
    toStatus: input.toStatus ?? null,
    relatedCaseId: input.relatedCaseId ?? null,
    relatedEventId: input.relatedEventId ?? null,
    notes: input.notes ?? null,
    actorUserId: input.actorUserId ?? null,
  });
}

export async function loadWarehouseHistory(
  entityType: 'ASSET' | 'CASE',
  entityId: string,
): Promise<WarehouseAssetHistory[]> {
  const rows = await db
    .select({
      history: warehouseAssetHistory,
      actorName: people.name,
      actorTradeName: people.tradeName,
      actorLegalName: people.legalName,
      actorIsPf: people.isPf,
      actorIsPj: people.isPj,
      relatedCaseCode: warehouseAssetHistory.relatedCaseId,
      relatedEventNumber: events.eventNumber,
    })
    .from(warehouseAssetHistory)
    .leftJoin(users, eq(users.id, warehouseAssetHistory.actorUserId))
    .leftJoin(people, eq(people.id, users.personId))
    .leftJoin(events, eq(events.id, warehouseAssetHistory.relatedEventId))
    .where(
      entityType === 'ASSET'
        ? eq(warehouseAssetHistory.assetId, entityId)
        : eq(warehouseAssetHistory.caseId, entityId),
    )
    .orderBy(desc(warehouseAssetHistory.seq));

  if (rows.length === 0) return [];

  const relatedIds = [
    ...new Set(
      rows
        .map((row) => row.history.relatedCaseId)
        .filter((value): value is string => Boolean(value)),
    ),
  ];

  const relatedCases =
    relatedIds.length === 0
      ? []
      : await db
          .select({ id: warehouseCases.id, caseCode: warehouseCases.caseCode })
          .from(warehouseCases)
          .where(inArray(warehouseCases.id, relatedIds));
  const relatedCaseCodeById = new Map(
    relatedCases.map((item) => [item.id, item.caseCode]),
  );

  return rows.map((row) => ({
    id: row.history.id,
    seq: row.history.seq,
    entityType: row.history.entityType as 'ASSET' | 'CASE',
    assetId: row.history.assetId,
    caseId: row.history.caseId,
    action: row.history.action as WarehouseAssetHistory['action'],
    fromStatus: row.history.fromStatus,
    toStatus: row.history.toStatus,
    relatedCaseId: row.history.relatedCaseId,
    relatedCaseCode: row.history.relatedCaseId
      ? (relatedCaseCodeById.get(row.history.relatedCaseId) ?? null)
      : null,
    relatedEventId: row.history.relatedEventId,
    relatedEventCode: row.relatedEventNumber
      ? formatEventCode(row.relatedEventNumber)
      : null,
    notes: row.history.notes,
    actor:
      row.history.actorUserId && row.actorName
        ? {
            id: row.history.actorUserId,
            name:
              row.actorName.trim() ||
              row.actorTradeName?.trim() ||
              row.actorLegalName?.trim() ||
              'Usuário',
          }
        : row.history.actorUserId
          ? { id: row.history.actorUserId, name: 'Usuário' }
          : null,
    createdAt: row.history.createdAt.toISOString(),
  }));
}

export async function loadItemModelsForComposition(
  itemModelIds: string[],
): Promise<Map<string, typeof warehouseItemModels.$inferSelect>> {
  const uniqueIds = [...new Set(itemModelIds)];
  if (uniqueIds.length === 0) return new Map();

  const rows = await db
    .select()
    .from(warehouseItemModels)
    .where(inArray(warehouseItemModels.id, uniqueIds))
    .orderBy(asc(warehouseItemModels.name));
  return new Map(rows.map((row) => [row.id, row]));
}
