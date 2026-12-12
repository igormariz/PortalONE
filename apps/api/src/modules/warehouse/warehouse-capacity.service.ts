import type { CaseCapacityShortage } from '@portalone/shared';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import {
  warehouseAssets,
  warehouseCaseModelItems,
  warehouseCases,
  warehouseItemModels,
} from '../../db/schema/index.js';
import type { WarehouseDb } from './warehouse-shared.service.js';

export type EquipmentCapacitySnapshot = {
  totalActiveEquipment: number;
  allocatedSlotsAcrossActiveCases: number;
  remainingEquipmentCapacity: number;
  unlinkedAvailableAssets: number;
};

export function emptyEquipmentCapacitySnapshot(): EquipmentCapacitySnapshot {
  return {
    totalActiveEquipment: 0,
    allocatedSlotsAcrossActiveCases: 0,
    remainingEquipmentCapacity: 0,
    unlinkedAvailableAssets: 0,
  };
}

/**
 * Serializes concurrent case creations, case-model composition increases, and
 * equipment retirements touching the same equipment models.
 */
export async function lockEquipmentModelsForCapacity(
  executor: WarehouseDb,
  itemModelIds: string[],
): Promise<void> {
  const sortedUnique = [...new Set(itemModelIds)].sort();
  if (sortedUnique.length === 0) return;

  await executor
    .select({ id: warehouseItemModels.id })
    .from(warehouseItemModels)
    .where(inArray(warehouseItemModels.id, sortedUnique))
    .orderBy(asc(warehouseItemModels.id))
    .for('update');
}

export async function loadEquipmentCapacitySnapshots(
  executor: WarehouseDb,
  itemModelIds: string[],
  options: { excludeCaseModelId?: string } = {},
): Promise<Map<string, EquipmentCapacitySnapshot>> {
  const uniqueIds = [...new Set(itemModelIds)];
  const map = new Map<string, EquipmentCapacitySnapshot>();
  for (const id of uniqueIds) {
    map.set(id, emptyEquipmentCapacitySnapshot());
  }
  if (uniqueIds.length === 0) return map;

  const [assetRows, slotRows] = await Promise.all([
    executor
      .select({
        itemModelId: warehouseAssets.itemModelId,
        totalActive: sql<number>`count(*)::int`,
        unlinkedAvailable: sql<number>`count(*) filter (where ${warehouseAssets.caseId} is null and not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" in ('ALOCADO', 'RETIRADO')))::int`,
      })
      .from(warehouseAssets)
      .where(
        and(
          inArray(warehouseAssets.itemModelId, uniqueIds),
          ne(warehouseAssets.status, 'BAIXADO'),
        ),
      )
      .groupBy(warehouseAssets.itemModelId),
    executor
      .select({
        itemModelId: warehouseCaseModelItems.itemModelId,
        allocatedSlots: sql<number>`coalesce(sum(${warehouseCaseModelItems.expectedQuantity}), 0)::int`,
      })
      .from(warehouseCases)
      .innerJoin(
        warehouseCaseModelItems,
        eq(warehouseCaseModelItems.caseModelId, warehouseCases.caseModelId),
      )
      .where(
        and(
          inArray(warehouseCaseModelItems.itemModelId, uniqueIds),
          ne(warehouseCases.status, 'BAIXADO'),
          options.excludeCaseModelId
            ? ne(warehouseCases.caseModelId, options.excludeCaseModelId)
            : undefined,
        ),
      )
      .groupBy(warehouseCaseModelItems.itemModelId),
  ]);

  for (const row of assetRows) {
    const entry = map.get(row.itemModelId);
    if (!entry) continue;
    entry.totalActiveEquipment = Number(row.totalActive);
    entry.unlinkedAvailableAssets = Number(row.unlinkedAvailable);
  }

  for (const row of slotRows) {
    const entry = map.get(row.itemModelId);
    if (!entry) continue;
    entry.allocatedSlotsAcrossActiveCases = Number(row.allocatedSlots);
  }

  for (const entry of map.values()) {
    entry.remainingEquipmentCapacity = Math.max(
      0,
      entry.totalActiveEquipment - entry.allocatedSlotsAcrossActiveCases,
    );
  }

  return map;
}

export function computeMaxCreatableCases(
  items: Array<{
    itemModelId: string;
    itemModelKind: 'EQUIPAMENTO' | 'ACESSORIO';
    expectedQuantity: number;
  }>,
  snapshots: Map<string, EquipmentCapacitySnapshot>,
): number | null {
  const equipmentLines = items.filter(
    (item) => item.itemModelKind === 'EQUIPAMENTO',
  );
  if (equipmentLines.length === 0) return null;

  return Math.min(
    ...equipmentLines.map((line) => {
      const cap =
        snapshots.get(line.itemModelId) ?? emptyEquipmentCapacitySnapshot();
      const available = Math.min(
        cap.remainingEquipmentCapacity,
        cap.unlinkedAvailableAssets,
      );
      return Math.floor(Math.max(0, available) / line.expectedQuantity);
    }),
  );
}

export function formatCaseCapacityShortageMessage(
  requestedCases: number,
  shortages: CaseCapacityShortage[],
): string {
  const first = shortages[0];
  if (shortages.length === 1 && first) {
    return `Não é possível criar ${requestedCases} case(s): ${first.itemModelName} exige ${first.requestedTotal} un. (${first.requiredPerCase} por case), mas há apenas ${first.availableForNewCases} un. disponíveis no armazém (máximo permitido: ${first.maxAllowedCases} case(s)).`;
  }

  const maxAllowed = Math.min(...shortages.map((s) => s.maxAllowedCases));
  const parts = shortages.map(
    (s) =>
      `${s.itemModelName} exige ${s.requestedTotal} un. (${s.requiredPerCase}/case), disponível: ${s.availableForNewCases} un.`,
  );
  return `Não é possível criar ${requestedCases} case(s) (máximo permitido: ${maxAllowed} case(s)): ${parts.join('; ')}.`;
}
