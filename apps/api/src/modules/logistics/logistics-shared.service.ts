import type { LogisticsAllocationStatus } from '@portalone/shared';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import {
  eventActivities,
  events,
  logisticsAllocations,
  logisticsBulkCheckouts,
  warehouseAssets,
  warehouseCases,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { formatEventCode } from '../events/event-lookup.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';
import {
  addWarehouseHistory,
  type WarehouseDb,
} from '../warehouse/warehouse-shared.service.js';

export type LogisticsActor = {
  userId: string;
  permissions: string[];
};

export type LogisticsDb = WarehouseDb;

export const ACTIVE_ALLOCATION_STATUSES: readonly LogisticsAllocationStatus[] = [
  'ALOCADO',
  'RETIRADO',
];

export const NON_CANCELLED_ALLOCATION_STATUSES: readonly LogisticsAllocationStatus[] =
  ['ALOCADO', 'RETIRADO', 'DEVOLVIDO', 'AVARIADO'];

export function canManageLogistics(actor: LogisticsActor): boolean {
  return actor.permissions.includes('logistics:manage');
}

export function assertEventLogisticsMutable(event: {
  status: string;
  eventNumber: number;
}): void {
  if (event.status === 'FINALIZADO' || event.status === 'CANCELADO') {
    throw new HttpError(
      409,
      'LOGISTICS_EVENT_TERMINAL',
      `O evento ${formatEventCode(event.eventNumber)} está ${event.status.toLowerCase()} e não aceita movimentações de logística.`,
    );
  }
}

export async function lockEventForLogistics(
  executor: LogisticsDb,
  eventId: string,
  options: { requireMutable?: boolean } = {},
) {
  const [event] = await executor
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1)
    .for('update');

  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  if (options.requireMutable !== false) {
    assertEventLogisticsMutable(event);
  }

  return event;
}

export async function loadEventForLogistics(
  executor: LogisticsDb,
  eventId: string,
) {
  const [event] = await executor
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1);

  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  return event;
}

export function assertLogisticsWindow(
  event: { logisticsDepartureAt: Date | null; logisticsReturnAt: Date | null },
): { departure: Date; ret: Date } {
  if (!event.logisticsDepartureAt || !event.logisticsReturnAt) {
    throw new HttpError(
      409,
      'LOGISTICS_WINDOW_REQUIRED',
      'Defina a janela logística (saída e retorno do armazém) antes de movimentar equipamentos.',
    );
  }

  return {
    departure: event.logisticsDepartureAt,
    ret: event.logisticsReturnAt,
  };
}

export async function addLogisticsHistory(
  executor: LogisticsDb,
  input: {
    eventId: string;
    entityType: 'ASSET' | 'CASE';
    assetId?: string | null;
    caseId?: string | null;
    action:
      | 'ALLOCATED'
      | 'DEALLOCATED'
      | 'CHECKED_OUT'
      | 'CHECKED_IN'
      | 'DAMAGED_IN_EVENT';
    fromStatus?: string | null;
    toStatus?: string | null;
    relatedCaseId?: string | null;
    notes?: string | null;
    actorUserId?: string | null;
  },
): Promise<void> {
  await addWarehouseHistory(executor, {
    entityType: input.entityType,
    assetId: input.assetId ?? null,
    caseId: input.caseId ?? null,
    action: input.action,
    fromStatus: input.fromStatus ?? null,
    toStatus: input.toStatus ?? null,
    relatedCaseId: input.relatedCaseId ?? null,
    relatedEventId: input.eventId,
    notes: input.notes ?? null,
    actorUserId: input.actorUserId ?? null,
  });
}

export async function addLogisticsActivity(
  executor: LogisticsDb,
  input: {
    eventId: string;
    title: string;
    body?: string | null;
    actorUserId: string;
  },
): Promise<void> {
  await executor.insert(eventActivities).values({
    eventId: input.eventId,
    kind: 'SYSTEM',
    title: input.title,
    body: input.body ?? null,
    createdBy: input.actorUserId,
  });
}

export function throwOverbookingError(
  entityType: 'ASSET' | 'CASE',
  entityCode: string,
  eventNumber: number,
): never {
  const eventCode = formatEventCode(eventNumber);
  throw new HttpError(
    409,
    'LOGISTICS_OVERBOOKING_CONFLICT',
    `${entityCode} já está reservado no evento ${eventCode} em um período sobreposto.`,
    { entityType, entityCode, eventCode },
  );
}

export function mapOverbookingDatabaseError(error: unknown): never {
  if (getPostgresErrorCode(error) === '23P01') {
    throw new HttpError(
      409,
      'LOGISTICS_OVERBOOKING_CONFLICT',
      'O equipamento já possui uma reserva ativa em período sobreposto. Atualize a agenda e tente novamente.',
    );
  }

  throw error;
}

export async function findOverlappingAllocations(
  executor: LogisticsDb,
  input: {
    assetIds?: string[];
    caseIds?: string[];
    departure: Date;
    ret: Date;
    excludeEventId?: string;
  },
) {
  const conditions = [
    inArray(logisticsAllocations.status, [...ACTIVE_ALLOCATION_STATUSES]),
    sql`${logisticsAllocations.reservedPeriod} && tstzrange(${input.departure}::timestamptz, ${input.ret}::timestamptz, '[)')`,
  ];

  const entityConditions = [
    ...(input.assetIds && input.assetIds.length > 0
      ? [inArray(logisticsAllocations.assetId, input.assetIds)]
      : []),
    ...(input.caseIds && input.caseIds.length > 0
      ? [inArray(logisticsAllocations.caseId, input.caseIds)]
      : []),
  ];

  if (entityConditions.length === 0) {
    return [];
  }

  conditions.push(
    entityConditions.length === 1
      ? entityConditions[0]!
      : or(...entityConditions)!,
  );

  if (input.excludeEventId) {
    conditions.push(sql`${logisticsAllocations.eventId} <> ${input.excludeEventId}`);
  }

  return executor
    .select({
      id: logisticsAllocations.id,
      eventId: logisticsAllocations.eventId,
      eventNumber: events.eventNumber,
      assetId: logisticsAllocations.assetId,
      caseId: logisticsAllocations.caseId,
      status: logisticsAllocations.status,
    })
    .from(logisticsAllocations)
    .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
    .where(and(...conditions))
    .limit(10);
}

export async function assertEventHasNoPendingAllocations(
  executor: LogisticsDb,
  eventId: string,
): Promise<void> {
  const [pending] = await executor
    .select({ id: logisticsAllocations.id })
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        inArray(logisticsAllocations.status, [...ACTIVE_ALLOCATION_STATUSES]),
      ),
    )
    .limit(1);

  if (pending) {
    throw new HttpError(
      409,
      'EVENT_HAS_PENDING_ALLOCATIONS',
      'Finalize o retorno de todas as unidades alocadas ou retire as alocações pendentes antes de finalizar o evento.',
    );
  }

  const [pendingBulk] = await executor
    .select({ id: logisticsBulkCheckouts.id })
    .from(logisticsBulkCheckouts)
    .where(
      and(
        eq(logisticsBulkCheckouts.eventId, eventId),
        sql`${logisticsBulkCheckouts.checkedOutQuantity} > ${logisticsBulkCheckouts.checkedInQuantity} + ${logisticsBulkCheckouts.damagedOrMissingQuantity}`,
      ),
    )
    .limit(1);

  if (pendingBulk) {
    throw new HttpError(
      409,
      'EVENT_HAS_PENDING_ALLOCATIONS',
      'Finalize o retorno de todas as unidades por quantidade antes de finalizar o evento.',
    );
  }
}

export async function assertEventHasNoCheckedOutEquipment(
  executor: LogisticsDb,
  eventId: string,
): Promise<void> {
  const [checkedOut] = await executor
    .select({ id: logisticsAllocations.id })
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        eq(logisticsAllocations.status, 'RETIRADO'),
      ),
    )
    .limit(1);

  if (checkedOut) {
    throw new HttpError(
      409,
      'EVENT_HAS_CHECKED_OUT_EQUIPMENT',
      'Faça o check-in de todos os equipamentos que estão em campo antes de cancelar o evento.',
    );
  }

  const [checkedOutBulk] = await executor
    .select({ id: logisticsBulkCheckouts.id })
    .from(logisticsBulkCheckouts)
    .where(
      and(
        eq(logisticsBulkCheckouts.eventId, eventId),
        sql`${logisticsBulkCheckouts.checkedOutQuantity} > ${logisticsBulkCheckouts.checkedInQuantity} + ${logisticsBulkCheckouts.damagedOrMissingQuantity}`,
      ),
    )
    .limit(1);

  if (checkedOutBulk) {
    throw new HttpError(
      409,
      'EVENT_HAS_CHECKED_OUT_EQUIPMENT',
      'Faça o check-in de todos os itens por quantidade que estão em campo antes de cancelar o evento.',
    );
  }
}

export async function cancelAllocatedForCancelledEvent(
  executor: LogisticsDb,
  eventId: string,
  actorUserId: string,
): Promise<number> {
  const rows = await executor
    .select({
      id: logisticsAllocations.id,
      entityType: logisticsAllocations.entityType,
      assetId: logisticsAllocations.assetId,
      caseId: logisticsAllocations.caseId,
    })
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        eq(logisticsAllocations.status, 'ALOCADO'),
      ),
    )
    .for('update');

  if (rows.length === 0) return 0;

  await executor
    .update(logisticsAllocations)
    .set({ status: 'CANCELADO', updatedAt: new Date() })
    .where(inArray(logisticsAllocations.id, rows.map((row) => row.id)));

  for (const row of rows) {
    await addLogisticsHistory(executor, {
      eventId,
      entityType: row.entityType as 'ASSET' | 'CASE',
      assetId: row.assetId,
      caseId: row.caseId,
      action: 'DEALLOCATED',
      fromStatus: 'ALOCADO',
      toStatus: 'CANCELADO',
      notes: 'Reserva cancelada automaticamente pelo cancelamento do evento.',
      actorUserId,
    });
  }

  return rows.length;
}

export async function assertNoActiveAllocationsToClearWindow(
  executor: LogisticsDb,
  eventId: string,
): Promise<void> {
  const [active] = await executor
    .select({ id: logisticsAllocations.id })
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        inArray(logisticsAllocations.status, [...ACTIVE_ALLOCATION_STATUSES]),
      ),
    )
    .limit(1);

  if (active) {
    throw new HttpError(
      409,
      'LOGISTICS_ACTIVE_ALLOCATIONS_EXIST',
      'Desaloque ou faça o check-in de todas as unidades antes de limpar a janela logística.',
    );
  }

  const [activeBulk] = await executor
    .select({ id: logisticsBulkCheckouts.id })
    .from(logisticsBulkCheckouts)
    .where(
      and(
        eq(logisticsBulkCheckouts.eventId, eventId),
        sql`${logisticsBulkCheckouts.checkedOutQuantity} > ${logisticsBulkCheckouts.checkedInQuantity} + ${logisticsBulkCheckouts.damagedOrMissingQuantity}`,
      ),
    )
    .limit(1);

  if (activeBulk) {
    throw new HttpError(
      409,
      'LOGISTICS_ACTIVE_ALLOCATIONS_EXIST',
      'Faça o check-in de todos os itens por quantidade antes de limpar a janela logística.',
    );
  }
}

export async function rescheduleEventAllocations(
  executor: LogisticsDb,
  eventId: string,
  departure: Date,
  ret: Date,
): Promise<void> {
  await executor
    .update(logisticsAllocations)
    .set({
      reservedPeriod: sql`tstzrange(${departure}::timestamptz, ${ret}::timestamptz, '[)')`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        inArray(logisticsAllocations.status, [...ACTIVE_ALLOCATION_STATUSES]),
      ),
    );
}


export async function validateLogisticsWindowForAllocations(
  executor: LogisticsDb,
  eventId: string,
  departure: Date,
  ret: Date,
): Promise<void> {
  const allocations = await executor
    .select({
      id: logisticsAllocations.id,
      entityType: logisticsAllocations.entityType,
      assetId: logisticsAllocations.assetId,
      caseId: logisticsAllocations.caseId,
      checkedOutAt: logisticsAllocations.checkedOutAt,
    })
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.eventId, eventId),
        inArray(logisticsAllocations.status, [...ACTIVE_ALLOCATION_STATUSES]),
      ),
    )
    .for('update');

  if (allocations.length === 0) return;

  const checkedOutAt = allocations
    .map((allocation) => allocation.checkedOutAt)
    .filter((value): value is Date => value instanceof Date)
    .sort((left, right) => left.getTime() - right.getTime())[0];

  if (checkedOutAt && departure.getTime() > checkedOutAt.getTime()) {
    throw new HttpError(
      409,
      'LOGISTICS_WINDOW_RETROACTIVE_INVALID',
      'A nova saída não pode ser posterior ao horário em que equipamentos já retirados deixaram o armazém.',
    );
  }

  const assetIds = allocations
    .map((allocation) => allocation.assetId)
    .filter((id): id is string => Boolean(id));
  const caseIds = allocations
    .map((allocation) => allocation.caseId)
    .filter((id): id is string => Boolean(id));

  const conflicts = [
    ...(assetIds.length > 0
      ? await findOverlappingAllocations(executor, {
          assetIds,
          departure,
          ret,
          excludeEventId: eventId,
        })
      : []),
    ...(caseIds.length > 0
      ? await findOverlappingAllocations(executor, {
          caseIds,
          departure,
          ret,
          excludeEventId: eventId,
        })
      : []),
  ];

  const conflict = conflicts[0];
  if (!conflict) return;

  if (conflict.assetId) {
    const [asset] = await executor
      .select({ assetCode: warehouseAssets.assetCode })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.id, conflict.assetId))
      .limit(1);
    throwOverbookingError(
      'ASSET',
      asset?.assetCode ?? 'Equipamento',
      conflict.eventNumber,
    );
  }

  if (conflict.caseId) {
    const [caseRow] = await executor
      .select({ caseCode: warehouseCases.caseCode })
      .from(warehouseCases)
      .where(eq(warehouseCases.id, conflict.caseId))
      .limit(1);
    throwOverbookingError(
      'CASE',
      caseRow?.caseCode ?? 'Case',
      conflict.eventNumber,
    );
  }
}
