import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { WarehouseAssetHistory } from '@portalone/shared';
import { db } from '../../db/client.js';
import {
  events,
  people,
  users,
  warehouseAssetHistory,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseCodeCounters,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';

export type WarehouseDb = Pick<
  typeof db,
  'select' | 'insert' | 'update' | 'delete'
>;

export type WarehouseActor = {
  userId: string;
};

export function toNullableNumber(value: string | number | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatWarehouseCode(
  prefix: string,
  number: number,
  scope: 'ASSET' | 'CASE',
): string {
  const padded =
    scope === 'ASSET'
      ? String(number).padStart(4, '0')
      : `C${String(number).padStart(3, '0')}`;
  return `${prefix}-${padded}`;
}

export async function allocateWarehouseNumbers(
  executor: WarehouseDb,
  categoryId: string,
  scope: 'ASSET' | 'CASE',
  quantity: number,
): Promise<number[]> {
  const [counter] = await executor
    .insert(warehouseCodeCounters)
    .values({ scope, categoryId, lastNumber: quantity })
    .onConflictDoUpdate({
      target: [warehouseCodeCounters.scope, warehouseCodeCounters.categoryId],
      set: {
        lastNumber: sql`${warehouseCodeCounters.lastNumber} + ${quantity}`,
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

  const start = counter.lastNumber - quantity + 1;
  return Array.from({ length: quantity }, (_, index) => start + index);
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
      ? `EVT-${String(row.relatedEventNumber).padStart(4, '0')}`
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
