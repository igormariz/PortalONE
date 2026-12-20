import type {
  MyEventsQuery,
  MyEventsResponse,
  MyEventRow,
} from '@portalone/shared';
import { pool } from '../../db/client.js';
import { publishRealtime } from '../realtime/realtime.broker.js';

const CURRENT_YEAR_MIN = 2020;
const CURRENT_YEAR_MAX = 2100;

type MyEventQueryRow = {
  eventId: string;
  eventDate: string;
  eventName: string;
  totalEarnedCents: string | number;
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

  const [itemsResult, yearsResult] = await Promise.all([
    pool.query<MyEventQueryRow>(
      `WITH assignment_totals AS (
         SELECT
           event_id,
           SUM(
             COALESCE(fee_cents, 0) +
             COALESCE(travel_extra_cents, 0) +
             COALESCE(other_extra_cents, 0)
           )::bigint AS amount
         FROM event_team_assignments
         WHERE user_id = $1
         GROUP BY event_id
       ),
       eligible AS (
         SELECT
           e.id,
           e.name,
           e.event_start_at,
           (e.event_start_at AT TIME ZONE 'America/Sao_Paulo')::date AS event_date_local,
           COALESCE(at.amount, 0)::bigint AS assignment_amount,
           CASE
             WHEN e.coordinator_user_id = $1
               THEN COALESCE(e.coordinator_fee_cents, 0)::bigint
             ELSE 0::bigint
           END AS coordinator_amount
         FROM events e
         LEFT JOIN assignment_totals at ON at.event_id = e.id
         WHERE e.status <> 'CANCELADO'
           AND (at.event_id IS NOT NULL OR e.coordinator_user_id = $1)
       )
       SELECT
         id AS "eventId",
         to_char(event_date_local, 'YYYY-MM-DD') AS "eventDate",
         name AS "eventName",
         (assignment_amount + coordinator_amount) AS "totalEarnedCents"
       FROM eligible
       WHERE EXTRACT(YEAR FROM event_date_local)::int = $2
         AND ($3::int IS NULL OR EXTRACT(MONTH FROM event_date_local)::int = $3::int)
       ORDER BY event_start_at ASC, id ASC`,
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
         AND (e.coordinator_user_id = $1 OR ae.event_id IS NOT NULL)`,
      [userId],
    ),
  ]);

  const items: MyEventRow[] = itemsResult.rows.map((row) => ({
    eventId: row.eventId,
    eventDate: row.eventDate,
    eventName: row.eventName,
    totalEarnedCents: Number(row.totalEarnedCents),
  }));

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
