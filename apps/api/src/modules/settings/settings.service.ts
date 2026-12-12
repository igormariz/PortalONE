import type {
  PersonCategory,
  PersonCategoryCreateRequest,
  PersonCategoryUpdateRequest,
  VenueType,
  VenueTypeCreateRequest,
  VenueTypeUpdateRequest,
} from '@portalone/shared';
import { asc, count, eq } from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  personCategories,
  personCategoryLinks,
  venueTypes,
  venues,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';

function toCategory(row: typeof personCategories.$inferSelect): PersonCategory {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    isSystem: row.isSystem,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toVenueType(row: typeof venueTypes.$inferSelect): VenueType {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listPersonCategories(): Promise<PersonCategory[]> {
  const rows = await db
    .select()
    .from(personCategories)
    .orderBy(asc(personCategories.sortOrder), asc(personCategories.name));

  return rows.map(toCategory);
}

export async function createPersonCategory(
  input: PersonCategoryCreateRequest,
): Promise<PersonCategory> {
  try {
    const [created] = await db
      .insert(personCategories)
      .values({
        slug: input.slug,
        name: input.name,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      })
      .returning();

    if (!created) {
      throw new Error('Unable to create person category');
    }

    return toCategory(created);
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'CATEGORY_SLUG_IN_USE',
        'Já existe uma classificação com este identificador.',
      );
    }

    throw error;
  }
}

export async function updatePersonCategory(
  categoryId: string,
  input: PersonCategoryUpdateRequest,
): Promise<PersonCategory> {
  const updates: {
    name?: string;
    isActive?: boolean;
    sortOrder?: number;
    updatedAt: Date;
  } = { updatedAt: new Date() };

  if (input.name !== undefined) {
    updates.name = input.name;
  }

  if (input.isActive !== undefined) {
    updates.isActive = input.isActive;
  }

  if (input.sortOrder !== undefined) {
    updates.sortOrder = input.sortOrder;
  }

  const [updated] = await db
    .update(personCategories)
    .set(updates)
    .where(eq(personCategories.id, categoryId))
    .returning();

  if (!updated) {
    throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Classificação não encontrada.');
  }

  return toCategory(updated);
}

export async function deletePersonCategory(
  categoryId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [category] = await db
    .select()
    .from(personCategories)
    .where(eq(personCategories.id, categoryId))
    .limit(1);

  if (!category) {
    throw new HttpError(404, 'CATEGORY_NOT_FOUND', 'Classificação não encontrada.');
  }

  if (category.isSystem) {
    throw new HttpError(
      409,
      'SYSTEM_CATEGORY',
      'Classificações padrão do sistema não podem ser excluídas.',
    );
  }

  const [usage] = await db
    .select({ value: count() })
    .from(personCategoryLinks)
    .where(eq(personCategoryLinks.categoryId, categoryId));

  if ((usage?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir a classificação '${category.name}' porque está vinculada a ${Number(usage?.value ?? 0)} pessoa(s).`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(personCategories).where(eq(personCategories.id, categoryId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'settings',
        entityType: 'person_category',
        entityId: category.id,
        snapshot: { id: category.id, slug: category.slug, name: category.name },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir a classificação '${category.name}' porque está vinculada a pessoas.`,
      );
    }

    throw error;
  }
}

export async function listVenueTypes(): Promise<VenueType[]> {
  const rows = await db
    .select()
    .from(venueTypes)
    .orderBy(asc(venueTypes.sortOrder), asc(venueTypes.name));

  return rows.map(toVenueType);
}

export async function createVenueType(
  input: VenueTypeCreateRequest,
): Promise<VenueType> {
  try {
    const [created] = await db
      .insert(venueTypes)
      .values({
        slug: input.slug,
        name: input.name,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      })
      .returning();

    if (!created) {
      throw new Error('Unable to create venue type');
    }

    return toVenueType(created);
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'VENUE_TYPE_SLUG_IN_USE',
        'Já existe um tipo de local com este identificador.',
      );
    }

    throw error;
  }
}

export async function updateVenueType(
  venueTypeId: string,
  input: VenueTypeUpdateRequest,
): Promise<VenueType> {
  const updates: {
    name?: string;
    isActive?: boolean;
    sortOrder?: number;
    updatedAt: Date;
  } = { updatedAt: new Date() };

  if (input.name !== undefined) {
    updates.name = input.name;
  }

  if (input.isActive !== undefined) {
    updates.isActive = input.isActive;
  }

  if (input.sortOrder !== undefined) {
    updates.sortOrder = input.sortOrder;
  }

  const [updated] = await db
    .update(venueTypes)
    .set(updates)
    .where(eq(venueTypes.id, venueTypeId))
    .returning();

  if (!updated) {
    throw new HttpError(404, 'VENUE_TYPE_NOT_FOUND', 'Tipo de local não encontrado.');
  }

  return toVenueType(updated);
}

export async function deleteVenueType(
  venueTypeId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [venueType] = await db
    .select()
    .from(venueTypes)
    .where(eq(venueTypes.id, venueTypeId))
    .limit(1);

  if (!venueType) {
    throw new HttpError(404, 'VENUE_TYPE_NOT_FOUND', 'Tipo de local não encontrado.');
  }

  const [usage] = await db
    .select({ value: count() })
    .from(venues)
    .where(eq(venues.venueTypeId, venueTypeId));

  if ((usage?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o tipo de local '${venueType.name}' porque existem ${Number(usage?.value ?? 0)} local(is) vinculado(s).`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(venueTypes).where(eq(venueTypes.id, venueTypeId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'settings',
        entityType: 'venue_type',
        entityId: venueType.id,
        snapshot: { id: venueType.id, slug: venueType.slug, name: venueType.name },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o tipo de local '${venueType.name}' porque existem locais vinculados.`,
      );
    }

    throw error;
  }
}
