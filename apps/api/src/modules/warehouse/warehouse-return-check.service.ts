import {
  formatEventCode,
  getPersonDisplayName,
  type WarehouseReturnCheckConfirmRequest,
  type WarehouseReturnCheckConfirmResponse,
  type WarehouseReturnCheckEvent,
  type WarehouseReturnCheckEventsQuery,
  type WarehouseReturnCheckEventsResponse,
  type WarehouseReturnCheckHistoryItem,
  type WarehouseReturnCheckHistoryQuery,
  type WarehouseReturnCheckHistoryResponse,
  type WarehouseReturnCheckItem,
  type WarehouseReturnCheckItemsQuery,
  type WarehouseReturnCheckItemsResponse,
  type WarehouseReturnCheckLookupQuery,
  type WarehouseReturnCheckLookupResponse,
  type WarehouseReturnCheckRecord,
} from '@portalone/shared';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  events,
  logisticsAllocations,
  logisticsBulkCheckouts,
  logisticsDemands,
  people,
  users,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouseMaintenanceOrders,
  warehouseReturnChecks,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import {
  eventCodeSearchSql,
  warehouseCodeSearchSql,
} from '../../lib/code-search.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import { broadcastEventLifecycleUpdate } from '../events/event-lifecycle-realtime.service.js';
import {
  addLogisticsActivity,
  addLogisticsHistory,
  lockEventForLogistics,
} from '../logistics/logistics-shared.service.js';
import { applyPhysicalEquipmentListChange } from '../logistics/event-equipment-lists.service.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';
import { normalizeScanCode } from './warehouse-scan.service.js';
import {
  createReturnCheckMaintenanceOrderTx,
  maintenanceOrderToShared,
} from '../maintenance/maintenance.service.js';
import {
  addWarehouseHistory,
  type WarehouseDb,
} from './warehouse-shared.service.js';
import { recalculateCaseIntegrity } from './warehouse-state.service.js';
import {
  assertQuantityModelInUnit,
  consumeEventModelOutstanding,
  getEventModelPendingQuantity,
  loadQuantityPendingEvents,
  lockQuantityModelRow,
  quantityModelToShared,
  resolveQuantityModelByCode,
  resolveQuantityModelById,
  type QuantityModelInfo,
} from './warehouse-quantity.service.js';

type Executor = WarehouseDb;
type AllocationRow = typeof logisticsAllocations.$inferSelect;
type ReturnCheckRow = typeof warehouseReturnChecks.$inferSelect;
type MaintenanceOrderRow = typeof warehouseMaintenanceOrders.$inferSelect;

type PhysicalTarget = {
  targetType: 'CASE' | 'ASSET';
  id: string;
  code: string;
  name: string;
  modelId: string;
  categoryName: string | null;
  categoryColor: string | null;
  photoUrl: string | null;
  caseId: string | null;
  parentCaseCode: string | null;
  currentStatus: string;
  warehouseId: string | null;
};

function assertReturnTargetInWarehouseUnit(
  target: PhysicalTarget,
  unitId?: string,
): void {
  if (!unitId) return;
  if (target.warehouseId && target.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este item pertence a outra unidade de armazém.',
    );
  }
}

type ActiveAllocationCandidate = {
  allocationId: string;
  eventId: string;
  status: string;
  eventNumber: number;
  eventName: string;
  eventStartAt: Date;
};

const ACTIVE_RETURN_ALLOCATION_STATUSES = ['ALOCADO', 'RETIRADO'] as const;

// Itens controlados por quantidade usam um único código/QR Code do modelo e
// são conferidos em lote aqui, com a quantidade retornada (OK ou MAINTENANCE)
// registrada em warehouse_return_checks e o saldo pendente controlado por
// logistics_bulk_checkouts em paralelo às alocações raiz CASE/ASSET.
const ACCENT_FROM =
  'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ';
const ACCENT_TO = 'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn';

function resolvePersonName(
  name: string | null,
  tradeName: string | null,
  legalName: string | null,
  isPf: boolean | null,
  isPj: boolean | null,
): string | null {
  if (name === null && tradeName === null && legalName === null) {
    return null;
  }
  return getPersonDisplayName({
    isPf: isPf ?? false,
    isPj: isPj ?? false,
    name,
    tradeName,
    legalName,
  });
}

function mediaPhotoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const filename = path.split('/').pop();
  if (!filename) return null;
  return `/api/private/warehouse/media/${encodeURIComponent(filename)}`;
}

function normalizeTextForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

function normalizedColumnSql(column: SQL | AnyColumn): SQL {
  return sql`lower(translate(coalesce(${column}, ''), ${ACCENT_FROM}, ${ACCENT_TO}))`;
}

function textSearchCondition(
  term: string,
  columns: Array<SQL | AnyColumn>,
): SQL {
  return or(
    ...columns.map(
      (column) => sql`strpos(${normalizedColumnSql(column)}, ${term}) > 0`,
    ),
  )!;
}

function toReturnCheckRecord(row: ReturnCheckRow): WarehouseReturnCheckRecord {
  return {
    id: row.id,
    eventId: row.eventId,
    allocationId: row.allocationId,
    targetType: row.targetType as WarehouseReturnCheckRecord['targetType'],
    caseId: row.caseId,
    assetId: row.assetId,
    equipmentModelId: row.equipmentModelId,
    quantity: row.quantity,
    itemCode: row.itemCode,
    itemName: row.itemName,
    mode: row.mode as WarehouseReturnCheckRecord['mode'],
    outcome: row.outcome as WarehouseReturnCheckRecord['outcome'],
    notes: row.notes,
    checkedByUserId: row.checkedByUserId,
    checkedByName: row.checkedByName,
    checkedAt: row.checkedAt.toISOString(),
  };
}

function buildCaseName(modelName: string, nickname: string | null): string {
  const trimmedNickname = nickname?.trim();
  return trimmedNickname ? `${modelName} — ${trimmedNickname}` : modelName;
}

function mapCaseTarget(row: {
  caseRow: typeof warehouseCases.$inferSelect;
  model: typeof warehouseCaseModels.$inferSelect;
  categoryName: string | null;
  categoryColor: string | null;
}): PhysicalTarget {
  return {
    targetType: 'CASE',
    id: row.caseRow.id,
    code: row.caseRow.caseCode,
    name: buildCaseName(row.model.name, row.caseRow.nickname),
    modelId: row.caseRow.caseModelId,
    categoryName: row.categoryName ?? null,
    categoryColor: row.categoryColor ?? null,
    photoUrl: mediaPhotoUrl(row.model.imagePath ?? row.model.thumbPath),
    caseId: null,
    parentCaseCode: null,
    currentStatus: row.caseRow.status,
    warehouseId: row.caseRow.warehouseId,
  };
}

function mapAssetTarget(row: {
  asset: typeof warehouseAssets.$inferSelect;
  model: typeof warehouseItemModels.$inferSelect;
  categoryName: string | null;
  categoryColor: string | null;
  parentCaseCode: string | null;
}): PhysicalTarget {
  return {
    targetType: 'ASSET',
    id: row.asset.id,
    code: row.asset.assetCode,
    name: row.model.name,
    modelId: row.asset.itemModelId,
    categoryName: row.categoryName ?? null,
    categoryColor: row.categoryColor ?? null,
    photoUrl: mediaPhotoUrl(row.model.imagePath ?? row.model.thumbPath),
    caseId: row.asset.caseId,
    parentCaseCode: row.parentCaseCode ?? null,
    currentStatus: row.asset.status,
    warehouseId: row.asset.warehouseId,
  };
}

async function resolvePhysicalTarget(
  executor: Executor,
  normalizedCode: string,
): Promise<PhysicalTarget | null> {
  const [assetRow] = await executor
    .select({
      asset: warehouseAssets,
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      parentCaseCode: warehouseCases.caseCode,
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
    .leftJoin(warehouseCases, eq(warehouseCases.id, warehouseAssets.caseId))
    .where(eq(warehouseAssets.assetCode, normalizedCode))
    .limit(1);
  if (assetRow) return mapAssetTarget(assetRow);

  const [caseRow] = await executor
    .select({
      caseRow: warehouseCases,
      model: warehouseCaseModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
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
    .where(eq(warehouseCases.caseCode, normalizedCode))
    .limit(1);
  if (caseRow) return mapCaseTarget(caseRow);
  return null;
}

async function loadPhysicalTargetForAllocation(
  executor: Executor,
  allocation: AllocationRow,
): Promise<PhysicalTarget> {
  if (allocation.entityType === 'CASE') {
    if (!allocation.caseId) {
      throw new HttpError(
        409,
        'RETURN_ALLOCATION_INVALID',
        'A alocação de case não possui um case físico vinculado.',
      );
    }
    const [caseRow] = await executor
      .select({
        caseRow: warehouseCases,
        model: warehouseCaseModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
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
      .where(eq(warehouseCases.id, allocation.caseId))
      .limit(1);
    if (!caseRow) {
      throw new HttpError(
        404,
        'WAREHOUSE_CASE_NOT_FOUND',
        'Case físico não encontrado.',
      );
    }
    return mapCaseTarget(caseRow);
  }

  if (!allocation.assetId) {
    throw new HttpError(
      409,
      'RETURN_ALLOCATION_INVALID',
      'A alocação de equipamento não possui um equipamento físico vinculado.',
    );
  }
  const [assetRow] = await executor
    .select({
      asset: warehouseAssets,
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      parentCaseCode: warehouseCases.caseCode,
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
    .leftJoin(warehouseCases, eq(warehouseCases.id, warehouseAssets.caseId))
    .where(eq(warehouseAssets.id, allocation.assetId))
    .limit(1);
  if (!assetRow) {
    throw new HttpError(
      404,
      'WAREHOUSE_ASSET_NOT_FOUND',
      'Equipamento não encontrado.',
    );
  }
  return mapAssetTarget(assetRow);
}

async function resolveActorName(
  executor: Executor,
  userId: string,
): Promise<string> {
  const [row] = await executor
    .select({
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      isPf: people.isPf,
      isPj: people.isPj,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(eq(users.id, userId))
    .limit(1);
  if (!row) return 'Usuário';
  return (
    resolvePersonName(
      row.name,
      row.tradeName,
      row.legalName,
      row.isPf,
      row.isPj,
    )?.trim() || 'Usuário'
  );
}

async function assertEventExists(
  executor: Executor,
  eventId: string,
): Promise<void> {
  const [row] = await executor
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1);
  if (!row) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }
}

async function loadAllocationByIdForUpdate(
  executor: Executor,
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

async function loadAllocationById(
  executor: Executor,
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

async function listActiveAllocationCandidates(
  executor: Executor,
  target: PhysicalTarget,
  eventId: string | null,
): Promise<ActiveAllocationCandidate[]> {
  const conditions: SQL[] = [
    isNull(logisticsAllocations.parentAllocationId),
    inArray(logisticsAllocations.status, [
      ...ACTIVE_RETURN_ALLOCATION_STATUSES,
    ]),
    target.targetType === 'CASE'
      ? eq(logisticsAllocations.caseId, target.id)
      : eq(logisticsAllocations.assetId, target.id),
    ne(events.status, 'CANCELADO'),
    eventLeadNotLostCondition,
    notExists(
      executor
        .select({ one: sql`1` })
        .from(warehouseReturnChecks)
        .where(eq(warehouseReturnChecks.allocationId, logisticsAllocations.id)),
    ),
  ];
  if (eventId) {
    conditions.push(eq(logisticsAllocations.eventId, eventId));
  }

  const rows = await executor
    .select({
      allocationId: logisticsAllocations.id,
      eventId: logisticsAllocations.eventId,
      status: logisticsAllocations.status,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventStartAt: events.eventStartAt,
    })
    .from(logisticsAllocations)
    .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
    .where(and(...conditions))
    .orderBy(
      desc(logisticsAllocations.createdAt),
      desc(logisticsAllocations.id),
    );
  return rows;
}

async function hasReturnCheckForAllocation(
  executor: Executor,
  allocationId: string,
): Promise<boolean> {
  const [row] = await executor
    .select({ id: warehouseReturnChecks.id })
    .from(warehouseReturnChecks)
    .where(eq(warehouseReturnChecks.allocationId, allocationId))
    .limit(1);
  return Boolean(row);
}

async function hasReturnCheckForTarget(
  executor: Executor,
  target: PhysicalTarget,
): Promise<boolean> {
  const [row] = await executor
    .select({ id: warehouseReturnChecks.id })
    .from(warehouseReturnChecks)
    .where(
      target.targetType === 'CASE'
        ? eq(warehouseReturnChecks.caseId, target.id)
        : eq(warehouseReturnChecks.assetId, target.id),
    )
    .limit(1);
  return Boolean(row);
}

async function assertAssetInsideCaseError(
  target: PhysicalTarget,
): Promise<void> {
  if (target.targetType === 'ASSET' && target.caseId) {
    throw new HttpError(
      400,
      'RETURN_ASSET_INSIDE_CASE',
      `O equipamento ${target.code} pertence ao case ${target.parentCaseCode ?? 'informado'}. Bipe o código do case para conferir o retorno completo.`,
      { caseId: target.caseId, parentCaseCode: target.parentCaseCode },
    );
  }
}

async function throwOtherEventError(
  executor: Executor,
  code: string,
  eventId: string,
): Promise<never> {
  const [row] = await executor
    .select({ eventNumber: events.eventNumber, name: events.name })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  const eventCode = row ? formatEventCode(row.eventNumber) : 'desconhecido';
  const nameSuffix = row?.name?.trim() ? ` (${row.name.trim()})` : '';
  throw new HttpError(
    409,
    'RETURN_ITEM_OTHER_EVENT',
    `O equipamento ${code} pertence ao evento ${eventCode}${nameSuffix}, não ao evento selecionado.`,
    { eventId, eventCode: row ? eventCode : null },
  );
}

async function buildNotPendingMessage(
  executor: Executor,
  target: PhysicalTarget,
): Promise<string> {
  if (await hasReturnCheckForTarget(executor, target)) {
    return `O equipamento ${target.code} já foi conferido no retorno e não está pendente.`;
  }
  if (target.currentStatus === 'MANUTENCAO') {
    return `O equipamento ${target.code} está em manutenção e não possui retorno pendente.`;
  }
  if (target.currentStatus === 'BAIXADO') {
    return `O equipamento ${target.code} está baixado e não possui retorno pendente.`;
  }
  return `O equipamento ${target.code} não está pendente de conferência de retorno.`;
}

function buildReturnCheckItem(
  target: PhysicalTarget,
  candidate: {
    allocationId: string;
    eventId: string;
    eventNumber: number;
    eventName: string;
    eventStartAt: Date;
  },
): WarehouseReturnCheckItem {
  return {
    allocationId: candidate.allocationId,
    targetType: target.targetType,
    caseId: target.targetType === 'CASE' ? target.id : null,
    assetId: target.targetType === 'ASSET' ? target.id : null,
    equipmentModelId: null,
    quantity: 1,
    code: target.code,
    name: target.name,
    categoryName: target.categoryName,
    categoryColor: target.categoryColor,
    photoUrl: target.photoUrl,
    eventId: candidate.eventId,
    eventCode: formatEventCode(candidate.eventNumber),
    eventName: candidate.eventName,
    eventDate: candidate.eventStartAt.toISOString(),
  };
}

function buildQuantityReturnCheckItem(
  model: QuantityModelInfo,
  pendingEvent: {
    eventId: string;
    eventCode: string;
    eventName: string;
    eventDate: string;
    pendingQuantity: number;
  },
): WarehouseReturnCheckItem {
  return {
    allocationId: null,
    targetType: 'MODEL_QUANTITY',
    caseId: null,
    assetId: null,
    equipmentModelId: model.id,
    quantity: pendingEvent.pendingQuantity,
    code: model.code,
    name: model.name,
    categoryName: model.categoryName,
    categoryColor: model.categoryColor,
    photoUrl: model.photoUrl,
    eventId: pendingEvent.eventId,
    eventCode: pendingEvent.eventCode,
    eventName: pendingEvent.eventName,
    eventDate: pendingEvent.eventDate,
  };
}

export async function listWarehouseReturnCheckEvents(
  query: WarehouseReturnCheckEventsQuery,
  unitId?: string,
): Promise<WarehouseReturnCheckEventsResponse> {
  const coordinatorUser = alias(users, 'return_check_coordinator_user');
  const coordinatorPerson = alias(people, 'return_check_coordinator_person');
  const producerUser = alias(users, 'return_check_producer_user');
  const producerPerson = alias(people, 'return_check_producer_person');

  const unitAllocationFilter = unitId
    ? sql`and (case when "la"."asset_id" is not null then exists (select 1 from "warehouse_assets" "wa_u" where "wa_u"."id" = "la"."asset_id" and ("wa_u"."warehouse_id" = ${unitId} or "wa_u"."warehouse_id" is null)) else exists (select 1 from "warehouse_cases" "wc_u" where "wc_u"."id" = "la"."case_id" and ("wc_u"."warehouse_id" = ${unitId} or "wc_u"."warehouse_id" is null)) end)`
    : sql``;
  const unitCheckFilter = unitId
    ? sql`and (("rc"."asset_id" is not null and exists (select 1 from "warehouse_assets" "wa_rc" where "wa_rc"."id" = "rc"."asset_id" and ("wa_rc"."warehouse_id" = ${unitId} or "wa_rc"."warehouse_id" is null))) or ("rc"."case_id" is not null and exists (select 1 from "warehouse_cases" "wc_rc" where "wc_rc"."id" = "rc"."case_id" and ("wc_rc"."warehouse_id" = ${unitId} or "wc_rc"."warehouse_id" is null))) or ("rc"."equipment_model_id" is not null and exists (select 1 from "warehouse_item_models" "wim_rc" where "wim_rc"."id" = "rc"."equipment_model_id" and ("wim_rc"."warehouse_id" = ${unitId} or "wim_rc"."warehouse_id" is null))))`
    : sql``;
  const unitQuantityFilter = unitId
    ? sql`and ("wim"."warehouse_id" = ${unitId} or "wim"."warehouse_id" is null)`
    : sql``;
  const pendingPhysicalCountSql = sql<number>`coalesce((select count(*) from "logistics_allocations" "la" where "la"."event_id" = "events"."id" and "la"."parent_allocation_id" is null and "la"."status" in ('ALOCADO', 'RETIRADO') and ("la"."case_id" is not null or "la"."asset_id" is not null) ${unitAllocationFilter} and not exists (select 1 from "warehouse_return_checks" "rc" where "rc"."allocation_id" = "la"."id")), 0)::int`;
  const pendingQuantityCountSql = sql<number>`coalesce((select count(*) from (select "lbc"."item_model_id" from "logistics_bulk_checkouts" "lbc" inner join "warehouse_item_models" "wim" on "wim"."id" = "lbc"."item_model_id" where "lbc"."event_id" = "events"."id" and "lbc"."checked_out_quantity" > "lbc"."checked_in_quantity" + "lbc"."damaged_or_missing_quantity" ${unitQuantityFilter} group by "lbc"."item_model_id") "q"), 0)::int`;
  const pendingCountSql = sql<number>`(${pendingPhysicalCountSql} + ${pendingQuantityCountSql})`;
  const checkedCountSql = sql<number>`coalesce((select count(*) from "warehouse_return_checks" "rc" where "rc"."event_id" = "events"."id" ${unitCheckFilter}), 0)::int`;
  const lastActivitySql = sql`coalesce((select max("rc"."checked_at") from "warehouse_return_checks" "rc" where "rc"."event_id" = "events"."id" ${unitCheckFilter}), "events"."event_start_at")`;

  const rows = await db
    .select({
      eventId: events.id,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventStartAt: events.eventStartAt,
      coordinatorUserId: events.coordinatorUserId,
      coordinatorName: coordinatorPerson.name,
      coordinatorTradeName: coordinatorPerson.tradeName,
      coordinatorLegalName: coordinatorPerson.legalName,
      coordinatorIsPf: coordinatorPerson.isPf,
      coordinatorIsPj: coordinatorPerson.isPj,
      producerUserId: events.ownerUserId,
      producerName: producerPerson.name,
      producerTradeName: producerPerson.tradeName,
      producerLegalName: producerPerson.legalName,
      producerIsPf: producerPerson.isPf,
      producerIsPj: producerPerson.isPj,
      pendingCount: pendingCountSql,
      checkedCount: checkedCountSql,
    })
    .from(events)
    .leftJoin(
      coordinatorUser,
      eq(coordinatorUser.id, events.coordinatorUserId),
    )
    .leftJoin(
      coordinatorPerson,
      eq(coordinatorPerson.id, coordinatorUser.personId),
    )
    .leftJoin(producerUser, eq(producerUser.id, events.ownerUserId))
    .leftJoin(producerPerson, eq(producerPerson.id, producerUser.personId))
    .where(
      and(
        eventLeadNotLostCondition,
        or(
          sql`(${pendingCountSql}) > 0`,
          sql`(${checkedCountSql}) > 0`,
        ),
      ),
    )
    .orderBy(
      sql`case when (${pendingCountSql}) > 0 then 0 else 1 end`,
      desc(lastActivitySql),
      desc(events.eventNumber),
    )
    .limit(query.limit);

  const [pendingTotalRow] = await db
    .select({
      value: sql<number>`coalesce(count(*), 0)::int`,
    })
    .from(logisticsAllocations)
    .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
    .where(
      and(
        isNull(logisticsAllocations.parentAllocationId),
        inArray(logisticsAllocations.status, [
          ...ACTIVE_RETURN_ALLOCATION_STATUSES,
        ]),
        ne(events.status, 'CANCELADO'),
        eventLeadNotLostCondition,
        or(
          isNotNull(logisticsAllocations.caseId),
          isNotNull(logisticsAllocations.assetId),
        ),
        notExists(
          db
            .select({ one: sql`1` })
            .from(warehouseReturnChecks)
            .where(
              eq(
                warehouseReturnChecks.allocationId,
                logisticsAllocations.id,
              ),
            ),
        ),
        ...(unitId
          ? [
              or(
                exists(
                  db
                    .select({ one: sql`1` })
                    .from(warehouseAssets)
                    .where(
                      and(
                        eq(warehouseAssets.id, logisticsAllocations.assetId),
                        or(
                          eq(warehouseAssets.warehouseId, unitId),
                          isNull(warehouseAssets.warehouseId),
                        ),
                      ),
                    ),
                ),
                exists(
                  db
                    .select({ one: sql`1` })
                    .from(warehouseCases)
                    .where(
                      and(
                        eq(warehouseCases.id, logisticsAllocations.caseId),
                        or(
                          eq(warehouseCases.warehouseId, unitId),
                          isNull(warehouseCases.warehouseId),
                        ),
                      ),
                    ),
                ),
              )!,
            ]
          : []),
      ),
    );

  const quantityPendingRows = await db
    .select({
      eventId: logisticsBulkCheckouts.eventId,
      modelId: logisticsBulkCheckouts.itemModelId,
    })
    .from(logisticsBulkCheckouts)
    .innerJoin(events, eq(events.id, logisticsBulkCheckouts.eventId))
    .innerJoin(
      warehouseItemModels,
      eq(warehouseItemModels.id, logisticsBulkCheckouts.itemModelId),
    )
    .where(
      and(
        ne(events.status, 'CANCELADO'),
        eventLeadNotLostCondition,
        sql`${logisticsBulkCheckouts.checkedOutQuantity} > ${logisticsBulkCheckouts.checkedInQuantity} + ${logisticsBulkCheckouts.damagedOrMissingQuantity}`,
        ...(unitId
          ? [
              or(
                eq(warehouseItemModels.warehouseId, unitId),
                isNull(warehouseItemModels.warehouseId),
              )!,
            ]
          : []),
      ),
    )
    .groupBy(logisticsBulkCheckouts.eventId, logisticsBulkCheckouts.itemModelId);

  const items: WarehouseReturnCheckEvent[] = rows.map((row) => {
    const pendingCount = Number(row.pendingCount);
    const checkedCount = Number(row.checkedCount);
    return {
      eventId: row.eventId,
      eventCode: formatEventCode(row.eventNumber),
      eventName: row.eventName,
      eventDate: row.eventStartAt.toISOString(),
      coordinatorName: row.coordinatorUserId
        ? (resolvePersonName(
            row.coordinatorName,
            row.coordinatorTradeName,
            row.coordinatorLegalName,
            row.coordinatorIsPf,
            row.coordinatorIsPj,
          ) ?? 'Usuário')
        : null,
      producerName: row.producerUserId
        ? resolvePersonName(
            row.producerName,
            row.producerTradeName,
            row.producerLegalName,
            row.producerIsPf,
            row.producerIsPj,
          )
        : null,
      totalOut: pendingCount + checkedCount,
      checkedCount,
      pendingCount,
    };
  });

  return {
    items,
    pendingTotal:
      Number(pendingTotalRow?.value ?? 0) + quantityPendingRows.length,
  };
}

export async function listWarehouseReturnCheckItems(
  query: WarehouseReturnCheckItemsQuery,
  unitId?: string,
): Promise<WarehouseReturnCheckItemsResponse> {
  const search = query.search ? normalizeTextForSearch(query.search) : '';
  const rawSearch = query.search?.trim() ?? '';

  const assetConditions: SQL[] = [
    isNull(logisticsAllocations.parentAllocationId),
    inArray(logisticsAllocations.status, [
      ...ACTIVE_RETURN_ALLOCATION_STATUSES,
    ]),
    isNotNull(logisticsAllocations.assetId),
    ne(events.status, 'CANCELADO'),
    eventLeadNotLostCondition,
    notExists(
      db
        .select({ one: sql`1` })
        .from(warehouseReturnChecks)
        .where(
          eq(warehouseReturnChecks.allocationId, logisticsAllocations.id),
        ),
    ),
  ];
  const caseConditions: SQL[] = [
    isNull(logisticsAllocations.parentAllocationId),
    inArray(logisticsAllocations.status, [
      ...ACTIVE_RETURN_ALLOCATION_STATUSES,
    ]),
    isNotNull(logisticsAllocations.caseId),
    ne(events.status, 'CANCELADO'),
    eventLeadNotLostCondition,
    notExists(
      db
        .select({ one: sql`1` })
        .from(warehouseReturnChecks)
        .where(
          eq(warehouseReturnChecks.allocationId, logisticsAllocations.id),
        ),
    ),
  ];
  const quantityConditions: SQL[] = [
    sql`${logisticsBulkCheckouts.checkedOutQuantity} > ${logisticsBulkCheckouts.checkedInQuantity} + ${logisticsBulkCheckouts.damagedOrMissingQuantity}`,
    ne(events.status, 'CANCELADO'),
    eventLeadNotLostCondition,
  ];
  if (query.mode === 'EVENT') {
    assetConditions.push(eq(logisticsAllocations.eventId, query.eventId!));
    caseConditions.push(eq(logisticsAllocations.eventId, query.eventId!));
    quantityConditions.push(eq(logisticsBulkCheckouts.eventId, query.eventId!));
  }
  if (unitId) {
    const assetUnitCondition = or(
      eq(warehouseAssets.warehouseId, unitId),
      isNull(warehouseAssets.warehouseId),
    )!;
    const caseUnitCondition = or(
      eq(warehouseCases.warehouseId, unitId),
      isNull(warehouseCases.warehouseId),
    )!;
    assetConditions.push(assetUnitCondition);
    caseConditions.push(caseUnitCondition);
    quantityConditions.push(
      or(
        eq(warehouseItemModels.warehouseId, unitId),
        isNull(warehouseItemModels.warehouseId),
      )!,
    );
  }
  if (search) {
    const assetTextCondition = textSearchCondition(search, [
      warehouseAssets.assetCode,
      warehouseItemModels.name,
      warehouseCategories.name,
      events.name,
      events.eventCode,
    ]);
    const assetCodeCondition = or(
      warehouseCodeSearchSql(rawSearch, warehouseAssets.assetCode),
      eventCodeSearchSql(rawSearch, events.eventCode),
    )!;
    assetConditions.push(or(assetTextCondition, assetCodeCondition)!);

    const caseTextCondition = textSearchCondition(search, [
      warehouseCases.caseCode,
      warehouseCases.nickname,
      warehouseCaseModels.name,
      warehouseCategories.name,
      events.name,
      events.eventCode,
    ]);
    const caseCodeCondition = or(
      warehouseCodeSearchSql(rawSearch, warehouseCases.caseCode),
      eventCodeSearchSql(rawSearch, events.eventCode),
    )!;
    caseConditions.push(or(caseTextCondition, caseCodeCondition)!);

    const quantityTextCondition = textSearchCondition(search, [
      warehouseItemModels.bulkCode,
      warehouseItemModels.name,
      warehouseCategories.name,
      events.name,
      events.eventCode,
    ]);
    const quantityCodeCondition = or(
      warehouseCodeSearchSql(rawSearch, warehouseItemModels.bulkCode),
      eventCodeSearchSql(rawSearch, events.eventCode),
    )!;
    quantityConditions.push(
      or(quantityTextCondition, quantityCodeCondition)!,
    );
  }

  const [assetRows, caseRows, quantityRows] = await Promise.all([
    db
      .select({
        allocationId: logisticsAllocations.id,
        asset: warehouseAssets,
        model: warehouseItemModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        eventId: events.id,
        eventNumber: events.eventNumber,
        eventName: events.name,
        eventStartAt: events.eventStartAt,
      })
      .from(logisticsAllocations)
      .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
      .innerJoin(
        warehouseAssets,
        eq(warehouseAssets.id, logisticsAllocations.assetId),
      )
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, warehouseAssets.itemModelId),
      )
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .where(and(...assetConditions))
      .orderBy(
        desc(events.eventStartAt),
        asc(warehouseAssets.assetCode),
      )
      .limit(query.limit),
    db
      .select({
        allocationId: logisticsAllocations.id,
        caseRow: warehouseCases,
        model: warehouseCaseModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        eventId: events.id,
        eventNumber: events.eventNumber,
        eventName: events.name,
        eventStartAt: events.eventStartAt,
      })
      .from(logisticsAllocations)
      .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
      .innerJoin(
        warehouseCases,
        eq(warehouseCases.id, logisticsAllocations.caseId),
      )
      .innerJoin(
        warehouseCaseModels,
        eq(warehouseCaseModels.id, warehouseCases.caseModelId),
      )
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseCaseModels.categoryId),
      )
      .where(and(...caseConditions))
      .orderBy(desc(events.eventStartAt), asc(warehouseCases.caseCode))
      .limit(query.limit),
    db
      .select({
        eventId: events.id,
        eventNumber: events.eventNumber,
        eventName: events.name,
        eventStartAt: events.eventStartAt,
        model: warehouseItemModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        pendingQuantity: sql<number>`coalesce(sum(greatest(${logisticsBulkCheckouts.checkedOutQuantity} - ${logisticsBulkCheckouts.checkedInQuantity} - ${logisticsBulkCheckouts.damagedOrMissingQuantity}, 0)), 0)::int`,
      })
      .from(logisticsBulkCheckouts)
      .innerJoin(events, eq(events.id, logisticsBulkCheckouts.eventId))
      .innerJoin(
        warehouseItemModels,
        eq(warehouseItemModels.id, logisticsBulkCheckouts.itemModelId),
      )
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .where(and(...quantityConditions))
      .groupBy(
        events.id,
        events.eventNumber,
        events.name,
        events.eventStartAt,
        warehouseItemModels.id,
        warehouseCategories.name,
        warehouseCategories.color,
      )
      .orderBy(desc(events.eventStartAt), asc(warehouseItemModels.bulkCode))
      .limit(query.limit),
  ]);

  const items: WarehouseReturnCheckItem[] = [
    ...assetRows.map((row) =>
      buildReturnCheckItem(
        mapAssetTarget({
          asset: row.asset,
          model: row.model,
          categoryName: row.categoryName,
          categoryColor: row.categoryColor,
          parentCaseCode: null,
        }),
        row,
      ),
    ),
    ...caseRows.map((row) =>
      buildReturnCheckItem(
        mapCaseTarget({
          caseRow: row.caseRow,
          model: row.model,
          categoryName: row.categoryName,
          categoryColor: row.categoryColor,
        }),
        row,
      ),
    ),
    ...quantityRows.map((row) =>
      buildQuantityReturnCheckItem(
        {
          id: row.model.id,
          code: row.model.bulkCode ?? '',
          name: row.model.name,
          modelCode: row.model.modelCode,
          categoryId: row.model.categoryId,
          categoryName: row.categoryName,
          categoryColor: row.categoryColor,
          imagePath: row.model.imagePath,
          thumbPath: row.model.thumbPath,
          photoUrl: mediaPhotoUrl(row.model.imagePath ?? row.model.thumbPath),
          stockQuantity: row.model.bulkStockQuantity,
          warehouseId: row.model.warehouseId,
          isActive: row.model.isActive,
        },
        {
          eventId: row.eventId,
          eventCode: formatEventCode(row.eventNumber),
          eventName: row.eventName,
          eventDate: row.eventStartAt.toISOString(),
          pendingQuantity: Number(row.pendingQuantity ?? 0),
        },
      ),
    ),
  ];

  items.sort((left, right) => {
    const byDate = right.eventDate.localeCompare(left.eventDate);
    if (byDate !== 0) return byDate;
    return left.code.localeCompare(right.code, undefined, { numeric: true });
  });

  return { items: items.slice(0, query.limit) };
}

export async function lookupWarehouseReturnCheckItem(
  query: WarehouseReturnCheckLookupQuery,
  unitId?: string,
): Promise<WarehouseReturnCheckLookupResponse> {
  if (query.mode === 'EVENT') {
    await assertEventExists(db, query.eventId!);
  }

  const normalized = normalizeScanCode(query.code);
  if (!normalized) {
    throw new HttpError(
      400,
      'RETURN_CODE_REQUIRED',
      'Informe o código do equipamento ou leia o QR Code.',
    );
  }

  const target = await resolvePhysicalTarget(db, normalized);
  if (!target) {
    const quantityModel = await resolveQuantityModelByCode(db, normalized);
    if (!quantityModel) {
      throw new HttpError(
        404,
        'WAREHOUSE_CODE_NOT_FOUND',
        `Código '${normalized}' não encontrado no Armazém.`,
      );
    }
    await assertQuantityModelInUnit(quantityModel, unitId);
    const pendingEvents = await loadQuantityPendingEvents(db, quantityModel.id);
    if (pendingEvents.length === 0) {
      throw new HttpError(
        400,
        'RETURN_ITEM_NOT_PENDING',
        `O equipamento ${quantityModel.code} (${quantityModel.name}) não está pendente de conferência de retorno.`,
      );
    }

    if (query.mode === 'EVENT') {
      const selected = pendingEvents.find(
        (event) => event.eventId === query.eventId,
      );
      if (!selected) {
        await throwOtherEventError(
          db,
          quantityModel.code,
          pendingEvents[0]!.eventId,
        );
      }
      return {
        item: buildQuantityReturnCheckItem(quantityModel, selected!),
        pendingEvents: [],
        modelQuantity: null,
      };
    }

    const filteredEvents = query.eventId
      ? pendingEvents.filter((event) => event.eventId === query.eventId)
      : pendingEvents;
    if (query.eventId && filteredEvents.length === 0) {
      await throwOtherEventError(
        db,
        quantityModel.code,
        pendingEvents[0]!.eventId,
      );
    }
    if (filteredEvents.length === 1) {
      return {
        item: buildQuantityReturnCheckItem(quantityModel, filteredEvents[0]!),
        pendingEvents: filteredEvents,
        modelQuantity: quantityModelToShared(quantityModel),
      };
    }
    if (filteredEvents.length > 1) {
      return {
        item: null,
        pendingEvents: filteredEvents,
        modelQuantity: quantityModelToShared(quantityModel),
      };
    }
    throw new HttpError(
      400,
      'RETURN_ITEM_NOT_PENDING',
      `O equipamento ${quantityModel.code} (${quantityModel.name}) não está pendente de conferência de retorno.`,
    );
  }

  assertReturnTargetInWarehouseUnit(target, unitId);
  await assertAssetInsideCaseError(target);

  const selectedEventId = query.mode === 'EVENT' ? query.eventId! : null;
  const candidates = await listActiveAllocationCandidates(
    db,
    target,
    selectedEventId,
  );
  const candidate = candidates[0];
  if (!candidate) {
    if (selectedEventId) {
      const other = (
        await listActiveAllocationCandidates(db, target, null)
      )[0];
      if (other) {
        await throwOtherEventError(db, target.code, other.eventId);
      }
    }
    const message = await buildNotPendingMessage(db, target);
    throw new HttpError(
      400,
      'RETURN_ITEM_NOT_PENDING',
      message,
    );
  }

  return {
    item: buildReturnCheckItem(target, candidate),
    pendingEvents: [],
    modelQuantity: null,
  };
}

async function loadDemandModel(
  executor: Executor,
  allocation: AllocationRow,
): Promise<{
  targetType: 'CASE_MODEL' | 'ITEM_MODEL';
  modelId: string;
} | null> {
  const [demand] = await executor
    .select({
      targetType: logisticsDemands.targetType,
      itemModelId: logisticsDemands.itemModelId,
      caseModelId: logisticsDemands.caseModelId,
    })
    .from(logisticsDemands)
    .where(eq(logisticsDemands.id, allocation.demandId))
    .limit(1);
  if (!demand) return null;
  const targetType: 'CASE_MODEL' | 'ITEM_MODEL' =
    demand.targetType === 'CASE_MODEL' ? 'CASE_MODEL' : 'ITEM_MODEL';
  const modelId =
    targetType === 'CASE_MODEL' ? demand.caseModelId : demand.itemModelId;
  if (!modelId) return null;
  return { targetType, modelId };
}

async function confirmQuantityModelReturnInTx(
  tx: Executor,
  params: {
    input: WarehouseReturnCheckConfirmRequest;
    actor: { userId: string };
    actorName: string;
    unitId?: string;
    model: QuantityModelInfo;
    now: Date;
  },
): Promise<{
  check: WarehouseReturnCheckRecord;
  maintenanceOrder: ReturnType<typeof maintenanceOrderToShared> | null;
  eventId: string;
}> {
  const { input, actor, actorName, unitId, model, now } = params;
  await assertQuantityModelInUnit(model, unitId);

  const pendingEvents = await loadQuantityPendingEvents(tx, model.id);
  if (pendingEvents.length === 0) {
    throw new HttpError(
      409,
      'RETURN_ITEM_NOT_PENDING',
      `O equipamento ${model.code} (${model.name}) não está pendente de conferência de retorno.`,
    );
  }

  let selectedEventId: string | null = null;
  const pickedEventId = input.eventId ?? null;
  if (pickedEventId) {
    const found = pendingEvents.find((event) => event.eventId === pickedEventId);
    if (!found) {
      await throwOtherEventError(tx, model.code, pendingEvents[0]!.eventId);
    }
    selectedEventId = found!.eventId;
  } else if (input.mode === 'EVENT') {
    throw new HttpError(
      409,
      'RETURN_ITEM_NOT_PENDING',
      `Selecione o evento para conferir o retorno de ${model.code} (${model.name}).`,
    );
  } else if (pendingEvents.length === 1) {
    selectedEventId = pendingEvents[0]!.eventId;
  } else {
    throw new HttpError(
      409,
      'RETURN_EVENT_REQUIRED',
      `O equipamento ${model.code} (${model.name}) possui retornos pendentes em mais de um evento. Selecione o evento para confirmar.`,
      { pendingEvents },
    );
  }

  await assertEventExists(tx, selectedEventId);
  await lockEventForLogistics(tx, selectedEventId, { requireMutable: false });
  await lockQuantityModelRow(tx, model.id);

  const freshPendingEvents = await loadQuantityPendingEvents(tx, model.id);
  const selectedPending = freshPendingEvents.find(
    (event) => event.eventId === selectedEventId,
  );
  if (!selectedPending) {
    if (freshPendingEvents[0]) {
      await throwOtherEventError(tx, model.code, freshPendingEvents[0].eventId);
    }
    throw new HttpError(
      409,
      'RETURN_ITEM_NOT_PENDING',
      `O equipamento ${model.code} (${model.name}) não está pendente de conferência de retorno.`,
    );
  }

  if (input.quantity === undefined) {
    throw new HttpError(
      400,
      'RETURN_QUANTITY_REQUIRED',
      'Informe a quantidade devolvida para este equipamento controlado por quantidade.',
    );
  }
  const quantity = input.quantity;
  const pendingQuantity = await getEventModelPendingQuantity(
    tx,
    selectedEventId,
    model.id,
  );
  if (quantity > pendingQuantity) {
    throw new HttpError(
      409,
      'RETURN_QUANTITY_EXCEEDS_PENDING',
      `A quantidade informada (${quantity}) excede a quantidade pendente de retorno neste evento (${pendingQuantity} un.).`,
      { pendingQuantity },
    );
  }

  await consumeEventModelOutstanding(tx, {
    eventId: selectedEventId,
    modelId: model.id,
    quantity,
    actorUserId: actor.userId,
    now,
    errorCode: 'RETURN_QUANTITY_EXCEEDS_PENDING',
    errorMessage: `A quantidade informada (${quantity}) excede a quantidade pendente de retorno neste evento (${pendingQuantity} un.).`,
  });

  const outcomeNotes = input.notes ?? null;

  await addLogisticsActivity(tx, {
    eventId: selectedEventId,
    title:
      input.outcome === 'OK'
        ? 'Conferência de retorno em conformidade'
        : 'Retorno enviado para manutenção',
    body: `${model.code} (${model.name}) — ${quantity} un. conferida(s) ${
      input.outcome === 'OK'
        ? 'em conformidade.'
        : 'e enviada(s) para manutenção.'
    }${outcomeNotes ? ` Observação: ${outcomeNotes}` : ''}`,
    actorUserId: actor.userId,
  });

  await applyPhysicalEquipmentListChange(tx, {
    eventId: selectedEventId,
    targetType: 'ITEM_MODEL',
    modelId: model.id,
    operation: 'RETURN',
    quantity,
    actorUserId: actor.userId,
    now,
  });

  const [checkRow] = await tx
    .insert(warehouseReturnChecks)
    .values({
      eventId: selectedEventId,
      allocationId: null,
      targetType: 'MODEL_QUANTITY',
      caseId: null,
      assetId: null,
      equipmentModelId: model.id,
      quantity,
      itemCode: model.code,
      itemName: model.name,
      mode: input.mode,
      outcome: input.outcome,
      notes: outcomeNotes,
      checkedByUserId: actor.userId,
      checkedByName: actorName,
      checkedAt: now,
    })
    .returning();
  if (!checkRow) {
    throw new Error('Não foi possível registrar a conferência de retorno.');
  }

  let maintenanceRow: MaintenanceOrderRow | null = null;
  if (input.outcome === 'MAINTENANCE') {
    maintenanceRow = await createReturnCheckMaintenanceOrderTx(tx, {
      targetType: 'MODEL_QUANTITY',
      caseId: null,
      assetId: null,
      equipmentModelId: model.id,
      quantity,
      itemCode: model.code,
      itemName: model.name,
      sourceEventId: selectedEventId,
      returnCheckId: checkRow.id,
      reportedNotes: outcomeNotes,
      reportedByUserId: actor.userId,
      reportedByName: actorName,
      warehouseId: model.warehouseId,
      now,
    });
  }

  return {
    check: toReturnCheckRecord(checkRow),
    maintenanceOrder: maintenanceRow
      ? maintenanceOrderToShared(maintenanceRow)
      : null,
    eventId: selectedEventId,
  };
}

export async function confirmWarehouseReturnCheck(
  input: WarehouseReturnCheckConfirmRequest,
  actor: { userId: string },
  unitId?: string,
): Promise<WarehouseReturnCheckConfirmResponse> {
  try {
    const result = await db.transaction(async (tx) => {
      const now = new Date();
      const actorName = await resolveActorName(tx, actor.userId);

      if (input.mode === 'EVENT') {
        await assertEventExists(tx, input.eventId!);
      }

      if (!input.allocationId) {
        let quantityModel: QuantityModelInfo | null = null;
        if (input.equipmentModelId) {
          quantityModel = await resolveQuantityModelById(
            tx,
            input.equipmentModelId,
            false,
          );
        } else if (input.code) {
          quantityModel = await resolveQuantityModelByCode(tx, input.code, false);
        }
        if (quantityModel) {
          return await confirmQuantityModelReturnInTx(tx, {
            input,
            actor,
            actorName,
            unitId,
            model: quantityModel,
            now,
          });
        }
      }

      let allocation: AllocationRow | null = null;
      let target: PhysicalTarget | null = null;

      if (input.allocationId) {
        const initialAllocation = await loadAllocationById(
          tx,
          input.allocationId,
        );
        await lockEventForLogistics(tx, initialAllocation.eventId, {
          requireMutable: false,
        });
        allocation = await loadAllocationByIdForUpdate(
          tx,
          input.allocationId,
        );

        if (allocation.parentAllocationId) {
          throw new HttpError(
            409,
            'RETURN_ONLY_ROOT_ALLOCATION',
            'Somente a alocação principal do item pode ser conferida no retorno.',
          );
        }

        target = await loadPhysicalTargetForAllocation(tx, allocation);
        assertReturnTargetInWarehouseUnit(target, unitId);
        if (input.code) {
          const normalizedCode = normalizeScanCode(input.code);
          const codeTarget = await resolvePhysicalTarget(tx, normalizedCode);
          if (!codeTarget) {
            throw new HttpError(
              404,
              'WAREHOUSE_CODE_NOT_FOUND',
              `Código '${normalizedCode}' não encontrado no Armazém.`,
            );
          }
          if (
            codeTarget.targetType !== target.targetType ||
            codeTarget.id !== target.id
          ) {
            throw new HttpError(
              409,
              'RETURN_CODE_MISMATCH',
              `O código ${normalizedCode} não corresponde ao item da alocação informada.`,
            );
          }
        }
      } else {
        const rawCode = input.code;
        if (!rawCode) {
          throw new HttpError(
            400,
            'RETURN_CODE_REQUIRED',
            'Informe o código do equipamento ou leia o QR Code.',
          );
        }
        const normalizedCode = normalizeScanCode(rawCode);
        target = await resolvePhysicalTarget(tx, normalizedCode);
        if (!target) {
          throw new HttpError(
            404,
            'WAREHOUSE_CODE_NOT_FOUND',
            `Código '${normalizedCode}' não encontrado no Armazém.`,
          );
        }
        assertReturnTargetInWarehouseUnit(target, unitId);
        await assertAssetInsideCaseError(target);

        const selectedEventId =
          input.mode === 'EVENT' ? input.eventId! : null;
        const candidates = await listActiveAllocationCandidates(
          tx,
          target,
          selectedEventId,
        );
        const candidate = candidates[0];
        if (!candidate) {
          if (selectedEventId) {
            const other = (
              await listActiveAllocationCandidates(tx, target, null)
            )[0];
            if (other) {
              await throwOtherEventError(tx, target.code, other.eventId);
            }
          }
          if (await hasReturnCheckForTarget(tx, target)) {
            throw new HttpError(
              409,
              'RETURN_ALREADY_CHECKED',
              `O equipamento ${target.code} já foi conferido no retorno.`,
            );
          }
          throw new HttpError(
            409,
            'RETURN_ITEM_NOT_PENDING',
            await buildNotPendingMessage(tx, target),
          );
        }

        await lockEventForLogistics(tx, candidate.eventId, {
          requireMutable: false,
        });
        allocation = await loadAllocationByIdForUpdate(
          tx,
          candidate.allocationId,
        );
      }

      if (!allocation) {
        throw new HttpError(
          404,
          'LOGISTICS_ALLOCATION_NOT_FOUND',
          'Alocação de logística não encontrada.',
        );
      }
      if (!target) {
        target = await loadPhysicalTargetForAllocation(tx, allocation);
      }

      if (allocation.parentAllocationId) {
        throw new HttpError(
          409,
          'RETURN_ONLY_ROOT_ALLOCATION',
          'Somente a alocação principal do item pode ser conferida no retorno.',
        );
      }

      const isActive = (
        ACTIVE_RETURN_ALLOCATION_STATUSES as readonly string[]
      ).includes(allocation.status);
      if (!isActive) {
        if (await hasReturnCheckForAllocation(tx, allocation.id)) {
          throw new HttpError(
            409,
            'RETURN_ALREADY_CHECKED',
            `O equipamento ${target.code} já foi conferido no retorno.`,
          );
        }
        throw new HttpError(
          409,
          'RETURN_ITEM_NOT_PENDING',
          await buildNotPendingMessage(tx, target),
        );
      }
      if (await hasReturnCheckForAllocation(tx, allocation.id)) {
        throw new HttpError(
          409,
          'RETURN_ALREADY_CHECKED',
          `O equipamento ${target.code} já foi conferido no retorno.`,
        );
      }

      if (input.mode === 'EVENT' && allocation.eventId !== input.eventId) {
        await throwOtherEventError(tx, target.code, allocation.eventId);
      }

      const nowIsoForSql = now.toISOString();
      const outcomeNotes = input.notes ?? null;
      const historyNotes =
        input.outcome === 'OK'
          ? 'Retorno conferido em conformidade no Armazém.'
          : outcomeNotes
            ? `Retorno conferido e enviado para manutenção: ${outcomeNotes}`
            : 'Retorno conferido e enviado para manutenção.';

      if (target.targetType === 'CASE') {
        if (!allocation.caseId) {
          throw new HttpError(
            409,
            'RETURN_ALLOCATION_INVALID',
            'A alocação de case não possui um case físico vinculado.',
          );
        }
        const [caseRow] = await tx
          .select()
          .from(warehouseCases)
          .where(eq(warehouseCases.id, allocation.caseId))
          .limit(1)
          .for('update');
        if (!caseRow) {
          throw new HttpError(
            404,
            'WAREHOUSE_CASE_NOT_FOUND',
            'Case físico não encontrado.',
          );
        }

        const children = await tx
          .select()
          .from(logisticsAllocations)
          .where(
            eq(logisticsAllocations.parentAllocationId, allocation.id),
          )
          .for('update');
        const activeChildren = children.filter((child) =>
          (
            ACTIVE_RETURN_ALLOCATION_STATUSES as readonly string[]
          ).includes(child.status),
        );
        const activeAllocationIds = [
          allocation.id,
          ...activeChildren.map((child) => child.id),
        ];
        await tx
          .update(logisticsAllocations)
          .set({
            status: 'DEVOLVIDO',
            checkedOutAt: sql`coalesce(${logisticsAllocations.checkedOutAt}, ${nowIsoForSql}::timestamptz)`,
            checkedInAt: now,
            checkedInBy: actor.userId,
            updatedAt: now,
          })
          .where(inArray(logisticsAllocations.id, activeAllocationIds));

        const nextStatus =
          input.outcome === 'OK' ? 'DISPONIVEL' : 'MANUTENCAO';
        if (caseRow.status !== nextStatus) {
          await tx
            .update(warehouseCases)
            .set({ status: nextStatus, updatedAt: now })
            .where(eq(warehouseCases.id, caseRow.id));
          await addWarehouseHistory(tx, {
            entityType: 'CASE',
            caseId: caseRow.id,
            action: 'STATUS_CHANGED',
            fromStatus: caseRow.status,
            toStatus: nextStatus,
            relatedEventId: allocation.eventId,
            notes:
              input.outcome === 'OK'
                ? 'Status atualizado pela conferência de retorno.'
                : outcomeNotes
                  ? `Enviado para manutenção na conferência de retorno: ${outcomeNotes}`
                  : 'Enviado para manutenção na conferência de retorno.',
            actorUserId: actor.userId,
          });
        }

        await addLogisticsHistory(tx, {
          eventId: allocation.eventId,
          entityType: 'CASE',
          caseId: caseRow.id,
          action: 'CHECKED_IN',
          fromStatus: allocation.status,
          toStatus: 'DEVOLVIDO',
          notes: historyNotes,
          actorUserId: actor.userId,
        });
        for (const child of activeChildren) {
          await addLogisticsHistory(tx, {
            eventId: allocation.eventId,
            entityType: 'ASSET',
            assetId: child.assetId,
            action: 'CHECKED_IN',
            fromStatus: child.status,
            toStatus: 'DEVOLVIDO',
            relatedCaseId: caseRow.id,
            notes:
              'Equipamento devolvido junto com o case na conferência de retorno.',
            actorUserId: actor.userId,
          });
        }

        await recalculateCaseIntegrity(tx, caseRow.id);
      } else {
        if (!allocation.assetId) {
          throw new HttpError(
            409,
            'RETURN_ALLOCATION_INVALID',
            'A alocação de equipamento não possui um equipamento físico vinculado.',
          );
        }
        const [assetRow] = await tx
          .select()
          .from(warehouseAssets)
          .where(eq(warehouseAssets.id, allocation.assetId))
          .limit(1)
          .for('update');
        if (!assetRow) {
          throw new HttpError(
            404,
            'WAREHOUSE_ASSET_NOT_FOUND',
            'Equipamento não encontrado.',
          );
        }

        await tx
          .update(logisticsAllocations)
          .set({
            status: 'DEVOLVIDO',
            checkedOutAt: sql`coalesce(${logisticsAllocations.checkedOutAt}, ${nowIsoForSql}::timestamptz)`,
            checkedInAt: now,
            checkedInBy: actor.userId,
            updatedAt: now,
          })
          .where(eq(logisticsAllocations.id, allocation.id));

        const nextStatus =
          input.outcome === 'OK' ? 'DISPONIVEL' : 'MANUTENCAO';
        if (assetRow.status !== nextStatus) {
          await tx
            .update(warehouseAssets)
            .set({ status: nextStatus, updatedAt: now })
            .where(eq(warehouseAssets.id, assetRow.id));
          await addWarehouseHistory(tx, {
            entityType: 'ASSET',
            assetId: assetRow.id,
            action: 'STATUS_CHANGED',
            fromStatus: assetRow.status,
            toStatus: nextStatus,
            relatedCaseId: assetRow.caseId,
            relatedEventId: allocation.eventId,
            notes:
              input.outcome === 'OK'
                ? 'Status atualizado pela conferência de retorno.'
                : outcomeNotes
                  ? `Enviado para manutenção na conferência de retorno: ${outcomeNotes}`
                  : 'Enviado para manutenção na conferência de retorno.',
            actorUserId: actor.userId,
          });
        }

        await addLogisticsHistory(tx, {
          eventId: allocation.eventId,
          entityType: 'ASSET',
          assetId: assetRow.id,
          action: 'CHECKED_IN',
          fromStatus: allocation.status,
          toStatus: 'DEVOLVIDO',
          notes: historyNotes,
          actorUserId: actor.userId,
        });

        if (assetRow.caseId) {
          await recalculateCaseIntegrity(tx, assetRow.caseId);
        }
      }

      await addLogisticsActivity(tx, {
        eventId: allocation.eventId,
        title:
          input.outcome === 'OK'
            ? 'Conferência de retorno em conformidade'
            : 'Retorno enviado para manutenção',
        body: `${target.code} (${target.name}) — retorno conferido ${
          input.outcome === 'OK'
            ? 'em conformidade.'
            : 'e enviado para manutenção.'
        }${outcomeNotes ? ` Observação: ${outcomeNotes}` : ''}`,
        actorUserId: actor.userId,
      });

      const demandModel = await loadDemandModel(tx, allocation);
      if (demandModel) {
        await applyPhysicalEquipmentListChange(tx, {
          eventId: allocation.eventId,
          targetType: demandModel.targetType,
          modelId: demandModel.modelId,
          operation: 'RETURN',
          quantity: 1,
          actorUserId: actor.userId,
          now,
        });
      }

      const [checkRow] = await tx
        .insert(warehouseReturnChecks)
        .values({
          eventId: allocation.eventId,
          allocationId: allocation.id,
          targetType: target.targetType,
          caseId:
            target.targetType === 'CASE' ? allocation.caseId : null,
          assetId:
            target.targetType === 'ASSET' ? allocation.assetId : null,
          itemCode: target.code,
          itemName: target.name,
          mode: input.mode,
          outcome: input.outcome,
          notes: outcomeNotes,
          checkedByUserId: actor.userId,
          checkedByName: actorName,
          checkedAt: now,
        })
        .returning();
      if (!checkRow) {
        throw new Error('Não foi possível registrar a conferência de retorno.');
      }

      let maintenanceRow: MaintenanceOrderRow | null = null;
      if (input.outcome === 'MAINTENANCE') {
        maintenanceRow = await createReturnCheckMaintenanceOrderTx(tx, {
          targetType: target.targetType,
          caseId: target.targetType === 'CASE' ? allocation.caseId : null,
          assetId: target.targetType === 'ASSET' ? allocation.assetId : null,
          itemCode: target.code,
          itemName: target.name,
          sourceEventId: allocation.eventId,
          returnCheckId: checkRow.id,
          reportedNotes: outcomeNotes ?? null,
          reportedByUserId: actor.userId,
          reportedByName: actorName,
          warehouseId: target.warehouseId,
          now,
        });
      }

      return {
        check: toReturnCheckRecord(checkRow),
        maintenanceOrder: maintenanceRow
          ? maintenanceOrderToShared(maintenanceRow)
          : null,
        eventId: allocation.eventId,
      };
    });

    const domains = [
      'warehouse',
      'warehouse_inventory',
      'logistics_events',
      'events',
      'equipment_lists',
      'coordinator',
      'maintenance',
    ] as const;
    for (const domain of domains) {
      publishRealtime({
        domain,
        action: 'return_check.confirmed',
        entityId: result.check.id,
        eventId: result.eventId,
        actorUserId: actor.userId,
      });
    }
    broadcastEventLifecycleUpdate({
      action: 'return_check.confirmed',
      entityId: result.check.id,
      eventId: result.eventId,
      actorUserId: actor.userId,
    });

    return {
      success: true,
      check: result.check,
      maintenanceOrder: result.maintenanceOrder,
    };
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'RETURN_ALREADY_CHECKED',
        'Este equipamento já foi conferido no retorno.',
      );
    }
    throw error;
  }
}

export async function listWarehouseReturnCheckHistory(
  query: WarehouseReturnCheckHistoryQuery,
): Promise<WarehouseReturnCheckHistoryResponse> {
  const conditions: SQL[] = [eventLeadNotLostCondition];
  if (query.eventId) {
    conditions.push(eq(warehouseReturnChecks.eventId, query.eventId));
  }
  if (query.outcome !== 'ALL') {
    conditions.push(eq(warehouseReturnChecks.outcome, query.outcome));
  }
  const rawSearch = query.search?.trim() ?? '';
  const search = rawSearch ? normalizeTextForSearch(rawSearch) : '';
  if (search) {
    const textCondition = textSearchCondition(search, [
      warehouseReturnChecks.itemCode,
      warehouseReturnChecks.itemName,
      events.name,
      events.eventCode,
      warehouseReturnChecks.checkedByName,
      warehouseReturnChecks.notes,
    ]);
    const codeCondition = or(
      warehouseCodeSearchSql(rawSearch, warehouseReturnChecks.itemCode),
      eventCodeSearchSql(rawSearch, events.eventCode),
    )!;
    conditions.push(or(textCondition, codeCondition)!);
  }

  const rows = await db
    .select({
      check: warehouseReturnChecks,
      eventNumber: events.eventNumber,
      eventName: events.name,
      eventStartAt: events.eventStartAt,
    })
    .from(warehouseReturnChecks)
    .innerJoin(events, eq(events.id, warehouseReturnChecks.eventId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      desc(warehouseReturnChecks.checkedAt),
      desc(warehouseReturnChecks.id),
    )
    .limit(query.limit);

  const items: WarehouseReturnCheckHistoryItem[] = rows.map((row) => ({
    ...toReturnCheckRecord(row.check),
    eventCode: formatEventCode(row.eventNumber),
    eventName: row.eventName,
    eventDate: row.eventStartAt.toISOString(),
  }));

  return { items };
}
