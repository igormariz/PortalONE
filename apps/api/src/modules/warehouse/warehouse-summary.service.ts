import type { WarehouseSummary } from '@portalone/shared';
import { count, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  warehouseAssets,
  warehouseBundles,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
} from '../../db/schema/index.js';

export async function getWarehouseSummary(): Promise<WarehouseSummary> {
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
    db.select({ value: count() }).from(warehouseItemModels),
    db
      .select({ value: count() })
      .from(warehouseItemModels)
      .where(eq(warehouseItemModels.isActive, true)),
    db.select({ value: count() }).from(warehouseCaseModels),
    db
      .select({ value: count() })
      .from(warehouseCaseModels)
      .where(eq(warehouseCaseModels.isActive, true)),
    db.select({ value: count() }).from(warehouseAssets),
    db
      .select({ value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.status, 'DISPONIVEL')),
    db
      .select({ value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.status, 'MANUTENCAO')),
    db
      .select({ value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.status, 'AVARIADO')),
    db
      .select({ value: count() })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.status, 'BAIXADO')),
    db.select({ value: count() }).from(warehouseCases),
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.status, 'DISPONIVEL')),
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.status, 'MANUTENCAO')),
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.status, 'AVARIADO')),
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.status, 'BAIXADO')),
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.integrityStatus, 'COMPLETO')),
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.integrityStatus, 'INCOMPLETO')),
    db
      .select({ value: count() })
      .from(warehouseCases)
      .where(eq(warehouseCases.integrityStatus, 'AVARIADO')),
    db.select({ value: count() }).from(warehouseBundles),
    db
      .select({ value: count() })
      .from(warehouseBundles)
      .where(eq(warehouseBundles.isActive, true)),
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
