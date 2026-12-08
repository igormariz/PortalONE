import { and, count, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  events,
  logisticsAllocations,
  logisticsBulkCheckouts,
  logisticsDemands,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  addLogisticsActivity,
  assertLogisticsWindow,
  lockEventForLogistics,
  type LogisticsActor,
} from './logistics-shared.service.js';

export async function sendLogisticsListToWarehouse(
  eventId: string,
  actor: LogisticsActor,
): Promise<void> {
  await db.transaction(async (tx) => {
    const event = await lockEventForLogistics(tx, eventId);
    assertLogisticsWindow(event);

    const [demandCount] = await tx
      .select({ value: count() })
      .from(logisticsDemands)
      .where(eq(logisticsDemands.eventId, eventId));

    if ((demandCount?.value ?? 0) === 0) {
      throw new HttpError(
        400,
        'LOGISTICS_EMPTY_LIST',
        'Adicione ao menos um modelo ou kit à lista antes de enviar ao Armazém.',
      );
    }

    const now = new Date();
    await tx
      .update(events)
      .set({
        logisticsListStatus: 'ENVIADA',
        logisticsListSentAt: event.logisticsListSentAt ?? now,
        logisticsListSentBy: actor.userId,
        logisticsListUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(events.id, eventId));

    await addLogisticsActivity(tx, {
      eventId,
      title: 'Lista de equipamentos enviada pela Logística para separação no Armazém.',
      body: `${demandCount?.value ?? 0} linha(s) de reserva disponíveis para separação.`,
      actorUserId: actor.userId,
    });
  });
}

export async function returnLogisticsListToDraft(
  eventId: string,
  actor: LogisticsActor,
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockEventForLogistics(tx, eventId);

    const [active] = await tx
      .select({ id: logisticsAllocations.id })
      .from(logisticsAllocations)
      .where(
        and(
          eq(logisticsAllocations.eventId, eventId),
          inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
        ),
      )
      .limit(1);

    if (active) {
      throw new HttpError(
        409,
        'LOGISTICS_ACTIVE_ALLOCATIONS_EXIST',
        'O Armazém já iniciou a separação. Desaloque ou conclua o retorno antes de voltar a lista para rascunho.',
      );
    }

    const [bulkInField] = await tx
      .select({ id: logisticsBulkCheckouts.id })
      .from(logisticsBulkCheckouts)
      .where(
        and(
          eq(logisticsBulkCheckouts.eventId, eventId),
          sql`${logisticsBulkCheckouts.checkedOutQuantity} > ${logisticsBulkCheckouts.checkedInQuantity} + ${logisticsBulkCheckouts.damagedOrMissingQuantity}`,
        ),
      )
      .limit(1);

    if (bulkInField) {
      throw new HttpError(
        409,
        'LOGISTICS_ACTIVE_ALLOCATIONS_EXIST',
        'O Armazém já registrou saída por quantidade. Conclua o retorno antes de voltar a lista para rascunho.',
      );
    }

    const now = new Date();
    await tx
      .update(events)
      .set({
        logisticsListStatus: 'RASCUNHO',
        logisticsListSentAt: null,
        logisticsListSentBy: null,
        logisticsListUpdatedAt: null,
        updatedAt: now,
      })
      .where(eq(events.id, eventId));

    await addLogisticsActivity(tx, {
      eventId,
      title: 'Lista de equipamentos devolvida para rascunho pela Logística.',
      body: 'A lista ainda não possui separação ativa no Armazém.',
      actorUserId: actor.userId,
    });
  });
}
