import type {
  LogisticsAllocationCreateRequest,
  LogisticsCheckinRequest,
  LogisticsDamageRequest,
} from '@portalone/shared';
import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  logisticsAllocations,
  logisticsDemands,
  warehouseAssets,
  warehouseCases,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  addWarehouseHistory,
  type WarehouseDb,
} from '../warehouse/warehouse-shared.service.js';
import { recalculateCaseIntegrity } from '../warehouse/warehouse-state.service.js';
import {
  addLogisticsActivity,
  addLogisticsHistory,
  assertLogisticsWindow,
  findOverlappingAllocations,
  lockEventForLogistics,
  mapOverbookingDatabaseError,
  NON_CANCELLED_ALLOCATION_STATUSES,
  throwOverbookingError,
  type LogisticsActor,
} from './logistics-shared.service.js';

type LogisticsTx = WarehouseDb;

type AllocationRow = typeof logisticsAllocations.$inferSelect;

async function loadAllocationOrThrow(
  executor: LogisticsTx,
  allocationId: string,
): Promise<AllocationRow> {
  const [allocation] = await executor
    .select()
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.id, allocationId))
    .limit(1);

  if (!allocation) {
    throw new HttpError(
      404,
      'LOGISTICS_ALLOCATION_NOT_FOUND',
      'Alocação de logística não encontrada.',
    );
  }

  return allocation;
}

async function loadAllocationForUpdate(
  executor: LogisticsTx,
  allocationId: string,
): Promise<AllocationRow> {
  const [allocation] = await executor
    .select()
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.id, allocationId))
    .limit(1)
    .for('update');

  if (!allocation) {
    throw new HttpError(
      404,
      'LOGISTICS_ALLOCATION_NOT_FOUND',
      'Alocação de logística não encontrada.',
    );
  }

  return allocation;
}

async function assertRootAllocation(allocation: AllocationRow): Promise<void> {
  if (allocation.parentAllocationId) {
    throw new HttpError(
      409,
      'LOGISTICS_ONLY_ROOT_ALLOCATION',
      'Esta unidade pertence a um case. A operação deve ser feita na alocação do case.',
    );
  }
}

async function countDemandAllocations(
  executor: LogisticsTx,
  demandId: string,
): Promise<number> {
  const [row] = await executor
    .select({ value: count() })
    .from(logisticsAllocations)
    .where(
      and(
        eq(logisticsAllocations.demandId, demandId),
        inArray(logisticsAllocations.status, [
          ...NON_CANCELLED_ALLOCATION_STATUSES,
        ]),
      ),
    );
  return row?.value ?? 0;
}

async function assertAssetConflict(
  executor: LogisticsTx,
  assetIds: string[],
  departure: Date,
  ret: Date,
): Promise<void> {
  const conflicts = await findOverlappingAllocations(executor, {
    assetIds,
    departure,
    ret,
  });
  const conflict = conflicts[0];
  if (!conflict) return;

  const [asset] = await executor
    .select({ assetCode: warehouseAssets.assetCode })
    .from(warehouseAssets)
    .where(eq(warehouseAssets.id, conflict.assetId!))
    .limit(1);

  throwOverbookingError(
    'ASSET',
    asset?.assetCode ?? 'Patrimônio',
    conflict.eventNumber,
  );
}

async function assertCaseConflict(
  executor: LogisticsTx,
  caseId: string,
  departure: Date,
  ret: Date,
): Promise<void> {
  const conflicts = await findOverlappingAllocations(executor, {
    caseIds: [caseId],
    departure,
    ret,
  });
  const conflict = conflicts[0];
  if (!conflict) return;

  const [caseRow] = await executor
    .select({ caseCode: warehouseCases.caseCode })
    .from(warehouseCases)
    .where(eq(warehouseCases.id, conflict.caseId!))
    .limit(1);

  throwOverbookingError(
    'CASE',
    caseRow?.caseCode ?? 'Case',
    conflict.eventNumber,
  );
}

export async function createLogisticsAllocation(
  demandId: string,
  input: LogisticsAllocationCreateRequest,
  actor: LogisticsActor,
): Promise<string> {
  try {
    return await db.transaction(async (tx) => {
      const [initialDemand] = await tx
        .select()
        .from(logisticsDemands)
        .where(eq(logisticsDemands.id, demandId))
        .limit(1);

      if (!initialDemand) {
        throw new HttpError(
          404,
          'LOGISTICS_DEMAND_NOT_FOUND',
          'Demanda de logística não encontrada.',
        );
      }

      const event = await lockEventForLogistics(tx, initialDemand.eventId);
      if (event.logisticsListStatus !== 'ENVIADA') {
        throw new HttpError(
          409,
          'LOGISTICS_LIST_NOT_SENT',
          'A lista de equipamentos ainda não foi enviada pela Logística ao Armazém.',
        );
      }
      const window = assertLogisticsWindow(event);
      const demand = await loadDemandForUpdate(tx, demandId);

      if (demand.eventId !== event.id) {
        throw new HttpError(
          409,
          'LOGISTICS_DEMAND_EVENT_MISMATCH',
          'A demanda não pertence ao evento informado.',
        );
      }

      const allocatedCount = await countDemandAllocations(tx, demandId);
      if (allocatedCount >= demand.quantity) {
        throw new HttpError(
          409,
          'DEMAND_FULLY_ALLOCATED',
          'A demanda já está totalmente atendida. Aumente a quantidade planejada para alocar outra unidade.',
          { allocatedCount, quantity: demand.quantity },
        );
      }

      if (input.assetId) {
        if (demand.targetType !== 'ITEM_MODEL') {
          throw new HttpError(
            409,
            'LOGISTICS_ENTITY_TYPE_MISMATCH',
            'Esta demanda aceita apenas cases físicos.',
          );
        }

        const [asset] = await tx
          .select()
          .from(warehouseAssets)
          .where(eq(warehouseAssets.id, input.assetId))
          .limit(1)
          .for('update');

        if (!asset) {
          throw new HttpError(
            404,
            'WAREHOUSE_ASSET_NOT_FOUND',
            'Patrimônio não encontrado.',
          );
        }

        if (asset.itemModelId !== demand.itemModelId) {
          throw new HttpError(
            409,
            'LOGISTICS_ASSET_MODEL_MISMATCH',
            'O patrimônio não corresponde ao modelo da demanda.',
          );
        }

        if (asset.status !== 'DISPONIVEL') {
          throw new HttpError(
            409,
            'LOGISTICS_ASSET_UNAVAILABLE',
            'O patrimônio não está disponível no armazém.',
          );
        }

        if (asset.caseId) {
          throw new HttpError(
            409,
            'LOGISTICS_ASSET_INSIDE_CASE',
            'Este patrimônio está dentro de um case. Aloque o case físico.',
          );
        }

        await assertAssetConflict(
          tx,
          [asset.id],
          window.departure,
          window.ret,
        );

        const [created] = await tx
          .insert(logisticsAllocations)
          .values({
            eventId: event.id,
            demandId,
            entityType: 'ASSET',
            assetId: asset.id,
            status: 'ALOCADO',
            reservedPeriod: sql`tstzrange(${window.departure}::timestamptz, ${window.ret}::timestamptz, '[)')`,
            createdBy: actor.userId,
          })
          .returning({ id: logisticsAllocations.id });

        if (!created) {
          throw new HttpError(
            500,
            'LOGISTICS_ALLOCATION_CREATE_FAILED',
            'Não foi possível registrar a alocação.',
          );
        }

        await addLogisticsHistory(tx, {
          eventId: event.id,
          entityType: 'ASSET',
          assetId: asset.id,
          action: 'ALLOCATED',
          fromStatus: asset.status,
          toStatus: 'ALOCADO',
          notes: 'Patrimônio reservado para o evento.',
          actorUserId: actor.userId,
        });

        await addLogisticsActivity(tx, {
          eventId: event.id,
          title: 'Equipamento alocado',
          body: `${asset.assetCode} reservado para o evento.`,
          actorUserId: actor.userId,
        });

        return created.id;
      }

      if (demand.targetType !== 'CASE_MODEL') {
        throw new HttpError(
          409,
          'LOGISTICS_ENTITY_TYPE_MISMATCH',
          'Esta demanda aceita apenas patrimônios avulsos.',
        );
      }

      const [caseRow] = await tx
        .select()
        .from(warehouseCases)
        .where(eq(warehouseCases.id, input.caseId!))
        .limit(1)
        .for('update');

      if (!caseRow) {
        throw new HttpError(
          404,
          'WAREHOUSE_CASE_NOT_FOUND',
          'Case físico não encontrado.',
        );
      }

      if (caseRow.caseModelId !== demand.caseModelId) {
        throw new HttpError(
          409,
          'LOGISTICS_CASE_MODEL_MISMATCH',
          'O case não corresponde ao modelo da demanda.',
        );
      }

      if (caseRow.status !== 'DISPONIVEL') {
        throw new HttpError(
          409,
          'LOGISTICS_CASE_UNAVAILABLE',
          'O case físico não está disponível no armazém.',
        );
      }

      if (caseRow.integrityStatus === 'AVARIADO') {
        throw new HttpError(
          409,
          'LOGISTICS_CASE_DAMAGED',
          'O case está com avaria registrada e não pode ser alocado.',
        );
      }

      if (caseRow.integrityStatus === 'INCOMPLETO' && !input.allowIncomplete) {
        throw new HttpError(
          409,
          'CASE_INCOMPLETE_CONFIRMATION_REQUIRED',
          'O case está incompleto. Confirme explicitamente para alocá-lo mesmo assim.',
        );
      }

      const childAssets = await tx
        .select()
        .from(warehouseAssets)
        .where(eq(warehouseAssets.caseId, caseRow.id))
        .for('update');

      const invalidChild = childAssets.find(
        (asset) => asset.status !== 'DISPONIVEL',
      );
      if (invalidChild) {
        throw new HttpError(
          409,
          'LOGISTICS_CASE_HAS_UNAVAILABLE_ASSETS',
          `O case contém o patrimônio ${invalidChild.assetCode} indisponível. Regularize o armazém antes de alocar.`,
        );
      }

      await assertCaseConflict(
        tx,
        caseRow.id,
        window.departure,
        window.ret,
      );
      if (childAssets.length > 0) {
        await assertAssetConflict(
          tx,
          childAssets.map((asset) => asset.id),
          window.departure,
          window.ret,
        );
      }

      const [parent] = await tx
        .insert(logisticsAllocations)
        .values({
          eventId: event.id,
          demandId,
          entityType: 'CASE',
          caseId: caseRow.id,
          status: 'ALOCADO',
          reservedPeriod: sql`tstzrange(${window.departure}::timestamptz, ${window.ret}::timestamptz, '[)')`,
          notes:
            caseRow.integrityStatus === 'INCOMPLETO'
              ? 'Case incompleto alocado com confirmação explícita.'
              : null,
          createdBy: actor.userId,
        })
        .returning({ id: logisticsAllocations.id });

      if (!parent) {
        throw new HttpError(
          500,
          'LOGISTICS_ALLOCATION_CREATE_FAILED',
          'Não foi possível registrar a alocação do case.',
        );
      }

      if (childAssets.length > 0) {
        await tx.insert(logisticsAllocations).values(
          childAssets.map((asset) => ({
            eventId: event.id,
            demandId,
            parentAllocationId: parent.id,
            entityType: 'ASSET',
            assetId: asset.id,
            status: 'ALOCADO',
            reservedPeriod: sql`tstzrange(${window.departure}::timestamptz, ${window.ret}::timestamptz, '[)')`,
            createdBy: actor.userId,
          })),
        );
      }

      await addLogisticsHistory(tx, {
        eventId: event.id,
        entityType: 'CASE',
        caseId: caseRow.id,
        action: 'ALLOCATED',
        fromStatus: caseRow.status,
        toStatus: 'ALOCADO',
        notes: `Case reservado com ${childAssets.length} patrimônio(s) no snapshot.`,
        actorUserId: actor.userId,
      });

      for (const asset of childAssets) {
        await addLogisticsHistory(tx, {
          eventId: event.id,
          entityType: 'ASSET',
          assetId: asset.id,
          action: 'ALLOCATED',
          fromStatus: asset.status,
          toStatus: 'ALOCADO',
          relatedCaseId: caseRow.id,
          notes: 'Patrimônio reservado como parte do snapshot do case.',
          actorUserId: actor.userId,
        });
      }

      await addLogisticsActivity(tx, {
        eventId: event.id,
        title: 'Case alocado',
        body: `${caseRow.caseCode} reservado com ${childAssets.length} patrimônio(s) vinculados.`,
        actorUserId: actor.userId,
      });

      return parent.id;
    });
  } catch (error) {
    mapOverbookingDatabaseError(error);
  }
}

async function loadDemandForUpdate(
  executor: LogisticsTx,
  demandId: string,
): Promise<typeof logisticsDemands.$inferSelect> {
  const [demand] = await executor
    .select()
    .from(logisticsDemands)
    .where(eq(logisticsDemands.id, demandId))
    .limit(1)
    .for('update');

  if (!demand) {
    throw new HttpError(
      404,
      'LOGISTICS_DEMAND_NOT_FOUND',
      'Demanda de logística não encontrada.',
    );
  }

  return demand;
}

export async function deleteLogisticsAllocation(
  allocationId: string,
  actor: LogisticsActor,
): Promise<void> {
  await db.transaction(async (tx) => {
    const initial = await loadAllocationOrThrow(tx, allocationId);
    await lockEventForLogistics(tx, initial.eventId);
    const allocation = await loadAllocationForUpdate(tx, allocationId);

    await assertRootAllocation(allocation);

    if (allocation.status !== 'ALOCADO') {
      throw new HttpError(
        409,
        'LOGISTICS_ALLOCATION_NOT_ALLOCATED',
        'Somente alocações ainda não retiradas podem ser desalocadas.',
      );
    }

    const children = await tx
      .select()
      .from(logisticsAllocations)
      .where(eq(logisticsAllocations.parentAllocationId, allocation.id))
      .for('update');

    await tx
      .update(logisticsAllocations)
      .set({ status: 'CANCELADO', updatedAt: new Date() })
      .where(
        inArray(logisticsAllocations.id, [
          allocation.id,
          ...children.map((child) => child.id),
        ]),
      );

    if (allocation.entityType === 'CASE' && allocation.caseId) {
      await addLogisticsHistory(tx, {
        eventId: allocation.eventId,
        entityType: 'CASE',
        caseId: allocation.caseId,
        action: 'DEALLOCATED',
        fromStatus: 'ALOCADO',
        toStatus: 'CANCELADO',
        notes: 'Reserva do case desfeita.',
        actorUserId: actor.userId,
      });
    } else if (allocation.assetId) {
      await addLogisticsHistory(tx, {
        eventId: allocation.eventId,
        entityType: 'ASSET',
        assetId: allocation.assetId,
        action: 'DEALLOCATED',
        fromStatus: 'ALOCADO',
        toStatus: 'CANCELADO',
        notes: 'Reserva do patrimônio desfeita.',
        actorUserId: actor.userId,
      });
    }

    for (const child of children) {
      await addLogisticsHistory(tx, {
        eventId: allocation.eventId,
        entityType: 'ASSET',
        assetId: child.assetId,
        action: 'DEALLOCATED',
        fromStatus: 'ALOCADO',
        toStatus: 'CANCELADO',
        relatedCaseId: allocation.caseId,
        notes: 'Reserva do patrimônio filho desfeita com o case.',
        actorUserId: actor.userId,
      });
    }

    await addLogisticsActivity(tx, {
      eventId: allocation.eventId,
      title: 'Alocação desfeita',
      body: 'Unidade devolvida ao estoque disponível.',
      actorUserId: actor.userId,
    });
  });
}

async function checkoutOne(
  tx: LogisticsTx,
  event: { id: string },
  allocation: AllocationRow,
  actor: LogisticsActor,
): Promise<void> {
  if (allocation.status !== 'ALOCADO') {
    throw new HttpError(
      409,
      'LOGISTICS_ALLOCATION_NOT_ALLOCATED',
      'Somente unidades alocadas podem realizar check-out.',
    );
  }

  const now = new Date();
  const children = await tx
    .select()
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.parentAllocationId, allocation.id))
    .for('update');

  await tx
    .update(logisticsAllocations)
    .set({
      status: 'RETIRADO',
      checkedOutAt: now,
      checkedOutBy: actor.userId,
      updatedAt: now,
    })
    .where(
      inArray(logisticsAllocations.id, [
        allocation.id,
        ...children.map((child) => child.id),
      ]),
    );

  if (allocation.entityType === 'CASE') {
    await addLogisticsHistory(tx, {
      eventId: allocation.eventId,
      entityType: 'CASE',
      caseId: allocation.caseId,
      action: 'CHECKED_OUT',
      fromStatus: 'ALOCADO',
      toStatus: 'RETIRADO',
      notes: 'Case retirado do armazém.',
      actorUserId: actor.userId,
    });

    for (const child of children) {
      await addLogisticsHistory(tx, {
        eventId: allocation.eventId,
        entityType: 'ASSET',
        assetId: child.assetId,
        action: 'CHECKED_OUT',
        fromStatus: 'ALOCADO',
        toStatus: 'RETIRADO',
        relatedCaseId: allocation.caseId,
        notes: 'Patrimônio retirado junto com o case.',
        actorUserId: actor.userId,
      });
    }
  } else {
    await addLogisticsHistory(tx, {
      eventId: allocation.eventId,
      entityType: 'ASSET',
      assetId: allocation.assetId,
      action: 'CHECKED_OUT',
      fromStatus: 'ALOCADO',
      toStatus: 'RETIRADO',
      notes: 'Patrimônio retirado do armazém.',
      actorUserId: actor.userId,
    });
  }

  await addLogisticsActivity(tx, {
    eventId: event.id,
    title: 'Check-out realizado',
    body:
      allocation.entityType === 'CASE'
        ? `Case e ${children.length} patrimônio(s) saíram do armazém.`
        : 'Patrimônio saiu do armazém.',
    actorUserId: actor.userId,
  });
}

export async function checkoutLogisticsAllocation(
  allocationId: string,
  actor: LogisticsActor,
): Promise<void> {
  await db.transaction(async (tx) => {
    const initial = await loadAllocationOrThrow(tx, allocationId);
    const event = await lockEventForLogistics(tx, initial.eventId);

    if (event.status !== 'CONFIRMADO' && event.status !== 'EM_EXECUCAO') {
      throw new HttpError(
        409,
        'LOGISTICS_EVENT_NOT_CONFIRMED',
        'O evento precisa estar confirmado ou em execução para realizar check-out.',
      );
    }

    const allocation = await loadAllocationForUpdate(tx, allocationId);
    await assertRootAllocation(allocation);
    await checkoutOne(tx, event, allocation, actor);
  });
}

export async function checkoutLogisticsEvent(
  eventId: string,
  actor: LogisticsActor,
): Promise<number> {
  return db.transaction(async (tx) => {
    const event = await lockEventForLogistics(tx, eventId);

    if (event.status !== 'CONFIRMADO' && event.status !== 'EM_EXECUCAO') {
      throw new HttpError(
        409,
        'LOGISTICS_EVENT_NOT_CONFIRMED',
        'O evento precisa estar confirmado ou em execução para realizar check-out.',
      );
    }

    const allocations = await tx
      .select()
      .from(logisticsAllocations)
      .where(
        and(
          eq(logisticsAllocations.eventId, eventId),
          eq(logisticsAllocations.status, 'ALOCADO'),
          isNull(logisticsAllocations.parentAllocationId),
        ),
      )
      .for('update');

    for (const allocation of allocations) {
      await checkoutOne(tx, event, allocation, actor);
    }

    return allocations.length;
  });
}

async function checkinCaseChildren(
  tx: LogisticsTx,
  eventId: string,
  parent: AllocationRow,
  damagedChildren: LogisticsCheckinRequest['damagedChildren'],
  actor: LogisticsActor,
): Promise<'DEVOLVIDO' | 'AVARIADO'> {
  const children = await tx
    .select()
    .from(logisticsAllocations)
    .where(eq(logisticsAllocations.parentAllocationId, parent.id))
    .for('update');

  const childById = new Map(children.map((child) => [child.id, child]));
  const damagedByChild = new Map(
    damagedChildren.map((child) => [child.allocationId, child.damageNotes]),
  );

  for (const damaged of damagedChildren) {
    const child = childById.get(damaged.allocationId);
    if (!child) {
      throw new HttpError(
        400,
        'LOGISTICS_DAMAGED_CHILD_INVALID',
        'Um dos patrimônios avariados não pertence a este case.',
      );
    }
    if (child.status === 'AVARIADO') continue;
    if (child.status !== 'RETIRADO') {
      throw new HttpError(
        409,
        'LOGISTICS_DAMAGED_CHILD_NOT_CHECKED_OUT',
        'Somente patrimônios retirados podem ser marcados como avariados no check-in.',
      );
    }
  }

  const now = new Date();
  let hasDamage = false;

  for (const child of children) {
    if (child.status === 'AVARIADO') {
      hasDamage = true;
      continue;
    }

    if (child.status !== 'RETIRADO') {
      throw new HttpError(
        409,
        'LOGISTICS_CASE_CHILD_INVALID_STATUS',
        'O case possui patrimônio filho em status incompatível com o check-in.',
      );
    }

    const damageNotes = damagedByChild.get(child.id);
    if (damageNotes) {
      const [asset] = await tx
        .select()
        .from(warehouseAssets)
        .where(eq(warehouseAssets.id, child.assetId!))
        .limit(1)
        .for('update');

      if (asset) {
        await tx
          .update(warehouseAssets)
          .set({ status: 'AVARIADO', updatedAt: now })
          .where(eq(warehouseAssets.id, asset.id));
      }

      await tx
        .update(logisticsAllocations)
        .set({
          status: 'AVARIADO',
          checkedInAt: now,
          checkedInBy: actor.userId,
          damageNotes,
          updatedAt: now,
        })
        .where(eq(logisticsAllocations.id, child.id));

      await addWarehouseHistory(tx, {
        entityType: 'ASSET',
        assetId: child.assetId,
        action: 'DAMAGED_IN_EVENT',
        fromStatus: child.status,
        toStatus: 'AVARIADO',
        relatedCaseId: parent.caseId,
        relatedEventId: eventId,
        notes: damageNotes,
        actorUserId: actor.userId,
      });

      hasDamage = true;
      continue;
    }

    await tx
      .update(logisticsAllocations)
      .set({
        status: 'DEVOLVIDO',
        checkedInAt: now,
        checkedInBy: actor.userId,
        updatedAt: now,
      })
      .where(eq(logisticsAllocations.id, child.id));

    await addWarehouseHistory(tx, {
      entityType: 'ASSET',
      assetId: child.assetId,
      action: 'CHECKED_IN',
      fromStatus: child.status,
      toStatus: 'DEVOLVIDO',
      relatedCaseId: parent.caseId,
      relatedEventId: eventId,
      notes: 'Patrimônio devolvido junto com o case.',
      actorUserId: actor.userId,
    });
  }

  if (parent.caseId) {
    await recalculateCaseIntegrity(tx, parent.caseId);
    const [caseRow] = await tx
      .select({ integrityStatus: warehouseCases.integrityStatus })
      .from(warehouseCases)
      .where(eq(warehouseCases.id, parent.caseId))
      .limit(1);
    if (caseRow?.integrityStatus === 'AVARIADO') hasDamage = true;
  }

  return hasDamage ? 'AVARIADO' : 'DEVOLVIDO';
}

async function checkinOne(
  tx: LogisticsTx,
  eventId: string,
  allocation: AllocationRow,
  input: LogisticsCheckinRequest,
  actor: LogisticsActor,
): Promise<void> {
  if (allocation.status !== 'RETIRADO') {
    throw new HttpError(
      409,
      'LOGISTICS_ALLOCATION_NOT_CHECKED_OUT',
      'Somente unidades em campo podem realizar check-in.',
    );
  }

  const now = new Date();

  if (allocation.entityType === 'CASE') {
    const result = await checkinCaseChildren(
      tx,
      eventId,
      allocation,
      input.damagedChildren,
      actor,
    );

    await tx
      .update(logisticsAllocations)
      .set({
        status: result,
        checkedInAt: now,
        checkedInBy: actor.userId,
        damageNotes:
          result === 'AVARIADO'
            ? 'Case retornou com pendência de avaria em patrimônio.'
            : allocation.damageNotes,
        updatedAt: now,
      })
      .where(eq(logisticsAllocations.id, allocation.id));

    await addLogisticsHistory(tx, {
      eventId,
      entityType: 'CASE',
      caseId: allocation.caseId,
      action: 'CHECKED_IN',
      fromStatus: 'RETIRADO',
      toStatus: result,
      notes:
        result === 'AVARIADO'
          ? 'Case devolvido com avaria em item do snapshot.'
          : 'Case devolvido íntegro ao armazém.',
      actorUserId: actor.userId,
    });

    await addLogisticsActivity(tx, {
      eventId,
      title: result === 'AVARIADO' ? 'Check-in com avaria' : 'Check-in de case',
      body:
        result === 'AVARIADO'
          ? 'O case retornou com pendência de avaria.'
          : 'Case e patrimônios retornaram ao armazém.',
      actorUserId: actor.userId,
    });
    return;
  }

  await tx
    .update(logisticsAllocations)
    .set({
      status: 'DEVOLVIDO',
      checkedInAt: now,
      checkedInBy: actor.userId,
      updatedAt: now,
    })
    .where(eq(logisticsAllocations.id, allocation.id));

  await addLogisticsHistory(tx, {
    eventId,
    entityType: 'ASSET',
    assetId: allocation.assetId,
    action: 'CHECKED_IN',
    fromStatus: 'RETIRADO',
    toStatus: 'DEVOLVIDO',
    notes: 'Patrimônio devolvido ao armazém.',
    actorUserId: actor.userId,
  });

  await addLogisticsActivity(tx, {
    eventId,
    title: 'Check-in realizado',
    body: 'Patrimônio devolvido ao armazém.',
    actorUserId: actor.userId,
  });
}

export async function checkinLogisticsAllocation(
  allocationId: string,
  input: LogisticsCheckinRequest,
  actor: LogisticsActor,
): Promise<void> {
  await db.transaction(async (tx) => {
    const initial = await loadAllocationOrThrow(tx, allocationId);
    await lockEventForLogistics(tx, initial.eventId);
    const allocation = await loadAllocationForUpdate(tx, allocationId);
    await assertRootAllocation(allocation);
    await checkinOne(tx, allocation.eventId, allocation, input, actor);
  });
}

export async function checkinLogisticsEvent(
  eventId: string,
  actor: LogisticsActor,
): Promise<number> {
  return db.transaction(async (tx) => {
    await lockEventForLogistics(tx, eventId);
    const allocations = await tx
      .select()
      .from(logisticsAllocations)
      .where(
        and(
          eq(logisticsAllocations.eventId, eventId),
          eq(logisticsAllocations.status, 'RETIRADO'),
          isNull(logisticsAllocations.parentAllocationId),
        ),
      )
      .for('update');

    for (const allocation of allocations) {
      await checkinOne(
        tx,
        eventId,
        allocation,
        { damagedChildren: [] },
        actor,
      );
    }

    return allocations.length;
  });
}

export async function registerLogisticsDamage(
  allocationId: string,
  input: LogisticsDamageRequest,
  actor: LogisticsActor,
): Promise<void> {
  await db.transaction(async (tx) => {
    const initial = await loadAllocationOrThrow(tx, allocationId);
    await lockEventForLogistics(tx, initial.eventId);
    const allocation = await loadAllocationForUpdate(tx, allocationId);

    if (allocation.status === 'ALOCADO') {
      throw new HttpError(
        409,
        'CANNOT_DAMAGE_BEFORE_CHECKOUT',
        'Não é possível registrar avaria antes do check-out do equipamento.',
      );
    }

    if (allocation.status !== 'RETIRADO') {
      throw new HttpError(
        409,
        'LOGISTICS_ALLOCATION_NOT_CHECKED_OUT',
        'Somente equipamentos em campo podem receber registro de avaria.',
      );
    }

    const now = new Date();
    const damageNotes = input.damageNotes;

    if (allocation.entityType === 'CASE' && allocation.caseId) {
      await tx
        .update(logisticsAllocations)
        .set({
          status: 'AVARIADO',
          checkedInAt: now,
          checkedInBy: actor.userId,
          damageNotes,
          updatedAt: now,
        })
        .where(eq(logisticsAllocations.id, allocation.id));

      await tx
        .update(warehouseCases)
        .set({ status: 'AVARIADO', updatedAt: now })
        .where(eq(warehouseCases.id, allocation.caseId));

      const children = await tx
        .select()
        .from(logisticsAllocations)
        .where(eq(logisticsAllocations.parentAllocationId, allocation.id))
        .for('update');

      for (const child of children) {
        if (child.status === 'RETIRADO') {
          await tx
            .update(logisticsAllocations)
            .set({
              status: 'DEVOLVIDO',
              checkedInAt: now,
              checkedInBy: actor.userId,
              updatedAt: now,
            })
            .where(eq(logisticsAllocations.id, child.id));

          await addLogisticsHistory(tx, {
            eventId: allocation.eventId,
            entityType: 'ASSET',
            assetId: child.assetId,
            action: 'CHECKED_IN',
            fromStatus: 'RETIRADO',
            toStatus: 'DEVOLVIDO',
            relatedCaseId: allocation.caseId,
            notes: 'Patrimônio devolvido junto com o case avariado.',
            actorUserId: actor.userId,
          });
        }
      }

      await addLogisticsHistory(tx, {
        eventId: allocation.eventId,
        entityType: 'CASE',
        caseId: allocation.caseId,
        action: 'DAMAGED_IN_EVENT',
        fromStatus: 'RETIRADO',
        toStatus: 'AVARIADO',
        notes: damageNotes,
        actorUserId: actor.userId,
      });
    } else if (allocation.assetId) {
      const [asset] = await tx
        .select()
        .from(warehouseAssets)
        .where(eq(warehouseAssets.id, allocation.assetId))
        .limit(1)
        .for('update');

      await tx
        .update(logisticsAllocations)
        .set({
          status: 'AVARIADO',
          checkedInAt: now,
          checkedInBy: actor.userId,
          damageNotes,
          updatedAt: now,
        })
        .where(eq(logisticsAllocations.id, allocation.id));

      await tx
        .update(warehouseAssets)
        .set({ status: 'AVARIADO', updatedAt: now })
        .where(eq(warehouseAssets.id, allocation.assetId));

      const parentCaseId = allocation.parentAllocationId
        ? (
            await tx
              .select({ caseId: logisticsAllocations.caseId })
              .from(logisticsAllocations)
              .where(eq(logisticsAllocations.id, allocation.parentAllocationId))
              .limit(1)
          )[0]?.caseId ?? asset?.caseId ?? null
        : asset?.caseId ?? null;

      if (parentCaseId) {
        await recalculateCaseIntegrity(tx, parentCaseId);
      }

      await addLogisticsHistory(tx, {
        eventId: allocation.eventId,
        entityType: 'ASSET',
        assetId: allocation.assetId,
        action: 'DAMAGED_IN_EVENT',
        fromStatus: 'RETIRADO',
        toStatus: 'AVARIADO',
        relatedCaseId: parentCaseId,
        notes: damageNotes,
        actorUserId: actor.userId,
      });
    }

    await addLogisticsActivity(tx, {
      eventId: allocation.eventId,
      title: 'Avaria registrada',
      body: damageNotes,
      actorUserId: actor.userId,
    });
  });
}

