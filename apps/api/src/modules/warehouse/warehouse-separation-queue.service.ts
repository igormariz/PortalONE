import {
  formatEquipmentListLabel,
  formatEquipmentListSummary,
  getPersonDisplayName,
  type EquipmentListStatus,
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
  ilike,
  inArray,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  crmEventLines,
  eventEquipmentListItems,
  eventEquipmentLists,
  eventEventLines,
  events,
  people,
  users,
} from '../../db/schema/index.js';
import { formatEventCode } from '../events/event-lookup.service.js';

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

  const conditions: SQL[] = [ne(events.status, 'CANCELADO')];
  if (query.status && query.status !== 'ALL') {
    conditions.push(eq(eventEquipmentLists.status, query.status));
  }

  const search = query.search?.trim();
  if (search) {
    const pattern = `%${search}%`;
    const compact = search.replace(/\s+/g, '');
    const evtMatch = /^evt-?0*(\d+)$/i.exec(compact);
    const listMatch = /^lista-?0*(\d+)$/i.exec(compact);
    const pureDigits = /^\d+$/.test(compact) ? Number(compact) : null;

    const searchConditions: SQL[] = [
      ilike(events.name, pattern),
      sql`('EVT-' || lpad(${events.eventNumber}::text, 4, '0')) ilike ${pattern}`,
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

    const eventNumber = evtMatch ? Number(evtMatch[1]) : pureDigits;
    if (
      eventNumber !== null &&
      Number.isSafeInteger(eventNumber) &&
      eventNumber > 0
    ) {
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
