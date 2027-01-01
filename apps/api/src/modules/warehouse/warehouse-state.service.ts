import { formatEventCode, type WarehouseStatus } from '@portalone/shared';
import { and, count, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  events,
  logisticsAllocations,
  warehouseAssets,
  warehouseCaseModelItems,
  warehouseCaseQuantityItems,
  warehouseCases,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import {
  addWarehouseHistory,
  type WarehouseDb,
} from './warehouse-shared.service.js';
import {
  loadEquipmentCapacitySnapshots,
  lockEquipmentModelsForCapacity,
} from './warehouse-capacity.service.js';

export const WAREHOUSE_STATUS_TRANSITIONS: Record<WarehouseStatus, WarehouseStatus[]> = {
  DISPONIVEL: ['MANUTENCAO', 'AVARIADO', 'BAIXADO'],
  MANUTENCAO: ['DISPONIVEL', 'AVARIADO', 'BAIXADO'],
  AVARIADO: ['DISPONIVEL', 'MANUTENCAO', 'BAIXADO'],
  BAIXADO: [],
};

export function assertWarehouseStatusTransition(
  current: WarehouseStatus,
  next: WarehouseStatus,
): void {
  if (current === 'BAIXADO') {
    throw new HttpError(
      409,
      'WAREHOUSE_TERMINAL_STATUS',
      'Este item está baixado e não pode mais ser alterado.',
    );
  }

  if (current === next) return;

  if (!WAREHOUSE_STATUS_TRANSITIONS[current].includes(next)) {
    throw new HttpError(
      409,
      'WAREHOUSE_INVALID_STATUS_TRANSITION',
      `Transição de ${current} para ${next} não permitida.`,
    );
  }
}

export function assertStatusReason(
  next: WarehouseStatus,
  reason: string | null,
): string | null {
  const normalized = reason?.trim() || null;

  if (next !== 'DISPONIVEL' && !normalized) {
    throw new HttpError(
      400,
      'WAREHOUSE_STATUS_REASON_REQUIRED',
      'Informe o motivo da alteração de status.',
    );
  }

  return normalized;
}

/**
 * A physical unit reserved or checked out by Logistics cannot be retired,
 * manually moved to maintenance/damage or relinked to another case. The
 * logistics workspace owns that lifecycle until check-in/deallocation.
 */
export async function assertNotAllocatedInField(
  executor: WarehouseDb,
  entityType: 'ASSET' | 'CASE',
  entityId: string,
): Promise<void> {
  const [active] = await executor
    .select({ eventNumber: events.eventNumber })
    .from(logisticsAllocations)
    .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
    .where(
      and(
        entityType === 'ASSET'
          ? eq(logisticsAllocations.assetId, entityId)
          : eq(logisticsAllocations.caseId, entityId),
        inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
      ),
    )
    .limit(1);

  if (!active) return;

  const eventCode = formatEventCode(active.eventNumber);
  throw new HttpError(
    409,
    'WAREHOUSE_ENTITY_ALLOCATED',
    `Este ${entityType === 'ASSET' ? 'equipamento' : 'case'} está alocado ou em campo no evento ${eventCode}. Conclua a logística antes de alterar o armazém.`,
    { entityType, entityId, eventCode },
  );
}

export async function recalculateCaseIntegrity(
  executor: WarehouseDb,
  caseId: string,
): Promise<{ changed: boolean; integrityStatus: 'COMPLETO' | 'INCOMPLETO' | 'AVARIADO' }> {
  const [caseRow] = await executor
    .select()
    .from(warehouseCases)
    .where(eq(warehouseCases.id, caseId))
    .limit(1);

  if (!caseRow) {
    throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case não encontrado.');
  }

  const [composition, linkedAssets, linkedQuantityRows] = await Promise.all([
    executor
      .select({
        itemModelId: warehouseCaseModelItems.itemModelId,
        itemModelKind: warehouseItemModels.itemKind,
        trackByAsset: warehouseItemModels.trackByAsset,
        expectedQuantity: warehouseCaseModelItems.expectedQuantity,
      })
      .from(warehouseCaseModelItems)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseCaseModelItems.itemModelId),
      )
      .where(eq(warehouseCaseModelItems.caseModelId, caseRow.caseModelId)),
    executor
      .select({
        itemModelId: warehouseAssets.itemModelId,
        status: warehouseAssets.status,
      })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.caseId, caseId)),
    executor
      .select({
        equipmentModelId: warehouseCaseQuantityItems.equipmentModelId,
        quantity: warehouseCaseQuantityItems.quantity,
      })
      .from(warehouseCaseQuantityItems)
      .where(eq(warehouseCaseQuantityItems.caseId, caseId)),
  ]);

  let integrityStatus: 'COMPLETO' | 'INCOMPLETO' | 'AVARIADO';

  if (
    linkedAssets.some(
      (asset) => asset.status === 'AVARIADO' || asset.status === 'MANUTENCAO',
    )
  ) {
    integrityStatus = 'AVARIADO';
  } else {
    const availableCounts = new Map<string, number>();
    for (const asset of linkedAssets) {
      if (asset.status !== 'DISPONIVEL') continue;
      availableCounts.set(
        asset.itemModelId,
        (availableCounts.get(asset.itemModelId) ?? 0) + 1,
      );
    }
    const quantityCounts = new Map<string, number>();
    for (const row of linkedQuantityRows) {
      quantityCounts.set(
        row.equipmentModelId,
        (quantityCounts.get(row.equipmentModelId) ?? 0) + row.quantity,
      );
    }

    const compositionIds = new Set(
      composition.map((line) => line.itemModelId),
    );
    const hasExtraEquipment = linkedAssets.some(
      (asset) => !compositionIds.has(asset.itemModelId),
    );
    const hasExtraQuantity = [...quantityCounts.keys()].some(
      (modelId) => !compositionIds.has(modelId),
    );

    integrityStatus =
      composition.length > 0 &&
      !hasExtraEquipment &&
      !hasExtraQuantity &&
      composition.every((line) => {
        const current = line.trackByAsset
          ? (availableCounts.get(line.itemModelId) ?? 0)
          : (quantityCounts.get(line.itemModelId) ?? 0);
        return current === line.expectedQuantity;
      })
        ? 'COMPLETO'
        : 'INCOMPLETO';
  }

  const previous = caseRow.integrityStatus as 'COMPLETO' | 'INCOMPLETO' | 'AVARIADO';

  if (previous === integrityStatus) {
    return { changed: false, integrityStatus };
  }

  await executor
    .update(warehouseCases)
    .set({ integrityStatus, updatedAt: new Date() })
    .where(eq(warehouseCases.id, caseId));

  await addWarehouseHistory(executor, {
    entityType: 'CASE',
    caseId,
    action: 'INTEGRITY_CHANGED',
    fromStatus: previous,
    toStatus: integrityStatus,
    notes: `Integridade recalculada de ${previous} para ${integrityStatus}.`,
  });

  return { changed: true, integrityStatus };
}

export async function changeAssetStatus(
  assetId: string,
  input: { status: WarehouseStatus; reason?: string | null },
  actorUserId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [asset] = await tx
      .select()
      .from(warehouseAssets)
      .where(eq(warehouseAssets.id, assetId))
      .limit(1)
      .for('update');

    if (!asset) {
      throw new HttpError(404, 'WAREHOUSE_ASSET_NOT_FOUND', 'Equipamento não encontrado.');
    }

    const current = asset.status as WarehouseStatus;
    assertWarehouseStatusTransition(current, input.status);
    const reason = assertStatusReason(input.status, input.reason ?? null);

    await assertNotAllocatedInField(tx, 'ASSET', assetId);

    if (input.status === 'BAIXADO' && asset.caseId) {
      throw new HttpError(
        409,
        'ASSET_LINKED_TO_CASE',
        'Desvincule o equipamento do case antes de dar baixa.',
      );
    }

    if (input.status === 'BAIXADO' && current !== 'BAIXADO') {
      await lockEquipmentModelsForCapacity(tx, [asset.itemModelId]);
      const [itemModel] = await tx
        .select({
          id: warehouseItemModels.id,
          name: warehouseItemModels.name,
          itemKind: warehouseItemModels.itemKind,
        })
        .from(warehouseItemModels)
        .where(eq(warehouseItemModels.id, asset.itemModelId))
        .limit(1);

      if (itemModel && itemModel.itemKind === 'EQUIPAMENTO') {
        const snapshots = await loadEquipmentCapacitySnapshots(tx, [
          itemModel.id,
        ]);
        const cap = snapshots.get(itemModel.id);
        if (
          cap &&
          cap.totalActiveEquipment - 1 < cap.allocatedSlotsAcrossActiveCases
        ) {
          throw new HttpError(
            409,
            'INSUFFICIENT_EQUIPMENT_FOR_CASES',
            `Não é possível dar baixa neste equipamento: os cases ativos de ${itemModel.name} exigem ${cap.allocatedSlotsAcrossActiveCases} un. e restariam apenas ${cap.totalActiveEquipment - 1} un. ativas no armazém. Dê baixa ou ajuste um case primeiro.`,
          );
        }
      }
    }

    if (current === input.status) return;

    const now = new Date();
    await tx
      .update(warehouseAssets)
      .set({
        status: input.status,
        retiredAt: input.status === 'BAIXADO' ? now : null,
        retiredReason: input.status === 'BAIXADO' ? reason : null,
        updatedAt: now,
      })
      .where(eq(warehouseAssets.id, assetId));

    await addWarehouseHistory(tx, {
      entityType: 'ASSET',
      assetId,
      action: input.status === 'BAIXADO' ? 'RETIRED' : 'STATUS_CHANGED',
      fromStatus: current,
      toStatus: input.status,
      relatedCaseId: asset.caseId,
      notes: reason,
      actorUserId,
    });

    if (asset.caseId) {
      await recalculateCaseIntegrity(tx, asset.caseId);
    }
  });
  publishRealtime({
    domain: 'warehouse_inventory',
    action: 'inventory.updated',
    actorUserId,
  });
}

export async function changeCaseStatus(
  caseId: string,
  input: { status: WarehouseStatus; reason?: string | null },
  actorUserId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [caseRow] = await tx
      .select()
      .from(warehouseCases)
      .where(eq(warehouseCases.id, caseId))
      .limit(1)
      .for('update');

    if (!caseRow) {
      throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case não encontrado.');
    }

    const current = caseRow.status as WarehouseStatus;
    assertWarehouseStatusTransition(current, input.status);
    const reason = assertStatusReason(input.status, input.reason ?? null);

    await assertNotAllocatedInField(tx, 'CASE', caseId);

    if (input.status === 'BAIXADO') {
      const [linked, linkedQuantity] = await Promise.all([
        tx
          .select({ value: count() })
          .from(warehouseAssets)
          .where(eq(warehouseAssets.caseId, caseId)),
        tx
          .select({ value: count() })
          .from(warehouseCaseQuantityItems)
          .where(eq(warehouseCaseQuantityItems.caseId, caseId)),
      ]);

      if (
        (linked?.[0]?.value ?? 0) > 0 ||
        (linkedQuantity?.[0]?.value ?? 0) > 0
      ) {
        throw new HttpError(
          409,
          'CASE_HAS_LINKED_ASSETS',
          'Desvincule todos os equipamentos e quantidades vinculadas antes de dar baixa no case.',
        );
      }
    }

    if (current === input.status) return;

    const now = new Date();
    await tx
      .update(warehouseCases)
      .set({
        status: input.status,
        retiredAt: input.status === 'BAIXADO' ? now : null,
        retiredReason: input.status === 'BAIXADO' ? reason : null,
        updatedAt: now,
      })
      .where(eq(warehouseCases.id, caseId));

    await addWarehouseHistory(tx, {
      entityType: 'CASE',
      caseId,
      action: input.status === 'BAIXADO' ? 'RETIRED' : 'STATUS_CHANGED',
      fromStatus: current,
      toStatus: input.status,
      notes: reason,
      actorUserId,
    });
  });
  publishRealtime({
    domain: 'warehouse_inventory',
    action: 'inventory.updated',
    actorUserId,
  });
}

export async function assertCaseNotTerminal(executor: WarehouseDb, caseId: string) {
  const [caseRow] = await executor
    .select()
    .from(warehouseCases)
    .where(eq(warehouseCases.id, caseId))
    .limit(1);

  if (!caseRow) {
    throw new HttpError(404, 'WAREHOUSE_CASE_NOT_FOUND', 'Case não encontrado.');
  }

  if (caseRow.status === 'BAIXADO') {
    throw new HttpError(
      409,
      'WAREHOUSE_TERMINAL_STATUS',
      'Este case está baixado e não pode mais ser editado.',
    );
  }

  return caseRow;
}

export async function assertAssetNotTerminal(executor: WarehouseDb, assetId: string) {
  const [asset] = await executor
    .select()
    .from(warehouseAssets)
    .where(eq(warehouseAssets.id, assetId))
    .limit(1);

  if (!asset) {
    throw new HttpError(404, 'WAREHOUSE_ASSET_NOT_FOUND', 'Equipamento não encontrado.');
  }

  if (asset.status === 'BAIXADO') {
    throw new HttpError(
      409,
      'WAREHOUSE_TERMINAL_STATUS',
      'Este equipamento está baixado e não pode mais ser editado.',
    );
  }

  return asset;
}

export async function getLinkedAssetCount(
  executor: WarehouseDb,
  caseId: string,
): Promise<number> {
  const [row] = await executor
    .select({ value: count() })
    .from(warehouseAssets)
    .where(and(eq(warehouseAssets.caseId, caseId)));
  return row?.value ?? 0;
}
