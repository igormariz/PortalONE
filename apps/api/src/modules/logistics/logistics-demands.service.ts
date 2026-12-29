import { randomUUID } from 'node:crypto';
import type {
  LogisticsDemandCreateRequest,
  LogisticsDemandUpdateRequest,
  LogisticsKitApplyRequest,
  LogisticsTargetType,
} from '@portalone/shared';
import { and, eq, gt, inArray, isNotNull, isNull } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  logisticsAllocations,
  logisticsBulkCheckouts,
  logisticsDemands,
  warehouseBundleItems,
  warehouseBundles,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import { broadcastEventLifecycleUpdate } from '../events/event-lifecycle-realtime.service.js';
import { getCaseModelOrThrow, getItemModelOrThrow } from '../warehouse/warehouse-shared.service.js';
import {
  addLogisticsActivity,
  assertLogisticsWindow,
  lockEventForLogistics,
  NON_CANCELLED_ALLOCATION_STATUSES,
  type LogisticsActor,
  type LogisticsDb,
} from './logistics-shared.service.js';
import { assertLogisticsWindowStock } from './logistics-model-availability.service.js';
import {
  assertEventEquipmentDemandsMutable,
  recomputeEventEquipmentStatus,
} from './event-equipment-lists.service.js';

async function loadDemandOrThrow(
  executor: LogisticsDb,
  demandId: string,
) {
  const [demand] = await executor
    .select()
    .from(logisticsDemands)
    .where(eq(logisticsDemands.id, demandId))
    .limit(1);

  if (!demand) {
    throw new HttpError(
      404,
      'LOGISTICS_DEMAND_NOT_FOUND',
      'Demanda de logística não encontrada.',
    );
  }

  return demand;
}

export async function createLogisticsDemand(
  eventId: string,
  input: LogisticsDemandCreateRequest,
  actor: LogisticsActor,
): Promise<string> {
  const demandId = await db.transaction(async (tx) => {
    const event = await lockEventForLogistics(tx, eventId);
    const window = assertLogisticsWindow(event);
    await assertEventEquipmentDemandsMutable(tx, eventId);

    if (input.targetType === 'ITEM_MODEL') {
      const itemModel = await getItemModelOrThrow(tx, input.itemModelId!);
      if (!itemModel.isActive) {
        throw new HttpError(
          409,
          'LOGISTICS_MODEL_INACTIVE',
          'O modelo de item selecionado está arquivado.',
        );
      }
      if (itemModel.equipmentMode === 'EM_CASE') {
        throw new HttpError(
          409,
          'EQUIPMENT_ONLY_ALLOWED_IN_CASES',
          "Equipamentos do tipo 'Em Case' não podem ser reservados avulsos. Reserve o Case correspondente.",
        );
      }
    } else {
      const caseModel = await getCaseModelOrThrow(tx, input.caseModelId!);
      if (!caseModel.isActive) {
        throw new HttpError(
          409,
          'LOGISTICS_MODEL_INACTIVE',
          'O modelo de case selecionado está arquivado.',
        );
      }
    }

    await assertLogisticsWindowStock(tx, {
      eventId,
      departure: window.departure,
      ret: window.ret,
      actionContext: 'demand',
      deltas: [
        {
          targetType: input.targetType,
          modelId:
            input.targetType === 'ITEM_MODEL'
              ? input.itemModelId!
              : input.caseModelId!,
          requestedQuantity: input.quantity,
        },
      ],
    });

    const [existing] = await tx
      .select()
      .from(logisticsDemands)
      .where(
        and(
          eq(logisticsDemands.eventId, eventId),
          isNull(logisticsDemands.bundleGroupId),
          input.targetType === 'ITEM_MODEL'
            ? eq(logisticsDemands.itemModelId, input.itemModelId!)
            : eq(logisticsDemands.caseModelId, input.caseModelId!),
        ),
      )
      .limit(1);

    let demandId: string;

    if (existing) {
      await tx
        .update(logisticsDemands)
        .set({
          quantity: existing.quantity + input.quantity,
          notes: input.notes ?? existing.notes,
          updatedAt: new Date(),
        })
        .where(eq(logisticsDemands.id, existing.id));
      demandId = existing.id;
    } else {
      const [created] = await tx
        .insert(logisticsDemands)
        .values({
          eventId,
          targetType: input.targetType,
          itemModelId: input.itemModelId ?? null,
          caseModelId: input.caseModelId ?? null,
          quantity: input.quantity,
          notes: input.notes ?? null,
          createdBy: actor.userId,
        })
        .returning({ id: logisticsDemands.id });

      if (!created) {
        throw new HttpError(
          500,
          'LOGISTICS_DEMAND_CREATE_FAILED',
          'Não foi possível criar a demanda.',
        );
      }

      demandId = created.id;
    }

    await addLogisticsActivity(tx, {
      eventId,
      title: 'Demanda de equipamento adicionada',
      body:
        input.targetType === 'ITEM_MODEL'
          ? `${input.quantity} unidade(s) de modelo de item planejadas.`
          : `${input.quantity} unidade(s) de modelo de case planejadas.`,
      actorUserId: actor.userId,
    });
    await recomputeEventEquipmentStatus(tx, eventId, {
      actorUserId: actor.userId,
      log: true,
    });

    return demandId;
  });
  publishRealtime({
    domain: 'logistics_events',
    action: 'demands.updated',
    eventId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'demands.updated',
    eventId,
    entityId: eventId,
    actorUserId: actor.userId,
  });
  return demandId;
}

export async function updateLogisticsDemand(
  demandId: string,
  input: LogisticsDemandUpdateRequest,
  actor: LogisticsActor,
): Promise<void> {
  const eventId = await db.transaction(async (tx) => {
    const demand = await loadDemandOrThrow(tx, demandId);
    const event = await lockEventForLogistics(tx, demand.eventId);
    await assertEventEquipmentDemandsMutable(tx, demand.eventId);

    // Logistics may freely reduce or zero a planned demand even after the
    // warehouse started separating units. The missing quantity becomes a
    // REMOVED item in the next delta list (Lista 02+); physical allocation
    // records stay attached to the demand row as operational history.
    if (input.quantity !== undefined) {
      if (input.quantity > demand.quantity) {
        const window = assertLogisticsWindow(event);
        const modelId = demand.itemModelId ?? demand.caseModelId;
        if (modelId) {
          await assertLogisticsWindowStock(tx, {
            eventId: demand.eventId,
            departure: window.departure,
            ret: window.ret,
            excludeDemandId: demandId,
            actionContext: 'demand',
            deltas: [
              {
                targetType: demand.targetType as LogisticsTargetType,
                modelId,
                requestedQuantity: input.quantity,
              },
            ],
          });
        }
      }
    }

    await tx
      .update(logisticsDemands)
      .set({
        ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(logisticsDemands.id, demandId));

    await addLogisticsActivity(tx, {
      eventId: demand.eventId,
      title: 'Demanda de equipamento atualizada',
      body: `Quantidade planejada: ${input.quantity ?? demand.quantity}.`,
      actorUserId: actor.userId,
    });
    await recomputeEventEquipmentStatus(tx, demand.eventId, {
      actorUserId: actor.userId,
      log: true,
    });
    return demand.eventId;
  });
  publishRealtime({
    domain: 'logistics_events',
    action: 'demands.updated',
    eventId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'demands.updated',
    eventId,
    entityId: eventId,
    actorUserId: actor.userId,
  });
}

export async function deleteLogisticsDemand(
  demandId: string,
  actor: LogisticsActor,
): Promise<void> {
  const eventId = await db.transaction(async (tx) => {
    const demand = await loadDemandOrThrow(tx, demandId);
    await lockEventForLogistics(tx, demand.eventId);
    await assertEventEquipmentDemandsMutable(tx, demand.eventId);

    // Removing a planned demand is always allowed, even when the warehouse
    // already allocated/checked out units. The row is zeroed instead of
    // deleted so physical allocations keep their FK and the missing quantity
    // is emitted as REMOVED on the next delta list.
    await tx
      .update(logisticsDemands)
      .set({ quantity: 0, updatedAt: new Date() })
      .where(eq(logisticsDemands.id, demandId));

    await addLogisticsActivity(tx, {
      eventId: demand.eventId,
      title: 'Demanda de equipamento removida',
      actorUserId: actor.userId,
    });
    await recomputeEventEquipmentStatus(tx, demand.eventId, {
      actorUserId: actor.userId,
      log: true,
    });
    return demand.eventId;
  });
  publishRealtime({
    domain: 'logistics_events',
    action: 'demands.updated',
    eventId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'demands.updated',
    eventId,
    entityId: eventId,
    actorUserId: actor.userId,
  });
}

export async function applyLogisticsKit(
  eventId: string,
  input: LogisticsKitApplyRequest,
  actor: LogisticsActor,
): Promise<{ kitGroupId: string; demandIds: string[] }> {
  const result = await db.transaction(async (tx) => {
    const event = await lockEventForLogistics(tx, eventId);
    const window = assertLogisticsWindow(event);
    await assertEventEquipmentDemandsMutable(tx, eventId);

    const [bundle] = await tx
      .select()
      .from(warehouseBundles)
      .where(eq(warehouseBundles.id, input.kitId))
      .limit(1);

    if (!bundle) {
      throw new HttpError(
        404,
        'LOGISTICS_KIT_NOT_FOUND',
        'Kit não encontrado.',
      );
    }

    if (!bundle.isActive) {
      throw new HttpError(
        409,
        'LOGISTICS_KIT_INACTIVE',
        'Este kit está arquivado e não pode ser aplicado.',
      );
    }

    const items = await tx
      .select()
      .from(warehouseBundleItems)
      .where(eq(warehouseBundleItems.bundleId, bundle.id));

    if (items.length === 0) {
      throw new HttpError(
        409,
        'LOGISTICS_KIT_EMPTY',
        'O kit não possui itens para aplicar.',
      );
    }

    const kitItemModelIds = items
      .map((item) => item.itemModelId)
      .filter((id): id is string => Boolean(id));
    if (kitItemModelIds.length > 0) {
      const itemModels = await tx
        .select({
          id: warehouseItemModels.id,
          name: warehouseItemModels.name,
          equipmentMode: warehouseItemModels.equipmentMode,
        })
        .from(warehouseItemModels)
        .where(inArray(warehouseItemModels.id, kitItemModelIds));
      const caseOnlyEquipment = itemModels.find(
        (row) => row.equipmentMode === 'EM_CASE',
      );
      if (caseOnlyEquipment) {
        throw new HttpError(
          409,
          'EQUIPMENT_ONLY_ALLOWED_IN_CASES',
          `Equipamentos do tipo 'Em Case' não podem ser reservados avulsos (${caseOnlyEquipment.name}). Reserve o Case correspondente.`,
        );
      }
    }

    await assertLogisticsWindowStock(tx, {
      eventId,
      departure: window.departure,
      ret: window.ret,
      kitName: bundle.name,
      actionContext: 'kit',
      deltas: items.map((item) => ({
        targetType: item.itemModelId ? 'ITEM_MODEL' : 'CASE_MODEL',
        modelId: (item.itemModelId ?? item.caseModelId)!,
        requestedQuantity: item.quantity * input.multiplier,
      })),
    });

    const bundleGroupId = randomUUID();
    const inserted = await tx
      .insert(logisticsDemands)
      .values(
        items.map((item) => ({
          eventId,
          targetType: item.itemModelId ? ('ITEM_MODEL' as const) : ('CASE_MODEL' as const),
          itemModelId: item.itemModelId,
          caseModelId: item.caseModelId,
          quantity: item.quantity * input.multiplier,
          bundleGroupId,
          sourceBundleId: bundle.id,
          sourceBundleName: bundle.name,
          createdBy: actor.userId,
        })),
      )
      .returning({ id: logisticsDemands.id });

    await addLogisticsActivity(tx, {
      eventId,
      title: `Kit aplicado: ${bundle.name}`,
      body: `${input.multiplier}x o kit gerou ${inserted.length} linha(s) de demanda independentes.`,
      actorUserId: actor.userId,
    });
    await recomputeEventEquipmentStatus(tx, eventId, {
      actorUserId: actor.userId,
      log: true,
    });

    return {
      kitGroupId: bundleGroupId,
      demandIds: inserted.map((row) => row.id),
    };
  });
  publishRealtime({
    domain: 'logistics_events',
    action: 'demands.updated',
    eventId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'demands.updated',
    eventId,
    entityId: eventId,
    actorUserId: actor.userId,
  });
  return result;
}

export async function deleteLogisticsKitGroup(
  eventId: string,
  bundleGroupId: string,
  actor: LogisticsActor,
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockEventForLogistics(tx, eventId);
    await assertEventEquipmentDemandsMutable(tx, eventId);

    const demands = await tx
      .select({ id: logisticsDemands.id })
      .from(logisticsDemands)
      .where(
        and(
          eq(logisticsDemands.eventId, eventId),
          eq(logisticsDemands.bundleGroupId, bundleGroupId),
        ),
      );

    if (demands.length === 0) {
      throw new HttpError(
        404,
        'LOGISTICS_BUNDLE_GROUP_NOT_FOUND',
        'Grupo de kit não encontrado neste evento.',
      );
    }

    const demandIds = demands.map((demand) => demand.id);
    const [bulkCheckedOut] = await tx
      .select({ id: logisticsBulkCheckouts.id })
      .from(logisticsBulkCheckouts)
      .where(
        and(
          inArray(logisticsBulkCheckouts.demandId, demandIds),
          gt(logisticsBulkCheckouts.checkedOutQuantity, 0),
        ),
      )
      .limit(1);

    const [active] = await tx
      .select({ id: logisticsAllocations.id })
      .from(logisticsAllocations)
      .where(
        and(
          inArray(logisticsAllocations.demandId, demandIds),
          inArray(logisticsAllocations.status, [
            ...NON_CANCELLED_ALLOCATION_STATUSES,
          ]),
        ),
      )
      .limit(1);

    if (bulkCheckedOut || active) {
      await tx
        .update(logisticsDemands)
        .set({ quantity: 0, updatedAt: new Date() })
        .where(inArray(logisticsDemands.id, demandIds));
    } else {
      await tx
        .delete(logisticsAllocations)
        .where(
          and(
            inArray(logisticsAllocations.demandId, demandIds),
            eq(logisticsAllocations.status, 'CANCELADO'),
            isNotNull(logisticsAllocations.parentAllocationId),
          ),
        );
      await tx
        .delete(logisticsAllocations)
        .where(
          and(
            inArray(logisticsAllocations.demandId, demandIds),
            eq(logisticsAllocations.status, 'CANCELADO'),
            isNull(logisticsAllocations.parentAllocationId),
          ),
        );
      await tx
        .delete(logisticsBulkCheckouts)
        .where(inArray(logisticsBulkCheckouts.demandId, demandIds));
      await tx
        .delete(logisticsDemands)
        .where(inArray(logisticsDemands.id, demandIds));
    }

    await addLogisticsActivity(tx, {
      eventId,
      title: 'Kit removido da Logística',
      body: `${demandIds.length} linha(s) de demanda removidas.`,
      actorUserId: actor.userId,
    });
    await recomputeEventEquipmentStatus(tx, eventId, {
      actorUserId: actor.userId,
      log: true,
    });
  });
  publishRealtime({
    domain: 'logistics_events',
    action: 'demands.updated',
    eventId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'demands.updated',
    eventId,
    entityId: eventId,
    actorUserId: actor.userId,
  });
}
