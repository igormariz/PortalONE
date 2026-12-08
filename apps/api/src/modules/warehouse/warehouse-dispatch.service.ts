import type {
  LogisticsEventSummary,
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
  gte,
  ilike,
  lte,
  or,
  type SQL,
} from 'drizzle-orm';
import { cities, events, people, venues } from '../../db/schema/index.js';
import {
  baseEventSummaryQuery,
  getWarehouseDispatchEventDetail as loadDispatchDetail,
  toEventSummary,
  type EventSummaryRow,
} from '../logistics/logistics-events.service.js';

function parseEventNumberFromSearch(value: string): number | null {
  const digits = value.replace(/\D/g, '');
  if (!digits) return null;
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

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
): WarehouseDispatchEventSummary {
  return {
    eventId: summary.id,
    eventCode: summary.eventCode,
    eventName: summary.name,
    clientDisplayName: summary.clientDisplayName,
    venueName: summary.venueName,
    venueCityUf: summary.venueCityUf,
    eventStatus: summary.status,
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

export async function listWarehouseDispatchEvents(
  query: WarehouseDispatchEventListQuery,
): Promise<WarehouseDispatchEventListResponse> {
  const conditions: SQL[] = [eq(events.logisticsListStatus, 'ENVIADA')];

  if (query.q) {
    const pattern = `%${query.q}%`;
    const eventNumber = parseEventNumberFromSearch(query.q);
    const searchConditions: SQL[] = [
      ilike(events.name, pattern),
      ilike(people.name, pattern),
      ilike(people.tradeName, pattern),
      ilike(people.legalName, pattern),
      ilike(venues.name, pattern),
      ilike(cities.name, pattern),
    ];
    if (eventNumber) searchConditions.push(eq(events.eventNumber, eventNumber));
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
    .orderBy(asc(events.eventStartAt), asc(events.eventNumber));

  const summaries = rows.map((row) =>
    toWarehouseDispatchSummary(toEventSummary(row as EventSummaryRow)),
  );

  const kpis = emptyKpis();
  for (const item of summaries) {
    if (item.dispatchStatus === 'AGUARDANDO_SEPARACAO') {
      kpis.awaitingSeparation += 1;
    } else if (item.dispatchStatus === 'PRONTO_SAIDA') {
      kpis.readyForCheckout += 1;
    } else if (item.dispatchStatus === 'EM_CAMPO') {
      kpis.inField += 1;
    } else if (item.dispatchStatus === 'COM_AVARIA') {
      kpis.withDamage += 1;
    }
  }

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

export async function getWarehouseDispatchEventDetail(
  eventId: string,
  canManage: boolean,
): Promise<WarehouseDispatchEventDetailResponse> {
  const detail = await loadDispatchDetail(eventId, canManage);
  return {
    event: toWarehouseDispatchSummary(detail.event),
    demands: detail.demands,
    allocations: detail.allocations,
    canManage: detail.canManage,
    listRevisedAfterSend: detail.listRevisedAfterSend,
  };
}
