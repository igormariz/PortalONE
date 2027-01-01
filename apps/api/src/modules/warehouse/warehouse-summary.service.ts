import type { WarehouseSummary } from '@portalone/shared';
import { and, count, eq, type SQL } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  warehouseAssets,
  warehouseBundles,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
} from '../../db/schema/index.js';

export async function getWarehouseSummary(
  unitId?: string,
): Promise<WarehouseSummary> {
  const withUnit = (unitCondition: SQL | undefined, condition?: SQL) => {
    if (unitCondition && condition) return and(unitCondition, condition);
    return unitCondition ?? condition;
  };
  const assetUnit = unitId
    ? eq(warehouseAssets.warehouseId, unitId)
    : undefined;
  const caseUnit = unitId ? eq(warehouseCases.warehouseId, unitId) : undefined;
  const itemModelUnit = unitId
    ? eq(warehouseItemModels.warehouseId, unitId)
    : undefined;
  const caseModelUnit = unitId
    ? eq(warehouseCaseModels.warehouseId, unitId)
    : undefined;
  const bundleUnit = unitId
    ? eq(warehouseBundles.warehouseId, unitId)
    : undefined;
  const countAssets = (condition?: SQL) =>
    db
      .select({ value: count() })
      .from(warehouseAssets)
      .where(withUnit(assetUnit, condition));
  const countCases = (condition?: SQL) =>
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(withUnit(caseUnit, condition));

  const [
    categoryTotal,
    categoryActive,
    itemModelTotal,
    itemModelActive,
    caseModelTotal,
    caseModelActive,
    assetTotal,
    assetAvailable,
    assetMaintenance,
    assetDamaged,
    assetRetired,
    caseTotal,
    caseAvailable,
    caseMaintenance,
    caseDamaged,
    caseRetired,
    caseComplete,
    caseIncomplete,
    caseIntegrityDamaged,
    bundleTotal,
    bundleActive,
  ] = await Promise.all([
    db.select({ value: count() }).from(warehouseCategories),
    db
      .select({ value: count() })
      .from(warehouseCategories)
      .where(eq(warehouseCategories.isActive, true)),
    db
      .select({ value: count() })
      .from(warehouseItemModels)
      .where(itemModelUnit),
    db
      .select({ value: count() })
      .from(warehouseItemModels)
      .where(withUnit(itemModelUnit, eq(warehouseItemModels.isActive, true))),
    db
      .select({ value: count() })
      .from(warehouseCaseModels)
      .where(caseModelUnit),
    db
      .select({ value: count() })
      .from(warehouseCaseModels)
      .where(withUnit(caseModelUnit, eq(warehouseCaseModels.isActive, true))),
    countAssets(),
    countAssets(eq(warehouseAssets.status, 'DISPONIVEL')),
    countAssets(eq(warehouseAssets.status, 'MANUTENCAO')),
    countAssets(eq(warehouseAssets.status, 'AVARIADO')),
    countAssets(eq(warehouseAssets.status, 'BAIXADO')),
    countCases(),
    countCases(eq(warehouseCases.status, 'DISPONIVEL')),
    countCases(eq(warehouseCases.status, 'MANUTENCAO')),
    countCases(eq(warehouseCases.status, 'AVARIADO')),
    countCases(eq(warehouseCases.status, 'BAIXADO')),
    countCases(eq(warehouseCases.integrityStatus, 'COMPLETO')),
    countCases(eq(warehouseCases.integrityStatus, 'INCOMPLETO')),
    countCases(eq(warehouseCases.integrityStatus, 'AVARIADO')),
    db
      .select({ value: count() })
      .from(warehouseBundles)
      .where(bundleUnit),
    db
      .select({ value: count() })
      .from(warehouseBundles)
      .where(withUnit(bundleUnit, eq(warehouseBundles.isActive, true))),
  ]);

  const value = (rows: Array<{ value: number }>) => rows[0]?.value ?? 0;

  return {
    categories: {
      total: value(categoryTotal),
      active: value(categoryActive),
    },
    itemModels: {
      total: value(itemModelTotal),
      active: value(itemModelActive),
    },
    caseModels: {
      total: value(caseModelTotal),
      active: value(caseModelActive),
    },
    assets: {
      total: value(assetTotal),
      available: value(assetAvailable),
      maintenance: value(assetMaintenance),
      damaged: value(assetDamaged),
      retired: value(assetRetired),
    },
    cases: {
      total: value(caseTotal),
      available: value(caseAvailable),
      maintenance: value(caseMaintenance),
      damaged: value(caseDamaged),
      retired: value(caseRetired),
      complete: value(caseComplete),
      incomplete: value(caseIncomplete),
      integrityDamaged: value(caseIntegrityDamaged),
    },
    bundles: {
      total: value(bundleTotal),
      active: value(bundleActive),
    },
  };
}
