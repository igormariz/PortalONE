import type {
  LogisticsAllocationCreateRequest,
  LogisticsCheckinRequest,
  LogisticsDamageRequest,
  WarehouseAutoAllocateRequest,
} from '@portalone/shared';
import { and, asc, count, eq, inArray, isNull, notExists, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  logisticsAllocations,
  logisticsDemands,
  warehouseAssets,
  warehouseCaseAccessories,
  warehouseCaseModelItems,
  warehouseCases,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import {
  addWarehouseHistory,
  type WarehouseDb,
} from '../warehouse/warehouse-shared.service.js';
import { recalculateCaseIntegrity } from '../warehouse/warehouse-state.service.js';
import {
  ACTIVE_ALLOCATION_STATUSES,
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
import {
  applyPhysicalEquipmentListChange,
  assertWarehouseCanSeparateEvent,
  getWarehouseModelListLimits,
  LIST_BEING_EDITED_MESSAGE,
} from './event-equipment-lists.service.js';

type LogisticsTx = WarehouseDb;

type AllocationRow = typeof logisticsAllocations.$inferSelect;

type AllocationTarget = {
  targetType: 'ITEM_MODEL' | 'CASE_MODEL';
  modelId: string | null;
};

async function resolveAllocationTarget(
  executor: LogisticsTx,
  allocation: AllocationRow,
): Promise<AllocationTarget> {
  const [demand] = await executor
    .select({
      targetType: logisticsDemands.targetType,
      itemModelId: logisticsDemands.itemModelId,
      caseModelId: logisticsDemands.caseModelId,
    })
    .from(logisticsDemands)
    .where(eq(logisticsDemands.id, allocation.demandId))
    .limit(1);
  const targetType =
    allocation.entityType === 'CASE' ? 'CASE_MODEL' : 'ITEM_MODEL';
  const modelId =
    targetType === 'CASE_MODEL'
      ? (demand?.caseModelId ?? null)
      : (demand?.itemModelId ?? null);
  return { targetType, modelId };
}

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
        isNull(logisticsAllocations.parentAllocationId),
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
    asset?.assetCode ?? 'Equipamento',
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

export async function createLogisticsAllocationInTransaction(
  tx: LogisticsTx,
  demandId: string,
  input: LogisticsAllocationCreateRequest,
  actor: LogisticsActor,
  options: {
    skipEquipmentListSync?: boolean;
    ignoreDemandCapacity?: boolean;
  } = {},
): Promise<string> {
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
  const targetType =
    initialDemand.targetType === 'CASE_MODEL' ? 'CASE_MODEL' : 'ITEM_MODEL';
  const targetModelId =
    targetType === 'CASE_MODEL'
      ? initialDemand.caseModelId
      : initialDemand.itemModelId;
  await assertWarehouseCanSeparateEvent(tx, event.id, undefined, {
    ...(targetModelId
      ? { target: { targetType, modelId: targetModelId } }
      : {}),
    additionalQuantity: 1,
  });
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
  if (!options.ignoreDemandCapacity && allocatedCount >= demand.quantity) {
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
        'Equipamento não encontrado.',
      );
    }

    if (asset.itemModelId !== demand.itemModelId) {
      throw new HttpError(
        409,
        'LOGISTICS_ASSET_MODEL_MISMATCH',
        'O equipamento não corresponde ao modelo da demanda.',
      );
    }

    if (asset.status !== 'DISPONIVEL') {
      throw new HttpError(
        409,
        'LOGISTICS_ASSET_UNAVAILABLE',
        'O equipamento não está disponível no armazém.',
      );
    }

    if (asset.caseId) {
      throw new HttpError(
        409,
        'LOGISTICS_ASSET_INSIDE_CASE',
        'Este equipamento está dentro de um case. Aloque o case físico.',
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
      notes: 'Equipamento reservado para o evento.',
      actorUserId: actor.userId,
    });

    await addLogisticsActivity(tx, {
      eventId: event.id,
      title: 'Equipamento alocado',
      body: `${asset.assetCode} reservado para o evento.`,
      actorUserId: actor.userId,
    });

    if (demand.itemModelId && !options.skipEquipmentListSync) {
      await applyPhysicalEquipmentListChange(tx, {
        eventId: event.id,
        targetType: 'ITEM_MODEL',
        modelId: demand.itemModelId,
        operation: 'SEPARATE',
        quantity: 1,
        actorUserId: actor.userId,
      });
    }

    return created.id;
  }

  if (demand.targetType !== 'CASE_MODEL') {
    throw new HttpError(
      409,
      'LOGISTICS_ENTITY_TYPE_MISMATCH',
      'Esta demanda aceita apenas equipamentos individuais.',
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
      `O case contém o equipamento ${invalidChild.assetCode} indisponível. Regularize o armazém antes de alocar.`,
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
    notes: `Case reservado com ${childAssets.length} equipamento(s) no snapshot.`,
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
      notes: 'Equipamento reservado como parte do snapshot do case.',
      actorUserId: actor.userId,
    });
  }

  await addLogisticsActivity(tx, {
    eventId: event.id,
    title: 'Case alocado',
    body: `${caseRow.caseCode} reservado com ${childAssets.length} equipamento(s) vinculados.`,
    actorUserId: actor.userId,
  });

  if (demand.caseModelId && !options.skipEquipmentListSync) {
    await applyPhysicalEquipmentListChange(tx, {
      eventId: event.id,
      targetType: 'CASE_MODEL',
      modelId: demand.caseModelId,
      operation: 'SEPARATE',
      quantity: 1,
      actorUserId: actor.userId,
    });
  }

  return parent.id;
}

export async function createLogisticsAllocation(
  demandId: string,
  input: LogisticsAllocationCreateRequest,
  actor: LogisticsActor,
): Promise<string> {
  try {
    const allocationId = await db.transaction((tx) =>
      createLogisticsAllocationInTransaction(tx, demandId, input, actor),
    );
    const [demandRow] = await db
      .select({ eventId: logisticsDemands.eventId })
      .from(logisticsDemands)
      .where(eq(logisticsDemands.id, demandId))
      .limit(1);
    if (demandRow) {
      publishWarehousePhysicalUpdate(demandRow.eventId, actor.userId);
    }
    return allocationId;
  } catch (error) {
    mapOverbookingDatabaseError(error);
  }
}

function publishWarehousePhysicalUpdate(
  eventId: string | null | undefined,
  actorUserId: string,
): void {
  publishRealtime({
    domain: 'warehouse_inventory',
    action: 'inventory.updated',
    eventId: eventId ?? null,
    actorUserId,
  });
  publishRealtime({
    domain: 'equipment_lists',
    action: 'list.item_updated',
    eventId: eventId ?? null,
    actorUserId,
  });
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
  const eventId = await db.transaction(async (tx) => {
    const initial = await loadAllocationOrThrow(tx, allocationId);
    const target = await resolveAllocationTarget(tx, initial);
    await lockEventForLogistics(tx, initial.eventId);
    await assertWarehouseCanSeparateEvent(tx, initial.eventId, undefined, {
      ...(target.modelId
        ? { target: { targetType: target.targetType, modelId: target.modelId } }
        : {}),
    });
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
        notes: 'Reserva do equipamento desfeita.',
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
        notes: 'Reserva do equipamento do case desfeita com o case.',
        actorUserId: actor.userId,
      });
    }

    await addLogisticsActivity(tx, {
      eventId: allocation.eventId,
      title: 'Alocação desfeita',
      body: 'Unidade devolvida ao estoque disponível.',
      actorUserId: actor.userId,
    });

    if (target.modelId) {
      await applyPhysicalEquipmentListChange(tx, {
        eventId: allocation.eventId,
        targetType: target.targetType,
        modelId: target.modelId,
        operation: 'RETURN',
        quantity: 1,
        actorUserId: actor.userId,
      });
    }
    return initial.eventId;
  });
  publishWarehousePhysicalUpdate(eventId, actor.userId);
}

export async function checkoutAllocationInTransaction(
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
        notes: 'Equipamento retirado junto com o case.',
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
      notes: 'Equipamento retirado do armazém.',
      actorUserId: actor.userId,
    });
  }

  await addLogisticsActivity(tx, {
    eventId: event.id,
    title: 'Check-out realizado',
    body:
      allocation.entityType === 'CASE'
        ? `Case e ${children.length} equipamento(s) saíram do armazém.`
        : 'Equipamento saiu do armazém.',
    actorUserId: actor.userId,
  });
}

export async function checkoutLogisticsAllocation(
  allocationId: string,
  actor: LogisticsActor,
): Promise<void> {
  const eventId = await db.transaction(async (tx) => {
    const initial = await loadAllocationOrThrow(tx, allocationId);
    const event = await lockEventForLogistics(tx, initial.eventId);
    await assertWarehouseCanSeparateEvent(tx, event.id, undefined, {
      allowAfterCompleted: true,
    });

    const allocation = await loadAllocationForUpdate(tx, allocationId);
    await assertRootAllocation(allocation);
    await checkoutAllocationInTransaction(tx, event, allocation, actor);
    return initial.eventId;
  });
  publishWarehousePhysicalUpdate(eventId, actor.userId);
}

export async function checkoutLogisticsEvent(
  eventId: string,
  actor: LogisticsActor,
): Promise<number> {
  const affected = await db.transaction(async (tx) => {
    const event = await lockEventForLogistics(tx, eventId);
    await assertWarehouseCanSeparateEvent(tx, eventId, undefined, {
      allowAfterCompleted: true,
    });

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
      await checkoutAllocationInTransaction(tx, event, allocation, actor);
    }

    return allocations.length;
  });
  publishWarehousePhysicalUpdate(eventId, actor.userId);
  return affected;
}

async function checkinCaseChildren(
  tx: LogisticsTx,
  eventId: string,
  parent: AllocationRow,
  damagedChildren: LogisticsCheckinRequest['damagedChildren'],
  accessoryChecks: LogisticsCheckinRequest['accessoryChecks'],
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
        'Um dos equipamentos avariados não pertence a este case.',
      );
    }
    if (child.status === 'AVARIADO') continue;
    if (child.status !== 'RETIRADO') {
      throw new HttpError(
        409,
        'LOGISTICS_DAMAGED_CHILD_NOT_CHECKED_OUT',
        'Somente equipamentos retirados podem ser marcados como avariados no check-in.',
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
        'O case possui equipamento em status incompatível com o check-in.',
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
      notes: 'Equipamento devolvido junto com o case.',
      actorUserId: actor.userId,
    });
  }

  if (parent.caseId) {
    if (accessoryChecks && accessoryChecks.length > 0) {
      const [caseInfo] = await tx
        .select({ caseModelId: warehouseCases.caseModelId })
        .from(warehouseCases)
        .where(eq(warehouseCases.id, parent.caseId))
        .limit(1);

      if (caseInfo) {
        const compAccessories = await tx
          .select({
            itemModelId: warehouseCaseModelItems.itemModelId,
            itemModelName: warehouseItemModels.name,
            expectedQuantity: warehouseCaseModelItems.expectedQuantity,
          })
          .from(warehouseCaseModelItems)
          .innerJoin(
            warehouseItemModels,
            eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
          )
          .where(
            and(
              eq(warehouseCaseModelItems.caseModelId, caseInfo.caseModelId),
              eq(warehouseItemModels.itemKind, 'ACESSORIO'),
            ),
          );
        const allowedAcc = new Map(
          compAccessories.map((line) => [line.itemModelId, line]),
        );
        const summaryParts: string[] = [];

        for (const check of accessoryChecks) {
          const allowed = allowedAcc.get(check.itemModelId);
          if (!allowed) continue;

          await tx
            .insert(warehouseCaseAccessories)
            .values({
              caseId: parent.caseId,
              itemModelId: check.itemModelId,
              currentQuantity: check.currentQuantity,
              notes: check.notes ?? null,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [
                warehouseCaseAccessories.caseId,
                warehouseCaseAccessories.itemModelId,
              ],
              set: {
                currentQuantity: check.currentQuantity,
                notes: check.notes ?? null,
                updatedAt: now,
              },
            });
          summaryParts.push(
            `${allowed.itemModelName}: ${check.currentQuantity}/${allowed.expectedQuantity}`,
          );
        }

        if (summaryParts.length > 0) {
          await addWarehouseHistory(tx, {
            entityType: 'CASE',
            caseId: parent.caseId,
            action: 'UPDATED',
            relatedEventId: eventId,
            notes: `Conferência de acessórios no retorno (${summaryParts.join(', ')}).`,
            actorUserId: actor.userId,
          });
        }
      }
    }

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

export async function checkinAllocationInTransaction(
  tx: LogisticsTx,
  eventId: string,
  allocation: AllocationRow,
  input: LogisticsCheckinRequest,
  actor: LogisticsActor,
  options: { skipEquipmentListSync?: boolean } = {},
): Promise<void> {
  if (allocation.status !== 'RETIRADO') {
    throw new HttpError(
      409,
      'LOGISTICS_ALLOCATION_NOT_CHECKED_OUT',
      'Somente unidades em campo podem realizar check-in.',
    );
  }

  const now = new Date();
  const syncTarget = allocation.parentAllocationId
    ? null
    : await resolveAllocationTarget(tx, allocation);

  if (allocation.entityType === 'CASE') {
    const result = await checkinCaseChildren(
      tx,
      eventId,
      allocation,
      input.damagedChildren,
      input.accessoryChecks,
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
            ? 'Case retornou com pendência de avaria em equipamento.'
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
          : 'Case e equipamentos retornaram ao armazém.',
      actorUserId: actor.userId,
    });
    if (syncTarget?.modelId && !options.skipEquipmentListSync) {
      await applyPhysicalEquipmentListChange(tx, {
        eventId,
        targetType: syncTarget.targetType,
        modelId: syncTarget.modelId,
        operation: 'RETURN',
        quantity: 1,
        actorUserId: actor.userId,
        now,
      });
    }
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
    notes: 'Equipamento devolvido ao armazém.',
    actorUserId: actor.userId,
  });

  await addLogisticsActivity(tx, {
    eventId,
    title: 'Check-in realizado',
    body: 'Equipamento devolvido ao armazém.',
    actorUserId: actor.userId,
  });

  if (syncTarget?.modelId && !options.skipEquipmentListSync) {
    await applyPhysicalEquipmentListChange(tx, {
      eventId,
      targetType: syncTarget.targetType,
      modelId: syncTarget.modelId,
      operation: 'RETURN',
      quantity: 1,
      actorUserId: actor.userId,
      now,
    });
  }
}

export async function checkinLogisticsAllocation(
  allocationId: string,
  input: LogisticsCheckinRequest,
  actor: LogisticsActor,
): Promise<void> {
  const eventId = await db.transaction(async (tx) => {
    const initial = await loadAllocationOrThrow(tx, allocationId);
    const target = await resolveAllocationTarget(tx, initial);
    await lockEventForLogistics(tx, initial.eventId);
    await assertWarehouseCanSeparateEvent(tx, initial.eventId, undefined, {
      ...(target.modelId
        ? { target: { targetType: target.targetType, modelId: target.modelId } }
        : {}),
      allowAfterCompleted: true,
    });
    const allocation = await loadAllocationForUpdate(tx, allocationId);
    await assertRootAllocation(allocation);
    await checkinAllocationInTransaction(tx, allocation.eventId, allocation, input, actor);
    return initial.eventId;
  });
  publishWarehousePhysicalUpdate(eventId, actor.userId);
}

export async function checkinLogisticsEvent(
  eventId: string,
  actor: LogisticsActor,
): Promise<number> {
  const affected = await db.transaction(async (tx) => {
    await lockEventForLogistics(tx, eventId);
    await assertWarehouseCanSeparateEvent(tx, eventId, undefined, {
      allowAfterCompleted: true,
    });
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
      await checkinAllocationInTransaction(
        tx,
        eventId,
        allocation,
        { damagedChildren: [] },
        actor,
      );
    }

    return allocations.length;
  });
  publishWarehousePhysicalUpdate(eventId, actor.userId);
  return affected;
}

export async function registerLogisticsDamage(
  allocationId: string,
  input: LogisticsDamageRequest,
  actor: LogisticsActor,
): Promise<void> {
  const eventId = await db.transaction(async (tx) => {
    const initial = await loadAllocationOrThrow(tx, allocationId);
    const target = await resolveAllocationTarget(tx, initial);
    await lockEventForLogistics(tx, initial.eventId);
    await assertWarehouseCanSeparateEvent(tx, initial.eventId, undefined, {
      ...(target.modelId
        ? { target: { targetType: target.targetType, modelId: target.modelId } }
        : {}),
      allowAfterCompleted: true,
    });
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
            notes: 'Equipamento devolvido junto com o case avariado.',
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

    if (!allocation.parentAllocationId && target.modelId) {
      await applyPhysicalEquipmentListChange(tx, {
        eventId: allocation.eventId,
        targetType: target.targetType,
        modelId: target.modelId,
        operation: 'RETURN',
        quantity: 1,
        actorUserId: actor.userId,
        now,
      });
    }
    return initial.eventId;
  });
  publishWarehousePhysicalUpdate(eventId, actor.userId);
}

export async function autoAllocateWarehouseDispatchEvent(
  eventId: string,
  input: WarehouseAutoAllocateRequest,
  actor: LogisticsActor,
): Promise<number> {
  try {
    const affected = await db.transaction(async (tx) => {
      const event = await lockEventForLogistics(tx, eventId);
      await assertWarehouseCanSeparateEvent(tx, eventId);

      const window = assertLogisticsWindow(event);

      const demands = await tx
        .select({
          demand: logisticsDemands,
          itemTrackByAsset: warehouseItemModels.trackByAsset,
        })
        .from(logisticsDemands)
        .leftJoin(
          warehouseItemModels,
          eq(warehouseItemModels.id, logisticsDemands.itemModelId),
        )
        .where(
          and(
            eq(logisticsDemands.eventId, eventId),
            input.demandId
              ? eq(logisticsDemands.id, input.demandId)
              : undefined,
          ),
        )
        .orderBy(asc(logisticsDemands.createdAt), asc(logisticsDemands.id));

      let affectedCount = 0;
      const overlap = sql`${logisticsAllocations.reservedPeriod} && tstzrange(${window.departure}::timestamptz, ${window.ret}::timestamptz, '[)')`;

      for (const row of demands) {
        const { demand } = row;
        if (demand.targetType === 'ITEM_MODEL' && !row.itemTrackByAsset) {
          continue;
        }

        const targetType =
          demand.targetType === 'CASE_MODEL' ? 'CASE_MODEL' : 'ITEM_MODEL';
        const targetModelId =
          targetType === 'CASE_MODEL'
            ? demand.caseModelId
            : demand.itemModelId;
        if (!targetModelId) continue;

        const limits = await getWarehouseModelListLimits(
          tx,
          eventId,
          targetType,
          targetModelId,
        );
        if (limits.isLockedByEditingList) {
          if (input.demandId) {
            throw new HttpError(
              409,
              'LIST_BEING_EDITED',
              LIST_BEING_EDITED_MESSAGE,
              {
                listId: limits.editingListId,
                listNumber: limits.editingListNumber,
              },
            );
          }
          continue;
        }

        const currentAllocated = await countDemandAllocations(tx, demand.id);
        let remaining = demand.quantity - currentAllocated;
        if (limits.hasEquipmentLists) {
          remaining = Math.min(
            remaining,
            Math.max(0, limits.committedQuantity - limits.activePhysicalQuantity),
          );
        }
        if (remaining <= 0) continue;

        if (demand.targetType === 'ITEM_MODEL' && demand.itemModelId) {
          const candidates = await tx
            .select({ id: warehouseAssets.id })
            .from(warehouseAssets)
            .where(
              and(
                eq(warehouseAssets.itemModelId, demand.itemModelId),
                eq(warehouseAssets.status, 'DISPONIVEL'),
                isNull(warehouseAssets.caseId),
                notExists(
                  tx
                    .select({ one: sql`1` })
                    .from(logisticsAllocations)
                    .where(
                      and(
                        eq(logisticsAllocations.assetId, warehouseAssets.id),
                        inArray(logisticsAllocations.status, [
                          ...ACTIVE_ALLOCATION_STATUSES,
                        ]),
                        overlap,
                      ),
                    ),
                ),
              ),
            )
            .orderBy(asc(warehouseAssets.assetCode))
            .limit(remaining);

          for (const candidate of candidates) {
            await createLogisticsAllocationInTransaction(
              tx,
              demand.id,
              { assetId: candidate.id, caseId: null, allowIncomplete: false },
              actor,
            );
            affectedCount += 1;
          }
        } else if (demand.targetType === 'CASE_MODEL' && demand.caseModelId) {
          const candidates = await tx
            .select({ id: warehouseCases.id })
            .from(warehouseCases)
            .where(
              and(
                eq(warehouseCases.caseModelId, demand.caseModelId),
                eq(warehouseCases.status, 'DISPONIVEL'),
                eq(warehouseCases.integrityStatus, 'COMPLETO'),
                notExists(
                  tx
                    .select({ one: sql`1` })
                    .from(logisticsAllocations)
                    .where(
                      and(
                        eq(logisticsAllocations.caseId, warehouseCases.id),
                        inArray(logisticsAllocations.status, [
                          ...ACTIVE_ALLOCATION_STATUSES,
                        ]),
                        overlap,
                      ),
                    ),
                ),
                notExists(
                  tx
                    .select({ one: sql`1` })
                    .from(logisticsAllocations)
                    .innerJoin(
                      warehouseAssets,
                      eq(warehouseAssets.id, logisticsAllocations.assetId),
                    )
                    .where(
                      and(
                        eq(warehouseAssets.caseId, warehouseCases.id),
                        inArray(logisticsAllocations.status, [
                          ...ACTIVE_ALLOCATION_STATUSES,
                        ]),
                        overlap,
                      ),
                    ),
                ),
              ),
            )
            .orderBy(asc(warehouseCases.caseCode))
            .limit(remaining);

          for (const candidate of candidates) {
            await createLogisticsAllocationInTransaction(
              tx,
              demand.id,
              { assetId: null, caseId: candidate.id, allowIncomplete: false },
              actor,
            );
            affectedCount += 1;
          }
        }
      }

      return affectedCount;
    });
    publishWarehousePhysicalUpdate(eventId, actor.userId);
    return affected;
  } catch (error) {
    mapOverbookingDatabaseError(error);
  }
}

