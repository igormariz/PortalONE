import {
  EVENT_TEAM_STAGE_LABELS,
  buildEventStatusSummary,
  formatEquipmentListLabel,
  formatEquipmentListProgress,
  formatEquipmentListSummary,
  formatJobFunctionLabel,
  computeAttendanceLateInfo,
  getPersonDisplayName,
  type CoordinatorAssignment,
  type CoordinatorAssignmentCreateRequest,
  type CoordinatorAssignmentCreateResponse,
  type CoordinatorAttendanceUpdateRequest,
  type CoordinatorAttendanceUpdateResponse,
  type CoordinatorCandidate,
  type CoordinatorCandidatesQuery,
  type CoordinatorCandidatesResponse,
  type CoordinatorCheckpointRequest,
  type CoordinatorCheckpointResponse,
  type CoordinatorDay,
  type CoordinatorDayCreateRequest,
  type CoordinatorDayCreateResponse,
  type CoordinatorEligibleFunction,
  type CoordinatorEquipmentListSummary,
  type CoordinatorEventDetail,
  type CoordinatorEventListItem,
  type CoordinatorEventsQuery,
  type CoordinatorEventsResponse,
  type CoordinatorOption,
  type EquipmentListStatus,
  type EquipmentStatus,
  type EventTeamAgendaWarning,
  type EventTeamStageType,
  type FieldStatus,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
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
  cities,
  contracts,
  crmEventLines,
  crmEventTypes,
  eventEquipmentListItems,
  eventEquipmentLists,
  eventEventLines,
  eventStatusLogs,
  eventTeamAssignments,
  eventTeamDays,
  events,
  people,
  states,
  systemSettings,
  userJobFunctionAssignments,
  userJobFunctions,
  userJobRoles,
  users,
  venues,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  codeExactOrderSql,
  eventCodeSearchSql,
} from '../../lib/code-search.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { compareCatalogReferenceNamesPtBr } from '../../lib/catalog-reference.js';
import {
  addEventStatusLog,
  listEventStatusLogs,
} from '../logistics/event-equipment-lists.service.js';
import { computeAgendaWarningsForTargets } from '../logistics/event-team-agenda.service.js';
import {
  assertUserNotScheduleBlockedForWorkDate,
  loadScheduleBlocksForUsers,
  scheduleBlocksForWorkDate,
} from '../agenda/schedule-block-conflicts.service.js';
import { formatEventCode } from '../events/event-lookup.service.js';
import { getCurrentTechnicalProjectSummaries } from '../events/event-technical-projects.service.js';
import { getSeparatedEquipmentSummary } from '../events/event-separated-equipment-pdf.service.js';
import {
  getEventLifecycle,
  loadEventLifecycles,
} from '../events/event-lifecycle.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';

export type CoordinatorActor = {
  userId: string;
  permissions: string[];
};

type CoordinatorDb = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete'>;

const STAGE_ORDER: Record<EventTeamStageType, number> = {
  MONTAGEM: 0,
  EXECUCAO: 1,
  DESMONTAGEM: 2,
};

const CHECKPOINT_FIELD_STATUS: Record<
  EventTeamStageType,
  Record<'START' | 'FINISH', FieldStatus>
> = {
  MONTAGEM: {
    START: 'ASSEMBLY_STARTED',
    FINISH: 'ASSEMBLY_FINISHED',
  },
  EXECUCAO: {
    START: 'EXECUTION_STARTED',
    FINISH: 'EXECUTION_FINISHED',
  },
  DESMONTAGEM: {
    START: 'DISMANTLING_STARTED',
    FINISH: 'DISMANTLING_FINISHED',
  },
};

const CHECKPOINT_STATUS_CODES: FieldStatus[] = [
  'ASSEMBLY_STARTED',
  'ASSEMBLY_FINISHED',
  'EXECUTION_STARTED',
  'EXECUTION_FINISHED',
  'DISMANTLING_STARTED',
  'DISMANTLING_FINISHED',
];

const ATTENDANCE_LABELS: Record<'PENDING' | 'PRESENT' | 'ABSENT', string> = {
  PENDING: 'Pendente',
  PRESENT: 'Presente',
  ABSENT: 'Ausente',
};

const ASSIGNMENT_TEMP_DAY_NUMBER_OFFSET = 1_000_000;

const ownerUser = alias(users, 'coord_event_owner_user');
const ownerPerson = alias(people, 'coord_event_owner_person');
const coordinatorUser = alias(users, 'coord_event_coordinator_user');
const coordinatorPerson = alias(people, 'coord_event_coordinator_person');
const startedByUser = alias(users, 'coord_day_started_user');
const startedByPerson = alias(people, 'coord_day_started_person');
const finishedByUser = alias(users, 'coord_day_finished_user');
const finishedByPerson = alias(people, 'coord_day_finished_person');
const attendanceMarkedByUser = alias(users, 'coord_attendance_marked_user');
const attendanceMarkedByPerson = alias(
  people,
  'coord_attendance_marked_person',
);
const coordinatorTechnicalJobRole = alias(
  userJobRoles,
  'coord_assignment_technical_role',
);

function stageOrder(stageType: string): number {
  return STAGE_ORDER[stageType as EventTeamStageType] ?? 99;
}

function stageLabelFor(stageType: string): string {
  return EVENT_TEAM_STAGE_LABELS[stageType as EventTeamStageType] ?? stageType;
}

function formatDateSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function formatDateTimeSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
}

function formatDateBr(workDate: string): string {
  const [year, month, day] = workDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : workDate;
}

function formatCepDigits(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits ? digits.replace(/^(\d{5})(\d)/, '$1-$2') : '';
}

function formatVenueAddress(parts: {
  street: string;
  number: string | null;
  complement: string | null;
  neighborhood: string;
  cityName: string | null;
  stateUf: string | null;
  zipCode: string | null;
}): string {
  const streetLine = `${parts.street}${parts.number ? `, ${parts.number}` : ''}${
    parts.complement ? `, ${parts.complement}` : ''
  }`;
  const cityState = [parts.cityName, parts.stateUf]
    .filter((value): value is string => Boolean(value))
    .join('/');
  const zipCode = parts.zipCode ? formatCepDigits(parts.zipCode) : '';
  const formatted = [
    streetLine,
    parts.neighborhood,
    cityState,
    zipCode ? `CEP ${zipCode}` : '',
  ]
    .filter((value) => Boolean(value))
    .join(' - ');
  return formatted || 'Endereço não informado';
}

function resolveDisplayName(input: {
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
  isPf: boolean | null;
  isPj: boolean | null;
}): string | null {
  if (
    input.name === null &&
    input.tradeName === null &&
    input.legalName === null
  ) {
    return null;
  }
  return getPersonDisplayName({
    isPf: input.isPf ?? false,
    isPj: input.isPj ?? false,
    name: input.name,
    tradeName: input.tradeName,
    legalName: input.legalName,
  });
}

function userDisplayNameOrFallback(
  userId: string | null,
  input: {
    name: string | null;
    tradeName: string | null;
    legalName: string | null;
    isPf: boolean | null;
    isPj: boolean | null;
  },
): string | null {
  if (!userId) return null;
  return resolveDisplayName(input) ?? 'Usuário';
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function hasCoordinatorReadAccess(actor: CoordinatorActor): boolean {
  return (
    actor.permissions.includes('coordinator:read') ||
    actor.permissions.includes('coordinator:manage') ||
    actor.permissions.includes('coordinator:view_all')
  );
}

function hasCoordinatorViewAll(actor: CoordinatorActor): boolean {
  return actor.permissions.includes('coordinator:view_all');
}

function canCoordinatorManage(actor: CoordinatorActor): boolean {
  return (
    actor.permissions.includes('coordinator:manage') ||
    actor.permissions.includes('coordinator:view_all')
  );
}

async function readAllowCustomDatetime(
  executor: CoordinatorDb,
): Promise<boolean> {
  const [row] = await executor
    .select({
      coordinatorAllowCustomDatetime:
        systemSettings.coordinatorAllowCustomDatetime,
    })
    .from(systemSettings)
    .where(eq(systemSettings.id, 1))
    .limit(1);

  return row?.coordinatorAllowCustomDatetime ?? true;
}

async function findEventRow(
  executor: CoordinatorDb,
  eventId: string,
  lock = false,
): Promise<typeof events.$inferSelect> {
  const query = executor
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1);
  const [event] = lock ? await query.for('update') : await query;

  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  return event;
}

export async function assertCoordinatorEventAccess(
  actor: CoordinatorActor,
  eventId: string,
  options: {
    executor?: CoordinatorDb;
    lock?: boolean;
    requireManage?: boolean;
  } = {},
): Promise<typeof events.$inferSelect> {
  if (!hasCoordinatorReadAccess(actor)) {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Você não tem permissão para acessar o módulo Coordenador.',
    );
  }

  if (options.requireManage && !canCoordinatorManage(actor)) {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Você não tem permissão para alterar a operação de campo.',
    );
  }

  const executor = options.executor ?? db;
  const event = await findEventRow(
    executor,
    eventId,
    options.requireManage || options.lock === true,
  );

  if (
    !hasCoordinatorViewAll(actor) &&
    event.coordinatorUserId !== actor.userId
  ) {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Você só pode acessar eventos em que está definido como coordenador.',
    );
  }

  return event;
}

async function loadSignedContractLeadIds(
  executor: CoordinatorDb,
  leadIds: string[],
): Promise<Set<string>> {
  const uniqueLeadIds = [...new Set(leadIds)];
  if (uniqueLeadIds.length === 0) return new Set();

  const rows = await executor
    .select({ leadId: contracts.leadId, status: contracts.status })
    .from(contracts)
    .where(
      and(
        inArray(contracts.leadId, uniqueLeadIds),
        ne(contracts.status, 'CANCELADO'),
      ),
    );

  return new Set(
    rows.filter((row) => row.status === 'ASSINADO').map((row) => row.leadId),
  );
}

async function loadPrimaryEventLineNames(
  executor: CoordinatorDb,
  eventIds: string[],
): Promise<Map<string, string>> {
  if (eventIds.length === 0) return new Map();

  const rows = await executor
    .select({
      eventId: eventEventLines.eventId,
      name: crmEventLines.name,
    })
    .from(eventEventLines)
    .innerJoin(crmEventLines, eq(crmEventLines.id, eventEventLines.eventLineId))
    .where(inArray(eventEventLines.eventId, eventIds))
    .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name));

  const map = new Map<string, string>();
  for (const row of rows) {
    if (!map.has(row.eventId)) map.set(row.eventId, row.name);
  }
  return map;
}

type CoordinatorJoinedEventRow = {
  event: typeof events.$inferSelect;
  eventTypeName: string | null;
  venueName: string | null;
  venueStreet: string | null;
  venueNumber: string | null;
  venueComplement: string | null;
  venueNeighborhood: string | null;
  venueZipCode: string | null;
  cityName: string | null;
  stateUf: string | null;
  ownerName: string | null;
  ownerTradeName: string | null;
  ownerLegalName: string | null;
  ownerIsPf: boolean | null;
  ownerIsPj: boolean | null;
  coordinatorName: string | null;
  coordinatorTradeName: string | null;
  coordinatorLegalName: string | null;
  coordinatorIsPf: boolean | null;
  coordinatorIsPj: boolean | null;
};

function coordinatorJoinedEventSelection() {
  return {
    event: events,
    eventTypeName: crmEventTypes.name,
    venueName: venues.name,
    venueStreet: venues.addressStreet,
    venueNumber: venues.addressNumber,
    venueComplement: venues.addressComplement,
    venueNeighborhood: venues.addressNeighborhood,
    venueZipCode: venues.addressZipCode,
    cityName: cities.name,
    stateUf: states.uf,
    ownerName: ownerPerson.name,
    ownerTradeName: ownerPerson.tradeName,
    ownerLegalName: ownerPerson.legalName,
    ownerIsPf: ownerPerson.isPf,
    ownerIsPj: ownerPerson.isPj,
    coordinatorName: coordinatorPerson.name,
    coordinatorTradeName: coordinatorPerson.tradeName,
    coordinatorLegalName: coordinatorPerson.legalName,
    coordinatorIsPf: coordinatorPerson.isPf,
    coordinatorIsPj: coordinatorPerson.isPj,
  };
}

function coordinatorEventQuery(executor: CoordinatorDb) {
  return executor
    .select(coordinatorJoinedEventSelection())
    .from(events)
    .leftJoin(crmEventTypes, eq(crmEventTypes.id, events.eventTypeId))
    .leftJoin(venues, eq(venues.id, events.venueId))
    .leftJoin(cities, eq(cities.id, venues.addressCityId))
    .leftJoin(states, eq(states.id, venues.addressStateId))
    .leftJoin(ownerUser, eq(ownerUser.id, events.ownerUserId))
    .leftJoin(ownerPerson, eq(ownerPerson.id, ownerUser.personId))
    .leftJoin(
      coordinatorUser,
      eq(coordinatorUser.id, events.coordinatorUserId),
    )
    .leftJoin(
      coordinatorPerson,
      eq(coordinatorPerson.id, coordinatorUser.personId),
    );
}

function eventVenueAddress(row: CoordinatorJoinedEventRow): string {
  return formatVenueAddress({
    street: row.venueStreet ?? 'Endereço não informado',
    number: row.venueNumber,
    complement: row.venueComplement,
    neighborhood: row.venueNeighborhood ?? '',
    cityName: row.cityName,
    stateUf: row.stateUf,
    zipCode: row.venueZipCode,
  });
}

function eventProducerName(row: CoordinatorJoinedEventRow): string | null {
  return resolveDisplayName({
    name: row.ownerName,
    tradeName: row.ownerTradeName,
    legalName: row.ownerLegalName,
    isPf: row.ownerIsPf,
    isPj: row.ownerIsPj,
  });
}

function eventCoordinatorName(row: CoordinatorJoinedEventRow): string | null {
  if (!row.event.coordinatorUserId) return null;
  return (
    resolveDisplayName({
      name: row.coordinatorName,
      tradeName: row.coordinatorTradeName,
      legalName: row.coordinatorLegalName,
      isPf: row.coordinatorIsPf,
      isPj: row.coordinatorIsPj,
    }) ?? 'Usuário'
  );
}

export async function listCoordinatorEvents(
  actor: CoordinatorActor,
  query: CoordinatorEventsQuery,
): Promise<CoordinatorEventsResponse> {
  if (!hasCoordinatorReadAccess(actor)) {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Você não tem permissão para acessar o módulo Coordenador.',
    );
  }

  const viewAll = hasCoordinatorViewAll(actor);

  const conditions: SQL[] = [
    ne(events.status, 'CANCELADO'),
    eventLeadNotLostCondition,
  ];

  if (!viewAll) {
    conditions.push(eq(events.coordinatorUserId, actor.userId));
  } else if (query.coordinatorUserId) {
    conditions.push(eq(events.coordinatorUserId, query.coordinatorUserId));
  }

  if (!query.includePast) {
    const today = formatDateSaoPaulo(new Date());
    conditions.push(
      sql`(${events.eventStartAt} at time zone 'America/Sao_Paulo')::date >= ${today}::date`,
    );
  }

  if (query.search?.trim()) {
    const search = query.search.trim();
    const pattern = `%${search}%`;
    const searchConditions: SQL[] = [
      ilike(events.eventCode, pattern),
      eventCodeSearchSql(search, events.eventCode),
      ilike(events.name, pattern),
      ilike(venues.name, pattern),
      ilike(cities.name, pattern),
      ilike(ownerPerson.name, pattern),
      ilike(ownerPerson.tradeName, pattern),
      ilike(ownerPerson.legalName, pattern),
      ilike(coordinatorPerson.name, pattern),
      ilike(coordinatorPerson.tradeName, pattern),
      ilike(coordinatorPerson.legalName, pattern),
    ];
    conditions.push(or(...searchConditions)!);
  }

  const [rows, allowCustomDatetime, coordinatorOptions] = await Promise.all([
    coordinatorEventQuery(db)
      .where(and(...conditions))
      .orderBy(
        codeExactOrderSql(query.search, events.eventCode, 'event'),
        asc(events.eventStartAt),
        asc(events.eventNumber),
      ),
    readAllowCustomDatetime(db),
    loadCoordinatorOptions(viewAll),
  ]);

  const typedRows = rows as unknown as CoordinatorJoinedEventRow[];

  if (typedRows.length === 0) {
    return {
      events: [],
      items: [],
      total: 0,
      canViewAll: viewAll,
      coordinators: coordinatorOptions,
    };
  }

  const eventIds = typedRows.map((row) => row.event.id);

  const [
    dayRows,
    assignmentRows,
    eventLineNames,
    signedLeadIds,
    lifecycleByEvent,
  ] = await Promise.all([
    db
      .select({
        eventId: eventTeamDays.eventId,
        startedAt: eventTeamDays.startedAt,
        finishedAt: eventTeamDays.finishedAt,
      })
      .from(eventTeamDays)
      .where(inArray(eventTeamDays.eventId, eventIds)),
    db
      .select({
        eventId: eventTeamAssignments.eventId,
        attendanceStatus: eventTeamAssignments.attendanceStatus,
      })
      .from(eventTeamAssignments)
      .where(inArray(eventTeamAssignments.eventId, eventIds)),
    loadPrimaryEventLineNames(db, eventIds),
    loadSignedContractLeadIds(
      db,
      typedRows.map((row) => row.event.leadId),
    ),
    loadEventLifecycles(eventIds),
  ]);

  const dayStatsByEvent = new Map<
    string,
    { daysCount: number; startedDaysCount: number; finishedDaysCount: number }
  >();
  for (const day of dayRows) {
    const current = dayStatsByEvent.get(day.eventId) ?? {
      daysCount: 0,
      startedDaysCount: 0,
      finishedDaysCount: 0,
    };
    current.daysCount += 1;
    if (day.startedAt) current.startedDaysCount += 1;
    if (day.finishedAt) current.finishedDaysCount += 1;
    dayStatsByEvent.set(day.eventId, current);
  }

  const assignmentStatsByEvent = new Map<
    string,
    {
      presentCount: number;
      absentCount: number;
      pendingCount: number;
      totalAssignments: number;
    }
  >();
  for (const assignment of assignmentRows) {
    const current = assignmentStatsByEvent.get(assignment.eventId) ?? {
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      totalAssignments: 0,
    };
    current.totalAssignments += 1;
    if (assignment.attendanceStatus === 'PRESENT') {
      current.presentCount += 1;
    } else if (assignment.attendanceStatus === 'ABSENT') {
      current.absentCount += 1;
    } else {
      current.pendingCount += 1;
    }
    assignmentStatsByEvent.set(assignment.eventId, current);
  }

  const items: CoordinatorEventListItem[] = typedRows.map((row) => {
    const dayStats = dayStatsByEvent.get(row.event.id) ?? {
      daysCount: 0,
      startedDaysCount: 0,
      finishedDaysCount: 0,
    };
    const assignmentStats = assignmentStatsByEvent.get(row.event.id) ?? {
      presentCount: 0,
      absentCount: 0,
      pendingCount: 0,
      totalAssignments: 0,
    };

    const statusSummary = buildEventStatusSummary({
      equipmentStatus: row.event.equipmentStatus as EquipmentStatus,
      fieldStatus: (row.event.fieldStatus ?? null) as FieldStatus | null,
      hasTeam:
        row.event.coordinatorUserId !== null ||
        assignmentStats.totalAssignments > 0,
      contractSigned: signedLeadIds.has(row.event.leadId),
      hasLogisticsWindow: Boolean(
        row.event.logisticsDepartureAt && row.event.logisticsReturnAt,
      ),
    });
    const lifecycle = lifecycleByEvent.get(row.event.id);

    return {
      eventId: row.event.id,
      code: formatEventCode(row.event.eventNumber),
      name: row.event.name,
      eventDate: row.event.eventStartAt.toISOString(),
      eventTypeName: row.eventTypeName ?? 'Evento',
      eventLineName: eventLineNames.get(row.event.id) ?? null,
      venueName: row.venueName ?? 'Local não vinculado',
      venueAddress: eventVenueAddress(row),
      isTravel: row.event.isTravel,
      producerName: eventProducerName(row),
      coordinatorName: eventCoordinatorName(row),
      coordinatorUserId: row.event.coordinatorUserId,
      statusSummary,
      lifecycleStatus: lifecycle?.lifecycleStatus ?? 'AWAITING_EQUIPMENT_LIST',
      lifecycleLabel: lifecycle?.lifecycleLabel ?? 'Aguardando lista de eqp.',
      lifecycleTone: lifecycle?.lifecycleTone ?? 'amber',
      tags: lifecycle?.tags ?? {
        contractPending: !signedLeadIds.has(row.event.leadId),
        teamPending: true,
        equipmentRevision: false,
      },
      daysCount: dayStats.daysCount,
      startedDaysCount: dayStats.startedDaysCount,
      finishedDaysCount: dayStats.finishedDaysCount,
      presentCount: assignmentStats.presentCount,
      absentCount: assignmentStats.absentCount,
      pendingCount: assignmentStats.pendingCount,
      totalAssignments: assignmentStats.totalAssignments,
      allowCustomDatetime,
    };
  });

  return {
    events: items,
    items,
    total: items.length,
    canViewAll: viewAll,
    coordinators: coordinatorOptions,
  };
}

async function loadCoordinatorOptions(
  viewAll: boolean,
): Promise<CoordinatorOption[]> {
  if (!viewAll) return [];

  const rows = await db
    .select({
      userId: events.coordinatorUserId,
      name: coordinatorPerson.name,
      tradeName: coordinatorPerson.tradeName,
      legalName: coordinatorPerson.legalName,
      isPf: coordinatorPerson.isPf,
      isPj: coordinatorPerson.isPj,
    })
    .from(events)
    .leftJoin(
      coordinatorUser,
      eq(coordinatorUser.id, events.coordinatorUserId),
    )
    .leftJoin(
      coordinatorPerson,
      eq(coordinatorPerson.id, coordinatorUser.personId),
    )
    .where(
      and(
        ne(events.status, 'CANCELADO'),
        eventLeadNotLostCondition,
        isNotNull(events.coordinatorUserId),
      ),
    );

  const byUserId = new Map<string, CoordinatorOption>();
  for (const row of rows) {
    if (!row.userId || byUserId.has(row.userId)) continue;
    byUserId.set(row.userId, {
      userId: row.userId,
      name:
        resolveDisplayName({
          name: row.name,
          tradeName: row.tradeName,
          legalName: row.legalName,
          isPf: row.isPf,
          isPj: row.isPj,
        }) ?? 'Usuário',
    });
  }

  return [...byUserId.values()].sort((left, right) =>
    compareCatalogReferenceNamesPtBr(left, right),
  );
}

async function loadEquipmentListSummaries(
  executor: CoordinatorDb,
  eventId: string,
): Promise<CoordinatorEquipmentListSummary[]> {
  const listRows = await executor
    .select()
    .from(eventEquipmentLists)
    .where(eq(eventEquipmentLists.eventId, eventId))
    .orderBy(asc(eventEquipmentLists.listNumber));

  if (listRows.length === 0) return [];

  const itemRows = await executor
    .select({
      listId: eventEquipmentListItems.listId,
      quantity: eventEquipmentListItems.quantity,
      processedQuantity: eventEquipmentListItems.processedQuantity,
    })
    .from(eventEquipmentListItems)
    .where(
      inArray(
        eventEquipmentListItems.listId,
        listRows.map((row) => row.id),
      ),
    );

  const totalsByList = new Map<
    string,
    { totalQty: number; processedQty: number }
  >();
  for (const item of itemRows) {
    const current = totalsByList.get(item.listId) ?? {
      totalQty: 0,
      processedQty: 0,
    };
    current.totalQty += item.quantity;
    current.processedQty += Math.min(item.processedQuantity, item.quantity);
    totalsByList.set(item.listId, current);
  }

  return listRows.map((row) => {
    const totals = totalsByList.get(row.id) ?? { totalQty: 0, processedQty: 0 };
    const status = row.status as EquipmentListStatus;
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
      progressText: formatEquipmentListProgress({
        isDelta: row.isDelta,
        processedQty: totals.processedQty,
        totalQty: totals.totalQty,
      }),
      totalQty: totals.totalQty,
      processedQty: totals.processedQty,
      addedTotalQty: row.addedTotalQty,
      removedTotalQty: row.removedTotalQty,
      sentAt: row.sentAt?.toISOString() ?? null,
    };
  });
}

async function buildCoordinatorEventDetail(
  actor: CoordinatorActor,
  eventId: string,
): Promise<CoordinatorEventDetail> {
  const [joinedRow] = await coordinatorEventQuery(db)
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1);

  if (!joinedRow) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const row = joinedRow as unknown as CoordinatorJoinedEventRow;

  const [
    allowCustomDatetime,
    signedLeadIds,
    eventLineNames,
    equipmentLists,
    technicalProjectSummaries,
    separatedEquipmentSummary,
    dayRows,
    assignmentRows,
    logsResponse,
    lifecycle,
  ] = await Promise.all([
    readAllowCustomDatetime(db),
    loadSignedContractLeadIds(db, [row.event.leadId]),
    loadPrimaryEventLineNames(db, [eventId]),
    loadEquipmentListSummaries(db, eventId),
    getCurrentTechnicalProjectSummaries([eventId]),
    getSeparatedEquipmentSummary(eventId),
    db
      .select({
        day: eventTeamDays,
        startedByName: startedByPerson.name,
        startedByTradeName: startedByPerson.tradeName,
        startedByLegalName: startedByPerson.legalName,
        startedByIsPf: startedByPerson.isPf,
        startedByIsPj: startedByPerson.isPj,
        finishedByName: finishedByPerson.name,
        finishedByTradeName: finishedByPerson.tradeName,
        finishedByLegalName: finishedByPerson.legalName,
        finishedByIsPf: finishedByPerson.isPf,
        finishedByIsPj: finishedByPerson.isPj,
      })
      .from(eventTeamDays)
      .leftJoin(
        startedByUser,
        eq(startedByUser.id, eventTeamDays.startedByUserId),
      )
      .leftJoin(
        startedByPerson,
        eq(startedByPerson.id, startedByUser.personId),
      )
      .leftJoin(
        finishedByUser,
        eq(finishedByUser.id, eventTeamDays.finishedByUserId),
      )
      .leftJoin(
        finishedByPerson,
        eq(finishedByPerson.id, finishedByUser.personId),
      )
      .where(eq(eventTeamDays.eventId, eventId)),
    db
      .select({
        assignment: eventTeamAssignments,
        dayId: eventTeamDays.id,
        workDate: eventTeamDays.workDate,
        startTime: eventTeamDays.startTime,
        userName: people.name,
        userTradeName: people.tradeName,
        userLegalName: people.legalName,
        userIsPf: people.isPf,
        userIsPj: people.isPj,
        markedByName: attendanceMarkedByPerson.name,
        markedByTradeName: attendanceMarkedByPerson.tradeName,
        markedByLegalName: attendanceMarkedByPerson.legalName,
        markedByIsPf: attendanceMarkedByPerson.isPf,
        markedByIsPj: attendanceMarkedByPerson.isPj,
        technicalJobRoleName: coordinatorTechnicalJobRole.name,
      })
      .from(eventTeamAssignments)
      .innerJoin(
        eventTeamDays,
        eq(eventTeamDays.id, eventTeamAssignments.eventTeamDayId),
      )
      .innerJoin(users, eq(users.id, eventTeamAssignments.userId))
      .innerJoin(people, eq(people.id, users.personId))
      .leftJoin(
        attendanceMarkedByUser,
        eq(attendanceMarkedByUser.id, eventTeamAssignments.attendanceMarkedByUserId),
      )
      .leftJoin(
        attendanceMarkedByPerson,
        eq(attendanceMarkedByPerson.id, attendanceMarkedByUser.personId),
      )
      .leftJoin(
        coordinatorTechnicalJobRole,
        eq(
          coordinatorTechnicalJobRole.id,
          eventTeamAssignments.technicalJobRoleId,
        ),
      )
      .where(eq(eventTeamAssignments.eventId, eventId)),
    listEventStatusLogs(eventId),
    getEventLifecycle(eventId),
  ]);

  const warningMap = await computeAgendaWarningsForTargets(
    assignmentRows.map((assignmentRow) => ({
      userId: assignmentRow.assignment.userId,
      target: {
        id: assignmentRow.dayId,
        eventId,
        workDate: assignmentRow.workDate,
        startTime: assignmentRow.startTime,
      },
    })),
  );

  const dayStartedAtById = new Map(
    dayRows.map((dayRow) => [dayRow.day.id, dayRow.day.startedAt]),
  );
  const assignmentsByDay = new Map<string, CoordinatorAssignment[]>();
  for (const assignmentRow of assignmentRows) {
    const userName =
      resolveDisplayName({
        name: assignmentRow.userName,
        tradeName: assignmentRow.userTradeName,
        legalName: assignmentRow.userLegalName,
        isPf: assignmentRow.userIsPf,
        isPj: assignmentRow.userIsPj,
      }) ?? 'Usuário';
    const attendanceMarkedByName = userDisplayNameOrFallback(
      assignmentRow.assignment.attendanceMarkedByUserId,
      {
        name: assignmentRow.markedByName,
        tradeName: assignmentRow.markedByTradeName,
        legalName: assignmentRow.markedByLegalName,
        isPf: assignmentRow.markedByIsPf,
        isPj: assignmentRow.markedByIsPj,
      },
    );
    const attendanceStatus =
      assignmentRow.assignment
        .attendanceStatus as CoordinatorAssignment['attendanceStatus'];
    const lateInfo = computeAttendanceLateInfo(
      dayStartedAtById.get(assignmentRow.dayId),
      assignmentRow.assignment.attendanceMarkedAt,
      attendanceStatus,
    );
    const assignment: CoordinatorAssignment = {
      id: assignmentRow.assignment.id,
      userId: assignmentRow.assignment.userId,
      userName,
      roleLabel: assignmentRow.assignment.roleLabelSnapshot,
      notes: assignmentRow.assignment.notes,
      addedByCoordinator: assignmentRow.assignment.addedByCoordinator,
      attendanceStatus,
      attendanceMarkedAt:
        assignmentRow.assignment.attendanceMarkedAt?.toISOString() ?? null,
      attendanceMarkedByName,
      attendanceNotes: assignmentRow.assignment.attendanceNotes,
      isLate: lateInfo.isLate,
      lateMinutes: lateInfo.lateMinutes,
      isAbsent: attendanceStatus === 'ABSENT',
      isTechnicalExecution: assignmentRow.assignment.isTechnicalExecution,
      technicalJobRoleId: assignmentRow.assignment.technicalJobRoleId,
      technicalJobRoleName: assignmentRow.technicalJobRoleName ?? null,
      agendaWarnings:
        warningMap.get(`${assignmentRow.assignment.userId}|${assignmentRow.dayId}`) ??
        ([] as EventTeamAgendaWarning[]),
    };
    const list = assignmentsByDay.get(assignmentRow.dayId) ?? [];
    list.push(assignment);
    assignmentsByDay.set(assignmentRow.dayId, list);
  }

  for (const list of assignmentsByDay.values()) {
    list.sort((left, right) => {
      const byName = compareCatalogReferenceNamesPtBr(
        { name: left.userName },
        { name: right.userName },
      );
      return byName !== 0 ? byName : left.id.localeCompare(right.id);
    });
  }

  const sortedDays = [...dayRows].sort(
    (left, right) =>
      left.day.workDate.localeCompare(right.day.workDate) ||
      stageOrder(left.day.stageType) - stageOrder(right.day.stageType) ||
      left.day.dayNumber - right.day.dayNumber ||
      left.day.createdAt.getTime() - right.day.createdAt.getTime() ||
      left.day.id.localeCompare(right.day.id),
  );

  const days: CoordinatorDay[] = sortedDays.map((dayRow) => {
    const day = dayRow.day;
    return {
      id: day.id,
      stageType: day.stageType as EventTeamStageType,
      dayNumber: day.dayNumber,
      workDate: day.workDate,
      startTime: day.startTime,
      endTime: day.endTime,
      addedByCoordinator: day.addedByCoordinator,
      startedAt: day.startedAt?.toISOString() ?? null,
      startedByName: userDisplayNameOrFallback(day.startedByUserId, {
        name: dayRow.startedByName,
        tradeName: dayRow.startedByTradeName,
        legalName: dayRow.startedByLegalName,
        isPf: dayRow.startedByIsPf,
        isPj: dayRow.startedByIsPj,
      }),
      startedIsManual: day.startedIsManual,
      finishedAt: day.finishedAt?.toISOString() ?? null,
      finishedByName: userDisplayNameOrFallback(day.finishedByUserId, {
        name: dayRow.finishedByName,
        tradeName: dayRow.finishedByTradeName,
        legalName: dayRow.finishedByLegalName,
        isPf: dayRow.finishedByIsPf,
        isPj: dayRow.finishedByIsPj,
      }),
      finishedIsManual: day.finishedIsManual,
      assignments: assignmentsByDay.get(day.id) ?? [],
    };
  });

  const statusSummary = buildEventStatusSummary({
    equipmentStatus: row.event.equipmentStatus as EquipmentStatus,
    fieldStatus: (row.event.fieldStatus ?? null) as FieldStatus | null,
    hasTeam:
      row.event.coordinatorUserId !== null || assignmentRows.length > 0,
    contractSigned: signedLeadIds.has(row.event.leadId),
    hasLogisticsWindow: Boolean(
      row.event.logisticsDepartureAt && row.event.logisticsReturnAt,
    ),
  });

  return {
    eventId: row.event.id,
    code: formatEventCode(row.event.eventNumber),
    name: row.event.name,
    eventDate: row.event.eventStartAt.toISOString(),
    eventEndDate: row.event.eventEndAt.toISOString(),
    eventTypeName: row.eventTypeName ?? 'Evento',
    eventLineName: eventLineNames.get(eventId) ?? null,
    isTravel: row.event.isTravel,
    statusSummary,
    lifecycleStatus: lifecycle.lifecycleStatus,
    lifecycleLabel: lifecycle.lifecycleLabel,
    lifecycleTone: lifecycle.lifecycleTone,
    tags: lifecycle.tags,
    allowCustomDatetime,
    canManage: canCoordinatorManage(actor),
    coordinatorUserId: row.event.coordinatorUserId,
    coordinatorName: eventCoordinatorName(row),
    producerName: eventProducerName(row),
    venueName: row.venueName ?? 'Local não vinculado',
    venueAddress: eventVenueAddress(row),
    loadingAt: row.event.logisticsDepartureAt?.toISOString() ?? null,
    unloadingAt: row.event.logisticsReturnAt?.toISOString() ?? null,
    equipmentLists,
    technicalProjectCurrentVersion: technicalProjectSummaries.get(eventId) ?? null,
    separatedEquipmentCount: separatedEquipmentSummary.totalSeparated,
    days,
    statusLogs: logsResponse.items,
  };
}

export async function getCoordinatorEventDetail(
  actor: CoordinatorActor,
  eventId: string,
): Promise<CoordinatorEventDetail> {
  await assertCoordinatorEventAccess(actor, eventId);
  return buildCoordinatorEventDetail(actor, eventId);
}

async function renumberStageDays(
  executor: CoordinatorDb,
  eventId: string,
  stageType: EventTeamStageType,
): Promise<void> {
  const rows = await executor
    .select({
      id: eventTeamDays.id,
      workDate: eventTeamDays.workDate,
      dayNumber: eventTeamDays.dayNumber,
      createdAt: eventTeamDays.createdAt,
    })
    .from(eventTeamDays)
    .where(
      and(
        eq(eventTeamDays.eventId, eventId),
        eq(eventTeamDays.stageType, stageType),
      ),
    )
    .orderBy(
      asc(eventTeamDays.workDate),
      asc(eventTeamDays.dayNumber),
      asc(eventTeamDays.createdAt),
      asc(eventTeamDays.id),
    );

  const now = new Date();
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (!row) continue;
    await executor
      .update(eventTeamDays)
      .set({
        dayNumber: ASSIGNMENT_TEMP_DAY_NUMBER_OFFSET + index,
        updatedAt: now,
      })
      .where(eq(eventTeamDays.id, row.id));
  }

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (!row) continue;
    await executor
      .update(eventTeamDays)
      .set({ dayNumber: index + 1, updatedAt: now })
      .where(eq(eventTeamDays.id, row.id));
  }
}

export async function registerCoordinatorCheckpoint(
  actor: CoordinatorActor,
  eventId: string,
  dayId: string,
  input: CoordinatorCheckpointRequest,
): Promise<CoordinatorCheckpointResponse> {
  const txResult = await db.transaction(async (tx) => {
    await assertCoordinatorEventAccess(actor, eventId, {
      executor: tx,
      lock: true,
      requireManage: true,
    });

    const [day] = await tx
      .select()
      .from(eventTeamDays)
      .where(
        and(eq(eventTeamDays.id, dayId), eq(eventTeamDays.eventId, eventId)),
      )
      .limit(1)
      .for('update');

    if (!day) {
      throw new HttpError(
        404,
        'TEAM_DAY_NOT_FOUND',
        'Dia da etapa não encontrado.',
      );
    }

    let occurredAt: Date;
    let isManualDatetime = false;

    if (input.mode === 'CUSTOM') {
      const allowCustomDatetime = await readAllowCustomDatetime(tx);
      if (!allowCustomDatetime) {
        throw new HttpError(
          403,
          'CUSTOM_DATETIME_DISABLED',
          'O registro com data e hora manual está desabilitado nas configurações gerais.',
        );
      }
      if (!input.occurredAt) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          'Informe a data e hora do registro manual.',
        );
      }
      const parsed = new Date(input.occurredAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          'Data e hora do registro manual inválidas.',
        );
      }
      occurredAt = parsed;
      isManualDatetime = true;
    } else {
      occurredAt = new Date();
      isManualDatetime = false;
    }

    const recordedAt = isManualDatetime ? new Date() : occurredAt;

    if (input.checkpoint === 'FINISH') {
      if (!day.startedAt) {
        throw new HttpError(
          400,
          'STAGE_NOT_STARTED',
          'Registre o início desta etapa antes de finalizá-la.',
        );
      }
      if (
        input.mode === 'CUSTOM' &&
        occurredAt.getTime() < day.startedAt.getTime()
      ) {
        throw new HttpError(
          400,
          'INVALID_CHECKPOINT_TIME',
          'A data/hora de término não pode ser anterior ao início da etapa.',
        );
      }
    }

    const stageType = day.stageType as EventTeamStageType;
    const updatedAt = new Date();
    const updates: Partial<typeof eventTeamDays.$inferInsert> = {
      updatedAt,
    };

    if (input.checkpoint === 'START') {
      updates.startedAt = occurredAt;
      updates.startedByUserId = actor.userId;
      updates.startedIsManual = isManualDatetime;
    } else {
      updates.finishedAt = occurredAt;
      updates.finishedByUserId = actor.userId;
      updates.finishedIsManual = isManualDatetime;
    }

    const [updatedDay] = await tx
      .update(eventTeamDays)
      .set(updates)
      .where(eq(eventTeamDays.id, day.id))
      .returning();

    if (!updatedDay) {
      throw new Error('Unable to update event team day checkpoint');
    }

    const statusCode = CHECKPOINT_FIELD_STATUS[stageType][input.checkpoint];

    const [stageDayCountRow] = await tx
      .select({ value: count() })
      .from(eventTeamDays)
      .where(
        and(
          eq(eventTeamDays.eventId, eventId),
          eq(eventTeamDays.stageType, day.stageType),
        ),
      );
    const isMultiDay = Number(stageDayCountRow?.value ?? 0) > 1;
    const stageLabel = stageLabelFor(stageType);
    const actionLabel = input.checkpoint === 'START' ? 'iniciada' : 'finalizada';
    const title = isMultiDay
      ? `${stageLabel} (Dia ${updatedDay.dayNumber}) ${actionLabel}`
      : `${stageLabel} ${actionLabel}`;
    const whenLabel = formatDateTimeSaoPaulo(occurredAt);
    const description = isManualDatetime
      ? `Data e hora informadas manualmente: ${whenLabel}.`
      : `Registrado no horário atual: ${whenLabel}.`;

    await addEventStatusLog(tx, {
      eventId,
      category: 'FIELD_STATUS',
      statusCode,
      title,
      description,
      teamDayId: day.id,
      occurredAt,
      recordedAt,
      isManualDatetime,
      recordedByUserId: actor.userId,
    });

    const [latestCheckpoint] = await tx
      .select({ statusCode: eventStatusLogs.statusCode })
      .from(eventStatusLogs)
      .where(
        and(
          eq(eventStatusLogs.eventId, eventId),
          eq(eventStatusLogs.category, 'FIELD_STATUS'),
          inArray(eventStatusLogs.statusCode, CHECKPOINT_STATUS_CODES),
        ),
      )
      .orderBy(
        desc(eventStatusLogs.occurredAt),
        desc(eventStatusLogs.recordedAt),
      )
      .limit(1);

    const fieldStatus = (latestCheckpoint?.statusCode ?? statusCode) as FieldStatus;

    await tx
      .update(events)
      .set({ fieldStatus, updatedAt: new Date() })
      .where(eq(events.id, eventId));

    return {
      updatedDay,
      statusCode,
      occurredAt,
      isManualDatetime,
      fieldStatus,
    };
  });

  const event = await getCoordinatorEventDetail(actor, eventId);
  const stageType = txResult.updatedDay.stageType as EventTeamStageType;

  return {
    success: true,
    eventId,
    dayId: txResult.updatedDay.id,
    checkpoint: input.checkpoint,
    stageType,
    dayNumber: txResult.updatedDay.dayNumber,
    occurredAt: txResult.occurredAt.toISOString(),
    isManualDatetime: txResult.isManualDatetime,
    startedAt: txResult.updatedDay.startedAt?.toISOString() ?? null,
    startedIsManual: txResult.updatedDay.startedIsManual,
    finishedAt: txResult.updatedDay.finishedAt?.toISOString() ?? null,
    finishedIsManual: txResult.updatedDay.finishedIsManual,
    fieldStatus: txResult.fieldStatus,
    statusSummary: event.statusSummary,
    event,
  };
}

export async function createCoordinatorDay(
  actor: CoordinatorActor,
  eventId: string,
  input: CoordinatorDayCreateRequest,
): Promise<CoordinatorDayCreateResponse> {
  const createdDayId = await db.transaction(async (tx) => {
    await assertCoordinatorEventAccess(actor, eventId, {
      executor: tx,
      lock: true,
      requireManage: true,
    });

    const existingDays = await tx
      .select({ dayNumber: eventTeamDays.dayNumber })
      .from(eventTeamDays)
      .where(
        and(
          eq(eventTeamDays.eventId, eventId),
          eq(eventTeamDays.stageType, input.stageType),
        ),
      );
    const nextDayNumber =
      existingDays.reduce((max, row) => Math.max(max, row.dayNumber), 0) + 1;
    const now = new Date();

    const [created] = await tx
      .insert(eventTeamDays)
      .values({
        eventId,
        stageType: input.stageType,
        dayNumber: nextDayNumber,
        workDate: input.workDate,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        addedByCoordinator: true,
        updatedAt: now,
      })
      .returning({ id: eventTeamDays.id });

    if (!created) {
      throw new Error('Unable to create coordinator event team day');
    }

    await renumberStageDays(tx, eventId, input.stageType);

    const [createdDay] = await tx
      .select({ dayNumber: eventTeamDays.dayNumber })
      .from(eventTeamDays)
      .where(eq(eventTeamDays.id, created.id))
      .limit(1);

    const stageLabel = stageLabelFor(input.stageType);
    const scheduleParts = [
      `Data ${formatDateBr(input.workDate)}`,
      input.startTime ? `início ${input.startTime}` : null,
      input.endTime ? `término ${input.endTime}` : null,
    ].filter((value): value is string => Boolean(value));

    await addEventStatusLog(tx, {
      eventId,
      category: 'FIELD_STATUS',
      statusCode: 'FIELD_DAY_ADDED',
      title: `Dia extra de ${stageLabel} adicionado em campo`,
      description: `${scheduleParts.join(' · ')}.`,
      teamDayId: created.id,
      occurredAt: now,
      recordedAt: now,
      isManualDatetime: false,
      recordedByUserId: actor.userId,
    });

    if (!createdDay) {
      throw new Error('Created coordinator event team day could not be loaded');
    }

    return created.id;
  });

  const event = await getCoordinatorEventDetail(actor, eventId);
  const day = event.days.find((item) => item.id === createdDayId);
  if (!day) {
    throw new Error('Created coordinator event team day was not found');
  }

  return { success: true, day, event };
}

async function loadCoordinatorCandidates(
  executor: CoordinatorDb,
  eventId: string,
  workDate: string,
  search?: string,
): Promise<CoordinatorCandidate[]> {
  const rows = await executor
    .select({
      userId: users.id,
      email: users.email,
      personName: people.name,
      personTradeName: people.tradeName,
      personLegalName: people.legalName,
      personIsPf: people.isPf,
      personIsPj: people.isPj,
      functionId: userJobFunctions.id,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      level: userJobFunctions.level,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .innerJoin(
      userJobFunctionAssignments,
      eq(userJobFunctionAssignments.userId, users.id),
    )
    .innerJoin(
      userJobFunctions,
      eq(userJobFunctions.id, userJobFunctionAssignments.jobFunctionId),
    )
    .innerJoin(userJobRoles, eq(userJobRoles.id, userJobFunctions.roleId))
    .where(
      and(
        eq(users.isActive, true),
        eq(userJobFunctions.isActive, true),
        eq(userJobRoles.isActive, true),
        ne(userJobRoles.slug, 'produtor'),
      ),
    )
    .orderBy(asc(userJobRoles.name), asc(userJobFunctions.level));

  const usersById = new Map<
    string,
    { userId: string; name: string; email: string; functions: CoordinatorEligibleFunction[] }
  >();

  for (const row of rows) {
    const existing = usersById.get(row.userId) ?? {
      userId: row.userId,
      name:
        resolveDisplayName({
          name: row.personName,
          tradeName: row.personTradeName,
          legalName: row.personLegalName,
          isPf: row.personIsPf,
          isPj: row.personIsPj,
        }) ?? 'Usuário',
      email: row.email,
      functions: [],
    };
    if (!existing.functions.some((fn) => fn.id === row.functionId)) {
      existing.functions.push({
        id: row.functionId,
        roleName: row.roleName,
        roleSlug: row.roleSlug,
        level: row.level,
        label: formatJobFunctionLabel(row.roleName, row.level),
      });
    }
    usersById.set(row.userId, existing);
  }

  const searchText = search ? normalizeSearchText(search) : undefined;
  const eligibleUsers = [...usersById.values()]
    .map((user) => ({
      ...user,
      functions: [...user.functions].sort(
        (left, right) =>
          compareCatalogReferenceNamesPtBr(
            { name: left.roleName },
            { name: right.roleName },
          ) || left.level - right.level,
      ),
    }))
    .filter((user) => {
      if (!searchText) return true;
      return normalizeSearchText(
        `${user.name} ${user.email} ${user.functions
          .map((fn) => fn.label)
          .join(' ')}`,
      ).includes(searchText);
    })
    .sort(
      (left, right) =>
        compareCatalogReferenceNamesPtBr(left, right) ||
        left.email.localeCompare(right.email),
    );

  const targetId = `__coord_candidate__:${eventId}:${workDate}`;
  const [warningMap, blocksByUser] = await Promise.all([
    computeAgendaWarningsForTargets(
      eligibleUsers.map((user) => ({
        userId: user.userId,
        target: {
          id: targetId,
          eventId,
          workDate,
          startTime: null,
        },
      })),
    ),
    loadScheduleBlocksForUsers(
      executor,
      eligibleUsers.map((user) => user.userId),
      { startDate: workDate, endDate: workDate },
    ),
  ]);

  return eligibleUsers.map((user) => {
    const scheduleBlocks = scheduleBlocksForWorkDate(
      blocksByUser.get(user.userId) ?? [],
      workDate,
    );
    return {
      userId: user.userId,
      name: user.name,
      email: user.email,
      eligibleFunctions: user.functions,
      agendaWarnings: warningMap.get(`${user.userId}|${targetId}`) ?? [],
      isScheduleBlocked: scheduleBlocks.length > 0,
      scheduleBlocks,
    };
  });
}

export async function listCoordinatorCandidates(
  actor: CoordinatorActor,
  eventId: string,
  query: CoordinatorCandidatesQuery,
): Promise<CoordinatorCandidatesResponse> {
  const event = await assertCoordinatorEventAccess(actor, eventId);
  let workDate = query.workDate;

  if (!workDate) {
    const [firstDay] = await db
      .select({ workDate: eventTeamDays.workDate })
      .from(eventTeamDays)
      .where(eq(eventTeamDays.eventId, eventId))
      .orderBy(asc(eventTeamDays.workDate))
      .limit(1);
    workDate = firstDay?.workDate ?? formatDateSaoPaulo(event.eventStartAt);
  }

  const candidates = await loadCoordinatorCandidates(
    db,
    eventId,
    workDate,
    query.search,
  );

  return { candidates, items: candidates };
}

type CoordinatorEligibleFunctionWithFees = CoordinatorEligibleFunction & {
  fixedFeeCents: number;
  travelExtraCents: number;
};

async function loadEligibleFunctionsWithFees(
  executor: CoordinatorDb,
  userId: string,
): Promise<CoordinatorEligibleFunctionWithFees[]> {
  const rows = await executor
    .select({
      id: userJobFunctions.id,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      level: userJobFunctions.level,
      fixedFeeCents: userJobFunctions.fixedFeeCents,
      travelExtraCents: userJobFunctions.travelExtraCents,
    })
    .from(userJobFunctionAssignments)
    .innerJoin(
      userJobFunctions,
      eq(userJobFunctions.id, userJobFunctionAssignments.jobFunctionId),
    )
    .innerJoin(userJobRoles, eq(userJobRoles.id, userJobFunctions.roleId))
    .where(
      and(
        eq(userJobFunctionAssignments.userId, userId),
        eq(userJobFunctions.isActive, true),
        eq(userJobRoles.isActive, true),
        ne(userJobRoles.slug, 'produtor'),
      ),
    )
    .orderBy(asc(userJobRoles.name), asc(userJobFunctions.level));

  const seen = new Set<string>();
  const functions: CoordinatorEligibleFunctionWithFees[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    functions.push({
      id: row.id,
      roleName: row.roleName,
      roleSlug: row.roleSlug,
      level: row.level,
      label: formatJobFunctionLabel(row.roleName, row.level),
      fixedFeeCents: row.fixedFeeCents,
      travelExtraCents: row.travelExtraCents,
    });
  }

  return functions.sort(
    (left, right) =>
      compareCatalogReferenceNamesPtBr(
        { name: left.roleName },
        { name: right.roleName },
      ) || left.level - right.level,
  );
}

export async function createCoordinatorAssignment(
  actor: CoordinatorActor,
  eventId: string,
  dayId: string,
  input: CoordinatorAssignmentCreateRequest,
): Promise<CoordinatorAssignmentCreateResponse> {
  let createdAssignmentId: string | undefined;

  try {
    createdAssignmentId = await db.transaction(async (tx) => {
      const event = await assertCoordinatorEventAccess(actor, eventId, {
        executor: tx,
        lock: true,
        requireManage: true,
      });

      const [day] = await tx
        .select()
        .from(eventTeamDays)
        .where(
          and(eq(eventTeamDays.id, dayId), eq(eventTeamDays.eventId, eventId)),
        )
        .limit(1)
        .for('update');

      if (!day) {
        throw new HttpError(
          404,
          'TEAM_DAY_NOT_FOUND',
          'Dia da etapa não encontrado.',
        );
      }

      const [userRow] = await tx
        .select({
          id: users.id,
          email: users.email,
          isActive: users.isActive,
          personName: people.name,
          personTradeName: people.tradeName,
          personLegalName: people.legalName,
          personIsPf: people.isPf,
          personIsPj: people.isPj,
        })
        .from(users)
        .innerJoin(people, eq(people.id, users.personId))
        .where(eq(users.id, input.userId))
        .limit(1);

      if (!userRow) {
        throw new HttpError(
          400,
          'TEAM_USER_NOT_FOUND',
          'Usuário informado não existe.',
        );
      }
      if (!userRow.isActive) {
        throw new HttpError(
          400,
          'TEAM_USER_INACTIVE',
          'Usuário informado está inativo.',
        );
      }

      const functions = await loadEligibleFunctionsWithFees(
        tx,
        userRow.id,
      );
      if (functions.length === 0) {
        throw new HttpError(
          400,
          'TEAM_USER_NOT_ELIGIBLE',
          'Usuário não possui função ativa elegível para etapas operacionais.',
        );
      }

      const selectedFunction = input.jobFunctionId
        ? (functions.find((fn) => fn.id === input.jobFunctionId) ?? null)
        : (functions[0] ?? null);

      if (!selectedFunction) {
        throw new HttpError(
          400,
          'INVALID_TEAM_FUNCTION',
          'A função selecionada não é elegível para este usuário nesta etapa.',
        );
      }

      const [existing] = await tx
        .select({ id: eventTeamAssignments.id })
        .from(eventTeamAssignments)
        .where(
          and(
            eq(eventTeamAssignments.eventTeamDayId, day.id),
            eq(eventTeamAssignments.userId, userRow.id),
          ),
        )
        .limit(1);

      if (existing) {
        throw new HttpError(
          409,
          'TEAM_ASSIGNMENT_DUPLICATE',
          'Este usuário já está vinculado neste mesmo dia e etapa do evento.',
        );
      }

      const userName =
        resolveDisplayName({
          name: userRow.personName,
          tradeName: userRow.personTradeName,
          legalName: userRow.personLegalName,
          isPf: userRow.personIsPf,
          isPj: userRow.personIsPj,
        }) ?? 'Usuário';

      await assertUserNotScheduleBlockedForWorkDate(tx, {
        userId: userRow.id,
        userName,
        workDate: day.workDate,
      });

      const now = new Date();
      const notes = (input.notes ?? '').trim();

      const [created] = await tx
        .insert(eventTeamAssignments)
        .values({
          eventId,
          eventTeamDayId: day.id,
          userId: userRow.id,
          jobFunctionId: selectedFunction.id,
          roleLabelSnapshot: selectedFunction.label,
          feeCents: selectedFunction.fixedFeeCents,
          travelExtraCents: event.isTravel
            ? selectedFunction.travelExtraCents
            : null,
          otherExtraCents: null,
          notes,
          attendanceStatus: 'PENDING',
          addedByCoordinator: true,
          isTechnicalExecution: false,
          technicalJobRoleId: null,
          attendanceMarkedAt: null,
          attendanceMarkedByUserId: null,
          attendanceNotes: '',
          updatedAt: now,
        })
        .returning({ id: eventTeamAssignments.id });

      if (!created) {
        throw new Error('Unable to create coordinator event team assignment');
      }

      const stageLabel = stageLabelFor(day.stageType);
      await addEventStatusLog(tx, {
        eventId,
        category: 'FIELD_STATUS',
        statusCode: 'FIELD_MEMBER_ADDED',
        title: `Pessoa adicionada em campo: ${userName}`,
        description: `${stageLabel} · Dia ${day.dayNumber} · ${selectedFunction.label} · ${formatDateBr(day.workDate)}.`,
        teamDayId: day.id,
        occurredAt: now,
        recordedAt: now,
        isManualDatetime: false,
        recordedByUserId: actor.userId,
      });

      return created.id;
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'TEAM_ASSIGNMENT_DUPLICATE',
        'Este usuário já está vinculado neste mesmo dia e etapa do evento.',
      );
    }
    throw error;
  }

  const event = await getCoordinatorEventDetail(actor, eventId);
  const day = event.days.find((item) => item.id === dayId);
  const assignment = day?.assignments.find(
    (item) => item.id === createdAssignmentId,
  );

  if (!day || !assignment) {
    throw new Error('Created coordinator assignment was not found');
  }

  return { success: true, assignment, day, event };
}

export async function updateCoordinatorAssignmentAttendance(
  actor: CoordinatorActor,
  eventId: string,
  assignmentId: string,
  input: CoordinatorAttendanceUpdateRequest,
): Promise<CoordinatorAttendanceUpdateResponse> {
  const txResult = await db.transaction(async (tx) => {
    await assertCoordinatorEventAccess(actor, eventId, {
      executor: tx,
      lock: true,
      requireManage: true,
    });

    const [existing] = await tx
      .select({
        assignment: eventTeamAssignments,
        day: eventTeamDays,
        userName: people.name,
        userTradeName: people.tradeName,
        userLegalName: people.legalName,
        userIsPf: people.isPf,
        userIsPj: people.isPj,
      })
      .from(eventTeamAssignments)
      .innerJoin(
        eventTeamDays,
        eq(eventTeamDays.id, eventTeamAssignments.eventTeamDayId),
      )
      .innerJoin(users, eq(users.id, eventTeamAssignments.userId))
      .innerJoin(people, eq(people.id, users.personId))
      .where(
        and(
          eq(eventTeamAssignments.id, assignmentId),
          eq(eventTeamAssignments.eventId, eventId),
          eq(eventTeamDays.eventId, eventId),
        ),
      )
      .limit(1)
      .for('update');

    if (!existing) {
      throw new HttpError(
        404,
        'TEAM_ASSIGNMENT_NOT_FOUND',
        'Vínculo da pessoa na equipe não encontrado.',
      );
    }

    const now = new Date();
    const previousStatus = existing.assignment.attendanceStatus;
    const nextStatus = input.attendanceStatus;
    const isPending = nextStatus === 'PENDING';
    const isAbsent = nextStatus === 'ABSENT';
    const attendanceNotes =
      input.attendanceNotes !== undefined
        ? input.attendanceNotes.trim()
        : existing.assignment.attendanceNotes;

    // Preserva o instante original da presença quando o coordenador apenas
    // edita a observação mantendo o mesmo status. Em transições para
    // PRESENT/ABSENT (ou se o timestamp ainda não existir), registra agora.
    const keepExistingMarkedAt =
      !isPending &&
      previousStatus === nextStatus &&
      existing.assignment.attendanceMarkedAt !== null;
    const attendanceMarkedAt = isPending
      ? null
      : keepExistingMarkedAt
        ? existing.assignment.attendanceMarkedAt
        : now;
    const attendanceMarkedByUserId = isPending
      ? null
      : keepExistingMarkedAt
        ? (existing.assignment.attendanceMarkedByUserId ?? actor.userId)
        : actor.userId;

    const updates: Partial<typeof eventTeamAssignments.$inferInsert> = {
      attendanceStatus: nextStatus,
      attendanceNotes,
      attendanceMarkedAt,
      attendanceMarkedByUserId,
      updatedAt: now,
    };

    if (isAbsent) {
      // Falta zera somente os valores deste vínculo nesta etapa. Outras etapas
      // do mesmo evento permanecem intactas.
      updates.feeCents = 0;
      updates.travelExtraCents = 0;
      updates.otherExtraCents = 0;
    }

    await tx
      .update(eventTeamAssignments)
      .set(updates)
      .where(eq(eventTeamAssignments.id, assignmentId));

    const userName =
      resolveDisplayName({
        name: existing.userName,
        tradeName: existing.userTradeName,
        legalName: existing.userLegalName,
        isPf: existing.userIsPf,
        isPj: existing.userIsPj,
      }) ?? 'Usuário';
    const stageLabel = stageLabelFor(existing.day.stageType);
    const statusLabel = ATTENDANCE_LABELS[input.attendanceStatus];

    await addEventStatusLog(tx, {
      eventId,
      category: 'FIELD_STATUS',
      statusCode: 'ATTENDANCE_UPDATED',
      title: `Presença registrada: ${userName} — ${statusLabel} (${stageLabel} Dia ${existing.day.dayNumber})`,
      description:
        isAbsent
          ? `${attendanceNotes ? `Observação: ${attendanceNotes} · ` : ''}Valores zerados nesta etapa: cachê, viagem e variável.`
          : attendanceNotes
            ? `Observação: ${attendanceNotes}`
            : `Data da etapa: ${formatDateBr(existing.day.workDate)}.`,
      teamDayId: existing.day.id,
      occurredAt: now,
      recordedAt: now,
      isManualDatetime: false,
      recordedByUserId: actor.userId,
    });

    return {
      assignmentId,
      dayId: existing.day.id,
      valuesZeroed: isAbsent,
    };
  });

  const event = await getCoordinatorEventDetail(actor, eventId);
  const day = event.days.find((item) => item.id === txResult.dayId);
  const assignment = day?.assignments.find(
    (item) => item.id === txResult.assignmentId,
  );

  if (!day || !assignment) {
    throw new Error('Updated coordinator assignment was not found');
  }

  return { success: true, assignment, day, event };
}
