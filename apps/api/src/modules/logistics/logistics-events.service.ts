import {
  buildEventStatusSummary,
  buildEventLifecycleFields,
  getPersonDisplayName,
  type EquipmentStatus,
  type EventLifecycleFields,
  type FieldStatus,
  type LogisticsAllocation,
  type LogisticsAllocationBase,
  type LogisticsDemand,
  type LogisticsEventDetailResponse,
  type LogisticsEventListQuery,
  type LogisticsEventListResponse,
  type LogisticsEventSummary,
  type LogisticsKpiSummary,
  type EventTravelUpdateResponse,
  type WarehouseCaseType,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  eq,
  gte,
  gt,
  ilike,
  inArray,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  cities,
  contracts,
  eventActivities,
  eventEquipmentLists,
  events,
  logisticsAllocations,
  logisticsBulkCheckouts,
  logisticsDemands,
  people,
  states,
  users,
  venues,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  codeExactOrderSql,
  eventCodeSearchSql,
} from '../../lib/code-search.js';
import { formatEventCode } from '../events/event-lookup.service.js';
import {
  assertEventLogisticsMutable,
  canManageLogistics,
  type LogisticsActor,
} from './logistics-shared.service.js';
import { loadModelAvailability } from './logistics-model-availability.service.js';
import { warehouseReferenceFromRow } from '../warehouses/warehouses.service.js';
import { getEventTeamLightSummaries } from './event-team.service.js';
import { getCurrentTechnicalProjectSummaries } from '../events/event-technical-projects.service.js';
import {
  getEventLifecycle,
  loadEventLifecycles,
} from '../events/event-lifecycle.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';

const demandedUnitsSql = sql<number>`coalesce((select sum("ld"."quantity") from "logistics_demands" "ld" where "ld"."event_id" = "events"."id"), 0)::int`;
const trackedAllocatedUnitsSql = sql<number>`coalesce((select count(*) from "logistics_allocations" "la" where "la"."event_id" = "events"."id" and "la"."parent_allocation_id" is null and "la"."status" <> 'CANCELADO'), 0)::int`;
const bulkCheckedOutUnitsSql = sql<number>`coalesce((select sum("lbc"."checked_out_quantity") from "logistics_bulk_checkouts" "lbc" where "lbc"."event_id" = "events"."id"), 0)::int`;
const bulkInFieldUnitsSql = sql<number>`coalesce((select sum(greatest("lbc"."checked_out_quantity" - "lbc"."checked_in_quantity" - "lbc"."damaged_or_missing_quantity", 0)) from "logistics_bulk_checkouts" "lbc" where "lbc"."event_id" = "events"."id"), 0)::int`;
const bulkCheckedInUnitsSql = sql<number>`coalesce((select sum("lbc"."checked_in_quantity") from "logistics_bulk_checkouts" "lbc" where "lbc"."event_id" = "events"."id"), 0)::int`;
const bulkDamagedUnitsSql = sql<number>`coalesce((select sum("lbc"."damaged_or_missing_quantity") from "logistics_bulk_checkouts" "lbc" where "lbc"."event_id" = "events"."id"), 0)::int`;
const allocatedUnitsSql = sql<number>`(${trackedAllocatedUnitsSql} + ${bulkCheckedOutUnitsSql})`;
const checkedOutUnitsSql = sql<number>`(coalesce((select count(*) from "logistics_allocations" "la" where "la"."event_id" = "events"."id" and "la"."parent_allocation_id" is null and "la"."status" = 'RETIRADO'), 0) + ${bulkInFieldUnitsSql})::int`;
const returnedUnitsSql = sql<number>`(coalesce((select count(*) from "logistics_allocations" "la" where "la"."event_id" = "events"."id" and "la"."parent_allocation_id" is null and "la"."status" = 'DEVOLVIDO'), 0) + ${bulkCheckedInUnitsSql})::int`;
const damagedUnitsSql = sql<number>`(coalesce((select count(*) from "logistics_allocations" "la" where "la"."event_id" = "events"."id" and "la"."status" = 'AVARIADO'), 0) + ${bulkDamagedUnitsSql})::int`;

const inFieldSql = sql`(exists (select 1 from "logistics_allocations" "la" where "la"."event_id" = "events"."id" and "la"."parent_allocation_id" is null and "la"."status" = 'RETIRADO') or exists (select 1 from "logistics_bulk_checkouts" "lbc" where "lbc"."event_id" = "events"."id" and "lbc"."checked_out_quantity" > "lbc"."checked_in_quantity" + "lbc"."damaged_or_missing_quantity"))`;

export type EventSummaryRow = {
  event: typeof events.$inferSelect;
  contractStatus: string | null;
  clientName: string | null;
  clientTradeName: string | null;
  clientLegalName: string | null;
  clientIsPf: boolean;
  clientIsPj: boolean;
  venueName: string;
  cityName: string;
  stateUf: string;
  demandedUnits: number;
  allocatedUnits: number;
  checkedOutUnits: number;
  returnedUnits: number;
  damagedUnits: number;
};

export function baseEventSummaryQuery() {
  return db
    .select({
      event: events,
      contractStatus: contracts.status,
      clientName: people.name,
      clientTradeName: people.tradeName,
      clientLegalName: people.legalName,
      clientIsPf: people.isPf,
      clientIsPj: people.isPj,
      venueName: venues.name,
      cityName: cities.name,
      stateUf: states.uf,
      demandedUnits: demandedUnitsSql,
      allocatedUnits: allocatedUnitsSql,
      checkedOutUnits: checkedOutUnitsSql,
      returnedUnits: returnedUnitsSql,
      damagedUnits: damagedUnitsSql,
    })
    .from(events)
    .innerJoin(people, eq(people.id, events.clientPersonId))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(cities, eq(cities.id, venues.addressCityId))
    .innerJoin(states, eq(states.id, venues.addressStateId))
    .leftJoin(
      contracts,
      and(
        eq(contracts.leadId, events.leadId),
        ne(contracts.status, 'CANCELADO'),
      ),
    );
}

export function toEventSummary(
  row: EventSummaryRow,
  teamSummary?: {
    hasTeam: boolean;
    coordinatorName: string | null;
    teamDaysCount: number;
    teamMembersCount: number;
  },
  technicalProjectCurrentVersion: LogisticsEventSummary['technicalProjectCurrentVersion'] = null,
  lifecycle: EventLifecycleFields = buildEventLifecycleFields({
    lifecycleStatus:
      row.event.status === 'CANCELADO'
        ? 'EVENT_CANCELED'
        : row.event.status === 'FINALIZADO'
          ? 'EVENT_COMPLETED'
          : 'AWAITING_EQUIPMENT_LIST',
    tags: {
      contractPending: row.contractStatus !== 'ASSINADO',
      teamPending: !(teamSummary?.hasTeam ?? false),
      equipmentRevision: false,
    },
  }),
): LogisticsEventSummary {
  return {
    id: row.event.id,
    eventNumber: row.event.eventNumber,
    eventCode: formatEventCode(row.event.eventNumber),
    name: row.event.name,
    status: row.event.status as LogisticsEventSummary['status'],
    equipmentStatus:
      row.event.equipmentStatus as LogisticsEventSummary['equipmentStatus'],
    fieldStatus: (row.event.fieldStatus ?? null) as FieldStatus | null,
    statusSummary: buildEventStatusSummary({
      equipmentStatus: row.event.equipmentStatus as EquipmentStatus,
      fieldStatus: (row.event.fieldStatus ?? null) as FieldStatus | null,
      hasTeam: teamSummary?.hasTeam ?? false,
      contractSigned: row.contractStatus === 'ASSINADO',
      hasLogisticsWindow: Boolean(
        row.event.logisticsDepartureAt && row.event.logisticsReturnAt,
      ),
    }),
    lifecycleStatus: lifecycle.lifecycleStatus,
    lifecycleLabel: lifecycle.lifecycleLabel,
    lifecycleTone: lifecycle.lifecycleTone,
    tags: lifecycle.tags,
    clientDisplayName: getPersonDisplayName({
      isPf: row.clientIsPf,
      isPj: row.clientIsPj,
      name: row.clientName,
      tradeName: row.clientTradeName,
      legalName: row.clientLegalName,
    }),
    venueName: row.venueName,
    venueCityUf: `${row.cityName}/${row.stateUf}`,
    isTravel: row.event.isTravel,
    eventStartAt: row.event.eventStartAt.toISOString(),
    eventEndAt: row.event.eventEndAt.toISOString(),
    logisticsDepartureAt:
      row.event.logisticsDepartureAt?.toISOString() ?? null,
    logisticsReturnAt: row.event.logisticsReturnAt?.toISOString() ?? null,
    logisticsListStatus:
      row.event.logisticsListStatus as LogisticsEventSummary['logisticsListStatus'],
    logisticsListSentAt: row.event.logisticsListSentAt?.toISOString() ?? null,
    logisticsListUpdatedAt:
      row.event.logisticsListUpdatedAt?.toISOString() ?? null,
    hasTeam: teamSummary?.hasTeam ?? false,
    coordinatorName: teamSummary?.coordinatorName ?? null,
    teamDaysCount: teamSummary?.teamDaysCount ?? 0,
    teamMembersCount: teamSummary?.teamMembersCount ?? 0,
    counts: {
      demandedUnits: Number(row.demandedUnits),
      allocatedUnits: Number(row.allocatedUnits),
      checkedOutUnits: Number(row.checkedOutUnits),
      returnedUnits: Number(row.returnedUnits),
      damagedUnits: Number(row.damagedUnits),
    },
    technicalProjectCurrentVersion,
  };
}

function progressCondition(
  progress: LogisticsEventListQuery['allocationProgress'],
): SQL | undefined {
  if (progress === 'ALL') return undefined;
  if (progress === 'UNPLANNED') {
    return sql`(${demandedUnitsSql} = 0 or ${allocatedUnitsSql} = 0)`;
  }
  if (progress === 'PARTIAL') {
    return sql`${allocatedUnitsSql} > 0 and ${allocatedUnitsSql} < ${demandedUnitsSql}`;
  }
  if (progress === 'COMPLETE') {
    return sql`${demandedUnitsSql} > 0 and ${allocatedUnitsSql} >= ${demandedUnitsSql} and not ${inFieldSql}`;
  }
  return inFieldSql;
}

export async function listLogisticsEvents(
  query: LogisticsEventListQuery,
): Promise<LogisticsEventListResponse> {
  const conditions: SQL[] = [eventLeadNotLostCondition];

  if (query.q) {
    const pattern = `%${query.q}%`;
    const searchConditions: SQL[] = [
      ilike(events.eventCode, pattern),
      eventCodeSearchSql(query.q, events.eventCode),
      ilike(events.name, pattern),
      ilike(people.name, pattern),
      ilike(people.tradeName, pattern),
      ilike(people.legalName, pattern),
      ilike(venues.name, pattern),
      ilike(cities.name, pattern),
    ];
    conditions.push(or(...searchConditions)!);
  }

  if (query.status !== 'ALL') {
    conditions.push(eq(events.status, query.status));
  }

  if (query.equipmentStatus !== 'ALL') {
    conditions.push(eq(events.equipmentStatus, query.equipmentStatus));
  }

  if (query.listStatus !== 'ALL') {
    conditions.push(eq(events.logisticsListStatus, query.listStatus));
  }

  if (query.logisticsWindow === 'PENDING') {
    conditions.push(
      sql`${events.logisticsDepartureAt} is null and ${events.logisticsReturnAt} is null`,
    );
  } else if (query.logisticsWindow === 'DEFINED') {
    conditions.push(
      sql`${events.logisticsDepartureAt} is not null and ${events.logisticsReturnAt} is not null`,
    );
  }

  if (query.dateFrom) {
    conditions.push(gte(events.eventStartAt, new Date(query.dateFrom)));
  }
  if (query.dateTo) {
    conditions.push(lte(events.eventEndAt, new Date(query.dateTo)));
  }

  const progress = progressCondition(query.allocationProgress);
  if (progress) conditions.push(progress);

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.pageSize;

  const [rows, totalRow] = await Promise.all([
    baseEventSummaryQuery()
      .where(where)
      .orderBy(
        codeExactOrderSql(query.q, events.eventCode, 'event'),
        asc(events.eventStartAt),
        asc(events.eventNumber),
      )
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ value: count() })
      .from(events)
      .innerJoin(people, eq(people.id, events.clientPersonId))
      .innerJoin(venues, eq(venues.id, events.venueId))
      .innerJoin(cities, eq(cities.id, venues.addressCityId))
      .innerJoin(states, eq(states.id, venues.addressStateId))
      .where(where),
  ]);

  const eventIds = rows.map((row) => (row as EventSummaryRow).event.id);
  const [teamSummaries, technicalProjectSummaries, lifecycleByEvent] =
    await Promise.all([
      getEventTeamLightSummaries(eventIds),
      getCurrentTechnicalProjectSummaries(eventIds),
      loadEventLifecycles(eventIds),
    ]);

  return {
    items: rows.map((row) => {
      const typedRow = row as EventSummaryRow;
      return toEventSummary(
        typedRow,
        teamSummaries.get(typedRow.event.id),
        technicalProjectSummaries.get(typedRow.event.id) ?? null,
        lifecycleByEvent.get(typedRow.event.id),
      );
    }),
    total: totalRow[0]?.value ?? 0,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function updateLogisticsEventTravelFlag(
  eventId: string,
  isTravel: boolean,
  actor: LogisticsActor,
  options: { syncVenue?: boolean } = {},
): Promise<Omit<EventTravelUpdateResponse, 'success'>> {
  return db.transaction(async (tx) => {
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1)
      .for('update');

    if (!event) {
      throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
    }

    assertEventLogisticsMutable(event);

    const eventChanged = event.isTravel !== isTravel;
    await tx
      .update(events)
      .set({ isTravel, updatedAt: new Date() })
      .where(eq(events.id, eventId));

    let venue: { id: string; name: string; isTravel: boolean } | null = null;
    if (event.venueId) {
      if (options.syncVenue) {
        const [updatedVenue] = await tx
          .update(venues)
          .set({ isTravel, updatedAt: new Date() })
          .where(eq(venues.id, event.venueId))
          .returning({
            id: venues.id,
            name: venues.name,
            isTravel: venues.isTravel,
          });
        venue = updatedVenue ?? null;
      } else {
        const [existingVenue] = await tx
          .select({
            id: venues.id,
            name: venues.name,
            isTravel: venues.isTravel,
          })
          .from(venues)
          .where(eq(venues.id, event.venueId))
          .limit(1);
        venue = existingVenue ?? null;
      }
    }

    if (eventChanged) {
      await tx.insert(eventActivities).values({
        eventId,
        kind: 'SYSTEM',
        title: 'Evento atualizado',
        body: options.syncVenue
          ? 'Campos alterados: viagem (evento e local sincronizados).'
          : 'Campos alterados: viagem.',
        createdBy: actor.userId,
      });
    }

    return {
      event: {
        id: eventId,
        name: event.name,
        isTravel,
      },
      venue,
    };
  });
}

export async function getLogisticsKpiSummary(): Promise<LogisticsKpiSummary> {
  const activeStatusCondition = sql`${events.status} not in ('FINALIZADO', 'CANCELADO')`;

  const [pendingWindow, draftLists, sentToWarehouse, inField, damaged, bulkDamaged] =
    await Promise.all([
      db
        .select({ value: count() })
        .from(events)
        .where(
          and(
            activeStatusCondition,
            eventLeadNotLostCondition,
            sql`${events.logisticsDepartureAt} is null and ${events.logisticsReturnAt} is null`,
          ),
        ),
      db
        .select({ value: count() })
        .from(events)
        .where(
          and(
            activeStatusCondition,
            eventLeadNotLostCondition,
            eq(events.logisticsListStatus, 'RASCUNHO'),
          ),
        ),
      db
        .select({ value: count() })
        .from(events)
        .where(
          and(
            activeStatusCondition,
            eventLeadNotLostCondition,
            eq(events.logisticsListStatus, 'ENVIADA'),
          ),
        ),
      db
        .select({ value: count() })
        .from(events)
        .where(and(inFieldSql, eventLeadNotLostCondition)),
      db
        .select({ value: count() })
        .from(logisticsAllocations)
        .where(
          and(
            eq(logisticsAllocations.status, 'AVARIADO'),
            gte(
              logisticsAllocations.checkedInAt,
              new Date(Date.now() - 30 * 24 * 60 * 60 * 1_000),
            ),
          ),
        ),
      db
        .select({ value: count() })
        .from(logisticsBulkCheckouts)
        .where(
          and(
            gt(logisticsBulkCheckouts.damagedOrMissingQuantity, 0),
            gte(
              logisticsBulkCheckouts.checkedInAt,
              new Date(Date.now() - 30 * 24 * 60 * 60 * 1_000),
            ),
          ),
        ),
    ]);

  return {
    pendingWindow: pendingWindow[0]?.value ?? 0,
    draftLists: draftLists[0]?.value ?? 0,
    sentToWarehouse: sentToWarehouse[0]?.value ?? 0,
    inField: inField[0]?.value ?? 0,
    recentDamages:
      (damaged[0]?.value ?? 0) + (bulkDamaged[0]?.value ?? 0),
  };
}

async function buildLogisticsEventDetail(
  eventId: string,
  canManage: boolean,
  requireSent = false,
): Promise<LogisticsEventDetailResponse> {
  const [summaryRow] = await baseEventSummaryQuery()
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1);

  if (!summaryRow) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  if (
    requireSent &&
    (summaryRow as EventSummaryRow).event.logisticsListStatus !== 'ENVIADA'
  ) {
    const [equipmentList] = await db
      .select({ id: eventEquipmentLists.id })
      .from(eventEquipmentLists)
      .where(eq(eventEquipmentLists.eventId, eventId))
      .limit(1);
    if (!equipmentList) {
      throw new HttpError(
        409,
        'LOGISTICS_LIST_NOT_SENT',
        'A lista de equipamentos ainda não foi enviada pela Logística ao Armazém.',
      );
    }
  }

  const itemCategory = alias(warehouseCategories, 'item_category');
  const caseCategory = alias(warehouseCategories, 'case_category');

  const demandRows = await db
    .select({
      demand: logisticsDemands,
      itemModelName: warehouseItemModels.name,
      itemModelThumbPath: warehouseItemModels.thumbPath,
      itemModelTrackByAsset: warehouseItemModels.trackByAsset,
      itemCategoryId: warehouseItemModels.categoryId,
      itemCategoryName: itemCategory.name,
      itemCategoryColor: itemCategory.color,
      caseModelName: warehouseCaseModels.name,
      caseModelType: warehouseCaseModels.caseType,
      caseModelThumbPath: warehouseCaseModels.thumbPath,
      caseCategoryId: warehouseCaseModels.categoryId,
      caseCategoryName: caseCategory.name,
      caseCategoryColor: caseCategory.color,
      bulkCheckout: logisticsBulkCheckouts,
      allocatedCount: sql<number>`(select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."parent_allocation_id" is null and "la"."status" <> 'CANCELADO')::int`,
      activeAllocationCount: sql<number>`(select count(*) from "logistics_allocations" "la" where "la"."demand_id" = "logistics_demands"."id" and "la"."parent_allocation_id" is null and "la"."status" in ('ALOCADO', 'RETIRADO'))::int`,
    })
    .from(logisticsDemands)
    .leftJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, logisticsDemands.itemModelId),
    )
    .leftJoin(
      itemCategory,
      eq(itemCategory.id, warehouseItemModels.categoryId),
    )
    .leftJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, logisticsDemands.caseModelId),
    )
    .leftJoin(
      caseCategory,
      eq(caseCategory.id, warehouseCaseModels.categoryId),
    )
    .leftJoin(
      logisticsBulkCheckouts,
      eq(logisticsBulkCheckouts.demandId, logisticsDemands.id),
    )
    .where(and(eq(logisticsDemands.eventId, eventId), gt(logisticsDemands.quantity, 0)))
    .orderBy(asc(logisticsDemands.createdAt), asc(logisticsDemands.id));

  const demands: LogisticsDemand[] = demandRows.map((row) => ({
    id: row.demand.id,
    eventId: row.demand.eventId,
    targetType: row.demand.targetType as LogisticsDemand['targetType'],
    itemModelId: row.demand.itemModelId,
    itemModelName: row.itemModelName,
    itemModelThumbPath: row.itemModelThumbPath,
    caseModelId: row.demand.caseModelId,
    caseModelName: row.caseModelName,
    caseModelThumbPath: row.caseModelThumbPath,
    caseType: (row.caseModelType as WarehouseCaseType | null) ?? null,
    categoryId: row.itemCategoryId ?? row.caseCategoryId ?? null,
    categoryName: row.itemCategoryName ?? row.caseCategoryName ?? null,
    categoryColor: row.itemCategoryColor ?? row.caseCategoryColor ?? null,
    trackByAsset:
      row.demand.targetType === 'ITEM_MODEL'
        ? Boolean(row.itemModelTrackByAsset)
        : true,
    bulkCheckout: row.bulkCheckout
      ? {
          checkedOutQuantity: row.bulkCheckout.checkedOutQuantity,
          checkedInQuantity: row.bulkCheckout.checkedInQuantity,
          damagedOrMissingQuantity:
            row.bulkCheckout.damagedOrMissingQuantity,
          checkedOutAt:
            row.bulkCheckout.checkedOutAt?.toISOString() ?? null,
          checkedInAt: row.bulkCheckout.checkedInAt?.toISOString() ?? null,
          notes: row.bulkCheckout.notes,
        }
      : null,
    quantity: row.demand.quantity,
    allocatedCount: Number(row.allocatedCount),
    activeAllocationCount: Number(row.activeAllocationCount),
    operationalStock: 0,
    reservedByOtherEvents: 0,
    availableForEvent: 0,
    shortage: 0,
    notes: row.demand.notes,
    sourceBundleId: row.demand.sourceBundleId,
    sourceBundleName: row.demand.sourceBundleName,
    bundleGroupId: row.demand.bundleGroupId,
    createdAt: row.demand.createdAt.toISOString(),
    updatedAt: row.demand.updatedAt.toISOString(),
  }));

  const allocationModelFallback = new Map<
    string,
    {
      modelId: string;
      modelName: string | null;
      categoryName: string | null;
      categoryColor: string | null;
      thumbPath: string | null;
    }
  >();
  for (const demand of demands) {
    const modelId = demand.itemModelId ?? demand.caseModelId;
    if (!modelId) continue;
    allocationModelFallback.set(demand.id, {
      modelId,
      modelName: demand.itemModelName ?? demand.caseModelName ?? null,
      categoryName: demand.categoryName ?? null,
      categoryColor: demand.categoryColor ?? null,
      thumbPath: demand.itemModelThumbPath ?? demand.caseModelThumbPath ?? null,
    });
  }

  const availabilityModels = demands
    .map((demand) => {
      const modelId = demand.itemModelId ?? demand.caseModelId;
      return modelId
        ? {
            targetType: demand.targetType,
            modelId,
            requestedQuantity: demand.quantity,
          }
        : null;
    })
    .filter(
      (
        model,
      ): model is {
        targetType: LogisticsDemand['targetType'];
        modelId: string;
        requestedQuantity: number;
      } => Boolean(model),
    );
  const availability = await loadModelAvailability(eventId, availabilityModels);
  for (const demand of demands) {
    const modelId = demand.itemModelId ?? demand.caseModelId;
    if (!modelId) continue;
    const avail = availability.get(`${demand.targetType}:${modelId}`);
    if (!avail) continue;
    demand.operationalStock = avail.operationalStock;
    demand.reservedByOtherEvents = avail.reservedByOtherEvents;
    demand.availableForEvent = avail.availableForEvent;
    demand.availableToAdd = avail.availableToAdd;
    demand.shortage = avail.shortage;
  }

  const allocationRows = await db
    .select()
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.eventId, eventId))
    .orderBy(asc(logisticsAllocations.createdAt), asc(logisticsAllocations.id));

  const missingDemandIds = [
    ...new Set(
      allocationRows
        .map((row) => row.demandId)
        .filter((id) => !allocationModelFallback.has(id)),
    ),
  ];
  if (missingDemandIds.length > 0) {
    const missingDemandRows = await db
      .select({
        demand: logisticsDemands,
        itemModelName: warehouseItemModels.name,
        itemModelThumbPath: warehouseItemModels.thumbPath,
        itemCategoryName: itemCategory.name,
        itemCategoryColor: itemCategory.color,
        caseModelName: warehouseCaseModels.name,
        caseModelThumbPath: warehouseCaseModels.thumbPath,
        caseCategoryName: caseCategory.name,
        caseCategoryColor: caseCategory.color,
      })
      .from(logisticsDemands)
      .leftJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, logisticsDemands.itemModelId),
      )
      .leftJoin(
        itemCategory,
        eq(itemCategory.id, warehouseItemModels.categoryId),
      )
      .leftJoin(
        warehouseCaseModels,
        eq(warehouseCaseModels.id, logisticsDemands.caseModelId),
      )
      .leftJoin(
        caseCategory,
        eq(caseCategory.id, warehouseCaseModels.categoryId),
      )
      .where(inArray(logisticsDemands.id, missingDemandIds));
    for (const row of missingDemandRows) {
      const modelId = row.demand.itemModelId ?? row.demand.caseModelId;
      if (!modelId) continue;
      allocationModelFallback.set(row.demand.id, {
        modelId,
        modelName: row.itemModelName ?? row.caseModelName ?? null,
        categoryName: row.itemCategoryName ?? row.caseCategoryName ?? null,
        categoryColor: row.itemCategoryColor ?? row.caseCategoryColor ?? null,
        thumbPath: row.itemModelThumbPath ?? row.caseModelThumbPath ?? null,
      });
    }
  }

  const assetIds = [
    ...new Set(
      allocationRows
        .map((row) => row.assetId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const caseIds = [
    ...new Set(
      allocationRows
        .map((row) => row.caseId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const userIds = [
    ...new Set(
      allocationRows
        .flatMap((row) => [row.checkedOutBy, row.checkedInBy])
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const assetRows =
    assetIds.length > 0
      ? await db
          .select({
            asset: warehouseAssets,
            model: warehouseItemModels,
            categoryName: warehouseCategories.name,
            categoryColor: warehouseCategories.color,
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
          .leftJoin(warehouses, eq(warehouses.id, warehouseAssets.warehouseId))
          .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
          .leftJoin(states, eq(states.id, warehouses.addressStateId))
          .where(inArray(warehouseAssets.id, assetIds))
      : [];

  const caseRows =
    caseIds.length > 0
      ? await db
          .select({
            caseRow: warehouseCases,
            model: warehouseCaseModels,
            categoryName: warehouseCategories.name,
            categoryColor: warehouseCategories.color,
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
          .leftJoin(states, eq(states.id, warehouses.addressStateId))
          .where(inArray(warehouseCases.id, caseIds))
      : [];

  const userRows =
    userIds.length > 0
      ? await db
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
          .where(inArray(users.id, userIds))
      : [];

  const assetById = new Map(assetRows.map((row) => [row.asset.id, row]));
  const caseById = new Map(caseRows.map((row) => [row.caseRow.id, row]));
  const userNameById = new Map(
    userRows.map((row) => [row.id, getPersonDisplayName(row)]),
  );

  const allocationById = new Map<string, LogisticsAllocation>();

  for (const row of allocationRows) {
    const assetInfo = row.assetId ? assetById.get(row.assetId) : undefined;
    const caseInfo = row.caseId ? caseById.get(row.caseId) : undefined;
    const demandModel = allocationModelFallback.get(row.demandId);
    const resolvedModelId =
      assetInfo?.model.id ??
      caseInfo?.model.id ??
      demandModel?.modelId ??
      row.assetId ??
      row.caseId;
    if (!resolvedModelId) continue;
    const base: LogisticsAllocationBase = {
      id: row.id,
      eventId: row.eventId,
      demandId: row.demandId,
      parentAllocationId: row.parentAllocationId,
      entityType: row.entityType as LogisticsAllocation['entityType'],
      assetId: row.assetId,
      caseId: row.caseId,
      entityCode:
        assetInfo?.asset.assetCode ?? caseInfo?.caseRow.caseCode ?? '—',
      caseNickname: caseInfo?.caseRow.nickname ?? null,
      modelId: resolvedModelId,
      modelName:
        assetInfo?.model.name ??
        caseInfo?.model.name ??
        demandModel?.modelName ??
        '—',
      categoryName:
        assetInfo?.categoryName ??
        caseInfo?.categoryName ??
        demandModel?.categoryName ??
        null,
      categoryColor:
        assetInfo?.categoryColor ??
        caseInfo?.categoryColor ??
        demandModel?.categoryColor ??
        null,
      thumbPath:
        assetInfo?.model.thumbPath ??
        caseInfo?.model.thumbPath ??
        demandModel?.thumbPath ??
        null,
      warehouseStatus:
        (assetInfo?.asset.status as LogisticsAllocation['warehouseStatus']) ??
        (caseInfo?.caseRow.status as LogisticsAllocation['warehouseStatus']) ??
        null,
      integrityStatus:
        (caseInfo?.caseRow
          .integrityStatus as LogisticsAllocation['integrityStatus']) ?? null,
      warehouse: warehouseReferenceFromRow(assetInfo ?? caseInfo),
      status: row.status as LogisticsAllocation['status'],
      checkedOutAt: row.checkedOutAt?.toISOString() ?? null,
      checkedOutBy: row.checkedOutBy
        ? {
            id: row.checkedOutBy,
            name: userNameById.get(row.checkedOutBy) ?? 'Usuário',
          }
        : null,
      checkedInAt: row.checkedInAt?.toISOString() ?? null,
      checkedInBy: row.checkedInBy
        ? {
            id: row.checkedInBy,
            name: userNameById.get(row.checkedInBy) ?? 'Usuário',
          }
        : null,
      damageNotes: row.damageNotes,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
    };

    allocationById.set(row.id, {
      ...base,
      children: [],
    });
  }

  const roots: LogisticsAllocation[] = [];
  for (const allocation of allocationById.values()) {
    if (allocation.parentAllocationId) {
      allocationById
        .get(allocation.parentAllocationId)
        ?.children.push({
          id: allocation.id,
          eventId: allocation.eventId,
          demandId: allocation.demandId,
          parentAllocationId: allocation.parentAllocationId,
          entityType: allocation.entityType,
          assetId: allocation.assetId,
          caseId: allocation.caseId,
          entityCode: allocation.entityCode,
          caseNickname: allocation.caseNickname,
          modelId: allocation.modelId,
          modelName: allocation.modelName,
          categoryName: allocation.categoryName,
          categoryColor: allocation.categoryColor,
          thumbPath: allocation.thumbPath,
          warehouseStatus: allocation.warehouseStatus,
          integrityStatus: allocation.integrityStatus,
          warehouse: allocation.warehouse,
          status: allocation.status,
          checkedOutAt: allocation.checkedOutAt,
          checkedOutBy: allocation.checkedOutBy,
          checkedInAt: allocation.checkedInAt,
          checkedInBy: allocation.checkedInBy,
          damageNotes: allocation.damageNotes,
          notes: allocation.notes,
          createdAt: allocation.createdAt,
        });
    } else {
      roots.push(allocation);
    }
  }

  const [teamSummaries, technicalProjectSummaries, lifecycle] =
    await Promise.all([
      getEventTeamLightSummaries([eventId]),
      getCurrentTechnicalProjectSummaries([eventId]),
      getEventLifecycle(eventId),
    ]);
  const eventSummary = toEventSummary(
    summaryRow as EventSummaryRow,
    teamSummaries.get(eventId),
    technicalProjectSummaries.get(eventId) ?? null,
    lifecycle,
  );

  return {
    event: eventSummary,
    demands,
    allocations: roots,
    canManage,
    listRevisedAfterSend: Boolean(
      eventSummary.logisticsListSentAt &&
        eventSummary.logisticsListUpdatedAt &&
        new Date(eventSummary.logisticsListUpdatedAt).getTime() >
          new Date(eventSummary.logisticsListSentAt).getTime(),
    ),
  };
}

export async function getLogisticsEventDetail(
  eventId: string,
  actor: LogisticsActor,
): Promise<LogisticsEventDetailResponse> {
  return buildLogisticsEventDetail(
    eventId,
    canManageLogistics(actor),
  );
}

export async function getWarehouseDispatchEventDetail(
  eventId: string,
  canManage: boolean,
): Promise<LogisticsEventDetailResponse> {
  return buildLogisticsEventDetail(eventId, canManage, true);
}
