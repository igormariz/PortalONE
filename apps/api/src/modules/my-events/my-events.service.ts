import {
  computeAttendanceLateInfo,
  type MyEventInvoiceSummary,
  type MyEventsQuery,
  type MyEventsResponse,
  type MyEventRow,
  type MyEventStageEarning,
} from '@portalone/shared';
import { pool } from '../../db/client.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import {
  getLatestInvoiceSummariesByEvent,
  listUserInvoicesForPeriod,
} from './my-events-invoices.service.js';

const CURRENT_YEAR_MIN = 2020;
const CURRENT_YEAR_MAX = 2100;

type MyEventQueryRow = {
  eventId: string;
  eventCode: string;
  eventDate: string;
  eventName: string;
  isCoordinator: boolean;
  coordinatorFeeCents: string | number;
};

type MyEventStageQueryRow = {
  assignmentId: string;
  eventId: string;
  stageType: 'MONTAGEM' | 'EXECUCAO' | 'DESMONTAGEM';
  dayNumber: number;
  workDate: string;
  roleLabel: string | null;
  isTechnicalExecution: boolean;
  technicalJobRoleId: string | null;
  technicalJobRoleName: string | null;
  attendanceStatus: string;
  attendanceMarkedAt: Date | string | null;
  startedAt: Date | string | null;
  feeCents: string | number;
  travelExtraCents: string | number;
  otherExtraCents: string | number;
};

type AvailableYearRow = {
  year: number;
};

function getCurrentSaoPauloYear(): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
  }).formatToParts(new Date());
  const yearPart = parts.find((part) => part.type === 'year')?.value;
  const parsed = Number(yearPart);
  return Number.isInteger(parsed) ? parsed : new Date().getFullYear();
}

export async function getMyEvents(
  userId: string,
  query: MyEventsQuery,
): Promise<MyEventsResponse> {
  const currentYear = getCurrentSaoPauloYear();
  const year = query.year ?? currentYear;
  const month = query.month ?? null;

  const [itemsResult, stagesResult, yearsResult] = await Promise.all([
    pool.query<MyEventQueryRow>(
      `WITH assignment_events AS (
         SELECT DISTINCT event_id
         FROM event_team_assignments
         WHERE user_id = $1
       )
       SELECT
         e.id AS "eventId",
         e.event_code AS "eventCode",
         to_char(
           (e.event_start_at AT TIME ZONE 'America/Sao_Paulo')::date,
           'YYYY-MM-DD'
         ) AS "eventDate",
         e.name AS "eventName",
         COALESCE(e.coordinator_user_id = $1, false) AS "isCoordinator",
         CASE
           WHEN e.coordinator_user_id = $1
             THEN COALESCE(e.coordinator_fee_cents, 0)::bigint
           ELSE 0::bigint
         END AS "coordinatorFeeCents"
       FROM events e
       LEFT JOIN assignment_events ae ON ae.event_id = e.id
       WHERE e.status <> 'CANCELADO'
         AND NOT EXISTS (
           SELECT 1
           FROM crm_leads lost_lead
           INNER JOIN crm_stages lost_stage ON lost_stage.id = lost_lead.stage_id
           WHERE lost_lead.id = e.lead_id
             AND (lost_lead.lost_at IS NOT NULL OR lost_stage.stage_kind = 'LOST')
         )
         AND (e.coordinator_user_id = $1 OR ae.event_id IS NOT NULL)
         AND EXTRACT(
           YEAR FROM (e.event_start_at AT TIME ZONE 'America/Sao_Paulo')::date
         )::int = $2
         AND (
           $3::int IS NULL
           OR EXTRACT(
             MONTH FROM (e.event_start_at AT TIME ZONE 'America/Sao_Paulo')::date
           )::int = $3::int
         )
       ORDER BY e.event_start_at ASC, e.id ASC`,
      [userId, year, month],
    ),
    // Somente atribuições do próprio usuário autenticado, com o dia/etapa
    // correspondente. Nenhum dado de outros integrantes é selecionado.
    pool.query<MyEventStageQueryRow>(
      `SELECT
         a.id AS "assignmentId",
         a.event_id AS "eventId",
         d.stage_type AS "stageType",
         d.day_number AS "dayNumber",
         d.work_date AS "workDate",
         COALESCE(
           NULLIF(BTRIM(a.role_label_snapshot), ''),
           CASE
             WHEN jf.id IS NOT NULL AND NULLIF(BTRIM(jr.name), '') IS NOT NULL
               THEN BTRIM(jr.name) || ' ' || jf.level::text
             ELSE NULL
           END
         ) AS "roleLabel",
         a.is_technical_execution AS "isTechnicalExecution",
         a.technical_job_role_id AS "technicalJobRoleId",
         technical_role.name AS "technicalJobRoleName",
         a.attendance_status AS "attendanceStatus",
         a.attendance_marked_at AS "attendanceMarkedAt",
         d.started_at AS "startedAt",
         COALESCE(a.fee_cents, 0) AS "feeCents",
         COALESCE(a.travel_extra_cents, 0) AS "travelExtraCents",
         COALESCE(a.other_extra_cents, 0) AS "otherExtraCents"
       FROM event_team_assignments a
       INNER JOIN events e ON e.id = a.event_id
       INNER JOIN event_team_days d
         ON d.id = a.event_team_day_id
        AND d.event_id = a.event_id
       LEFT JOIN user_job_functions jf ON jf.id = a.job_function_id
       LEFT JOIN user_job_roles jr ON jr.id = jf.role_id
       LEFT JOIN user_job_roles technical_role
         ON technical_role.id = a.technical_job_role_id
       WHERE a.user_id = $1
         AND e.status <> 'CANCELADO'
         AND NOT EXISTS (
           SELECT 1
           FROM crm_leads lost_lead
           INNER JOIN crm_stages lost_stage ON lost_stage.id = lost_lead.stage_id
           WHERE lost_lead.id = e.lead_id
             AND (lost_lead.lost_at IS NOT NULL OR lost_stage.stage_kind = 'LOST')
         )
         AND EXTRACT(
           YEAR FROM (e.event_start_at AT TIME ZONE 'America/Sao_Paulo')::date
         )::int = $2
         AND (
           $3::int IS NULL
           OR EXTRACT(
             MONTH FROM (e.event_start_at AT TIME ZONE 'America/Sao_Paulo')::date
           )::int = $3::int
         )
       ORDER BY
         a.event_id ASC,
         d.work_date ASC,
         CASE d.stage_type
           WHEN 'MONTAGEM' THEN 1
           WHEN 'EXECUCAO' THEN 2
           WHEN 'DESMONTAGEM' THEN 3
           ELSE 99
         END ASC,
         d.day_number ASC,
         a.created_at ASC,
         a.id ASC`,
      [userId, year, month],
    ),
    pool.query<AvailableYearRow>(
      `WITH assignment_events AS (
         SELECT DISTINCT event_id
         FROM event_team_assignments
         WHERE user_id = $1
       )
       SELECT DISTINCT
         EXTRACT(YEAR FROM (e.event_start_at AT TIME ZONE 'America/Sao_Paulo')::date)::int AS year
       FROM events e
       LEFT JOIN assignment_events ae ON ae.event_id = e.id
       WHERE e.status <> 'CANCELADO'
         AND NOT EXISTS (
           SELECT 1
           FROM crm_leads lost_lead
           INNER JOIN crm_stages lost_stage ON lost_stage.id = lost_lead.stage_id
           WHERE lost_lead.id = e.lead_id
             AND (lost_lead.lost_at IS NOT NULL OR lost_stage.stage_kind = 'LOST')
         )
         AND (e.coordinator_user_id = $1 OR ae.event_id IS NOT NULL)`,
      [userId],
    ),
  ]);

  const stagesByEvent = new Map<string, MyEventStageEarning[]>();
  for (const row of stagesResult.rows) {
    const attendanceStatus = (
      ['PENDING', 'PRESENT', 'ABSENT'].includes(row.attendanceStatus)
        ? row.attendanceStatus
        : 'PENDING'
    ) as MyEventStageEarning['attendanceStatus'];
    const isAbsent = attendanceStatus === 'ABSENT';
    const lateInfo = computeAttendanceLateInfo(
      row.startedAt,
      row.attendanceMarkedAt,
      attendanceStatus,
    );
    const feeCents = isAbsent ? 0 : Number(row.feeCents);
    const travelExtraCents = isAbsent ? 0 : Number(row.travelExtraCents);
    const otherExtraCents = isAbsent ? 0 : Number(row.otherExtraCents);
    const roleLabel = row.roleLabel?.trim() ? row.roleLabel.trim() : null;
    const technicalJobRoleName = row.technicalJobRoleName?.trim()
      ? row.technicalJobRoleName.trim()
      : null;
    const attendanceMarkedAt = row.attendanceMarkedAt
      ? new Date(row.attendanceMarkedAt).toISOString()
      : null;
    const stage: MyEventStageEarning = {
      assignmentId: row.assignmentId,
      stageType: row.stageType,
      dayNumber: Number(row.dayNumber),
      workDate: row.workDate,
      roleLabel,
      isTechnicalExecution: Boolean(row.isTechnicalExecution),
      technicalJobRoleId: row.technicalJobRoleId ?? null,
      technicalJobRoleName,
      attendanceStatus,
      attendanceMarkedAt,
      isAbsent,
      isLate: lateInfo.isLate,
      lateMinutes: lateInfo.lateMinutes,
      feeCents,
      travelExtraCents,
      otherExtraCents,
      subtotalCents: feeCents + travelExtraCents + otherExtraCents,
    };
    const list = stagesByEvent.get(row.eventId) ?? [];
    list.push(stage);
    stagesByEvent.set(row.eventId, list);
  }

  const baseItems = itemsResult.rows.map((row) => {
    const stageBreakdown = stagesByEvent.get(row.eventId) ?? [];
    const isCoordinator = Boolean(row.isCoordinator);
    const coordinatorFeeCents = isCoordinator
      ? Number(row.coordinatorFeeCents)
      : 0;
    const stageTotalCents = stageBreakdown.reduce(
      (total, stage) => total + stage.subtotalCents,
      0,
    );
    const absentStagesCount = stageBreakdown.filter(
      (stage) => stage.isAbsent,
    ).length;
    const hasAbsence = absentStagesCount > 0;
    const allStagesAbsent =
      stageBreakdown.length > 0 &&
      absentStagesCount === stageBreakdown.length;
    const totalEarnedCents = stageTotalCents + coordinatorFeeCents;

    return {
      eventId: row.eventId,
      eventCode: row.eventCode,
      eventDate: row.eventDate,
      eventName: row.eventName,
      totalEarnedCents,
      totalValue: totalEarnedCents,
      earnedAmount: totalEarnedCents,
      hasAbsence,
      allStagesAbsent,
      absentStagesCount,
      stageBreakdown,
      isCoordinator,
      coordinatorFeeCents,
    };
  });

  const eventIds = baseItems.map((item) => item.eventId);
  const [latestInvoiceByEvent, invoices] = await Promise.all([
    getLatestInvoiceSummariesByEvent(userId, eventIds),
    listUserInvoicesForPeriod(userId, year, month),
  ]);

  const items: MyEventRow[] = baseItems.map((item) => {
    const invoice: MyEventInvoiceSummary | null =
      latestInvoiceByEvent.get(item.eventId) ?? null;
    return {
      ...item,
      invoice,
      isLockedByInvoice:
        invoice !== null &&
        (invoice.status === 'IN_REVIEW' || invoice.status === 'APPROVED'),
    };
  });

  const availableYearsSet = new Set<number>([currentYear]);
  for (const row of yearsResult.rows) {
    const candidate = Number(row.year);
    if (
      Number.isInteger(candidate) &&
      candidate >= CURRENT_YEAR_MIN &&
      candidate <= CURRENT_YEAR_MAX
    ) {
      availableYearsSet.add(candidate);
    }
  }

  const availableYears = [...availableYearsSet].sort((left, right) => right - left);
  const totalEarnedCents = items.reduce(
    (total, item) => total + item.totalEarnedCents,
    0,
  );

  return {
    filters: { year, month },
    availableYears,
    items,
    invoices,
    summary: {
      eventsCount: items.length,
      totalEarnedCents,
    },
  };
}

export async function getEventCoordinatorUserId(
  eventId: string,
): Promise<string | null> {
  const result = await pool.query<{ coordinatorUserId: string | null }>(
    `SELECT coordinator_user_id AS "coordinatorUserId"
     FROM events
     WHERE id = $1
     LIMIT 1`,
    [eventId],
  );
  return result.rows[0]?.coordinatorUserId ?? null;
}

/**
 * Usuários cujo `Meus Eventos` pode ser afetado por mutações no evento:
 * coordenador atual e todas as pessoas com atribuição na equipe.
 */
export async function listMyEventsAffectedUserIds(
  eventId: string,
): Promise<string[]> {
  const result = await pool.query<{ userId: string | null }>(
    `SELECT DISTINCT affected.user_id AS "userId"
     FROM (
       SELECT coordinator_user_id AS user_id
       FROM events
       WHERE id = $1 AND coordinator_user_id IS NOT NULL
       UNION
       SELECT user_id
       FROM event_team_assignments
       WHERE event_id = $1
     ) affected`,
    [eventId],
  );

  return result.rows
    .map((row) => row.userId)
    .filter((userId): userId is string => Boolean(userId));
}

export function publishMyEventsUpdated(
  eventId: string,
  affectedUserIds: Iterable<string>,
  actorUserId: string,
): void {
  const targetUserIds = [...new Set(affectedUserIds)];
  if (targetUserIds.length === 0) return;

  publishRealtime({
    domain: 'my_events',
    action: 'my_events.updated',
    eventId,
    actorUserId,
    targetUserIds,
  });
}
