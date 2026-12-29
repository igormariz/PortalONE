import {
  buildEventLifecycleFields,
  buildLeadEvolvingLifecycleFields,
  type EventLifecycleFields,
  type EventLifecycleStatus,
  type EventOperationalTags,
} from '@portalone/shared';
import { pool } from '../../db/client.js';

type EventLifecycleRow = {
  id: string;
  lead_id: string;
  status: string;
};

type DemandAggregateRow = {
  event_id: string;
  target_type: string;
  model_id: string;
  quantity: number | string;
};

type CommittedAggregateRow = {
  event_id: string;
  target_type: string;
  model_id: string;
  quantity: number | string;
};

type EquipmentListRow = {
  id: string;
  event_id: string;
  list_number: number;
  status: string;
  sent_at: Date | null;
};

type TeamDayRow = {
  event_id: string;
  id: string;
  stage_type: string;
  day_number: number;
  started_at: Date | null;
  finished_at: Date | null;
  assignment_count: number | string;
};

type CountRow = {
  event_id: string;
  value: number | string;
};

type FieldStage = 'MONTAGEM' | 'EXECUCAO' | 'DESMONTAGEM';

const FIELD_STAGE_META: Array<{
  stage: FieldStage;
  baseLabel: string;
  startedStatus: EventLifecycleStatus;
  finishedStatus: EventLifecycleStatus;
}> = [
  {
    stage: 'MONTAGEM',
    baseLabel: 'Montagem',
    startedStatus: 'ASSEMBLY_STARTED',
    finishedStatus: 'ASSEMBLY_FINISHED',
  },
  {
    stage: 'EXECUCAO',
    baseLabel: 'Execução',
    startedStatus: 'EXECUTION_STARTED',
    finishedStatus: 'EXECUTION_FINISHED',
  },
  {
    stage: 'DESMONTAGEM',
    baseLabel: 'Desmontagem',
    startedStatus: 'DISMANTLING_STARTED',
    finishedStatus: 'DISMANTLING_FINISHED',
  },
];

type NormalizedList = {
  listNumber: number;
  status: string;
  sentAt: Date | null;
};

type NormalizedDay = {
  stageType: string;
  dayNumber: number;
  startedAt: Date | null;
  finishedAt: Date | null;
  assignmentCount: number;
};

function aggregateKey(targetType: string, modelId: string): string {
  return `${targetType}:${modelId}`;
}

function resolveEquipmentLifecycle(input: {
  lists: NormalizedList[];
  planned: Map<string, number>;
}): {
  status: EventLifecycleStatus;
  hasSentAny: boolean;
  hasEditing: boolean;
  hasUnfinishedExtraList: boolean;
} {
  const { lists, planned } = input;
  const hasPositiveDemand = [...planned.values()].some(
    (quantity) => quantity > 0,
  );
  const hasCompleted = lists.some((list) => list.status === 'COMPLETED');
  const hasInSeparation = lists.some(
    (list) => list.status === 'IN_SEPARATION',
  );
  const hasSentAtWarehouse = lists.some(
    (list) =>
      list.status === 'SENT' ||
      (list.status === 'EDITING' && list.sentAt !== null),
  );
  const hasEditing = lists.some((list) => list.status === 'EDITING');
  const hasSentAny = lists.some(
    (list) => list.sentAt !== null || list.status !== 'EDITING',
  );
  const hasUnfinishedExtraList = lists.some(
    (list) => list.listNumber >= 2 && list.status !== 'COMPLETED',
  );

  let status: EventLifecycleStatus;
  if (hasCompleted) {
    status = 'EQUIPMENT_SEPARATED';
  } else if (hasInSeparation) {
    status = 'SEPARATING_EQUIPMENT';
  } else if (hasSentAtWarehouse) {
    status = 'EQUIPMENT_LIST_AT_WAREHOUSE';
  } else if (hasEditing || hasPositiveDemand) {
    status = 'CREATING_EQUIPMENT_LIST';
  } else {
    status = 'AWAITING_EQUIPMENT_LIST';
  }

  return {
    status,
    hasSentAny,
    hasEditing,
    hasUnfinishedExtraList,
  };
}

function computePendingDelta(input: {
  planned: Map<string, number>;
  committed: Map<string, number>;
}): boolean {
  const keys = new Set([
    ...input.planned.keys(),
    ...input.committed.keys(),
  ]);
  for (const key of keys) {
    const plannedQuantity = input.planned.get(key) ?? 0;
    const committedQuantity = input.committed.get(key) ?? 0;
    if (plannedQuantity !== committedQuantity) return true;
  }
  return false;
}

function computeFieldStage(input: {
  days: NormalizedDay[];
  stageType: FieldStage;
}): {
  status: EventLifecycleStatus;
  label: string;
} | null {
  const meta = FIELD_STAGE_META.find((item) => item.stage === input.stageType);
  if (!meta) return null;

  const stageDays = input.days.filter(
    (day) => day.stageType === input.stageType,
  );
  if (stageDays.length === 0) return null;

  const startedDays = stageDays.filter(
    (day) => day.startedAt !== null || day.finishedAt !== null,
  );
  if (startedDays.length === 0) return null;

  const totalDays = stageDays.length;
  const finishedDays = stageDays.filter((day) => day.finishedAt !== null).length;
  const allFinished = finishedDays === totalDays;
  const maxStartedDay = startedDays.reduce(
    (max, day) => Math.max(max, day.dayNumber),
    1,
  );
  const progressDay = allFinished
    ? totalDays
    : Math.min(totalDays, Math.max(finishedDays, maxStartedDay, 1));
  const actionLabel = allFinished ? 'finalizada' : 'iniciada';
  const baseLabel = `${meta.baseLabel} ${actionLabel}`;
  const label =
    totalDays > 1 ? `${baseLabel} ${progressDay}/${totalDays}` : baseLabel;

  return {
    status: allFinished ? meta.finishedStatus : meta.startedStatus,
    label,
  };
}

function buildLifecycleSnapshot(input: {
  status: string;
  lists: NormalizedList[];
  days: NormalizedDay[];
  pendingReturnCount: number;
  returnCheckCount: number;
  contractSigned: boolean;
  pendingDelta: boolean;
  planned: Map<string, number>;
}): EventLifecycleFields {
  const teamPending =
    input.days.length === 0 ||
    input.days.some((day) => day.assignmentCount === 0);
  const equipment = resolveEquipmentLifecycle({
    lists: input.lists,
    planned: input.planned,
  });
  const equipmentRevision =
    equipment.hasSentAny &&
    (equipment.hasEditing ||
      equipment.hasUnfinishedExtraList ||
      input.pendingDelta);
  const tags: EventOperationalTags = {
    contractPending: !input.contractSigned,
    teamPending,
    equipmentRevision,
  };

  if (input.status === 'CANCELADO') {
    return buildEventLifecycleFields({
      lifecycleStatus: 'EVENT_CANCELED',
      tags,
    });
  }

  if (input.status === 'FINALIZADO') {
    return buildEventLifecycleFields({
      lifecycleStatus: 'EVENT_COMPLETED',
      tags,
    });
  }

  const dismantlingDays = input.days.filter(
    (day) => day.stageType === 'DESMONTAGEM',
  );
  const dismantlingFinished =
    dismantlingDays.length > 0 &&
    dismantlingDays.every((day) => day.finishedAt !== null);

  if (dismantlingFinished) {
    if (input.pendingReturnCount <= 0) {
      return buildEventLifecycleFields({
        lifecycleStatus: 'EVENT_COMPLETED',
        tags,
      });
    }
    const lifecycleStatus: EventLifecycleStatus =
      input.returnCheckCount > 0
        ? 'CHECKING_EQUIPMENT'
        : 'AWAITING_EQUIPMENT_CHECK';
    return buildEventLifecycleFields({ lifecycleStatus, tags });
  }

  let activeStage:
    | { status: EventLifecycleStatus; label: string }
    | null = null;
  for (const meta of FIELD_STAGE_META) {
    const stage = computeFieldStage({
      days: input.days,
      stageType: meta.stage,
    });
    if (stage) activeStage = stage;
  }

  if (activeStage) {
    return buildEventLifecycleFields({
      lifecycleStatus: activeStage.status,
      lifecycleLabel: activeStage.label,
      tags,
    });
  }

  return buildEventLifecycleFields({
    lifecycleStatus: equipment.status,
    tags,
  });
}

/**
 * Carrega o ciclo de vida de vários eventos em lote (sem N+1), usando
 * consultas agregadas com `ANY($1::uuid[])` sobre as tabelas existentes.
 */
export async function loadEventLifecycles(
  eventIds: string[],
): Promise<Map<string, EventLifecycleFields>> {
  const uniqueEventIds = [...new Set(eventIds.filter(Boolean))];
  const result = new Map<string, EventLifecycleFields>();
  if (uniqueEventIds.length === 0) return result;

  const eventRowsResult = await pool.query<EventLifecycleRow>(
    `SELECT id, lead_id, status
     FROM events
     WHERE id = ANY($1::uuid[])`,
    [uniqueEventIds],
  );
  const eventRows = eventRowsResult.rows;
  if (eventRows.length === 0) return result;

  const leadIds = [...new Set(eventRows.map((row) => row.lead_id))];

  const [
    signedContractsResult,
    demandsResult,
    committedResult,
    listsResult,
    daysResult,
    returnChecksResult,
    pendingReturnsResult,
  ] = await Promise.all([
    pool.query<{ lead_id: string }>(
      `SELECT DISTINCT lead_id
       FROM contracts
       WHERE lead_id = ANY($1::uuid[])
         AND status = 'ASSINADO'`,
      [leadIds],
    ),
    pool.query<DemandAggregateRow>(
      `SELECT event_id,
              target_type,
              COALESCE(item_model_id, case_model_id) AS model_id,
              SUM(quantity)::int AS quantity
       FROM logistics_demands
       WHERE event_id = ANY($1::uuid[])
         AND COALESCE(item_model_id, case_model_id) IS NOT NULL
       GROUP BY event_id, target_type, COALESCE(item_model_id, case_model_id)`,
      [uniqueEventIds],
    ),
    pool.query<CommittedAggregateRow>(
      `SELECT eel.event_id,
              eli.target_type,
              COALESCE(eli.equipment_id, eli.case_model_id) AS model_id,
              SUM(
                CASE WHEN eli.action_type = 'REMOVED'
                  THEN -eli.quantity
                  ELSE eli.quantity
                END
              )::int AS quantity
       FROM event_equipment_list_items eli
       INNER JOIN event_equipment_lists eel ON eel.id = eli.list_id
       WHERE eel.event_id = ANY($1::uuid[])
         AND eel.status <> 'EDITING'
         AND COALESCE(eli.equipment_id, eli.case_model_id) IS NOT NULL
       GROUP BY eel.event_id, eli.target_type, COALESCE(eli.equipment_id, eli.case_model_id)`,
      [uniqueEventIds],
    ),
    pool.query<EquipmentListRow>(
      `SELECT id, event_id, list_number, status, sent_at
       FROM event_equipment_lists
       WHERE event_id = ANY($1::uuid[])
       ORDER BY event_id, list_number`,
      [uniqueEventIds],
    ),
    pool.query<TeamDayRow>(
      `SELECT d.event_id,
              d.id,
              d.stage_type,
              d.day_number,
              d.started_at,
              d.finished_at,
              (SELECT COUNT(*)::int
                 FROM event_team_assignments a
                WHERE a.event_team_day_id = d.id) AS assignment_count
       FROM event_team_days d
       WHERE d.event_id = ANY($1::uuid[])
       ORDER BY d.event_id, d.work_date, d.day_number, d.id`,
      [uniqueEventIds],
    ),
    pool.query<CountRow>(
      `SELECT event_id, COUNT(*)::int AS value
       FROM warehouse_return_checks
       WHERE event_id = ANY($1::uuid[])
       GROUP BY event_id`,
      [uniqueEventIds],
    ),
    pool.query<CountRow>(
      `SELECT la.event_id, COUNT(*)::int AS value
       FROM logistics_allocations la
       WHERE la.event_id = ANY($1::uuid[])
         AND la.parent_allocation_id IS NULL
         AND la.status IN ('ALOCADO', 'RETIRADO')
         AND (la.case_id IS NOT NULL OR la.asset_id IS NOT NULL)
         AND NOT EXISTS (
           SELECT 1
           FROM warehouse_return_checks rc
           WHERE rc.allocation_id = la.id
         )
       GROUP BY la.event_id`,
      [uniqueEventIds],
    ),
  ]);

  const signedLeadIds = new Set(
    signedContractsResult.rows.map((row) => row.lead_id),
  );

  const plannedByEvent = new Map<string, Map<string, number>>();
  for (const row of demandsResult.rows) {
    const planned =
      plannedByEvent.get(row.event_id) ?? new Map<string, number>();
    planned.set(
      aggregateKey(row.target_type, row.model_id),
      Number(row.quantity ?? 0),
    );
    plannedByEvent.set(row.event_id, planned);
  }

  const committedByEvent = new Map<string, Map<string, number>>();
  for (const row of committedResult.rows) {
    const committed =
      committedByEvent.get(row.event_id) ?? new Map<string, number>();
    committed.set(
      aggregateKey(row.target_type, row.model_id),
      Number(row.quantity ?? 0),
    );
    committedByEvent.set(row.event_id, committed);
  }

  const listsByEvent = new Map<string, NormalizedList[]>();
  for (const row of listsResult.rows) {
    const list = listsByEvent.get(row.event_id) ?? [];
    list.push({
      listNumber: Number(row.list_number),
      status: row.status,
      sentAt: row.sent_at,
    });
    listsByEvent.set(row.event_id, list);
  }

  const daysByEvent = new Map<string, NormalizedDay[]>();
  for (const row of daysResult.rows) {
    const days = daysByEvent.get(row.event_id) ?? [];
    days.push({
      stageType: row.stage_type,
      dayNumber: Number(row.day_number),
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      assignmentCount: Number(row.assignment_count ?? 0),
    });
    daysByEvent.set(row.event_id, days);
  }

  const returnChecksByEvent = new Map(
    returnChecksResult.rows.map((row) => [row.event_id, Number(row.value ?? 0)]),
  );
  const pendingReturnsByEvent = new Map(
    pendingReturnsResult.rows.map((row) => [
      row.event_id,
      Number(row.value ?? 0),
    ]),
  );

  for (const eventRow of eventRows) {
    const planned = plannedByEvent.get(eventRow.id) ?? new Map();
    const committed = committedByEvent.get(eventRow.id) ?? new Map();
    const lists = listsByEvent.get(eventRow.id) ?? [];
    const days = daysByEvent.get(eventRow.id) ?? [];
    result.set(
      eventRow.id,
      buildLifecycleSnapshot({
        status: eventRow.status,
        lists,
        days,
        pendingReturnCount: pendingReturnsByEvent.get(eventRow.id) ?? 0,
        returnCheckCount: returnChecksByEvent.get(eventRow.id) ?? 0,
        contractSigned: signedLeadIds.has(eventRow.lead_id),
        pendingDelta: computePendingDelta({ planned, committed }),
        planned,
      }),
    );
  }

  return result;
}

export async function getEventLifecycle(
  eventId: string,
): Promise<EventLifecycleFields> {
  const map = await loadEventLifecycles([eventId]);
  const snapshot = map.get(eventId);
  if (snapshot) return snapshot;
  return buildEventLifecycleFields({
    lifecycleStatus: 'AWAITING_EQUIPMENT_LIST',
    tags: { contractPending: true, teamPending: true, equipmentRevision: false },
  });
}

/**
 * Ciclo de vida de leads em lote: leads com evento vinculado usam o estado
 * oficial do evento; leads ativos sem evento ficam em `Lead evoluindo`.
 */
export async function loadLeadLifecycles(
  leadIds: string[],
): Promise<Map<string, EventLifecycleFields>> {
  const uniqueLeadIds = [...new Set(leadIds.filter(Boolean))];
  const result = new Map<string, EventLifecycleFields>();
  if (uniqueLeadIds.length === 0) return result;

  const [eventLinksResult, signedContractsResult] = await Promise.all([
    pool.query<{ id: string; lead_id: string }>(
      `SELECT id, lead_id FROM events WHERE lead_id = ANY($1::uuid[])`,
      [uniqueLeadIds],
    ),
    pool.query<{ lead_id: string }>(
      `SELECT DISTINCT lead_id
       FROM contracts
       WHERE lead_id = ANY($1::uuid[])
         AND status = 'ASSINADO'`,
      [uniqueLeadIds],
    ),
  ]);

  const eventByLead = new Map(
    eventLinksResult.rows.map((row) => [row.lead_id, row.id]),
  );
  const eventLifecycles = await loadEventLifecycles(
    eventLinksResult.rows.map((row) => row.id),
  );
  const signedLeadIds = new Set(
    signedContractsResult.rows.map((row) => row.lead_id),
  );

  for (const leadId of uniqueLeadIds) {
    const eventId = eventByLead.get(leadId);
    const eventLifecycle = eventId ? eventLifecycles.get(eventId) : undefined;
    if (eventLifecycle) {
      result.set(leadId, eventLifecycle);
      continue;
    }
    result.set(
      leadId,
      buildLeadEvolvingLifecycleFields({
        contractSigned: signedLeadIds.has(leadId),
        hasFieldStages: false,
        allDaysStaffed: false,
      }),
    );
  }

  return result;
}

export async function getLeadLifecycle(
  leadId: string,
): Promise<EventLifecycleFields> {
  const map = await loadLeadLifecycles([leadId]);
  return (
    map.get(leadId) ??
    buildLeadEvolvingLifecycleFields({
      contractSigned: false,
      hasFieldStages: false,
      allDaysStaffed: false,
    })
  );
}
