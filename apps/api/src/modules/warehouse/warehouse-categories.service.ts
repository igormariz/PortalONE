import type {
  WarehouseCategory,
  WarehouseCategoryCreateRequest,
  WarehouseCategoryUpdateRequest,
} from '@portalone/shared';
import { and, asc, eq, gt } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { warehouseCategories, warehouseCodeCounters } from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { getCategoryOrThrow } from './warehouse-shared.service.js';

function toCategory(row: typeof warehouseCategories.$inferSelect): WarehouseCategory {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    color: row.color,
    description: row.description,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizePrefix(prefix: string): string {
  return prefix.trim().toUpperCase().replace(/\s+/g, '');
}

function mapCategoryError(error: unknown): never {
  if (getPostgresErrorCode(error) === '23505') {
    throw new HttpError(
      409,
      'WAREHOUSE_CATEGORY_DUPLICATE',
      'Já existe uma categoria com este nome ou prefixo.',
    );
  }
  throw error;
}

export async function listWarehouseCategories(): Promise<WarehouseCategory[]> {
  const rows = await db
    .select()
    .from(warehouseCategories)
    .orderBy(asc(warehouseCategories.name));
  return rows.map(toCategory);
}

export async function getWarehouseCategory(id: string): Promise<WarehouseCategory> {
  return toCategory(await getCategoryOrThrow(db, id));
}

export async function createWarehouseCategory(
  input: WarehouseCategoryCreateRequest,
): Promise<WarehouseCategory> {
  try {
    const [created] = await db
      .insert(warehouseCategories)
      .values({
        name: input.name,
        prefix: normalizePrefix(input.prefix),
        color: input.color,
        description: input.description ?? null,
        updatedAt: new Date(),
      })
      .returning();

    if (!created) {
      throw new Error('Unable to create warehouse category');
    }

    return toCategory(created);
  } catch (error) {
    mapCategoryError(error);
  }
}

export async function updateWarehouseCategory(
  id: string,
  input: WarehouseCategoryUpdateRequest,
): Promise<WarehouseCategory> {
  const existing = await getCategoryOrThrow(db, id);
  const nextPrefix = input.prefix ? normalizePrefix(input.prefix) : existing.prefix;

  if (nextPrefix !== existing.prefix) {
    const [usedCounter] = await db
      .select({ scope: warehouseCodeCounters.scope })
      .from(warehouseCodeCounters)
      .where(
        and(
          eq(warehouseCodeCounters.categoryId, id),
          gt(warehouseCodeCounters.lastNumber, 0),
        ),
      )
      .limit(1);

    if (usedCounter) {
      throw new HttpError(
        409,
        'CATEGORY_PREFIX_LOCKED',
        'O prefixo desta categoria já foi usado para gerar equipamentos ou cases e não pode ser alterado.',
      );
    }
  }

  try {
    const [updated] = await db
      .update(warehouseCategories)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.prefix !== undefined ? { prefix: nextPrefix } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(warehouseCategories.id, id))
      .returning();

    if (!updated) {
      throw new HttpError(
        404,
        'WAREHOUSE_CATEGORY_NOT_FOUND',
        'Categoria do armazém não encontrada.',
      );
    }

    return toCategory(updated);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    mapCategoryError(error);
  }
}

export async function setWarehouseCategoryActive(
  id: string,
  isActive: boolean,
): Promise<WarehouseCategory> {
  await getCategoryOrThrow(db, id);
  const [updated] = await db
    .update(warehouseCategories)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(warehouseCategories.id, id))
    .returning();

  if (!updated) {
    throw new HttpError(
      404,
      'WAREHOUSE_CATEGORY_NOT_FOUND',
      'Categoria do armazém não encontrada.',
    );
  }

  return toCategory(updated);
}
