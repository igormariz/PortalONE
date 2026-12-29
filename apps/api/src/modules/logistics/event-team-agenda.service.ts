import {
  EVENT_TEAM_STAGE_LABELS,
  type EventTeamAgendaWarning,
  type EventTeamAgendaWarningCode,
  type EventTeamStageType,
} from '@portalone/shared';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  eventTeamAssignments,
  eventTeamDays,
  events,
} from '../../db/schema/index.js';
import { formatEventCode } from '../events/event-lookup.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';

export type EventTeamAgendaTarget = {
  id: string;
  eventId: string;
  workDate: string;
  startTime: string | null;
};

export type EventTeamAgendaTargetInput = {
  userId: string;
  target: EventTeamAgendaTarget;
};

type AgendaAssignmentRow = {
  dayId: string;
  userId: string;
  eventId: string;
  eventNumber: number;
  eventName: string;
  eventIsTravel: boolean;
  eventStatus: string;
  eventStartAt: Date;
  workDate: string;
  stageType: string;
  startTime: string | null;
  endTime: string | null;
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

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1_000;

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

function formatDateBr(workDate: string): string {
  const [year, month, day] = workDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : workDate;
}

function toLocalDateTimeMs(workDate: string, time: string): number {
  return Date.parse(`${workDate}T${time}:00.000Z`);
}

function formatIntervalHours(intervalMs: number): string {
  const hours = intervalMs / (60 * 60 * 1_000);
  return `${hours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}h`;
}

function eventAgendaLabel(event: { eventNumber: number; name: string }): string {
  return `${formatEventCode(event.eventNumber)} · ${event.name}`;
}

function stageLabelFor(stageType: string): string {
  return EVENT_TEAM_STAGE_LABELS[stageType as EventTeamStageType] ?? stageType;
}

export async function computeAgendaWarningsForTargets(
  inputs: EventTeamAgendaTargetInput[],
): Promise<Map<string, EventTeamAgendaWarning[]>> {
  const result = new Map<string, EventTeamAgendaWarning[]>();
  const uniqueUserIds = [...new Set(inputs.map((input) => input.userId))];

  if (uniqueUserIds.length === 0) {
    return result;
  }

  const [assignmentRows, coordinatorRows] = await Promise.all([
    db
      .select({
        dayId: eventTeamDays.id,
        userId: eventTeamAssignments.userId,
        eventId: events.id,
        eventNumber: events.eventNumber,
        eventName: events.name,
        eventIsTravel: events.isTravel,
        eventStatus: events.status,
        eventStartAt: events.eventStartAt,
        workDate: eventTeamDays.workDate,
        stageType: eventTeamDays.stageType,
        startTime: eventTeamDays.startTime,
        endTime: eventTeamDays.endTime,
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
          eventLeadNotLostCondition,
        ),
      ),
    db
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
          eventLeadNotLostCondition,
        ),
      ),
  ]);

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
    const fallbackDate = formatDateSaoPaulo(row.eventStartAt);
    const range = rangeByEventId.get(row.eventId) ?? {
      minDate: fallbackDate,
      maxDate: fallbackDate,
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

  const assignmentsByUser = new Map<string, AgendaAssignmentRow[]>();
  for (const row of assignmentRows) {
    const list = assignmentsByUser.get(row.userId) ?? [];
    list.push(row);
    assignmentsByUser.set(row.userId, list);
  }

  const coordinationsByUser = new Map<string, AgendaCoordinatorRow[]>();
  for (const row of coordinatorRows) {
    const list = coordinationsByUser.get(row.userId) ?? [];
    list.push(row);
    coordinationsByUser.set(row.userId, list);
  }

  for (const input of inputs) {
    const { userId, target } = input;
    const warnings: EventTeamAgendaWarning[] = [];
    const seen = new Set<string>();

    const pushWarning = (
      code: EventTeamAgendaWarningCode,
      label: string,
      details: string,
    ) => {
      const key = `${code}|${label}|${details}`;
      if (seen.has(key)) return;
      seen.add(key);
      warnings.push({ code, label, details });
    };

    const eventIncludesDate = (info: AgendaEventInfo): boolean =>
      info.range.minDate <= target.workDate &&
      target.workDate <= info.range.maxDate;

    const userAssignments = assignmentsByUser.get(userId) ?? [];
    const userCoordinations = coordinationsByUser.get(userId) ?? [];

    // 1) IN_TRAVEL — outro evento de viagem cuja janela de etapas inclui a data.
    const userEventIds = new Set<string>([
      ...userAssignments.map((row) => row.eventId),
      ...userCoordinations.map((row) => row.eventId),
    ]);
    const sortedEventInfos = [...userEventIds]
      .map((eventId) => eventInfoById.get(eventId))
      .filter((info): info is AgendaEventInfo => Boolean(info))
      .sort(
        (left, right) =>
          left.eventNumber - right.eventNumber ||
          left.id.localeCompare(right.id),
      );

    for (const info of sortedEventInfos) {
      if (info.id === target.eventId) continue;
      if (!info.isTravel || info.status === 'CANCELADO') continue;
      if (!eventIncludesDate(info)) continue;
      pushWarning(
        'IN_TRAVEL',
        'Em viagem',
        `Viagem no evento ${eventAgendaLabel(info)}`,
      );
    }

    // 2) RECENT_EXECUTION_OR_DISMANTLING — janela < 12h com fallback por data.
    const warnedOtherSameDayEvents = new Set<string>();
    const previousDate = addDaysIsoDate(target.workDate, -1);
    const recentRows = userAssignments
      .filter(
        (row) =>
          row.dayId !== target.id &&
          (row.stageType === 'EXECUCAO' || row.stageType === 'DESMONTAGEM'),
      )
      .sort(
        (left, right) =>
          left.eventNumber - right.eventNumber ||
          left.workDate.localeCompare(right.workDate) ||
          (left.startTime ?? '').localeCompare(right.startTime ?? '') ||
          left.dayId.localeCompare(right.dayId),
      );

    for (const row of recentRows) {
      const stageName = stageLabelFor(row.stageType);
      const rowTime = row.endTime ?? row.startTime;
      const canEvaluateUnder12h = Boolean(target.startTime) && Boolean(rowTime);
      const eventLabel = eventAgendaLabel({
        eventNumber: row.eventNumber,
        name: row.eventName,
      });

      if (canEvaluateUnder12h) {
        const targetMs = toLocalDateTimeMs(target.workDate, target.startTime!);
        const rowMs = toLocalDateTimeMs(row.workDate, rowTime!);
        const diffMs = targetMs - rowMs;
        if (diffMs >= 0 && diffMs < TWELVE_HOURS_MS) {
          pushWarning(
            'RECENT_SHIFT_UNDER_12H',
            `${stageName} < 12h`,
            `${stageName} em ${formatDateBr(row.workDate)} às ${rowTime} no evento ${eventLabel} (${formatIntervalHours(diffMs)} de intervalo)`,
          );
          if (row.eventId !== target.eventId && row.workDate === target.workDate) {
            warnedOtherSameDayEvents.add(row.eventId);
          }
        }
        continue;
      }

      if (row.workDate === previousDate) {
        pushWarning(
          'WORKED_PREVIOUS_DAY',
          `${stageName} dia anterior`,
          `${stageName} em ${formatDateBr(row.workDate)} no evento ${eventLabel}`,
        );
      } else if (row.workDate === target.workDate) {
        pushWarning(
          'SAME_DAY_EXECUTION_OR_DISMANTLING',
          `${stageName} no mesmo dia`,
          `${stageName} em ${formatDateBr(row.workDate)} no evento ${eventLabel}`,
        );
        if (row.eventId !== target.eventId) {
          warnedOtherSameDayEvents.add(row.eventId);
        }
      }
    }

    // 3) SAME_DAY_OTHER_EVENT — outra etapa/coordenação de outro evento no dia.
    const warnedOtherEvents = new Set(warnedOtherSameDayEvents);
    const sameDayRows = userAssignments
      .filter(
        (row) =>
          row.workDate === target.workDate &&
          row.eventId !== target.eventId &&
          row.dayId !== target.id,
      )
      .sort(
        (left, right) =>
          left.eventNumber - right.eventNumber ||
          left.dayId.localeCompare(right.dayId),
      );

    for (const row of sameDayRows) {
      if (warnedOtherEvents.has(row.eventId)) continue;
      warnedOtherEvents.add(row.eventId);
      pushWarning(
        'SAME_DAY_OTHER_EVENT',
        'Outro evento no mesmo dia',
        `${stageLabelFor(row.stageType)} no evento ${eventAgendaLabel({
          eventNumber: row.eventNumber,
          name: row.eventName,
        })}`,
      );
    }

    const sortedCoordinations = [...userCoordinations]
      .filter((row) => row.eventId !== target.eventId)
      .sort(
        (left, right) =>
          left.eventNumber - right.eventNumber ||
          left.eventId.localeCompare(right.eventId),
      );

    for (const row of sortedCoordinations) {
      const info = eventInfoById.get(row.eventId);
      if (!info || !eventIncludesDate(info)) continue;
      if (warnedOtherEvents.has(row.eventId)) continue;
      warnedOtherEvents.add(row.eventId);
      pushWarning(
        'SAME_DAY_OTHER_EVENT',
        'Outro evento no mesmo dia',
        `Coordenação no evento ${eventAgendaLabel({
          eventNumber: row.eventNumber,
          name: row.eventName,
        })}`,
      );
    }

    result.set(`${userId}|${target.id}`, warnings);
  }

  return result;
}
