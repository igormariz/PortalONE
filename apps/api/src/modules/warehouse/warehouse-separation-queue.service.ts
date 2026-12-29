import {
  formatEquipmentListLabel,
  formatEquipmentListSummary,
  getPersonDisplayName,
  type EquipmentListStatus,
  type WarehouseSeparationListDetail,
  type WarehouseSeparationListQueueItem,
  type WarehouseSeparationListQueueQuery,
  type WarehouseSeparationListQueueResponse,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  eq,
  exists,
  gt,
  ilike,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  crmEventLines,
  eventEquipmentListItemUnits,
  eventEquipmentListItems,
  eventEquipmentLists,
  eventEventLines,
  events,
  logisticsDemands,
  people,
  users,
  venues,
  warehouseCaseModels,
  warehouseCategories,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { normalizeCodeSearch } from '@portalone/shared';
import { HttpError } from '../../lib/http-error.js';
import {
  codeExactOrderSql,
  eventCodeSearchSql,
} from '../../lib/code-search.js';
import { formatEventCode } from '../events/event-lookup.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';

function resolvePersonName(
  name: string | null,
  tradeName: string | null,
  legalName: string | null,
  isPf: boolean | null,
  isPj: boolean | null,
): string | null {
  if (name === null && tradeName === null && legalName === null) {
    return null;
  }
  return getPersonDisplayName({
    isPf: isPf ?? false,
    isPj: isPj ?? false,
    name,
    tradeName,
    legalName,
  });
}

async function loadUserNames(
  userIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return new Map();

  const rows = await db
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
    rows.map((row) => [
      row.id,
      resolvePersonName(
        row.name,
        row.tradeName,
        row.legalName,
        row.isPf,
        row.isPj,
      ) ?? 'Usuário',
    ]),
  );
}

export async function listWarehouseSeparationLists(
  query: WarehouseSeparationListQueueQuery,
): Promise<WarehouseSeparationListQueueResponse> {
  const coordinatorUser = alias(users, 'separation_coordinator_user');
  const coordinatorPerson = alias(people, 'separation_coordinator_person');
  const producerUser = alias(users, 'separation_producer_user');
  const producerPerson = alias(people, 'separation_producer_person');

  const conditions: SQL[] = [
    ne(events.status, 'CANCELADO'),
    eventLeadNotLostCondition,
  ];
  if (query.status && query.status !== 'ALL') {
    conditions.push(eq(eventEquipmentLists.status, query.status));
  }

  const search = query.search?.trim();
  if (search) {
    const pattern = `%${search}%`;
    const compact = search.replace(/\s+/g, '');
    const listMatch = /^lista-?0*(\d+)$/i.exec(compact);
    const pureDigits = /^\d+$/.test(compact) ? Number(compact) : null;
    const parsedCode = normalizeCodeSearch(compact);

    const searchConditions: SQL[] = [
      ilike(events.name, pattern),
      ilike(events.eventCode, pattern),
      eventCodeSearchSql(search, events.eventCode),
      sql`('Lista ' || lpad(${eventEquipmentLists.listNumber}::text, 2, '0')) ilike ${pattern}`,
      ilike(coordinatorPerson.name, pattern),
      ilike(coordinatorPerson.tradeName, pattern),
      ilike(coordinatorPerson.legalName, pattern),
      ilike(producerPerson.name, pattern),
      ilike(producerPerson.tradeName, pattern),
      ilike(producerPerson.legalName, pattern),
      exists(
        db
          .select({ one: sql`1` })
          .from(eventEventLines)
          .innerJoin(
            crmEventLines,
            eq(crmEventLines.id, eventEventLines.eventLineId),
          )
          .where(
            and(
              eq(eventEventLines.eventId, events.id),
              ilike(crmEventLines.name, pattern),
            ),
          ),
      ),
    ];

    const eventNumber = parsedCode.eventCode
      ? parsedCode.numericValue
      : null;
    if (eventNumber !== null) {
      searchConditions.push(eq(events.eventNumber, eventNumber));
    }
    const listNumber = listMatch ? Number(listMatch[1]) : pureDigits;
    if (
      listNumber !== null &&
      Number.isSafeInteger(listNumber) &&
      listNumber > 0 &&
      listNumber <= 9999
    ) {
      searchConditions.push(eq(eventEquipmentLists.listNumber, listNumber));
    }

    conditions.push(or(...searchConditions)!);
  }

  const rows = await db
    .select({
      listId: eventEquipmentLists.id,
      listNumber: eventEquipmentLists.listNumber,
      status: eventEquipmentLists.status,
      isDelta: eventEquipmentLists.isDelta,
      addedTotalQty: eventEquipmentLists.addedTotalQty,
      removedTotalQty: eventEquipmentLists.removedTotalQty,
      sentAt: eventEquipmentLists.sentAt,
      sentBy: eventEquipmentLists.sentBy,
      editingStartedAt: eventEquipmentLists.editingStartedAt,
      editingStartedBy: eventEquipmentLists.editingStartedBy,
      separationStartedAt: eventEquipmentLists.separationStartedAt,
      separationStartedBy: eventEquipmentLists.separationStartedBy,
      separationCompletedAt: eventEquipmentLists.separationCompletedAt,
      separationCompletedBy: eventEquipmentLists.separationCompletedBy,
      eventId: events.id,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventDate: events.eventStartAt,
      coordinatorUserId: events.coordinatorUserId,
      coordinatorName: coordinatorPerson.name,
      coordinatorTradeName: coordinatorPerson.tradeName,
      coordinatorLegalName: coordinatorPerson.legalName,
      coordinatorIsPf: coordinatorPerson.isPf,
      coordinatorIsPj: coordinatorPerson.isPj,
      producerUserId: events.ownerUserId,
      producerName: producerPerson.name,
      producerTradeName: producerPerson.tradeName,
      producerLegalName: producerPerson.legalName,
      producerIsPf: producerPerson.isPf,
      producerIsPj: producerPerson.isPj,
    })
    .from(eventEquipmentLists)
    .innerJoin(events, eq(events.id, eventEquipmentLists.eventId))
    .leftJoin(
      coordinatorUser,
      eq(coordinatorUser.id, events.coordinatorUserId),
    )
    .leftJoin(
      coordinatorPerson,
      eq(coordinatorPerson.id, coordinatorUser.personId),
    )
    .leftJoin(producerUser, eq(producerUser.id, events.ownerUserId))
    .leftJoin(producerPerson, eq(producerPerson.id, producerUser.personId))
    .where(and(...conditions))
    .orderBy(
      codeExactOrderSql(search, events.eventCode, 'event'),
      sql`case ${eventEquipmentLists.status} when 'SENT' then 1 when 'EDITING' then 2 when 'IN_SEPARATION' then 3 when 'COMPLETED' then 4 else 5 end`,
      asc(events.eventStartAt),
      asc(eventEquipmentLists.listNumber),
      asc(eventEquipmentLists.id),
    );

  if (rows.length === 0) {
    return { items: [], total: 0 };
  }

  const listIds = rows.map((row) => row.listId);
  const eventIds = [...new Set(rows.map((row) => row.eventId))];
  const userIds = rows.flatMap((row) => [
    row.sentBy,
    row.editingStartedBy,
    row.separationStartedBy,
    row.separationCompletedBy,
  ]);

  const [itemCountRows, eventLineRows, userNames] = await Promise.all([
    db
      .select({
        listId: eventEquipmentListItems.listId,
        totalItemsCount: count(),
        checkedItemsCount: sql<number>`coalesce(sum(case when ${eventEquipmentListItems.isChecked} then 1 else 0 end), 0)::int`,
      })
      .from(eventEquipmentListItems)
      .where(inArray(eventEquipmentListItems.listId, listIds))
      .groupBy(eventEquipmentListItems.listId),
    db
      .select({
        eventId: eventEventLines.eventId,
        name: crmEventLines.name,
      })
      .from(eventEventLines)
      .innerJoin(
        crmEventLines,
        eq(crmEventLines.id, eventEventLines.eventLineId),
      )
      .where(inArray(eventEventLines.eventId, eventIds))
      .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name)),
    loadUserNames(userIds.filter((id): id is string => Boolean(id))),
  ]);

  const itemCountByList = new Map(
    itemCountRows.map((row) => [
      row.listId,
      {
        totalItemsCount: Number(row.totalItemsCount),
        checkedItemsCount: Number(row.checkedItemsCount),
      },
    ]),
  );
  const primaryEventLineByEvent = new Map<string, string>();
  for (const row of eventLineRows) {
    if (!primaryEventLineByEvent.has(row.eventId)) {
      primaryEventLineByEvent.set(row.eventId, row.name);
    }
  }

  const userName = (userId: string | null): string | null =>
    userId ? (userNames.get(userId) ?? 'Usuário') : null;

  const items: WarehouseSeparationListQueueItem[] = rows.map((row) => {
    const counts = itemCountByList.get(row.listId) ?? {
      totalItemsCount: 0,
      checkedItemsCount: 0,
    };
    const status = row.status as EquipmentListStatus;
    return {
      listId: row.listId,
      listNumber: row.listNumber,
      listLabel: formatEquipmentListLabel(row.listNumber),
      listSummary: formatEquipmentListSummary({
        listNumber: row.listNumber,
        status,
        isDelta: row.isDelta,
        addedTotalQty: row.addedTotalQty,
        removedTotalQty: row.removedTotalQty,
      }),
      isDelta: row.isDelta,
      status,
      eventId: row.eventId,
      eventCode: formatEventCode(row.eventNumber),
      eventName: row.eventName,
      eventDate: row.eventDate.toISOString(),
      coordinatorName: row.coordinatorUserId
        ? (resolvePersonName(
            row.coordinatorName,
            row.coordinatorTradeName,
            row.coordinatorLegalName,
            row.coordinatorIsPf,
            row.coordinatorIsPj,
          ) ?? 'Usuário')
        : null,
      producerName: row.producerUserId
        ? resolvePersonName(
            row.producerName,
            row.producerTradeName,
            row.producerLegalName,
            row.producerIsPf,
            row.producerIsPj,
          )
        : null,
      eventLineName: primaryEventLineByEvent.get(row.eventId) ?? null,
      sentAt: row.sentAt?.toISOString() ?? null,
      sentByName: userName(row.sentBy),
      editingStartedAt: row.editingStartedAt?.toISOString() ?? null,
      editingByName: userName(row.editingStartedBy),
      separationStartedAt: row.separationStartedAt?.toISOString() ?? null,
      separationStartedByName: userName(row.separationStartedBy),
      separationCompletedAt:
        row.separationCompletedAt?.toISOString() ?? null,
      separationCompletedByName: userName(row.separationCompletedBy),
      addedTotalQty: row.addedTotalQty,
      removedTotalQty: row.removedTotalQty,
      checkedItemsCount: counts.checkedItemsCount,
      totalItemsCount: counts.totalItemsCount,
    };
  });

  return { items, total: items.length };
}

export async function getWarehouseSeparationListDetail(
  listId: string,
): Promise<WarehouseSeparationListDetail> {
  const coordinatorUser = alias(users, 'detail_coordinator_user');
  const coordinatorPerson = alias(people, 'detail_coordinator_person');
  const producerUser = alias(users, 'detail_producer_user');
  const producerPerson = alias(people, 'detail_producer_person');
  const itemCategory = alias(
    warehouseCategories,
    'separation_item_category',
  );
  const caseCategory = alias(
    warehouseCategories,
    'separation_case_category',
  );

  const [row] = await db
    .select({
      id: eventEquipmentLists.id,
      listNumber: eventEquipmentLists.listNumber,
      status: eventEquipmentLists.status,
      isDelta: eventEquipmentLists.isDelta,
      addedTotalQty: eventEquipmentLists.addedTotalQty,
      removedTotalQty: eventEquipmentLists.removedTotalQty,
      sentAt: eventEquipmentLists.sentAt,
      sentBy: eventEquipmentLists.sentBy,
      editingStartedAt: eventEquipmentLists.editingStartedAt,
      editingStartedBy: eventEquipmentLists.editingStartedBy,
      separationStartedAt: eventEquipmentLists.separationStartedAt,
      separationStartedBy: eventEquipmentLists.separationStartedBy,
      separationCompletedAt: eventEquipmentLists.separationCompletedAt,
      separationCompletedBy: eventEquipmentLists.separationCompletedBy,
      eventId: events.id,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventDate: events.eventStartAt,
      venueName: venues.name,
      coordinatorUserId: events.coordinatorUserId,
      coordinatorName: coordinatorPerson.name,
      coordinatorTradeName: coordinatorPerson.tradeName,
      coordinatorLegalName: coordinatorPerson.legalName,
      coordinatorIsPf: coordinatorPerson.isPf,
      coordinatorIsPj: coordinatorPerson.isPj,
      producerUserId: events.ownerUserId,
      producerName: producerPerson.name,
      producerTradeName: producerPerson.tradeName,
      producerLegalName: producerPerson.legalName,
      producerIsPf: producerPerson.isPf,
      producerIsPj: producerPerson.isPj,
    })
    .from(eventEquipmentLists)
    .innerJoin(events, eq(events.id, eventEquipmentLists.eventId))
    .leftJoin(venues, eq(venues.id, events.venueId))
    .leftJoin(
      coordinatorUser,
      eq(coordinatorUser.id, events.coordinatorUserId),
    )
    .leftJoin(
      coordinatorPerson,
      eq(coordinatorPerson.id, coordinatorUser.personId),
    )
    .leftJoin(producerUser, eq(producerUser.id, events.ownerUserId))
    .leftJoin(producerPerson, eq(producerPerson.id, producerUser.personId))
    .where(
      and(
        eq(eventEquipmentLists.id, listId),
        ne(events.status, 'CANCELADO'),
        eventLeadNotLostCondition,
      ),
    )
    .limit(1);

  if (!row) {
    throw new HttpError(
      404,
      'EQUIPMENT_LIST_NOT_FOUND',
      'Lista de equipamentos não encontrada.',
    );
  }

  const [itemRows, primaryEventLineRows, demandNoteRows] = await Promise.all([
    db
      .select({
        id: eventEquipmentListItems.id,
        targetType: eventEquipmentListItems.targetType,
        equipmentId: eventEquipmentListItems.equipmentId,
        caseModelId: eventEquipmentListItems.caseModelId,
        equipmentNameSnapshot: eventEquipmentListItems.equipmentName,
        actionType: eventEquipmentListItems.actionType,
        quantity: eventEquipmentListItems.quantity,
        processedQuantity: eventEquipmentListItems.processedQuantity,
        isChecked: eventEquipmentListItems.isChecked,
        processedAt: eventEquipmentListItems.processedAt,
        processedByUserId: eventEquipmentListItems.processedByUserId,
        itemModelCode: warehouseItemModels.modelCode,
        itemCategoryId: itemCategory.id,
        itemCategoryName: itemCategory.name,
        caseCategoryId: caseCategory.id,
        caseCategoryName: caseCategory.name,
      })
      .from(eventEquipmentListItems)
      .leftJoin(
        warehouseItemModels,
        and(
          eq(eventEquipmentListItems.targetType, 'ITEM_MODEL'),
          eq(warehouseItemModels.id, eventEquipmentListItems.equipmentId),
        ),
      )
      .leftJoin(itemCategory, eq(itemCategory.id, warehouseItemModels.categoryId))
      .leftJoin(
        warehouseCaseModels,
        and(
          eq(eventEquipmentListItems.targetType, 'CASE_MODEL'),
          eq(warehouseCaseModels.id, eventEquipmentListItems.caseModelId),
        ),
      )
      .leftJoin(caseCategory, eq(caseCategory.id, warehouseCaseModels.categoryId))
      .where(eq(eventEquipmentListItems.listId, row.id))
      .orderBy(
        asc(eventEquipmentListItems.actionType),
        asc(eventEquipmentListItems.equipmentName),
        asc(eventEquipmentListItems.id),
      ),
    db
      .select({ name: crmEventLines.name })
      .from(eventEventLines)
      .innerJoin(
        crmEventLines,
        eq(crmEventLines.id, eventEventLines.eventLineId),
      )
      .where(eq(eventEventLines.eventId, row.eventId))
      .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name))
      .limit(1),
    db
      .select({
        targetType: logisticsDemands.targetType,
        itemModelId: logisticsDemands.itemModelId,
        caseModelId: logisticsDemands.caseModelId,
        notes: logisticsDemands.notes,
      })
      .from(logisticsDemands)
      .where(
        and(
          eq(logisticsDemands.eventId, row.eventId),
          isNotNull(logisticsDemands.notes),
        ),
      )
      .orderBy(asc(logisticsDemands.createdAt), asc(logisticsDemands.id)),
  ]);

  const itemIds = itemRows.map((item) => item.id);
  const [unitRows, laterRemovedRows] = await Promise.all([
    itemIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            id: eventEquipmentListItemUnits.id,
            listItemId: eventEquipmentListItemUnits.listItemId,
            unitCode: eventEquipmentListItemUnits.unitCode,
            unitNameSnapshot: eventEquipmentListItemUnits.unitNameSnapshot,
            actionType: eventEquipmentListItemUnits.actionType,
            processedAt: eventEquipmentListItemUnits.processedAt,
            processedByUserId: eventEquipmentListItemUnits.processedByUserId,
          })
          .from(eventEquipmentListItemUnits)
          .where(inArray(eventEquipmentListItemUnits.listItemId, itemIds))
          .orderBy(
            asc(eventEquipmentListItemUnits.processedAt),
            asc(eventEquipmentListItemUnits.id),
          ),
    db
      .select({
        listId: eventEquipmentLists.id,
        listNumber: eventEquipmentLists.listNumber,
        targetType: eventEquipmentListItems.targetType,
        equipmentId: eventEquipmentListItems.equipmentId,
        caseModelId: eventEquipmentListItems.caseModelId,
        quantity: eventEquipmentListItems.quantity,
      })
      .from(eventEquipmentListItems)
      .innerJoin(
        eventEquipmentLists,
        eq(eventEquipmentLists.id, eventEquipmentListItems.listId),
      )
      .where(
        and(
          eq(eventEquipmentLists.eventId, row.eventId),
          gt(eventEquipmentLists.listNumber, row.listNumber),
          inArray(eventEquipmentLists.status, [
            'SENT',
            'IN_SEPARATION',
            'COMPLETED',
          ]),
          eq(eventEquipmentListItems.actionType, 'REMOVED'),
        ),
      )
      .orderBy(
        asc(eventEquipmentLists.listNumber),
        asc(eventEquipmentListItems.createdAt),
      ),
  ]);

  const userNames = await loadUserNames(
    [
      row.sentBy,
      row.editingStartedBy,
      row.separationStartedBy,
      row.separationCompletedBy,
      ...itemRows.map((item) => item.processedByUserId),
      ...unitRows.map((unit) => unit.processedByUserId),
    ].filter((id): id is string => Boolean(id)),
  );
  const userName = (userId: string | null): string | null =>
    userId ? (userNames.get(userId) ?? 'Usuário') : null;

  const unitsByItem = new Map<string, typeof unitRows>();
  for (const unit of unitRows) {
    const list = unitsByItem.get(unit.listItemId) ?? [];
    list.push(unit);
    unitsByItem.set(unit.listItemId, list);
  }

  const notesByTarget = new Map<string, string[]>();
  for (const demand of demandNoteRows) {
    const note = demand.notes?.trim();
    if (!note) continue;
    const modelId =
      demand.targetType === 'CASE_MODEL'
        ? demand.caseModelId
        : demand.itemModelId;
    if (!modelId) continue;
    const key = `${demand.targetType}:${modelId}`;
    const notes = notesByTarget.get(key) ?? [];
    if (!notes.includes(note)) notes.push(note);
    notesByTarget.set(key, notes);
  }

  const laterRemovedByTarget = new Map<
    string,
    Array<{
      listId: string;
      listNumber: number;
      listLabel: string;
      quantity: number;
    }>
  >();
  for (const removed of laterRemovedRows) {
    const modelId =
      removed.targetType === 'CASE_MODEL'
        ? removed.caseModelId
        : removed.equipmentId;
    if (!modelId) continue;
    const key = `${removed.targetType}:${modelId}`;
    const entries = laterRemovedByTarget.get(key) ?? [];
    const existing = entries.find((entry) => entry.listId === removed.listId);
    if (existing) {
      existing.quantity += removed.quantity;
    } else {
      entries.push({
        listId: removed.listId,
        listNumber: removed.listNumber,
        listLabel: formatEquipmentListLabel(removed.listNumber),
        quantity: removed.quantity,
      });
    }
    laterRemovedByTarget.set(key, entries);
  }

  const status = row.status as EquipmentListStatus;
  const checkedItemsCount = itemRows.filter((item) => item.isChecked).length;
  const totalItemsCount = itemRows.length;

  return {
    id: row.id,
    listNumber: row.listNumber,
    listLabel: formatEquipmentListLabel(row.listNumber),
    listSummary: formatEquipmentListSummary({
      listNumber: row.listNumber,
      status,
      isDelta: row.isDelta,
      addedTotalQty: row.addedTotalQty,
      removedTotalQty: row.removedTotalQty,
    }),
    isDelta: row.isDelta,
    status,
    addedTotalQty: row.addedTotalQty,
    removedTotalQty: row.removedTotalQty,
    checkedItemsCount,
    totalItemsCount,
    sentAt: row.sentAt?.toISOString() ?? null,
    sentByName: userName(row.sentBy),
    editingStartedAt: row.editingStartedAt?.toISOString() ?? null,
    editingByName: userName(row.editingStartedBy),
    separationStartedAt: row.separationStartedAt?.toISOString() ?? null,
    separationStartedByName: userName(row.separationStartedBy),
    separationCompletedAt: row.separationCompletedAt?.toISOString() ?? null,
    separationCompletedByName: userName(row.separationCompletedBy),
    eventId: row.eventId,
    eventCode: formatEventCode(row.eventNumber),
    eventName: row.eventName,
    eventDate: row.eventDate.toISOString(),
    venueName: row.venueName ?? null,
    coordinatorName: row.coordinatorUserId
      ? (resolvePersonName(
          row.coordinatorName,
          row.coordinatorTradeName,
          row.coordinatorLegalName,
          row.coordinatorIsPf,
          row.coordinatorIsPj,
        ) ?? 'Usuário')
      : null,
    producerName: row.producerUserId
      ? resolvePersonName(
          row.producerName,
          row.producerTradeName,
          row.producerLegalName,
          row.producerIsPf,
          row.producerIsPj,
        )
      : null,
    eventLineName: primaryEventLineRows[0]?.name ?? null,
    items: itemRows.map((item) => {
      const targetType =
        item.targetType === 'CASE_MODEL'
          ? ('CASE_MODEL' as const)
          : ('ITEM_MODEL' as const);
      const itemTargetKey =
        targetType === 'CASE_MODEL'
          ? `CASE_MODEL:${item.caseModelId}`
          : `ITEM_MODEL:${item.equipmentId}`;
      const removedInLaterLists =
        item.actionType === 'ADDED'
          ? (laterRemovedByTarget.get(itemTargetKey) ?? [])
          : [];
      const laterRemovedTotalQty = removedInLaterLists.reduce(
        (sum, entry) => sum + entry.quantity,
        0,
      );
      const separatedUnits = (unitsByItem.get(item.id) ?? [])
        .filter((unit) => unit.actionType === item.actionType)
        .map((unit) => ({
          id: unit.id,
          unitCode: unit.unitCode,
          unitName: unit.unitNameSnapshot,
          processedAt: unit.processedAt.toISOString(),
          processedByName: userName(unit.processedByUserId),
        }));
      const targetNotes = notesByTarget.get(itemTargetKey) ?? [];
      const categoryId =
        targetType === 'CASE_MODEL'
          ? item.caseCategoryId
          : item.itemCategoryId;
      const categoryName =
        targetType === 'CASE_MODEL'
          ? item.caseCategoryName
          : item.itemCategoryName;
      return {
        id: item.id,
        targetType,
        equipmentId: item.equipmentId,
        caseModelId: item.caseModelId,
        equipmentNameSnapshot: item.equipmentNameSnapshot,
        categoryId: categoryId ?? null,
        categoryName: categoryName ?? null,
        modelCode:
          targetType === 'ITEM_MODEL'
            ? (item.itemModelCode?.trim() || null)
            : null,
        notes: targetNotes.length > 0 ? targetNotes.join(' · ') : null,
        actionType:
          item.actionType as WarehouseSeparationListDetail['items'][number]['actionType'],
        quantity: item.quantity,
        processedQuantity: item.processedQuantity,
        isChecked: item.isChecked,
        processedAt: item.processedAt?.toISOString() ?? null,
        processedByName: userName(item.processedByUserId),
        separatedUnits,
        removedInLaterLists,
        laterRemovedTotalQty,
      };
    }),
  };
}
