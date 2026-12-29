import {
  buildEventStatusSummary,
  buildEventLifecycleFields,
  formatLeadCode,
  getFieldStatusLabel,
  getPersonDisplayName,
  type EquipmentStatus,
  type EventActivity,
  type EventContractSummary,
  type EventDetail,
  type EventListQuery,
  type EventListResponse,
  type EventListItem,
  type EventStatus,
  type EventStatusChangeRequest,
  type EventUpdateRequest,
  type FieldStatus,
  type LogisticsTargetType,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  cities,
  contracts,
  crmEventComplexities,
  crmEventLines,
  crmEventTypes,
  crmLeadDocuments,
  crmLeadSources,
  crmLeads,
  eventActivities,
  eventCollaborators,
  eventEquipmentListItems,
  eventEquipmentLists,
  eventEventLines,
  eventStatusLogs,
  events,
  logisticsAllocations,
  logisticsBulkCheckouts,
  logisticsDemands,
  people,
  states,
  users,
  venues,
  warehouseAssetHistory,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  codeExactOrderSql,
  eventCodeSearchSql,
  leadCodeSearchSql,
} from '../../lib/code-search.js';
import { assertSingleEventLineSelection } from '../../lib/event-lines.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { getActiveContractSummaries } from '../contracts/contract-lookup.service.js';
import type { CrmActor } from '../crm/crm-access.service.js';
import {
  normalizeProductionText,
  productionPersonTypeFromFlags,
  resolveProductionPersonLink,
} from '../crm/crm-production-fields.service.js';
import {
  assertCanEditEvent,
  assertCanViewEvent,
  canEditEvent,
  eventAllowedNextStatuses,
  EVENT_STATUS_TRANSITIONS,
  hasCrmViewAll,
  isSettingsAdmin,
  type EventActor,
} from './event-access.service.js';
import { formatEventCode } from './event-lookup.service.js';
import {
  getEventLifecycle,
  loadEventLifecycles,
} from './event-lifecycle.service.js';
import { eventLeadNotLostCondition } from './event-lost-filter.js';
import {
  isDateRecentlyChanged,
  toSaoPauloDateKey,
} from './event-date.util.js';
import {
  assertEventHasNoCheckedOutEquipment,
  assertEventHasNoPendingAllocations,
  assertNoActiveAllocationsToClearWindow,
  cancelAllocatedForCancelledEvent,
  mapOverbookingDatabaseError,
  rescheduleEventAllocations,
  validateLogisticsWindowForAllocations,
} from '../logistics/logistics-shared.service.js';
import { assertLogisticsWindowStock } from '../logistics/logistics-model-availability.service.js';
import { getEventTeamLightSummaries } from '../logistics/event-team.service.js';
import {
  addEventStatusLog,
  recomputeEventEquipmentStatus,
} from '../logistics/event-equipment-lists.service.js';

type UserSummary = { id: string; name: string; email: string };

function toUserSummary(row: {
  id: string;
  email: string;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
  isPf: boolean;
  isPj: boolean;
}): UserSummary {
  return {
    id: row.id,
    email: row.email,
    name: getPersonDisplayName(row),
  };
}

function toContractSummary(
  contract:
    | {
        id: string;
        contractNumber: string;
        status: string;
        hasSignedPdf: boolean;
        canView: boolean;
        approvedForSignatureAt: string | null;
        signedAt: string | null;
      }
    | undefined,
): EventContractSummary | null {
  if (!contract) return null;

  return {
    id: contract.id,
    contractNumber: contract.contractNumber,
    status: contract.status as EventContractSummary['status'],
    hasSignedPdf: contract.hasSignedPdf,
    canView: contract.canView,
    approvedForSignatureAt: contract.approvedForSignatureAt,
    signedAt: contract.signedAt,
  };
}

function venueCityUf(cityName: string | null, stateUf: string | null): string | null {
  if (cityName && stateUf) return `${cityName}/${stateUf}`;
  return cityName ?? stateUf ?? null;
}

async function loadEventLines(eventIds: string[]) {
  const rows =
    eventIds.length === 0
      ? []
      : await db
          .select({
            eventId: eventEventLines.eventId,
            id: crmEventLines.id,
            name: crmEventLines.name,
          })
          .from(eventEventLines)
          .innerJoin(crmEventLines, eq(crmEventLines.id, eventEventLines.eventLineId))
          .where(inArray(eventEventLines.eventId, eventIds))
          .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name));

  const map = new Map<string, Array<{ id: string; name: string }>>();
  for (const row of rows) {
    const list = map.get(row.eventId) ?? [];
    list.push({ id: row.id, name: row.name });
    map.set(row.eventId, list);
  }
  return map;
}

async function loadEventCollaborators(eventIds: string[]) {
  if (eventIds.length === 0) return new Map<string, UserSummary[]>();

  const rows = await db
    .select({
      eventId: eventCollaborators.eventId,
      id: users.id,
      email: users.email,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      isPf: people.isPf,
      isPj: people.isPj,
    })
    .from(eventCollaborators)
    .innerJoin(users, eq(users.id, eventCollaborators.userId))
    .innerJoin(people, eq(people.id, users.personId))
    .where(inArray(eventCollaborators.eventId, eventIds))
    .orderBy(asc(people.name), asc(people.tradeName), asc(people.legalName));

  const map = new Map<string, UserSummary[]>();
  for (const row of rows) {
    const list = map.get(row.eventId) ?? [];
    list.push(toUserSummary(row));
    map.set(row.eventId, list);
  }
  return map;
}

async function loadEventActivities(eventId: string): Promise<EventActivity[]> {
  const rows = await db
    .select({
      activity: eventActivities,
      authorName: people.name,
      authorTradeName: people.tradeName,
      authorLegalName: people.legalName,
      authorIsPf: people.isPf,
      authorIsPj: people.isPj,
    })
    .from(eventActivities)
    .leftJoin(users, eq(users.id, eventActivities.createdBy))
    .leftJoin(people, eq(people.id, users.personId))
    .where(eq(eventActivities.eventId, eventId))
    .orderBy(desc(eventActivities.seq), desc(eventActivities.createdAt));

  return rows.map((row) => ({
    id: row.activity.id,
    seq: row.activity.seq,
    kind: row.activity.kind as EventActivity['kind'],
    title: row.activity.title,
    body: row.activity.body,
    createdBy:
      row.activity.createdBy && row.authorName !== null
        ? {
            id: row.activity.createdBy,
            name: getPersonDisplayName({
              isPf: row.authorIsPf ?? false,
              isPj: row.authorIsPj ?? false,
              name: row.authorName,
              tradeName: row.authorTradeName,
              legalName: row.authorLegalName,
            }),
          }
        : row.activity.createdBy
          ? { id: row.activity.createdBy, name: 'Usuário' }
          : null,
    createdAt: row.activity.createdAt.toISOString(),
  }));
}

function buildConditions(
  actor: EventActor,
  query: EventListQuery,
  client: ReturnType<typeof alias>,
  ownerPerson: ReturnType<typeof alias>,
): SQL[] {
  const conditions: SQL[] = [eventLeadNotLostCondition];

  if (!hasCrmViewAll(actor)) {
    conditions.push(
      or(
        eq(events.ownerUserId, actor.userId),
        exists(
          db
            .select({ one: sql`1` })
            .from(eventCollaborators)
            .where(
              and(
                eq(eventCollaborators.eventId, events.id),
                eq(eventCollaborators.userId, actor.userId),
              ),
            ),
        ),
      )!,
    );
  }

  if (query.scope === 'MINE') {
    conditions.push(eq(events.ownerUserId, actor.userId));
  } else if (query.scope === 'COLLAB') {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(eventCollaborators)
          .where(
            and(
              eq(eventCollaborators.eventId, events.id),
              eq(eventCollaborators.userId, actor.userId),
            ),
          ),
      ),
    );
  }

  if (hasCrmViewAll(actor) && query.ownerUserId) {
    conditions.push(eq(events.ownerUserId, query.ownerUserId));
  }

  if (query.status !== 'ALL') {
    conditions.push(eq(events.status, query.status));
  }

  if (query.equipmentStatus !== 'ALL') {
    conditions.push(eq(events.equipmentStatus, query.equipmentStatus));
  }

  if (query.contractStatus === 'PENDING') {
    conditions.push(isNull(contracts.id));
  } else if (query.contractStatus === 'DRAFT') {
    conditions.push(eq(contracts.status, 'RASCUNHO'));
  } else if (query.contractStatus === 'ACTIVE') {
    conditions.push(
      inArray(contracts.status, [
        'AGUARDANDO_APROVACAO',
        'APROVADO_AGUARDANDO_ASSINATURA',
      ]),
    );
  } else if (query.contractStatus === 'SIGNED') {
    conditions.push(eq(contracts.status, 'ASSINADO'));
  }

  if (query.logisticsWindow === 'PENDING') {
    conditions.push(isNull(events.logisticsDepartureAt));
  } else if (query.logisticsWindow === 'DEFINED') {
    conditions.push(isNotNull(events.logisticsDepartureAt));
  }

  if (query.dateFrom) {
    conditions.push(gte(events.eventStartAt, new Date(query.dateFrom)));
  }
  if (query.dateTo) {
    conditions.push(lte(events.eventStartAt, new Date(query.dateTo)));
  }

  if (query.q) {
    const pattern = `%${query.q}%`;
    const search = or(
      ilike(events.eventCode, pattern),
      eventCodeSearchSql(query.q, events.eventCode),
      ilike(crmLeads.leadCode, pattern),
      leadCodeSearchSql(query.q, crmLeads.leadCode),
      ilike(events.name, pattern),
      ilike(client.name, pattern),
      ilike(client.tradeName, pattern),
      ilike(client.legalName, pattern),
      ilike(venues.name, pattern),
      ilike(ownerPerson.name, pattern),
    );
    if (search) conditions.push(search);
  }

  return conditions;
}

export async function listEvents(
  query: EventListQuery,
  actor: EventActor,
): Promise<EventListResponse> {
  const client = alias(people, 'event_list_client');
  const ownerUser = alias(users, 'event_list_owner_user');
  const ownerPerson = alias(people, 'event_list_owner_person');

  const conditions = buildConditions(actor, query, client, ownerPerson);
  const where = and(...conditions);
  const offset = (query.page - 1) * query.pageSize;

  const [rows, totalRow, producerRows] = await Promise.all([
    db
      .select({
        event: events,
        leadNumber: crmLeads.leadNumber,
        leadContractPartyType: crmLeads.contractPartyType,
        client,
        venue: venues,
        cityName: cities.name,
        stateUf: states.uf,
        eventTypeName: crmEventTypes.name,
        eventComplexityName: crmEventComplexities.name,
        owner: {
          id: ownerUser.id,
          email: ownerUser.email,
          name: ownerPerson.name,
          tradeName: ownerPerson.tradeName,
          legalName: ownerPerson.legalName,
          isPf: ownerPerson.isPf,
          isPj: ownerPerson.isPj,
        },
        contractId: contracts.id,
        contractNumber: contracts.contractNumber,
        contractStatus: contracts.status,
      })
      .from(events)
      .innerJoin(crmLeads, eq(crmLeads.id, events.leadId))
      .innerJoin(client, eq(client.id, events.clientPersonId))
      .innerJoin(venues, eq(venues.id, events.venueId))
      .innerJoin(cities, eq(cities.id, venues.addressCityId))
      .innerJoin(states, eq(states.id, venues.addressStateId))
      .innerJoin(crmEventTypes, eq(crmEventTypes.id, events.eventTypeId))
      .leftJoin(
        crmEventComplexities,
        eq(crmEventComplexities.id, events.eventComplexityId),
      )
      .innerJoin(ownerUser, eq(ownerUser.id, events.ownerUserId))
      .innerJoin(ownerPerson, eq(ownerPerson.id, ownerUser.personId))
      .leftJoin(
        contracts,
        and(eq(contracts.leadId, events.leadId), ne(contracts.status, 'CANCELADO')),
      )
      .where(where)
      .orderBy(
        codeExactOrderSql(query.q, events.eventCode, 'event'),
        asc(events.eventStartAt),
        desc(events.eventNumber),
      )
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ value: count() })
      .from(events)
      .innerJoin(crmLeads, eq(crmLeads.id, events.leadId))
      .innerJoin(client, eq(client.id, events.clientPersonId))
      .innerJoin(venues, eq(venues.id, events.venueId))
      .innerJoin(cities, eq(cities.id, venues.addressCityId))
      .innerJoin(states, eq(states.id, venues.addressStateId))
      .innerJoin(crmEventTypes, eq(crmEventTypes.id, events.eventTypeId))
      .innerJoin(ownerUser, eq(ownerUser.id, events.ownerUserId))
      .innerJoin(ownerPerson, eq(ownerPerson.id, ownerUser.personId))
      .leftJoin(
        contracts,
        and(eq(contracts.leadId, events.leadId), ne(contracts.status, 'CANCELADO')),
      )
      .where(where),
    hasCrmViewAll(actor)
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
          .orderBy(asc(people.name), asc(people.tradeName), asc(people.legalName))
      : Promise.resolve([]),
  ]);

  const eventIds = rows.map((row) => row.event.id);
  const leadIds = rows.map((row) => row.event.leadId);
  const [
    linesByEvent,
    collaboratorsByEvent,
    contractSummaries,
    teamSummaries,
    lifecycleByEvent,
  ] = await Promise.all([
    loadEventLines(eventIds),
    loadEventCollaborators(eventIds),
    getActiveContractSummaries(leadIds, actor as CrmActor),
    getEventTeamLightSummaries(eventIds),
    loadEventLifecycles(eventIds),
  ]);

  const fallbackLifecycle = buildEventLifecycleFields({
    lifecycleStatus: 'AWAITING_EQUIPMENT_LIST',
    tags: { contractPending: true, teamPending: true, equipmentRevision: false },
  });

  const items: EventListItem[] = rows.map((row) => {
    const contract = contractSummaries.get(row.event.leadId);
    const teamSummary = teamSummaries.get(row.event.id);
    const lifecycle = lifecycleByEvent.get(row.event.id) ?? fallbackLifecycle;
    const clientPartyType =
      (row.leadContractPartyType as 'PF' | 'PJ' | null) ??
      (row.client.isPj ? 'PJ' : row.client.isPf ? 'PF' : null);
    const equipmentStatus = row.event.equipmentStatus as EquipmentStatus;
    const fieldStatus = (row.event.fieldStatus ?? null) as FieldStatus | null;

    return {
      id: row.event.id,
      eventNumber: row.event.eventNumber,
      eventCode: formatEventCode(row.event.eventNumber),
      leadId: row.event.leadId,
      leadCode: formatLeadCode(row.leadNumber),
      name: row.event.name,
      status: row.event.status as EventStatus,
      equipmentStatus,
      fieldStatus,
      statusSummary: buildEventStatusSummary({
        equipmentStatus,
        fieldStatus,
        hasTeam: teamSummary?.hasTeam ?? false,
        contractSigned: contract?.status === 'ASSINADO',
        hasLogisticsWindow: Boolean(
          row.event.logisticsDepartureAt && row.event.logisticsReturnAt,
        ),
      }),
      lifecycleStatus: lifecycle.lifecycleStatus,
      lifecycleLabel: lifecycle.lifecycleLabel,
      lifecycleTone: lifecycle.lifecycleTone,
      tags: lifecycle.tags,
      eventStartAt: row.event.eventStartAt.toISOString(),
      eventEndAt: row.event.eventEndAt.toISOString(),
      logisticsDepartureAt: row.event.logisticsDepartureAt?.toISOString() ?? null,
      logisticsReturnAt: row.event.logisticsReturnAt?.toISOString() ?? null,
      isTravel: row.event.isTravel,
      clientDisplayName: getPersonDisplayName(row.client),
      clientPartyType,
      venueName: row.venue.name,
      venueCityUf: venueCityUf(row.cityName, row.stateUf),
      owner: toUserSummary(row.owner),
      collaborators: collaboratorsByEvent.get(row.event.id) ?? [],
      eventTypeName: row.eventTypeName,
      eventComplexityName: row.eventComplexityName ?? null,
      eventLines: linesByEvent.get(row.event.id) ?? [],
      contractSummary: toContractSummary(contract),
      hasTeam: teamSummary?.hasTeam ?? false,
      coordinatorName: teamSummary?.coordinatorName ?? null,
      teamDaysCount: teamSummary?.teamDaysCount ?? 0,
      teamMembersCount: teamSummary?.teamMembersCount ?? 0,
      canEdit: canEditEvent(
        actor,
        row.event,
        (collaboratorsByEvent.get(row.event.id) ?? []).map((member) => member.id),
      ),
    };
  });

  return {
    items,
    total: totalRow[0]?.value ?? 0,
    page: query.page,
    pageSize: query.pageSize,
    canViewAll: hasCrmViewAll(actor),
    producers: producerRows.map(toUserSummary),
  };
}

async function loadProjectDocuments(leadId: string) {
  return db
    .select({
      id: crmLeadDocuments.id,
      versionNumber: crmLeadDocuments.versionNumber,
      originalFilename: crmLeadDocuments.originalFilename,
      notes: crmLeadDocuments.notes,
      isApproved: crmLeadDocuments.isApproved,
      createdAt: crmLeadDocuments.createdAt,
    })
    .from(crmLeadDocuments)
    .where(and(eq(crmLeadDocuments.leadId, leadId), eq(crmLeadDocuments.kind, 'PROJECT')))
    .orderBy(desc(crmLeadDocuments.versionNumber));
}

async function loadApprovedBudgetValue(leadId: string): Promise<number | null> {
  const [row] = await db
    .select({ amountCents: crmLeadDocuments.amountCents })
    .from(crmLeadDocuments)
    .where(
      and(
        eq(crmLeadDocuments.leadId, leadId),
        eq(crmLeadDocuments.kind, 'BUDGET'),
        eq(crmLeadDocuments.isApproved, true),
      ),
    )
    .orderBy(desc(crmLeadDocuments.versionNumber))
    .limit(1);

  return row?.amountCents ?? null;
}

export async function getEventDetail(
  eventId: string,
  actor: EventActor,
): Promise<EventDetail> {
  const access = await assertCanViewEvent(eventId, actor);
  const event = access.event;

  const client = alias(people, 'event_detail_client');
  const agency = alias(people, 'event_detail_agency');
  const ownerUser = alias(users, 'event_detail_owner');
  const ownerPerson = alias(people, 'event_detail_owner_person');
  const updaterUser = alias(users, 'event_detail_updater');
  const updaterPerson = alias(people, 'event_detail_updater_person');
  const listSenderUser = alias(users, 'event_detail_list_sender');
  const listSenderPerson = alias(people, 'event_detail_list_sender_person');
  const djPerson = alias(people, 'event_detail_dj_person');
  const vjPerson = alias(people, 'event_detail_vj_person');
  const bandPerson = alias(people, 'event_detail_band_person');
  const coordinatorUser = alias(users, 'event_detail_coordinator_user');
  const coordinatorPerson = alias(people, 'event_detail_coordinator_person');

  const [row] = await db
    .select({
      event: events,
      client: {
        id: client.id,
        isPf: client.isPf,
        isPj: client.isPj,
        name: client.name,
        tradeName: client.tradeName,
        legalName: client.legalName,
        email: client.email,
        phones: client.phones,
      },
      agency: {
        id: agency.id,
        isPf: agency.isPf,
        isPj: agency.isPj,
        name: agency.name,
        tradeName: agency.tradeName,
        legalName: agency.legalName,
      },
      venue: venues,
      cityName: cities.name,
      stateUf: states.uf,
      eventType: crmEventTypes,
      eventComplexity: crmEventComplexities,
      leadSource: crmLeadSources,
      coordinator: {
        id: coordinatorUser.id,
        email: coordinatorUser.email,
        name: coordinatorPerson.name,
        tradeName: coordinatorPerson.tradeName,
        legalName: coordinatorPerson.legalName,
        isPf: coordinatorPerson.isPf,
        isPj: coordinatorPerson.isPj,
      },
      leadNumber: crmLeads.leadNumber,
      leadWonAt: crmLeads.wonAt,
      leadContractPartyType: crmLeads.contractPartyType,
      owner: {
        id: ownerUser.id,
        email: ownerUser.email,
        name: ownerPerson.name,
        tradeName: ownerPerson.tradeName,
        legalName: ownerPerson.legalName,
        isPf: ownerPerson.isPf,
        isPj: ownerPerson.isPj,
      },
      updaterId: updaterUser.id,
      updaterName: updaterPerson.name,
      updaterTradeName: updaterPerson.tradeName,
      updaterLegalName: updaterPerson.legalName,
      updaterIsPf: updaterPerson.isPf,
      updaterIsPj: updaterPerson.isPj,
      listSenderId: listSenderUser.id,
      listSenderName: listSenderPerson.name,
      listSenderTradeName: listSenderPerson.tradeName,
      listSenderLegalName: listSenderPerson.legalName,
      listSenderIsPf: listSenderPerson.isPf,
      listSenderIsPj: listSenderPerson.isPj,
      djPersonIsPf: djPerson.isPf,
      djPersonIsPj: djPerson.isPj,
      vjPersonIsPf: vjPerson.isPf,
      vjPersonIsPj: vjPerson.isPj,
      bandPersonIsPf: bandPerson.isPf,
      bandPersonIsPj: bandPerson.isPj,
    })
    .from(events)
    .innerJoin(crmLeads, eq(crmLeads.id, events.leadId))
    .innerJoin(client, eq(client.id, events.clientPersonId))
    .leftJoin(agency, eq(agency.id, events.agencyPersonId))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(cities, eq(cities.id, venues.addressCityId))
    .innerJoin(states, eq(states.id, venues.addressStateId))
    .innerJoin(crmEventTypes, eq(crmEventTypes.id, events.eventTypeId))
    .leftJoin(
      crmEventComplexities,
      eq(crmEventComplexities.id, events.eventComplexityId),
    )
    .leftJoin(crmLeadSources, eq(crmLeadSources.id, events.leadSourceId))
    .innerJoin(ownerUser, eq(ownerUser.id, events.ownerUserId))
    .innerJoin(ownerPerson, eq(ownerPerson.id, ownerUser.personId))
    .leftJoin(updaterUser, eq(updaterUser.id, events.logisticsWindowUpdatedBy))
    .leftJoin(updaterPerson, eq(updaterPerson.id, updaterUser.personId))
    .leftJoin(listSenderUser, eq(listSenderUser.id, events.logisticsListSentBy))
    .leftJoin(listSenderPerson, eq(listSenderPerson.id, listSenderUser.personId))
    .leftJoin(djPerson, eq(djPerson.id, events.djPersonId))
    .leftJoin(vjPerson, eq(vjPerson.id, events.vjPersonId))
    .leftJoin(bandPerson, eq(bandPerson.id, events.bandPersonId))
    .leftJoin(coordinatorUser, eq(coordinatorUser.id, events.coordinatorUserId))
    .leftJoin(
      coordinatorPerson,
      eq(coordinatorPerson.id, coordinatorUser.personId),
    )
    .where(eq(events.id, eventId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const [
    linesByEvent,
    collaboratorsByEvent,
    activities,
    documents,
    approvedBudget,
    contracts,
    teamSummaries,
    lifecycle,
  ] = await Promise.all([
    loadEventLines([eventId]),
    loadEventCollaborators([eventId]),
    loadEventActivities(eventId),
    loadProjectDocuments(event.leadId),
    loadApprovedBudgetValue(event.leadId),
    getActiveContractSummaries([event.leadId], actor as CrmActor),
    getEventTeamLightSummaries([eventId]),
    getEventLifecycle(eventId),
  ]);

  const contract = contracts.get(event.leadId);
  const contractSigned = contract?.status === 'ASSINADO';
  const dateChangedAt = row.event.dateChangedAt;
  const eventDurationMinutes =
    row.event.eventDurationMinutes ??
    Math.max(
      1,
      Math.round(
        (row.event.eventEndAt.getTime() - row.event.eventStartAt.getTime()) /
          60_000,
      ),
    );
  const clientPartyType =
    (row.event.contractPartyType as 'PF' | 'PJ' | null) ??
    (row.leadContractPartyType as 'PF' | 'PJ' | null) ??
    (row.client.isPj ? 'PJ' : row.client.isPf ? 'PF' : null);
  const equipmentStatus = row.event.equipmentStatus as EquipmentStatus;
  const fieldStatus = (row.event.fieldStatus ?? null) as FieldStatus | null;

  const detail: EventDetail = {
    id: row.event.id,
    eventNumber: row.event.eventNumber,
    eventCode: formatEventCode(row.event.eventNumber),
    leadId: row.event.leadId,
    name: row.event.name,
    status: row.event.status as EventStatus,
    equipmentStatus,
    fieldStatus,
    statusSummary: buildEventStatusSummary({
      equipmentStatus,
      fieldStatus,
      hasTeam: teamSummaries.get(eventId)?.hasTeam ?? false,
      contractSigned: contract?.status === 'ASSINADO',
      hasLogisticsWindow: Boolean(
        row.event.logisticsDepartureAt && row.event.logisticsReturnAt,
      ),
    }),
    lifecycleStatus: lifecycle.lifecycleStatus,
    lifecycleLabel: lifecycle.lifecycleLabel,
    lifecycleTone: lifecycle.lifecycleTone,
    tags: lifecycle.tags,
    eventStartAt: row.event.eventStartAt.toISOString(),
    eventEndAt: row.event.eventEndAt.toISOString(),
    eventDurationMinutes,
    leadSource: row.leadSource
      ? {
          id: row.leadSource.id,
          slug: row.leadSource.slug,
          name: row.leadSource.name,
          isActive: row.leadSource.isActive,
          sortOrder: row.leadSource.sortOrder,
          createdAt: row.leadSource.createdAt.toISOString(),
          updatedAt: row.leadSource.updatedAt.toISOString(),
        }
      : null,
    clientBudgetCents: row.event.clientBudgetCents,
    estimatedValueCents: row.event.estimatedValueCents,
    contractPartyType: clientPartyType,
    dateChangedAt: dateChangedAt?.toISOString() ?? null,
    isDateRecentlyChanged: isDateRecentlyChanged(dateChangedAt),
    contractSigned,
    coordinator:
      row.coordinator?.id && row.coordinator.email && row.coordinator.name !== null
        ? {
            id: row.coordinator.id,
            email: row.coordinator.email,
            name: getPersonDisplayName({
              isPf: row.coordinator.isPf ?? false,
              isPj: row.coordinator.isPj ?? false,
              name: row.coordinator.name,
              tradeName: row.coordinator.tradeName,
              legalName: row.coordinator.legalName,
            }),
          }
        : row.coordinator?.id
          ? {
              id: row.coordinator.id,
              email: row.coordinator.email ?? 'sem-email',
              name: 'Usuário',
            }
          : null,
    logisticsDepartureAt: row.event.logisticsDepartureAt?.toISOString() ?? null,
    logisticsReturnAt: row.event.logisticsReturnAt?.toISOString() ?? null,
    isTravel: row.event.isTravel,
    logisticsWindowUpdatedBy:
      row.event.logisticsWindowUpdatedBy && row.updaterName
        ? {
            id: row.event.logisticsWindowUpdatedBy,
            name: getPersonDisplayName({
              isPf: row.updaterIsPf ?? false,
              isPj: row.updaterIsPj ?? false,
              name: row.updaterName,
              tradeName: row.updaterTradeName,
              legalName: row.updaterLegalName,
            }),
          }
        : null,
    logisticsWindowUpdatedAt:
      row.event.logisticsWindowUpdatedAt?.toISOString() ?? null,
    logisticsListStatus:
      row.event.logisticsListStatus as EventDetail['logisticsListStatus'],
    logisticsListSentAt:
      row.event.logisticsListSentAt?.toISOString() ?? null,
    logisticsListSentBy:
      row.event.logisticsListSentBy && row.listSenderName
        ? {
            id: row.event.logisticsListSentBy,
            name: getPersonDisplayName({
              isPf: row.listSenderIsPf ?? false,
              isPj: row.listSenderIsPj ?? false,
              name: row.listSenderName,
              tradeName: row.listSenderTradeName,
              legalName: row.listSenderLegalName,
            }),
          }
        : row.event.logisticsListSentBy
          ? { id: row.event.logisticsListSentBy, name: 'Usuário' }
          : null,
    logisticsListUpdatedAt:
      row.event.logisticsListUpdatedAt?.toISOString() ?? null,
    operationalNotes: row.event.operationalNotes,
    video: row.event.video,
    pisoLightWay: row.event.pisoLightWay,
    pixelLine: row.event.pixelLine,
    djPersonId: row.event.djPersonId,
    djName: row.event.djName,
    djPersonType:
      row.event.djPersonId &&
      (row.djPersonIsPf !== null || row.djPersonIsPj !== null)
        ? productionPersonTypeFromFlags({
            isPf: row.djPersonIsPf ?? false,
            isPj: row.djPersonIsPj ?? false,
          })
        : null,
    vjPersonId: row.event.vjPersonId,
    vjName: row.event.vjName,
    vjPersonType:
      row.event.vjPersonId &&
      (row.vjPersonIsPf !== null || row.vjPersonIsPj !== null)
        ? productionPersonTypeFromFlags({
            isPf: row.vjPersonIsPf ?? false,
            isPj: row.vjPersonIsPj ?? false,
          })
        : null,
    bandPersonId: row.event.bandPersonId,
    bandName: row.event.bandName,
    bandPersonType:
      row.event.bandPersonId &&
      (row.bandPersonIsPf !== null || row.bandPersonIsPj !== null)
        ? productionPersonTypeFromFlags({
            isPf: row.bandPersonIsPf ?? false,
            isPj: row.bandPersonIsPj ?? false,
          })
        : null,
    cancellationReason: row.event.cancellationReason,
    canceledAt: row.event.canceledAt?.toISOString() ?? null,
    finishedAt: row.event.finishedAt?.toISOString() ?? null,
    createdAt: row.event.createdAt.toISOString(),
    updatedAt: row.event.updatedAt.toISOString(),
    client: {
      id: row.client.id,
      displayName: getPersonDisplayName(row.client),
      partyType: clientPartyType as 'PF' | 'PJ' | null,
      email: row.client.email,
      phones: row.client.phones.map((phone) => phone.number),
    },
    agency: row.agency
      ? {
          id: row.agency.id,
          displayName: getPersonDisplayName(row.agency),
        }
      : null,
    venue: {
      id: row.venue.id,
      name: row.venue.name,
      isTravel: row.venue.isTravel,
      address: {
        zipCode: row.venue.addressZipCode,
        street: row.venue.addressStreet,
        number: row.venue.addressNumber,
        complement: row.venue.addressComplement,
        neighborhood: row.venue.addressNeighborhood,
        cityName: row.cityName,
        stateUf: row.stateUf,
        googleMapsUrl: row.venue.googleMapsUrl,
      },
    },
    owner: toUserSummary(row.owner),
    collaborators: collaboratorsByEvent.get(eventId) ?? [],
    eventType: { id: row.eventType.id, name: row.eventType.name },
    eventComplexity: row.eventComplexity
      ? { id: row.eventComplexity.id, name: row.eventComplexity.name }
      : null,
    eventLines: linesByEvent.get(eventId) ?? [],
    leadSummary: {
      id: row.event.leadId,
      leadCode: formatLeadCode(row.leadNumber),
      wonAt: row.leadWonAt?.toISOString() ?? null,
      approvedBudgetValueCents: approvedBudget,
    },
    contractSummary: toContractSummary(contract),
    projectDocuments: documents.map((document) => ({
      id: document.id,
      versionNumber: document.versionNumber,
      originalFilename: document.originalFilename,
      notes: document.notes,
      isApproved: document.isApproved,
      createdAt: document.createdAt.toISOString(),
    })),
    allowedNextStatuses: eventAllowedNextStatuses(row.event.status as EventStatus),
    activities,
    canEdit: access.canEdit,
  };

  return detail;
}

async function assertTerminalMutable(event: typeof events.$inferSelect) {
  if (event.status === 'FINALIZADO' || event.status === 'CANCELADO') {
    throw new HttpError(
      409,
      'EVENT_TERMINAL_STATUS',
      'Eventos finalizados ou cancelados não podem ser editados.',
    );
  }
}

async function insertActivity(
  eventId: string,
  kind: 'SYSTEM' | 'NOTE' | 'STATUS_CHANGE' | 'LOGISTICS_WINDOW',
  title: string,
  body: string | null,
  actorUserId: string,
) {
  await db.insert(eventActivities).values({
    eventId,
    kind,
    title,
    body,
    createdBy: actorUserId,
  });
}

export async function updateEvent(
  eventId: string,
  input: EventUpdateRequest,
  actor: EventActor,
): Promise<EventDetail> {
  const access = await assertCanEditEvent(eventId, actor);
  await assertTerminalMutable(access.event);
  assertSingleEventLineSelection(input.eventLineIds);

  if (
    input.ownerUserId &&
    input.ownerUserId !== access.event.ownerUserId &&
    !hasCrmViewAll(actor) &&
    !isSettingsAdmin(actor)
  ) {
    throw new HttpError(
      403,
      'EVENT_OWNER_FORBIDDEN',
      'Somente quem vê todos os eventos ou administra configurações pode alterar o produtor.',
    );
  }

  const remainingOwnerId = input.ownerUserId ?? access.event.ownerUserId;
  const remainingCollaboratorIds =
    input.collaboratorUserIds ?? access.collaboratorIds;

  if (
    !hasCrmViewAll(actor) &&
    remainingOwnerId !== actor.userId &&
    !remainingCollaboratorIds.includes(actor.userId)
  ) {
    throw new HttpError(
      409,
      'EVENT_SELF_ACCESS_REMOVAL',
      'Você não pode remover seu próprio acesso a este evento.',
    );
  }

  const eventStartAt = input.eventStartAt
    ? new Date(input.eventStartAt)
    : access.event.eventStartAt;
  let eventEndAt = input.eventEndAt
    ? new Date(input.eventEndAt)
    : access.event.eventEndAt;

  if (input.eventDurationMinutes !== undefined && !input.eventEndAt) {
    eventEndAt = new Date(
      eventStartAt.getTime() + input.eventDurationMinutes * 60_000,
    );
  }

  if (eventEndAt <= eventStartAt) {
    throw new HttpError(
      400,
      'EVENT_INVALID_PERIOD',
      'O término do evento deve ser posterior ao início.',
    );
  }

  const eventDurationMinutes =
    input.eventDurationMinutes ??
    Math.max(
      1,
      Math.round((eventEndAt.getTime() - eventStartAt.getTime()) / 60_000),
    );
  const startDateChanged =
    toSaoPauloDateKey(eventStartAt) !==
    toSaoPauloDateKey(access.event.eventStartAt);
  const nextDateChangedAt = startDateChanged
    ? new Date()
    : access.event.dateChangedAt;

  if (input.clientPersonId) {
    const [client] = await db
      .select({ id: people.id })
      .from(people)
      .where(eq(people.id, input.clientPersonId))
      .limit(1);
    if (!client) {
      throw new HttpError(400, 'EVENT_CLIENT_INVALID', 'Cliente inválido.');
    }
  }

  if (input.agencyPersonId) {
    const [agency] = await db
      .select({ id: people.id })
      .from(people)
      .where(eq(people.id, input.agencyPersonId))
      .limit(1);
    if (!agency) {
      throw new HttpError(400, 'EVENT_AGENCY_INVALID', 'Assessoria inválida.');
    }
  }

  if (input.leadSourceId) {
    const [source] = await db
      .select({ id: crmLeadSources.id })
      .from(crmLeadSources)
      .where(eq(crmLeadSources.id, input.leadSourceId))
      .limit(1);
    if (!source) {
      throw new HttpError(400, 'EVENT_LEAD_SOURCE_INVALID', 'Origem do lead inválida.');
    }
  }

  if (input.coordinatorUserId) {
    const [coordinator] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.id, input.coordinatorUserId),
          eq(users.isActive, true),
        ),
      )
      .limit(1);
    if (!coordinator) {
      throw new HttpError(400, 'EVENT_COORDINATOR_INVALID', 'Coordenador inválido.');
    }
  }

  let selectedVenue: { id: string; isTravel: boolean } | null = null;
  if (input.venueId) {
    const [venue] = await db
      .select({ id: venues.id, isTravel: venues.isTravel })
      .from(venues)
      .where(eq(venues.id, input.venueId))
      .limit(1);
    if (!venue) throw new HttpError(400, 'EVENT_VENUE_INVALID', 'Local inválido.');
    selectedVenue = venue;
  }

  const venueChanged = Boolean(
    input.venueId && input.venueId !== access.event.venueId,
  );
  const nextIsTravel =
    input.isTravel !== undefined
      ? input.isTravel
      : venueChanged && selectedVenue
        ? selectedVenue.isTravel
        : undefined;

  if (input.eventTypeId) {
    const [type] = await db
      .select({ id: crmEventTypes.id })
      .from(crmEventTypes)
      .where(and(eq(crmEventTypes.id, input.eventTypeId), eq(crmEventTypes.isActive, true)))
      .limit(1);
    if (!type) {
      throw new HttpError(400, 'EVENT_TYPE_INVALID', 'Tipo de evento inválido.');
    }
  }

  if (input.eventComplexityId !== undefined && input.eventComplexityId !== null) {
    const sameAsCurrent = input.eventComplexityId === access.event.eventComplexityId;
    const [complexity] = await db
      .select({ id: crmEventComplexities.id, isActive: crmEventComplexities.isActive })
      .from(crmEventComplexities)
      .where(eq(crmEventComplexities.id, input.eventComplexityId))
      .limit(1);
    if (!complexity) {
      throw new HttpError(
        400,
        'EVENT_COMPLEXITY_INVALID',
        'Complexidade do evento inválida.',
      );
    }
    if (!complexity.isActive && !sameAsCurrent) {
      throw new HttpError(
        400,
        'EVENT_COMPLEXITY_INVALID',
        'Complexidade do evento inativa não pode ser atribuída.',
      );
    }
  }

  if (input.ownerUserId) {
    const [owner] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, input.ownerUserId), eq(users.isActive, true)))
      .limit(1);
    if (!owner) {
      throw new HttpError(400, 'EVENT_OWNER_INVALID', 'Produtor inválido.');
    }
  }

  if (input.eventLineIds && input.eventLineIds.length > 0) {
    const lines = await db
      .select({ id: crmEventLines.id })
      .from(crmEventLines)
      .where(inArray(crmEventLines.id, input.eventLineIds));
    if (lines.length !== input.eventLineIds.length) {
      throw new HttpError(400, 'EVENT_LINES_INVALID', 'Linha de evento inválida.');
    }
  }

  if (input.collaboratorUserIds && input.collaboratorUserIds.length > 0) {
    const collaborators = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          inArray(users.id, input.collaboratorUserIds),
          eq(users.isActive, true),
        ),
      );
    if (collaborators.length !== input.collaboratorUserIds.length) {
      throw new HttpError(400, 'EVENT_COLLABORATORS_INVALID', 'Colaborador inválido.');
    }
  }

  const changes: string[] = [];
  const productionUpdates: Partial<typeof events.$inferInsert> = {};

  if (input.video !== undefined) {
    const normalized = normalizeProductionText(input.video);
    if (normalized !== access.event.video) changes.push('vídeo');
    productionUpdates.video = normalized;
  }
  if (input.pisoLightWay !== undefined) {
    const normalized = normalizeProductionText(input.pisoLightWay);
    if (normalized !== access.event.pisoLightWay) changes.push('piso light way');
    productionUpdates.pisoLightWay = normalized;
  }
  if (input.pixelLine !== undefined) {
    const normalized = normalizeProductionText(input.pixelLine);
    if (normalized !== access.event.pixelLine) changes.push('pixel line');
    productionUpdates.pixelLine = normalized;
  }
  if (input.djPersonId !== undefined || input.djName !== undefined) {
    const link = await resolveProductionPersonLink(
      db,
      'dj',
      { personId: input.djPersonId, name: input.djName },
      { personId: access.event.djPersonId, name: access.event.djName },
    );
    if (
      link.personId !== access.event.djPersonId ||
      link.name !== access.event.djName
    ) {
      changes.push('DJ');
    }
    productionUpdates.djPersonId = link.personId;
    productionUpdates.djName = link.name;
  }
  if (input.vjPersonId !== undefined || input.vjName !== undefined) {
    const link = await resolveProductionPersonLink(
      db,
      'vj',
      { personId: input.vjPersonId, name: input.vjName },
      { personId: access.event.vjPersonId, name: access.event.vjName },
    );
    if (
      link.personId !== access.event.vjPersonId ||
      link.name !== access.event.vjName
    ) {
      changes.push('VJ');
    }
    productionUpdates.vjPersonId = link.personId;
    productionUpdates.vjName = link.name;
  }
  if (input.bandPersonId !== undefined || input.bandName !== undefined) {
    const link = await resolveProductionPersonLink(
      db,
      'band',
      { personId: input.bandPersonId, name: input.bandName },
      { personId: access.event.bandPersonId, name: access.event.bandName },
    );
    if (
      link.personId !== access.event.bandPersonId ||
      link.name !== access.event.bandName
    ) {
      changes.push('banda');
    }
    productionUpdates.bandPersonId = link.personId;
    productionUpdates.bandName = link.name;
  }

  if (input.name !== undefined && input.name !== access.event.name) changes.push('nome');
  if (
    input.eventStartAt ||
    input.eventEndAt ||
    input.eventDurationMinutes !== undefined
  ) {
    changes.push('datas');
  }
  if (startDateChanged) changes.push('data do evento');
  if (input.venueId) changes.push('local');
  if (
    nextIsTravel !== undefined &&
    nextIsTravel !== access.event.isTravel
  ) {
    changes.push('viagem');
  }
  if (input.eventTypeId) changes.push('tipo');
  if (
    input.eventComplexityId !== undefined &&
    input.eventComplexityId !== (access.event.eventComplexityId ?? null)
  ) {
    changes.push('complexidade');
  }
  if (input.eventLineIds) changes.push('linhas do evento');
  if (input.ownerUserId) changes.push('produtor');
  if (input.collaboratorUserIds) changes.push('colaboradores');
  if (input.coordinatorUserId !== undefined) changes.push('coordenador');
  if (input.clientPersonId) changes.push('cliente');
  if (input.agencyPersonId !== undefined) changes.push('assessoria');
  if (input.leadSourceId !== undefined) changes.push('origem do lead');
  if (input.clientBudgetCents !== undefined) changes.push('valor previsto');
  if (input.contractPartyType !== undefined) changes.push('tipo de contrato');
  if (input.operationalNotes !== undefined) changes.push('observações operacionais');
  const fieldStatusChanged =
    input.fieldStatus !== undefined &&
    input.fieldStatus !== (access.event.fieldStatus ?? null);
  if (fieldStatusChanged) changes.push('status de campo');

  await db.transaction(async (tx) => {
    await tx
      .update(events)
      .set({
        ...productionUpdates,
        ...(input.name !== undefined ? { name: input.name } : {}),
        eventStartAt,
        eventEndAt,
        eventDurationMinutes,
        dateChangedAt: nextDateChangedAt,
        ...(input.leadSourceId !== undefined
          ? { leadSourceId: input.leadSourceId }
          : {}),
        ...(input.clientBudgetCents !== undefined
          ? { clientBudgetCents: input.clientBudgetCents }
          : {}),
        ...(input.contractPartyType !== undefined
          ? { contractPartyType: input.contractPartyType }
          : {}),
        ...(input.clientPersonId
          ? { clientPersonId: input.clientPersonId }
          : {}),
        ...(input.agencyPersonId !== undefined
          ? { agencyPersonId: input.agencyPersonId }
          : {}),
        ...(input.coordinatorUserId !== undefined
          ? { coordinatorUserId: input.coordinatorUserId }
          : {}),
        ...(input.venueId ? { venueId: input.venueId } : {}),
        ...(nextIsTravel !== undefined ? { isTravel: nextIsTravel } : {}),
        ...(input.eventTypeId ? { eventTypeId: input.eventTypeId } : {}),
        ...(input.eventComplexityId !== undefined
          ? { eventComplexityId: input.eventComplexityId }
          : {}),
        ...(input.ownerUserId ? { ownerUserId: input.ownerUserId } : {}),
        ...(input.operationalNotes !== undefined
          ? { operationalNotes: input.operationalNotes }
          : {}),
        ...(input.fieldStatus !== undefined
          ? { fieldStatus: input.fieldStatus }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(events.id, eventId));

    if (input.eventLineIds !== undefined) {
      await tx.delete(eventEventLines).where(eq(eventEventLines.eventId, eventId));
      if (input.eventLineIds.length > 0) {
        await tx.insert(eventEventLines).values(
          input.eventLineIds.map((eventLineId) => ({ eventId, eventLineId })),
        );
      }
    }

    if (input.collaboratorUserIds !== undefined) {
      await tx
        .delete(eventCollaborators)
        .where(eq(eventCollaborators.eventId, eventId));
      if (input.collaboratorUserIds.length > 0) {
        await tx.insert(eventCollaborators).values(
          input.collaboratorUserIds.map((userId) => ({ eventId, userId })),
        );
      }
    }

    if (changes.length > 0) {
      await tx.insert(eventActivities).values({
        eventId,
        kind: 'SYSTEM',
        title: 'Evento atualizado',
        body: `Campos alterados: ${changes.join(', ')}.`,
        createdBy: actor.userId,
      });
    }

    if (fieldStatusChanged) {
      const now = new Date();
      const fieldStatus = input.fieldStatus ?? null;
      await addEventStatusLog(tx, {
        eventId,
        category: 'FIELD_STATUS',
        statusCode: fieldStatus ?? 'FIELD_STATUS_CLEARED',
        title: fieldStatus
          ? `Status de campo: ${getFieldStatusLabel(fieldStatus)}`
          : 'Status de campo removido',
        description: 'Status operacional de campo atualizado.',
        occurredAt: now,
        recordedAt: now,
        recordedByUserId: actor.userId,
      });
    }
  });

  return getEventDetail(eventId, actor);
}

function formatWindowDate(value: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(value);
}

async function applyLogisticsWindow(
  eventId: string,
  input: { logisticsDepartureAt: string | null; logisticsReturnAt: string | null },
  actor: EventActor,
): Promise<void> {
  let accessEvent: typeof events.$inferSelect;

  if (actor.permissions.includes('logistics:manage')) {
    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);

    if (!event) {
      throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
    }

    accessEvent = event;
  } else {
    accessEvent = (await assertCanEditEvent(eventId, actor)).event;
  }

  await assertTerminalMutable(accessEvent);

  const departure = input.logisticsDepartureAt
    ? new Date(input.logisticsDepartureAt)
    : null;
  const ret = input.logisticsReturnAt ? new Date(input.logisticsReturnAt) : null;

  if ((departure === null) !== (ret === null)) {
    throw new HttpError(
      400,
      'EVENT_LOGISTICS_WINDOW_INCOMPLETE',
      'Informe saída e retorno juntos, ou limpe os dois campos.',
    );
  }

  if (departure && ret && ret <= departure) {
    throw new HttpError(
      400,
      'EVENT_LOGISTICS_WINDOW_INVALID',
      'O retorno ao armazém deve ser posterior à saída.',
    );
  }

  try {
    await db.transaction(async (tx) => {
      const [lockedEvent] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .limit(1)
        .for('update');

      if (!lockedEvent) {
        throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
      }

      await assertTerminalMutable(lockedEvent);

      if (!departure || !ret) {
        await assertNoActiveAllocationsToClearWindow(tx, eventId);
      } else {
        await validateLogisticsWindowForAllocations(
          tx,
          eventId,
          departure,
          ret,
        );

        const existingDemands = await tx
          .select({
            targetType: logisticsDemands.targetType,
            itemModelId: logisticsDemands.itemModelId,
            caseModelId: logisticsDemands.caseModelId,
            quantity: logisticsDemands.quantity,
          })
          .from(logisticsDemands)
          .where(eq(logisticsDemands.eventId, eventId));

        if (existingDemands.length > 0) {
          await assertLogisticsWindowStock(tx, {
            eventId,
            departure,
            ret,
            ignoreCurrentEventDemands: true,
            actionContext: 'window',
            deltas: existingDemands
              .map((row) => {
                const modelId = row.itemModelId ?? row.caseModelId;
                return modelId
                  ? {
                      targetType: row.targetType as LogisticsTargetType,
                      modelId,
                      requestedQuantity: row.quantity,
                    }
                  : null;
              })
              .filter(
                (
                  item,
                ): item is {
                  targetType: LogisticsTargetType;
                  modelId: string;
                  requestedQuantity: number;
                } => Boolean(item),
              ),
          });
        }
      }

      await tx
        .update(events)
        .set({
          logisticsDepartureAt: departure,
          logisticsReturnAt: ret,
          logisticsWindowUpdatedBy: actor.userId,
          logisticsWindowUpdatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(events.id, eventId));

      if (departure && ret) {
        await rescheduleEventAllocations(tx, eventId, departure, ret);
      }

      await tx.insert(eventActivities).values({
        eventId,
        kind: 'LOGISTICS_WINDOW',
        title:
          departure && ret
            ? 'Janela logística definida'
            : 'Janela logística limpa',
        body:
          departure && ret
            ? `Saída ${formatWindowDate(departure)} → Retorno ${formatWindowDate(ret)}.`
            : null,
        createdBy: actor.userId,
      });

      await recomputeEventEquipmentStatus(tx, eventId, {
        actorUserId: actor.userId,
        log: true,
      });
    });
  } catch (error) {
    mapOverbookingDatabaseError(error);
  }
}


export async function updateLogisticsWindow(
  eventId: string,
  input: { logisticsDepartureAt: string | null; logisticsReturnAt: string | null },
  actor: EventActor,
): Promise<EventDetail> {
  await applyLogisticsWindow(eventId, input, actor);
  return getEventDetail(eventId, actor);
}

export async function updateLogisticsWindowForLogistics(
  eventId: string,
  input: { logisticsDepartureAt: string | null; logisticsReturnAt: string | null },
  actor: EventActor,
): Promise<void> {
  await applyLogisticsWindow(eventId, input, actor);
}

export async function changeEventStatus(
  eventId: string,
  input: EventStatusChangeRequest,
  actor: EventActor,
): Promise<EventDetail> {
  const access = await assertCanEditEvent(eventId, actor);
  const current = access.event.status as EventStatus;
  const next = input.status;

  if (!EVENT_STATUS_TRANSITIONS[current]?.includes(next)) {
    throw new HttpError(
      409,
      'EVENT_INVALID_TRANSITION',
      `Transição de ${current} para ${next} não permitida.`,
    );
  }

  if (next === 'CANCELADO' && !input.reason) {
    throw new HttpError(
      400,
      'EVENT_CANCELLATION_REASON_REQUIRED',
      'Informe o motivo do cancelamento.',
    );
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    const [lockedEvent] = await tx
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1)
      .for('update');

    if (!lockedEvent) {
      throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
    }

    const lockedStatus = lockedEvent.status as EventStatus;

    if (!EVENT_STATUS_TRANSITIONS[lockedStatus]?.includes(next)) {
      throw new HttpError(
        409,
        'EVENT_INVALID_TRANSITION',
        `Transição de ${lockedStatus} para ${next} não permitida.`,
      );
    }

    if (next === 'FINALIZADO') {
      await assertEventHasNoPendingAllocations(tx, eventId);
    }

    if (next === 'CANCELADO') {
      await assertEventHasNoCheckedOutEquipment(tx, eventId);
      await cancelAllocatedForCancelledEvent(tx, eventId, actor.userId);
    }

    await tx
      .update(events)
      .set({
        status: next,
        ...(next === 'CANCELADO'
          ? {
              cancellationReason: input.reason,
              canceledAt: now,
              canceledBy: actor.userId,
            }
          : {}),
        ...(next === 'FINALIZADO'
          ? { finishedAt: now, finishedBy: actor.userId }
          : {}),
        ...(next === 'PLANEJAMENTO'
          ? {
              cancellationReason: null,
              canceledAt: null,
              canceledBy: null,
            }
          : {}),
        updatedAt: now,
      })
      .where(eq(events.id, eventId));

    await tx.insert(eventActivities).values({
      eventId,
      kind: 'STATUS_CHANGE',
      title: `Status alterado: ${lockedStatus} → ${next}`,
      body:
        next === 'CANCELADO'
          ? `Motivo: ${input.reason}`
          : next === 'FINALIZADO'
            ? 'Evento finalizado.'
            : null,
      createdBy: actor.userId,
    });
  });

  return getEventDetail(eventId, actor);
}

export async function updateEventTravel(
  eventId: string,
  isTravel: boolean,
  actor: EventActor,
): Promise<EventDetail> {
  await db.transaction(async (tx) => {
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1)
      .for('update');

    if (!event) {
      throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
    }

    await assertTerminalMutable(event);

    if (event.isTravel === isTravel) {
      return;
    }

    await tx
      .update(events)
      .set({ isTravel, updatedAt: new Date() })
      .where(eq(events.id, eventId));

    await tx.insert(eventActivities).values({
      eventId,
      kind: 'SYSTEM',
      title: 'Evento atualizado',
      body: 'Campos alterados: viagem.',
      createdBy: actor.userId,
    });
  });

  return getEventDetail(eventId, actor);
}

export async function addEventActivity(
  eventId: string,
  body: string,
  actor: EventActor,
): Promise<EventDetail> {
  const access = await assertCanEditEvent(eventId, actor);
  await assertTerminalMutable(access.event);

  await insertActivity(
    eventId,
    'NOTE',
    'Anotação operacional',
    body,
    actor.userId,
  );

  return getEventDetail(eventId, actor);
}

export async function deleteEvent(
  eventId: string,
  actor: EventActor,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const access = await assertCanViewEvent(eventId, actor);
  const target = access.event;

  try {
    await db.transaction(async (tx) => {
      const [[checkedOutAlloc], [checkedOutBulk]] = await Promise.all([
        tx
          .select({ value: count() })
          .from(logisticsAllocations)
          .where(
            and(
              eq(logisticsAllocations.eventId, eventId),
              eq(logisticsAllocations.status, 'RETIRADO'),
            ),
          ),
        tx
          .select({
            value: sql<number>`coalesce(sum(greatest(0, ${logisticsBulkCheckouts.checkedOutQuantity} - ${logisticsBulkCheckouts.checkedInQuantity} - ${logisticsBulkCheckouts.damagedOrMissingQuantity})), 0)::int`,
          })
          .from(logisticsBulkCheckouts)
          .where(eq(logisticsBulkCheckouts.eventId, eventId)),
      ]);

      const allocOut = Number(checkedOutAlloc?.value ?? 0);
      const bulkOut = Number(checkedOutBulk?.value ?? 0);

      if (allocOut > 0 || bulkOut > 0) {
        const parts: string[] = [];
        if (allocOut > 0) parts.push(`${allocOut} equipamento(s)/case(s) em campo`);
        if (bulkOut > 0) parts.push(`${bulkOut} unidade(s) por quantidade em campo`);
        throw new HttpError(
          409,
          'DELETE_CONFLICT',
          `Não é possível excluir o evento '${target.name}' (${formatEventCode(target.eventNumber)}) porque existem ${parts.join(' e ')}. Registre o retorno (check-in) antes de excluir.`,
        );
      }

      // Remove child allocations before parent allocations to satisfy self-FK
      await tx
        .delete(eventStatusLogs)
        .where(eq(eventStatusLogs.eventId, eventId));
      const listRows = await tx
        .select({ id: eventEquipmentLists.id })
        .from(eventEquipmentLists)
        .where(eq(eventEquipmentLists.eventId, eventId));
      if (listRows.length > 0) {
        await tx
          .delete(eventEquipmentListItems)
          .where(
            inArray(
              eventEquipmentListItems.listId,
              listRows.map((row) => row.id),
            ),
          );
        await tx
          .delete(eventEquipmentLists)
          .where(eq(eventEquipmentLists.eventId, eventId));
      }
      await tx
        .update(logisticsAllocations)
        .set({ parentAllocationId: null })
        .where(eq(logisticsAllocations.eventId, eventId));
      await tx
        .delete(logisticsAllocations)
        .where(eq(logisticsAllocations.eventId, eventId));
      await tx
        .delete(logisticsBulkCheckouts)
        .where(eq(logisticsBulkCheckouts.eventId, eventId));
      await tx
        .delete(logisticsDemands)
        .where(eq(logisticsDemands.eventId, eventId));
      await tx
        .update(warehouseAssetHistory)
        .set({ relatedEventId: null })
        .where(eq(warehouseAssetHistory.relatedEventId, eventId));

      await tx.delete(events).where(eq(events.id, eventId));

      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'events',
        entityType: 'event',
        entityId: target.id,
        snapshot: {
          id: target.id,
          eventCode: formatEventCode(target.eventNumber),
          name: target.name,
          status: target.status,
          leadId: target.leadId,
          eventStartAt: target.eventStartAt.toISOString(),
          eventEndAt: target.eventEndAt.toISOString(),
        },
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o evento '${target.name}' porque existem registros vinculados a ele.`,
      );
    }
    throw error;
  }
}
