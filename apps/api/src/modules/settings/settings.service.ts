import type {
  PersonCategory,
  PersonCategoryCreateRequest,
  PersonCategoryUpdateRequest,
  VenueType,
  VenueTypeCreateRequest,
  VenueTypeUpdateRequest,
} from '@portalone/shared';
import { count, eq } from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  personCategories,
  personCategoryLinks,
  venueTypes,
  venues,
} from '../../db/schema/index.js';
import {
  catalogReferenceSlugBase,
  compareCatalogReferenceNamesPtBr,
  uniqueCatalogReferenceSlug,
} from '../../lib/catalog-reference.js';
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

type ReferenceOrderExecutor = Pick<typeof db, 'select' | 'update'>;

async function resequencePersonCategorySortOrders(
  executor: ReferenceOrderExecutor,
): Promise<void> {
  const rows = await executor
    .select({ id: personCategories.id, name: personCategories.name })
    .from(personCategories);
  const sorted = [...rows].sort(compareCatalogReferenceNamesPtBr);

  for (let index = 0; index < sorted.length; index += 1) {
    const row = sorted[index];
    if (!row) continue;

    await executor
      .update(personCategories)
      .set({ sortOrder: (index + 1) * 10 })
      .where(eq(personCategories.id, row.id));
  }
}

async function resequenceVenueTypeSortOrders(
  executor: ReferenceOrderExecutor,
): Promise<void> {
  const rows = await executor
    .select({ id: venueTypes.id, name: venueTypes.name })
    .from(venueTypes);
  const sorted = [...rows].sort(compareCatalogReferenceNamesPtBr);

  for (let index = 0; index < sorted.length; index += 1) {
    const row = sorted[index];
    if (!row) continue;

    await executor
      .update(venueTypes)
      .set({ sortOrder: (index + 1) * 10 })
      .where(eq(venueTypes.id, row.id));
  }
}

export async function listPersonCategories(): Promise<PersonCategory[]> {
  const rows = await db.select().from(personCategories);

  return rows.map(toCategory).sort(compareCatalogReferenceNamesPtBr);
}

export async function createPersonCategory(
  input: PersonCategoryCreateRequest,
): Promise<PersonCategory> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({
          slug: personCategories.slug,
          sortOrder: personCategories.sortOrder,
        })
        .from(personCategories);
      const usedSlugs = new Set(existing.map((row) => row.slug));
      const slug = uniqueCatalogReferenceSlug(
        catalogReferenceSlugBase(input.name, 'classificacao'),
        usedSlugs,
      );
      const nextSortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 10;

      const [created] = await tx
        .insert(personCategories)
        .values({
          slug,
          name: input.name,
          isActive: input.isActive ?? true,
          sortOrder: nextSortOrder,
        })
        .returning();

      if (!created) {
        throw new Error('Unable to create person category');
      }

      await resequencePersonCategorySortOrders(tx);

      const [finalRow] = await tx
        .select()
        .from(personCategories)
        .where(eq(personCategories.id, created.id))
        .limit(1);

      return toCategory(finalRow ?? created);
    });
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
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(personCategories)
        .where(eq(personCategories.id, categoryId))
        .limit(1);

      if (!existing) {
        throw new HttpError(
          404,
          'CATEGORY_NOT_FOUND',
          'Classificação não encontrada.',
        );
      }

      if (existing.isSystem && input.isActive === false) {
        throw new HttpError(
          409,
          'SYSTEM_CATEGORY',
          'Classificações padrão do sistema não podem ser desativadas.',
        );
      }

      const updates: Partial<typeof personCategories.$inferInsert> = {
        updatedAt: new Date(),
      };
      const nameChanged =
        input.name !== undefined && input.name !== existing.name;

      if (input.name !== undefined) {
        updates.name = input.name;
      }

      if (input.isActive !== undefined) {
        updates.isActive = input.isActive;
      }

      if (nameChanged && input.name !== undefined && !existing.isSystem) {
        const rows = await tx
          .select({ id: personCategories.id, slug: personCategories.slug })
          .from(personCategories);
        const usedSlugs = new Set(
          rows.filter((row) => row.id !== categoryId).map((row) => row.slug),
        );
        updates.slug = uniqueCatalogReferenceSlug(
          catalogReferenceSlugBase(input.name, 'classificacao'),
          usedSlugs,
        );
      }

      await tx
        .update(personCategories)
        .set(updates)
        .where(eq(personCategories.id, categoryId));

      await resequencePersonCategorySortOrders(tx);

      const [updated] = await tx
        .select()
        .from(personCategories)
        .where(eq(personCategories.id, categoryId))
        .limit(1);

      if (!updated) {
        throw new HttpError(
          404,
          'CATEGORY_NOT_FOUND',
          'Classificação não encontrada.',
        );
      }

      return toCategory(updated);
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }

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
  const rows = await db.select().from(venueTypes);

  return rows.map(toVenueType).sort(compareCatalogReferenceNamesPtBr);
}

export async function createVenueType(
  input: VenueTypeCreateRequest,
): Promise<VenueType> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({
          slug: venueTypes.slug,
          sortOrder: venueTypes.sortOrder,
        })
        .from(venueTypes);
      const usedSlugs = new Set(existing.map((row) => row.slug));
      const slug = uniqueCatalogReferenceSlug(
        catalogReferenceSlugBase(input.name, 'tipo-de-local'),
        usedSlugs,
      );
      const nextSortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 10;

      const [created] = await tx
        .insert(venueTypes)
        .values({
          slug,
          name: input.name,
          isActive: input.isActive ?? true,
          sortOrder: nextSortOrder,
        })
        .returning();

      if (!created) {
        throw new Error('Unable to create venue type');
      }

      await resequenceVenueTypeSortOrders(tx);

      const [finalRow] = await tx
        .select()
        .from(venueTypes)
        .where(eq(venueTypes.id, created.id))
        .limit(1);

      return toVenueType(finalRow ?? created);
    });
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
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(venueTypes)
        .where(eq(venueTypes.id, venueTypeId))
        .limit(1);

      if (!existing) {
        throw new HttpError(
          404,
          'VENUE_TYPE_NOT_FOUND',
          'Tipo de local não encontrado.',
        );
      }

      const updates: Partial<typeof venueTypes.$inferInsert> = {
        updatedAt: new Date(),
      };
      const nameChanged =
        input.name !== undefined && input.name !== existing.name;

      if (input.name !== undefined) {
        updates.name = input.name;
      }

      if (input.isActive !== undefined) {
        updates.isActive = input.isActive;
      }

      if (nameChanged && input.name !== undefined) {
        const rows = await tx
          .select({ id: venueTypes.id, slug: venueTypes.slug })
          .from(venueTypes);
        const usedSlugs = new Set(
          rows.filter((row) => row.id !== venueTypeId).map((row) => row.slug),
        );
        updates.slug = uniqueCatalogReferenceSlug(
          catalogReferenceSlugBase(input.name, 'tipo-de-local'),
          usedSlugs,
        );
      }

      await tx
        .update(venueTypes)
        .set(updates)
        .where(eq(venueTypes.id, venueTypeId));

      await resequenceVenueTypeSortOrders(tx);

      const [updated] = await tx
        .select()
        .from(venueTypes)
        .where(eq(venueTypes.id, venueTypeId))
        .limit(1);

      if (!updated) {
        throw new HttpError(
          404,
          'VENUE_TYPE_NOT_FOUND',
          'Tipo de local não encontrado.',
        );
      }

      return toVenueType(updated);
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }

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
