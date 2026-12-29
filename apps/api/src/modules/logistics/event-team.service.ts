import {
  computeAttendanceLateInfo,
  formatJobFunctionLabel,
  getPersonDisplayName,
  type EventTeamAgendaWarning,
  type EventTeamAssignment,
  type EventTeamAssignmentCreateRequest,
  type EventTeamAssignmentUpdateRequest,
  type EventTeamBoardAssignment,
  type EventTeamBoardDay,
  type EventTeamBoardEvent,
  type EventTeamBoardQuery,
  type EventTeamBoardResponse,
  type EventTeamCandidate,
  type EventTeamCandidatesQuery,
  type EventTeamCoordinator,
  type EventTeamCoordinatorUpdateRequest,
  type EventTeamDay,
  type EventTeamDayCountsRequest,
  type EventTeamDayCreateRequest,
  type EventTeamDayUpdateRequest,
  type EventTeamEligibleFunction,
  type EventTeamEventLineOption,
  type EventTeamLightSummary,
  type EventTeamPickerCandidate,
  type EventTeamPickerQuery,
  type EventTeamPickerResponse,
  type EventTeamPickerStageStatus,
  type EventTeamResponse,
  type EventTeamStageType,
  type EventTeamSummary,
  type EventTeamTechnicalExecutionSyncPayload,
  type EventTeamTechnicalExecutionUser,
  type LogisticsTeamSuggestedTeam,
  type ScheduleBlockConflict,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  eq,
  gte,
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
  crmEventComplexities,
  crmEventLines,
  crmEventTypes,
  eventEventLines,
  eventTeamAssignments,
  eventTeamDays,
  events,
  people,
  states,
  userJobFunctionAssignments,
  userJobFunctions,
  userJobRoles,
  users,
  venues,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { compareCatalogReferenceNamesPtBr } from '../../lib/catalog-reference.js';
import { formatEventCode } from '../events/event-lookup.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';
import {
  codeExactOrderSql,
  eventCodeSearchSql,
} from '../../lib/code-search.js';
import { listLogisticsTeamTemplates } from '../settings/logistics-team-templates.service.js';
import { assertEventLogisticsMutable } from './logistics-shared.service.js';
import { computeAgendaWarningsForTargets } from './event-team-agenda.service.js';
import {
  assertNoScheduleBlockConflictsForAssignments,
  assertUserNotScheduleBlockedForWorkDate,
  loadScheduleBlocksForUsers,
  scheduleBlocksForWorkDate,
} from '../agenda/schedule-block-conflicts.service.js';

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
      roleId: userJobRoles.id,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      roleIsTechnicalExecution: userJobRoles.isTechnicalExecution,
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
      roleId: row.roleId,
      roleName: row.roleName,
      roleSlug: row.roleSlug,
      roleIsTechnicalExecution: row.roleIsTechnicalExecution,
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

async function listAllActiveJobFunctions(
  executor: EventTeamDb,
): Promise<EventTeamEligibleFunction[]> {
  const rows = await executor
    .select({
      id: userJobFunctions.id,
      roleId: userJobRoles.id,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      roleIsTechnicalExecution: userJobRoles.isTechnicalExecution,
      level: userJobFunctions.level,
      fixedFeeCents: userJobFunctions.fixedFeeCents,
      travelExtraCents: userJobFunctions.travelExtraCents,
    })
    .from(userJobFunctions)
    .innerJoin(userJobRoles, eq(userJobRoles.id, userJobFunctions.roleId))
    .where(
      and(
        eq(userJobFunctions.isActive, true),
        eq(userJobRoles.isActive, true),
      ),
    );

  return rows
    .map((row) => ({
      id: row.id,
      roleId: row.roleId,
      roleName: row.roleName,
      roleSlug: row.roleSlug,
      roleIsTechnicalExecution: row.roleIsTechnicalExecution,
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
        ) ||
        left.level - right.level ||
        left.id.localeCompare(right.id),
    );
}

type ActiveJobFunctionWithRole = EventTeamEligibleFunction & {
  roleId: string;
  roleIsTechnicalExecution: boolean;
};

async function findActiveJobFunction(
  executor: EventTeamDb,
  jobFunctionId: string,
): Promise<ActiveJobFunctionWithRole | null> {
  const [row] = await executor
    .select({
      id: userJobFunctions.id,
      roleId: userJobRoles.id,
      roleIsTechnicalExecution: userJobRoles.isTechnicalExecution,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      level: userJobFunctions.level,
      fixedFeeCents: userJobFunctions.fixedFeeCents,
      travelExtraCents: userJobFunctions.travelExtraCents,
    })
    .from(userJobFunctions)
    .innerJoin(userJobRoles, eq(userJobRoles.id, userJobFunctions.roleId))
    .where(
      and(
        eq(userJobFunctions.id, jobFunctionId),
        eq(userJobFunctions.isActive, true),
        eq(userJobRoles.isActive, true),
      ),
    )
    .limit(1);

  if (!row) return null;

  return {
    id: row.id,
    roleId: row.roleId,
    roleIsTechnicalExecution: row.roleIsTechnicalExecution,
    roleName: row.roleName,
    roleSlug: row.roleSlug,
    level: row.level,
    label: formatJobFunctionLabel(row.roleName, row.level),
    fixedFeeCents: row.fixedFeeCents,
    travelExtraCents: row.travelExtraCents,
  };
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
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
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
  const technicalJobRole = alias(
    userJobRoles,
    'team_assignment_technical_role',
  );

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
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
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
      stageType: eventTeamDays.stageType,
      startTime: eventTeamDays.startTime,
      startedAt: eventTeamDays.startedAt,
      userName: people.name,
      userTradeName: people.tradeName,
      userLegalName: people.legalName,
      userIsPf: people.isPf,
      userIsPj: people.isPj,
      technicalJobRoleName: technicalJobRole.name,
    })
    .from(eventTeamAssignments)
    .innerJoin(
      eventTeamDays,
      eq(eventTeamDays.id, eventTeamAssignments.eventTeamDayId),
    )
    .innerJoin(users, eq(users.id, eventTeamAssignments.userId))
    .innerJoin(people, eq(people.id, users.personId))
    .leftJoin(
      technicalJobRole,
      eq(technicalJobRole.id, eventTeamAssignments.technicalJobRoleId),
    )
    .where(eq(eventTeamAssignments.eventId, eventId));

  const warningMap = await computeAgendaWarningsForTargets(
    assignmentRows.map((row) => ({
      userId: row.assignment.userId,
      target: {
        id: row.dayId,
        eventId,
        workDate: row.workDate,
        startTime: row.startTime,
      },
    })),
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
    const attendanceStatus =
      row.assignment.attendanceStatus as EventTeamAssignment['attendanceStatus'];
    const lateInfo = computeAttendanceLateInfo(
      row.startedAt,
      row.assignment.attendanceMarkedAt,
      attendanceStatus,
    );
    const assignment: EventTeamAssignment = {
      id: row.assignment.id,
      userId: row.assignment.userId,
      userName,
      jobFunctionId: row.assignment.jobFunctionId,
      roleLabel: row.assignment.roleLabelSnapshot,
      feeCents: row.assignment.feeCents,
      travelExtraCents: row.assignment.travelExtraCents,
      otherExtraCents: row.assignment.otherExtraCents,
      notes: row.assignment.notes,
      attendanceStatus,
      attendanceMarkedAt:
        row.assignment.attendanceMarkedAt?.toISOString() ?? null,
      attendanceNotes: row.assignment.attendanceNotes,
      isLate: lateInfo.isLate,
      lateMinutes: lateInfo.lateMinutes,
      isAbsent: attendanceStatus === 'ABSENT',
      addedByCoordinator: row.assignment.addedByCoordinator,
      isTechnicalExecution: row.assignment.isTechnicalExecution,
      technicalJobRoleId: row.assignment.technicalJobRoleId,
      technicalJobRoleName: row.technicalJobRoleName ?? null,
      agendaWarnings:
        warningMap.get(`${row.assignment.userId}|${row.dayId}`) ?? [],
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
    addedByCoordinator: day.addedByCoordinator,
    startedAt: day.startedAt?.toISOString() ?? null,
    finishedAt: day.finishedAt?.toISOString() ?? null,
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
): Promise<{
  team: EventTeamResponse;
  day: EventTeamDay;
  affectedUserIds: string[];
}> {
  let updatedStageType: EventTeamStageType | undefined;
  let affectedUserIds: string[] = [];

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

    const assignmentRows = await tx
      .select({ userId: eventTeamAssignments.userId })
      .from(eventTeamAssignments)
      .where(
        and(
          eq(eventTeamAssignments.eventTeamDayId, dayId),
          eq(eventTeamAssignments.eventId, eventId),
        ),
      );
    affectedUserIds = [...new Set(assignmentRows.map((row) => row.userId))];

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
  return { team, day, affectedUserIds };
}

export async function deleteEventTeamDay(
  eventId: string,
  dayId: string,
): Promise<{ team: EventTeamResponse; affectedUserIds: string[] }> {
  let affectedUserIds: string[] = [];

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

    // Atribuições são removidas em cascata; coleta os usuários antes.
    const assignmentRows = await tx
      .select({ userId: eventTeamAssignments.userId })
      .from(eventTeamAssignments)
      .where(
        and(
          eq(eventTeamAssignments.eventTeamDayId, dayId),
          eq(eventTeamAssignments.eventId, eventId),
        ),
      );
    affectedUserIds = [...new Set(assignmentRows.map((row) => row.userId))];

    await tx.delete(eventTeamDays).where(eq(eventTeamDays.id, dayId));
    await renumberEventStageDays(
      tx,
      eventId,
      existing.stageType as EventTeamStageType,
    );
  });

  return { team: await getEventTeam(eventId), affectedUserIds };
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

      await assertUserNotScheduleBlockedForWorkDate(tx, {
        userId: user.userId,
        userName: user.name,
        workDate: day.workDate,
      });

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
      const notes = input.notes ?? '';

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
          notes,
          attendanceStatus: 'PENDING',
          addedByCoordinator: false,
          isTechnicalExecution: false,
          technicalJobRoleId: null,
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
  await withMutableEvent(eventId, async (tx, event) => {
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

    const isAbsent = existing.assignment.attendanceStatus === 'ABSENT';
    const updates: Partial<typeof eventTeamAssignments.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.jobFunctionId !== undefined) {
      if (input.jobFunctionId === null) {
        updates.jobFunctionId = null;
      } else {
        const selectedFunction = await findActiveJobFunction(
          tx,
          input.jobFunctionId,
        );
        if (!selectedFunction) {
          throw new HttpError(
            400,
            'INVALID_TEAM_FUNCTION',
            'A função selecionada não está ativa no sistema.',
          );
        }
        if (
          existing.assignment.isTechnicalExecution &&
          !selectedFunction.roleIsTechnicalExecution
        ) {
          throw new HttpError(
            400,
            'USER_NOT_TECHNICAL_EXECUTION',
            'A função selecionada não pertence a um cargo técnico de execução ativo.',
          );
        }
        const functionChanged =
          input.jobFunctionId !== existing.assignment.jobFunctionId;
        updates.jobFunctionId = selectedFunction.id;
        updates.roleLabelSnapshot = selectedFunction.label;
        if (existing.assignment.isTechnicalExecution) {
          updates.technicalJobRoleId = selectedFunction.roleId;
        }

        // Ao trocar a função, aplica os valores padrão da nova função quando
        // o campo não foi enviado explicitamente (preservando ajustes manuais).
        if (functionChanged) {
          if (input.feeCents === undefined) {
            updates.feeCents = isAbsent ? 0 : selectedFunction.fixedFeeCents;
          }
          if (input.travelExtraCents === undefined) {
            updates.travelExtraCents = isAbsent
              ? 0
              : event.isTravel
                ? selectedFunction.travelExtraCents
                : null;
          }
        }
      }
    }

    if (input.feeCents !== undefined) updates.feeCents = input.feeCents;
    if (input.travelExtraCents !== undefined) {
      updates.travelExtraCents = input.travelExtraCents;
    }
    if (input.otherExtraCents !== undefined) {
      updates.otherExtraCents = input.otherExtraCents;
    }
    if (input.notes !== undefined) updates.notes = input.notes;

    if (isAbsent) {
      const nextFeeCents =
        updates.feeCents !== undefined
          ? updates.feeCents
          : existing.assignment.feeCents;
      const nextTravelExtraCents =
        updates.travelExtraCents !== undefined
          ? updates.travelExtraCents
          : existing.assignment.travelExtraCents;
      const nextOtherExtraCents =
        updates.otherExtraCents !== undefined
          ? updates.otherExtraCents
          : existing.assignment.otherExtraCents;
      if (
        (nextFeeCents ?? 0) > 0 ||
        (nextTravelExtraCents ?? 0) > 0 ||
        (nextOtherExtraCents ?? 0) > 0
      ) {
        throw new HttpError(
          409,
          'TEAM_ASSIGNMENT_ABSENT_VALUES_LOCKED',
          'Não é possível definir valores para uma pessoa marcada como ausente nesta etapa.',
        );
      }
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
): Promise<{ team: EventTeamResponse; affectedUserIds: string[] }> {
  const affectedUserIds: string[] = [];

  await withMutableEvent(eventId, async (tx) => {
    const [existing] = await tx
      .select({
        id: eventTeamAssignments.id,
        userId: eventTeamAssignments.userId,
      })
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

    affectedUserIds.push(existing.userId);

    await tx
      .delete(eventTeamAssignments)
      .where(eq(eventTeamAssignments.id, assignmentId));
  });

  return { team: await getEventTeam(eventId), affectedUserIds };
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
      roleId: userJobRoles.id,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      roleIsTechnicalExecution: userJobRoles.isTechnicalExecution,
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
      roleId: row.roleId,
      roleName: row.roleName,
      roleSlug: row.roleSlug,
      roleIsTechnicalExecution: row.roleIsTechnicalExecution,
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

  const targetId = `__candidate__:${query.eventId}:${effectiveWorkDate}`;
  const [warningMap, blocksByUser] = await Promise.all([
    computeAgendaWarningsForTargets(
      eligibleUsers.map((user) => ({
        userId: user.userId,
        target: {
          id: targetId,
          eventId: query.eventId,
          workDate: effectiveWorkDate,
          startTime: null,
        },
      })),
    ),
    loadScheduleBlocksForUsers(
      db,
      eligibleUsers.map((user) => user.userId),
      { startDate: effectiveWorkDate, endDate: effectiveWorkDate },
    ),
  ]);

  return eligibleUsers.map((user) => {
    const scheduleBlocks = scheduleBlocksForWorkDate(
      blocksByUser.get(user.userId) ?? [],
      effectiveWorkDate,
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

function summarizeEventTeam(input: {
  coordinatorUserId: string | null;
  coordinatorFeeCents: number | null;
  days: Array<{ stageType: string }>;
  assignments: Array<{
    userId: string;
    feeCents: number | null;
    travelExtraCents: number | null;
    otherExtraCents: number | null;
  }>;
}): EventTeamSummary {
  const uniqueUserIds = new Set(
    input.assignments.map((assignment) => assignment.userId),
  );
  let stageFeesCents = 0;
  let travelExtrasCents = 0;
  let otherExtrasCents = 0;
  for (const assignment of input.assignments) {
    stageFeesCents += assignment.feeCents ?? 0;
    travelExtrasCents += assignment.travelExtraCents ?? 0;
    otherExtrasCents += assignment.otherExtraCents ?? 0;
  }
  const coordinatorFeeCents = input.coordinatorFeeCents ?? 0;
  return {
    montagemDays: input.days.filter((day) => day.stageType === 'MONTAGEM')
      .length,
    execucaoDays: input.days.filter((day) => day.stageType === 'EXECUCAO')
      .length,
    desmontagemDays: input.days.filter((day) => day.stageType === 'DESMONTAGEM')
      .length,
    teamMembersCount: uniqueUserIds.size,
    uniqueMembersCount: uniqueUserIds.size,
    hasTeam: input.coordinatorUserId !== null || uniqueUserIds.size > 0,
    coordinatorFeeCents,
    stageFeesCents,
    travelExtrasCents,
    otherExtrasCents,
    grandTotalCents:
      coordinatorFeeCents + stageFeesCents + travelExtrasCents + otherExtrasCents,
  };
}

function dedupeAgendaWarnings(
  warnings: EventTeamAgendaWarning[],
): EventTeamAgendaWarning[] {
  const seen = new Set<string>();
  const result: EventTeamAgendaWarning[] = [];
  for (const warning of warnings) {
    const key = `${warning.code}|${warning.label}|${warning.details}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(warning);
  }
  return result;
}

type EligibleUserWithFunctions = {
  userId: string;
  email: string;
  name: string;
  functions: EventTeamEligibleFunction[];
};

async function loadActiveEligibleUsers(
  executor: EventTeamDb,
  search?: string,
): Promise<EligibleUserWithFunctions[]> {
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
      roleId: userJobRoles.id,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      roleIsTechnicalExecution: userJobRoles.isTechnicalExecution,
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
        ne(userJobRoles.slug, 'produtor'),
      ),
    )
    .orderBy(asc(userJobRoles.name), asc(userJobFunctions.level));

  const usersById = new Map<string, EligibleUserWithFunctions>();
  for (const row of rows) {
    const existing = usersById.get(row.userId) ?? {
      userId: row.userId,
      email: row.email,
      name: getPersonDisplayName({
        isPf: row.personIsPf,
        isPj: row.personIsPj,
        name: row.personName,
        tradeName: row.personTradeName,
        legalName: row.personLegalName,
      }),
      functions: [],
    };
    if (
      !existing.functions.some((fn) => fn.id === row.functionId)
    ) {
      existing.functions.push({
        id: row.functionId,
        roleId: row.roleId,
        roleName: row.roleName,
        roleSlug: row.roleSlug,
        roleIsTechnicalExecution: row.roleIsTechnicalExecution,
        level: row.level,
        label: formatJobFunctionLabel(row.roleName, row.level),
        fixedFeeCents: row.fixedFeeCents,
        travelExtraCents: row.travelExtraCents,
      });
    }
    usersById.set(row.userId, existing);
  }

  const searchText = search ? normalizeSearchText(search) : undefined;

  return [...usersById.values()]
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
}

type TechnicalExecutionRoleOption = {
  roleId: string;
  roleName: string;
  roleSlug: string;
  functions: Array<{
    id: string;
    level: number;
    label: string;
    fixedFeeCents: number;
    travelExtraCents: number;
  }>;
};

async function loadUserTechnicalExecutionRoles(
  executor: EventTeamDb,
  userId: string,
): Promise<TechnicalExecutionRoleOption[]> {
  const rows = await executor
    .select({
      roleId: userJobRoles.id,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      functionId: userJobFunctions.id,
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
        eq(userJobRoles.isTechnicalExecution, true),
      ),
    )
    .orderBy(asc(userJobRoles.name), asc(userJobFunctions.level));

  const rolesById = new Map<string, TechnicalExecutionRoleOption>();
  for (const row of rows) {
    const role = rolesById.get(row.roleId) ?? {
      roleId: row.roleId,
      roleName: row.roleName,
      roleSlug: row.roleSlug,
      functions: [],
    };
    if (!role.functions.some((fn) => fn.id === row.functionId)) {
      role.functions.push({
        id: row.functionId,
        level: row.level,
        label: formatJobFunctionLabel(row.roleName, row.level),
        fixedFeeCents: row.fixedFeeCents,
        travelExtraCents: row.travelExtraCents,
      });
    }
    rolesById.set(row.roleId, role);
  }

  return [...rolesById.values()]
    .map((role) => ({
      ...role,
      functions: [...role.functions].sort(
        (left, right) =>
          left.level - right.level || left.id.localeCompare(right.id),
      ),
    }))
    .sort(
      (left, right) =>
        compareCatalogReferenceNamesPtBr(
          { name: left.roleName },
          { name: right.roleName },
        ) ||
        left.roleId.localeCompare(right.roleId),
    );
}

export async function listTechnicalExecutionUsers(
  executor: EventTeamDb = db,
  options: { eventId?: string } = {},
): Promise<EventTeamTechnicalExecutionUser[]> {
  const rows = await executor
    .select({
      userId: users.id,
      email: users.email,
      personName: people.name,
      personTradeName: people.tradeName,
      personLegalName: people.legalName,
      personIsPf: people.isPf,
      personIsPj: people.isPj,
      roleId: userJobRoles.id,
      roleName: userJobRoles.name,
      roleSlug: userJobRoles.slug,
      functionId: userJobFunctions.id,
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
        eq(userJobRoles.isTechnicalExecution, true),
      ),
    )
    .orderBy(asc(userJobRoles.name), asc(userJobFunctions.level));

  const usersById = new Map<
    string,
    {
      userId: string;
      email: string;
      name: string;
      roles: Map<
        string,
        {
          id: string;
          name: string;
          slug: string;
          functionId: string;
          level: number;
        }
      >;
    }
  >();

  for (const row of rows) {
    const existing = usersById.get(row.userId) ?? {
      userId: row.userId,
      email: row.email,
      name: getPersonDisplayName({
        isPf: row.personIsPf,
        isPj: row.personIsPj,
        name: row.personName,
        tradeName: row.personTradeName,
        legalName: row.personLegalName,
      }),
      roles: new Map(),
    };
    const currentRole = existing.roles.get(row.roleId);
    if (!currentRole || row.level < currentRole.level) {
      existing.roles.set(row.roleId, {
        id: row.roleId,
        name: row.roleName,
        slug: row.roleSlug,
        functionId: row.functionId,
        level: row.level,
      });
    }
    usersById.set(row.userId, existing);
  }

  const activeEligibleUsers = await loadActiveEligibleUsers(executor);
  const eligibleFunctionsByUser = new Map(
    activeEligibleUsers.map((user) => [user.userId, user.functions]),
  );

  const userIds = [...usersById.keys()];
  let executionWorkDates: string[] | null = null;
  if (options.eventId) {
    const executionDayRows = await executor
      .select({ workDate: eventTeamDays.workDate })
      .from(eventTeamDays)
      .where(
        and(
          eq(eventTeamDays.eventId, options.eventId),
          eq(eventTeamDays.stageType, 'EXECUCAO'),
        ),
      )
      .orderBy(asc(eventTeamDays.workDate));
    executionWorkDates = [
      ...new Set(executionDayRows.map((day) => day.workDate)),
    ].sort();
  }

  const blockRange =
    executionWorkDates && executionWorkDates.length > 0
      ? {
          startDate: executionWorkDates[0],
          endDate: executionWorkDates[executionWorkDates.length - 1],
        }
      : undefined;
  const blocksByUser: Map<string, ScheduleBlockConflict[]> =
    userIds.length > 0 && (!options.eventId || blockRange)
      ? await loadScheduleBlocksForUsers(executor, userIds, blockRange)
      : new Map<string, ScheduleBlockConflict[]>();
  const today = formatDateSaoPaulo(new Date());

  return [...usersById.values()]
    .map((user): EventTeamTechnicalExecutionUser | null => {
      const roles = [...user.roles.values()].sort(
        (left, right) =>
          compareCatalogReferenceNamesPtBr(
            { name: left.name },
            { name: right.name },
          ) || left.id.localeCompare(right.id),
      );
      const primaryRole = roles[0];
      if (!primaryRole) {
        return null;
      }
      const allBlocks = blocksByUser.get(user.userId) ?? [];
      let scheduleBlocks = allBlocks;
      if (options.eventId) {
        const relevantById = new Map<string, (typeof allBlocks)[number]>();
        for (const workDate of executionWorkDates ?? []) {
          for (const block of scheduleBlocksForWorkDate(allBlocks, workDate)) {
            relevantById.set(block.id, block);
          }
        }
        scheduleBlocks = [...relevantById.values()];
      }
      const isScheduleBlocked = options.eventId
        ? scheduleBlocks.length > 0
        : scheduleBlocks.some((block) => scheduleBlocksForWorkDate([block], today).length > 0);
      return {
        userId: user.userId,
        name: user.name,
        email: user.email,
        technicalJobRoleId: primaryRole.id,
        technicalJobRoleName: primaryRole.name,
        technicalJobRoles: roles.map((role) => ({
          id: role.id,
          name: role.name,
          slug: role.slug,
        })),
        defaultJobFunctionId: primaryRole.functionId,
        eligibleFunctions: eligibleFunctionsByUser.get(user.userId) ?? [],
        isScheduleBlocked,
        scheduleBlocks,
      };
    })
    .filter(
      (user): user is EventTeamTechnicalExecutionUser => user !== null,
    )
    .sort(
      (left, right) =>
        compareCatalogReferenceNamesPtBr(
          { name: left.name },
          { name: right.name },
        ) || left.email.localeCompare(right.email),
    );
}

export async function getEventTechnicalExecutionUsers(
  eventId?: string,
): Promise<EventTeamTechnicalExecutionUser[]> {
  return listTechnicalExecutionUsers(db, { eventId });
}

export async function syncEventTechnicalExecutionTeam(
  eventId: string,
  payload: EventTeamTechnicalExecutionSyncPayload,
): Promise<{ team: EventTeamResponse; affectedUserIds: string[] }> {
  const affectedUserIds = new Set<string>();

  try {
    await withMutableEvent(eventId, async (tx, event) => {
      const eventDayRows = await tx
        .select()
        .from(eventTeamDays)
        .where(eq(eventTeamDays.eventId, eventId));
      const dayMap = new Map(eventDayRows.map((day) => [day.id, day]));

      for (const item of payload.items) {
        const day = dayMap.get(item.dayId);
        if (!day) {
          throw new HttpError(
            400,
            'TEAM_DAY_NOT_FOUND',
            'Dia da equipe não encontrado neste evento.',
          );
        }
        if (day.stageType !== 'EXECUCAO') {
          throw new HttpError(
            400,
            'TEAM_DAY_NOT_EXECUTION',
            'A Equipe de execução só pode ser vinculada em dias da etapa Execução.',
          );
        }
      }

      const desired = new Map<
        string,
        {
          userId: string;
          dayId: string;
          technicalJobRoleId?: string | null;
        }
      >();
      for (const item of payload.items) {
        const key = `${item.dayId}|${item.userId}`;
        const existingDesired = desired.get(key);
        if (existingDesired) {
          if (
            (existingDesired.technicalJobRoleId ?? null) !==
            (item.technicalJobRoleId ?? null)
          ) {
            throw new HttpError(
              400,
              'DUPLICATE_TECHNICAL_ASSIGNMENT',
              'Há mais de um cargo técnico informado para a mesma pessoa no mesmo dia.',
            );
          }
          continue;
        }
        desired.set(key, item);
      }

      const existingRows = await tx
        .select()
        .from(eventTeamAssignments)
        .where(eq(eventTeamAssignments.eventId, eventId));
      const existingByPair = new Map(
        existingRows.map((row) => [
          `${row.eventTeamDayId}|${row.userId}`,
          row,
        ]),
      );

      for (const key of desired.keys()) {
        const existing = existingByPair.get(key);
        if (existing && !existing.isTechnicalExecution) {
          throw new HttpError(
            409,
            'TEAM_ASSIGNMENT_DUPLICATE',
            'Este usuário já está na equipe regular neste mesmo dia e etapa do evento.',
          );
        }
      }

      const desiredUserIds = [
        ...new Set([...desired.values()].map((item) => item.userId)),
      ];
      const rolesByUser = new Map<string, TechnicalExecutionRoleOption[]>();
      const userNamesById = new Map<string, string>();
      for (const userId of desiredUserIds) {
        const userRow = await loadUserWithPerson(tx, userId);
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
        userNamesById.set(userId, displayNameFromUserRow(userRow));
        const roles = await loadUserTechnicalExecutionRoles(tx, userId);
        if (roles.length === 0) {
          throw new HttpError(
            400,
            'USER_NOT_TECHNICAL_EXECUTION',
            'Usuário selecionado não possui cargo técnico de execução ativo.',
          );
        }
        rolesByUser.set(userId, roles);
      }

      // Somente novos vínculos são bloqueados por agenda. Vínculos já salvos
      // antes do bloqueio continuam editáveis/removíveis (o payload de sync
      // pode mantê-los ou omiti-los sem travar a edição dos demais membros).
      const newAssignmentItems = [...desired.values()]
        .filter((item) => !existingByPair.has(`${item.dayId}|${item.userId}`))
        .map((item) => ({
          userId: item.userId,
          userName: userNamesById.get(item.userId) ?? 'Usuário',
          workDate: dayMap.get(item.dayId)?.workDate ?? '',
        }))
        .filter((item) => item.workDate.length > 0);
      await assertNoScheduleBlockConflictsForAssignments(
        tx,
        newAssignmentItems,
      );

      for (const want of desired.values()) {
        const roles = rolesByUser.get(want.userId) ?? [];
        const requestedRoleId = want.technicalJobRoleId ?? null;
        const selectedRole = requestedRoleId
          ? roles.find((role) => role.roleId === requestedRoleId) ?? null
          : roles[0] ?? null;
        if (!selectedRole) {
          throw new HttpError(
            400,
            'USER_NOT_TECHNICAL_EXECUTION',
            'O cargo técnico selecionado não está ativo ou não pertence ao usuário.',
          );
        }
        const defaultFunction = selectedRole.functions[0];
        if (!defaultFunction) {
          throw new HttpError(
            400,
            'USER_NOT_TECHNICAL_EXECUTION',
            'Usuário selecionado não possui função ativa no cargo técnico.',
          );
        }

        const key = `${want.dayId}|${want.userId}`;
        const existing = existingByPair.get(key);
        if (existing) {
          const updates: Partial<typeof eventTeamAssignments.$inferInsert> = {};
          let changed = false;
          if (!existing.isTechnicalExecution) {
            updates.isTechnicalExecution = true;
            changed = true;
          }
          if (existing.technicalJobRoleId !== selectedRole.roleId) {
            updates.technicalJobRoleId = selectedRole.roleId;
            changed = true;
          }
          const existingFunction =
            selectedRole.functions.find(
              (fn) => fn.id === existing.jobFunctionId,
            ) ?? null;
          if (!existingFunction) {
            if (existing.jobFunctionId !== defaultFunction.id) {
              updates.jobFunctionId = defaultFunction.id;
              changed = true;
            }
            if (existing.roleLabelSnapshot !== defaultFunction.label) {
              updates.roleLabelSnapshot = defaultFunction.label;
              changed = true;
            }
          }
          if (changed) {
            updates.updatedAt = new Date();
            await tx
              .update(eventTeamAssignments)
              .set(updates)
              .where(eq(eventTeamAssignments.id, existing.id));
          }
          affectedUserIds.add(existing.userId);
          continue;
        }

        const [created] = await tx
          .insert(eventTeamAssignments)
          .values({
            eventId,
            eventTeamDayId: want.dayId,
            userId: want.userId,
            jobFunctionId: defaultFunction.id,
            roleLabelSnapshot: defaultFunction.label,
            feeCents: defaultFunction.fixedFeeCents,
            travelExtraCents: event.isTravel
              ? defaultFunction.travelExtraCents
              : null,
            otherExtraCents: null,
            notes: '',
            attendanceStatus: 'PENDING',
            addedByCoordinator: false,
            isTechnicalExecution: true,
            technicalJobRoleId: selectedRole.roleId,
            updatedAt: new Date(),
          })
          .returning({ id: eventTeamAssignments.id });

        if (!created) {
          throw new Error('Unable to create technical event team assignment');
        }
        affectedUserIds.add(want.userId);
      }

      for (const existing of existingRows) {
        if (!existing.isTechnicalExecution) continue;
        const key = `${existing.eventTeamDayId}|${existing.userId}`;
        if (desired.has(key)) continue;
        await tx
          .delete(eventTeamAssignments)
          .where(eq(eventTeamAssignments.id, existing.id));
        affectedUserIds.add(existing.userId);
      }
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

  return {
    team: await getEventTeam(eventId),
    affectedUserIds: [...affectedUserIds],
  };
}

export async function getEventTeamBoard(
  query: EventTeamBoardQuery,
): Promise<EventTeamBoardResponse> {
  const ownerUser = alias(users, 'board_owner_user');
  const ownerPerson = alias(people, 'board_owner_person');
  const coordinatorUser = alias(users, 'board_coordinator_user');
  const coordinatorPerson = alias(people, 'board_coordinator_person');
  const coordinatorFunction = alias(
    userJobFunctions,
    'board_coordinator_function',
  );
  const coordinatorRole = alias(userJobRoles, 'board_coordinator_role');
  const boardTechnicalJobRole = alias(
    userJobRoles,
    'board_assignment_technical_role',
  );

  const conditions: SQL[] = [
    ne(events.status, 'CANCELADO'),
    eventLeadNotLostCondition,
  ];

  if (query.eventId) {
    conditions.push(eq(events.id, query.eventId));
  }

  if (!query.includePast) {
    const today = formatDateSaoPaulo(new Date());
    conditions.push(
      sql`(${events.eventStartAt} at time zone 'America/Sao_Paulo')::date >= ${today}::date`,
    );
  }

  if (query.dateFrom) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(query.dateFrom)) {
      conditions.push(
        sql`(${events.eventStartAt} at time zone 'America/Sao_Paulo')::date >= ${query.dateFrom}::date`,
      );
    } else {
      conditions.push(gte(events.eventStartAt, new Date(query.dateFrom)));
    }
  }

  if (query.dateTo) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(query.dateTo)) {
      conditions.push(
        sql`(${events.eventStartAt} at time zone 'America/Sao_Paulo')::date <= ${query.dateTo}::date`,
      );
    } else {
      conditions.push(lte(events.eventStartAt, new Date(query.dateTo)));
    }
  }

  if (query.search?.trim()) {
    const search = query.search.trim();
    const pattern = `%${search}%`;
    const searchConditions: SQL[] = [
      ilike(events.eventCode, pattern),
      eventCodeSearchSql(search, events.eventCode),
      ilike(events.name, pattern),
      ilike(venues.name, pattern),
      ilike(ownerPerson.name, pattern),
      ilike(ownerPerson.tradeName, pattern),
      ilike(ownerPerson.legalName, pattern),
      ilike(coordinatorPerson.name, pattern),
      ilike(coordinatorPerson.tradeName, pattern),
      ilike(coordinatorPerson.legalName, pattern),
    ];
    conditions.push(or(...searchConditions)!);
  }

  if (query.eventLineIds.length > 0) {
    conditions.push(
      inArray(
        events.id,
        db
          .select({ eventId: eventEventLines.eventId })
          .from(eventEventLines)
          .where(inArray(eventEventLines.eventLineId, query.eventLineIds)),
      ),
    );
  }

  const rows = await db
    .select({
      event: events,
      eventTypeName: crmEventTypes.name,
      eventComplexityName: crmEventComplexities.name,
      venueId: venues.id,
      venueName: venues.name,
      venueIsTravel: venues.isTravel,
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
      coordinatorFunctionLevel: coordinatorFunction.level,
      coordinatorRoleName: coordinatorRole.name,
    })
    .from(events)
    .leftJoin(crmEventTypes, eq(crmEventTypes.id, events.eventTypeId))
    .leftJoin(
      crmEventComplexities,
      eq(crmEventComplexities.id, events.eventComplexityId),
    )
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
    )
    .leftJoin(
      coordinatorFunction,
      eq(coordinatorFunction.id, events.coordinatorJobFunctionId),
    )
    .leftJoin(
      coordinatorRole,
      eq(coordinatorRole.id, coordinatorFunction.roleId),
    )
    .where(and(...conditions))
    .orderBy(
      codeExactOrderSql(query.search, events.eventCode, 'event'),
      asc(events.eventStartAt),
      asc(events.eventNumber),
    );

  if (rows.length === 0) {
    const [allJobFunctions, technicalExecutionUsers, teamTemplates] =
      await Promise.all([
        listAllActiveJobFunctions(db),
        listTechnicalExecutionUsers(db),
        listLogisticsTeamTemplates(db),
      ]);
    return {
      events: [],
      items: [],
      total: 0,
      allJobFunctions,
      technicalExecutionUsers,
      teamTemplates,
    };
  }

  const eventIds = [...new Set(rows.map((row) => row.event.id))];

  const [dayRows, assignmentRows, eventLineRows, teamTemplates] =
    await Promise.all([
    db
      .select()
      .from(eventTeamDays)
      .where(inArray(eventTeamDays.eventId, eventIds)),
    db
      .select({
        assignment: eventTeamAssignments,
        dayId: eventTeamDays.id,
        workDate: eventTeamDays.workDate,
        startTime: eventTeamDays.startTime,
      startedAt: eventTeamDays.startedAt,
        userName: people.name,
        userTradeName: people.tradeName,
        userLegalName: people.legalName,
        userIsPf: people.isPf,
        userIsPj: people.isPj,
        technicalJobRoleName: boardTechnicalJobRole.name,
      })
      .from(eventTeamAssignments)
      .innerJoin(
        eventTeamDays,
        eq(eventTeamDays.id, eventTeamAssignments.eventTeamDayId),
      )
      .innerJoin(users, eq(users.id, eventTeamAssignments.userId))
      .innerJoin(people, eq(people.id, users.personId))
      .leftJoin(
        boardTechnicalJobRole,
        eq(boardTechnicalJobRole.id, eventTeamAssignments.technicalJobRoleId),
      )
      .where(inArray(eventTeamAssignments.eventId, eventIds)),
    db
      .select({
        eventId: eventEventLines.eventId,
        id: crmEventLines.id,
        name: crmEventLines.name,
      })
      .from(eventEventLines)
      .innerJoin(crmEventLines, eq(crmEventLines.id, eventEventLines.eventLineId))
      .where(inArray(eventEventLines.eventId, eventIds))
      .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name)),
    listLogisticsTeamTemplates(db),
  ]);

  const primaryEventLineByEventId = new Map<string, EventTeamEventLineOption>();
  for (const row of eventLineRows) {
    if (!primaryEventLineByEventId.has(row.eventId)) {
      primaryEventLineByEventId.set(row.eventId, {
        id: row.id,
        name: row.name,
      });
    }
  }

  const assignedUserIds = [
    ...new Set(assignmentRows.map((row) => row.assignment.userId)),
  ];
  const eligibleFunctionsByUser = new Map<
    string,
    EventTeamEligibleFunction[]
  >();
  if (assignedUserIds.length > 0) {
    const functionRows = await db
      .select({
        userId: userJobFunctionAssignments.userId,
        functionId: userJobFunctions.id,
        roleId: userJobRoles.id,
        roleName: userJobRoles.name,
        roleSlug: userJobRoles.slug,
        roleIsTechnicalExecution: userJobRoles.isTechnicalExecution,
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
          inArray(userJobFunctionAssignments.userId, assignedUserIds),
          eq(userJobFunctions.isActive, true),
          eq(userJobRoles.isActive, true),
          ne(userJobRoles.slug, 'produtor'),
        ),
      )
      .orderBy(asc(userJobRoles.name), asc(userJobFunctions.level));

    for (const row of functionRows) {
      const list = eligibleFunctionsByUser.get(row.userId) ?? [];
      if (!list.some((fn) => fn.id === row.functionId)) {
        list.push({
          id: row.functionId,
          roleId: row.roleId,
          roleName: row.roleName,
          roleSlug: row.roleSlug,
          roleIsTechnicalExecution: row.roleIsTechnicalExecution,
          level: row.level,
          label: formatJobFunctionLabel(row.roleName, row.level),
          fixedFeeCents: row.fixedFeeCents,
          travelExtraCents: row.travelExtraCents,
        });
      }
      eligibleFunctionsByUser.set(row.userId, list);
    }
    for (const list of eligibleFunctionsByUser.values()) {
      list.sort(
        (left, right) =>
          compareCatalogReferenceNamesPtBr(
            { name: left.roleName },
            { name: right.roleName },
          ) || left.level - right.level,
      );
    }
  }

  const warningMap = await computeAgendaWarningsForTargets(
    assignmentRows.map((row) => ({
      userId: row.assignment.userId,
      target: {
        id: row.dayId,
        eventId: row.assignment.eventId,
        workDate: row.workDate,
        startTime: row.startTime,
      },
    })),
  );

  const assignmentsByDay = new Map<string, EventTeamBoardAssignment[]>();
  for (const row of assignmentRows) {
    const userName = getPersonDisplayName({
      isPf: row.userIsPf,
      isPj: row.userIsPj,
      name: row.userName,
      tradeName: row.userTradeName,
      legalName: row.userLegalName,
    });
    const attendanceStatus =
      row.assignment.attendanceStatus as EventTeamAssignment['attendanceStatus'];
    const lateInfo = computeAttendanceLateInfo(
      row.startedAt,
      row.assignment.attendanceMarkedAt,
      attendanceStatus,
    );
    const assignment: EventTeamBoardAssignment = {
      id: row.assignment.id,
      userId: row.assignment.userId,
      userName,
      jobFunctionId: row.assignment.jobFunctionId,
      roleLabel: row.assignment.roleLabelSnapshot,
      feeCents: row.assignment.feeCents,
      travelExtraCents: row.assignment.travelExtraCents,
      otherExtraCents: row.assignment.otherExtraCents,
      notes: row.assignment.notes,
      attendanceStatus,
      attendanceMarkedAt:
        row.assignment.attendanceMarkedAt?.toISOString() ?? null,
      attendanceNotes: row.assignment.attendanceNotes,
      isLate: lateInfo.isLate,
      lateMinutes: lateInfo.lateMinutes,
      isAbsent: attendanceStatus === 'ABSENT',
      addedByCoordinator: row.assignment.addedByCoordinator,
      isTechnicalExecution: row.assignment.isTechnicalExecution,
      technicalJobRoleId: row.assignment.technicalJobRoleId,
      technicalJobRoleName: row.technicalJobRoleName ?? null,
      agendaWarnings:
        warningMap.get(`${row.assignment.userId}|${row.dayId}`) ?? [],
      eligibleFunctions: eligibleFunctionsByUser.get(row.assignment.userId) ?? [],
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

  const sortedDays = [...dayRows].sort((left, right) => {
    const dateDiff = left.workDate.localeCompare(right.workDate);
    if (dateDiff !== 0) return dateDiff;
    if (left.startTime !== right.startTime) {
      if (left.startTime === null) return 1;
      if (right.startTime === null) return -1;
      const timeDiff = left.startTime.localeCompare(right.startTime);
      if (timeDiff !== 0) return timeDiff;
    }
    return (
      left.createdAt.getTime() - right.createdAt.getTime() ||
      left.id.localeCompare(right.id)
    );
  });

  const daysByEventId = new Map<string, EventTeamBoardDay[]>();
  for (const day of sortedDays) {
    const dayDto: EventTeamBoardDay = {
      id: day.id,
      stageType: day.stageType as EventTeamStageType,
      dayNumber: day.dayNumber,
      workDate: day.workDate,
      startTime: day.startTime,
      endTime: day.endTime,
      addedByCoordinator: day.addedByCoordinator,
      startedAt: day.startedAt?.toISOString() ?? null,
      finishedAt: day.finishedAt?.toISOString() ?? null,
      assignments: assignmentsByDay.get(day.id) ?? [],
    };
    const list = daysByEventId.get(day.eventId) ?? [];
    list.push(dayDto);
    daysByEventId.set(day.eventId, list);
  }

  const teamTemplateByPair = new Map(
    teamTemplates.map((template) => [
      `${template.eventTypeId}:${template.eventComplexityId}`,
      template,
    ]),
  );

  const boardEvents: EventTeamBoardEvent[] = rows.map((row) => {
    const days = daysByEventId.get(row.event.id) ?? [];
    const assignments = days.flatMap((day) => day.assignments);
    const primaryEventLine = primaryEventLineByEventId.get(row.event.id) ?? null;
    const summary = summarizeEventTeam({
      coordinatorUserId: row.event.coordinatorUserId,
      coordinatorFeeCents: row.event.coordinatorFeeCents,
      days,
      assignments,
    });

    const venue =
      row.venueId && row.venueName
        ? {
            id: row.venueId,
            name: row.venueName,
            addressFormatted: formatVenueAddress({
              street: row.venueStreet ?? 'Endereço não informado',
              number: row.venueNumber,
              complement: row.venueComplement,
              neighborhood: row.venueNeighborhood ?? '',
              cityName: row.cityName,
              stateUf: row.stateUf,
              zipCode: row.venueZipCode,
            }),
            isTravel: row.venueIsTravel ?? false,
          }
        : null;

    const producerName =
      row.ownerName !== null || row.ownerTradeName !== null || row.ownerLegalName !== null
        ? getPersonDisplayName({
            isPf: row.ownerIsPf ?? false,
            isPj: row.ownerIsPj ?? false,
            name: row.ownerName,
            tradeName: row.ownerTradeName,
            legalName: row.ownerLegalName,
          })
        : null;
    const producer = producerName
      ? { id: row.event.ownerUserId, name: producerName }
      : null;

    const coordinator: EventTeamCoordinator | null = row.event.coordinatorUserId
      ? {
          userId: row.event.coordinatorUserId,
          userName:
            row.coordinatorName !== null || row.coordinatorTradeName !== null || row.coordinatorLegalName !== null
              ? getPersonDisplayName({
                  isPf: row.coordinatorIsPf ?? false,
                  isPj: row.coordinatorIsPj ?? false,
                  name: row.coordinatorName,
                  tradeName: row.coordinatorTradeName,
                  legalName: row.coordinatorLegalName,
                })
              : 'Usuário',
          jobFunctionId: row.event.coordinatorJobFunctionId,
          roleLabel:
            row.coordinatorRoleName && row.coordinatorFunctionLevel
              ? formatJobFunctionLabel(
                  row.coordinatorRoleName,
                  row.coordinatorFunctionLevel,
                )
              : '',
          feeCents: row.event.coordinatorFeeCents,
        }
      : null;

    const eventTemplate = row.event.eventComplexityId
      ? teamTemplateByPair.get(
          `${row.event.eventTypeId}:${row.event.eventComplexityId}`,
        ) ?? null
      : null;
    const suggestedTeam: LogisticsTeamSuggestedTeam | null = eventTemplate
      ? {
          templateId: eventTemplate.id,
          eventTypeId: eventTemplate.eventTypeId,
          eventTypeName: eventTemplate.eventTypeName,
          eventComplexityId: eventTemplate.eventComplexityId,
          eventComplexityName: eventTemplate.eventComplexityName,
          regularItems: eventTemplate.items.filter(
            (item) => item.scope === 'REGULAR',
          ),
          technicalExecutionItems: eventTemplate.items.filter(
            (item) => item.scope === 'TECHNICAL_EXECUTION',
          ),
        }
      : null;

    return {
      eventId: row.event.id,
      code: formatEventCode(row.event.eventNumber),
      eventDate: row.event.eventStartAt.toISOString(),
      name: row.event.name,
      eventTypeId: row.event.eventTypeId,
      eventTypeName: row.eventTypeName ?? 'Evento',
      eventComplexityId: row.event.eventComplexityId,
      eventComplexityName: row.eventComplexityName ?? null,
      eventLineId: primaryEventLine?.id ?? null,
      eventLineName: primaryEventLine?.name ?? null,
      venue,
      producer,
      isTravel: row.event.isTravel,
      coordinator,
      loadingAt: row.event.logisticsDepartureAt?.toISOString() ?? null,
      unloadingAt: row.event.logisticsReturnAt?.toISOString() ?? null,
      suggestedTeam,
      days,
      summary,
    };
  });

  const [allJobFunctions, technicalExecutionUsers] = await Promise.all([
    listAllActiveJobFunctions(db),
    listTechnicalExecutionUsers(db),
  ]);
  return {
    events: boardEvents,
    items: boardEvents,
    total: boardEvents.length,
    allJobFunctions,
    technicalExecutionUsers,
    teamTemplates,
  };
}

export async function listEventTeamEventLines(): Promise<
  EventTeamEventLineOption[]
> {
  const rows = await db
    .select({
      id: crmEventLines.id,
      name: crmEventLines.name,
    })
    .from(crmEventLines)
    .where(eq(crmEventLines.isActive, true));

  return rows.sort((left, right) =>
    compareCatalogReferenceNamesPtBr(left, right),
  );
}

export async function getEventTeamPicker(
  eventId: string,
  query: EventTeamPickerQuery,
): Promise<EventTeamPickerResponse> {
  await findEventForTeam(db, eventId);

  const [dayRows, eligibleUsers, assignmentRows] = await Promise.all([
    db
      .select()
      .from(eventTeamDays)
      .where(eq(eventTeamDays.eventId, eventId)),
    loadActiveEligibleUsers(db, query.search),
    db
      .select({
        userId: eventTeamAssignments.userId,
        dayId: eventTeamAssignments.eventTeamDayId,
      })
      .from(eventTeamAssignments)
      .where(
        and(
          eq(eventTeamAssignments.eventId, eventId),
          eq(eventTeamAssignments.isTechnicalExecution, false),
        ),
      ),
  ]);

  const sortedDays = [...dayRows].sort((left, right) => {
    const dateDiff = left.workDate.localeCompare(right.workDate);
    if (dateDiff !== 0) return dateDiff;
    if (left.startTime !== right.startTime) {
      if (left.startTime === null) return 1;
      if (right.startTime === null) return -1;
      const timeDiff = left.startTime.localeCompare(right.startTime);
      if (timeDiff !== 0) return timeDiff;
    }
    return (
      left.createdAt.getTime() - right.createdAt.getTime() ||
      left.id.localeCompare(right.id)
    );
  });

  const assignedDayIdsByUser = new Map<string, Set<string>>();
  for (const row of assignmentRows) {
    const set = assignedDayIdsByUser.get(row.userId) ?? new Set<string>();
    set.add(row.dayId);
    assignedDayIdsByUser.set(row.userId, set);
  }

  const warningTargets = eligibleUsers.flatMap((user) =>
    sortedDays.map((day) => ({
      userId: user.userId,
      target: {
        id: day.id,
        eventId,
        workDate: day.workDate,
        startTime: day.startTime,
      },
    })),
  );
  const workDates = sortedDays.map((day) => day.workDate).sort();
  const [warningMap, blocksByUser] = await Promise.all([
    warningTargets.length > 0
      ? computeAgendaWarningsForTargets(warningTargets)
      : Promise.resolve(new Map<string, EventTeamAgendaWarning[]>()),
    sortedDays.length > 0
      ? loadScheduleBlocksForUsers(
          db,
          eligibleUsers.map((user) => user.userId),
          {
            startDate: workDates[0],
            endDate: workDates[workDates.length - 1],
          },
        )
      : Promise.resolve(new Map<string, ScheduleBlockConflict[]>()),
  ]);

  const candidates: EventTeamPickerCandidate[] = eligibleUsers.map((user) => {
    const assignedForUser = assignedDayIdsByUser.get(user.userId) ?? new Set<string>();
    const assignedDayIds: string[] = [];
    const userBlocks = blocksByUser.get(user.userId) ?? [];
    const candidateBlocksById = new Map<string, (typeof userBlocks)[number]>();
    const stageStatuses: EventTeamPickerStageStatus[] = sortedDays.map((day) => {
      const isAssigned = assignedForUser.has(day.id);
      if (isAssigned) assignedDayIds.push(day.id);
      const dayBlocks = scheduleBlocksForWorkDate(userBlocks, day.workDate);
      for (const block of dayBlocks) {
        candidateBlocksById.set(block.id, block);
      }
      return {
        dayId: day.id,
        stageType: day.stageType as EventTeamStageType,
        workDate: day.workDate,
        startTime: day.startTime,
        isAssigned,
        warnings: warningMap.get(`${user.userId}|${day.id}`) ?? [],
        isScheduleBlocked: dayBlocks.length > 0,
        scheduleBlocks: dayBlocks,
      };
    });
    const scheduleBlocks = [...candidateBlocksById.values()];
    return {
      userId: user.userId,
      name: user.name,
      email: user.email,
      eligibleFunctions: user.functions,
      assignedDayIds,
      overallWarnings: dedupeAgendaWarnings(
        stageStatuses.flatMap((status) => status.warnings),
      ),
      stageStatuses,
      isScheduleBlocked: scheduleBlocks.length > 0,
      scheduleBlocks,
    };
  });

  return { eventId, candidates, items: candidates };
}
