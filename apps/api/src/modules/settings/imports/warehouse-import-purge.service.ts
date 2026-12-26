import type {
  WarehouseImportPurgeSummary,
  WarehouseImportStats,
} from '@portalone/shared';
import { count, sql } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import {
  eventEquipmentListItems,
  eventEquipmentListItemUnits,
  eventEquipmentLists,
  logisticsAllocations,
  logisticsBulkCheckouts,
  logisticsDemands,
  warehouseAssetHistory,
  warehouseAssets,
  warehouseBundleItems,
  warehouseBundles,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseCodeCounters,
  warehouseItemModels,
} from '../../../db/schema/index.js';

type CountRow = { value: number };

function countValue(rows: CountRow[]): number {
  return Number(rows[0]?.value ?? 0);
}

export async function getWarehouseImportStats(): Promise<WarehouseImportStats> {
  const [
    casesRows,
    itemModelsRows,
    assetsRows,
    bundlesRows,
    categoriesRows,
    demandsRows,
    allocationsRows,
    listItemsRows,
  ] = await Promise.all([
    db.select({ value: count() }).from(warehouseCases),
    db.select({ value: count() }).from(warehouseItemModels),
    db.select({ value: count() }).from(warehouseAssets),
    db.select({ value: count() }).from(warehouseBundles),
    db.select({ value: count() }).from(warehouseCategories),
    db.select({ value: count() }).from(logisticsDemands),
    db.select({ value: count() }).from(logisticsAllocations),
    db.select({ value: count() }).from(eventEquipmentListItems),
  ]);

  return {
    casesCount: countValue(casesRows),
    equipmentModelsCount: countValue(itemModelsRows),
    equipmentUnitsCount: countValue(assetsRows),
    kitsCount: countValue(bundlesRows),
    categoriesCount: countValue(categoriesRows),
    linkedEventItemsCount:
      countValue(demandsRows) +
      countValue(allocationsRows) +
      countValue(listItemsRows),
  };
}

export async function purgeWarehouseDatabase(): Promise<WarehouseImportPurgeSummary> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('warehouse_import'))`,
    );

    const [
      casesRows,
      caseModelsRows,
      caseModelItemsRows,
      itemModelsRows,
      assetsRows,
      bundlesRows,
      bundleItemsRows,
      categoriesRows,
      codeCountersRows,
      historyRows,
      listUnitRows,
      listItemRows,
      listRows,
      demandsRows,
      allocationsRows,
      bulkCheckoutRows,
    ] = await Promise.all([
      tx.select({ value: count() }).from(warehouseCases),
      tx.select({ value: count() }).from(warehouseCaseModels),
      tx.select({ value: count() }).from(warehouseCaseModelItems),
      tx.select({ value: count() }).from(warehouseItemModels),
      tx.select({ value: count() }).from(warehouseAssets),
      tx.select({ value: count() }).from(warehouseBundles),
      tx.select({ value: count() }).from(warehouseBundleItems),
      tx.select({ value: count() }).from(warehouseCategories),
      tx.select({ value: count() }).from(warehouseCodeCounters),
      tx.select({ value: count() }).from(warehouseAssetHistory),
      tx.select({ value: count() }).from(eventEquipmentListItemUnits),
      tx.select({ value: count() }).from(eventEquipmentListItems),
      tx.select({ value: count() }).from(eventEquipmentLists),
      tx.select({ value: count() }).from(logisticsDemands),
      tx.select({ value: count() }).from(logisticsAllocations),
      tx.select({ value: count() }).from(logisticsBulkCheckouts),
    ]);

    const casesDeleted = countValue(casesRows);
    const caseModelsDeleted = countValue(caseModelsRows);
    const caseModelItemsDeleted = countValue(caseModelItemsRows);
    const equipmentModelsDeleted = countValue(itemModelsRows);
    const equipmentUnitsDeleted = countValue(assetsRows);
    const kitsDeleted = countValue(bundlesRows);
    const kitItemsDeleted = countValue(bundleItemsRows);
    const categoriesDeleted = countValue(categoriesRows);
    const codeCountersDeleted = countValue(codeCountersRows);
    const historyDeleted = countValue(historyRows);
    const eventEquipmentListUnitsDeleted = countValue(listUnitRows);
    const eventEquipmentListItemsDeleted = countValue(listItemRows);
    const eventEquipmentListsDeleted = countValue(listRows);
    const logisticsDemandsDeleted = countValue(demandsRows);
    const logisticsAllocationsDeleted = countValue(allocationsRows);
    const logisticsBulkCheckoutsDeleted = countValue(bulkCheckoutRows);

    // Remove dependências logísticas/eventos antes dos modelos e vínculos.
    await tx.delete(eventEquipmentListItemUnits);
    await tx.delete(eventEquipmentListItems);
    await tx.delete(eventEquipmentLists);
    await tx.update(logisticsAllocations).set({ parentAllocationId: null });
    await tx.delete(logisticsAllocations);
    await tx.delete(logisticsBulkCheckouts);
    await tx.delete(logisticsDemands);

    // Remove dados do Armazém em ordem segura de FKs.
    await tx.delete(warehouseBundleItems);
    await tx.delete(warehouseBundles);
    await tx.delete(warehouseAssetHistory);
    await tx.delete(warehouseAssets);
    await tx.delete(warehouseCases);
    await tx.delete(warehouseCaseModelItems);
    await tx.delete(warehouseCaseModels);
    await tx.delete(warehouseItemModels);
    await tx.delete(warehouseCodeCounters);
    await tx.delete(warehouseCategories);
    await tx
      .insert(warehouseCodeCounters)
      .values({ scope: 'WAREHOUSE', lastNumber: 0 });

    // Reinicia a sequência de histórico do Armazém para o próximo uso.
    await tx.execute(
      sql`select setval('public.warehouse_asset_history_seq', 1, false)`,
    );

    return {
      casesDeleted,
      caseModelsDeleted,
      caseModelItemsDeleted,
      equipmentModelsDeleted,
      equipmentUnitsDeleted,
      kitsDeleted,
      kitItemsDeleted,
      categoriesDeleted,
      codeCountersDeleted,
      historyDeleted,
      eventEquipmentListUnitsDeleted,
      eventEquipmentListItemsDeleted,
      eventEquipmentListsDeleted,
      logisticsDemandsDeleted,
      logisticsAllocationsDeleted,
      logisticsBulkCheckoutsDeleted,
      linkedEventItemsDeleted:
        logisticsDemandsDeleted +
        logisticsAllocationsDeleted +
        eventEquipmentListItemsDeleted,
    };
  });
}
