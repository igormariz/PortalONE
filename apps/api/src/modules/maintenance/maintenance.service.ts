import {
  formatEventCode,
  formatMaintenanceOrderCode,
  getPersonDisplayName,
  normalizeMaintenanceOrderCode,
  type MaintenanceCandidate,
  type MaintenanceCostCategory,
  type MaintenanceOrderCost,
  type MaintenanceOrderCreateRequest,
  type MaintenanceOrderDetail,
  type MaintenanceOrderListItem,
  type MaintenanceOrderListQuery,
  type MaintenanceOrderLog,
  type MaintenanceOrderUpdateRequest,
  type MaintenanceOrdersResponse,
  type MaintenanceOptionsResponse,
  type MaintenanceOrderStatus,
  type MaintenancePersonSummary,
  type MaintenanceResolveRequest,
  type MaintenanceDiscardRequest,
  type MaintenanceCostCreateRequest,
  type MaintenanceCostUpdateRequest,
  type MaintenanceKpi,
  type MaintenanceSourceEventSummary,
  type MaintenanceUnitSummary,
  type MaintenanceCostCenterSummary,
  type WarehouseMaintenanceOrder as SharedWarehouseMaintenanceOrder,
} from '@portalone/shared';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  cities,
  events,
  logisticsAllocations,
  people,
  states,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouseMaintenanceCosts,
  warehouseMaintenanceLogs,
  warehouseMaintenanceOrders,
  warehouses,
  type WarehouseMaintenanceOrder as MaintenanceOrderRow,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  eventCodeSearchSql,
  warehouseCodeSearchSql,
} from '../../lib/code-search.js';
import { publishRealtime } from '../realtime/realtime.broker.js';
import { normalizeScanCode } from '../warehouse/warehouse-scan.service.js';
import {
  addWarehouseHistory,
  type WarehouseDb,
} from '../warehouse/warehouse-shared.service.js';
import { recalculateCaseIntegrity } from '../warehouse/warehouse-state.service.js';
import {
  loadQuantityAvailability,
  loadQuantityAvailabilityForModel,
  resolveQuantityModelByName,
} from '../warehouse/warehouse-quantity.service.js';

type MaintenanceDb = WarehouseDb;
type MaintenanceActor = { userId: string; name: string };

const ACTIVE_MAINTENANCE_STATUSES: MaintenanceOrderStatus[] = [
  'OPEN',
  'IN_PROGRESS',
];
const CLOSED_MAINTENANCE_STATUSES: MaintenanceOrderStatus[] = [
  'RESOLVED',
  'DISCARDED',
];
const ACCENT_FROM =
  'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ';
const ACCENT_TO =
  'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC';
const COST_CATEGORY_LABELS: Record<MaintenanceCostCategory, string> = {
  PECA: 'Peça',
  MAO_DE_OBRA: 'Mão de obra',
  FRETE: 'Frete',
  DIAGNOSTICO: 'Diagnóstico',
  OUTRO: 'Outro',
};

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

function formatCurrencyBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function toIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function parseOptionalTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00Z`);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

type PersonColumns = {
  id: string | null;
  isPf: boolean | null;
  isPj: boolean | null;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
  cpf: string | null;
  cnpj: string | null;
  email: string | null;
  phones: Array<{ number: string; label?: string }> | null;
};

function toPersonSummary(
  row: PersonColumns | null | undefined,
): MaintenancePersonSummary | null {
  if (!row?.id) return null;
  if (!row.isPf && !row.isPj) return null;
  return {
    id: row.id,
    displayName: getPersonDisplayName({
      isPf: row.isPf ?? false,
      isPj: row.isPj ?? false,
      name: row.name,
      tradeName: row.tradeName,
      legalName: row.legalName,
    }),
    isPf: Boolean(row.isPf),
    isPj: Boolean(row.isPj),
    cpf: row.cpf,
    cnpj: row.cnpj,
    email: row.email,
    phone: row.phones?.[0]?.number?.trim() || null,
  };
}

function toUnitSummary(
  id: string | null,
  name: string | null,
  city: string | null,
  state: string | null,
): MaintenanceUnitSummary | null {
  if (!id || !name) return null;
  return { id, name, city, state };
}

function toCostCenterSummary(
  id: string | null,
  name: string | null,
  code: string | null,
): MaintenanceCostCenterSummary | null {
  if (!id || !name) return null;
  return { id, name, costCenterCode: code };
}

function toSourceEventSummary(
  id: string | null,
  eventNumber: number | null,
  name: string | null,
): MaintenanceSourceEventSummary | null {
  if (!id || eventNumber === null || eventNumber === undefined) return null;
  return {
    id,
    eventCode: formatEventCode(eventNumber),
    name: name ?? 'Evento',
  };
}

function toMaintenanceOrder(
  row: MaintenanceOrderRow,
): SharedWarehouseMaintenanceOrder {
  return {
    id: row.id,
    targetType:
      row.targetType as SharedWarehouseMaintenanceOrder['targetType'],
    caseId: row.caseId,
    assetId: row.assetId,
    equipmentModelId: row.equipmentModelId,
    quantity: row.quantity,
    itemCode: row.itemCode,
    itemName: row.itemName,
    orderNumber: row.orderNumber,
    orderCode: row.orderCode,
    origin: row.origin as SharedWarehouseMaintenanceOrder['origin'],
    maintenanceType:
      row.maintenanceType as SharedWarehouseMaintenanceOrder['maintenanceType'],
    unitId: row.unitId,
    externalProviderPersonId: row.externalProviderPersonId,
    costCenterUnitId: row.costCenterUnitId,
    assignedTechnicianName: row.assignedTechnicianName,
    sentToExternalAt: toIso(row.sentToExternalAt),
    expectedReturnDate: row.expectedReturnDate,
    returnedFromExternalAt: toIso(row.returnedFromExternalAt),
    diagnosisNotes: row.diagnosisNotes,
    totalCostCents: row.totalCostCents,
    sourceEventId: row.sourceEventId,
    returnCheckId: row.returnCheckId,
    status: row.status as SharedWarehouseMaintenanceOrder['status'],
    reportedNotes: row.reportedNotes,
    reportedByUserId: row.reportedByUserId,
    reportedByName: row.reportedByName,
    reportedAt: row.reportedAt.toISOString(),
    resolvedByUserId: row.resolvedByUserId,
    resolvedByName: row.resolvedByName,
    resolvedAt: toIso(row.resolvedAt),
    resolutionNotes: row.resolutionNotes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Item helpers
// ---------------------------------------------------------------------------

type TargetRow = {
  targetType: 'CASE' | 'ASSET' | 'MODEL_QUANTITY';
  id: string;
  code: string;
  name: string;
  modelId: string;
  categoryName: string | null;
  categoryColor: string | null;
  photoPath: string | null;
  status: string;
  warehouseId: string | null;
  unitName: string | null;
  unitCity: string | null;
  unitState: string | null;
  parentCaseId: string | null;
  availableStockQuantity: number | null;
  stockQuantity: number | null;
};

function buildCaseName(modelName: string, nickname: string | null): string {
  const trimmed = nickname?.trim();
  return trimmed ? `${modelName} - ${trimmed}` : modelName;
}

async function lockTargetRow(
  executor: MaintenanceDb,
  targetType: 'CASE' | 'ASSET' | 'MODEL_QUANTITY',
  targetId: string,
): Promise<boolean> {
  const [locked] =
    targetType === 'CASE'
      ? await executor
          .select({ id: warehouseCases.id })
          .from(warehouseCases)
          .where(eq(warehouseCases.id, targetId))
          .limit(1)
          .for('update')
      : targetType === 'MODEL_QUANTITY'
        ? await executor
            .select({ id: warehouseItemModels.id })
            .from(warehouseItemModels)
            .where(eq(warehouseItemModels.id, targetId))
            .limit(1)
            .for('update')
        : await executor
            .select({ id: warehouseAssets.id })
            .from(warehouseAssets)
            .where(eq(warehouseAssets.id, targetId))
            .limit(1)
            .for('update');
  return Boolean(locked);
}

async function loadTargetById(
  executor: MaintenanceDb,
  targetType: 'CASE' | 'ASSET' | 'MODEL_QUANTITY',
  targetId: string,
  lock = false,
): Promise<TargetRow | null> {
  if (lock) {
    const locked = await lockTargetRow(executor, targetType, targetId);
    if (!locked) return null;
  }
  if (targetType === 'MODEL_QUANTITY') {
    const [row] = await executor
      .select({
        model: warehouseItemModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        unitName: warehouses.name,
        cityName: cities.name,
        stateUf: states.uf,
      })
      .from(warehouseItemModels)
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .leftJoin(warehouses, eq(warehouses.id, warehouseItemModels.warehouseId))
      .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
      .leftJoin(states, eq(states.id, warehouses.addressStateId))
      .where(eq(warehouseItemModels.id, targetId))
      .limit(1);
    if (!row) return null;
    const availability = await loadQuantityAvailabilityForModel(
      executor,
      row.model.id,
    );
    return {
      targetType: 'MODEL_QUANTITY',
      id: row.model.id,
      code: row.model.bulkCode ?? '\u2014',
      name: row.model.name,
      modelId: row.model.id,
      categoryName: row.categoryName ?? null,
      categoryColor: row.categoryColor ?? null,
      photoPath: row.model.imagePath ?? row.model.thumbPath ?? null,
      status: row.model.isActive ? 'DISPONIVEL' : 'ARQUIVADO',
      warehouseId: row.model.warehouseId,
      unitName: row.unitName,
      unitCity: row.cityName,
      unitState: row.stateUf,
      parentCaseId: null,
      availableStockQuantity: availability.availableStockQuantity,
      stockQuantity: availability.stockQuantity,
    };
  }
  if (targetType === 'CASE') {
    const [row] = await executor
      .select({
        caseRow: warehouseCases,
        model: warehouseCaseModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        unitName: warehouses.name,
        cityName: cities.name,
        stateUf: states.uf,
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
      .where(eq(warehouseCases.id, targetId))
      .limit(1);
    if (!row) return null;
    return {
      targetType: 'CASE',
      id: row.caseRow.id,
      code: row.caseRow.caseCode,
      name: buildCaseName(row.model.name, row.caseRow.nickname),
      modelId: row.caseRow.caseModelId,
      categoryName: row.categoryName ?? null,
      categoryColor: row.categoryColor ?? null,
      photoPath: row.model.imagePath ?? row.model.thumbPath ?? null,
      status: row.caseRow.status,
      warehouseId: row.caseRow.warehouseId,
      unitName: row.unitName,
      unitCity: row.cityName,
      unitState: row.stateUf,
      parentCaseId: null,
      availableStockQuantity: null,
      stockQuantity: null,
    };
  }

  const [row] = await executor
    .select({
      asset: warehouseAssets,
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      unitName: warehouses.name,
      cityName: cities.name,
      stateUf: states.uf,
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
    .where(eq(warehouseAssets.id, targetId))
    .limit(1);
  if (!row) return null;
  return {
    targetType: 'ASSET',
    id: row.asset.id,
    code: row.asset.assetCode,
    name: row.model.name,
    modelId: row.asset.itemModelId,
    categoryName: row.categoryName ?? null,
    categoryColor: row.categoryColor ?? null,
    photoPath: row.model.imagePath ?? row.model.thumbPath ?? null,
    status: row.asset.status,
    warehouseId: row.asset.warehouseId,
    unitName: row.unitName,
    unitCity: row.cityName,
    unitState: row.stateUf,
    parentCaseId: row.asset.caseId,
    availableStockQuantity: null,
    stockQuantity: null,
  };
}

function normalizeItemCode(raw: string): string {
  const normalized = normalizeScanCode(raw);
  return normalized || raw.trim().toUpperCase();
}

async function loadTargetByCode(
  executor: MaintenanceDb,
  rawCode: string,
  _lock = false,
): Promise<TargetRow | null> {
  const code = normalizeItemCode(rawCode);
  const [caseRow] = await executor
    .select({
      caseRow: warehouseCases,
      model: warehouseCaseModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      unitName: warehouses.name,
      cityName: cities.name,
      stateUf: states.uf,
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
    .where(eq(warehouseCases.caseCode, code))
    .limit(1);
  if (caseRow) {
    return {
      targetType: 'CASE',
      id: caseRow.caseRow.id,
      code: caseRow.caseRow.caseCode,
      name: buildCaseName(caseRow.model.name, caseRow.caseRow.nickname),
      modelId: caseRow.caseRow.caseModelId,
      categoryName: caseRow.categoryName ?? null,
      categoryColor: caseRow.categoryColor ?? null,
      photoPath: caseRow.model.imagePath ?? caseRow.model.thumbPath ?? null,
      status: caseRow.caseRow.status,
      warehouseId: caseRow.caseRow.warehouseId,
      unitName: caseRow.unitName,
      unitCity: caseRow.cityName,
      unitState: caseRow.stateUf,
      parentCaseId: null,
      availableStockQuantity: null,
      stockQuantity: null,
    };
  }

  const [assetRow] = await executor
    .select({
      asset: warehouseAssets,
      model: warehouseItemModels,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      unitName: warehouses.name,
      cityName: cities.name,
      stateUf: states.uf,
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
    .where(eq(warehouseAssets.assetCode, code))
    .limit(1);
  if (assetRow) {
    return {
      targetType: 'ASSET',
      id: assetRow.asset.id,
      code: assetRow.asset.assetCode,
      name: assetRow.model.name,
      modelId: assetRow.asset.itemModelId,
      categoryName: assetRow.categoryName ?? null,
      categoryColor: assetRow.categoryColor ?? null,
      photoPath: assetRow.model.imagePath ?? assetRow.model.thumbPath ?? null,
      status: assetRow.asset.status,
      warehouseId: assetRow.asset.warehouseId,
      unitName: assetRow.unitName,
      unitCity: assetRow.cityName,
      unitState: assetRow.stateUf,
      parentCaseId: assetRow.asset.caseId,
      availableStockQuantity: null,
      stockQuantity: null,
    };
  }

  const [quantityModel] = await executor
    .select({
      id: warehouseItemModels.id,
      name: warehouseItemModels.name,
      bulkCode: warehouseItemModels.bulkCode,
      imagePath: warehouseItemModels.imagePath,
      thumbPath: warehouseItemModels.thumbPath,
      warehouseId: warehouseItemModels.warehouseId,
      isActive: warehouseItemModels.isActive,
      categoryName: warehouseCategories.name,
      categoryColor: warehouseCategories.color,
      unitName: warehouses.name,
      cityName: cities.name,
      stateUf: states.uf,
    })
    .from(warehouseItemModels)
    .innerJoin(
      warehouseCategories,
      eq(warehouseCategories.id, warehouseItemModels.categoryId),
    )
    .leftJoin(warehouses, eq(warehouses.id, warehouseItemModels.warehouseId))
    .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
    .leftJoin(states, eq(states.id, warehouses.addressStateId))
    .where(
      and(
        eq(warehouseItemModels.bulkCode, code),
        eq(warehouseItemModels.trackByAsset, false),
      ),
    )
    .limit(1);
  if (!quantityModel) return null;
  const availability = await loadQuantityAvailabilityForModel(
    executor,
    quantityModel.id,
  );
  return {
    targetType: 'MODEL_QUANTITY',
    id: quantityModel.id,
    code: quantityModel.bulkCode ?? '\u2014',
    name: quantityModel.name,
    modelId: quantityModel.id,
    categoryName: quantityModel.categoryName ?? null,
    categoryColor: quantityModel.categoryColor ?? null,
    photoPath: quantityModel.imagePath ?? quantityModel.thumbPath ?? null,
    status: quantityModel.isActive ? 'DISPONIVEL' : 'ARQUIVADO',
    warehouseId: quantityModel.warehouseId,
    unitName: quantityModel.unitName,
    unitCity: quantityModel.cityName,
    unitState: quantityModel.stateUf,
    parentCaseId: null,
    availableStockQuantity: availability.availableStockQuantity,
    stockQuantity: availability.stockQuantity,
  };
}

function toCandidate(target: TargetRow): MaintenanceCandidate {
  return {
    targetType: target.targetType,
    id: target.id,
    code: target.code,
    name: target.name,
    categoryName: target.categoryName,
    categoryColor: target.categoryColor,
    photoPath: target.photoPath,
    unit: toUnitSummary(
      target.warehouseId,
      target.unitName,
      target.unitCity,
      target.unitState,
    ),
    currentStatus: target.status,
    availableStockQuantity: target.availableStockQuantity,
  };
}

async function findActiveMaintenanceOrder(
  executor: MaintenanceDb,
  target: Pick<TargetRow, 'targetType' | 'id'>,
): Promise<{ id: string; orderCode: string } | null> {
  const [row] = await executor
    .select({
      id: warehouseMaintenanceOrders.id,
      orderCode: warehouseMaintenanceOrders.orderCode,
    })
    .from(warehouseMaintenanceOrders)
    .where(
      and(
        target.targetType === 'CASE'
          ? eq(warehouseMaintenanceOrders.caseId, target.id)
          : target.targetType === 'ASSET'
            ? eq(warehouseMaintenanceOrders.assetId, target.id)
            : and(
                eq(warehouseMaintenanceOrders.targetType, 'MODEL_QUANTITY'),
                eq(warehouseMaintenanceOrders.equipmentModelId, target.id),
              ),
        inArray(warehouseMaintenanceOrders.status, ACTIVE_MAINTENANCE_STATUSES),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function assertTargetEligibleForManualOrder(
  executor: MaintenanceDb,
  target: TargetRow,
): Promise<void> {
  if (target.targetType === 'MODEL_QUANTITY') {
    if ((target.availableStockQuantity ?? 0) <= 0) {
      throw new HttpError(
        409,
        'MAINTENANCE_INSUFFICIENT_STOCK',
        `O equipamento ${target.code} (${target.name}) não possui saldo disponível para manutenção.`,
        { availableQuantity: target.availableStockQuantity ?? 0 },
      );
    }
    return;
  }

  const activeOrder = await findActiveMaintenanceOrder(executor, target);
  if (activeOrder) {
    throw new HttpError(
      409,
      'MAINTENANCE_ALREADY_OPEN',
      `Este item já possui a ordem de serviço ${activeOrder.orderCode} em aberto.`,
      { orderId: activeOrder.id, orderCode: activeOrder.orderCode },
    );
  }

  if (target.status === 'BAIXADO') {
    throw new HttpError(
      409,
      'ITEM_DISCARDED',
      'Este item já foi baixado/descartado e não pode receber nova ordem de serviço.',
    );
  }

  const [allocation] = await executor
    .select({
      eventNumber: events.eventNumber,
    })
    .from(logisticsAllocations)
    .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
    .where(
      and(
        target.targetType === 'CASE'
          ? eq(logisticsAllocations.caseId, target.id)
          : eq(logisticsAllocations.assetId, target.id),
        inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
      ),
    )
    .limit(1);

  if (allocation) {
    const eventCode = formatEventCode(allocation.eventNumber);
    throw new HttpError(
      409,
      'ITEM_ALLOCATED_TO_EVENT',
      `Este item está alocado ou em campo no evento ${eventCode}. Use a Conferência de retorno no Armazém para registrar o retorno e abrir a manutenção.`,
      { eventCode },
    );
  }
}

// ---------------------------------------------------------------------------
// Selectors / validation helpers
// ---------------------------------------------------------------------------

async function validateExternalProvider(
  executor: MaintenanceDb,
  personId: string | null | undefined,
): Promise<PersonColumns & { id: string }> {
  if (!personId) {
    throw new HttpError(
      400,
      'EXTERNAL_PROVIDER_REQUIRED',
      'Selecione a pessoa PF ou PJ responsável pela assistência externa.',
    );
  }
  const [row] = await executor
    .select({
      id: people.id,
      isPf: people.isPf,
      isPj: people.isPj,
      isActive: people.isActive,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      cpf: people.cpf,
      cnpj: people.cnpj,
      email: people.email,
      phones: people.phones,
    })
    .from(people)
    .where(eq(people.id, personId))
    .limit(1);

  if (!row || !row.isActive || (!row.isPf && !row.isPj)) {
    throw new HttpError(
      400,
      'EXTERNAL_PROVIDER_INVALID',
      'Selecione uma pessoa PF ou PJ ativa cadastrada em Pessoas para a assistência externa.',
    );
  }
  return row;
}

async function validateOptionalProvider(
  executor: MaintenanceDb,
  personId: string | null | undefined,
): Promise<string | null> {
  if (!personId) return null;
  const provider = await validateExternalProvider(executor, personId);
  return provider.id;
}

async function validateCostCenterUnit(
  executor: MaintenanceDb,
  unitId: string | null | undefined,
): Promise<{ id: string; name: string; costCenterCode: string | null } | null> {
  if (!unitId) return null;
  const [row] = await executor
    .select({
      id: warehouses.id,
      name: warehouses.name,
      isCostCenter: warehouses.isCostCenter,
      costCenterCode: warehouses.costCenterCode,
    })
    .from(warehouses)
    .where(eq(warehouses.id, unitId))
    .limit(1);
  if (!row || !row.isCostCenter) {
    throw new HttpError(
      400,
      'COST_CENTER_INVALID',
      'Selecione uma unidade cadastrada como Central de Custos.',
    );
  }
  return {
    id: row.id,
    name: row.name,
    costCenterCode: row.costCenterCode,
  };
}

async function validateSupplierPerson(
  executor: MaintenanceDb,
  personId: string | null | undefined,
): Promise<string | null> {
  if (!personId) return null;
  const [row] = await executor
    .select({ id: people.id })
    .from(people)
    .where(eq(people.id, personId))
    .limit(1);
  if (!row) {
    throw new HttpError(
      400,
      'COST_SUPPLIER_INVALID',
      'A pessoa informada como fornecedor/prestador não existe.',
    );
  }
  return row.id;
}

async function nextMaintenanceOrderIdentity(
  executor: MaintenanceDb,
): Promise<{ orderNumber: number; orderCode: string }> {
  await executor.execute(
    sql`select pg_advisory_xact_lock(hashtext('warehouse_maintenance_order_number'))`,
  );
  const [row] = await executor
    .select({
      lastNumber: sql<number>`coalesce(max(${warehouseMaintenanceOrders.orderNumber}), 0)::int`,
    })
    .from(warehouseMaintenanceOrders);
  const orderNumber = Number(row?.lastNumber ?? 0) + 1;
  return {
    orderNumber,
    orderCode: formatMaintenanceOrderCode(orderNumber),
  };
}

async function addMaintenanceLog(
  executor: MaintenanceDb,
  orderId: string,
  action: string,
  summary: string,
  details: string | null,
  actor: MaintenanceActor,
  createdAt = new Date(),
): Promise<void> {
  await executor.insert(warehouseMaintenanceLogs).values({
    maintenanceOrderId: orderId,
    action,
    summary,
    details,
    actorUserId: actor.userId,
    actorName: actor.name,
    createdAt,
  });
}

function publishMaintenanceUpdate(
  action: string,
  orderId: string,
  actorUserId: string,
  eventId: string | null = null,
): void {
  const domains = [
    'maintenance',
    'warehouse',
    'logistics_events',
    'events',
    'equipment_lists',
    'warehouse_inventory',
    'coordinator',
  ] as const;
  for (const domain of domains) {
    publishRealtime({
      domain,
      action,
      entityId: orderId,
      eventId,
      actorUserId,
    });
  }
}

// ---------------------------------------------------------------------------
// Return-check integration
// ---------------------------------------------------------------------------

export async function createReturnCheckMaintenanceOrderTx(
  tx: MaintenanceDb,
  input: {
    targetType: 'CASE' | 'ASSET' | 'MODEL_QUANTITY';
    caseId: string | null;
    assetId: string | null;
    equipmentModelId?: string | null;
    quantity?: number;
    itemCode: string;
    itemName: string;
    sourceEventId: string;
    returnCheckId: string;
    reportedNotes: string | null;
    reportedByUserId: string;
    reportedByName: string;
    warehouseId: string | null;
    now?: Date;
  },
): Promise<MaintenanceOrderRow> {
  const now = input.now ?? new Date();
  const quantity = input.quantity ?? 1;
  const identity = await nextMaintenanceOrderIdentity(tx);
  const [order] = await tx
    .insert(warehouseMaintenanceOrders)
    .values({
      targetType: input.targetType,
      caseId: input.caseId,
      assetId: input.assetId,
      equipmentModelId: input.equipmentModelId ?? null,
      quantity,
      itemCode: input.itemCode,
      itemName: input.itemName,
      orderNumber: identity.orderNumber,
      orderCode: identity.orderCode,
      origin: 'RETURN_CHECK',
      maintenanceType: 'INTERNAL',
      unitId: input.warehouseId,
      sourceEventId: input.sourceEventId,
      returnCheckId: input.returnCheckId,
      status: 'OPEN',
      reportedNotes: input.reportedNotes,
      reportedByUserId: input.reportedByUserId,
      reportedByName: input.reportedByName,
      reportedAt: now,
      totalCostCents: 0,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  if (!order) {
    throw new Error('Não foi possível abrir a ordem de manutenção.');
  }
  await addMaintenanceLog(
    tx,
    order.id,
    'OPENED',
    input.targetType === 'MODEL_QUANTITY'
      ? `Ordem de serviço ${order.orderCode} aberta pela Conferência de retorno (${quantity} un. de ${input.itemName}).`
      : `Ordem de serviço ${order.orderCode} aberta pela Conferência de retorno.`,
    input.reportedNotes,
    { userId: input.reportedByUserId, name: input.reportedByName },
    now,
  );
  return order;
}

export function maintenanceOrderToShared(
  row: MaintenanceOrderRow,
): SharedWarehouseMaintenanceOrder {
  return toMaintenanceOrder(row);
}

// ---------------------------------------------------------------------------
// Order queries
// ---------------------------------------------------------------------------

function buildOrderConditions(
  query: MaintenanceOrderListQuery,
  providerPeople: typeof providerPeopleAlias,
  sourceEvents: typeof sourceEventAlias,
): SQL[] {
  const conditions: SQL[] = [];
  if (query.status !== 'ALL') {
    conditions.push(eq(warehouseMaintenanceOrders.status, query.status));
  }
  if (query.maintenanceType !== 'ALL') {
    conditions.push(
      eq(warehouseMaintenanceOrders.maintenanceType, query.maintenanceType),
    );
  }
  if (query.origin !== 'ALL') {
    conditions.push(eq(warehouseMaintenanceOrders.origin, query.origin));
  }
  if (query.unitId) {
    conditions.push(eq(warehouseMaintenanceOrders.unitId, query.unitId));
  }
  if (query.costCenterUnitId) {
    conditions.push(
      eq(warehouseMaintenanceOrders.costCenterUnitId, query.costCenterUnitId),
    );
  }
  if (query.search) {
    const raw = query.search.trim();
    const normalized = normalizeTextForSearch(raw);
    const pattern = `%${raw}%`;
    const orderCode = normalizeMaintenanceOrderCode(raw);
    const searchConditions: SQL[] = [
      sql`strpos(${normalizedColumnSql(warehouseMaintenanceOrders.orderCode)}, ${normalized}) > 0`,
      sql`strpos(${normalizedColumnSql(warehouseMaintenanceOrders.itemCode)}, ${normalized}) > 0`,
      sql`strpos(${normalizedColumnSql(warehouseMaintenanceOrders.itemName)}, ${normalized}) > 0`,
      sql`strpos(${normalizedColumnSql(providerPeople.name)}, ${normalized}) > 0`,
      sql`strpos(${normalizedColumnSql(providerPeople.tradeName)}, ${normalized}) > 0`,
      sql`strpos(${normalizedColumnSql(providerPeople.legalName)}, ${normalized}) > 0`,
      sql`strpos(${normalizedColumnSql(sourceEvents.name)}, ${normalized}) > 0`,
      ilike(warehouseMaintenanceOrders.orderCode, pattern),
      ilike(warehouseMaintenanceOrders.itemCode, pattern),
      ilike(warehouseMaintenanceOrders.itemName, pattern),
      warehouseCodeSearchSql(raw, warehouseMaintenanceOrders.itemCode),
      eventCodeSearchSql(raw, sourceEvents.eventCode),
    ];
    if (orderCode.orderCode) {
      searchConditions.push(
        eq(warehouseMaintenanceOrders.orderCode, orderCode.orderCode),
      );
    }
    if (orderCode.orderNumber !== null) {
      searchConditions.push(
        eq(warehouseMaintenanceOrders.orderNumber, orderCode.orderNumber),
      );
    }
    conditions.push(or(...searchConditions)!);
  }
  return conditions;
}

type OrderQueryRow = {
  order: MaintenanceOrderRow;
  providerId: string | null;
  providerIsPf: boolean | null;
  providerIsPj: boolean | null;
  providerName: string | null;
  providerTradeName: string | null;
  providerLegalName: string | null;
  providerCpf: string | null;
  providerCnpj: string | null;
  providerEmail: string | null;
  providerPhones: Array<{ number: string; label?: string }> | null;
  unitId: string | null;
  unitName: string | null;
  unitCity: string | null;
  unitState: string | null;
  costCenterId: string | null;
  costCenterName: string | null;
  costCenterCode: string | null;
  sourceEventId: string | null;
  sourceEventNumber: number | null;
  sourceEventName: string | null;
  costsCount: number;
};

const providerPeopleAlias = alias(people, 'maintenance_provider_person');
const unitWarehouseAlias = alias(warehouses, 'maintenance_unit_warehouse');
const unitCityAlias = alias(cities, 'maintenance_unit_city');
const unitStateAlias = alias(states, 'maintenance_unit_state');
const costCenterWarehouseAlias = alias(
  warehouses,
  'maintenance_cost_center_warehouse',
);
const sourceEventAlias = alias(events, 'maintenance_source_event');

function baseOrderSelect(executor: MaintenanceDb) {
  return executor
    .select({
      order: warehouseMaintenanceOrders,
      providerId: providerPeopleAlias.id,
      providerIsPf: providerPeopleAlias.isPf,
      providerIsPj: providerPeopleAlias.isPj,
      providerName: providerPeopleAlias.name,
      providerTradeName: providerPeopleAlias.tradeName,
      providerLegalName: providerPeopleAlias.legalName,
      providerCpf: providerPeopleAlias.cpf,
      providerCnpj: providerPeopleAlias.cnpj,
      providerEmail: providerPeopleAlias.email,
      providerPhones: providerPeopleAlias.phones,
      unitId: unitWarehouseAlias.id,
      unitName: unitWarehouseAlias.name,
      unitCity: unitCityAlias.name,
      unitState: unitStateAlias.uf,
      costCenterId: costCenterWarehouseAlias.id,
      costCenterName: costCenterWarehouseAlias.name,
      costCenterCode: costCenterWarehouseAlias.costCenterCode,
      sourceEventId: sourceEventAlias.id,
      sourceEventNumber: sourceEventAlias.eventNumber,
      sourceEventName: sourceEventAlias.name,
      costsCount: sql<number>`(select count(*)::int from "warehouse_maintenance_costs" "mc" where "mc"."maintenance_order_id" = ${warehouseMaintenanceOrders.id})`,
    })
    .from(warehouseMaintenanceOrders)
    .leftJoin(
      providerPeopleAlias,
      eq(providerPeopleAlias.id, warehouseMaintenanceOrders.externalProviderPersonId),
    )
    .leftJoin(
      unitWarehouseAlias,
      eq(unitWarehouseAlias.id, warehouseMaintenanceOrders.unitId),
    )
    .leftJoin(
      unitCityAlias,
      eq(unitCityAlias.id, unitWarehouseAlias.addressCityId),
    )
    .leftJoin(
      unitStateAlias,
      eq(unitStateAlias.id, unitWarehouseAlias.addressStateId),
    )
    .leftJoin(
      costCenterWarehouseAlias,
      eq(costCenterWarehouseAlias.id, warehouseMaintenanceOrders.costCenterUnitId),
    )
    .leftJoin(
      sourceEventAlias,
      eq(sourceEventAlias.id, warehouseMaintenanceOrders.sourceEventId),
    );
}

async function loadItemMetaMap(
  executor: MaintenanceDb,
  rows: OrderQueryRow[],
): Promise<
  Map<
    string,
    {
      photoPath: string | null;
      categoryName: string | null;
      categoryColor: string | null;
    }
  >
> {
  const map = new Map<
    string,
    {
      photoPath: string | null;
      categoryName: string | null;
      categoryColor: string | null;
    }
  >();
  const caseIds = [
    ...new Set(
      rows
        .filter((row) => row.order.targetType === 'CASE' && row.order.caseId)
        .map((row) => row.order.caseId!),
    ),
  ];
  const assetIds = [
    ...new Set(
      rows
        .filter((row) => row.order.targetType === 'ASSET' && row.order.assetId)
        .map((row) => row.order.assetId!),
    ),
  ];
  const quantityModelIds = [
    ...new Set(
      rows
        .filter(
          (row) =>
            row.order.targetType === 'MODEL_QUANTITY' &&
            row.order.equipmentModelId,
        )
        .map((row) => row.order.equipmentModelId!),
    ),
  ];
  if (caseIds.length > 0) {
    const caseRows = await executor
      .select({
        id: warehouseCases.id,
        imagePath: warehouseCaseModels.imagePath,
        thumbPath: warehouseCaseModels.thumbPath,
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
      .where(inArray(warehouseCases.id, caseIds));
    for (const item of caseRows) {
      map.set(`CASE:${item.id}`, {
        photoPath: item.imagePath ?? item.thumbPath ?? null,
        categoryName: item.categoryName,
        categoryColor: item.categoryColor,
      });
    }
  }
  if (assetIds.length > 0) {
    const assetRows = await executor
      .select({
        id: warehouseAssets.id,
        imagePath: warehouseItemModels.imagePath,
        thumbPath: warehouseItemModels.thumbPath,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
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
      .where(inArray(warehouseAssets.id, assetIds));
    for (const item of assetRows) {
      map.set(`ASSET:${item.id}`, {
        photoPath: item.imagePath ?? item.thumbPath ?? null,
        categoryName: item.categoryName,
        categoryColor: item.categoryColor,
      });
    }
  }
  if (quantityModelIds.length > 0) {
    const quantityRows = await executor
      .select({
        id: warehouseItemModels.id,
        imagePath: warehouseItemModels.imagePath,
        thumbPath: warehouseItemModels.thumbPath,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
      })
      .from(warehouseItemModels)
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .where(inArray(warehouseItemModels.id, quantityModelIds));
    for (const item of quantityRows) {
      map.set(`MODEL_QUANTITY:${item.id}`, {
        photoPath: item.imagePath ?? item.thumbPath ?? null,
        categoryName: item.categoryName,
        categoryColor: item.categoryColor,
      });
    }
  }
  return map;
}

function mapOrderListItem(
  row: OrderQueryRow,
  meta:
    | {
        photoPath: string | null;
        categoryName: string | null;
        categoryColor: string | null;
      }
    | undefined,
): MaintenanceOrderListItem {
  const order = row.order;
  const today = new Date().toISOString().slice(0, 10);
  const isActive = ACTIVE_MAINTENANCE_STATUSES.includes(
    order.status as MaintenanceOrderStatus,
  );
  const isOverdue =
    order.maintenanceType === 'EXTERNAL' &&
    isActive &&
    Boolean(order.expectedReturnDate) &&
    order.expectedReturnDate! < today;

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    orderCode: order.orderCode,
    status: order.status as MaintenanceOrderStatus,
    origin: order.origin as MaintenanceOrderListItem['origin'],
    maintenanceType:
      order.maintenanceType as MaintenanceOrderListItem['maintenanceType'],
    targetType: order.targetType as MaintenanceOrderListItem['targetType'],
    caseId: order.caseId,
    assetId: order.assetId,
    equipmentModelId: order.equipmentModelId,
    quantity: order.quantity,
    itemCode: order.itemCode,
    itemName: order.itemName,
    photoPath: meta?.photoPath ?? null,
    categoryName: meta?.categoryName ?? null,
    categoryColor: meta?.categoryColor ?? null,
    unit: toUnitSummary(
      row.unitId,
      row.unitName,
      row.unitCity,
      row.unitState,
    ),
    sourceEvent: toSourceEventSummary(
      row.sourceEventId,
      row.sourceEventNumber,
      row.sourceEventName,
    ),
    externalProvider: toPersonSummary({
      id: row.providerId,
      isPf: row.providerIsPf,
      isPj: row.providerIsPj,
      name: row.providerName,
      tradeName: row.providerTradeName,
      legalName: row.providerLegalName,
      cpf: row.providerCpf,
      cnpj: row.providerCnpj,
      email: row.providerEmail,
      phones: row.providerPhones,
    }),
    costCenter: toCostCenterSummary(
      row.costCenterId,
      row.costCenterName,
      row.costCenterCode,
    ),
    assignedTechnicianName: order.assignedTechnicianName,
    expectedReturnDate: order.expectedReturnDate,
    isOverdue,
    sentToExternalAt: toIso(order.sentToExternalAt),
    returnedFromExternalAt: toIso(order.returnedFromExternalAt),
    totalCostCents: order.totalCostCents,
    costsCount: Number(row.costsCount ?? 0),
    reportedByName: order.reportedByName,
    reportedAt: order.reportedAt.toISOString(),
    resolvedByName: order.resolvedByName,
    resolvedAt: toIso(order.resolvedAt),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

async function loadKpis(executor: MaintenanceDb): Promise<MaintenanceKpi> {
  const today = new Date().toISOString().slice(0, 10);
  const [orderRow] = await executor
    .select({
      openCount: sql<number>`count(*) filter (where ${warehouseMaintenanceOrders.status} = 'OPEN')::int`,
      inProgressCount: sql<number>`count(*) filter (where ${warehouseMaintenanceOrders.status} = 'IN_PROGRESS')::int`,
      externalCount: sql<number>`count(*) filter (where ${warehouseMaintenanceOrders.maintenanceType} = 'EXTERNAL' and ${warehouseMaintenanceOrders.status} in ('OPEN', 'IN_PROGRESS'))::int`,
      overdueReturnCount: sql<number>`count(*) filter (where ${warehouseMaintenanceOrders.maintenanceType} = 'EXTERNAL' and ${warehouseMaintenanceOrders.status} in ('OPEN', 'IN_PROGRESS') and ${warehouseMaintenanceOrders.expectedReturnDate} is not null and ${warehouseMaintenanceOrders.expectedReturnDate} < ${today}::date)::int`,
      resolvedLast30DaysCount: sql<number>`count(*) filter (where ${warehouseMaintenanceOrders.status} = 'RESOLVED' and ${warehouseMaintenanceOrders.resolvedAt} >= now() - interval '30 days')::int`,
      totalOpenCostCents: sql<number>`coalesce(sum(${warehouseMaintenanceOrders.totalCostCents}) filter (where ${warehouseMaintenanceOrders.status} in ('OPEN', 'IN_PROGRESS')), 0)::int`,
    })
    .from(warehouseMaintenanceOrders);
  const [costRow] = await executor
    .select({
      total: sql<number>`coalesce(sum(${warehouseMaintenanceCosts.amountCents}), 0)::int`,
    })
    .from(warehouseMaintenanceCosts)
    .where(sql`${warehouseMaintenanceCosts.createdAt} >= now() - interval '30 days'`);

  return {
    openCount: Number(orderRow?.openCount ?? 0),
    inProgressCount: Number(orderRow?.inProgressCount ?? 0),
    externalCount: Number(orderRow?.externalCount ?? 0),
    overdueReturnCount: Number(orderRow?.overdueReturnCount ?? 0),
    resolvedLast30DaysCount: Number(orderRow?.resolvedLast30DaysCount ?? 0),
    totalOpenCostCents: Number(orderRow?.totalOpenCostCents ?? 0),
    totalPeriodCostCents: Number(costRow?.total ?? 0),
  };
}

export async function listMaintenanceOrders(
  query: MaintenanceOrderListQuery,
): Promise<MaintenanceOrdersResponse> {
  const conditions = buildOrderConditions(
    query,
    providerPeopleAlias,
    sourceEventAlias,
  );
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRow, kpis] = await Promise.all([
    baseOrderSelect(db)
      .where(where)
      .orderBy(
        sql`case when ${warehouseMaintenanceOrders.status} in ('OPEN', 'IN_PROGRESS') then 0 else 1 end`,
        desc(warehouseMaintenanceOrders.reportedAt),
        desc(warehouseMaintenanceOrders.orderNumber),
      )
      .limit(query.limit) as Promise<OrderQueryRow[]>,
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(warehouseMaintenanceOrders)
      .leftJoin(
        providerPeopleAlias,
        eq(
          providerPeopleAlias.id,
          warehouseMaintenanceOrders.externalProviderPersonId,
        ),
      )
      .leftJoin(
        sourceEventAlias,
        eq(sourceEventAlias.id, warehouseMaintenanceOrders.sourceEventId),
      )
      .where(where),
    loadKpis(db),
  ]);

  const metaMap = await loadItemMetaMap(db, rows);
  const items = rows.map((row) => {
    const targetId =
      row.order.targetType === 'CASE'
        ? row.order.caseId
        : row.order.targetType === 'ASSET'
          ? row.order.assetId
          : row.order.equipmentModelId;
    return mapOrderListItem(
      row,
      targetId ? metaMap.get(`${row.order.targetType}:${targetId}`) : undefined,
    );
  });

  return {
    items,
    total: Number(countRow[0]?.total ?? 0),
    kpis,
  };
}

async function loadCosts(
  executor: MaintenanceDb,
  orderId: string,
): Promise<MaintenanceOrderCost[]> {
  const supplierPeople = alias(people, 'maintenance_cost_supplier');
  const costCenterUnits = alias(warehouses, 'maintenance_cost_center_unit');
  const rows = await executor
    .select({
      cost: warehouseMaintenanceCosts,
      supplierId: supplierPeople.id,
      supplierIsPf: supplierPeople.isPf,
      supplierIsPj: supplierPeople.isPj,
      supplierName: supplierPeople.name,
      supplierTradeName: supplierPeople.tradeName,
      supplierLegalName: supplierPeople.legalName,
      supplierCpf: supplierPeople.cpf,
      supplierCnpj: supplierPeople.cnpj,
      supplierEmail: supplierPeople.email,
      supplierPhones: supplierPeople.phones,
      costCenterId: costCenterUnits.id,
      costCenterName: costCenterUnits.name,
      costCenterCode: costCenterUnits.costCenterCode,
    })
    .from(warehouseMaintenanceCosts)
    .leftJoin(
      supplierPeople,
      eq(supplierPeople.id, warehouseMaintenanceCosts.supplierPersonId),
    )
    .leftJoin(
      costCenterUnits,
      eq(costCenterUnits.id, warehouseMaintenanceCosts.costCenterUnitId),
    )
    .where(eq(warehouseMaintenanceCosts.maintenanceOrderId, orderId))
    .orderBy(
      desc(warehouseMaintenanceCosts.costDate),
      desc(warehouseMaintenanceCosts.createdAt),
    );

  return rows.map((row) => ({
    id: row.cost.id,
    maintenanceOrderId: row.cost.maintenanceOrderId,
    category: row.cost.category as MaintenanceCostCategory,
    description: row.cost.description,
    amountCents: row.cost.amountCents,
    costDate: row.cost.costDate,
    supplier: toPersonSummary({
      id: row.supplierId,
      isPf: row.supplierIsPf,
      isPj: row.supplierIsPj,
      name: row.supplierName,
      tradeName: row.supplierTradeName,
      legalName: row.supplierLegalName,
      cpf: row.supplierCpf,
      cnpj: row.supplierCnpj,
      email: row.supplierEmail,
      phones: row.supplierPhones,
    }),
    costCenter: toCostCenterSummary(
      row.costCenterId,
      row.costCenterName,
      row.costCenterCode,
    ),
    invoiceNumber: row.cost.invoiceNumber,
    notes: row.cost.notes,
    createdByUserId: row.cost.createdByUserId,
    createdByName: row.cost.createdByName,
    createdAt: row.cost.createdAt.toISOString(),
    updatedAt: row.cost.updatedAt.toISOString(),
  }));
}

async function loadLogs(
  executor: MaintenanceDb,
  orderId: string,
): Promise<MaintenanceOrderLog[]> {
  const rows = await executor
    .select()
    .from(warehouseMaintenanceLogs)
    .where(eq(warehouseMaintenanceLogs.maintenanceOrderId, orderId))
    .orderBy(
      desc(warehouseMaintenanceLogs.createdAt),
      desc(warehouseMaintenanceLogs.id),
    );
  return rows.map((row) => ({
    id: row.id,
    maintenanceOrderId: row.maintenanceOrderId,
    action: row.action,
    summary: row.summary,
    details: row.details,
    actorUserId: row.actorUserId,
    actorName: row.actorName,
    createdAt: row.createdAt.toISOString(),
  }));
}

async function loadOrderDetailWithExecutor(
  executor: MaintenanceDb,
  orderId: string,
): Promise<MaintenanceOrderDetail> {
  const rows = (await baseOrderSelect(executor)
    .where(eq(warehouseMaintenanceOrders.id, orderId))
    .limit(1)) as OrderQueryRow[];
  const row = rows[0];
  if (!row) {
    throw new HttpError(
      404,
      'MAINTENANCE_ORDER_NOT_FOUND',
      'Ordem de serviço de manutenção não encontrada.',
    );
  }
  const metaMap = await loadItemMetaMap(executor, [row]);
  const targetId =
    row.order.targetType === 'CASE'
      ? row.order.caseId
      : row.order.targetType === 'ASSET'
        ? row.order.assetId
        : row.order.equipmentModelId;
  const base = mapOrderListItem(
    row,
    targetId ? metaMap.get(`${row.order.targetType}:${targetId}`) : undefined,
  );
  const [costs, logs] = await Promise.all([
    loadCosts(executor, orderId),
    loadLogs(executor, orderId),
  ]);
  return {
    ...base,
    reportedNotes: row.order.reportedNotes,
    diagnosisNotes: row.order.diagnosisNotes,
    resolutionNotes: row.order.resolutionNotes,
    reportedByUserId: row.order.reportedByUserId,
    resolvedByUserId: row.order.resolvedByUserId,
    costs,
    logs,
  };
}

export async function getMaintenanceOrderDetail(
  orderId: string,
): Promise<MaintenanceOrderDetail> {
  return loadOrderDetailWithExecutor(db, orderId);
}

// ---------------------------------------------------------------------------
// Target status mutations
// ---------------------------------------------------------------------------

async function setTargetPhysicalStatus(
  executor: MaintenanceDb,
  target: TargetRow,
  nextStatus: 'MANUTENCAO' | 'DISPONIVEL' | 'BAIXADO',
  actor: MaintenanceActor,
  notes: string,
  now: Date,
): Promise<void> {
  if (target.targetType === 'MODEL_QUANTITY') return;
  const previousStatus = target.status;
  if (target.targetType === 'CASE') {
    await executor
      .update(warehouseCases)
      .set({
        status: nextStatus,
        retiredAt: nextStatus === 'BAIXADO' ? now : null,
        retiredReason: nextStatus === 'BAIXADO' ? notes : null,
        updatedAt: now,
      })
      .where(eq(warehouseCases.id, target.id));
  } else {
    await executor
      .update(warehouseAssets)
      .set({
        status: nextStatus,
        retiredAt: nextStatus === 'BAIXADO' ? now : null,
        retiredReason: nextStatus === 'BAIXADO' ? notes : null,
        updatedAt: now,
      })
      .where(eq(warehouseAssets.id, target.id));
  }

  if (previousStatus !== nextStatus) {
    await addWarehouseHistory(executor, {
      entityType: target.targetType,
      assetId: target.targetType === 'ASSET' ? target.id : null,
      caseId: target.targetType === 'CASE' ? target.id : null,
      action: nextStatus === 'BAIXADO' ? 'RETIRED' : 'STATUS_CHANGED',
      fromStatus: previousStatus,
      toStatus: nextStatus,
      relatedCaseId: target.parentCaseId,
      notes,
      actorUserId: actor.userId,
    });
  }

  if (target.targetType === 'ASSET' && target.parentCaseId) {
    await recalculateCaseIntegrity(executor, target.parentCaseId);
  }
}

async function lockOrderForUpdate(
  executor: MaintenanceDb,
  orderId: string,
): Promise<MaintenanceOrderRow> {
  const [order] = await executor
    .select()
    .from(warehouseMaintenanceOrders)
    .where(eq(warehouseMaintenanceOrders.id, orderId))
    .limit(1)
    .for('update');
  if (!order) {
    throw new HttpError(
      404,
      'MAINTENANCE_ORDER_NOT_FOUND',
      'Ordem de serviço de manutenção não encontrada.',
    );
  }
  if (CLOSED_MAINTENANCE_STATUSES.includes(order.status as MaintenanceOrderStatus)) {
    throw new HttpError(
      409,
      'MAINTENANCE_ORDER_CLOSED',
      'Esta ordem de serviço já foi encerrada e não pode ser editada.',
    );
  }
  return order;
}

async function recalculateOrderTotal(
  executor: MaintenanceDb,
  orderId: string,
  now: Date,
): Promise<number> {
  const [row] = await executor
    .select({
      total: sql<number>`coalesce(sum(${warehouseMaintenanceCosts.amountCents}), 0)::int`,
    })
    .from(warehouseMaintenanceCosts)
    .where(eq(warehouseMaintenanceCosts.maintenanceOrderId, orderId));
  const total = Number(row?.total ?? 0);
  await executor
    .update(warehouseMaintenanceOrders)
    .set({ totalCostCents: total, updatedAt: now })
    .where(eq(warehouseMaintenanceOrders.id, orderId));
  return total;
}

// ---------------------------------------------------------------------------
// Manual creation
// ---------------------------------------------------------------------------

export async function createManualMaintenanceOrder(
  input: MaintenanceOrderCreateRequest,
  actor: MaintenanceActor,
): Promise<MaintenanceOrderDetail> {
  const orderId = await db.transaction(async (tx) => {
    const target = await loadTargetById(tx, input.targetType, input.targetId, true);
    if (!target) {
      throw new HttpError(
        404,
        'MAINTENANCE_ITEM_NOT_FOUND',
        'Equipamento ou case não encontrado no Armazém.',
      );
    }
    await assertTargetEligibleForManualOrder(tx, target);

    let quantity = 1;
    if (target.targetType === 'MODEL_QUANTITY') {
      if (!target.code || target.code === '\u2014') {
        throw new HttpError(
          409,
          'MAINTENANCE_MODEL_CODE_MISSING',
          'O modelo de equipamento por quantidade não possui código único configurado.',
        );
      }
      if (input.quantity === undefined) {
        throw new HttpError(
          400,
          'MAINTENANCE_QUANTITY_REQUIRED',
          'Informe a quantidade de unidades para abrir a manutenção deste modelo.',
        );
      }
      quantity = input.quantity;
      const available = target.availableStockQuantity ?? 0;
      if (quantity > available) {
        throw new HttpError(
          409,
          'MAINTENANCE_INSUFFICIENT_STOCK',
          `A quantidade informada (${quantity}) excede o saldo disponível (${available}).`,
          { availableQuantity: available },
        );
      }
    }

    let providerId: string | null = null;
    if (input.maintenanceType === 'EXTERNAL') {
      providerId = (await validateExternalProvider(
        tx,
        input.externalProviderPersonId,
      )).id;
    } else {
      providerId = await validateOptionalProvider(
        tx,
        input.externalProviderPersonId,
      );
    }
    const costCenter = await validateCostCenterUnit(tx, input.costCenterUnitId);
    const identity = await nextMaintenanceOrderIdentity(tx);
    const now = new Date();
    const [order] = await tx
      .insert(warehouseMaintenanceOrders)
      .values({
        targetType: target.targetType,
        caseId: target.targetType === 'CASE' ? target.id : null,
        assetId: target.targetType === 'ASSET' ? target.id : null,
        equipmentModelId:
          target.targetType === 'MODEL_QUANTITY' ? target.id : null,
        quantity,
        itemCode: target.code,
        itemName: target.name,
        orderNumber: identity.orderNumber,
        orderCode: identity.orderCode,
        origin: 'MANUAL',
        maintenanceType: input.maintenanceType,
        unitId: target.warehouseId,
        externalProviderPersonId: providerId,
        costCenterUnitId: costCenter?.id ?? null,
        assignedTechnicianName: input.assignedTechnicianName ?? null,
        sentToExternalAt: parseOptionalTimestamp(input.sentToExternalAt),
        expectedReturnDate: input.expectedReturnDate ?? null,
        reportedNotes: input.reportedNotes ?? null,
        status: input.status,
        reportedByUserId: actor.userId,
        reportedByName: actor.name,
        reportedAt: now,
        totalCostCents: 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    if (!order) {
      throw new Error('Não foi possível abrir a ordem de serviço.');
    }

    if (target.targetType !== 'MODEL_QUANTITY') {
      await setTargetPhysicalStatus(
        tx,
        target,
        'MANUTENCAO',
        actor,
        `Ordem de serviço ${order.orderCode} aberta manualmente.`,
        now,
      );
    }
    await addMaintenanceLog(
      tx,
      order.id,
      'OPENED',
      target.targetType === 'MODEL_QUANTITY'
        ? `Ordem de serviço ${order.orderCode} aberta manualmente (${quantity} un. de ${target.name}).`
        : `Ordem de serviço ${order.orderCode} aberta manualmente.`,
      [input.reportedNotes, costCenter ? `Central de custos: ${costCenter.name}` : null]
        .filter(Boolean)
        .join(' | ') || null,
      actor,
      now,
    );
    return order.id;
  });

  publishMaintenanceUpdate('maintenance.order.created', orderId, actor.userId);
  return getMaintenanceOrderDetail(orderId);
}

// ---------------------------------------------------------------------------
// Order update
// ---------------------------------------------------------------------------

export async function updateMaintenanceOrder(
  orderId: string,
  input: MaintenanceOrderUpdateRequest,
  actor: MaintenanceActor,
): Promise<MaintenanceOrderDetail> {
  await db.transaction(async (tx) => {
    const order = await lockOrderForUpdate(tx, orderId);
    const now = new Date();
    const nextType =
      input.maintenanceType ??
      (order.maintenanceType as MaintenanceOrderCreateRequest['maintenanceType']);
    let nextProviderId = order.externalProviderPersonId;
    if (input.externalProviderPersonId !== undefined) {
      if (input.externalProviderPersonId === null) {
        nextProviderId = null;
      } else if (nextType === 'EXTERNAL') {
        nextProviderId = (
          await validateExternalProvider(tx, input.externalProviderPersonId)
        ).id;
      } else {
        nextProviderId = await validateOptionalProvider(
          tx,
          input.externalProviderPersonId,
        );
      }
    }
    if (nextType === 'EXTERNAL') {
      nextProviderId = (
        await validateExternalProvider(tx, nextProviderId)
      ).id;
    }

    let nextCostCenterId = order.costCenterUnitId;
    if (input.costCenterUnitId !== undefined) {
      const costCenter = await validateCostCenterUnit(
        tx,
        input.costCenterUnitId,
      );
      nextCostCenterId = costCenter?.id ?? null;
    }

    let nextStatus = order.status;
    if (input.status && input.status !== order.status) {
      if (order.status === 'OPEN' && input.status === 'IN_PROGRESS') {
        nextStatus = 'IN_PROGRESS';
      } else {
        throw new HttpError(
          409,
          'MAINTENANCE_INVALID_STATUS',
          'Não é possível alterar o status da ordem de serviço dessa forma.',
        );
      }
    }

    const patch: Partial<typeof warehouseMaintenanceOrders.$inferInsert> = {
      maintenanceType: nextType,
      externalProviderPersonId: nextProviderId,
      costCenterUnitId: nextCostCenterId,
      status: nextStatus,
      updatedAt: now,
    };
    if (input.assignedTechnicianName !== undefined) {
      patch.assignedTechnicianName = input.assignedTechnicianName;
    }
    if (input.sentToExternalAt !== undefined) {
      patch.sentToExternalAt = parseOptionalTimestamp(input.sentToExternalAt);
    }
    if (input.expectedReturnDate !== undefined) {
      patch.expectedReturnDate = input.expectedReturnDate;
    }
    if (input.returnedFromExternalAt !== undefined) {
      patch.returnedFromExternalAt = parseOptionalTimestamp(
        input.returnedFromExternalAt,
      );
    }
    if (input.diagnosisNotes !== undefined) {
      patch.diagnosisNotes = input.diagnosisNotes;
    }

    await tx
      .update(warehouseMaintenanceOrders)
      .set(patch)
      .where(eq(warehouseMaintenanceOrders.id, orderId));

    const typeChanged =
      order.maintenanceType !== nextType ||
      order.externalProviderPersonId !== nextProviderId;
    const statusChanged = order.status !== nextStatus;
    const actions: string[] = [];
    if (statusChanged) actions.push('atendimento iniciado');
    if (typeChanged) actions.push('tipo de atendimento atualizado');
    if (input.costCenterUnitId !== undefined) {
      actions.push('central de custos atualizada');
    }
    if (
      input.diagnosisNotes !== undefined ||
      input.assignedTechnicianName !== undefined ||
      input.expectedReturnDate !== undefined ||
      input.sentToExternalAt !== undefined ||
      input.returnedFromExternalAt !== undefined
    ) {
      actions.push('dados do atendimento atualizados');
    }
    const action = typeChanged && actions.length === 1 ? 'TYPE_CHANGED' : 'UPDATED';
    await addMaintenanceLog(
      tx,
      orderId,
      action,
      `Ordem de serviço ${order.orderCode}: ${
        actions.length > 0 ? actions.join(', ') : 'dados atualizados'
      }.`,
      input.diagnosisNotes ?? null,
      actor,
      now,
    );
  });

  publishMaintenanceUpdate('maintenance.order.updated', orderId, actor.userId);
  return getMaintenanceOrderDetail(orderId);
}

// ---------------------------------------------------------------------------
// Costs
// ---------------------------------------------------------------------------

export async function addMaintenanceCost(
  orderId: string,
  input: MaintenanceCostCreateRequest,
  actor: MaintenanceActor,
): Promise<MaintenanceOrderDetail> {
  await db.transaction(async (tx) => {
    const order = await lockOrderForUpdate(tx, orderId);
    const supplierId = await validateSupplierPerson(tx, input.supplierPersonId);
    const costCenter = await validateCostCenterUnit(tx, input.costCenterUnitId);
    const now = new Date();
    await tx.insert(warehouseMaintenanceCosts).values({
      maintenanceOrderId: orderId,
      category: input.category,
      description: input.description,
      amountCents: input.amountCents,
      costDate: input.costDate,
      supplierPersonId: supplierId,
      costCenterUnitId: costCenter?.id ?? null,
      invoiceNumber: input.invoiceNumber ?? null,
      notes: input.notes ?? null,
      createdByUserId: actor.userId,
      createdByName: actor.name,
      createdAt: now,
      updatedAt: now,
    });
    await recalculateOrderTotal(tx, orderId, now);
    await addMaintenanceLog(
      tx,
      orderId,
      'COST_ADDED',
      `Custo adicionado: ${COST_CATEGORY_LABELS[input.category]} — ${formatCurrencyBRL(input.amountCents)}.`,
      input.description,
      actor,
      now,
    );
    void order;
  });
  publishMaintenanceUpdate(
    'maintenance.cost.created',
    orderId,
    actor.userId,
  );
  return getMaintenanceOrderDetail(orderId);
}

export async function updateMaintenanceCost(
  orderId: string,
  costId: string,
  input: MaintenanceCostUpdateRequest,
  actor: MaintenanceActor,
): Promise<MaintenanceOrderDetail> {
  await db.transaction(async (tx) => {
    await lockOrderForUpdate(tx, orderId);
    const [cost] = await tx
      .select()
      .from(warehouseMaintenanceCosts)
      .where(
        and(
          eq(warehouseMaintenanceCosts.id, costId),
          eq(warehouseMaintenanceCosts.maintenanceOrderId, orderId),
        ),
      )
      .limit(1)
      .for('update');
    if (!cost) {
      throw new HttpError(
        404,
        'MAINTENANCE_COST_NOT_FOUND',
        'Lançamento de custo não encontrado nesta ordem de serviço.',
      );
    }
    const nextSupplierId =
      input.supplierPersonId !== undefined
        ? await validateSupplierPerson(tx, input.supplierPersonId)
        : cost.supplierPersonId;
    const nextCostCenterId =
      input.costCenterUnitId !== undefined
        ? (await validateCostCenterUnit(tx, input.costCenterUnitId))?.id ?? null
        : cost.costCenterUnitId;
    const now = new Date();
    await tx
      .update(warehouseMaintenanceCosts)
      .set({
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.amountCents !== undefined
          ? { amountCents: input.amountCents }
          : {}),
        ...(input.costDate !== undefined ? { costDate: input.costDate } : {}),
        supplierPersonId: nextSupplierId,
        costCenterUnitId: nextCostCenterId,
        ...(input.invoiceNumber !== undefined
          ? { invoiceNumber: input.invoiceNumber }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: now,
      })
      .where(eq(warehouseMaintenanceCosts.id, costId));
    await recalculateOrderTotal(tx, orderId, now);
    await addMaintenanceLog(
      tx,
      orderId,
      'COST_UPDATED',
      `Custo atualizado: ${
        input.category
          ? COST_CATEGORY_LABELS[input.category]
          : COST_CATEGORY_LABELS[cost.category as MaintenanceCostCategory]
      } — ${formatCurrencyBRL(input.amountCents ?? cost.amountCents)}.`,
      input.description ?? cost.description,
      actor,
      now,
    );
  });
  publishMaintenanceUpdate(
    'maintenance.cost.updated',
    orderId,
    actor.userId,
  );
  return getMaintenanceOrderDetail(orderId);
}

export async function deleteMaintenanceCost(
  orderId: string,
  costId: string,
  actor: MaintenanceActor,
): Promise<MaintenanceOrderDetail> {
  await db.transaction(async (tx) => {
    await lockOrderForUpdate(tx, orderId);
    const [cost] = await tx
      .select()
      .from(warehouseMaintenanceCosts)
      .where(
        and(
          eq(warehouseMaintenanceCosts.id, costId),
          eq(warehouseMaintenanceCosts.maintenanceOrderId, orderId),
        ),
      )
      .limit(1)
      .for('update');
    if (!cost) {
      throw new HttpError(
        404,
        'MAINTENANCE_COST_NOT_FOUND',
        'Lançamento de custo não encontrado nesta ordem de serviço.',
      );
    }
    const now = new Date();
    await tx
      .delete(warehouseMaintenanceCosts)
      .where(eq(warehouseMaintenanceCosts.id, costId));
    await recalculateOrderTotal(tx, orderId, now);
    await addMaintenanceLog(
      tx,
      orderId,
      'COST_REMOVED',
      `Custo removido: ${
        COST_CATEGORY_LABELS[cost.category as MaintenanceCostCategory]
      } — ${formatCurrencyBRL(cost.amountCents)}.`,
      cost.description,
      actor,
      now,
    );
  });
  publishMaintenanceUpdate(
    'maintenance.cost.removed',
    orderId,
    actor.userId,
  );
  return getMaintenanceOrderDetail(orderId);
}

// ---------------------------------------------------------------------------
// Resolve / discard
// ---------------------------------------------------------------------------

export async function resolveMaintenanceOrder(
  orderId: string,
  input: MaintenanceResolveRequest,
  actor: MaintenanceActor,
): Promise<MaintenanceOrderDetail> {
  let eventId: string | null = null;
  await db.transaction(async (tx) => {
    const order = await lockOrderForUpdate(tx, orderId);
    eventId = order.sourceEventId;
    const targetId =
      order.targetType === 'CASE'
        ? order.caseId!
        : order.targetType === 'ASSET'
          ? order.assetId!
          : order.equipmentModelId!;
    const target = await loadTargetById(
      tx,
      order.targetType as 'CASE' | 'ASSET' | 'MODEL_QUANTITY',
      targetId,
      true,
    );
    if (!target) {
      throw new HttpError(
        404,
        'MAINTENANCE_ITEM_NOT_FOUND',
        'Equipamento ou case vinculado à ordem não foi encontrado.',
      );
    }
    const now = new Date();
    await tx
      .update(warehouseMaintenanceOrders)
      .set({
        status: 'RESOLVED',
        resolvedByUserId: actor.userId,
        resolvedByName: actor.name,
        resolvedAt: now,
        resolutionNotes: input.resolutionNotes ?? null,
        returnedFromExternalAt:
          order.maintenanceType === 'EXTERNAL' &&
          !order.returnedFromExternalAt
            ? now
            : order.returnedFromExternalAt,
        updatedAt: now,
      })
      .where(eq(warehouseMaintenanceOrders.id, orderId));

    if (target.targetType !== 'MODEL_QUANTITY') {
      await setTargetPhysicalStatus(
        tx,
        target,
        'DISPONIVEL',
        actor,
        `Ordem de serviço ${order.orderCode} concluída: item liberado para uso.`,
        now,
      );
    }
    await addMaintenanceLog(
      tx,
      orderId,
      'RESOLVED',
      target.targetType === 'MODEL_QUANTITY'
        ? `Manutenção concluída. ${order.quantity} un. de ${target.name} (${target.code}) voltaram a ficar disponíveis para Logística e Armazém.`
        : `Manutenção concluída. ${target.code} voltou a ficar disponível para Logística e Armazém.`,
      input.resolutionNotes ?? null,
      actor,
      now,
    );
  });

  publishMaintenanceUpdate('maintenance.order.resolved', orderId, actor.userId, eventId);
  return getMaintenanceOrderDetail(orderId);
}

export async function discardMaintenanceOrder(
  orderId: string,
  input: MaintenanceDiscardRequest,
  actor: MaintenanceActor,
): Promise<MaintenanceOrderDetail> {
  let eventId: string | null = null;
  await db.transaction(async (tx) => {
    const order = await lockOrderForUpdate(tx, orderId);
    eventId = order.sourceEventId;
    const targetId =
      order.targetType === 'CASE'
        ? order.caseId!
        : order.targetType === 'ASSET'
          ? order.assetId!
          : order.equipmentModelId!;
    const target = await loadTargetById(
      tx,
      order.targetType as 'CASE' | 'ASSET' | 'MODEL_QUANTITY',
      targetId,
      true,
    );
    if (!target) {
      throw new HttpError(
        404,
        'MAINTENANCE_ITEM_NOT_FOUND',
        'Equipamento ou case vinculado à ordem não foi encontrado.',
      );
    }
    const now = new Date();
    await tx
      .update(warehouseMaintenanceOrders)
      .set({
        status: 'DISCARDED',
        resolvedByUserId: actor.userId,
        resolvedByName: actor.name,
        resolvedAt: now,
        resolutionNotes: input.resolutionNotes,
        returnedFromExternalAt:
          order.maintenanceType === 'EXTERNAL' &&
          !order.returnedFromExternalAt
            ? now
            : order.returnedFromExternalAt,
        updatedAt: now,
      })
      .where(eq(warehouseMaintenanceOrders.id, orderId));

    if (target.targetType === 'MODEL_QUANTITY') {
      const newStock = Math.max(
        0,
        (target.stockQuantity ?? 0) - order.quantity,
      );
      await tx
        .update(warehouseItemModels)
        .set({
          bulkStockQuantity: newStock,
          updatedAt: now,
        })
        .where(eq(warehouseItemModels.id, target.id));
    } else {
      await setTargetPhysicalStatus(
        tx,
        target,
        'BAIXADO',
        actor,
        `Baixa pela ordem de serviço ${order.orderCode}: ${input.resolutionNotes}`,
        now,
      );
    }
    await addMaintenanceLog(
      tx,
      orderId,
      'DISCARDED',
      target.targetType === 'MODEL_QUANTITY'
        ? `Baixa de ${order.quantity} un. de ${target.name} pela ordem de serviço ${order.orderCode}. Estoque reduzido para ${Math.max(0, (target.stockQuantity ?? 0) - order.quantity)} un.`
        : `Item baixado/descartado pela ordem de serviço ${order.orderCode}.`,
      input.resolutionNotes,
      actor,
      now,
    );
  });

  publishMaintenanceUpdate('maintenance.order.discarded', orderId, actor.userId, eventId);
  return getMaintenanceOrderDetail(orderId);
}

// ---------------------------------------------------------------------------
// Candidates / lookup / options / providers
// ---------------------------------------------------------------------------

export async function listMaintenanceCandidates(query: {
  search?: string;
  targetType: 'ALL' | 'CASE' | 'ASSET' | 'MODEL_QUANTITY';
  limit: number;
}): Promise<MaintenanceCandidate[]> {
  const results: MaintenanceCandidate[] = [];
  const rawSearch = query.search?.trim() ?? '';
  const normalized = normalizeTextForSearch(rawSearch);
  const pattern = rawSearch ? `%${rawSearch}%` : null;

  if (query.targetType === 'ALL' || query.targetType === 'CASE') {
    const conditions: SQL[] = [
      ne(warehouseCases.status, 'BAIXADO'),
      sql`not exists (select 1 from "warehouse_maintenance_orders" "mo" where "mo"."case_id" = ${warehouseCases.id} and "mo"."status" in ('OPEN', 'IN_PROGRESS'))`,
      sql`not exists (select 1 from "logistics_allocations" "la" where "la"."case_id" = ${warehouseCases.id} and "la"."status" in ('ALOCADO', 'RETIRADO'))`,
    ];
    if (rawSearch) {
      conditions.push(
        or(
          ilike(warehouseCases.caseCode, pattern!),
          warehouseCodeSearchSql(rawSearch, warehouseCases.caseCode),
          ilike(warehouseCaseModels.name, pattern!),
          sql`strpos(${normalizedColumnSql(warehouseCaseModels.name)}, ${normalized}) > 0`,
          ilike(warehouseCases.nickname, pattern!),
        )!,
      );
    }
    const rows = await db
      .select({
        caseRow: warehouseCases,
        model: warehouseCaseModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        unitName: warehouses.name,
        cityName: cities.name,
        stateUf: states.uf,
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
      .where(and(...conditions))
      .orderBy(asc(warehouseCases.caseCode))
      .limit(query.limit);
    for (const row of rows) {
      results.push(
        toCandidate({
          targetType: 'CASE',
          id: row.caseRow.id,
          code: row.caseRow.caseCode,
          name: buildCaseName(row.model.name, row.caseRow.nickname),
          modelId: row.caseRow.caseModelId,
          categoryName: row.categoryName ?? null,
          categoryColor: row.categoryColor ?? null,
          photoPath: row.model.imagePath ?? row.model.thumbPath ?? null,
          status: row.caseRow.status,
          warehouseId: row.caseRow.warehouseId,
          unitName: row.unitName,
          unitCity: row.cityName,
          unitState: row.stateUf,
          parentCaseId: null,
          availableStockQuantity: null,
          stockQuantity: null,
        }),
      );
    }
  }

  if (query.targetType === 'ALL' || query.targetType === 'ASSET') {
    const conditions: SQL[] = [
      ne(warehouseAssets.status, 'BAIXADO'),
      sql`not exists (select 1 from "warehouse_maintenance_orders" "mo" where "mo"."asset_id" = ${warehouseAssets.id} and "mo"."status" in ('OPEN', 'IN_PROGRESS'))`,
      sql`not exists (select 1 from "logistics_allocations" "la" where "la"."asset_id" = ${warehouseAssets.id} and "la"."status" in ('ALOCADO', 'RETIRADO'))`,
    ];
    if (rawSearch) {
      conditions.push(
        or(
          ilike(warehouseAssets.assetCode, pattern!),
          warehouseCodeSearchSql(rawSearch, warehouseAssets.assetCode),
          ilike(warehouseItemModels.name, pattern!),
          sql`strpos(${normalizedColumnSql(warehouseItemModels.name)}, ${normalized}) > 0`,
          ilike(warehouseAssets.serialNumber, pattern!),
        )!,
      );
    }
    const rows = await db
      .select({
        asset: warehouseAssets,
        model: warehouseItemModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        unitName: warehouses.name,
        cityName: cities.name,
        stateUf: states.uf,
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
      .where(and(...conditions))
      .orderBy(asc(warehouseAssets.assetCode))
      .limit(query.limit);
    for (const row of rows) {
      results.push(
        toCandidate({
          targetType: 'ASSET',
          id: row.asset.id,
          code: row.asset.assetCode,
          name: row.model.name,
          modelId: row.asset.itemModelId,
          categoryName: row.categoryName ?? null,
          categoryColor: row.categoryColor ?? null,
          photoPath: row.model.imagePath ?? row.model.thumbPath ?? null,
          status: row.asset.status,
          warehouseId: row.asset.warehouseId,
          unitName: row.unitName,
          unitCity: row.cityName,
          unitState: row.stateUf,
          parentCaseId: row.asset.caseId,
          availableStockQuantity: null,
          stockQuantity: null,
        }),
      );
    }
  }

  if (query.targetType !== 'CASE') {
    const conditions: SQL[] = [
      eq(warehouseItemModels.itemKind, 'EQUIPAMENTO'),
      eq(warehouseItemModels.equipmentMode, 'INDIVIDUAL'),
      eq(warehouseItemModels.trackByAsset, false),
      eq(warehouseItemModels.isActive, true),
    ];
    if (rawSearch) {
      conditions.push(
        or(
          ilike(warehouseItemModels.bulkCode, pattern!),
          warehouseCodeSearchSql(rawSearch, warehouseItemModels.bulkCode),
          ilike(warehouseItemModels.name, pattern!),
          sql`strpos(${normalizedColumnSql(warehouseItemModels.name)}, ${normalized}) > 0`,
          ilike(warehouseItemModels.modelCode, pattern!),
          ilike(warehouseCategories.name, pattern!),
        )!,
      );
    }
    const rows = await db
      .select({
        model: warehouseItemModels,
        categoryName: warehouseCategories.name,
        categoryColor: warehouseCategories.color,
        unitName: warehouses.name,
        cityName: cities.name,
        stateUf: states.uf,
      })
      .from(warehouseItemModels)
      .innerJoin(
        warehouseCategories,
        eq(warehouseCategories.id, warehouseItemModels.categoryId),
      )
      .leftJoin(warehouses, eq(warehouses.id, warehouseItemModels.warehouseId))
      .leftJoin(cities, eq(cities.id, warehouses.addressCityId))
      .leftJoin(states, eq(states.id, warehouses.addressStateId))
      .where(and(...conditions))
      .orderBy(asc(warehouseItemModels.bulkCode))
      .limit(query.limit);
    const availability = await loadQuantityAvailability(
      db,
      rows.map((row) => row.model.id),
    );
    for (const row of rows) {
      const info = availability.get(row.model.id);
      if (!info || info.availableStockQuantity <= 0) continue;
      results.push(
        toCandidate({
          targetType: 'MODEL_QUANTITY',
          id: row.model.id,
          code: row.model.bulkCode ?? '\u2014',
          name: row.model.name,
          modelId: row.model.id,
          categoryName: row.categoryName ?? null,
          categoryColor: row.categoryColor ?? null,
          photoPath: row.model.imagePath ?? row.model.thumbPath ?? null,
          status: 'DISPONIVEL',
          warehouseId: row.model.warehouseId,
          unitName: row.unitName,
          unitCity: row.cityName,
          unitState: row.stateUf,
          parentCaseId: null,
          availableStockQuantity: info.availableStockQuantity,
          stockQuantity: info.stockQuantity,
        }),
      );
    }
  }

  return results
    .sort((left, right) => left.code.localeCompare(right.code))
    .slice(0, query.limit);
}

export async function lookupMaintenanceItem(
  code: string,
): Promise<MaintenanceCandidate> {
  let target = await loadTargetByCode(db, code);
  if (!target) {
    const quantityInfo = await resolveQuantityModelByName(db, code);
    if (quantityInfo) {
      target = await loadTargetById(
        db,
        'MODEL_QUANTITY',
        quantityInfo.id,
        false,
      );
    }
  }
  if (!target) {
    throw new HttpError(
      404,
      'MAINTENANCE_ITEM_NOT_FOUND',
      `Código '${code}' não encontrado entre equipamentos e cases do Armazém.`,
    );
  }
  await assertTargetEligibleForManualOrder(db, target);
  return toCandidate(target);
}

export async function listMaintenanceProviders(query: {
  q?: string;
  limit: number;
}): Promise<MaintenancePersonSummary[]> {
  const conditions: SQL[] = [eq(people.isActive, true)];
  if (query.q) {
    const pattern = `%${query.q}%`;
    const normalized = normalizeTextForSearch(query.q);
    conditions.push(
      or(
        ilike(people.name, pattern),
        ilike(people.tradeName, pattern),
        ilike(people.legalName, pattern),
        ilike(people.cpf, pattern),
        ilike(people.cnpj, pattern),
        ilike(people.email, pattern),
        sql`strpos(${normalizedColumnSql(people.name)}, ${normalized}) > 0`,
        sql`strpos(${normalizedColumnSql(people.tradeName)}, ${normalized}) > 0`,
        sql`strpos(${normalizedColumnSql(people.legalName)}, ${normalized}) > 0`,
      )!,
    );
  }
  const rows = await db
    .select({
      id: people.id,
      isPf: people.isPf,
      isPj: people.isPj,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      cpf: people.cpf,
      cnpj: people.cnpj,
      email: people.email,
      phones: people.phones,
    })
    .from(people)
    .where(and(...conditions))
    .orderBy(
      sql`lower(coalesce(${people.tradeName}, ${people.name}, ${people.legalName}, ''))`,
    )
    .limit(query.limit);
  return rows
    .map((row) => toPersonSummary(row))
    .filter((item): item is MaintenancePersonSummary => item !== null);
}

export async function getMaintenanceOptions(): Promise<MaintenanceOptionsResponse> {
  const allUnits = await db
    .select({
      id: warehouses.id,
      name: warehouses.name,
      costCenterCode: warehouses.costCenterCode,
      unitType: warehouses.unitType,
      isActive: warehouses.isActive,
      isCostCenter: warehouses.isCostCenter,
    })
    .from(warehouses)
    .orderBy(
      sql`case when ${warehouses.unitType} = 'MATRIZ' then 0 else 1 end`,
      asc(warehouses.name),
    );
  const costCenters = allUnits
    .filter((row) => row.isCostCenter && row.isActive)
    .map((row) => ({
      id: row.id,
      name: row.name,
      costCenterCode: row.costCenterCode,
      unitType: row.unitType as 'MATRIZ' | 'FILIAL' | 'UNIDADE',
      isActive: row.isActive,
    }));
  return {
    costCenters,
    units: allUnits.map((row) => ({
      id: row.id,
      name: row.name,
      unitType: row.unitType as 'MATRIZ' | 'FILIAL' | 'UNIDADE',
      isActive: row.isActive,
    })),
  };
}

export { toMaintenanceOrder };
