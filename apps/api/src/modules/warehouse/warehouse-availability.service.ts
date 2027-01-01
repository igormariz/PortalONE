import { and, inArray, ne, sql } from 'drizzle-orm';
import {
  warehouseAssets,
  warehouseItemModels,
} from '../../db/schema/index.js';
import { loadQuantityAvailability } from './warehouse-quantity.service.js';
import type { WarehouseDb } from './warehouse-shared.service.js';

export type UnifiedModelAvailability = {
  modelId: string;
  trackByAsset: boolean;
  totalCount: number;
  standaloneTotalCount: number;
  availableForReservationCount: number;
  inCasesCount: number;
  inMaintenanceCount: number;
  allocatedStandaloneCount: number;
  stockQuantity: number;
  inCasesQuantity: number;
  standaloneStockQuantity: number;
  activeMaintenanceQuantity: number;
  activeAllocatedUnreturnedQuantity: number;
  availableForReservationQuantity: number;
};

export function emptyUnifiedModelAvailability(
  modelId = '',
  trackByAsset = true,
): UnifiedModelAvailability {
  return {
    modelId,
    trackByAsset,
    totalCount: 0,
    standaloneTotalCount: 0,
    availableForReservationCount: 0,
    inCasesCount: 0,
    inMaintenanceCount: 0,
    allocatedStandaloneCount: 0,
    stockQuantity: 0,
    inCasesQuantity: 0,
    standaloneStockQuantity: 0,
    activeMaintenanceQuantity: 0,
    activeAllocatedUnreturnedQuantity: 0,
    availableForReservationQuantity: 0,
  };
}

export async function loadUnifiedModelAvailability(
  executor: WarehouseDb,
  modelIds: string[],
): Promise<Map<string, UnifiedModelAvailability>> {
  const uniqueIds = [...new Set(modelIds.filter(Boolean))];
  const result = new Map<string, UnifiedModelAvailability>();
  if (uniqueIds.length === 0) return result;

  const [models, assetRows, quantityAvailability] = await Promise.all([
    executor
      .select({
        id: warehouseItemModels.id,
        trackByAsset: warehouseItemModels.trackByAsset,
        bulkStockQuantity: warehouseItemModels.bulkStockQuantity,
      })
      .from(warehouseItemModels)
      .where(inArray(warehouseItemModels.id, uniqueIds)),
    executor
      .select({
        modelId: warehouseAssets.itemModelId,
        totalActive: sql<number>`count(*)::int`,
        inCases: sql<number>`count(*) filter (where ${warehouseAssets.caseId} is not null)::int`,
        maintenance: sql<number>`count(*) filter (where ${warehouseAssets.status} = 'MANUTENCAO' or exists (select 1 from "warehouse_maintenance_orders" "mo" where "mo"."asset_id" = "warehouse_assets"."id" and "mo"."status" in ('OPEN', 'IN_PROGRESS')))::int`,
        allocatedStandalone: sql<number>`count(*) filter (where ${warehouseAssets.caseId} is null and exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" in ('ALOCADO', 'RETIRADO')))::int`,
        available: sql<number>`count(*) filter (where ${warehouseAssets.status} = 'DISPONIVEL' and ${warehouseAssets.caseId} is null and not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = "warehouse_assets"."id" and "la"."status" in ('ALOCADO', 'RETIRADO')) and not exists (select 1 from "warehouse_maintenance_orders" "mo" where "mo"."asset_id" = "warehouse_assets"."id" and "mo"."status" in ('OPEN', 'IN_PROGRESS')))::int`,
      })
      .from(warehouseAssets)
      .where(
        and(
          inArray(warehouseAssets.itemModelId, uniqueIds),
          ne(warehouseAssets.status, 'BAIXADO'),
        ),
      )
      .groupBy(warehouseAssets.itemModelId),
    loadQuantityAvailability(executor, uniqueIds),
  ]);

  const assetsByModel = new Map(
    assetRows.map((row) => [row.modelId, row]),
  );
  for (const model of models) {
    if (model.trackByAsset) {
      const row = assetsByModel.get(model.id);
      const totalCount = Number(row?.totalActive ?? 0);
      const inCasesCount = Number(row?.inCases ?? 0);
      const availableForReservationCount = Number(row?.available ?? 0);
      result.set(model.id, {
        modelId: model.id,
        trackByAsset: true,
        totalCount,
        standaloneTotalCount: Math.max(0, totalCount - inCasesCount),
        availableForReservationCount,
        inCasesCount,
        inMaintenanceCount: Number(row?.maintenance ?? 0),
        allocatedStandaloneCount: Number(row?.allocatedStandalone ?? 0),
        stockQuantity: 0,
        inCasesQuantity: 0,
        standaloneStockQuantity: 0,
        activeMaintenanceQuantity: 0,
        activeAllocatedUnreturnedQuantity: 0,
        availableForReservationQuantity: 0,
      });
      continue;
    }

    const availability = quantityAvailability.get(model.id);
    const stockQuantity = Number(
      availability?.stockQuantity ?? model.bulkStockQuantity ?? 0,
    );
    const inCasesQuantity = Number(availability?.inCasesQuantity ?? 0);
    const standaloneStockQuantity = Math.max(
      0,
      stockQuantity - inCasesQuantity,
    );
    const activeMaintenanceQuantity = Number(
      availability?.activeMaintenanceQuantity ?? 0,
    );
    const activeAllocatedUnreturnedQuantity = Number(
      availability?.activeAllocatedUnreturnedQuantity ?? 0,
    );
    const availableForReservationQuantity = Math.max(
      0,
      stockQuantity -
        inCasesQuantity -
        activeMaintenanceQuantity -
        activeAllocatedUnreturnedQuantity,
    );
    result.set(model.id, {
      modelId: model.id,
      trackByAsset: false,
      totalCount: stockQuantity,
      standaloneTotalCount: standaloneStockQuantity,
      availableForReservationCount: availableForReservationQuantity,
      inCasesCount: inCasesQuantity,
      inMaintenanceCount: activeMaintenanceQuantity,
      allocatedStandaloneCount: activeAllocatedUnreturnedQuantity,
      stockQuantity,
      inCasesQuantity,
      standaloneStockQuantity,
      activeMaintenanceQuantity,
      activeAllocatedUnreturnedQuantity,
      availableForReservationQuantity,
    });
  }

  return result;
}

export async function loadUnifiedModelAvailabilityForModel(
  executor: WarehouseDb,
  modelId: string,
): Promise<UnifiedModelAvailability> {
  const map = await loadUnifiedModelAvailability(executor, [modelId]);
  return (
    map.get(modelId) ?? emptyUnifiedModelAvailability(modelId, true)
  );
}
