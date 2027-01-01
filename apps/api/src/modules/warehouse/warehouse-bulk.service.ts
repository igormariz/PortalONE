import type {
  LogisticsBulkCheckout,
  WarehouseBulkCheckinRequest,
  WarehouseBulkCheckoutRequest,
  WarehouseBulkCheckoutResponse,
} from '@portalone/shared';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  logisticsBulkCheckouts,
  logisticsDemands,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import { broadcastEventLifecycleUpdate } from '../events/event-lifecycle-realtime.service.js';
import {
  addLogisticsActivity,
  lockEventForLogistics,
  type LogisticsActor,
  type LogisticsDb,
} from '../logistics/logistics-shared.service.js';
import {
  applyPhysicalEquipmentListChange,
  assertWarehouseCanSeparateEvent,
} from '../logistics/event-equipment-lists.service.js';
import { loadQuantityAvailabilityForModel } from './warehouse-quantity.service.js';

type BulkRow = typeof logisticsBulkCheckouts.$inferSelect;

function toBulkCheckout(row: BulkRow): LogisticsBulkCheckout {
  return {
    checkedOutQuantity: row.checkedOutQuantity,
    checkedInQuantity: row.checkedInQuantity,
    damagedOrMissingQuantity: row.damagedOrMissingQuantity,
    checkedOutAt: row.checkedOutAt?.toISOString() ?? null,
    checkedInAt: row.checkedInAt?.toISOString() ?? null,
    notes: row.notes,
  };
}

async function loadBulkDemand(
  executor: LogisticsDb,
  demandId: string,
  lock = false,
) {
  const base = executor
    .select()
    .from(logisticsDemands)
    .where(eq(logisticsDemands.id, demandId))
    .limit(1);
  const [demand] = lock ? await base.for('update') : await base;

  if (!demand) {
    throw new HttpError(
      404,
      'LOGISTICS_DEMAND_NOT_FOUND',
      'Demanda de logística não encontrada.',
    );
  }

  if (demand.targetType !== 'ITEM_MODEL' || !demand.itemModelId) {
    throw new HttpError(
      409,
      'DEMAND_NOT_BULK',
      'Esta demanda não é controlada por quantidade.',
    );
  }

  const [itemModel] = await executor
    .select()
    .from(warehouseItemModels)
    .where(eq(warehouseItemModels.id, demand.itemModelId))
    .limit(1);

  if (!itemModel || itemModel.trackByAsset) {
    throw new HttpError(
      409,
      'DEMAND_NOT_BULK',
      'Esta demanda é controlada por código individual e deve ser conferida por código.',
    );
  }

  return { demand, itemModel };
}

async function loadCurrentBulk(
  executor: LogisticsDb,
  demandId: string,
  lock = false,
): Promise<BulkRow | null> {
  const base = executor
    .select()
    .from(logisticsBulkCheckouts)
    .where(eq(logisticsBulkCheckouts.demandId, demandId))
    .limit(1);
  const [row] = lock ? await base.for('update') : await base;
  return row ?? null;
}

export async function bulkCheckoutDemand(
  demandId: string,
  input: WarehouseBulkCheckoutRequest,
  actor: LogisticsActor,
): Promise<WarehouseBulkCheckoutResponse> {
  const result = await db.transaction(async (tx) => {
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

    await assertWarehouseCanSeparateEvent(tx, event.id, undefined, {
      ...(initialDemand.itemModelId
        ? {
            target: {
              targetType: 'ITEM_MODEL' as const,
              modelId: initialDemand.itemModelId,
            },
          }
        : {}),
      projectedQuantity: input.checkedOutQuantity,
    });

    const { demand, itemModel } = await loadBulkDemand(tx, demandId, true);
    const current = await loadCurrentBulk(tx, demandId, true);
    const returned =
      (current?.checkedInQuantity ?? 0) +
      (current?.damagedOrMissingQuantity ?? 0);

    if (input.checkedOutQuantity < returned) {
      throw new HttpError(
        409,
        'BULK_CHECKOUT_BELOW_RETURNED',
        'A quantidade de saída não pode ser menor que o total já devolvido ou avariado.',
        { returnedQuantity: returned },
      );
    }

    if (input.checkedOutQuantity > demand.quantity) {
      throw new HttpError(
        409,
        'BULK_CHECKOUT_EXCEEDS_DEMAND',
        'A quantidade de saída não pode exceder a quantidade planejada na demanda.',
        { quantity: demand.quantity },
      );
    }

    const stockDelta =
      input.checkedOutQuantity - (current?.checkedOutQuantity ?? 0);
    if (stockDelta > 0) {
      const availability = await loadQuantityAvailabilityForModel(
        tx,
        itemModel.id,
      );
      if (stockDelta > availability.availableStockQuantity) {
        throw new HttpError(
          409,
          'BULK_STOCK_INSUFFICIENT',
          `A quantidade solicitada excede o saldo disponível (${availability.availableStockQuantity}).`,
          { availableQuantity: availability.availableStockQuantity },
        );
      }
    }

    const now = new Date();
    const checkedOut = input.checkedOutQuantity;
    const values = {
      eventId: event.id,
      demandId: demand.id,
      itemModelId: demand.itemModelId!,
      checkedOutQuantity: checkedOut,
      checkedInQuantity: current?.checkedInQuantity ?? 0,
      damagedOrMissingQuantity: current?.damagedOrMissingQuantity ?? 0,
      checkedOutAt:
        checkedOut > 0 ? (current?.checkedOutAt ?? now) : null,
      checkedOutBy: checkedOut > 0 ? actor.userId : null,
      checkedInAt: checkedOut > 0 ? (current?.checkedInAt ?? null) : null,
      checkedInBy: checkedOut > 0 ? (current?.checkedInBy ?? null) : null,
      notes: input.notes ?? current?.notes ?? null,
      updatedAt: now,
    };

    let saved: BulkRow;
    if (current) {
      const [updated] = await tx
        .update(logisticsBulkCheckouts)
        .set(values)
        .where(eq(logisticsBulkCheckouts.id, current.id))
        .returning();
      if (!updated) throw new Error('Unable to update bulk checkout');
      saved = updated;
    } else {
      const [created] = await tx
        .insert(logisticsBulkCheckouts)
        .values(values)
        .returning();
      if (!created) throw new Error('Unable to create bulk checkout');
      saved = created;
    }

    await addLogisticsActivity(tx, {
      eventId: event.id,
      title:
        checkedOut > 0
          ? 'Saída por quantidade registrada'
          : 'Saída por quantidade desfeita',
      body:
        checkedOut > 0
          ? `${checkedOut} unidade(s) de ${itemModel.name} saíram do Armazém.`
          : `A saída de ${itemModel.name} voltou para 0.`,
      actorUserId: actor.userId,
    });

    const previousCheckedOut = current?.checkedOutQuantity ?? 0;
    const checkoutDelta = saved.checkedOutQuantity - previousCheckedOut;
    if (checkoutDelta !== 0 && demand.itemModelId) {
      await applyPhysicalEquipmentListChange(tx, {
        eventId: event.id,
        targetType: 'ITEM_MODEL',
        modelId: demand.itemModelId,
        operation: checkoutDelta > 0 ? 'SEPARATE' : 'UNSEPARATE',
        quantity: Math.abs(checkoutDelta),
        actorUserId: actor.userId,
        now,
      });
    }

    return {
      response: { success: true as const, bulkCheckout: toBulkCheckout(saved) },
      eventId: event.id,
    };
  });
  publishRealtime({
    domain: 'warehouse_inventory',
    action: 'inventory.updated',
    eventId: result.eventId,
    actorUserId: actor.userId,
  });
  publishRealtime({
    domain: 'equipment_lists',
    action: 'list.item_updated',
    eventId: result.eventId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'logistics.bulk.updated',
    eventId: result.eventId,
    entityId: result.eventId,
    actorUserId: actor.userId,
  });
  return result.response;
}

export async function bulkCheckinDemand(
  demandId: string,
  input: WarehouseBulkCheckinRequest,
  actor: LogisticsActor,
): Promise<WarehouseBulkCheckoutResponse> {
  const result = await db.transaction(async (tx) => {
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

    await assertWarehouseCanSeparateEvent(tx, event.id, undefined, {
      ...(initialDemand.itemModelId
        ? {
            target: {
              targetType: 'ITEM_MODEL' as const,
              modelId: initialDemand.itemModelId,
            },
          }
        : {}),
      allowAfterCompleted: true,
    });

    const { demand, itemModel } = await loadBulkDemand(tx, demandId, true);
    const current = await loadCurrentBulk(tx, demandId, true);

    if (!current || current.checkedOutQuantity === 0) {
      throw new HttpError(
        409,
        'BULK_NOT_CHECKED_OUT',
        'Não há saída por quantidade registrada para esta demanda.',
      );
    }

    if (
      input.checkedInQuantity + input.damagedOrMissingQuantity >
      current.checkedOutQuantity
    ) {
      throw new HttpError(
        409,
        'BULK_CHECKIN_EXCEEDS_CHECKOUT',
        'A soma de devolvidos e avariados não pode exceder a quantidade que saiu.',
        { checkedOutQuantity: current.checkedOutQuantity },
      );
    }

    if (input.damagedOrMissingQuantity > 0 && !input.notes) {
      throw new HttpError(
        400,
        'BULK_DAMAGE_NOTES_REQUIRED',
        'Descreva a observação das unidades faltantes ou avariadas.',
      );
    }

    const now = new Date();
    const hasReturn =
      input.checkedInQuantity + input.damagedOrMissingQuantity > 0;
    const [updated] = await tx
      .update(logisticsBulkCheckouts)
      .set({
        checkedInQuantity: input.checkedInQuantity,
        damagedOrMissingQuantity: input.damagedOrMissingQuantity,
        checkedInAt: hasReturn ? now : null,
        checkedInBy: hasReturn ? actor.userId : null,
        notes: input.notes ?? current.notes ?? null,
        updatedAt: now,
      })
      .where(eq(logisticsBulkCheckouts.id, current.id))
      .returning();

    if (!updated) throw new Error('Unable to update bulk checkin');

    await addLogisticsActivity(tx, {
      eventId: event.id,
      title: hasReturn
        ? 'Retorno por quantidade registrado'
        : 'Retorno por quantidade ajustado',
      body: hasReturn
        ? `${input.checkedInQuantity} devolvida(s) e ${input.damagedOrMissingQuantity} faltante(s)/avariada(s) de ${itemModel.name}.`
        : `O retorno de ${itemModel.name} foi zerado.`,
      actorUserId: actor.userId,
    });

    const previousReturned =
      current.checkedInQuantity + current.damagedOrMissingQuantity;
    const nextReturned =
      updated.checkedInQuantity + updated.damagedOrMissingQuantity;
    const returnDelta = nextReturned - previousReturned;
    if (returnDelta !== 0 && demand.itemModelId) {
      await applyPhysicalEquipmentListChange(tx, {
        eventId: event.id,
        targetType: 'ITEM_MODEL',
        modelId: demand.itemModelId,
        operation: returnDelta > 0 ? 'RETURN' : 'UNRETURN',
        quantity: Math.abs(returnDelta),
        actorUserId: actor.userId,
        now,
      });
    }

    return {
      response: { success: true as const, bulkCheckout: toBulkCheckout(updated) },
      eventId: event.id,
    };
  });
  publishRealtime({
    domain: 'warehouse_inventory',
    action: 'inventory.updated',
    eventId: result.eventId,
    actorUserId: actor.userId,
  });
  publishRealtime({
    domain: 'equipment_lists',
    action: 'list.item_updated',
    eventId: result.eventId,
    actorUserId: actor.userId,
  });
  broadcastEventLifecycleUpdate({
    action: 'logistics.bulk.updated',
    eventId: result.eventId,
    entityId: result.eventId,
    actorUserId: actor.userId,
  });
  return result.response;
}
