import type {
  LogisticsEventSummary,
  WarehouseDashboardKpi,
  WarehouseDispatchEventDetailResponse,
  WarehouseDispatchEventListQuery,
  WarehouseDispatchEventListResponse,
  WarehouseDispatchEventSummary,
  WarehouseDispatchKpi,
  WarehouseDispatchStatus,
} from '@portalone/shared';
import {
  and,
  asc,
  eq,
  exists,
  gte,
  ilike,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  cities,
  eventEquipmentLists,
  events,
  people,
  venues,
} from '../../db/schema/index.js';
import {
  codeExactOrderSql,
  eventCodeSearchSql,
} from '../../lib/code-search.js';
import {
  baseEventSummaryQuery,
  getWarehouseDispatchEventDetail as loadDispatchDetail,
  toEventSummary,
  type EventSummaryRow,
} from '../logistics/logistics-events.service.js';
import {
  getWarehouseEventEquipmentLists,
  loadEquipmentListLockStates,
} from '../logistics/event-equipment-lists.service.js';
import { getEventTeamLightSummaries } from '../logistics/event-team.service.js';
import { getWarehouseSummary } from './warehouse-summary.service.js';
import { loadEventLifecycles } from '../events/event-lifecycle.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';

export function resolveDispatchStatus(
  summary: LogisticsEventSummary,
): WarehouseDispatchStatus {
  const { counts } = summary;

  if (counts.damagedUnits > 0) return 'COM_AVARIA';
  if (counts.checkedOutUnits > 0) return 'EM_CAMPO';
  if (
    counts.allocatedUnits > 0 &&
    counts.returnedUnits + counts.damagedUnits >= counts.allocatedUnits
  ) {
    return 'DEVOLVIDO';
  }
  if (
    counts.demandedUnits > 0 &&
    counts.allocatedUnits >= counts.demandedUnits
  ) {
    return 'PRONTO_SAIDA';
  }
  if (counts.allocatedUnits > 0) return 'EM_SEPARACAO';
  return 'AGUARDANDO_SEPARACAO';
}

export function toWarehouseDispatchSummary(
  summary: LogisticsEventSummary,
  lockState?: {
    isLockedForLogisticsEdit: boolean;
    editingListNumber: number | null;
  },
): WarehouseDispatchEventSummary {
  return {
    eventId: summary.id,
    eventCode: summary.eventCode,
    eventName: summary.name,
    clientDisplayName: summary.clientDisplayName,
    venueName: summary.venueName,
    venueCityUf: summary.venueCityUf,
    eventStatus: summary.status,
    equipmentStatus: summary.equipmentStatus,
    fieldStatus: summary.fieldStatus,
    statusSummary: summary.statusSummary,
    lifecycleStatus: summary.lifecycleStatus,
    lifecycleLabel: summary.lifecycleLabel,
    lifecycleTone: summary.lifecycleTone,
    tags: summary.tags,
    eventStartAt: summary.eventStartAt,
    eventEndAt: summary.eventEndAt,
    logisticsDepartureAt: summary.logisticsDepartureAt,
    logisticsReturnAt: summary.logisticsReturnAt,
    logisticsListSentAt: summary.logisticsListSentAt,
    logisticsListUpdatedAt: summary.logisticsListUpdatedAt,
    demandedUnits: summary.counts.demandedUnits,
    allocatedUnits: summary.counts.allocatedUnits,
    checkedOutUnits: summary.counts.checkedOutUnits,
    returnedUnits: summary.counts.returnedUnits,
    damagedUnits: summary.counts.damagedUnits,
    dispatchStatus: resolveDispatchStatus(summary),
    isLockedForLogisticsEdit: lockState?.isLockedForLogisticsEdit ?? false,
    editingListNumber: lockState?.editingListNumber ?? null,
  };
}

function emptyKpis(): WarehouseDispatchKpi {
  return {
    awaitingSeparation: 0,
    readyForCheckout: 0,
    inField: 0,
    withDamage: 0,
  };
}

/**
 * Fonte de verdade única da fila de expedição do Armazém: eventos com lista
 * legada enviada (`ENVIADA`) ou com qualquer lista versionada registrada.
 */
function dispatchVisibilityCondition(): SQL {
  return and(
    eventLeadNotLostCondition,
    or(
      eq(events.logisticsListStatus, 'ENVIADA'),
      exists(
        db
          .select({ one: sql`1` })
          .from(eventEquipmentLists)
          .where(eq(eventEquipmentLists.eventId, events.id)),
      ),
    )!,
  )!;
}

function accumulateDispatchKpis(
  target: WarehouseDispatchKpi,
  summaries: WarehouseDispatchEventSummary[],
): WarehouseDispatchKpi {
  for (const item of summaries) {
    if (item.dispatchStatus === 'AGUARDANDO_SEPARACAO') {
      target.awaitingSeparation += 1;
    } else if (item.dispatchStatus === 'PRONTO_SAIDA') {
      target.readyForCheckout += 1;
    } else if (item.dispatchStatus === 'EM_CAMPO') {
      target.inField += 1;
    } else if (item.dispatchStatus === 'COM_AVARIA') {
      target.withDamage += 1;
    }
  }
  return target;
}

export async function listWarehouseDispatchEvents(
  query: WarehouseDispatchEventListQuery,
): Promise<WarehouseDispatchEventListResponse> {
  const conditions: SQL[] = [dispatchVisibilityCondition()];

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

  if (query.eventStatus !== 'ALL') {
    conditions.push(eq(events.status, query.eventStatus));
  }
  if (query.dateFrom) {
    conditions.push(gte(events.eventStartAt, new Date(query.dateFrom)));
  }
  if (query.dateTo) {
    conditions.push(lte(events.eventEndAt, new Date(query.dateTo)));
  }

  const rows = await baseEventSummaryQuery()
    .where(and(...conditions))
    .orderBy(
      codeExactOrderSql(query.q, events.eventCode, 'event'),
      asc(events.eventStartAt),
      asc(events.eventNumber),
    );

  const eventIds = rows.map((row) => (row as EventSummaryRow).event.id);
  const [teamSummaries, lockStates, lifecycleByEvent] = await Promise.all([
    getEventTeamLightSummaries(eventIds),
    loadEquipmentListLockStates(eventIds),
    loadEventLifecycles(eventIds),
  ]);

  const summaries = rows.map((row) => {
    const typedRow = row as EventSummaryRow;
    return toWarehouseDispatchSummary(
      toEventSummary(
        typedRow,
        teamSummaries.get(typedRow.event.id),
        null,
        lifecycleByEvent.get(typedRow.event.id),
      ),
      lockStates.get(typedRow.event.id),
    );
  });

  const kpis = accumulateDispatchKpis(emptyKpis(), summaries);

  const filtered =
    query.dispatchStatus === 'ALL'
      ? summaries
      : summaries.filter(
          (item) => item.dispatchStatus === query.dispatchStatus,
        );

  const offset = (query.page - 1) * query.pageSize;

  return {
    items: filtered.slice(offset, offset + query.pageSize),
    total: filtered.length,
    page: query.page,
    pageSize: query.pageSize,
    kpis,
  };
}

export async function getWarehouseDashboardKpis(): Promise<WarehouseDashboardKpi> {
  const [rows, summary] = await Promise.all([
    baseEventSummaryQuery().where(dispatchVisibilityCondition()),
    getWarehouseSummary(),
  ]);
  const lifecycleByEvent = await loadEventLifecycles(
    rows.map((row) => (row as EventSummaryRow).event.id),
  );
  const summaries = rows.map((row) => {
    const typedRow = row as EventSummaryRow;
    return toWarehouseDispatchSummary(
      toEventSummary(
        typedRow,
        undefined,
        null,
        lifecycleByEvent.get(typedRow.event.id),
      ),
    );
  });
  const kpis = accumulateDispatchKpis(emptyKpis(), summaries);
  const maintenanceOrDamagedCount =
    summary.assets.maintenance +
    summary.assets.damaged +
    summary.cases.maintenance +
    summary.cases.damaged;
  return {
    awaitingSeparation: kpis.awaitingSeparation,
    readyForDispatch: kpis.readyForCheckout,
    eventsInField: kpis.inField,
    withDamage: kpis.withDamage,
    activeEquipmentCount: summary.assets.available,
    totalEquipmentCount: summary.assets.total,
    completeCasesCount: summary.cases.complete,
    totalPhysicalCasesCount: summary.cases.total,
    incompleteCasesCount: summary.cases.incomplete,
    maintenanceOrDamagedCount,
    damagedEquipmentCount: summary.assets.damaged,
    damagedCasesCount: summary.cases.damaged,
  };
}

export async function getWarehouseDispatchEventDetail(
  eventId: string,
  canManage: boolean,
): Promise<WarehouseDispatchEventDetailResponse> {
  const [detail, listsData] = await Promise.all([
    loadDispatchDetail(eventId, canManage),
    getWarehouseEventEquipmentLists(eventId),
  ]);
  const editingList =
    listsData.lists.find((list) => list.status === 'EDITING') ?? null;
  const lockState = {
    isLockedForLogisticsEdit: Boolean(editingList),
    editingListNumber: editingList?.listNumber ?? null,
  };
  return {
    event: toWarehouseDispatchSummary(detail.event, lockState),
    demands: detail.demands,
    allocations: detail.allocations,
    equipmentLists: listsData.lists,
    pendingDelta: listsData.pendingDelta,
    isLockedForLogisticsEdit: lockState.isLockedForLogisticsEdit,
    editingListNumber: lockState.editingListNumber,
    canManage: detail.canManage,
    listRevisedAfterSend: detail.listRevisedAfterSend,
  };
}
