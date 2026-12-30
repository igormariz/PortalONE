import {
  EVENT_OPERATIONAL_TAG_LABELS,
  EVENT_TEAM_STAGE_LABELS,
  buildEventLifecycleFields,
  buildLeadEvolvingLifecycleFields,
  getPersonDisplayName,
  normalizeCodeSearch,
  type AgendaEventsQuery,
  type AgendaLineCategory,
  type AgendaRow,
  type AgendaRowTone,
  type AgendaStagePhase,
  type AgendaStageStatus,
  type AgendaStageSummary,
  type EventDetail,
  type EventUpdateRequest,
  type CrmLead,
  type CrmLeadUpdateRequest,
} from '@portalone/shared';
import { pool } from '../../db/client.js';
import { HttpError } from '../../lib/http-error.js';
import { assertSingleEventLineSelection } from '../../lib/event-lines.js';
import { getEventDetail, updateEvent } from '../events/events.service.js';
import { loadEventLifecycles } from '../events/event-lifecycle.service.js';
import { eventNotLostSql } from '../events/event-lost-filter.js';
import {
  isDateRecentlyChanged,
  toSaoPauloDateKey,
} from '../events/event-date.util.js';
import { getLeadDetail, updateLead } from '../crm/crm-leads.service.js';

export type AgendaActor = {
  userId: string;
  permissions: string[];
  roles: Array<{ slug: string; name: string }>;
};

function normalizeText(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isAgendaAdmin(actor: AgendaActor): boolean {
  return (
    actor.permissions.includes('settings:manage') ||
    actor.roles.some(
      (role) =>
        role.slug.toLowerCase() === 'admin' ||
        normalizeText(role.name) === 'administrador',
    )
  );
}

function toServicePermissions(actor: AgendaActor): string[] {
  const permissions = [...actor.permissions];
  if (
    isAgendaAdmin(actor) &&
    !permissions.includes('settings:manage')
  ) {
    permissions.push('settings:manage');
  }
  return permissions;
}

function toEventActor(actor: AgendaActor) {
  return { userId: actor.userId, permissions: toServicePermissions(actor) };
}

function toCrmActor(actor: AgendaActor) {
  return { userId: actor.userId, permissions: toServicePermissions(actor) };
}

type PersonColumns = {
  isPf: boolean | null;
  isPj: boolean | null;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
};

function displayFromColumns(
  columns: PersonColumns,
  fallback: string | null = null,
): string | null {
  if (
    columns.name === null &&
    columns.tradeName === null &&
    columns.legalName === null
  ) {
    return fallback;
  }
  return getPersonDisplayName({
    isPf: columns.isPf ?? false,
    isPj: columns.isPj ?? false,
    name: columns.name,
    tradeName: columns.tradeName,
    legalName: columns.legalName,
  });
}

const AGENDA_STAGE_ORDER: readonly AgendaStagePhase[] = [
  'MONTAGEM',
  'EXECUCAO',
  'DESMONTAGEM',
];

const VALID_EVENT_STATUSES = new Set([
  'PLANEJAMENTO',
  'CONFIRMADO',
  'EM_EXECUCAO',
  'FINALIZADO',
  'CANCELADO',
]);
const VALID_EQUIPMENT_STATUSES = new Set([
  'AWAITING_DEFINITION',
  'PLANNING',
  'SENT_TO_WAREHOUSE',
  'IN_SEPARATION',
  'SEPARATED',
]);

function toAgendaEventStatus(value: string): AgendaRow['eventStatus'] {
  return VALID_EVENT_STATUSES.has(value)
    ? (value as NonNullable<AgendaRow['eventStatus']>)
    : null;
}

function toAgendaEquipmentStatus(
  value: string,
): AgendaRow['equipmentStatus'] {
  return VALID_EQUIPMENT_STATUSES.has(value)
    ? (value as NonNullable<AgendaRow['equipmentStatus']>)
    : null;
}

function formatAgendaDateBr(value: string): string {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function lineCategoryFor(line: {
  name: string;
  slug: string;
}): AgendaLineCategory {
  const value = normalizeText(`${line.slug} ${line.name}`);
  if (value.includes('pink')) return 'PINK';
  if (value.includes('cenica')) return 'CENICA';
  if (value.includes('one nice')) return 'ONE_NICE_EXPERIENCE';
  return 'OTHER';
}

function lineTone(
  sourceType: 'EVENT' | 'LEAD',
  lineCategory: AgendaLineCategory,
  isCanceled: boolean,
  recentlyChanged: boolean,
): AgendaRowTone {
  if (sourceType === 'EVENT') {
    if (isCanceled) return 'RED_CANCELED';
    if (recentlyChanged) return 'ORANGE_DATE_CHANGED';
    if (lineCategory === 'PINK') return 'PINK_CLOSED';
    if (lineCategory === 'CENICA') return 'CENICA_CLOSED';
    return 'DEFAULT_CLOSED';
  }
  if (lineCategory === 'PINK') return 'PINK_RESERVED';
  if (lineCategory === 'CENICA') return 'CENICA_RESERVED';
  return 'YELLOW_RESERVED';
}

type EventRow = {
  id: string;
  lead_id: string;
  event_code: string;
  lead_code: string | null;
  name: string;
  status: string;
  equipment_status: string;
  event_start_at: Date;
  event_end_at: Date;
  event_complexity_id: string | null;
  complexity_name: string | null;
  contract_party_type: string | null;
  lead_contract_party_type: string | null;
  client_budget_cents: number | null;
  estimated_value_cents: string | number | null;
  video_notes: string;
  piso_light_way: string;
  pixel_line: string;
  dj_name: string;
  vj_name: string;
  band_name: string;
  date_changed_at: Date | null;
  owner_user_id: string;
  coordinator_user_id: string | null;
  event_date: string;
  event_end_date: string;
  client_is_pf: boolean | null;
  client_is_pj: boolean | null;
  client_name: string | null;
  client_trade_name: string | null;
  client_legal_name: string | null;
  agency_is_pf: boolean | null;
  agency_is_pj: boolean | null;
  agency_name: string | null;
  agency_trade_name: string | null;
  agency_legal_name: string | null;
  venue_name: string | null;
  owner_is_pf: boolean | null;
  owner_is_pj: boolean | null;
  owner_name: string | null;
  owner_trade_name: string | null;
  owner_legal_name: string | null;
  coordinator_is_pf: boolean | null;
  coordinator_is_pj: boolean | null;
  coordinator_name: string | null;
  coordinator_trade_name: string | null;
  coordinator_legal_name: string | null;
  contract_signed: boolean;
};

type LeadRow = {
  id: string;
  owner_user_id: string | null;
  lead_code: string;
  event_name: string;
  status_stage_kind: string;
  stage_name: string;
  client_budget_cents: number | null;
  estimated_value_cents: string | number | null;
  video_notes: string;
  piso_light_way: string;
  pixel_line: string;
  dj_name: string;
  vj_name: string;
  band_name: string;
  temp_client_name: string | null;
  event_complexity_id: string | null;
  complexity_name: string | null;
  event_date: string | null;
  client_is_pf: boolean | null;
  client_is_pj: boolean | null;
  client_name: string | null;
  client_trade_name: string | null;
  client_legal_name: string | null;
  agency_is_pf: boolean | null;
  agency_is_pj: boolean | null;
  agency_name: string | null;
  agency_trade_name: string | null;
  agency_legal_name: string | null;
  venue_name: string | null;
  owner_is_pf: boolean | null;
  owner_is_pj: boolean | null;
  owner_name: string | null;
  owner_trade_name: string | null;
  owner_legal_name: string | null;
  contract_signed: boolean;
};

type ScheduleBlockRow = {
  id: string;
  user_id: string;
  start_date: string;
  end_date: string;
  notes: string;
  user_is_pf: boolean | null;
  user_is_pj: boolean | null;
  user_name: string | null;
  user_trade_name: string | null;
  user_legal_name: string | null;
};

type LineRow = {
  source_id: string;
  id: string;
  name: string;
  slug: string;
  sort_order: number;
};

type TeamDayRow = {
  event_id: string;
  stage_type: string;
  work_date: string;
  day_number: number;
  started_at: Date | null;
  finished_at: Date | null;
};

async function loadEventLinesMap(eventIds: string[]) {
  const result = new Map<string, LineRow[]>();
  if (eventIds.length === 0) return result;
  const rows = await pool.query<LineRow>(
    `SELECT eel.event_id AS source_id,
            l.id,
            l.name,
            l.slug,
            l.sort_order
     FROM event_event_lines eel
     INNER JOIN crm_event_lines l ON l.id = eel.event_line_id
     WHERE eel.event_id = ANY($1::uuid[])
     ORDER BY l.sort_order ASC, l.name ASC`,
    [eventIds],
  );
  for (const row of rows.rows) {
    const list = result.get(row.source_id) ?? [];
    list.push(row);
    result.set(row.source_id, list);
  }
  return result;
}

async function loadLeadLinesMap(leadIds: string[]) {
  const result = new Map<string, LineRow[]>();
  if (leadIds.length === 0) return result;
  const rows = await pool.query<LineRow>(
    `SELECT cll.lead_id AS source_id,
            l.id,
            l.name,
            l.slug,
            l.sort_order
     FROM crm_lead_event_lines cll
     INNER JOIN crm_event_lines l ON l.id = cll.event_line_id
     WHERE cll.lead_id = ANY($1::uuid[])
     ORDER BY l.sort_order ASC, l.name ASC`,
    [leadIds],
  );
  for (const row of rows.rows) {
    const list = result.get(row.source_id) ?? [];
    list.push(row);
    result.set(row.source_id, list);
  }
  return result;
}

async function loadEventCollaboratorsMap(eventIds: string[]) {
  const result = new Map<string, string[]>();
  if (eventIds.length === 0) return result;
  const rows = await pool.query<{ event_id: string; user_id: string }>(
    `SELECT event_id, user_id FROM event_collaborators
     WHERE event_id = ANY($1::uuid[])`,
    [eventIds],
  );
  for (const row of rows.rows) {
    const list = result.get(row.event_id) ?? [];
    list.push(row.user_id);
    result.set(row.event_id, list);
  }
  return result;
}

async function loadLeadCollaboratorsMap(leadIds: string[]) {
  const result = new Map<string, string[]>();
  if (leadIds.length === 0) return result;
  const rows = await pool.query<{ lead_id: string; user_id: string }>(
    `SELECT lead_id, user_id FROM crm_lead_collaborators
     WHERE lead_id = ANY($1::uuid[])`,
    [leadIds],
  );
  for (const row of rows.rows) {
    const list = result.get(row.lead_id) ?? [];
    list.push(row.user_id);
    result.set(row.lead_id, list);
  }
  return result;
}

/**
 * Carrega em uma única consulta agregada todos os dias de etapa dos eventos
 * visíveis na agenda e resume cada fase na ordem canônica.
 */
async function loadEventStagesMap(
  eventIds: string[],
): Promise<Map<string, AgendaStageSummary[]>> {
  const result = new Map<string, AgendaStageSummary[]>();
  if (eventIds.length === 0) return result;

  const daysResult = await pool.query<TeamDayRow>(
    `SELECT d.event_id,
            d.stage_type,
            d.work_date,
            d.day_number,
            d.started_at,
            d.finished_at
     FROM event_team_days d
     WHERE d.event_id = ANY($1::uuid[])
     ORDER BY d.event_id ASC,
              d.work_date ASC,
              d.day_number ASC,
              d.id ASC`,
    [eventIds],
  );

  const grouped = new Map<string, Map<AgendaStagePhase, TeamDayRow[]>>();
  for (const day of daysResult.rows) {
    if (!AGENDA_STAGE_ORDER.includes(day.stage_type as AgendaStagePhase)) {
      continue;
    }
    const phase = day.stage_type as AgendaStagePhase;
    const eventGroup = grouped.get(day.event_id) ?? new Map();
    const phaseRows = eventGroup.get(phase) ?? [];
    phaseRows.push(day);
    eventGroup.set(phase, phaseRows);
    grouped.set(day.event_id, eventGroup);
  }

  for (const [eventId, phaseRowsByType] of grouped) {
    const stages: AgendaStageSummary[] = [];
    for (const phase of AGENDA_STAGE_ORDER) {
      const days = phaseRowsByType.get(phase);
      if (!days || days.length === 0) continue;

      const completedDaysCount = days.filter(
        (day) => day.finished_at !== null,
      ).length;
      const anyStarted = days.some(
        (day) => day.started_at !== null || day.finished_at !== null,
      );
      let status: AgendaStageStatus = 'NOT_STARTED';
      if (completedDaysCount === days.length) {
        status = 'COMPLETED';
      } else if (anyStarted || completedDaysCount > 0) {
        status = 'IN_PROGRESS';
      }

      const distinctDates = [...new Set(days.map((day) => day.work_date))].sort();
      const firstDate = distinctDates[0];
      const lastDate = distinctDates[distinctDates.length - 1];
      const datesLabel =
        !firstDate
          ? null
          : !lastDate || lastDate === firstDate
            ? formatAgendaDateBr(firstDate)
            : `${formatAgendaDateBr(firstDate)} a ${formatAgendaDateBr(
                lastDate,
              )}`;

      stages.push({
        phase,
        label: EVENT_TEAM_STAGE_LABELS[phase] ?? phase,
        status,
        daysCount: days.length,
        completedDaysCount,
        datesLabel,
      });
    }
    if (stages.length > 0) {
      result.set(eventId, stages);
    }
  }

  return result;
}

export async function listAgendaEvents(
  actor: AgendaActor,
  query: AgendaEventsQuery,
): Promise<AgendaRow[]> {
  const includeUnscheduled = Boolean(query.includeUnscheduled);

  const [eventsResult, leadsResult, blocksResult] = await Promise.all([
    pool.query<EventRow>(
      `SELECT e.id,
              e.lead_id,
              e.event_code,
              l.lead_code,
              e.name,
              e.status,
              e.equipment_status,
              e.event_start_at,
              e.event_end_at,
              e.event_complexity_id,
              ec.name AS complexity_name,
              e.contract_party_type,
              l.contract_party_type AS lead_contract_party_type,
              e.client_budget_cents,
              e.estimated_value_cents,
              e.video_notes,
              e.piso_light_way,
              e.pixel_line,
              e.dj_name,
              e.vj_name,
              e.band_name,
              e.date_changed_at,
              e.owner_user_id,
              e.coordinator_user_id,
              to_char(e.event_start_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS event_date,
              to_char(e.event_end_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS event_end_date,
              cp.is_pf AS client_is_pf,
              cp.is_pj AS client_is_pj,
              cp.name AS client_name,
              cp.trade_name AS client_trade_name,
              cp.legal_name AS client_legal_name,
              ap.is_pf AS agency_is_pf,
              ap.is_pj AS agency_is_pj,
              ap.name AS agency_name,
              ap.trade_name AS agency_trade_name,
              ap.legal_name AS agency_legal_name,
              v.name AS venue_name,
              op.is_pf AS owner_is_pf,
              op.is_pj AS owner_is_pj,
              op.name AS owner_name,
              op.trade_name AS owner_trade_name,
              op.legal_name AS owner_legal_name,
              coordp.is_pf AS coordinator_is_pf,
              coordp.is_pj AS coordinator_is_pj,
              coordp.name AS coordinator_name,
              coordp.trade_name AS coordinator_trade_name,
              coordp.legal_name AS coordinator_legal_name,
              EXISTS (
                SELECT 1 FROM contracts c
                WHERE c.lead_id = e.lead_id AND c.status = 'ASSINADO'
              ) AS contract_signed
       FROM events e
       LEFT JOIN crm_event_complexities ec ON ec.id = e.event_complexity_id
       LEFT JOIN crm_leads l ON l.id = e.lead_id
       LEFT JOIN people cp ON cp.id = e.client_person_id
       LEFT JOIN people ap ON ap.id = e.agency_person_id
       LEFT JOIN venues v ON v.id = e.venue_id
       LEFT JOIN users ou ON ou.id = e.owner_user_id
       LEFT JOIN people op ON op.id = ou.person_id
       LEFT JOIN users co ON co.id = e.coordinator_user_id
       LEFT JOIN people coordp ON coordp.id = co.person_id
       WHERE ${eventNotLostSql('e')}
       ORDER BY e.event_start_at ASC, e.event_number ASC`,
    ),
    pool.query<LeadRow>(
      `SELECT l.id,
              l.owner_user_id,
              l.lead_code,
              l.event_name,
              s.stage_kind AS status_stage_kind,
              s.name AS stage_name,
              l.client_budget_cents,
              l.estimated_value_cents,
              l.video_notes,
              l.piso_light_way,
              l.pixel_line,
              l.dj_name,
              l.vj_name,
              l.band_name,
              l.temp_client_name,
              l.event_complexity_id,
              ec.name AS complexity_name,
              to_char(l.expected_event_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS event_date,
              cp.is_pf AS client_is_pf,
              cp.is_pj AS client_is_pj,
              cp.name AS client_name,
              cp.trade_name AS client_trade_name,
              cp.legal_name AS client_legal_name,
              ap.is_pf AS agency_is_pf,
              ap.is_pj AS agency_is_pj,
              ap.name AS agency_name,
              ap.trade_name AS agency_trade_name,
              ap.legal_name AS agency_legal_name,
              v.name AS venue_name,
              op.is_pf AS owner_is_pf,
              op.is_pj AS owner_is_pj,
              op.name AS owner_name,
              op.trade_name AS owner_trade_name,
              op.legal_name AS owner_legal_name,
              EXISTS (
                SELECT 1 FROM contracts c
                WHERE c.lead_id = l.id AND c.status = 'ASSINADO'
              ) AS contract_signed
       FROM crm_leads l
       INNER JOIN crm_stages s ON s.id = l.stage_id
       LEFT JOIN crm_event_complexities ec ON ec.id = l.event_complexity_id
       LEFT JOIN people cp ON cp.id = l.client_person_id
       LEFT JOIN people ap ON ap.id = l.agency_person_id
       LEFT JOIN venues v ON v.id = l.venue_id
       LEFT JOIN users ou ON ou.id = l.owner_user_id
       LEFT JOIN people op ON op.id = ou.person_id
       WHERE s.stage_kind NOT IN ('WON', 'LOST')
         AND l.lost_at IS NULL
         AND (l.expected_event_at IS NOT NULL OR $1::boolean)
       ORDER BY l.expected_event_at ASC NULLS LAST, l.lead_number ASC`,
      [includeUnscheduled],
    ),
    pool.query<ScheduleBlockRow>(
      `SELECT b.id,
              b.user_id,
              b.start_date,
              b.end_date,
              b.notes,
              p.is_pf AS user_is_pf,
              p.is_pj AS user_is_pj,
              p.name AS user_name,
              p.trade_name AS user_trade_name,
              p.legal_name AS user_legal_name
       FROM user_schedule_blocks b
       INNER JOIN users u ON u.id = b.user_id
       LEFT JOIN people p ON p.id = u.person_id
       ORDER BY b.start_date ASC, b.created_at ASC`,
    ),
  ]);

  const eventIds = eventsResult.rows.map((row) => row.id);
  const leadIds = [
    ...new Set([
      ...eventsResult.rows.map((row) => row.lead_id),
      ...leadsResult.rows.map((row) => row.id),
    ]),
  ];

  const [
    eventLines,
    leadLines,
    eventCollaborators,
    leadCollaborators,
    eventStages,
    eventLifecycles,
  ] = await Promise.all([
    loadEventLinesMap(eventIds),
    loadLeadLinesMap(leadIds),
    loadEventCollaboratorsMap(eventIds),
    loadLeadCollaboratorsMap(leadIds),
    loadEventStagesMap(eventIds),
    loadEventLifecycles(eventIds),
  ]);
  // Linha de Lead na Agenda exibe exclusivamente `Lead evoluindo`, sem tags
  // operacionais de evento e sem etapas.
  const leadOnlyLifecycle = buildLeadEvolvingLifecycleFields();
  const fallbackEventLifecycle = buildEventLifecycleFields({
    lifecycleStatus: 'AWAITING_EQUIPMENT_LIST',
    tags: {
      contractPending: true,
      teamPending: true,
      equipmentRevision: false,
    },
  });

  const rows: AgendaRow[] = [];
  const now = new Date();

  for (const row of eventsResult.rows) {
    const lifecycle = eventLifecycles.get(row.id) ?? fallbackEventLifecycle;
    const lines = eventLines.get(row.id) ?? [];
    const effectiveLines =
      lines.length > 0
        ? lines
        : [
            {
              source_id: row.id,
              id: '',
              name: '',
              slug: '',
              sort_order: 0,
            },
          ];
    const collaborators = eventCollaborators.get(row.id) ?? [];
    const canEditInfo =
      isAgendaAdmin(actor) ||
      row.owner_user_id === actor.userId ||
      collaborators.includes(actor.userId);
    const recentlyChanged = isDateRecentlyChanged(row.date_changed_at, now);
    const isCanceled = row.status === 'CANCELADO';
    const contractorName =
      displayFromColumns(
        {
          isPf: row.client_is_pf,
          isPj: row.client_is_pj,
          name: row.client_name,
          tradeName: row.client_trade_name,
          legalName: row.client_legal_name,
        },
        'Cliente não informado',
      ) ?? 'Cliente não informado';
    const agencyName = displayFromColumns({
      isPf: row.agency_is_pf,
      isPj: row.agency_is_pj,
      name: row.agency_name,
      tradeName: row.agency_trade_name,
      legalName: row.agency_legal_name,
    });
    const producerName = displayFromColumns({
      isPf: row.owner_is_pf,
      isPj: row.owner_is_pj,
      name: row.owner_name,
      tradeName: row.owner_trade_name,
      legalName: row.owner_legal_name,
    });
    const coordinatorName = displayFromColumns({
      isPf: row.coordinator_is_pf,
      isPj: row.coordinator_is_pj,
      name: row.coordinator_name,
      tradeName: row.coordinator_trade_name,
      legalName: row.coordinator_legal_name,
    });

    for (const line of effectiveLines) {
      const lineCategory: AgendaLineCategory = line.id
        ? lineCategoryFor(line)
        : 'NONE';
      const lineKey = line.slug || 'GENERAL';
      rows.push({
        rowKey: `EVENT:${row.id}:${lineKey}`,
        sourceType: 'EVENT',
        sourceId: row.id,
        eventId: row.id,
        leadId: row.lead_id,
        eventCode: row.event_code,
        leadCode: row.lead_code,
        eventStatus: toAgendaEventStatus(row.status),
        equipmentStatus: toAgendaEquipmentStatus(row.equipment_status),
        statusLabel: lifecycle.lifecycleLabel,
        lifecycleStatus: lifecycle.lifecycleStatus,
        lifecycleLabel: lifecycle.lifecycleLabel,
        lifecycleTone: lifecycle.lifecycleTone,
        tags: lifecycle.tags,
        stages: eventStages.get(row.id) ?? [],
        lineId: line.id || null,
        lineKey,
        lineName: line.name || null,
        lineCategory,
        complexityId: row.event_complexity_id,
        complexityName: row.complexity_name,
        eventDate: row.event_date,
        eventEndDate: row.event_end_date || null,
        contractorName,
        agencyName,
        eventName: row.name,
        venueName: row.venue_name,
        producerName,
        coordinatorName,
        video: row.video_notes ?? '',
        pisoLightWay: row.piso_light_way ?? '',
        pixelLine: row.pixel_line ?? '',
        djName: row.dj_name ?? '',
        vjName: row.vj_name ?? '',
        bandName: row.band_name ?? '',
        rowTone: lineTone('EVENT', lineCategory, isCanceled, recentlyChanged),
        isDateRecentlyChanged: recentlyChanged,
        canEditInfo,
        isReservation: false,
        contractSigned: Boolean(row.contract_signed),
        scheduleBlockNotes: null,
      });
    }
  }

  for (const row of leadsResult.rows) {
    const lines = leadLines.get(row.id) ?? [];
    const effectiveLines =
      lines.length > 0
        ? lines
        : [
            {
              source_id: row.id,
              id: '',
              name: '',
              slug: '',
              sort_order: 0,
            },
          ];
    const collaborators = leadCollaborators.get(row.id) ?? [];
    const canEditInfo =
      isAgendaAdmin(actor) ||
      (row.owner_user_id !== null &&
        (row.owner_user_id === actor.userId ||
          collaborators.includes(actor.userId)));
    const contractorName =
      displayFromColumns(
        {
          isPf: row.client_is_pf,
          isPj: row.client_is_pj,
          name: row.client_name,
          tradeName: row.client_trade_name,
          legalName: row.client_legal_name,
        },
        null,
      ) ??
      row.temp_client_name ??
      'Cliente não informado';
    const agencyName = displayFromColumns({
      isPf: row.agency_is_pf,
      isPj: row.agency_is_pj,
      name: row.agency_name,
      tradeName: row.agency_trade_name,
      legalName: row.agency_legal_name,
    });
    const producerName = displayFromColumns({
      isPf: row.owner_is_pf,
      isPj: row.owner_is_pj,
      name: row.owner_name,
      tradeName: row.owner_trade_name,
      legalName: row.owner_legal_name,
    });
    const eventDate = row.event_date ?? '';

    for (const line of effectiveLines) {
      const lineCategory: AgendaLineCategory = line.id
        ? lineCategoryFor(line)
        : 'NONE';
      const lineKey = line.slug || 'GENERAL';
      rows.push({
        rowKey: `LEAD:${row.id}:${lineKey}`,
        sourceType: 'LEAD',
        sourceId: row.id,
        eventId: null,
        leadId: row.id,
        eventCode: null,
        leadCode: row.lead_code,
        eventStatus: null,
        equipmentStatus: null,
        statusLabel: leadOnlyLifecycle.lifecycleLabel,
        lifecycleStatus: leadOnlyLifecycle.lifecycleStatus,
        lifecycleLabel: leadOnlyLifecycle.lifecycleLabel,
        lifecycleTone: leadOnlyLifecycle.lifecycleTone,
        tags: leadOnlyLifecycle.tags,
        stages: [],
        lineId: line.id || null,
        lineKey,
        lineName: line.name || null,
        lineCategory,
        complexityId: row.event_complexity_id,
        complexityName: row.complexity_name,
        eventDate,
        eventEndDate: eventDate || null,
        contractorName,
        agencyName,
        eventName: row.event_name,
        venueName: row.venue_name,
        producerName,
        coordinatorName: null,
        video: row.video_notes ?? '',
        pisoLightWay: row.piso_light_way ?? '',
        pixelLine: row.pixel_line ?? '',
        djName: row.dj_name ?? '',
        vjName: row.vj_name ?? '',
        bandName: row.band_name ?? '',
        rowTone: lineTone('LEAD', lineCategory, false, false),
        isDateRecentlyChanged: false,
        canEditInfo,
        isReservation: true,
        contractSigned: Boolean(row.contract_signed),
        scheduleBlockNotes: null,
      });
    }
  }

  for (const block of blocksResult.rows) {
    const blockedUserName =
      displayFromColumns(
        {
          isPf: block.user_is_pf,
          isPj: block.user_is_pj,
          name: block.user_name,
          tradeName: block.user_trade_name,
          legalName: block.user_legal_name,
        },
        'Usuário',
      ) ?? 'Usuário';
    rows.push({
      rowKey: `SCHEDULE_BLOCK:${block.id}:GENERAL`,
      sourceType: 'SCHEDULE_BLOCK',
      sourceId: block.id,
      eventId: null,
      leadId: null,
      eventCode: null,
      leadCode: null,
      eventStatus: null,
      equipmentStatus: null,
      statusLabel: 'Agenda bloqueada',
      lifecycleStatus: null,
      lifecycleLabel: 'Agenda bloqueada',
      lifecycleTone: null,
      tags: {
        contractPending: false,
        teamPending: false,
        equipmentRevision: false,
      },
      stages: [],
      lineId: null,
      lineKey: 'GENERAL',
      lineName: null,
      lineCategory: 'NONE',
      complexityId: null,
      complexityName: null,
      eventDate: block.start_date,
      eventEndDate: block.end_date,
      contractorName: 'AGENDA BLOQUEADA',
      agencyName: 'AGENDA BLOQUEADA',
      eventName: 'AGENDA BLOQUEADA',
      venueName: 'AGENDA BLOQUEADA',
      producerName: 'AGENDA BLOQUEADA',
      coordinatorName: blockedUserName,
      video: '',
      pisoLightWay: '',
      pixelLine: '',
      djName: '',
      vjName: '',
      bandName: '',
      rowTone: 'BLUE_BLOCKED',
      isDateRecentlyChanged: false,
      canEditInfo: false,
      isReservation: false,
      contractSigned: false,
      scheduleBlockNotes: block.notes || null,
    });
  }

  const search = normalizeText(query.search);
  const parsedSearch = normalizeCodeSearch(query.search);
  const filtered = rows.filter((row) => {
    if (query.dateFrom) {
      if (!row.eventDate || row.eventDate < query.dateFrom) return false;
    }
    if (query.dateTo) {
      if (!row.eventDate || row.eventDate > query.dateTo) return false;
    }
    if (query.line !== 'ALL') {
      if (query.line === 'PINK' && row.lineCategory !== 'PINK') return false;
      if (query.line === 'CENICA' && row.lineCategory !== 'CENICA') return false;
      if (
        query.line === 'ONE_NICE_EXPERIENCE' &&
        row.lineCategory !== 'ONE_NICE_EXPERIENCE'
      ) {
        return false;
      }
    }
    if (query.complexityId && row.complexityId !== query.complexityId) {
      return false;
    }
    if (search) {
      const codeMatch =
        (parsedSearch.eventCode !== null &&
          row.eventCode === parsedSearch.eventCode) ||
        (parsedSearch.leadCode !== null &&
          row.leadCode === parsedSearch.leadCode) ||
        (parsedSearch.warehouseCode !== null &&
          (row.eventCode?.includes(parsedSearch.warehouseCode) ||
            row.leadCode?.includes(parsedSearch.warehouseCode)));
      if (!codeMatch) {
        const haystack = normalizeText(
          [
            row.eventCode,
            row.leadCode,
            row.contractorName,
            row.agencyName,
            row.eventName,
            row.venueName,
            row.producerName,
            row.coordinatorName,
            row.djName,
            row.vjName,
            row.bandName,
            row.video,
            row.pisoLightWay,
            row.pixelLine,
            row.lifecycleLabel,
            row.lifecycleStatus,
            row.tags.contractPending
              ? EVENT_OPERATIONAL_TAG_LABELS.contractPending
              : null,
            row.tags.teamPending
              ? EVENT_OPERATIONAL_TAG_LABELS.teamPending
              : null,
            row.tags.equipmentRevision
              ? EVENT_OPERATIONAL_TAG_LABELS.equipmentRevision
              : null,
          ]
            .filter(Boolean)
            .join(' '),
        );
        if (!haystack.includes(search)) return false;
      }
    }
    return true;
  });

  const codePriority = (row: AgendaRow): number => {
    if (
      (parsedSearch.eventCode !== null &&
        row.eventCode === parsedSearch.eventCode) ||
      (parsedSearch.leadCode !== null &&
        row.leadCode === parsedSearch.leadCode)
    ) {
      return 0;
    }
    return 1;
  };

  filtered.sort((left, right) => {
    const priorityDifference = codePriority(left) - codePriority(right);
    if (priorityDifference !== 0) return priorityDifference;
    if (!left.eventDate && right.eventDate) return 1;
    if (left.eventDate && !right.eventDate) return -1;
    if (left.eventDate !== right.eventDate) {
      return left.eventDate.localeCompare(right.eventDate);
    }
    return 0;
  });

  return filtered;
}

async function loadEventEditAccess(eventId: string) {
  const eventResult = await pool.query<{
    owner_user_id: string;
    lead_id: string;
    status: string;
  }>(
    `SELECT owner_user_id, lead_id, status FROM events WHERE id = $1 LIMIT 1`,
    [eventId],
  );
  const eventRow = eventResult.rows[0];
  if (!eventRow) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }
  const collaborators = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM event_collaborators WHERE event_id = $1`,
    [eventId],
  );
  return {
    ownerUserId: eventRow.owner_user_id,
    leadId: eventRow.lead_id,
    status: eventRow.status,
    collaboratorIds: collaborators.rows.map((row) => row.user_id),
  };
}

async function loadLeadEditAccess(leadId: string) {
  const leadResult = await pool.query<{
    owner_user_id: string | null;
    stage_kind: string;
  }>(
    `SELECT l.owner_user_id, s.stage_kind
     FROM crm_leads l
     INNER JOIN crm_stages s ON s.id = l.stage_id
     WHERE l.id = $1 LIMIT 1`,
    [leadId],
  );
  const leadRow = leadResult.rows[0];
  if (!leadRow) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }
  const collaborators = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM crm_lead_collaborators WHERE lead_id = $1`,
    [leadId],
  );
  return {
    ownerUserId: leadRow.owner_user_id,
    stageKind: leadRow.stage_kind,
    collaboratorIds: collaborators.rows.map((row) => row.user_id),
  };
}

function assertCanEditAgendaItem(
  actor: AgendaActor,
  ownerUserId: string | null,
  collaboratorIds: string[],
): void {
  const allowed =
    isAgendaAdmin(actor) ||
    (ownerUserId !== null &&
      (ownerUserId === actor.userId || collaboratorIds.includes(actor.userId)));
  if (!allowed) {
    throw new HttpError(
      403,
      'AGENDA_EDIT_FORBIDDEN',
      'Você não possui permissão para editar este item da Agenda de Eventos.',
    );
  }
}

export async function getAgendaEventDetail(
  eventId: string,
  actor: AgendaActor,
): Promise<EventDetail> {
  const access = await loadEventEditAccess(eventId);
  assertCanEditAgendaItem(actor, access.ownerUserId, access.collaboratorIds);
  return getEventDetail(eventId, toEventActor(actor));
}

export async function updateAgendaEvent(
  eventId: string,
  input: EventUpdateRequest,
  actor: AgendaActor,
): Promise<EventDetail> {
  assertSingleEventLineSelection(input.eventLineIds);
  const access = await loadEventEditAccess(eventId);
  assertCanEditAgendaItem(actor, access.ownerUserId, access.collaboratorIds);
  return updateEvent(eventId, input, toEventActor(actor));
}

export async function getAgendaLeadDetail(
  leadId: string,
  actor: AgendaActor,
): Promise<CrmLead> {
  const access = await loadLeadEditAccess(leadId);
  assertCanEditAgendaItem(actor, access.ownerUserId, access.collaboratorIds);
  return getLeadDetail(leadId, toCrmActor(actor));
}

export async function updateAgendaLead(
  leadId: string,
  input: CrmLeadUpdateRequest,
  actor: AgendaActor,
): Promise<CrmLead> {
  assertSingleEventLineSelection(input.eventLineIds);
  const access = await loadLeadEditAccess(leadId);
  assertCanEditAgendaItem(actor, access.ownerUserId, access.collaboratorIds);
  if (access.stageKind === 'WON' || access.stageKind === 'LOST') {
    throw new HttpError(
      409,
      'AGENDA_LEAD_LOCKED',
      'Este lead já foi encerrado e não pode ser editado pela agenda.',
    );
  }
  return updateLead(leadId, input, toCrmActor(actor));
}

export async function getAgendaEventDateKey(eventId: string): Promise<string> {
  const result = await pool.query<{ event_start_at: Date }>(
    `SELECT event_start_at FROM events WHERE id = $1 LIMIT 1`,
    [eventId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }
  return toSaoPauloDateKey(row.event_start_at);
}
