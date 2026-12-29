import {
  buildEventStatusSummary,
  formatEquipmentListLabel,
  formatEquipmentListProgress,
  formatEquipmentListSummary,
  getEquipmentStatusLabel,
  getPersonDisplayName,
  type EquipmentDeltaItem,
  type EquipmentList,
  type EquipmentListActionResponse,
  type EquipmentListActionType,
  type EquipmentListStatus,
  type EquipmentListTargetType,
  type EquipmentListUserRef,
  type EquipmentListItem,
  type EquipmentListsResponse,
  type EquipmentStatus,
  type EventStatusLog,
  type EventStatusLogsResponse,
  type EventStatusSummary,
  type FieldStatus,
  type PendingEquipmentDelta,
  type WarehouseEquipmentListItemUpdateRequest,
  type WarehouseEquipmentListItemUpdateResponse,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  type SQL,
} from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  contracts,
  eventEquipmentListItems,
  eventEquipmentLists,
  eventStatusLogs,
  events,
  logisticsAllocations,
  logisticsDemands,
  people,
  users,
  warehouseCaseModels,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import { broadcastEventLifecycleUpdate } from '../events/event-lifecycle-realtime.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';
import { getEventTeamLightSummaries } from './event-team.service.js';
import {
  assertLogisticsWindow,
  lockEventForLogistics,
  type LogisticsActor,
} from './logistics-shared.service.js';
import type { WarehouseDb } from '../warehouse/warehouse-shared.service.js';

type DbExecutor = WarehouseDb;

type PlannedEntry = EquipmentDeltaItem;

type CommittedEntry = EquipmentDeltaItem;

type EquipmentListRow = typeof eventEquipmentLists.$inferSelect;
type EquipmentListItemRow = typeof eventEquipmentListItems.$inferSelect;

export const LIST_BEING_EDITED_MESSAGE =
  'Esta lista está em edição pela Logística. Aguarde o reenvio para iniciar a separação.';
export const LIST_NOT_SENT_MESSAGE =
  'Nenhuma lista de equipamentos liberada para separação no Armazém.';
export const SEPARATION_NOT_STARTED_MESSAGE =
  'Clique em Iniciar separação antes de separar os itens desta lista.';

async function loadUserDisplayNames(
  executor: DbExecutor,
  userIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return new Map();

  const rows = await executor
    .select({
      id: users.id,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      isPf: people.isPf,
      isPj: people.isPj,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(inArray(users.id, uniqueIds));

  return new Map(
    rows.map((row) => [row.id, getPersonDisplayName(row)]),
  );
}

function userRef(
  userId: string | null,
  names: Map<string, string>,
): EquipmentListUserRef | null {
  if (!userId) return null;
  return { id: userId, name: names.get(userId) ?? 'Usuário' };
}

export async function addEventStatusLog(
  executor: DbExecutor,
  input: {
    eventId: string;
    category: 'EQUIPMENT_LIST' | 'WAREHOUSE' | 'FIELD_STATUS' | 'SYSTEM';
    statusCode: string;
    title: string;
    description?: string | null;
    listId?: string | null;
    teamDayId?: string | null;
    occurredAt?: Date;
    recordedAt?: Date;
    isManualDatetime?: boolean;
    recordedByUserId?: string | null;
  },
): Promise<void> {
  const now = new Date();
  await executor.insert(eventStatusLogs).values({
    eventId: input.eventId,
    category: input.category,
    statusCode: input.statusCode,
    title: input.title,
    description: input.description ?? null,
    listId: input.listId ?? null,
    teamDayId: input.teamDayId ?? null,
    occurredAt: input.occurredAt ?? now,
    recordedAt: input.recordedAt ?? input.occurredAt ?? now,
    isManualDatetime: input.isManualDatetime ?? false,
    recordedByUserId: input.recordedByUserId ?? null,
  });
}

export async function loadPlannedEquipmentMap(
  executor: DbExecutor,
  eventId: string,
): Promise<Map<string, PlannedEntry>> {
  const rows = await executor
    .select({
      targetType: logisticsDemands.targetType,
      itemModelId: logisticsDemands.itemModelId,
      caseModelId: logisticsDemands.caseModelId,
      quantity: logisticsDemands.quantity,
      itemModelName: warehouseItemModels.name,
      caseModelName: warehouseCaseModels.name,
    })
    .from(logisticsDemands)
    .leftJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, logisticsDemands.itemModelId),
    )
    .leftJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, logisticsDemands.caseModelId),
    )
    .where(eq(logisticsDemands.eventId, eventId));

  const map = new Map<string, PlannedEntry>();
  for (const row of rows) {
    const isCase = row.targetType === 'CASE_MODEL';
    const modelId = isCase ? row.caseModelId : row.itemModelId;
    if (!modelId) continue;
    const key = `${row.targetType}:${modelId}`;
    const name =
      (isCase ? row.caseModelName : row.itemModelName) ?? 'Equipamento';
    const existing = map.get(key);
    if (existing) {
      existing.quantity += row.quantity;
    } else {
      map.set(key, {
        targetType: row.targetType as EquipmentListTargetType,
        equipmentId: isCase ? null : modelId,
        caseModelId: isCase ? modelId : null,
        equipmentName: name,
        quantity: row.quantity,
      });
    }
  }
  return map;
}

export async function loadCommittedEquipmentMap(
  executor: DbExecutor,
  eventId: string,
  options: { onlyStarted?: boolean } = {},
): Promise<Map<string, CommittedEntry>> {
  const conditions: SQL[] = [
    eq(eventEquipmentLists.eventId, eventId),
    ne(eventEquipmentLists.status, 'EDITING'),
  ];
  if (options.onlyStarted) {
    conditions.push(
      or(
        inArray(eventEquipmentLists.status, ['IN_SEPARATION', 'COMPLETED']),
        and(
          eq(eventEquipmentLists.status, 'SENT'),
          isNotNull(eventEquipmentLists.separationStartedAt),
        ),
      )!,
    );
  }

  const rows = await executor
    .select({
      targetType: eventEquipmentListItems.targetType,
      equipmentId: eventEquipmentListItems.equipmentId,
      caseModelId: eventEquipmentListItems.caseModelId,
      equipmentName: eventEquipmentListItems.equipmentName,
      actionType: eventEquipmentListItems.actionType,
      quantity: eventEquipmentListItems.quantity,
    })
    .from(eventEquipmentListItems)
    .innerJoin(
      eventEquipmentLists,
      eq(eventEquipmentLists.id, eventEquipmentListItems.listId),
    )
    .where(and(...conditions));

  const map = new Map<string, CommittedEntry>();
  for (const row of rows) {
    const modelId =
      row.targetType === 'CASE_MODEL' ? row.caseModelId : row.equipmentId;
    if (!modelId) continue;
    const key = `${row.targetType}:${modelId}`;
    const delta = row.actionType === 'REMOVED' ? -row.quantity : row.quantity;
    const existing = map.get(key);
    if (existing) {
      existing.quantity += delta;
    } else {
      map.set(key, {
        targetType: row.targetType as EquipmentListTargetType,
        equipmentId: row.targetType === 'CASE_MODEL' ? null : row.equipmentId,
        caseModelId: row.targetType === 'CASE_MODEL' ? row.caseModelId : null,
        equipmentName: row.equipmentName,
        quantity: delta,
      });
    }
  }
  for (const [key, entry] of map.entries()) {
    if (entry.quantity === 0) map.delete(key);
  }
  return map;
}

function sortDeltaItems(items: EquipmentDeltaItem[]): EquipmentDeltaItem[] {
  return [...items].sort((left, right) =>
    left.equipmentName.localeCompare(right.equipmentName, 'pt-BR', {
      sensitivity: 'base',
    }),
  );
}

export function buildPendingEquipmentDelta(
  planned: Map<string, PlannedEntry>,
  committed: Map<string, CommittedEntry>,
  nextListNumber: number,
): PendingEquipmentDelta {
  const keys = new Set([...planned.keys(), ...committed.keys()]);
  const addedItems: EquipmentDeltaItem[] = [];
  const removedItems: EquipmentDeltaItem[] = [];

  for (const key of keys) {
    const plannedQty = planned.get(key)?.quantity ?? 0;
    const committedQty = committed.get(key)?.quantity ?? 0;
    const diff = plannedQty - committedQty;
    if (diff === 0) continue;
    const info = planned.get(key) ?? committed.get(key);
    if (!info) continue;
    const deltaItem: EquipmentDeltaItem = {
      targetType: info.targetType,
      equipmentId: info.equipmentId,
      caseModelId: info.caseModelId,
      equipmentName: info.equipmentName,
      quantity: Math.abs(diff),
    };
    if (diff > 0) addedItems.push(deltaItem);
    else removedItems.push(deltaItem);
  }

  const sortedAdded = sortDeltaItems(addedItems);
  const sortedRemoved = sortDeltaItems(removedItems);
  const addedTotalQty = sortedAdded.reduce((sum, item) => sum + item.quantity, 0);
  const removedTotalQty = sortedRemoved.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );

  return {
    hasChanges: sortedAdded.length > 0 || sortedRemoved.length > 0,
    nextListNumber: Math.max(1, nextListNumber),
    addedItems: sortedAdded,
    removedItems: sortedRemoved,
    addedTotalQty,
    removedTotalQty,
  };
}

export async function computePendingEquipmentDelta(
  executor: DbExecutor,
  eventId: string,
  nextListNumber: number,
): Promise<PendingEquipmentDelta> {
  const [planned, committed] = await Promise.all([
    loadPlannedEquipmentMap(executor, eventId),
    loadCommittedEquipmentMap(executor, eventId),
  ]);
  return buildPendingEquipmentDelta(planned, committed, nextListNumber);
}

function equipmentTargetKey(
  targetType: string,
  equipmentId: string | null,
  caseModelId: string | null,
): string {
  const modelId = targetType === 'CASE_MODEL' ? caseModelId : equipmentId;
  return modelId ? `${targetType}:${modelId}` : '';
}

async function loadEventEquipmentListRows(
  executor: DbExecutor,
  eventId: string,
): Promise<EquipmentListRow[]> {
  return executor
    .select()
    .from(eventEquipmentLists)
    .where(eq(eventEquipmentLists.eventId, eventId))
    .orderBy(asc(eventEquipmentLists.listNumber));
}

async function countActivePhysicalUnitsForModel(
  executor: DbExecutor,
  eventId: string,
  targetType: EquipmentListTargetType,
  modelId: string,
): Promise<number> {
  const [row] = await executor
    .select({ value: count() })
    .from(logisticsAllocations)
    .innerJoin(
      logisticsDemands,
      eq(logisticsDemands.id, logisticsAllocations.demandId),
    )
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        isNull(logisticsAllocations.parentAllocationId),
        inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
        eq(logisticsDemands.targetType, targetType),
        targetType === 'CASE_MODEL'
          ? eq(logisticsDemands.caseModelId, modelId)
          : eq(logisticsDemands.itemModelId, modelId),
      ),
    );
  return Number(row?.value ?? 0);
}

export type WarehouseModelListLimits = {
  hasEquipmentLists: boolean;
  isLockedByEditingList: boolean;
  editingListId: string | null;
  editingListNumber: number | null;
  committedQuantity: number;
  activePhysicalQuantity: number;
};

export async function getWarehouseModelListLimits(
  executor: DbExecutor,
  eventId: string,
  targetType: EquipmentListTargetType,
  modelId: string,
): Promise<WarehouseModelListLimits> {
  const lists = await loadEventEquipmentListRows(executor, eventId);
  if (lists.length === 0) {
    return {
      hasEquipmentLists: false,
      isLockedByEditingList: false,
      editingListId: null,
      editingListNumber: null,
      committedQuantity: 0,
      activePhysicalQuantity: 0,
    };
  }

  const editingList = lists.find((list) => list.status === 'EDITING') ?? null;
  const key = `${targetType}:${modelId}`;
  let isLockedByEditingList = false;
  if (editingList) {
    const editingItems = await executor
      .select({
        targetType: eventEquipmentListItems.targetType,
        equipmentId: eventEquipmentListItems.equipmentId,
        caseModelId: eventEquipmentListItems.caseModelId,
      })
      .from(eventEquipmentListItems)
      .where(eq(eventEquipmentListItems.listId, editingList.id));
    if (
      editingItems.some(
        (item) =>
          equipmentTargetKey(
            item.targetType,
            item.equipmentId,
            item.caseModelId,
          ) === key,
      )
    ) {
      isLockedByEditingList = true;
    }
    if (!isLockedByEditingList) {
      const pending = await computePendingEquipmentDelta(
        executor,
        eventId,
        editingList.listNumber,
      );
      if (
        [...pending.addedItems, ...pending.removedItems].some(
          (item) =>
            equipmentTargetKey(
              item.targetType,
              item.equipmentId,
              item.caseModelId,
            ) === key,
        )
      ) {
        isLockedByEditingList = true;
      }
    }
  }

  const committed = await loadCommittedEquipmentMap(executor, eventId, {
    onlyStarted: true,
  });
  const committedQuantity = Math.max(
    0,
    committed.get(key)?.quantity ?? 0,
  );
  const activePhysicalQuantity = await countActivePhysicalUnitsForModel(
    executor,
    eventId,
    targetType,
    modelId,
  );

  return {
    hasEquipmentLists: true,
    isLockedByEditingList,
    editingListId: editingList?.id ?? null,
    editingListNumber: editingList?.listNumber ?? null,
    committedQuantity,
    activePhysicalQuantity,
  };
}

export type WarehouseSeparationGuardOptions = {
  target?: { targetType: EquipmentListTargetType; modelId: string };
  additionalQuantity?: number;
  projectedQuantity?: number;
  allowAfterCompleted?: boolean;
};

function listHasStartedSeparation(list: {
  status: string;
  separationStartedAt: Date | null;
}): boolean {
  return (
    list.status === 'IN_SEPARATION' ||
    (list.status === 'SENT' && list.separationStartedAt !== null)
  );
}

async function loadListTargetMembership(
  executor: DbExecutor,
  listIds: string[],
  target: { targetType: EquipmentListTargetType; modelId: string },
): Promise<Set<string>> {
  if (listIds.length === 0) return new Set();
  const rows = await executor
    .select({ listId: eventEquipmentListItems.listId })
    .from(eventEquipmentListItems)
    .where(
      and(
        inArray(eventEquipmentListItems.listId, listIds),
        eq(eventEquipmentListItems.targetType, target.targetType),
        target.targetType === 'CASE_MODEL'
          ? eq(eventEquipmentListItems.caseModelId, target.modelId)
          : eq(eventEquipmentListItems.equipmentId, target.modelId),
      ),
    );
  return new Set(rows.map((row) => row.listId));
}

/**
 * Central mutual lock guard for every Armazém write operation.
 *
 * - list-specific: rejects EDITING lists with 409 LIST_BEING_EDITED and SENT
 *   lists that have not started separation with 409 SEPARATION_NOT_STARTED;
 * - event-level: rejects while no list has started separation (EDITING ->
 *   LIST_BEING_EDITED, pending SENT -> SEPARATION_NOT_STARTED);
 * - optional target: rejects models being edited in the open list, models
 *   whose only released lists are still pending "Iniciar separação", and
 *   separation above the quantity committed by started lists.
 */
export async function assertWarehouseCanSeparateEvent(
  executor: DbExecutor,
  eventId: string,
  listId?: string | null,
  options: WarehouseSeparationGuardOptions = {},
): Promise<{
  lists: EquipmentListRow[];
  editingList: EquipmentListRow | null;
  activeLists: EquipmentListRow[];
}> {
  const lists = await loadEventEquipmentListRows(executor, eventId);

  if (listId) {
    const targetList = lists.find((list) => list.id === listId);
    if (!targetList) {
      throw new HttpError(
        404,
        'EQUIPMENT_LIST_NOT_FOUND',
        'Lista de equipamentos não encontrada.',
      );
    }
    if (targetList.status === 'EDITING') {
      throw new HttpError(
        409,
        'LIST_BEING_EDITED',
        LIST_BEING_EDITED_MESSAGE,
        { listId: targetList.id, listNumber: targetList.listNumber },
      );
    }
    if (
      targetList.status === 'SENT' &&
      targetList.separationStartedAt === null
    ) {
      throw new HttpError(
        409,
        'SEPARATION_NOT_STARTED',
        SEPARATION_NOT_STARTED_MESSAGE,
        { listId: targetList.id, listNumber: targetList.listNumber },
      );
    }
    if (targetList.status === 'COMPLETED') {
      const editingList =
        lists.find((list) => list.status === 'EDITING') ?? null;
      const hasOtherActive = lists.some(
        (list) => list.id !== targetList.id && listHasStartedSeparation(list),
      );
      if (editingList && !hasOtherActive) {
        throw new HttpError(
          409,
          'LIST_BEING_EDITED',
          LIST_BEING_EDITED_MESSAGE,
          { listId: editingList.id, listNumber: editingList.listNumber },
        );
      }
    }
    return {
      lists,
      editingList: lists.find((list) => list.status === 'EDITING') ?? null,
      activeLists: lists.filter(listHasStartedSeparation),
    };
  }

  const [event] = await executor
    .select({
      id: events.id,
      logisticsListStatus: events.logisticsListStatus,
    })
    .from(events)
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1);
  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  if (lists.length === 0) {
    // Legacy events sent before versioned lists stay operational.
    if (event.logisticsListStatus === 'ENVIADA') {
      return { lists, editingList: null, activeLists: [] };
    }
    throw new HttpError(409, 'LIST_NOT_SENT', LIST_NOT_SENT_MESSAGE);
  }

  const editingList = lists.find((list) => list.status === 'EDITING') ?? null;
  const activeLists = lists.filter(listHasStartedSeparation);
  const pendingStartLists = lists.filter(
    (list) => list.status === 'SENT' && list.separationStartedAt === null,
  );
  const activatedLists = lists.filter(
    (list) =>
      listHasStartedSeparation(list) || list.status === 'COMPLETED',
  );

  if (editingList && activeLists.length === 0) {
    throw new HttpError(409, 'LIST_BEING_EDITED', LIST_BEING_EDITED_MESSAGE, {
      listId: editingList.id,
      listNumber: editingList.listNumber,
    });
  }

  if (activeLists.length === 0) {
    if (pendingStartLists.length > 0) {
      const pending = pendingStartLists[0]!;
      throw new HttpError(
        409,
        'SEPARATION_NOT_STARTED',
        SEPARATION_NOT_STARTED_MESSAGE,
        { listId: pending.id, listNumber: pending.listNumber },
      );
    }
    if (options.allowAfterCompleted) {
      return { lists, editingList, activeLists };
    }
    throw new HttpError(409, 'LIST_NOT_SENT', LIST_NOT_SENT_MESSAGE);
  }

  if (options.target) {
    if (pendingStartLists.length > 0) {
      const [activatedTargets, pendingTargets] = await Promise.all([
        loadListTargetMembership(
          executor,
          activatedLists.map((list) => list.id),
          options.target,
        ),
        loadListTargetMembership(
          executor,
          pendingStartLists.map((list) => list.id),
          options.target,
        ),
      ]);
      const pendingWithTarget = pendingStartLists.find((list) =>
        pendingTargets.has(list.id),
      );
      if (pendingWithTarget && activatedTargets.size === 0) {
        throw new HttpError(
          409,
          'SEPARATION_NOT_STARTED',
          SEPARATION_NOT_STARTED_MESSAGE,
          {
            listId: pendingWithTarget.id,
            listNumber: pendingWithTarget.listNumber,
          },
        );
      }
    }

    const limits = await getWarehouseModelListLimits(
      executor,
      eventId,
      options.target.targetType,
      options.target.modelId,
    );
    if (limits.isLockedByEditingList) {
      throw new HttpError(409, 'LIST_BEING_EDITED', LIST_BEING_EDITED_MESSAGE, {
        listId: limits.editingListId,
        listNumber: limits.editingListNumber,
      });
    }
    const shouldCheckCap =
      options.projectedQuantity !== undefined ||
      options.additionalQuantity !== undefined;
    if (limits.hasEquipmentLists && shouldCheckCap) {
      const projected =
        options.projectedQuantity !== undefined
          ? options.projectedQuantity
          : limits.activePhysicalQuantity + (options.additionalQuantity ?? 0);
      if (projected > limits.committedQuantity) {
        if (limits.editingListId) {
          throw new HttpError(
            409,
            'LIST_BEING_EDITED',
            LIST_BEING_EDITED_MESSAGE,
            {
              listId: limits.editingListId,
              listNumber: limits.editingListNumber,
            },
          );
        }
        throw new HttpError(
          409,
          'EQUIPMENT_LIST_QUANTITY_LIMIT',
          `A quantidade separada não pode exceder a quantidade comprometida na lista liberada (${limits.committedQuantity}).`,
          {
            committedQuantity: limits.committedQuantity,
            projectedQuantity: projected,
          },
        );
      }
    }
  }

  return { lists, editingList, activeLists };
}

export async function loadEquipmentListLockStates(
  eventIds: string[],
): Promise<
  Map<
    string,
    { isLockedForLogisticsEdit: boolean; editingListNumber: number | null }
  >
> {
  const uniqueIds = [...new Set(eventIds)];
  const result = new Map<
    string,
    { isLockedForLogisticsEdit: boolean; editingListNumber: number | null }
  >();
  if (uniqueIds.length === 0) return result;

  const rows = await db
    .select({
      eventId: eventEquipmentLists.eventId,
      listNumber: eventEquipmentLists.listNumber,
    })
    .from(eventEquipmentLists)
    .where(
      and(
        inArray(eventEquipmentLists.eventId, uniqueIds),
        eq(eventEquipmentLists.status, 'EDITING'),
      ),
    );

  for (const row of rows) {
    result.set(row.eventId, {
      isLockedForLogisticsEdit: true,
      editingListNumber: row.listNumber,
    });
  }
  return result;
}

export async function applyEquipmentListProgress(
  executor: DbExecutor,
  params: {
    eventId: string;
    listId: string;
    itemId: string;
    nextProcessed: number;
    nextChecked: boolean;
    actorUserId: string;
    now: Date;
  },
): Promise<void> {
  const [list] = await executor
    .select()
    .from(eventEquipmentLists)
    .where(eq(eventEquipmentLists.id, params.listId))
    .limit(1)
    .for('update');
  if (!list) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_NOT_FOUND',
      'Lista de equipamentos não encontrada.',
    );
  }
  const [item] = await executor
    .select()
    .from(eventEquipmentListItems)
    .where(eq(eventEquipmentListItems.id, params.itemId))
    .limit(1)
    .for('update');
  if (!item) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_ITEM_NOT_FOUND',
      'Item da lista de equipamentos não encontrado.',
    );
  }
  if (list.status === 'EDITING') {
    throw new HttpError(409, 'LIST_BEING_EDITED', LIST_BEING_EDITED_MESSAGE, {
      listId: list.id,
      listNumber: list.listNumber,
    });
  }

  const now = params.now;
  const label = formatEquipmentListLabel(list.listNumber);
  const nextProcessed = Math.max(
    0,
    Math.min(item.quantity, Math.floor(params.nextProcessed)),
  );
  const nextChecked = params.nextChecked;
  if (
    nextProcessed === item.processedQuantity &&
    nextChecked === item.isChecked
  ) {
    return;
  }

  await executor
    .update(eventEquipmentListItems)
    .set({
      processedQuantity: nextProcessed,
      isChecked: nextChecked,
      processedAt: nextProcessed > 0 ? now : null,
      processedByUserId: nextProcessed > 0 ? params.actorUserId : null,
    })
    .where(eq(eventEquipmentListItems.id, item.id));

  let currentStatus = list.status as EquipmentListStatus;
  let startedAt = list.separationStartedAt;
  let startedBy = list.separationStartedBy;
  let completedAt = list.separationCompletedAt;
  let completedBy = list.separationCompletedBy;
  let statusChanged = false;

  if (currentStatus === 'SENT' && nextProcessed > 0) {
    currentStatus = 'IN_SEPARATION';
    startedAt = now;
    startedBy = params.actorUserId;
    completedAt = null;
    completedBy = null;
    statusChanged = true;

    await addEventStatusLog(executor, {
      eventId: params.eventId,
      category: 'WAREHOUSE',
      statusCode: 'SEPARATION_STARTED',
      title: `Separação da ${label} iniciada`,
      description: `${item.equipmentName}: ${nextProcessed}/${item.quantity} processado(s).`,
      listId: list.id,
      occurredAt: now,
      recordedAt: now,
      recordedByUserId: params.actorUserId,
    });
  }

  if (
    currentStatus === 'COMPLETED' &&
    (nextProcessed < item.quantity || !nextChecked)
  ) {
    currentStatus = 'IN_SEPARATION';
    completedAt = null;
    completedBy = null;
    statusChanged = true;

    await addEventStatusLog(executor, {
      eventId: params.eventId,
      category: 'WAREHOUSE',
      statusCode: 'SEPARATION_REOPENED',
      title: `Separação da ${label} reaberta`,
      description: `${item.equipmentName} voltou a ficar pendente (${nextProcessed}/${item.quantity}).`,
      listId: list.id,
      occurredAt: now,
      recordedAt: now,
      recordedByUserId: params.actorUserId,
    });
  }

  const allItems = await executor
    .select()
    .from(eventEquipmentListItems)
    .where(eq(eventEquipmentListItems.listId, list.id));

  const allComplete =
    allItems.length > 0 &&
    allItems.every((row) => {
      const processed =
        row.id === item.id ? nextProcessed : row.processedQuantity;
      const checked = row.id === item.id ? nextChecked : row.isChecked;
      return processed >= row.quantity && checked;
    });

  if (allComplete && currentStatus !== 'COMPLETED') {
    currentStatus = 'COMPLETED';
    if (!startedAt) {
      startedAt = now;
      startedBy = params.actorUserId;
    }
    completedAt = now;
    completedBy = params.actorUserId;
    statusChanged = true;

    const summaryText = formatEquipmentListSummary({
      listNumber: list.listNumber,
      status: 'COMPLETED',
      isDelta: list.isDelta,
      addedTotalQty: list.addedTotalQty,
      removedTotalQty: list.removedTotalQty,
    });

    await addEventStatusLog(executor, {
      eventId: params.eventId,
      category: 'WAREHOUSE',
      statusCode: 'SEPARATION_COMPLETED',
      title: summaryText,
      description: 'Separação concluída no Armazém.',
      listId: list.id,
      occurredAt: now,
      recordedAt: now,
      recordedByUserId: params.actorUserId,
    });

    if (!startedBy) startedBy = params.actorUserId;
  }

  await executor
    .update(eventEquipmentLists)
    .set({
      ...(statusChanged
        ? {
            status: currentStatus,
            separationStartedAt: startedAt,
            separationStartedBy: startedBy,
            separationCompletedAt: completedAt,
            separationCompletedBy: completedBy,
          }
        : {}),
      updatedAt: now,
    })
    .where(eq(eventEquipmentLists.id, list.id));

  await recomputeEventEquipmentStatus(executor, params.eventId, {
    actorUserId: params.actorUserId,
    log: true,
    occurredAt: now,
  });
}

/**
 * Keeps event_equipment_lists in sync when the physical warehouse flow
 * separates (allocates/checks out) or returns-to-stock (deallocates/checks in)
 * units of a model. Physical returns advance REMOVED delta items first and
 * fall back to reducing ADDED progress; physical separation advances ADDED.
 */
export async function applyPhysicalEquipmentListChange(
  executor: DbExecutor,
  input: {
    eventId: string;
    targetType: EquipmentListTargetType;
    modelId: string;
    operation: 'SEPARATE' | 'UNSEPARATE' | 'RETURN' | 'UNRETURN';
    quantity: number;
    actorUserId: string;
    now?: Date;
  },
): Promise<void> {
  let remaining = Math.max(0, Math.floor(input.quantity));
  if (remaining <= 0) return;

  const activeLists = (await loadEventEquipmentListRows(executor, input.eventId))
    .filter(
      (list) =>
        list.status === 'IN_SEPARATION' ||
        (list.status === 'SENT' && list.separationStartedAt !== null),
    );
  if (activeLists.length === 0) return;

  const now = input.now ?? new Date();
  const targetTypeCondition = eq(
    eventEquipmentListItems.targetType,
    input.targetType,
  );
  const targetModelCondition =
    input.targetType === 'CASE_MODEL'
      ? eq(eventEquipmentListItems.caseModelId, input.modelId)
      : eq(eventEquipmentListItems.equipmentId, input.modelId);

  async function findCandidate(
    actionType: 'ADDED' | 'REMOVED',
    predicate: (item: EquipmentListItemRow) => boolean,
  ): Promise<{ listId: string; item: EquipmentListItemRow } | null> {
    for (const list of activeLists) {
      const items = await executor
        .select()
        .from(eventEquipmentListItems)
        .where(
          and(
            eq(eventEquipmentListItems.listId, list.id),
            eq(eventEquipmentListItems.actionType, actionType),
            targetTypeCondition,
            targetModelCondition,
          ),
        )
        .orderBy(asc(eventEquipmentListItems.createdAt));
      for (const item of items) {
        if (predicate(item)) return { listId: list.id, item };
      }
    }
    return null;
  }

  async function advance(
    found: { listId: string; item: EquipmentListItemRow },
    delta: number,
  ): Promise<number> {
    const nextProcessed = Math.max(
      0,
      Math.min(found.item.quantity, found.item.processedQuantity + delta),
    );
    const applied = Math.abs(nextProcessed - found.item.processedQuantity);
    if (applied === 0) return 0;
    await applyEquipmentListProgress(executor, {
      eventId: input.eventId,
      listId: found.listId,
      itemId: found.item.id,
      nextProcessed,
      nextChecked: nextProcessed >= found.item.quantity,
      actorUserId: input.actorUserId,
      now,
    });
    return applied;
  }

  if (input.operation === 'SEPARATE' || input.operation === 'UNSEPARATE') {
    const sign = input.operation === 'SEPARATE' ? 1 : -1;
    while (remaining > 0) {
      const found = await findCandidate('ADDED', (item) =>
        sign > 0
          ? item.processedQuantity < item.quantity
          : item.processedQuantity > 0,
      );
      if (!found) break;
      const applied = await advance(found, sign * remaining);
      if (applied === 0) break;
      remaining -= applied;
    }
    return;
  }

  if (input.operation === 'RETURN') {
    while (remaining > 0) {
      const removed = await findCandidate(
        'REMOVED',
        (item) => item.processedQuantity < item.quantity,
      );
      if (removed) {
        const applied = await advance(removed, remaining);
        if (applied === 0) break;
        remaining -= applied;
        continue;
      }
      const added = await findCandidate(
        'ADDED',
        (item) => item.processedQuantity > 0,
      );
      if (!added) break;
      const applied = await advance(added, -remaining);
      if (applied === 0) break;
      remaining -= applied;
    }
    return;
  }

  while (remaining > 0) {
    const removed = await findCandidate(
      'REMOVED',
      (item) => item.processedQuantity > 0,
    );
    if (removed) {
      const applied = await advance(removed, -remaining);
      if (applied === 0) break;
      remaining -= applied;
      continue;
    }
    const added = await findCandidate(
      'ADDED',
      (item) => item.processedQuantity < item.quantity,
    );
    if (!added) break;
    const applied = await advance(added, remaining);
    if (applied === 0) break;
    remaining -= applied;
  }
}

export async function assertEventEquipmentDemandsMutable(
  executor: DbExecutor,
  eventId: string,
): Promise<void> {
  const lists = await executor
    .select({
      id: eventEquipmentLists.id,
      listNumber: eventEquipmentLists.listNumber,
      status: eventEquipmentLists.status,
      separationStartedAt: eventEquipmentLists.separationStartedAt,
    })
    .from(eventEquipmentLists)
    .where(eq(eventEquipmentLists.eventId, eventId));

  if (lists.some((list) => list.status === 'EDITING')) return;

  const blocking = lists.find(
    (list) => list.status === 'SENT' && list.separationStartedAt === null,
  );
  if (blocking) {
    const label = formatEquipmentListLabel(blocking.listNumber);
    throw new HttpError(
      409,
      'LOGISTICS_LIST_LOCKED_BY_SENT',
      `A ${label} foi enviada ao Armazém e aguarda o início da separação. Use "Editar lista" para reabrir antes de alterar as Demandas Planejadas.`,
      { listId: blocking.id, listNumber: blocking.listNumber },
    );
  }
}

export async function recomputeEventEquipmentStatus(
  executor: DbExecutor,
  eventId: string,
  options: {
    actorUserId?: string | null;
    log?: boolean;
    occurredAt?: Date;
  } = {},
): Promise<EquipmentStatus> {
  const [event] = await executor
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const lists = await executor
    .select({
      status: eventEquipmentLists.status,
    })
    .from(eventEquipmentLists)
    .where(eq(eventEquipmentLists.eventId, eventId));

  let next: EquipmentStatus;
  if (lists.some((list) => list.status === 'IN_SEPARATION')) {
    next = 'IN_SEPARATION';
  } else if (lists.some((list) => list.status === 'EDITING')) {
    next = 'PLANNING';
  } else if (lists.some((list) => list.status === 'SENT')) {
    next = 'SENT_TO_WAREHOUSE';
  } else if (
    lists.length > 0 &&
    lists.every((list) => list.status === 'COMPLETED')
  ) {
    const pending = await computePendingEquipmentDelta(executor, eventId, 1);
    next = pending.hasChanges ? 'PLANNING' : 'SEPARATED';
  } else {
    const [demand] = await executor
      .select({ id: logisticsDemands.id })
      .from(logisticsDemands)
      .where(eq(logisticsDemands.eventId, eventId))
      .limit(1);
    const hasWindow = Boolean(
      event.logisticsDepartureAt && event.logisticsReturnAt,
    );
    next = hasWindow && Boolean(demand) ? 'PLANNING' : 'AWAITING_DEFINITION';
  }

  const previous = event.equipmentStatus as EquipmentStatus;
  if (previous !== next) {
    await executor
      .update(events)
      .set({ equipmentStatus: next })
      .where(eq(events.id, eventId));

    if (options.log) {
      const now = options.occurredAt ?? new Date();
      await addEventStatusLog(executor, {
        eventId,
        category: 'SYSTEM',
        statusCode: next,
        title: `Status dos equipamentos: ${getEquipmentStatusLabel(next)}`,
        description: `Status anterior: ${getEquipmentStatusLabel(previous)}.`,
        occurredAt: now,
        recordedAt: now,
        recordedByUserId: options.actorUserId ?? null,
      });
    }
  }

  return next;
}

async function loadEquipmentListsForEvent(
  executor: DbExecutor,
  eventId: string,
): Promise<EquipmentList[]> {
  const listRows = await executor
    .select()
    .from(eventEquipmentLists)
    .where(eq(eventEquipmentLists.eventId, eventId))
    .orderBy(asc(eventEquipmentLists.listNumber));

  if (listRows.length === 0) return [];

  const listIds = listRows.map((row) => row.id);
  const itemRows = await executor
    .select()
    .from(eventEquipmentListItems)
    .where(inArray(eventEquipmentListItems.listId, listIds))
    .orderBy(
      asc(eventEquipmentListItems.actionType),
      asc(eventEquipmentListItems.equipmentName),
      asc(eventEquipmentListItems.id),
    );

  const userIds = [
    ...listRows.flatMap((row) => [
      row.sentBy,
      row.editingStartedBy,
      row.separationStartedBy,
      row.separationCompletedBy,
    ]),
    ...itemRows.map((row) => row.processedByUserId),
  ].filter((id): id is string => Boolean(id));
  const names = await loadUserDisplayNames(executor, userIds);

  const itemsByList = new Map<string, EquipmentListItem[]>();
  for (const row of itemRows) {
    const list = itemsByList.get(row.listId) ?? [];
    list.push({
      id: row.id,
      listId: row.listId,
      targetType: row.targetType as EquipmentListTargetType,
      equipmentId: row.equipmentId,
      caseModelId: row.caseModelId,
      equipmentName: row.equipmentName,
      actionType: row.actionType as EquipmentListActionType,
      quantity: row.quantity,
      processedQuantity: row.processedQuantity,
      isChecked: row.isChecked,
      processedAt: row.processedAt?.toISOString() ?? null,
      processedBy: userRef(row.processedByUserId, names),
      createdAt: row.createdAt.toISOString(),
    });
    itemsByList.set(row.listId, list);
  }

  return listRows.map((row) => {
    const items = itemsByList.get(row.id) ?? [];
    const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
    const processedQty = items.reduce(
      (sum, item) => sum + Math.min(item.processedQuantity, item.quantity),
      0,
    );
    const status = row.status as EquipmentListStatus;
    const summaryText = formatEquipmentListSummary({
      listNumber: row.listNumber,
      status,
      isDelta: row.isDelta,
      addedTotalQty: row.addedTotalQty,
      removedTotalQty: row.removedTotalQty,
    });

    return {
      id: row.id,
      eventId: row.eventId,
      listNumber: row.listNumber,
      listLabel: formatEquipmentListLabel(row.listNumber),
      status,
      isDelta: row.isDelta,
      addedTotalQty: row.addedTotalQty,
      removedTotalQty: row.removedTotalQty,
      totalQty,
      processedQty,
      summaryText,
      progressText: formatEquipmentListProgress({
        isDelta: row.isDelta,
        processedQty,
        totalQty,
      }),
      sentAt: row.sentAt?.toISOString() ?? null,
      sentBy: userRef(row.sentBy, names),
      editingStartedAt: row.editingStartedAt?.toISOString() ?? null,
      editingStartedBy: userRef(row.editingStartedBy, names),
      separationStartedAt: row.separationStartedAt?.toISOString() ?? null,
      separationStartedBy: userRef(row.separationStartedBy, names),
      separationCompletedAt: row.separationCompletedAt?.toISOString() ?? null,
      separationCompletedBy: userRef(row.separationCompletedBy, names),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      items,
    };
  });
}

export async function getEventEquipmentListsData(
  executor: DbExecutor,
  eventId: string,
): Promise<{
  lists: EquipmentList[];
  pendingDelta: PendingEquipmentDelta;
}> {
  const lists = await loadEquipmentListsForEvent(executor, eventId);
  const maxListNumber = lists.reduce(
    (max, list) => Math.max(max, list.listNumber),
    0,
  );
  const pendingDelta = await computePendingEquipmentDelta(
    executor,
    eventId,
    maxListNumber + 1,
  );
  return { lists, pendingDelta };
}

export async function getWarehouseEventEquipmentLists(
  eventId: string,
): Promise<{
  lists: EquipmentList[];
  pendingDelta: PendingEquipmentDelta;
}> {
  return getEventEquipmentListsData(db, eventId);
}

async function buildEventStatusSummaryForEvent(
  executor: DbExecutor,
  eventId: string,
): Promise<EventStatusSummary> {
  const [event] = await executor
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const [contract] = await executor
    .select({ status: contracts.status })
    .from(contracts)
    .where(
      and(
        eq(contracts.leadId, event.leadId),
        ne(contracts.status, 'CANCELADO'),
      ),
    )
    .limit(1);
  const teamSummaries = await getEventTeamLightSummaries([eventId]);

  return buildEventStatusSummary({
    equipmentStatus: event.equipmentStatus as EquipmentStatus,
    fieldStatus: (event.fieldStatus ?? null) as FieldStatus | null,
    hasTeam: teamSummaries.get(eventId)?.hasTeam ?? false,
    contractSigned: contract?.status === 'ASSINADO',
    hasLogisticsWindow: Boolean(
      event.logisticsDepartureAt && event.logisticsReturnAt,
    ),
  });
}

export async function getEventEquipmentLists(
  eventId: string,
): Promise<EquipmentListsResponse> {
  const [event] = await db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const [{ lists, pendingDelta }, statusSummary] = await Promise.all([
    getEventEquipmentListsData(db, eventId),
    buildEventStatusSummaryForEvent(db, eventId),
  ]);

  return { lists, pendingDelta, statusSummary };
}

async function insertListItems(
  executor: DbExecutor,
  listId: string,
  addedItems: EquipmentDeltaItem[],
  removedItems: EquipmentDeltaItem[],
): Promise<void> {
  const values = [
    ...addedItems.map((item) => ({
      listId,
      targetType: item.targetType,
      equipmentId: item.equipmentId,
      caseModelId: item.caseModelId,
      equipmentName: item.equipmentName,
      actionType: 'ADDED' as const,
      quantity: item.quantity,
    })),
    ...removedItems.map((item) => ({
      listId,
      targetType: item.targetType,
      equipmentId: item.equipmentId,
      caseModelId: item.caseModelId,
      equipmentName: item.equipmentName,
      actionType: 'REMOVED' as const,
      quantity: item.quantity,
    })),
  ];
  if (values.length > 0) {
    await executor.insert(eventEquipmentListItems).values(values);
  }
}

async function sendListInTransaction(
  tx: DbExecutor,
  eventRow: typeof events.$inferSelect,
  now: Date,
  actor: LogisticsActor,
): Promise<{ listId: string; action: 'list.sent' | 'list.resent' }> {
  const lists = await tx
    .select()
    .from(eventEquipmentLists)
    .where(eq(eventEquipmentLists.eventId, eventRow.id))
    .orderBy(asc(eventEquipmentLists.listNumber));

  const editingList = lists.find((list) => list.status === 'EDITING');
  let targetListId: string;
  let logTitle: string;
  let logDescription: string | null;

  if (editingList) {
    const pending = await computePendingEquipmentDelta(
      tx,
      eventRow.id,
      editingList.listNumber,
    );
    if (!pending.hasChanges) {
      throw new HttpError(
        409,
        'EQUIPMENT_LIST_NO_CHANGES',
        'Não há alterações nas Demandas Planejadas para reenviar esta lista.',
      );
    }

    await tx
      .delete(eventEquipmentListItems)
      .where(eq(eventEquipmentListItems.listId, editingList.id));
    await insertListItems(
      tx,
      editingList.id,
      pending.addedItems,
      pending.removedItems,
    );
    await tx
      .update(eventEquipmentLists)
      .set({
        status: 'SENT',
        isDelta: editingList.isDelta,
        addedTotalQty: pending.addedTotalQty,
        removedTotalQty: pending.removedTotalQty,
        sentAt: now,
        sentBy: actor.userId,
        editingStartedAt: null,
        editingStartedBy: null,
        updatedAt: now,
      })
      .where(eq(eventEquipmentLists.id, editingList.id));

    targetListId = editingList.id;
    const label = formatEquipmentListLabel(editingList.listNumber);
    logTitle = `${label} reenviada ao Armazém`;
    logDescription = formatEquipmentListSummary({
      listNumber: editingList.listNumber,
      status: 'SENT',
      isDelta: editingList.isDelta,
      addedTotalQty: pending.addedTotalQty,
      removedTotalQty: pending.removedTotalQty,
    });
  } else {
    const blockingSent = lists.find(
      (list) => list.status === 'SENT' && list.separationStartedAt === null,
    );
    if (blockingSent) {
      const label = formatEquipmentListLabel(blockingSent.listNumber);
      throw new HttpError(
        409,
        'EQUIPMENT_LIST_ALREADY_SENT',
        `A ${label} já foi enviada e aguarda o início da separação no Armazém. Use "Editar lista" para reabrir antes de enviar novamente.`,
        { listId: blockingSent.id, listNumber: blockingSent.listNumber },
      );
    }

    const planned = await loadPlannedEquipmentMap(tx, eventRow.id);
    const maxListNumber = lists.reduce(
      (max, list) => Math.max(max, list.listNumber),
      0,
    );

    if (lists.length === 0) {
      if (planned.size === 0) {
        throw new HttpError(
          400,
          'LOGISTICS_EMPTY_LIST',
          'Adicione ao menos um modelo ou kit à lista antes de enviar ao Armazém.',
        );
      }
      const addedItems = sortDeltaItems([...planned.values()]);
      const addedTotal = addedItems.reduce((sum, item) => sum + item.quantity, 0);
      const [created] = await tx
        .insert(eventEquipmentLists)
        .values({
          eventId: eventRow.id,
          listNumber: 1,
          status: 'SENT',
          isDelta: false,
          addedTotalQty: addedTotal,
          removedTotalQty: 0,
          sentAt: now,
          sentBy: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: eventEquipmentLists.id });
      if (!created) {
        throw new HttpError(
          500,
          'EQUIPMENT_LIST_CREATE_FAILED',
          'Não foi possível criar a lista de equipamentos.',
        );
      }
      await insertListItems(tx, created.id, addedItems, []);
      targetListId = created.id;
      logTitle = 'Lista 01 enviada ao Armazém';
      logDescription = formatEquipmentListSummary({
        listNumber: 1,
        status: 'SENT',
        isDelta: false,
        addedTotalQty: addedTotal,
        removedTotalQty: 0,
      });
    } else {
      const pending = await computePendingEquipmentDelta(
        tx,
        eventRow.id,
        maxListNumber + 1,
      );
      if (!pending.hasChanges) {
        throw new HttpError(
          409,
          'EQUIPMENT_LIST_NO_CHANGES',
          'Não há alterações nas Demandas Planejadas para gerar uma nova lista delta.',
        );
      }
      const nextNumber = maxListNumber + 1;
      const [created] = await tx
        .insert(eventEquipmentLists)
        .values({
          eventId: eventRow.id,
          listNumber: nextNumber,
          status: 'SENT',
          isDelta: true,
          addedTotalQty: pending.addedTotalQty,
          removedTotalQty: pending.removedTotalQty,
          sentAt: now,
          sentBy: actor.userId,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: eventEquipmentLists.id });
      if (!created) {
        throw new HttpError(
          500,
          'EQUIPMENT_LIST_CREATE_FAILED',
          'Não foi possível criar a lista delta de equipamentos.',
        );
      }
      await insertListItems(
        tx,
        created.id,
        pending.addedItems,
        pending.removedItems,
      );
      targetListId = created.id;
      logTitle = `${formatEquipmentListLabel(nextNumber)} enviada ao Armazém`;
      logDescription = formatEquipmentListSummary({
        listNumber: nextNumber,
        status: 'SENT',
        isDelta: true,
        addedTotalQty: pending.addedTotalQty,
        removedTotalQty: pending.removedTotalQty,
      });
    }
  }

  await tx
    .update(events)
    .set({
      logisticsListStatus: 'ENVIADA',
      logisticsListSentAt: now,
      logisticsListSentBy: actor.userId,
      logisticsListUpdatedAt: null,
      updatedAt: now,
    })
    .where(eq(events.id, eventRow.id));

  await addEventStatusLog(tx, {
    eventId: eventRow.id,
    category: 'EQUIPMENT_LIST',
    statusCode: 'LIST_SENT',
    title: logTitle,
    description: logDescription,
    listId: targetListId,
    occurredAt: now,
    recordedAt: now,
    recordedByUserId: actor.userId,
  });

  await recomputeEventEquipmentStatus(tx, eventRow.id, {
    actorUserId: actor.userId,
    log: true,
    occurredAt: now,
  });

  return {
    listId: targetListId,
    action: editingList ? 'list.resent' : 'list.sent',
  };
}

export async function sendEventEquipmentList(
  eventId: string,
  actor: LogisticsActor,
) {
  const { listId, action } = await db.transaction(async (tx) => {
    const event = await lockEventForLogistics(tx, eventId);
    assertLogisticsWindow(event);
    const now = new Date();
    return sendListInTransaction(tx, event, now, actor);
  });

  const data = await getEventEquipmentLists(eventId);
  const list = data.lists.find((item) => item.id === listId);
  if (!list) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_NOT_FOUND',
      'Lista de equipamentos não encontrada.',
    );
  }
  publishRealtime({
    domain: 'equipment_lists',
    action,
    eventId,
    entityId: listId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action,
    eventId,
    entityId: listId,
    actorUserId: actor.userId,
  });
  return {
    success: true as const,
    list,
    pendingDelta: data.pendingDelta,
    statusSummary: data.statusSummary,
  };
}

export async function reopenEventEquipmentList(
  eventId: string,
  listId: string,
  actor: LogisticsActor,
) {
  await db.transaction(async (tx) => {
    await lockEventForLogistics(tx, eventId);

    const [list] = await tx
      .select()
      .from(eventEquipmentLists)
      .where(
        and(
          eq(eventEquipmentLists.id, listId),
          eq(eventEquipmentLists.eventId, eventId),
        ),
      )
      .limit(1)
      .for('update');

    if (!list) {
      throw new HttpError(
        404,
        'EQUIPMENT_LIST_NOT_FOUND',
        'Lista de equipamentos não encontrada.',
      );
    }

    const label = formatEquipmentListLabel(list.listNumber);

    if (list.status === 'EDITING') {
      throw new HttpError(
        409,
        'EQUIPMENT_LIST_ALREADY_EDITING',
        `A ${label} já está em edição pela Logística.`,
        { listId: list.id, listNumber: list.listNumber },
      );
    }

    if (list.status !== 'SENT' || list.separationStartedAt !== null) {
      throw new HttpError(
        409,
        'LIST_ALREADY_STARTED',
        `A separação da ${label} já foi iniciada pelo Armazém. Para alterar quantidades, edite as Demandas Planejadas e envie uma nova lista delta.`,
        { listId: list.id, listNumber: list.listNumber },
      );
    }

    const now = new Date();
    await tx
      .update(eventEquipmentLists)
      .set({
        status: 'EDITING',
        editingStartedAt: now,
        editingStartedBy: actor.userId,
        updatedAt: now,
      })
      .where(eq(eventEquipmentLists.id, list.id));

    const otherLists = await tx
      .select({ status: eventEquipmentLists.status })
      .from(eventEquipmentLists)
      .where(
        and(
          eq(eventEquipmentLists.eventId, eventId),
          ne(eventEquipmentLists.id, list.id),
        ),
      );
    const hasOtherActiveList = otherLists.some(
      (entry) =>
        entry.status === 'SENT' || entry.status === 'IN_SEPARATION',
    );
    if (!hasOtherActiveList) {
      await tx
        .update(events)
        .set({
          logisticsListStatus: 'RASCUNHO',
          logisticsListSentAt: null,
          logisticsListSentBy: null,
          logisticsListUpdatedAt: null,
          updatedAt: now,
        })
        .where(eq(events.id, eventId));
    } else {
      await tx
        .update(events)
        .set({
          logisticsListStatus: 'ENVIADA',
          updatedAt: now,
        })
        .where(eq(events.id, eventId));
    }

    await addEventStatusLog(tx, {
      eventId,
      category: 'EQUIPMENT_LIST',
      statusCode: 'LIST_REOPENED',
      title: `${label} reaberta para edição`,
      description:
        'Altere as Demandas Planejadas e reenvie a lista para consolidar as mudanças.',
      listId: list.id,
      occurredAt: now,
      recordedAt: now,
      recordedByUserId: actor.userId,
    });

    await recomputeEventEquipmentStatus(tx, eventId, {
      actorUserId: actor.userId,
      log: true,
      occurredAt: now,
    });
  });

  const data = await getEventEquipmentLists(eventId);
  const list = data.lists.find((item) => item.id === listId);
  if (!list) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_NOT_FOUND',
      'Lista de equipamentos não encontrada.',
    );
  }
  publishRealtime({
    domain: 'equipment_lists',
    action: 'list.reopened',
    eventId,
    entityId: listId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'list.reopened',
    eventId,
    entityId: listId,
    actorUserId: actor.userId,
  });
  return {
    success: true as const,
    list,
    pendingDelta: data.pendingDelta,
    statusSummary: data.statusSummary,
  };
}

export async function startWarehouseEventEquipmentList(
  listId: string,
  actor: LogisticsActor,
): Promise<EquipmentListActionResponse> {
  const result = await db.transaction(async (tx) => {
    const [listRef] = await tx
      .select({ eventId: eventEquipmentLists.eventId })
      .from(eventEquipmentLists)
      .where(eq(eventEquipmentLists.id, listId))
      .limit(1);
    if (!listRef) {
      throw new HttpError(
        404,
        'EQUIPMENT_LIST_NOT_FOUND',
        'Lista de equipamentos não encontrada.',
      );
    }
    const event = await lockEventForLogistics(tx, listRef.eventId);
    const [list] = await tx
      .select()
      .from(eventEquipmentLists)
      .where(
        and(
          eq(eventEquipmentLists.id, listId),
          eq(eventEquipmentLists.eventId, event.id),
        ),
      )
      .limit(1)
      .for('update');
    if (!list) {
      throw new HttpError(
        404,
        'EQUIPMENT_LIST_NOT_FOUND',
        'Lista de equipamentos não encontrada.',
      );
    }

    const label = formatEquipmentListLabel(list.listNumber);
    if (list.status === 'EDITING') {
      throw new HttpError(
        409,
        'LIST_BEING_EDITED',
        LIST_BEING_EDITED_MESSAGE,
        { listId: list.id, listNumber: list.listNumber },
      );
    }
    if (list.status === 'IN_SEPARATION' || list.status === 'COMPLETED') {
      return { eventId: event.id, listId: list.id };
    }

    const now = new Date();
    const startedAt = list.separationStartedAt ?? now;
    const startedBy = list.separationStartedBy ?? actor.userId;
    await tx
      .update(eventEquipmentLists)
      .set({
        status: 'IN_SEPARATION',
        separationStartedAt: startedAt,
        separationStartedBy: startedBy,
        updatedAt: now,
      })
      .where(eq(eventEquipmentLists.id, list.id));

    const names = await loadUserDisplayNames(tx, [actor.userId]);
    const actorName = names.get(actor.userId) ?? 'Usuário';
    await addEventStatusLog(tx, {
      eventId: event.id,
      category: 'WAREHOUSE',
      statusCode: 'SEPARATION_STARTED',
      title: `Separação da ${label} iniciada`,
      description: `${label} iniciada por ${actorName} no Armazém (Iniciar separação).`,
      listId: list.id,
      occurredAt: now,
      recordedAt: now,
      recordedByUserId: actor.userId,
    });

    await recomputeEventEquipmentStatus(tx, event.id, {
      actorUserId: actor.userId,
      log: true,
      occurredAt: now,
    });

    return { eventId: event.id, listId: list.id };
  });

  const data = await getEventEquipmentLists(result.eventId);
  const list = data.lists.find((item) => item.id === result.listId);
  if (!list) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_NOT_FOUND',
      'Lista de equipamentos não encontrada.',
    );
  }
  publishRealtime({
    domain: 'equipment_lists',
    action: 'list.separation_started',
    eventId: result.eventId,
    entityId: result.listId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'list.separation_started',
    eventId: result.eventId,
    entityId: result.listId,
    actorUserId: actor.userId,
  });
  return {
    success: true as const,
    list,
    pendingDelta: data.pendingDelta,
    statusSummary: data.statusSummary,
  };
}

export async function updateWarehouseEquipmentListItem(
  listId: string,
  itemId: string,
  input: WarehouseEquipmentListItemUpdateRequest,
  actor: LogisticsActor,
): Promise<WarehouseEquipmentListItemUpdateResponse> {
  const result = await db.transaction(async (tx) => {
    const [listRef] = await tx
      .select({
        eventId: eventEquipmentLists.eventId,
      })
      .from(eventEquipmentLists)
      .where(eq(eventEquipmentLists.id, listId))
      .limit(1);

    if (!listRef) {
      throw new HttpError(
        404,
        'EQUIPMENT_LIST_NOT_FOUND',
        'Lista de equipamentos não encontrada.',
      );
    }

    const event = await lockEventForLogistics(tx, listRef.eventId);
    await assertWarehouseCanSeparateEvent(tx, event.id, listId);

    const [list] = await tx
      .select()
      .from(eventEquipmentLists)
      .where(
        and(
          eq(eventEquipmentLists.id, listId),
          eq(eventEquipmentLists.eventId, event.id),
        ),
      )
      .limit(1)
      .for('update');

    if (!list) {
      throw new HttpError(
        404,
        'EQUIPMENT_LIST_NOT_FOUND',
        'Lista de equipamentos não encontrada.',
      );
    }

    const [item] = await tx
      .select()
      .from(eventEquipmentListItems)
      .where(
        and(
          eq(eventEquipmentListItems.id, itemId),
          eq(eventEquipmentListItems.listId, list.id),
        ),
      )
      .limit(1)
      .for('update');

    if (!item) {
      throw new HttpError(
        404,
        'EQUIPMENT_LIST_ITEM_NOT_FOUND',
        'Item da lista de equipamentos não encontrado.',
      );
    }

    if (
      input.processedQuantity !== undefined &&
      input.processedQuantity > item.quantity
    ) {
      throw new HttpError(
        400,
        'PROCESSED_QUANTITY_EXCEEDS_ITEM',
        `A quantidade processada (${input.processedQuantity}) não pode exceder a quantidade da lista (${item.quantity}).`,
        { quantity: item.quantity, processedQuantity: input.processedQuantity },
      );
    }

    let nextProcessed = item.processedQuantity;
    let nextChecked = item.isChecked;
    if (input.isChecked !== undefined) {
      if (input.isChecked) {
        nextProcessed = item.quantity;
        nextChecked = true;
      } else {
        nextChecked = false;
        nextProcessed = input.processedQuantity ?? 0;
      }
    } else if (input.processedQuantity !== undefined) {
      nextProcessed = input.processedQuantity;
      nextChecked = nextProcessed >= item.quantity;
    }

    await applyEquipmentListProgress(tx, {
      eventId: event.id,
      listId: list.id,
      itemId: item.id,
      nextProcessed,
      nextChecked,
      actorUserId: actor.userId,
      now: new Date(),
    });

    return { eventId: event.id, listId: list.id, itemId: item.id };
  });

  const data = await getEventEquipmentLists(result.eventId);
  const list = data.lists.find((entry) => entry.id === result.listId);
  const item = list?.items.find((entry) => entry.id === result.itemId);
  if (!list || !item) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_ITEM_NOT_FOUND',
      'Item da lista de equipamentos não encontrado.',
    );
  }
  publishRealtime({
    domain: 'equipment_lists',
    action: 'list.item_updated',
    eventId: result.eventId,
    entityId: result.listId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'list.item_updated',
    eventId: result.eventId,
    entityId: result.listId,
    actorUserId: actor.userId,
  });

  return {
    success: true as const,
    item,
    list,
    statusSummary: data.statusSummary,
  };
}

export async function listEventStatusLogs(
  eventId: string,
): Promise<EventStatusLogsResponse> {
  const [event] = await db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const rows = await db
    .select({
      log: eventStatusLogs,
      listNumber: eventEquipmentLists.listNumber,
      recordedByName: people.name,
      recordedByTradeName: people.tradeName,
      recordedByLegalName: people.legalName,
      recordedByIsPf: people.isPf,
      recordedByIsPj: people.isPj,
    })
    .from(eventStatusLogs)
    .leftJoin(
      eventEquipmentLists,
      eq(eventEquipmentLists.id, eventStatusLogs.listId),
    )
    .leftJoin(users, eq(users.id, eventStatusLogs.recordedByUserId))
    .leftJoin(people, eq(people.id, users.personId))
    .where(eq(eventStatusLogs.eventId, eventId))
    .orderBy(
      desc(eventStatusLogs.occurredAt),
      desc(eventStatusLogs.recordedAt),
    );

  const items: EventStatusLog[] = rows.map((row) => ({
    id: row.log.id,
    eventId: row.log.eventId,
    category: row.log.category as EventStatusLog['category'],
    statusCode: row.log.statusCode,
    title: row.log.title,
    description: row.log.description,
    listId: row.log.listId,
    listNumber: row.listNumber ?? null,
    listLabel: row.listNumber
      ? formatEquipmentListLabel(row.listNumber)
      : null,
    teamDayId: row.log.teamDayId,
    occurredAt: row.log.occurredAt.toISOString(),
    recordedAt: row.log.recordedAt.toISOString(),
    isManualDatetime: row.log.isManualDatetime,
    recordedBy:
      row.log.recordedByUserId && row.recordedByName !== null
        ? {
            id: row.log.recordedByUserId,
            name: getPersonDisplayName({
              isPf: row.recordedByIsPf ?? false,
              isPj: row.recordedByIsPj ?? false,
              name: row.recordedByName,
              tradeName: row.recordedByTradeName,
              legalName: row.recordedByLegalName,
            }),
          }
        : row.log.recordedByUserId
          ? { id: row.log.recordedByUserId, name: 'Usuário' }
          : null,
  }));

  return { items, logs: items, total: items.length };
}


