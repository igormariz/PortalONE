import type { CompanyUnitType } from '@portalone/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../../db/client.js';
import {
  logisticsAllocations,
  userCompanyUnitPermissions,
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseItemModels,
  warehouses,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';

export type WarehouseUnitContext = {
  unitId: string;
  unitName: string;
  unitType: CompanyUnitType;
  hasWarehouse: boolean;
};

declare module 'fastify' {
  interface FastifyRequest {
    warehouseUnitContext?: WarehouseUnitContext;
  }
}

const unitIdSchema = z.uuid();

function readUnitId(
  rawValue: unknown,
  source: 'query' | 'header',
): string | undefined {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return undefined;
  }
  if (Array.isArray(rawValue)) {
    if (rawValue.length > 1) {
      throw new HttpError(
        400,
        'WAREHOUSE_UNIT_INVALID',
        'Informe apenas uma unidade de armazém.',
      );
    }
    rawValue = rawValue[0];
  }
  if (typeof rawValue !== 'string') {
    throw new HttpError(
      400,
      'WAREHOUSE_UNIT_INVALID',
      source === 'header'
        ? 'Cabeçalho x-warehouse-unit-id inválido.'
        : 'Unidade de armazém inválida.',
    );
  }
  const parsed = unitIdSchema.safeParse(rawValue.trim());
  if (!parsed.success) {
    throw new HttpError(
      400,
      'WAREHOUSE_UNIT_INVALID',
      source === 'header'
        ? 'Cabeçalho x-warehouse-unit-id inválido.'
        : 'Unidade de armazém inválida.',
    );
  }
  return parsed.data;
}

export async function resolveWarehouseUnitContext(
  userId: string,
  rawQueryUnitId: unknown,
  rawHeaderUnitId: unknown,
): Promise<WarehouseUnitContext> {
  const queryUnitId = readUnitId(rawQueryUnitId, 'query');
  const headerUnitId = readUnitId(rawHeaderUnitId, 'header');
  if (queryUnitId && headerUnitId && queryUnitId !== headerUnitId) {
    throw new HttpError(
      400,
      'WAREHOUSE_UNIT_SELECTION_REQUIRED',
      'Informe apenas uma unidade de armazém por requisição.',
    );
  }
  const requestedUnitId = queryUnitId ?? headerUnitId;

  const linkedRows = await db
    .select({
      unitId: warehouses.id,
      unitName: warehouses.name,
      unitType: warehouses.unitType,
      hasWarehouse: warehouses.hasWarehouse,
    })
    .from(userCompanyUnitPermissions)
    .innerJoin(warehouses, eq(warehouses.id, userCompanyUnitPermissions.unitId))
    .where(
      and(
        eq(userCompanyUnitPermissions.userId, userId),
        eq(userCompanyUnitPermissions.canAccessWarehouse, true),
        eq(warehouses.isActive, true),
        eq(warehouses.hasWarehouse, true),
      ),
    )
    .orderBy(
      sql`case when ${warehouses.unitType} = 'MATRIZ' then 0 else 1 end`,
      asc(warehouses.name),
    );

  if (linkedRows.length === 0) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_REQUIRED',
      'Seu usuário não está vinculado a nenhuma unidade de armazém.',
    );
  }

  if (requestedUnitId) {
    const found = linkedRows.find((row) => row.unitId === requestedUnitId);
    if (!found) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Você não possui acesso a esta unidade de armazém.',
      );
    }
    return {
      unitId: found.unitId,
      unitName: found.unitName,
      unitType: found.unitType as CompanyUnitType,
      hasWarehouse: found.hasWarehouse,
    };
  }

  if (linkedRows.length > 1) {
    throw new HttpError(
      400,
      'WAREHOUSE_UNIT_SELECTION_REQUIRED',
      'Selecione uma unidade de armazém para continuar.',
    );
  }

  const only = linkedRows[0]!;
  return {
    unitId: only.unitId,
    unitName: only.unitName,
    unitType: only.unitType as CompanyUnitType,
    hasWarehouse: only.hasWarehouse,
  };
}

export async function resolveWarehouseUnitContextFromRequest(
  request: FastifyRequest,
): Promise<WarehouseUnitContext> {
  if (request.warehouseUnitContext) {
    return request.warehouseUnitContext;
  }
  const auth = request.auth;
  if (!auth) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Autenticação obrigatória.');
  }
  const query = (request.query ?? {}) as Record<string, unknown>;
  const headers = request.headers as Record<string, unknown>;
  const context = await resolveWarehouseUnitContext(
    auth.user.id,
    query.unitId,
    headers['x-warehouse-unit-id'],
  );
  request.warehouseUnitContext = context;
  return context;
}

export function getWarehouseUnitContext(
  request: FastifyRequest,
): WarehouseUnitContext {
  if (!request.warehouseUnitContext) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_REQUIRED',
      'Selecione uma unidade de armazém para continuar.',
    );
  }
  return request.warehouseUnitContext;
}

export async function assertPhysicalEntityInWarehouseUnit(
  input: { assetId?: string | null; caseId?: string | null },
  unitId: string,
): Promise<void> {
  if (input.assetId) {
    const [row] = await db
      .select({ warehouseId: warehouseAssets.warehouseId })
      .from(warehouseAssets)
      .where(eq(warehouseAssets.id, input.assetId))
      .limit(1);
    if (!row) {
      throw new HttpError(
        404,
        'WAREHOUSE_ASSET_NOT_FOUND',
        'Equipamento não encontrado.',
      );
    }
    if (row.warehouseId && row.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Este equipamento pertence a outra unidade de armazém.',
      );
    }
  }
  if (input.caseId) {
    const [row] = await db
      .select({ warehouseId: warehouseCases.warehouseId })
      .from(warehouseCases)
      .where(eq(warehouseCases.id, input.caseId))
      .limit(1);
    if (!row) {
      throw new HttpError(
        404,
        'WAREHOUSE_CASE_NOT_FOUND',
        'Case não encontrado.',
      );
    }
    if (row.warehouseId && row.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Este case pertence a outra unidade de armazém.',
      );
    }
  }
}

export async function assertAllocationInWarehouseUnit(
  allocationId: string,
  unitId: string,
): Promise<void> {
  const [row] = await db
    .select({
      assetWarehouseId: warehouseAssets.warehouseId,
      caseWarehouseId: warehouseCases.warehouseId,
    })
    .from(logisticsAllocations)
    .leftJoin(
      warehouseAssets,
      eq(warehouseAssets.id, logisticsAllocations.assetId),
    )
    .leftJoin(
      warehouseCases,
      eq(warehouseCases.id, logisticsAllocations.caseId),
    )
    .where(eq(logisticsAllocations.id, allocationId))
    .limit(1);
  if (!row) {
    throw new HttpError(
      404,
      'LOGISTICS_ALLOCATION_NOT_FOUND',
      'Alocação não encontrada.',
    );
  }
  const warehouseId = row.assetWarehouseId ?? row.caseWarehouseId;
  if (warehouseId && warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este item pertence a outra unidade de armazém.',
    );
  }
}

export async function assertItemModelInWarehouseUnit(
  itemModelId: string,
  unitId: string,
): Promise<void> {
  const [row] = await db
    .select({ warehouseId: warehouseItemModels.warehouseId })
    .from(warehouseItemModels)
    .where(eq(warehouseItemModels.id, itemModelId))
    .limit(1);
  if (!row) {
    throw new HttpError(
      404,
      'WAREHOUSE_ITEM_MODEL_NOT_FOUND',
      'Modelo de equipamento não encontrado.',
    );
  }
  if (row.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este modelo de equipamento pertence a outra unidade de armazém.',
    );
  }
}

export async function assertCaseModelInWarehouseUnit(
  caseModelId: string,
  unitId: string,
): Promise<void> {
  const [row] = await db
    .select({ warehouseId: warehouseCaseModels.warehouseId })
    .from(warehouseCaseModels)
    .where(eq(warehouseCaseModels.id, caseModelId))
    .limit(1);
  if (!row) {
    throw new HttpError(
      404,
      'WAREHOUSE_CASE_MODEL_NOT_FOUND',
      'Modelo de case não encontrado.',
    );
  }
  if (row.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este modelo de case pertence a outra unidade de armazém.',
    );
  }
}

export async function assertAssetInWarehouseUnit(
  assetId: string,
  unitId: string,
): Promise<void> {
  const [row] = await db
    .select({ warehouseId: warehouseAssets.warehouseId })
    .from(warehouseAssets)
    .where(eq(warehouseAssets.id, assetId))
    .limit(1);
  if (!row) {
    throw new HttpError(
      404,
      'WAREHOUSE_ASSET_NOT_FOUND',
      'Equipamento não encontrado.',
    );
  }
  if (row.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este equipamento não pertence à unidade de armazém selecionada.',
    );
  }
}

export async function assertCaseInWarehouseUnit(
  caseId: string,
  unitId: string,
): Promise<void> {
  const [row] = await db
    .select({ warehouseId: warehouseCases.warehouseId })
    .from(warehouseCases)
    .where(eq(warehouseCases.id, caseId))
    .limit(1);
  if (!row) {
    throw new HttpError(
      404,
      'WAREHOUSE_CASE_NOT_FOUND',
      'Case não encontrado.',
    );
  }
  if (row.warehouseId !== unitId) {
    throw new HttpError(
      403,
      'WAREHOUSE_UNIT_FORBIDDEN',
      'Este case não pertence à unidade de armazém selecionada.',
    );
  }
}
