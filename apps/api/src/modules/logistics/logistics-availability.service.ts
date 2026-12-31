import type {
  LogisticsAvailableUnit,
  LogisticsAvailableUnitsQuery,
} from '@portalone/shared';
import {
  and,
  asc,
  eq,
  ilike,
  inArray,
  isNull,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  cities,
  logisticsAllocations,
  logisticsDemands,
  states,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  codeExactOrderSql,
  warehouseCodeSearchSql,
} from '../../lib/code-search.js';
import {
  ACTIVE_ALLOCATION_STATUSES,
  assertLogisticsWindow,
  loadEventForLogistics,
} from './logistics-shared.service.js';
import { assertWarehouseCanSeparateEvent } from './event-equipment-lists.service.js';
import { warehouseReferenceFromRow } from '../warehouses/warehouses.service.js';

function overlapCondition(departure: Date, ret: Date) {
  return sql`${logisticsAllocations.reservedPeriod} && tstzrange(${departure}::timestamptz, ${ret}::timestamptz, '[)')`;
}

export async function listLogisticsAvailableUnits(
  eventId: string,
  query: LogisticsAvailableUnitsQuery,
  unitId?: string,
): Promise<LogisticsAvailableUnit[]> {
  const event = await loadEventForLogistics(db, eventId);
  await assertWarehouseCanSeparateEvent(db, eventId);
  const window = assertLogisticsWindow(event);

  const [demand] = await db
    .select()
    .from(logisticsDemands)
    .where(
      and(
        eq(logisticsDemands.id, query.demandId),
        eq(logisticsDemands.eventId, eventId),
      ),
    )
    .limit(1);

  if (!demand) {
    throw new HttpError(
      404,
      'LOGISTICS_DEMAND_NOT_FOUND',
      'Demanda de logística não encontrada neste evento.',
    );
  }

  const pattern = query.q ? `%${query.q}%` : null;

  if (demand.targetType === 'ITEM_MODEL') {
    const rows = await db
      .select({
        id: warehouseAssets.id,
        code: warehouseAssets.assetCode,
        modelId: warehouseItemModels.id,
        modelName: warehouseItemModels.name,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        thumbPath: warehouseItemModels.thumbPath,
        serialNumber: warehouseAssets.serialNumber,
        locationLabel: warehouseAssets.locationLabel,
        warehouse: warehouses,
        cityName: cities.name,
        stateUf: states.uf,
        stateName: states.name,
      })
      .from(warehouseAssets)
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseAssets.itemModelId),
      )
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .leftJoin(warehouses, eq(warehouses.id, warehouseAssets.warehouseId))
      .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
      .leftJoin(states, eq(states.id, warehouses.addressStateId))
      .where(
        and(
          eq(warehouseAssets.itemModelId, demand.itemModelId!),
          eq(warehouseAssets.status, 'DISPONIVEL'),
          isNull(warehouseAssets.caseId),
          unitId
            ? or(
                eq(warehouseAssets.warehouseId, unitId),
                isNull(warehouseAssets.warehouseId),
              )
            : undefined,
          pattern
            ? or(
                ilike(warehouseAssets.assetCode, pattern),
                warehouseCodeSearchSql(query.q ?? '', warehouseAssets.assetCode),
                ilike(warehouseAssets.serialNumber, pattern),
                ilike(warehouseAssets.locationLabel, pattern),
                ilike(warehouseItemModels.name, pattern),
                ilike(warehouseCategories.name, pattern),
              )
            : undefined,
          notExists(
            db
              .select({ one: sql`1` })
              .from(logisticsAllocations)
              .where(
                and(
                  eq(logisticsAllocations.assetId, warehouseAssets.id),
                  inArray(logisticsAllocations.status, [
                    ...ACTIVE_ALLOCATION_STATUSES,
                  ]),
                  overlapCondition(window.departure, window.ret),
                ),
              ),
          ),
        ),
      )
      .orderBy(
        codeExactOrderSql(query.q, warehouseAssets.assetCode, 'warehouse'),
        asc(warehouseAssets.assetCode),
      )
      .limit(query.limit);

    return rows.map((row) => ({
      entityType: 'ASSET' as const,
      id: row.id,
      code: row.code,
      modelId: row.modelId,
      modelName: row.modelName,
      categoryName: row.categoryName,
      categoryColor: row.categoryColor,
      thumbPath: row.thumbPath,
      nickname: null,
      serialNumber: row.serialNumber,
      locationLabel: row.locationLabel,
      integrityStatus: null,
      linkedAssetCount: null,
      activeItemCount: null,
      expectedItemCount: null,
      warehouse: warehouseReferenceFromRow(row),
    }));
  }

  const rows = await db
    .select({
      id: warehouseCases.id,
      code: warehouseCases.caseCode,
      nickname: warehouseCases.nickname,
      modelId: warehouseCaseModels.id,
      modelName: warehouseCaseModels.name,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      thumbPath: warehouseCaseModels.thumbPath,
      serialNumber: warehouseCases.serialNumber,
      locationLabel: warehouseCases.locationLabel,
      integrityStatus: warehouseCases.integrityStatus,
      linkedAssetCount: sql<number>`coalesce((select count(*) from "warehouse_assets" "wa" where "wa"."case_id" = "warehouse_cases"."id"), 0)::int`,
      expectedItemCount: sql<number>`coalesce((select sum("wcmi"."expected_quantity") from "warehouse_case_model_items" "wcmi" where "wcmi"."case_model_id" = "warehouse_cases"."case_model_id"), 0)::int`,
      warehouse: warehouses,
      cityName: cities.name,
      stateUf: states.uf,
      stateName: states.name,
    })
    .from(warehouseCases)
    .innerJoin(
      warehouseCaseModels,
      eq(warehouseCaseModels.id, warehouseCases.caseModelId),
    )
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseCaseModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseCases.warehouseId))
    .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
    .leftJoin(states, eq(states.id, warehouses.addressStateId))
    .where(
      and(
        eq(warehouseCases.caseModelId, demand.caseModelId!),
        eq(warehouseCases.status, 'DISPONIVEL'),
        sql`${warehouseCases.integrityStatus} <> 'AVARIADO'`,
        unitId
          ? or(
              eq(warehouseCases.warehouseId, unitId),
              isNull(warehouseCases.warehouseId),
            )
          : undefined,
        pattern
          ? or(
              ilike(warehouseCases.caseCode, pattern),
              warehouseCodeSearchSql(query.q ?? '', warehouseCases.caseCode),
              ilike(warehouseCases.nickname, pattern),
              ilike(warehouseCases.serialNumber, pattern),
              ilike(warehouseCases.locationLabel, pattern),
              ilike(warehouseCaseModels.name, pattern),
              ilike(warehouseCategories.name, pattern),
            )
          : undefined,
        notExists(
          db
            .select({ one: sql`1` })
            .from(logisticsAllocations)
            .where(
              and(
                eq(logisticsAllocations.caseId, warehouseCases.id),
                inArray(logisticsAllocations.status, [
                  ...ACTIVE_ALLOCATION_STATUSES,
                ]),
                overlapCondition(window.departure, window.ret),
              ),
            ),
        ),
        notExists(
          db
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
                overlapCondition(window.departure, window.ret),
              ),
            ),
        ),
      ),
    )
    .orderBy(
      codeExactOrderSql(query.q, warehouseCases.caseCode, 'warehouse'),
      asc(warehouseCases.caseCode),
    )
    .limit(query.limit);

  return rows.map((row) => ({
    entityType: 'CASE' as const,
    id: row.id,
    code: row.code,
    modelId: row.modelId,
    modelName: row.modelName,
    categoryName: row.categoryName,
    categoryColor: row.categoryColor,
    thumbPath: row.thumbPath,
    nickname: row.nickname,
    serialNumber: row.serialNumber,
    locationLabel: row.locationLabel,
    integrityStatus: row.integrityStatus as LogisticsAvailableUnit['integrityStatus'],
    linkedAssetCount: row.linkedAssetCount,
    activeItemCount: null,
    expectedItemCount: row.expectedItemCount,
    warehouse: warehouseReferenceFromRow(row),
  }));
}
