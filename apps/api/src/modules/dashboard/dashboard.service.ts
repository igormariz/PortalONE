import type {
  CrmDashboardEventLineItem,
  CrmDashboardEventTypeItem,
  CrmDashboardFunnelItem,
  CrmDashboardKpis,
  CrmDashboardLeadRow,
  CrmDashboardLossReasonItem,
  CrmDashboardPriorityLead,
  CrmDashboardProducerItem,
  CrmDashboardQuery,
  CrmDashboardResponse,
  CrmDashboardSourceItem,
  CrmDashboardTimelineItem,
  DashboardOverviewResponse,
  DashboardReference,
} from '@portalone/shared';
import { formatLeadCode, getPersonDisplayName } from '@portalone/shared';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  contracts,
  crmEventLines,
  crmEventTypes,
  crmLeadActivities,
  crmLeadCollaborators,
  crmLeadDocuments,
  crmLeadEventLines,
  crmLeadSources,
  crmLeads,
  crmLossReasons,
  crmStages,
  people,
  users,
} from '../../db/schema/index.js';
import {
  hasCrmViewAll,
  leadCollaboratorCondition,
  leadOwnerCondition,
  leadVisibilityCondition,
  type CrmActor,
} from '../crm/crm-access.service.js';
import { getWarehouseDashboardKpis } from '../warehouse/warehouse-dispatch.service.js';

export const DASHBOARD_CRM_PERMISSIONS = [
  'crm:read',
  'crm:manage',
  'crm:view_all',
] as const;

export const DASHBOARD_WAREHOUSE_PERMISSIONS = [
  'equipment:read',
  'equipment:manage',
] as const;

export function hasAnyDashboardPermission(
  permissions: string[],
  required: readonly string[],
): boolean {
  return required.some((code) => permissions.includes(code));
}

const DAY_MS = 86_400_000;
const DUE_SOON_MS = 3 * DAY_MS;

type DashboardLead = {
  id: string;
  leadNumber: number;
  leadCode: string;
  eventName: string;
  clientDisplayName: string;
  isTempClient: boolean;
  stageId: string;
  stageName: string;
  stageSlug: string;
  stageKind: string;
  stageColor: string;
  stageSortOrder: number;
  stageIsActive: boolean;
  ownerUserId: string | null;
  ownerName: string | null;
  sourceId: string | null;
  sourceName: string | null;
  eventTypeId: string | null;
  eventTypeName: string | null;
  lossReasonId: string | null;
  lossReasonName: string | null;
  valueCents: number;
  expectedEventAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  wonAt: Date | null;
  lostAt: Date | null;
  collaboratorsCount: number;
  eventLines: Array<{ id: string; name: string }>;
  openTasks: OpenTask[];
  nextTask: OpenTask | null;
  taskStatus: 'OVERDUE' | 'DUE_SOON' | 'ON_TRACK' | 'NONE';
  openTasksCount: number;
  overdueTasksCount: number;
  activeContractStatus: string | null;
  daysInStage: number;
};

type OpenTask = {
  id: string;
  leadId: string;
  title: string;
  dueAt: Date;
};

type PeriodResolution = {
  start: Date | null;
  end: Date;
  bucketMode: 'day' | 'month';
  metaStart: Date;
  metaEnd: Date;
};

type GroupSummary = {
  totalLeads: number;
  activeLeads: number;
  wonLeads: number;
  lostLeads: number;
  conversionRatePct: number;
  pipelineCents: number;
  wonRevenueCents: number;
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function percentage(numerator: number, denominator: number): number {
  if (denominator === 0) return 0;
  return round1((numerator / denominator) * 100);
}

function nullablePercentage(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return round1((numerator / denominator) * 100);
}

function startOfUtcDay(value: Date): Date {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  );
}

function endOfUtcDay(value: Date): Date {
  return new Date(
    Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
      23,
      59,
      59,
      999,
    ),
  );
}

function startOfUtcMonth(value: Date): Date {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), 1));
}

function endOfUtcMonth(value: Date): Date {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0, 23, 59, 59, 999),
  );
}

function addUtcDays(value: Date, days: number): Date {
  return new Date(value.getTime() + days * DAY_MS);
}

function addUtcMonths(value: Date, months: number): Date {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + months, 1),
  );
}

function dateKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function monthKey(value: Date): string {
  return value.toISOString().slice(0, 7);
}

function parseUtcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function isOpenStage(stageKind: string): boolean {
  return stageKind === 'TRIAGE' || stageKind === 'NORMAL' || stageKind === 'CLOSING';
}

function wonDate(lead: DashboardLead): Date | null {
  if (lead.stageKind !== 'WON') return null;
  return lead.wonAt ?? lead.updatedAt;
}

function lostDate(lead: DashboardLead): Date | null {
  if (lead.stageKind !== 'LOST') return null;
  return lead.lostAt ?? lead.updatedAt;
}

function resolvePeriod(
  query: CrmDashboardQuery,
  visibleLeads: DashboardLead[],
  now: Date,
): PeriodResolution {
  const todayEnd = endOfUtcDay(now);
  const todayStart = startOfUtcDay(now);
  const earliestCreatedAt = visibleLeads.reduce<Date | null>(
    (earliest, lead) =>
      !earliest || lead.createdAt < earliest ? lead.createdAt : earliest,
    null,
  );

  if (query.period === 'ALL') {
    const metaStart = startOfUtcDay(earliestCreatedAt ?? todayStart);
    return {
      start: null,
      end: todayEnd,
      bucketMode: 'month',
      metaStart,
      metaEnd: todayEnd,
    };
  }

  if (query.period === 'CUSTOM') {
    const end = query.dateTo ? endOfUtcDay(parseUtcDate(query.dateTo)) : todayEnd;
    const fallbackStart = startOfUtcDay(addUtcDays(end, -29));
    const start = query.dateFrom
      ? startOfUtcDay(parseUtcDate(query.dateFrom))
      : fallbackStart;
    const safeStart = start > end ? startOfUtcDay(end) : start;
    const rangeDays = Math.max(1, Math.round((end.getTime() - safeStart.getTime()) / DAY_MS));
    return {
      start: safeStart,
      end,
      bucketMode: rangeDays <= 31 ? 'day' : 'month',
      metaStart: safeStart,
      metaEnd: end,
    };
  }

  let start: Date;
  let bucketMode: 'day' | 'month' = 'day';

  switch (query.period) {
    case '7D':
      start = startOfUtcDay(addUtcDays(now, -6));
      break;
    case '90D':
      start = startOfUtcDay(addUtcDays(now, -89));
      bucketMode = 'month';
      break;
    case 'THIS_MONTH':
      start = startOfUtcMonth(now);
      break;
    case 'THIS_YEAR':
      start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      bucketMode = 'month';
      break;
    case '30D':
    default:
      start = startOfUtcDay(addUtcDays(now, -29));
      break;
  }

  return {
    start,
    end: todayEnd,
    bucketMode,
    metaStart: start,
    metaEnd: todayEnd,
  };
}

function buildTimeline(
  leads: DashboardLead[],
  period: PeriodResolution,
): CrmDashboardTimelineItem[] {
  const timelineStart = period.start ?? period.metaStart;
  const buckets: Array<{
    start: Date;
    end: Date;
    bucket: string;
    label: string;
  }> = [];

  if (period.bucketMode === 'day') {
    let cursor = startOfUtcDay(timelineStart);
    const limit = endOfUtcDay(period.end);
    while (cursor <= limit && buckets.length < 400) {
      const start = cursor;
      const end = endOfUtcDay(cursor);
      buckets.push({
        start,
        end,
        bucket: dateKey(start),
        label: `${String(start.getUTCDate()).padStart(2, '0')}/${String(
          start.getUTCMonth() + 1,
        ).padStart(2, '0')}`,
      });
      cursor = addUtcDays(cursor, 1);
    }
  } else {
    let cursor = startOfUtcMonth(timelineStart);
    const limit = endOfUtcMonth(period.end);
    while (cursor <= limit && buckets.length < 120) {
      const start = cursor;
      const end = endOfUtcMonth(cursor);
      buckets.push({
        start,
        end,
        bucket: monthKey(start),
        label: `${String(start.getUTCMonth() + 1).padStart(2, '0')}/${String(
          start.getUTCFullYear(),
        )}`,
      });
      cursor = addUtcMonths(cursor, 1);
    }
  }

  const indexByBucket = new Map(buckets.map((bucket, index) => [bucket.bucket, index]));
  const series = buckets.map((bucket) => ({
    bucket: bucket.bucket,
    label: bucket.label,
    createdCount: 0,
    wonCount: 0,
    lostCount: 0,
    wonRevenueCents: 0,
  }));

  function add(
    date: Date | null,
    field: 'createdCount' | 'wonCount' | 'lostCount' | 'wonRevenueCents',
    value = 1,
  ) {
    if (!date) return;
    if (date < timelineStart || date > period.end) return;
    const key =
      period.bucketMode === 'day' ? dateKey(date) : monthKey(date);
    const index = indexByBucket.get(key);
    if (index === undefined) return;
    const target = series[index];
    if (!target) return;
    target[field] += value;
  }

  for (const lead of leads) {
    add(lead.createdAt, 'createdCount');
    const won = wonDate(lead);
    if (won) {
      add(won, 'wonCount');
      add(won, 'wonRevenueCents', lead.valueCents);
    }
    add(lostDate(lead), 'lostCount');
  }

  return series;
}

function summarize(leads: DashboardLead[]): GroupSummary {
  const active = leads.filter((lead) => isOpenStage(lead.stageKind));
  const won = leads.filter((lead) => lead.stageKind === 'WON');
  const lost = leads.filter((lead) => lead.stageKind === 'LOST');

  return {
    totalLeads: leads.length,
    activeLeads: active.length,
    wonLeads: won.length,
    lostLeads: lost.length,
    conversionRatePct: percentage(won.length, won.length + lost.length),
    pipelineCents: active.reduce((sum, lead) => sum + lead.valueCents, 0),
    wonRevenueCents: won.reduce((sum, lead) => sum + lead.valueCents, 0),
  };
}

function groupBy<T>(
  items: T[],
  key: (item: T) => string | null,
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const groupKey = key(item);
    if (!groupKey) continue;
    const list = groups.get(groupKey) ?? [];
    list.push(item);
    groups.set(groupKey, list);
  }
  return groups;
}

function inRange(date: Date | null, start: Date | null, end: Date): boolean {
  if (!date) return false;
  if (start && date < start) return false;
  return date <= end;
}

function taskStatusFor(nextTask: OpenTask | null, now: Date): DashboardLead['taskStatus'] {
  if (!nextTask) return 'NONE';
  if (nextTask.dueAt.getTime() < now.getTime()) return 'OVERDUE';
  if (nextTask.dueAt.getTime() <= now.getTime() + DUE_SOON_MS) return 'DUE_SOON';
  return 'ON_TRACK';
}

export async function getDashboardOverview(
  query: CrmDashboardQuery,
  authenticatedUser: { userId: string; permissions: string[] },
): Promise<DashboardOverviewResponse> {
  const canReadCrm = hasAnyDashboardPermission(
    authenticatedUser.permissions,
    DASHBOARD_CRM_PERMISSIONS,
  );
  const canReadWarehouse = hasAnyDashboardPermission(
    authenticatedUser.permissions,
    DASHBOARD_WAREHOUSE_PERMISSIONS,
  );

  // Deny by default: unpermitted blocks are never queried and return `null`.
  const [crm, warehouse] = await Promise.all([
    canReadCrm
      ? getCrmDashboard(query, authenticatedUser)
      : Promise.resolve(null),
    canReadWarehouse ? getWarehouseDashboardKpis() : Promise.resolve(null),
  ]);

  return {
    crm: canReadCrm ? crm : null,
    warehouse: canReadWarehouse ? warehouse : null,
  };
}

export async function getCrmDashboard(
  query: CrmDashboardQuery,
  authenticatedUser: { userId: string; permissions: string[] },
): Promise<CrmDashboardResponse> {
  const now = new Date();
  const actor: CrmActor = {
    userId: authenticatedUser.userId,
    permissions: authenticatedUser.permissions,
  };
  const canViewAll = hasCrmViewAll(actor);
  const conditions: SQL[] = [];

  if (query.scope === 'MINE') {
    conditions.push(leadOwnerCondition(actor));
  } else if (query.scope === 'COLLAB') {
    conditions.push(leadCollaboratorCondition(actor));
  } else if (!canViewAll) {
    const visibility = leadVisibilityCondition(actor);
    if (visibility) conditions.push(visibility);
  }

  if (canViewAll && query.ownerUserId) {
    conditions.push(eq(crmLeads.ownerUserId, query.ownerUserId));
  }

  if (query.sourceId) {
    conditions.push(eq(crmLeads.leadSourceId, query.sourceId));
  }
  if (query.eventTypeId) {
    conditions.push(eq(crmLeads.eventTypeId, query.eventTypeId));
  }
  if (query.eventLineId) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(crmLeadEventLines)
          .where(
            and(
              eq(crmLeadEventLines.leadId, crmLeads.id),
              eq(crmLeadEventLines.eventLineId, query.eventLineId),
            ),
          ),
      ),
    );
  }

  const clientPerson = alias(people, 'dashboard_client');
  const ownerUser = alias(users, 'dashboard_owner_user');
  const ownerPerson = alias(people, 'dashboard_owner_person');
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [leadRows, stageRows, sourceRows, eventTypeRows, eventLineRows, producerRows] =
    await Promise.all([
      db
        .select({
          id: crmLeads.id,
          leadNumber: crmLeads.leadNumber,
          eventName: crmLeads.eventName,
          stageId: crmLeads.stageId,
          ownerUserId: crmLeads.ownerUserId,
          sourceId: crmLeads.leadSourceId,
          eventTypeId: crmLeads.eventTypeId,
          lossReasonId: crmLeads.lossReasonId,
          clientPersonId: crmLeads.clientPersonId,
          tempClientName: crmLeads.tempClientName,
          clientPendingViaAgency: crmLeads.clientPendingViaAgency,
          clientBudgetCents: crmLeads.clientBudgetCents,
          estimatedValueCents: crmLeads.estimatedValueCents,
          expectedEventAt: crmLeads.expectedEventAt,
          wonAt: crmLeads.wonAt,
          lostAt: crmLeads.lostAt,
          createdAt: crmLeads.createdAt,
          updatedAt: crmLeads.updatedAt,
          stageName: crmStages.name,
          stageSlug: crmStages.slug,
          stageKind: crmStages.stageKind,
          stageColor: crmStages.color,
          stageSortOrder: crmStages.sortOrder,
          stageIsActive: crmStages.isActive,
          clientName: clientPerson.name,
          clientTradeName: clientPerson.tradeName,
          clientLegalName: clientPerson.legalName,
          clientIsPf: clientPerson.isPf,
          clientIsPj: clientPerson.isPj,
          ownerName: ownerPerson.name,
          ownerTradeName: ownerPerson.tradeName,
          ownerLegalName: ownerPerson.legalName,
          ownerIsPf: ownerPerson.isPf,
          ownerIsPj: ownerPerson.isPj,
          sourceName: crmLeadSources.name,
          eventTypeName: crmEventTypes.name,
          lossReasonName: crmLossReasons.name,
        })
        .from(crmLeads)
        .innerJoin(crmStages, eq(crmStages.id, crmLeads.stageId))
        .leftJoin(clientPerson, eq(clientPerson.id, crmLeads.clientPersonId))
        .leftJoin(ownerUser, eq(ownerUser.id, crmLeads.ownerUserId))
        .leftJoin(ownerPerson, eq(ownerPerson.id, ownerUser.personId))
        .leftJoin(crmLeadSources, eq(crmLeadSources.id, crmLeads.leadSourceId))
        .leftJoin(crmEventTypes, eq(crmEventTypes.id, crmLeads.eventTypeId))
        .leftJoin(crmLossReasons, eq(crmLossReasons.id, crmLeads.lossReasonId))
        .where(where)
        .orderBy(desc(crmLeads.updatedAt)),
      db
        .select({
          id: crmStages.id,
          name: crmStages.name,
          slug: crmStages.slug,
          stageKind: crmStages.stageKind,
          color: crmStages.color,
          sortOrder: crmStages.sortOrder,
          isActive: crmStages.isActive,
        })
        .from(crmStages)
        .where(eq(crmStages.isActive, true))
        .orderBy(asc(crmStages.sortOrder), asc(crmStages.name)),
      db
        .select({ id: crmLeadSources.id, name: crmLeadSources.name })
        .from(crmLeadSources)
        .where(eq(crmLeadSources.isActive, true))
        .orderBy(asc(crmLeadSources.sortOrder), asc(crmLeadSources.name)),
      db
        .select({ id: crmEventTypes.id, name: crmEventTypes.name })
        .from(crmEventTypes)
        .where(eq(crmEventTypes.isActive, true))
        .orderBy(asc(crmEventTypes.sortOrder), asc(crmEventTypes.name)),
      db
        .select({ id: crmEventLines.id, name: crmEventLines.name })
        .from(crmEventLines)
        .where(eq(crmEventLines.isActive, true))
        .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name)),
      canViewAll
        ? db
            .select({
              id: users.id,
              email: users.email,
              name: people.name,
              tradeName: people.tradeName,
              legalName: people.legalName,
              isPf: people.isPf,
              isPj: people.isPj,
            })
            .from(users)
            .innerJoin(people, eq(people.id, users.personId))
            .where(eq(users.isActive, true))
            .orderBy(asc(people.name), asc(people.tradeName))
        : Promise.resolve([]),
    ]);

  const leadIds = leadRows.map((row) => row.id);
  const [approvedBudgets, openTaskRows, collaboratorRows, contractRows, eventLineLinks] =
    leadIds.length === 0
      ? [[], [], [], [], []]
      : await Promise.all([
          db
            .select({
              leadId: crmLeadDocuments.leadId,
              amountCents: crmLeadDocuments.amountCents,
            })
            .from(crmLeadDocuments)
            .where(
              and(
                inArray(crmLeadDocuments.leadId, leadIds),
                eq(crmLeadDocuments.kind, 'BUDGET'),
                eq(crmLeadDocuments.isApproved, true),
              ),
            ),
          db
            .select({
              id: crmLeadActivities.id,
              leadId: crmLeadActivities.leadId,
              title: crmLeadActivities.title,
              dueAt: crmLeadActivities.dueAt,
            })
            .from(crmLeadActivities)
            .where(
              and(
                inArray(crmLeadActivities.leadId, leadIds),
                isNull(crmLeadActivities.completedAt),
                inArray(crmLeadActivities.activityType, ['STAGE_TASK', 'USER_TASK']),
              ),
            )
            .orderBy(asc(crmLeadActivities.dueAt)),
          db
            .select({ leadId: crmLeadCollaborators.leadId })
            .from(crmLeadCollaborators)
            .where(inArray(crmLeadCollaborators.leadId, leadIds)),
          db
            .select({ leadId: contracts.leadId, status: contracts.status })
            .from(contracts)
            .where(
              and(
                inArray(contracts.leadId, leadIds),
                ne(contracts.status, 'CANCELADO'),
              ),
            ),
          db
            .select({
              leadId: crmLeadEventLines.leadId,
              eventLineId: crmLeadEventLines.eventLineId,
              name: crmEventLines.name,
            })
            .from(crmLeadEventLines)
            .innerJoin(crmEventLines, eq(crmEventLines.id, crmLeadEventLines.eventLineId))
            .where(inArray(crmLeadEventLines.leadId, leadIds)),
        ]);

  const approvedBudgetByLead = new Map<string, number>();
  for (const row of approvedBudgets) {
    if (row.amountCents !== null) {
      approvedBudgetByLead.set(row.leadId, row.amountCents);
    }
  }

  const tasksByLead = new Map<string, OpenTask[]>();
  for (const row of openTaskRows) {
    if (!row.dueAt) continue;
    const list = tasksByLead.get(row.leadId) ?? [];
    list.push({
      id: row.id,
      leadId: row.leadId,
      title: row.title,
      dueAt: row.dueAt,
    });
    tasksByLead.set(row.leadId, list);
  }

  const collaboratorsByLead = new Map<string, number>();
  for (const row of collaboratorRows) {
    collaboratorsByLead.set(
      row.leadId,
      (collaboratorsByLead.get(row.leadId) ?? 0) + 1,
    );
  }

  const contractByLead = new Map<string, string>();
  for (const row of contractRows) {
    contractByLead.set(row.leadId, row.status);
  }

  const eventLinesByLead = new Map<string, Array<{ id: string; name: string }>>();
  for (const row of eventLineLinks) {
    const list = eventLinesByLead.get(row.leadId) ?? [];
    list.push({ id: row.eventLineId, name: row.name });
    eventLinesByLead.set(row.leadId, list);
  }

  const leads: DashboardLead[] = leadRows.map((row) => {
    const openTasks = tasksByLead.get(row.id) ?? [];
    const nextTask = openTasks[0] ?? null;
    const ownerName =
      row.ownerUserId && (row.ownerName || row.ownerTradeName || row.ownerLegalName)
        ? getPersonDisplayName({
            isPf: row.ownerIsPf ?? false,
            isPj: row.ownerIsPj ?? false,
            name: row.ownerName,
            tradeName: row.ownerTradeName,
            legalName: row.ownerLegalName,
          })
        : null;
    const clientDisplayName =
      row.clientPersonId &&
      (row.clientName || row.clientTradeName || row.clientLegalName)
        ? getPersonDisplayName({
            isPf: row.clientIsPf ?? false,
            isPj: row.clientIsPj ?? false,
            name: row.clientName,
            tradeName: row.clientTradeName,
            legalName: row.clientLegalName,
          })
        : row.tempClientName?.trim() ||
          (row.clientPendingViaAgency
            ? 'Cliente via assessoria'
            : 'Cliente não vinculado');

    return {
      id: row.id,
      leadNumber: row.leadNumber,
      leadCode: formatLeadCode(row.leadNumber),
      eventName: row.eventName,
      clientDisplayName,
      isTempClient: !row.clientPersonId && Boolean(row.tempClientName?.trim()),
      stageId: row.stageId,
      stageName: row.stageName,
      stageSlug: row.stageSlug,
      stageKind: row.stageKind,
      stageColor: row.stageColor,
      stageSortOrder: row.stageSortOrder,
      stageIsActive: row.stageIsActive,
      ownerUserId: row.ownerUserId,
      ownerName,
      sourceId: row.sourceId,
      sourceName: row.sourceName,
      eventTypeId: row.eventTypeId,
      eventTypeName: row.eventTypeName,
      lossReasonId: row.lossReasonId,
      lossReasonName: row.lossReasonName,
      valueCents:
        approvedBudgetByLead.get(row.id) ??
        row.estimatedValueCents ??
        row.clientBudgetCents ??
        0,
      expectedEventAt: row.expectedEventAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      wonAt: row.wonAt,
      lostAt: row.lostAt,
      collaboratorsCount: collaboratorsByLead.get(row.id) ?? 0,
      eventLines: eventLinesByLead.get(row.id) ?? [],
      openTasks,
      nextTask,
      taskStatus: taskStatusFor(nextTask, now),
      openTasksCount: openTasks.length,
      overdueTasksCount: openTasks.filter(
        (task) => task.dueAt.getTime() < now.getTime(),
      ).length,
      activeContractStatus: contractByLead.get(row.id) ?? null,
      daysInStage: Math.max(
        0,
        Math.floor((now.getTime() - row.updatedAt.getTime()) / DAY_MS),
      ),
    };
  });

  const period = resolvePeriod(query, leads, now);
  const inPeriod = (date: Date | null) =>
    inRange(date, period.start, period.end);
  const periodRelevantLeads = leads.filter((lead) => {
    if (isOpenStage(lead.stageKind)) return true;
    if (lead.stageKind === 'WON') return inPeriod(wonDate(lead));
    if (lead.stageKind === 'LOST') return inPeriod(lostDate(lead));
    return inPeriod(lead.createdAt);
  });

  const activeLeads = leads.filter((lead) => isOpenStage(lead.stageKind));
  const wonLeadsInPeriod = leads.filter(
    (lead) => lead.stageKind === 'WON' && inPeriod(wonDate(lead)),
  );
  const lostLeadsInPeriod = leads.filter(
    (lead) => lead.stageKind === 'LOST' && inPeriod(lostDate(lead)),
  );
  const wonRevenueCents = wonLeadsInPeriod.reduce(
    (sum, lead) => sum + lead.valueCents,
    0,
  );
  const closesInPeriod = wonLeadsInPeriod.length + lostLeadsInPeriod.length;
  const closingDays = wonLeadsInPeriod
    .map((lead) => {
      const closed = wonDate(lead);
      if (!closed) return null;
      return Math.max(0, (closed.getTime() - lead.createdAt.getTime()) / DAY_MS);
    })
    .filter((value): value is number => value !== null);
  const allOpenTasks = leads.flatMap((lead) => lead.openTasks);

  const kpis: CrmDashboardKpis = {
    activeLeadsCount: activeLeads.length,
    activePipelineCents: activeLeads.reduce(
      (sum, lead) => sum + lead.valueCents,
      0,
    ),
    newLeadsInPeriodCount: leads.filter((lead) => inPeriod(lead.createdAt)).length,
    wonInPeriodCount: wonLeadsInPeriod.length,
    wonRevenueCents,
    averageTicketCents:
      wonLeadsInPeriod.length > 0
        ? Math.round(wonRevenueCents / wonLeadsInPeriod.length)
        : 0,
    lostInPeriodCount: lostLeadsInPeriod.length,
    conversionRatePct: nullablePercentage(wonLeadsInPeriod.length, closesInPeriod),
    averageClosingDays:
      closingDays.length > 0
        ? round1(
            closingDays.reduce((sum, value) => sum + value, 0) /
              closingDays.length,
          )
        : null,
    overdueTasksCount: allOpenTasks.filter(
      (task) => task.dueAt.getTime() < now.getTime(),
    ).length,
    dueSoonTasksCount: allOpenTasks.filter(
      (task) =>
        task.dueAt.getTime() >= now.getTime() &&
        task.dueAt.getTime() <= now.getTime() + DUE_SOON_MS,
    ).length,
    triageUnassignedCount: canViewAll
      ? leads.filter(
          (lead) => lead.stageKind === 'TRIAGE' && !lead.ownerUserId,
        ).length
      : 0,
  };

  const funnelStages = stageRows.filter((stage) => stage.stageKind !== 'LOST');
  const lostStages = stageRows.filter((stage) => stage.stageKind === 'LOST');
  const funnelStageRows = [...funnelStages, ...lostStages];
  const funnelTotal = funnelStageRows.reduce(
    (sum, stage) => sum + leads.filter((lead) => lead.stageId === stage.id).length,
    0,
  );
  const funnelByStage: CrmDashboardFunnelItem[] = funnelStageRows.map((stage) => {
    const stageLeads = leads.filter((lead) => lead.stageId === stage.id);
    return {
      stageId: stage.id,
      name: stage.name,
      slug: stage.slug,
      stageKind: stage.stageKind as CrmDashboardFunnelItem['stageKind'],
      color: stage.color,
      count: stageLeads.length,
      totalValueCents: stageLeads.reduce((sum, lead) => sum + lead.valueCents, 0),
      sharePct: percentage(stageLeads.length, funnelTotal),
    };
  });

  const bySource: CrmDashboardSourceItem[] = [];
  for (const [sourceId, groupLeads] of groupBy(
    periodRelevantLeads,
    (lead) => lead.sourceId,
  )) {
    const summary = summarize(groupLeads);
    const source = sourceRows.find((item) => item.id === sourceId);
    if (!source) continue;
    bySource.push({
      sourceId,
      name: source.name,
      ...summary,
    });
  }
  bySource.sort((a, b) => b.totalLeads - a.totalLeads || a.name.localeCompare(b.name, 'pt-BR'));

  const byEventType: CrmDashboardEventTypeItem[] = [];
  for (const [eventTypeId, groupLeads] of groupBy(
    periodRelevantLeads,
    (lead) => lead.eventTypeId,
  )) {
    const summary = summarize(groupLeads);
    const eventType = eventTypeRows.find((item) => item.id === eventTypeId);
    if (!eventType) continue;
    byEventType.push({
      eventTypeId,
      name: eventType.name,
      ...summary,
    });
  }
  byEventType.sort(
    (a, b) => b.totalLeads - a.totalLeads || a.name.localeCompare(b.name, 'pt-BR'),
  );

  const lineGroups = new Map<string, DashboardLead[]>();
  for (const lead of periodRelevantLeads) {
    for (const line of lead.eventLines) {
      const list = lineGroups.get(line.id) ?? [];
      list.push(lead);
      lineGroups.set(line.id, list);
    }
  }
  const byEventLine: CrmDashboardEventLineItem[] = [];
  for (const [eventLineId, groupLeads] of lineGroups) {
    const line = eventLineRows.find((item) => item.id === eventLineId);
    if (!line) continue;
    const wonLeads = groupLeads.filter((lead) => lead.stageKind === 'WON');
    byEventLine.push({
      eventLineId,
      name: line.name,
      totalLeads: groupLeads.length,
      activeLeads: groupLeads.filter((lead) => isOpenStage(lead.stageKind)).length,
      wonLeads: wonLeads.length,
      wonRevenueCents: wonLeads.reduce((sum, lead) => sum + lead.valueCents, 0),
    });
  }
  byEventLine.sort(
    (a, b) => b.totalLeads - a.totalLeads || a.name.localeCompare(b.name, 'pt-BR'),
  );

  const lossGroups = groupBy(lostLeadsInPeriod, (lead) => lead.lossReasonId);
  const byLossReason: CrmDashboardLossReasonItem[] = [];
  for (const [lossReasonId, groupLeads] of lossGroups) {
    const reason = groupLeads[0]?.lossReasonName;
    if (!reason) continue;
    byLossReason.push({
      lossReasonId,
      name: reason,
      count: groupLeads.length,
      sharePct: percentage(groupLeads.length, lostLeadsInPeriod.length),
      lostValueCents: groupLeads.reduce((sum, lead) => sum + lead.valueCents, 0),
    });
  }
  byLossReason.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'pt-BR'));

  const byProducer: CrmDashboardProducerItem[] = [];
  if (canViewAll) {
    for (const [userId, groupLeads] of groupBy(
      periodRelevantLeads,
      (lead) => lead.ownerUserId,
    )) {
      const summary = summarize(groupLeads);
      const name = groupLeads[0]?.ownerName ?? 'Sem nome';
      byProducer.push({
        userId,
        name,
        ...summary,
        averageTicketCents:
          summary.wonLeads > 0
            ? Math.round(summary.wonRevenueCents / summary.wonLeads)
            : 0,
        overdueTasks: groupLeads.reduce(
          (sum, lead) => sum + lead.overdueTasksCount,
          0,
        ),
      });
    }
    byProducer.sort(
      (a, b) =>
        b.pipelineCents - a.pipelineCents || a.name.localeCompare(b.name, 'pt-BR'),
    );
  }

  const priorityQueue = activeLeads
    .map((lead) => {
      const urgency =
        lead.taskStatus === 'OVERDUE'
          ? 0
          : lead.taskStatus === 'DUE_SOON'
            ? 1
            : canViewAll && lead.stageKind === 'TRIAGE' && !lead.ownerUserId
              ? 2
              : 3;
      return { lead, urgency };
    })
    .sort((a, b) => {
      if (a.urgency !== b.urgency) return a.urgency - b.urgency;
      if (
        (a.urgency === 0 || a.urgency === 1) &&
        a.lead.nextTask &&
        b.lead.nextTask
      ) {
        const dueDifference =
          a.lead.nextTask.dueAt.getTime() - b.lead.nextTask.dueAt.getTime();
        if (dueDifference !== 0) return dueDifference;
      }
      if (a.lead.daysInStage !== b.lead.daysInStage) {
        return b.lead.daysInStage - a.lead.daysInStage;
      }
      return a.lead.updatedAt.getTime() - b.lead.updatedAt.getTime();
    })
    .slice(0, 20)
    .map<CrmDashboardPriorityLead>(({ lead }) => ({
      leadId: lead.id,
      leadCode: lead.leadCode,
      eventName: lead.eventName,
      clientDisplayName: lead.clientDisplayName,
      stageName: lead.stageName,
      stageKind: lead.stageKind as CrmDashboardPriorityLead['stageKind'],
      stageColor: lead.stageColor,
      ownerName: lead.ownerName,
      valueCents: lead.valueCents,
      nextTaskTitle: lead.nextTask?.title ?? null,
      nextTaskDueAt: lead.nextTask?.dueAt.toISOString() ?? null,
      taskStatus: lead.taskStatus,
      daysInStage: lead.daysInStage,
      expectedEventAt: lead.expectedEventAt?.toISOString() ?? null,
    }));

  const leadsTable: CrmDashboardLeadRow[] = [...periodRelevantLeads]
    .sort(
      (a, b) =>
        b.updatedAt.getTime() - a.updatedAt.getTime() ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    )
    .slice(0, 200)
    .map((lead) => ({
      leadId: lead.id,
      leadCode: lead.leadCode,
      eventName: lead.eventName,
      clientDisplayName: lead.clientDisplayName,
      isTempClient: lead.isTempClient,
      stageId: lead.stageId,
      stageName: lead.stageName,
      stageKind: lead.stageKind as CrmDashboardLeadRow['stageKind'],
      stageColor: lead.stageColor,
      ownerName: lead.ownerName,
      collaboratorsCount: lead.collaboratorsCount,
      sourceName: lead.sourceName,
      eventTypeName: lead.eventTypeName,
      valueCents: lead.valueCents,
      expectedEventAt: lead.expectedEventAt?.toISOString() ?? null,
      createdAt: lead.createdAt.toISOString(),
      wonAt: lead.wonAt?.toISOString() ?? null,
      daysInStage: lead.daysInStage,
      openTasksCount: lead.openTasksCount,
      overdueTasksCount: lead.overdueTasksCount,
      activeContractStatus:
        (lead.activeContractStatus as CrmDashboardLeadRow['activeContractStatus']) ??
        null,
    }));

  const producers: DashboardReference[] = canViewAll
    ? producerRows.map((row) => ({
        id: row.id,
        name: getPersonDisplayName({
          isPf: row.isPf,
          isPj: row.isPj,
          name: row.name,
          tradeName: row.tradeName,
          legalName: row.legalName,
        }),
      }))
    : [];

  return {
    meta: {
      period: query.period,
      dateFrom: dateKey(period.metaStart),
      dateTo: dateKey(period.metaEnd),
      canViewAll,
      producers,
      sources: sourceRows,
      eventTypes: eventTypeRows,
      eventLines: eventLineRows,
    },
    kpis,
    funnelByStage,
    timelineSeries: buildTimeline(leads, period),
    bySource,
    byEventType,
    byEventLine,
    byLossReason,
    byProducer,
    priorityQueue,
    leadsTable,
  };
}
