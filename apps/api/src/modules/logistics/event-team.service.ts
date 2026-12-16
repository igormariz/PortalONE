import {
  EVENT_TEAM_AGENDA_WARNING_LABELS,
  EVENT_TEAM_STAGE_LABELS,
  formatJobFunctionLabel,
  getPersonDisplayName,
  type EventTeamAgendaWarning,
  type EventTeamAgendaWarningCode,
  type EventTeamAssignment,
  type EventTeamAssignmentCreateRequest,
  type EventTeamAssignmentUpdateRequest,
  type EventTeamCandidate,
  type EventTeamCandidatesQuery,
  type EventTeamCoordinator,
  type EventTeamCoordinatorUpdateRequest,
  type EventTeamDay,
  type EventTeamDayCountsRequest,
  type EventTeamDayCreateRequest,
  type EventTeamDayUpdateRequest,
  type EventTeamEligibleFunction,
  type EventTeamLightSummary,
  type EventTeamResponse,
  type EventTeamStageType,
  type EventTeamSummary,
} from '@portalone/shared';
import { and, asc, count, eq, inArray, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  eventTeamAssignments,
  eventTeamDays,
  events,
  people,
  userJobFunctionAssignments,
  userJobFunctions,
  userJobRoles,
  users,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { compareCatalogReferenceNamesPtBr } from '../../lib/catalog-reference.js';
import { formatEventCode } from '../events/event-lookup.service.js';
import { assertEventLogisticsMutable } from './logistics-shared.service.js';

type EventTeamDb = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete'>;

const STAGE_ORDER: Record<EventTeamStageType, number> = {
  MONTAGEM: 0,
  EXECUCAO: 1,
  DESMONTAGEM: 2,
};

const ASSIGNMENT_TEMP_DAY_NUMBER_OFFSET = 1_000_000;

function stageOrder(stageType: string): number {
  return STAGE_ORDER[stageType as EventTeamStageType] ?? 99;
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

function addDaysIsoDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function stageBaseDate(
  event: Pick<
    typeof events.$inferSelect,
    'eventStartAt' | 'eventEndAt' | 'logisticsDepartureAt' | 'logisticsReturnAt'
  >,
  stageType: EventTeamStageType,
): string {
  if (stageType === 'MONTAGEM') {
    return formatDateSaoPaulo(
      event.logisticsDepartureAt ?? event.eventStartAt,
    );
  }
  if (stageType === 'EXECUCAO') {
    return formatDateSaoPaulo(event.eventStartAt);
  }
  return formatDateSaoPaulo(
    event.logisticsReturnAt ?? event.eventEndAt ?? event.eventStartAt,
  );
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

type UserWithPersonRow = {
  id: string;
  email: string;
  isActive: boolean;
  personName: string | null;
  personTradeName: string | null;
  personLegalName: string | null;
  personIsPf: boolean;
  personIsPj: boolean;
};

function displayNameFromUserRow(row: UserWithPersonRow): string {
  return getPersonDisplayName({
    isPf: row.personIsPf,
    isPj: row.personIsPj,
    name: row.personName,
    tradeName: row.personTradeName,
    legalName: row.personLegalName,
  });
}

async function loadUserWithPerson(
  executor: EventTeamDb,
  userId: string,
): Promise<UserWithPersonRow | null> {
  const [row] = await executor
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
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}

async function loadEligibleFunctions(
  executor: EventTeamDb,
  userId: string,
  mode: 'STAGE' | 'COORDINATOR',
): Promise<EventTeamEligibleFunction[]> {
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
        mode === 'COORDINATOR'
          ? eq(userJobRoles.slug, 'coordenador')
          : ne(userJobRoles.slug, 'produtor'),
      ),
    )
    .orderBy(asc(userJobRoles.name), asc(userJobFunctions.level));

  return rows
    .map((row) => ({
      id: row.id,
      roleName: row.roleName,
      roleSlug: row.roleSlug,
      level: row.level,
      label: formatJobFunctionLabel(row.roleName, row.level),
      fixedFeeCents: row.fixedFeeCents,
      travelExtraCents: row.travelExtraCents,
    }))
    .sort(
      (left, right) =>
        compareCatalogReferenceNamesPtBr(
          { name: left.roleName },
          { name: right.roleName },
        ) || left.level - right.level,
    );
}

type EligibleUser = {
  userId: string;
  email: string;
  name: string;
  functions: EventTeamEligibleFunction[];
};

async function requireEligibleUser(
  executor: EventTeamDb,
  userId: string,
  mode: 'STAGE' | 'COORDINATOR',
  requireActive = true,
): Promise<EligibleUser> {
  const userRow = await loadUserWithPerson(executor, userId);

  if (!userRow) {
    throw new HttpError(400, 'TEAM_USER_NOT_FOUND', 'Usuário informado não existe.');
  }

  if (requireActive && !userRow.isActive) {
    throw new HttpError(400, 'TEAM_USER_INACTIVE', 'Usuário informado está inativo.');
  }

  const functions = await loadEligibleFunctions(executor, userId, mode);

  if (functions.length === 0) {
    throw new HttpError(
      400,
      'TEAM_USER_NOT_ELIGIBLE',
      mode === 'COORDINATOR'
        ? 'Usuário selecionado não possui função ativa do cargo Coordenador.'
        : 'Usuário não possui função ativa elegível para etapas operacionais.',
    );
  }

  return {
    userId: userRow.id,
    email: userRow.email,
    name: displayNameFromUserRow(userRow),
    functions,
  };
}

async function findEventForTeam(
  executor: EventTeamDb,
  eventId: string,
  lock = false,
) {
  const query = executor
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  const [event] = lock ? await query.for('update') : await query;

  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  return event;
}

async function withMutableEvent<T>(
  eventId: string,
  fn: (
    executor: EventTeamDb,
    event: typeof events.$inferSelect,
  ) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const event = await findEventForTeam(tx, eventId, true);
    assertEventLogisticsMutable(event);
    return fn(tx, event);
  });
}

async function renumberEventStageDays(
  executor: EventTeamDb,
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
    );

  if (rows.length === 0) {
    return;
  }

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (!row) continue;
    await executor
      .update(eventTeamDays)
      .set({ dayNumber: ASSIGNMENT_TEMP_DAY_NUMBER_OFFSET + index })
      .where(eq(eventTeamDays.id, row.id));
  }

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (!row) continue;
    await executor
      .update(eventTeamDays)
      .set({ dayNumber: index + 1 })
      .where(eq(eventTeamDays.id, row.id));
  }
}

type AgendaAssignmentRow = {
  userId: string;
  eventId: string;
  eventNumber: number;
  eventName: string;
  eventIsTravel: boolean;
  eventStatus: string;
  eventStartAt: Date;
  workDate: string;
  stageType: string;
};

type AgendaCoordinatorRow = {
  userId: string;
  eventId: string;
  eventNumber: number;
  eventName: string;
  eventIsTravel: boolean;
  eventStatus: string;
  eventStartAt: Date;
};

type AgendaEventInfo = {
  id: string;
  eventNumber: number;
  name: string;
  isTravel: boolean;
  status: string;
  eventStartAt: Date;
  range: { minDate: string; maxDate: string };
};

function eventAgendaLabel(event: { eventNumber: number; name: string }): string {
  return `${formatEventCode(event.eventNumber)} · ${event.name}`;
}

async function computeAgendaWarningsForTargets(
  targets: Array<{ userId: string; workDate: string }>,
  currentEventId: string,
): Promise<Map<string, EventTeamAgendaWarning[]>> {
  const result = new Map<string, EventTeamAgendaWarning[]>();
  const uniqueUserIds = [...new Set(targets.map((target) => target.userId))];

  if (uniqueUserIds.length === 0) {
    return result;
  }

  const assignmentRows: AgendaAssignmentRow[] = await db
    .select({
      userId: eventTeamAssignments.userId,
      eventId: events.id,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventIsTravel: events.isTravel,
      eventStatus: events.status,
      eventStartAt: events.eventStartAt,
      workDate: eventTeamDays.workDate,
      stageType: eventTeamDays.stageType,
    })
    .from(eventTeamAssignments)
    .innerJoin(
      eventTeamDays,
      eq(eventTeamDays.id, eventTeamAssignments.eventTeamDayId),
    )
    .innerJoin(events, eq(events.id, eventTeamAssignments.eventId))
    .where(
      and(
        inArray(eventTeamAssignments.userId, uniqueUserIds),
        ne(events.status, 'CANCELADO'),
      ),
    );

  const coordinatorRows: AgendaCoordinatorRow[] = await db
    .select({
      userId: sql<string>`${events.coordinatorUserId}`,
      eventId: events.id,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventIsTravel: events.isTravel,
      eventStatus: events.status,
      eventStartAt: events.eventStartAt,
    })
    .from(events)
    .where(
      and(
        inArray(events.coordinatorUserId, uniqueUserIds),
        ne(events.status, 'CANCELADO'),
      ),
    );

  const involvedEventIds = [
    ...new Set([
      ...assignmentRows.map((row) => row.eventId),
      ...coordinatorRows.map((row) => row.eventId),
    ]),
  ];

  const rangeRows =
    involvedEventIds.length > 0
      ? await db
          .select({
            eventId: eventTeamDays.eventId,
            minDate: sql<string>`min(${eventTeamDays.workDate})`,
            maxDate: sql<string>`max(${eventTeamDays.workDate})`,
          })
          .from(eventTeamDays)
          .where(inArray(eventTeamDays.eventId, involvedEventIds))
          .groupBy(eventTeamDays.eventId)
      : [];

  const rangeByEventId = new Map(
    rangeRows.map((row) => [
      row.eventId,
      { minDate: row.minDate, maxDate: row.maxDate },
    ]),
  );

  const eventInfoById = new Map<string, AgendaEventInfo>();
  function registerEvent(row: {
    eventId: string;
    eventNumber: number;
    eventName: string;
    eventIsTravel: boolean;
    eventStatus: string;
    eventStartAt: Date;
  }) {
    if (eventInfoById.has(row.eventId)) return;
    const range = rangeByEventId.get(row.eventId) ?? {
      minDate: formatDateSaoPaulo(row.eventStartAt),
      maxDate: formatDateSaoPaulo(row.eventStartAt),
    };
    eventInfoById.set(row.eventId, {
      id: row.eventId,
      eventNumber: row.eventNumber,
      name: row.eventName,
      isTravel: row.eventIsTravel,
      status: row.eventStatus,
      eventStartAt: row.eventStartAt,
      range,
    });
  }

  for (const row of assignmentRows) registerEvent(row);
  for (const row of coordinatorRows) registerEvent(row);

  const assignedEventIdsByUser = new Map<string, Set<string>>();
  for (const row of assignmentRows) {
    const set = assignedEventIdsByUser.get(row.userId) ?? new Set<string>();
    set.add(row.eventId);
    assignedEventIdsByUser.set(row.userId, set);
  }

  const coordinatorEventIdsByUser = new Map<string, Set<string>>();
  for (const row of coordinatorRows) {
    const set = coordinatorEventIdsByUser.get(row.userId) ?? new Set<string>();
    set.add(row.eventId);
    coordinatorEventIdsByUser.set(row.userId, set);
  }

  for (const target of targets) {
    const warnings: EventTeamAgendaWarning[] = [];
    const seen = new Set<string>();

    const pushWarning = (
      code: EventTeamAgendaWarningCode,
      details: string,
    ) => {
      const key = `${code}|${details}`;
      if (seen.has(key)) return;
      seen.add(key);
      warnings.push({
        code,
        label: EVENT_TEAM_AGENDA_WARNING_LABELS[code],
        details,
      });
    };

    const eventIncludesDate = (eventInfo: AgendaEventInfo): boolean =>
      eventInfo.range.minDate <= target.workDate &&
      target.workDate <= eventInfo.range.maxDate;

    const userEventIds = new Set([
      ...(assignedEventIdsByUser.get(target.userId) ?? []),
      ...(coordinatorEventIdsByUser.get(target.userId) ?? []),
    ]);

    const sortedEventInfos = [...userEventIds]
      .map((eventId) => eventInfoById.get(eventId))
      .filter((info): info is AgendaEventInfo => Boolean(info))
      .sort(
        (left, right) =>
          left.eventNumber - right.eventNumber ||
          left.id.localeCompare(right.id),
      );

    // 1) IN_TRAVEL — outro evento de viagem cuja janela de etapas inclui a data.
    for (const info of sortedEventInfos) {
      if (info.id === currentEventId) continue;
      if (!info.isTravel || info.status === 'CANCELADO') continue;
      if (!eventIncludesDate(info)) continue;
      pushWarning(
        'IN_TRAVEL',
        `Viagem no evento ${eventAgendaLabel(info)}`,
      );
    }

    // 2) WORKED_PREVIOUS_DAY — etapa de execução/desmontagem no dia anterior.
    const previousDate = addDaysIsoDate(target.workDate, -1);
    const previousDayRows = assignmentRows
      .filter(
        (row) =>
          row.userId === target.userId &&
          row.workDate === previousDate &&
          (row.stageType === 'EXECUCAO' || row.stageType === 'DESMONTAGEM'),
      )
      .sort(
        (left, right) =>
          left.eventNumber - right.eventNumber ||
          stageOrder(left.stageType) - stageOrder(right.stageType) ||
          left.workDate.localeCompare(right.workDate),
      );

    for (const row of previousDayRows) {
      const stageType = row.stageType as EventTeamStageType;
      const stageLabel =
        EVENT_TEAM_STAGE_LABELS[stageType] ?? row.stageType;
      pushWarning(
        'WORKED_PREVIOUS_DAY',
        `Trabalhou em ${stageLabel} (${row.stageType}) no evento ${eventAgendaLabel({
          eventNumber: row.eventNumber,
          name: row.eventName,
        })}`,
      );
    }

    // 3) SAME_DAY_OTHER_EVENT — outro evento no mesmo dia.
    const sameDayRows = assignmentRows
      .filter(
        (row) =>
          row.userId === target.userId &&
          row.workDate === target.workDate &&
          row.eventId !== currentEventId,
      )
      .sort(
        (left, right) =>
          left.eventNumber - right.eventNumber ||
          stageOrder(left.stageType) - stageOrder(right.stageType),
      );

    for (const row of sameDayRows) {
      const stageType = row.stageType as EventTeamStageType;
      const stageLabel =
        EVENT_TEAM_STAGE_LABELS[stageType] ?? row.stageType;
      pushWarning(
        'SAME_DAY_OTHER_EVENT',
        `${stageLabel} (${row.stageType}) no evento ${eventAgendaLabel({
          eventNumber: row.eventNumber,
          name: row.eventName,
        })}`,
      );
    }

    for (const info of sortedEventInfos) {
      if (info.id === currentEventId) continue;
      if (
        !(coordinatorEventIdsByUser.get(target.userId)?.has(info.id) ?? false)
      ) {
        continue;
      }
      if (!eventIncludesDate(info)) continue;
      pushWarning(
        'SAME_DAY_OTHER_EVENT',
        `Coordenação no evento ${eventAgendaLabel(info)}`,
      );
    }

    result.set(`${target.userId}|${target.workDate}`, warnings);
  }

  return result;
}

function findAssignmentInTeam(
  team: EventTeamResponse,
  assignmentId: string,
): EventTeamAssignment | null {
  for (const day of team.days) {
    const assignment = day.assignments.find((item) => item.id === assignmentId);
    if (assignment) return assignment;
  }
  return null;
}

export async function getEventTeam(eventId: string): Promise<EventTeamResponse> {
  const ownerUser = alias(users, 'team_owner_user');
  const ownerPerson = alias(people, 'team_owner_person');
  const coordinatorUser = alias(users, 'team_coordinator_user');
  const coordinatorPerson = alias(people, 'team_coordinator_person');
  const coordinatorFunction = alias(userJobFunctions, 'team_coordinator_function');
  const coordinatorRole = alias(userJobRoles, 'team_coordinator_role');

  const [eventRow] = await db
    .select({
      event: events,
      ownerEmail: ownerUser.email,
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
      coordinatorFunctionLevel: coordinatorFunction.level,
      coordinatorRoleName: coordinatorRole.name,
    })
    .from(events)
    .innerJoin(ownerUser, eq(ownerUser.id, events.ownerUserId))
    .innerJoin(ownerPerson, eq(ownerPerson.id, ownerUser.personId))
    .leftJoin(coordinatorUser, eq(coordinatorUser.id, events.coordinatorUserId))
    .leftJoin(
      coordinatorPerson,
      eq(coordinatorPerson.id, coordinatorUser.personId),
    )
    .leftJoin(
      coordinatorFunction,
      eq(coordinatorFunction.id, events.coordinatorJobFunctionId),
    )
    .leftJoin(
      coordinatorRole,
      eq(coordinatorRole.id, coordinatorFunction.roleId),
    )
    .where(eq(events.id, eventId))
    .limit(1);

  if (!eventRow) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const dayRows = await db
    .select()
    .from(eventTeamDays)
    .where(eq(eventTeamDays.eventId, eventId));

  const assignmentRows = await db
    .select({
      assignment: eventTeamAssignments,
      dayId: eventTeamDays.id,
      workDate: eventTeamDays.workDate,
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
    .where(eq(eventTeamAssignments.eventId, eventId));

  const warningMap = await computeAgendaWarningsForTargets(
    assignmentRows.map((row) => ({
      userId: row.assignment.userId,
      workDate: row.workDate,
    })),
    eventId,
  );

  const assignmentsByDay = new Map<string, EventTeamAssignment[]>();
  for (const row of assignmentRows) {
    const userName = getPersonDisplayName({
      isPf: row.userIsPf,
      isPj: row.userIsPj,
      name: row.userName,
      tradeName: row.userTradeName,
      legalName: row.userLegalName,
    });
    const assignment: EventTeamAssignment = {
      id: row.assignment.id,
      userId: row.assignment.userId,
      userName,
      jobFunctionId: row.assignment.jobFunctionId,
      roleLabel: row.assignment.roleLabelSnapshot,
      feeCents: row.assignment.feeCents,
      travelExtraCents: row.assignment.travelExtraCents,
      otherExtraCents: row.assignment.otherExtraCents,
      attendanceStatus:
        row.assignment.attendanceStatus as EventTeamAssignment['attendanceStatus'],
      agendaWarnings:
        warningMap.get(`${row.assignment.userId}|${row.workDate}`) ?? [],
    };
    const list = assignmentsByDay.get(row.dayId) ?? [];
    list.push(assignment);
    assignmentsByDay.set(row.dayId, list);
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
      left.workDate.localeCompare(right.workDate) ||
      left.dayNumber - right.dayNumber ||
      stageOrder(left.stageType) - stageOrder(right.stageType) ||
      left.createdAt.getTime() - right.createdAt.getTime(),
  );

  const days: EventTeamDay[] = sortedDays.map((day) => ({
    id: day.id,
    stageType: day.stageType as EventTeamStageType,
    dayNumber: day.dayNumber,
    workDate: day.workDate,
    startTime: day.startTime,
    endTime: day.endTime,
    assignments: assignmentsByDay.get(day.id) ?? [],
  }));

  const coordinator: EventTeamCoordinator | null = eventRow.event
    .coordinatorUserId
    ? {
        userId: eventRow.event.coordinatorUserId,
        userName:
          eventRow.coordinatorName !== null
            ? getPersonDisplayName({
                isPf: eventRow.coordinatorIsPf ?? false,
                isPj: eventRow.coordinatorIsPj ?? false,
                name: eventRow.coordinatorName,
                tradeName: eventRow.coordinatorTradeName,
                legalName: eventRow.coordinatorLegalName,
              })
            : 'Usuário',
        jobFunctionId: eventRow.event.coordinatorJobFunctionId,
        roleLabel:
          eventRow.coordinatorRoleName && eventRow.coordinatorFunctionLevel
            ? formatJobFunctionLabel(
                eventRow.coordinatorRoleName,
                eventRow.coordinatorFunctionLevel,
              )
            : '',
        feeCents: eventRow.event.coordinatorFeeCents,
      }
    : null;

  const uniqueUserIds = new Set(
    assignmentRows.map((row) => row.assignment.userId),
  );
  const montagemDays = days.filter((day) => day.stageType === 'MONTAGEM').length;
  const execucaoDays = days.filter((day) => day.stageType === 'EXECUCAO').length;
  const desmontagemDays = days.filter(
    (day) => day.stageType === 'DESMONTAGEM',
  ).length;

  let stageFeesCents = 0;
  let travelExtrasCents = 0;
  let otherExtrasCents = 0;
  for (const row of assignmentRows) {
    stageFeesCents += row.assignment.feeCents ?? 0;
    travelExtrasCents += row.assignment.travelExtraCents ?? 0;
    otherExtrasCents += row.assignment.otherExtraCents ?? 0;
  }
  const summary: EventTeamSummary = {
    montagemDays,
    execucaoDays,
    desmontagemDays,
    teamMembersCount: uniqueUserIds.size,
    uniqueMembersCount: uniqueUserIds.size,
    hasTeam:
      eventRow.event.coordinatorUserId !== null || uniqueUserIds.size > 0,
    coordinatorFeeCents: eventRow.event.coordinatorFeeCents ?? 0,
    stageFeesCents,
    travelExtrasCents,
    otherExtrasCents,
    grandTotalCents:
      (eventRow.event.coordinatorFeeCents ?? 0) +
      stageFeesCents +
      travelExtrasCents +
      otherExtrasCents,
  };

  const producer = {
    id: eventRow.event.ownerUserId,
    userId: eventRow.event.ownerUserId,
    name: getPersonDisplayName({
      isPf: eventRow.ownerIsPf,
      isPj: eventRow.ownerIsPj,
      name: eventRow.ownerName,
      tradeName: eventRow.ownerTradeName,
      legalName: eventRow.ownerLegalName,
    }),
    email: eventRow.ownerEmail,
  };

  return {
    producer,
    isTravel: eventRow.event.isTravel,
    coordinator,
    days,
    summary,
  };
}

export async function getEventTeamLightSummaries(
  eventIds: string[],
): Promise<Map<string, EventTeamLightSummary>> {
  const uniqueEventIds = [...new Set(eventIds)];
  const result = new Map<string, EventTeamLightSummary>();

  if (uniqueEventIds.length === 0) {
    return result;
  }

  const coordinatorUser = alias(users, 'team_light_coordinator_user');
  const coordinatorPerson = alias(people, 'team_light_coordinator_person');

  const [eventRows, dayCountRows, memberCountRows] = await Promise.all([
    db
      .select({
        id: events.id,
        coordinatorUserId: events.coordinatorUserId,
        coordinatorName: coordinatorPerson.name,
        coordinatorTradeName: coordinatorPerson.tradeName,
        coordinatorLegalName: coordinatorPerson.legalName,
        coordinatorIsPf: coordinatorPerson.isPf,
        coordinatorIsPj: coordinatorPerson.isPj,
      })
      .from(events)
      .leftJoin(coordinatorUser, eq(coordinatorUser.id, events.coordinatorUserId))
      .leftJoin(
        coordinatorPerson,
        eq(coordinatorPerson.id, coordinatorUser.personId),
      )
      .where(inArray(events.id, uniqueEventIds)),
    db
      .select({
        eventId: eventTeamDays.eventId,
        value: count(),
      })
      .from(eventTeamDays)
      .where(inArray(eventTeamDays.eventId, uniqueEventIds))
      .groupBy(eventTeamDays.eventId),
    db
      .select({
        eventId: eventTeamAssignments.eventId,
        value: sql<number>`count(distinct ${eventTeamAssignments.userId})::int`,
      })
      .from(eventTeamAssignments)
      .where(inArray(eventTeamAssignments.eventId, uniqueEventIds))
      .groupBy(eventTeamAssignments.eventId),
  ]);

  const dayCountByEvent = new Map(
    dayCountRows.map((row) => [row.eventId, Number(row.value)]),
  );
  const memberCountByEvent = new Map(
    memberCountRows.map((row) => [row.eventId, Number(row.value)]),
  );

  for (const eventId of uniqueEventIds) {
    const eventRow = eventRows.find((row) => row.id === eventId);
    const coordinatorName =
      eventRow?.coordinatorUserId && eventRow.coordinatorName !== null
        ? getPersonDisplayName({
            isPf: eventRow.coordinatorIsPf ?? false,
            isPj: eventRow.coordinatorIsPj ?? false,
            name: eventRow.coordinatorName,
            tradeName: eventRow.coordinatorTradeName,
            legalName: eventRow.coordinatorLegalName,
          })
        : null;
    const teamDaysCount = dayCountByEvent.get(eventId) ?? 0;
    const teamMembersCount = memberCountByEvent.get(eventId) ?? 0;

    result.set(eventId, {
      hasTeam: Boolean(eventRow?.coordinatorUserId) || teamMembersCount > 0,
      coordinatorName,
      teamDaysCount,
      teamMembersCount,
    });
  }

  return result;
}

export async function updateEventTeamCoordinator(
  eventId: string,
  input: EventTeamCoordinatorUpdateRequest,
): Promise<EventTeamResponse> {
  await withMutableEvent(eventId, async (tx, event) => {
    let coordinatorUserId: string | null = input.coordinatorUserId;
    let coordinatorJobFunctionId: string | null = null;
    let coordinatorFeeCents: number | null = null;

    if (coordinatorUserId) {
      const user = await requireEligibleUser(tx, coordinatorUserId, 'COORDINATOR');
      const selectedFunction = input.coordinatorJobFunctionId
        ? user.functions.find(
            (fn) => fn.id === input.coordinatorJobFunctionId,
          ) ?? null
        : user.functions[0] ?? null;

      if (!selectedFunction) {
        throw new HttpError(
          400,
          'INVALID_COORDINATOR_FUNCTION',
          'A função selecionada não pertence ao cargo Coordenador deste usuário.',
        );
      }

      coordinatorUserId = user.userId;
      coordinatorJobFunctionId = selectedFunction.id;

      if (input.coordinatorFeeCents !== undefined) {
        coordinatorFeeCents = input.coordinatorFeeCents;
      } else if (
        event.coordinatorUserId === user.userId &&
        event.coordinatorJobFunctionId === selectedFunction.id &&
        event.coordinatorFeeCents !== null
      ) {
        coordinatorFeeCents = event.coordinatorFeeCents;
      } else {
        coordinatorFeeCents = selectedFunction.fixedFeeCents;
      }
    }

    await tx
      .update(events)
      .set({
        coordinatorUserId,
        coordinatorJobFunctionId,
        coordinatorFeeCents,
        updatedAt: new Date(),
      })
      .where(eq(events.id, eventId));
  });

  return getEventTeam(eventId);
}

export async function updateEventTeamDayCounts(
  eventId: string,
  input: EventTeamDayCountsRequest,
): Promise<EventTeamResponse> {
  await withMutableEvent(eventId, async (tx, event) => {
    const stageInputs: Array<[EventTeamStageType, number | undefined]> = [
      ['MONTAGEM', input.montagem],
      ['EXECUCAO', input.execucao],
      ['DESMONTAGEM', input.desmontagem],
    ];

    for (const [stageType, desired] of stageInputs) {
      if (desired === undefined) continue;

      const days = await tx
        .select({
          id: eventTeamDays.id,
          workDate: eventTeamDays.workDate,
          dayNumber: eventTeamDays.dayNumber,
        })
        .from(eventTeamDays)
        .where(
          and(
            eq(eventTeamDays.eventId, eventId),
            eq(eventTeamDays.stageType, stageType),
          ),
        )
        .orderBy(asc(eventTeamDays.workDate), asc(eventTeamDays.dayNumber));

      if (desired > days.length) {
        const baseDate = stageBaseDate(event, stageType);
        const maxDayNumber = days.reduce(
          (max, row) => Math.max(max, row.dayNumber),
          0,
        );
        const lastDate = days[days.length - 1]?.workDate;
        let nextDate = lastDate
          ? addDaysIsoDate(lastDate, 1)
          : baseDate;
        const toCreate = desired - days.length;

        for (let index = 0; index < toCreate; index += 1) {
          await tx.insert(eventTeamDays).values({
            eventId,
            stageType,
            dayNumber: maxDayNumber + index + 1,
            workDate: lastDate
              ? nextDate
              : addDaysIsoDate(baseDate, index),
            startTime: null,
            endTime: null,
            addedByCoordinator: false,
            updatedAt: new Date(),
          });
          nextDate = addDaysIsoDate(nextDate, 1);
        }
      } else if (desired < days.length) {
        const remaining = [...days];
        for (
          let index = remaining.length - 1;
          index >= 0 && remaining.length > desired;
          index -= 1
        ) {
          const day = remaining[index];
          if (!day) continue;
          const [usage] = await tx
            .select({ value: count() })
            .from(eventTeamAssignments)
            .where(eq(eventTeamAssignments.eventTeamDayId, day.id));
          if (Number(usage?.value ?? 0) === 0) {
            await tx
              .delete(eventTeamDays)
              .where(eq(eventTeamDays.id, day.id));
            remaining.splice(index, 1);
          }
        }
      }

      await renumberEventStageDays(tx, eventId, stageType);
    }
  });

  return getEventTeam(eventId);
}

export async function createEventTeamDay(
  eventId: string,
  input: EventTeamDayCreateRequest,
): Promise<{ team: EventTeamResponse; day: EventTeamDay }> {
  let createdDayId: string | undefined;

  await withMutableEvent(eventId, async (tx) => {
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

    const [created] = await tx
      .insert(eventTeamDays)
      .values({
        eventId,
        stageType: input.stageType,
        dayNumber: nextDayNumber,
        workDate: input.workDate,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        addedByCoordinator: false,
        updatedAt: new Date(),
      })
      .returning({ id: eventTeamDays.id });

    if (!created) {
      throw new Error('Unable to create event team day');
    }

    createdDayId = created.id;
    await renumberEventStageDays(tx, eventId, input.stageType);
  });

  const team = await getEventTeam(eventId);
  const day = team.days.find((item) => item.id === createdDayId);
  if (!day) {
    throw new Error('Created event team day could not be loaded');
  }
  return { team, day };
}

export async function updateEventTeamDay(
  eventId: string,
  dayId: string,
  input: EventTeamDayUpdateRequest,
): Promise<{ team: EventTeamResponse; day: EventTeamDay }> {
  let updatedStageType: EventTeamStageType | undefined;

  await withMutableEvent(eventId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(eventTeamDays)
      .where(
        and(eq(eventTeamDays.id, dayId), eq(eventTeamDays.eventId, eventId)),
      )
      .limit(1);

    if (!existing) {
      throw new HttpError(
        404,
        'TEAM_DAY_NOT_FOUND',
        'Dia da equipe não encontrado.',
      );
    }

    updatedStageType = existing.stageType as EventTeamStageType;
    const updates: Partial<typeof eventTeamDays.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.workDate !== undefined) updates.workDate = input.workDate;
    if (input.startTime !== undefined) updates.startTime = input.startTime;
    if (input.endTime !== undefined) updates.endTime = input.endTime;

    await tx
      .update(eventTeamDays)
      .set(updates)
      .where(eq(eventTeamDays.id, dayId));

    if (input.workDate !== undefined) {
      await renumberEventStageDays(tx, eventId, updatedStageType);
    }
  });

  const team = await getEventTeam(eventId);
  const day = team.days.find((item) => item.id === dayId);
  if (!day) {
    throw new Error('Updated event team day could not be loaded');
  }
  return { team, day };
}

export async function deleteEventTeamDay(
  eventId: string,
  dayId: string,
): Promise<EventTeamResponse> {
  await withMutableEvent(eventId, async (tx) => {
    const [existing] = await tx
      .select({
        id: eventTeamDays.id,
        stageType: eventTeamDays.stageType,
      })
      .from(eventTeamDays)
      .where(
        and(eq(eventTeamDays.id, dayId), eq(eventTeamDays.eventId, eventId)),
      )
      .limit(1);

    if (!existing) {
      throw new HttpError(
        404,
        'TEAM_DAY_NOT_FOUND',
        'Dia da equipe não encontrado.',
      );
    }

    await tx.delete(eventTeamDays).where(eq(eventTeamDays.id, dayId));
    await renumberEventStageDays(
      tx,
      eventId,
      existing.stageType as EventTeamStageType,
    );
  });

  return getEventTeam(eventId);
}

export async function createEventTeamAssignment(
  eventId: string,
  dayId: string,
  input: EventTeamAssignmentCreateRequest,
): Promise<{ team: EventTeamResponse; assignment: EventTeamAssignment }> {
  let createdAssignmentId: string | undefined;

  try {
    await withMutableEvent(eventId, async (tx, event) => {
      const [day] = await tx
        .select()
        .from(eventTeamDays)
        .where(
          and(eq(eventTeamDays.id, dayId), eq(eventTeamDays.eventId, eventId)),
        )
        .limit(1);

      if (!day) {
        throw new HttpError(
          404,
          'TEAM_DAY_NOT_FOUND',
          'Dia da equipe não encontrado.',
        );
      }

      const user = await requireEligibleUser(tx, input.userId, 'STAGE');
      const selectedFunction = input.jobFunctionId
        ? user.functions.find((fn) => fn.id === input.jobFunctionId) ?? null
        : user.functions[0] ?? null;

      if (!selectedFunction) {
        throw new HttpError(
          400,
          'INVALID_TEAM_FUNCTION',
          'A função selecionada não é elegível para este usuário nesta etapa.',
        );
      }

      const feeCents =
        input.feeCents !== undefined
          ? input.feeCents
          : selectedFunction.fixedFeeCents;
      const travelExtraCents =
        input.travelExtraCents !== undefined
          ? input.travelExtraCents
          : event.isTravel
            ? selectedFunction.travelExtraCents
            : null;
      const otherExtraCents =
        input.otherExtraCents !== undefined ? input.otherExtraCents : null;

      const [created] = await tx
        .insert(eventTeamAssignments)
        .values({
          eventId,
          eventTeamDayId: day.id,
          userId: user.userId,
          jobFunctionId: selectedFunction.id,
          roleLabelSnapshot: selectedFunction.label,
          feeCents,
          travelExtraCents,
          otherExtraCents,
          attendanceStatus: 'PENDING',
          addedByCoordinator: false,
          updatedAt: new Date(),
        })
        .returning({ id: eventTeamAssignments.id });

      if (!created) {
        throw new Error('Unable to create event team assignment');
      }

      createdAssignmentId = created.id;
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }

    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'TEAM_ASSIGNMENT_DUPLICATE',
        'Este usuário já está vinculado neste mesmo dia e etapa do evento.',
      );
    }

    throw error;
  }

  const team = await getEventTeam(eventId);
  const assignment = createdAssignmentId
    ? findAssignmentInTeam(team, createdAssignmentId)
    : null;

  if (!assignment) {
    throw new Error('Created event team assignment could not be loaded');
  }

  return { team, assignment };
}

export async function updateEventTeamAssignment(
  eventId: string,
  assignmentId: string,
  input: EventTeamAssignmentUpdateRequest,
): Promise<{ team: EventTeamResponse; assignment: EventTeamAssignment }> {
  await withMutableEvent(eventId, async (tx) => {
    const [existing] = await tx
      .select({
        assignment: eventTeamAssignments,
        day: eventTeamDays,
      })
      .from(eventTeamAssignments)
      .innerJoin(
        eventTeamDays,
        eq(eventTeamDays.id, eventTeamAssignments.eventTeamDayId),
      )
      .where(
        and(
          eq(eventTeamAssignments.id, assignmentId),
          eq(eventTeamAssignments.eventId, eventId),
          eq(eventTeamDays.eventId, eventId),
        ),
      )
      .limit(1);

    if (!existing) {
      throw new HttpError(
        404,
        'TEAM_ASSIGNMENT_NOT_FOUND',
        'Vínculo da pessoa na equipe não encontrado.',
      );
    }

    const updates: Partial<typeof eventTeamAssignments.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.jobFunctionId !== undefined) {
      if (input.jobFunctionId === null) {
        updates.jobFunctionId = null;
      } else {
        const user = await requireEligibleUser(
          tx,
          existing.assignment.userId,
          'STAGE',
          false,
        );
        const selectedFunction =
          user.functions.find((fn) => fn.id === input.jobFunctionId) ?? null;
        if (!selectedFunction) {
          throw new HttpError(
            400,
            'INVALID_TEAM_FUNCTION',
            'A função selecionada não é elegível para este usuário nesta etapa.',
          );
        }
        updates.jobFunctionId = selectedFunction.id;
        updates.roleLabelSnapshot = selectedFunction.label;
      }
    }

    if (input.feeCents !== undefined) updates.feeCents = input.feeCents;
    if (input.travelExtraCents !== undefined) {
      updates.travelExtraCents = input.travelExtraCents;
    }
    if (input.otherExtraCents !== undefined) {
      updates.otherExtraCents = input.otherExtraCents;
    }

    await tx
      .update(eventTeamAssignments)
      .set(updates)
      .where(eq(eventTeamAssignments.id, assignmentId));
  });

  const team = await getEventTeam(eventId);
  const assignment = findAssignmentInTeam(team, assignmentId);
  if (!assignment) {
    throw new Error('Updated event team assignment could not be loaded');
  }
  return { team, assignment };
}

export async function deleteEventTeamAssignment(
  eventId: string,
  assignmentId: string,
): Promise<EventTeamResponse> {
  await withMutableEvent(eventId, async (tx) => {
    const [existing] = await tx
      .select({ id: eventTeamAssignments.id })
      .from(eventTeamAssignments)
      .where(
        and(
          eq(eventTeamAssignments.id, assignmentId),
          eq(eventTeamAssignments.eventId, eventId),
        ),
      )
      .limit(1);

    if (!existing) {
      throw new HttpError(
        404,
        'TEAM_ASSIGNMENT_NOT_FOUND',
        'Vínculo da pessoa na equipe não encontrado.',
      );
    }

    await tx
      .delete(eventTeamAssignments)
      .where(eq(eventTeamAssignments.id, assignmentId));
  });

  return getEventTeam(eventId);
}

export async function listEventTeamCandidates(
  query: EventTeamCandidatesQuery,
): Promise<EventTeamCandidate[]> {
  const event = await findEventForTeam(db, query.eventId);
  let effectiveWorkDate = query.workDate;

  if (!effectiveWorkDate) {
    if (query.mode === 'STAGE') {
      throw new HttpError(
        400,
        'WORK_DATE_REQUIRED',
        'Informe a data de trabalho para consultar a agenda de pessoas.',
      );
    }

    const [firstDay] = await db
      .select({ workDate: eventTeamDays.workDate })
      .from(eventTeamDays)
      .where(eq(eventTeamDays.eventId, query.eventId))
      .orderBy(asc(eventTeamDays.workDate))
      .limit(1);

    effectiveWorkDate =
      firstDay?.workDate ?? formatDateSaoPaulo(event.eventStartAt);
  }

  const rows = await db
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
      fixedFeeCents: userJobFunctions.fixedFeeCents,
      travelExtraCents: userJobFunctions.travelExtraCents,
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
        query.mode === 'COORDINATOR'
          ? eq(userJobRoles.slug, 'coordenador')
          : ne(userJobRoles.slug, 'produtor'),
      ),
    )
    .orderBy(asc(userJobRoles.name), asc(userJobFunctions.level));

  const usersById = new Map<
    string,
    {
      userId: string;
      name: string;
      email: string;
      functions: EventTeamEligibleFunction[];
    }
  >();

  for (const row of rows) {
    const existing = usersById.get(row.userId) ?? {
      userId: row.userId,
      name: getPersonDisplayName({
        isPf: row.personIsPf,
        isPj: row.personIsPj,
        name: row.personName,
        tradeName: row.personTradeName,
        legalName: row.personLegalName,
      }),
      email: row.email,
      functions: [],
    };
    existing.functions.push({
      id: row.functionId,
      roleName: row.roleName,
      roleSlug: row.roleSlug,
      level: row.level,
      label: formatJobFunctionLabel(row.roleName, row.level),
      fixedFeeCents: row.fixedFeeCents,
      travelExtraCents: row.travelExtraCents,
    });
    usersById.set(row.userId, existing);
  }

  const searchText = query.search
    ? normalizeSearchText(query.search)
    : undefined;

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

  const warningMap = await computeAgendaWarningsForTargets(
    eligibleUsers.map((user) => ({
      userId: user.userId,
      workDate: effectiveWorkDate!,
    })),
    query.eventId,
  );

  return eligibleUsers.map((user) => ({
    userId: user.userId,
    name: user.name,
    email: user.email,
    eligibleFunctions: user.functions,
    agendaWarnings: warningMap.get(`${user.userId}|${effectiveWorkDate}`) ?? [],
  }));
}
