import {
  formatJobFunctionLabel,
  type GeneralSettings,
  type GeneralSettingsUpdateRequest,
  type PersonCategory,
  type PersonCategoryCreateRequest,
  type PersonCategoryUpdateRequest,
  type UserJobFunction,
  type UserJobFunctionCreateRequest,
  type UserJobFunctionUpdateRequest,
  type UserJobFunctionsQuery,
  type UserJobRole,
  type UserJobRoleCreateRequest,
  type UserJobRolesQuery,
  type UserJobRoleUpdateRequest,
  type VenueType,
  type VenueTypeCreateRequest,
  type VenueTypeUpdateRequest,
} from '@portalone/shared';
import { and, asc, count, eq } from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  personCategories,
  personCategoryLinks,
  systemSettings,
  userJobFunctionAssignments,
  userJobFunctions,
  userJobRoles,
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

function toUserJobRole(row: typeof userJobRoles.$inferSelect): UserJobRole {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sortOrder: row.sortOrder,
    isSystem: row.isSystem,
    isActive: row.isActive,
    isTechnicalExecution: row.isTechnicalExecution,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function compareUserJobFunctions(
  left: Pick<UserJobFunction, 'roleName' | 'level'>,
  right: Pick<UserJobFunction, 'roleName' | 'level'>,
): number {
  const byRoleName = compareCatalogReferenceNamesPtBr(
    { name: left.roleName },
    { name: right.roleName },
  );

  if (byRoleName !== 0) {
    return byRoleName;
  }

  return left.level - right.level;
}

export function toUserJobFunction(
  row: typeof userJobFunctions.$inferSelect,
  role: typeof userJobRoles.$inferSelect,
): UserJobFunction {
  return {
    id: row.id,
    roleId: role.id,
    roleName: role.name,
    roleSlug: role.slug,
    roleIsActive: role.isActive,
    roleIsSystem: role.isSystem,
    level: row.level,
    label: formatJobFunctionLabel(role.name, row.level),
    fixedFeeCents: row.fixedFeeCents,
    travelExtraCents: row.travelExtraCents,
    fixedDatesPerMonth: row.fixedDatesPerMonth,
    mission: row.mission,
    technicalRequirements: row.technicalRequirements,
    mainResponsibilities: row.mainResponsibilities,
    behavioralCompetencies: row.behavioralCompetencies,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getGeneralSettings(): Promise<GeneralSettings> {
  await db.insert(systemSettings).values({ id: 1 }).onConflictDoNothing();

  const [row] = await db
    .select({
      coordinatorAllowCustomDatetime: systemSettings.coordinatorAllowCustomDatetime,
      companyCnpj: systemSettings.companyCnpj,
      companyLegalName: systemSettings.companyLegalName,
    })
    .from(systemSettings)
    .where(eq(systemSettings.id, 1))
    .limit(1);

  return {
    coordinatorAllowCustomDatetime: row?.coordinatorAllowCustomDatetime ?? true,
    companyCnpj: row?.companyCnpj ?? '',
    companyLegalName: row?.companyLegalName ?? '',
  };
}

export async function updateGeneralSettings(
  input: GeneralSettingsUpdateRequest,
  actorUserId: string,
): Promise<GeneralSettings> {
  await db.transaction(async (tx) => {
    await tx.insert(systemSettings).values({ id: 1 }).onConflictDoNothing();
    const updates: Partial<typeof systemSettings.$inferInsert> = {
      updatedAt: new Date(),
      updatedByUserId: actorUserId,
    };
    if (input.coordinatorAllowCustomDatetime !== undefined) {
      updates.coordinatorAllowCustomDatetime =
        input.coordinatorAllowCustomDatetime;
    }
    if (input.companyCnpj !== undefined) {
      updates.companyCnpj = input.companyCnpj;
    }
    if (input.companyLegalName !== undefined) {
      updates.companyLegalName = input.companyLegalName;
    }
    await tx
      .update(systemSettings)
      .set(updates)
      .where(eq(systemSettings.id, 1));
  });

  return getGeneralSettings();
}

async function assertJobRoleUsableForFunction(
  roleId: string,
): Promise<typeof userJobRoles.$inferSelect> {
  const [role] = await db
    .select()
    .from(userJobRoles)
    .where(eq(userJobRoles.id, roleId))
    .limit(1);

  if (!role) {
    throw new HttpError(
      400,
      'INVALID_JOB_ROLE',
      'Cargo informado não existe.',
    );
  }

  if (!role.isActive) {
    throw new HttpError(
      400,
      'JOB_ROLE_INACTIVE',
      'Não é possível criar funções para um cargo inativo.',
    );
  }

  return role;
}

export async function listUserJobFunctions(
  query: UserJobFunctionsQuery = {},
): Promise<UserJobFunction[]> {
  const conditions = [];

  if (query.activeOnly) {
    conditions.push(eq(userJobFunctions.isActive, true));
  }

  if (query.roleId) {
    conditions.push(eq(userJobFunctions.roleId, query.roleId));
  }

  const rows = await db
    .select({
      jobFunction: userJobFunctions,
      role: userJobRoles,
    })
    .from(userJobFunctions)
    .innerJoin(userJobRoles, eq(userJobRoles.id, userJobFunctions.roleId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(userJobFunctions.level));

  return rows
    .map((row) => toUserJobFunction(row.jobFunction, row.role))
    .sort(compareUserJobFunctions);
}

export async function createUserJobFunction(
  input: UserJobFunctionCreateRequest,
): Promise<UserJobFunction> {
  const role = await assertJobRoleUsableForFunction(input.roleId);

  try {
    const [created] = await db
      .insert(userJobFunctions)
      .values({
        roleId: input.roleId,
        level: input.level,
        fixedFeeCents: input.fixedFeeCents,
        travelExtraCents: input.travelExtraCents,
        fixedDatesPerMonth: input.fixedDatesPerMonth,
        mission: input.mission,
        technicalRequirements: input.technicalRequirements,
        mainResponsibilities: input.mainResponsibilities,
        behavioralCompetencies: input.behavioralCompetencies,
        isActive: input.isActive,
      })
      .returning();

    if (!created) {
      throw new Error('Unable to create user job function');
    }

    return toUserJobFunction(created, role);
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'JOB_FUNCTION_DUPLICATE',
        'Já existe uma função cadastrada para este cargo e nível.',
      );
    }

    throw error;
  }
}

export async function updateUserJobFunction(
  jobFunctionId: string,
  input: UserJobFunctionUpdateRequest,
): Promise<UserJobFunction> {
  const [existing] = await db
    .select()
    .from(userJobFunctions)
    .where(eq(userJobFunctions.id, jobFunctionId))
    .limit(1);

  if (!existing) {
    throw new HttpError(
      404,
      'JOB_FUNCTION_NOT_FOUND',
      'Função de usuário não encontrada.',
    );
  }

  const [existingRole] = await db
    .select()
    .from(userJobRoles)
    .where(eq(userJobRoles.id, existing.roleId))
    .limit(1);

  if (!existingRole) {
    throw new Error('Job role for existing job function was not found');
  }

  let targetRole = existingRole;
  const roleChanged =
    input.roleId !== undefined && input.roleId !== existing.roleId;

  if (roleChanged) {
    const [usage] = await db
      .select({ value: count() })
      .from(userJobFunctionAssignments)
      .where(eq(userJobFunctionAssignments.jobFunctionId, jobFunctionId));

    if (Number(usage?.value ?? 0) > 0) {
      throw new HttpError(
        409,
        'JOB_FUNCTION_ROLE_LOCKED',
        'Não é possível alterar o cargo de uma função que possui usuários vinculados.',
      );
    }

    if (!input.roleId) {
      throw new Error('Role id is required when changing job function role');
    }
    targetRole = await assertJobRoleUsableForFunction(input.roleId);
  }

  const updates: Partial<typeof userJobFunctions.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (roleChanged) updates.roleId = targetRole.id;
  if (input.level !== undefined) updates.level = input.level;
  if (input.fixedFeeCents !== undefined) updates.fixedFeeCents = input.fixedFeeCents;
  if (input.travelExtraCents !== undefined) {
    updates.travelExtraCents = input.travelExtraCents;
  }
  if (input.fixedDatesPerMonth !== undefined) {
    updates.fixedDatesPerMonth = input.fixedDatesPerMonth;
  }
  if (input.mission !== undefined) updates.mission = input.mission;
  if (input.technicalRequirements !== undefined) {
    updates.technicalRequirements = input.technicalRequirements;
  }
  if (input.mainResponsibilities !== undefined) {
    updates.mainResponsibilities = input.mainResponsibilities;
  }
  if (input.behavioralCompetencies !== undefined) {
    updates.behavioralCompetencies = input.behavioralCompetencies;
  }
  if (input.isActive !== undefined) updates.isActive = input.isActive;

  try {
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(userJobFunctions)
        .set(updates)
        .where(eq(userJobFunctions.id, jobFunctionId))
        .returning();

      if (!row) {
        throw new HttpError(
          404,
          'JOB_FUNCTION_NOT_FOUND',
          'Função de usuário não encontrada.',
        );
      }

      if (roleChanged) {
        await tx
          .update(userJobFunctionAssignments)
          .set({ roleId: targetRole.id })
          .where(eq(userJobFunctionAssignments.jobFunctionId, jobFunctionId));
      }

      return row;
    });

    return toUserJobFunction(updated, targetRole);
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }

    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'JOB_FUNCTION_DUPLICATE',
        'Já existe uma função cadastrada para este cargo e nível.',
      );
    }

    throw error;
  }
}

export async function deleteUserJobFunction(
  jobFunctionId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [row] = await db
    .select({
      target: userJobFunctions,
      role: userJobRoles,
    })
    .from(userJobFunctions)
    .innerJoin(userJobRoles, eq(userJobRoles.id, userJobFunctions.roleId))
    .where(eq(userJobFunctions.id, jobFunctionId))
    .limit(1);

  if (!row) {
    throw new HttpError(
      404,
      'JOB_FUNCTION_NOT_FOUND',
      'Função de usuário não encontrada.',
    );
  }

  const target = row.target;

  const [usage] = await db
    .select({ value: count() })
    .from(userJobFunctionAssignments)
    .where(eq(userJobFunctionAssignments.jobFunctionId, jobFunctionId));

  if (Number(usage?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir a função '${formatJobFunctionLabel(
        row.role.name,
        target.level,
      )}' porque está vinculada a ${Number(usage?.value ?? 0)} usuário(s).`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(userJobFunctions)
        .where(eq(userJobFunctions.id, jobFunctionId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'settings',
        entityType: 'user_job_function',
        entityId: target.id,
        snapshot: {
          id: target.id,
          roleId: target.roleId,
          roleName: row.role.name,
          level: target.level,
          fixedFeeCents: target.fixedFeeCents,
          travelExtraCents: target.travelExtraCents,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        'Não é possível excluir a função porque existem usuários vinculados.',
      );
    }

    throw error;
  }
}

async function resequenceUserJobRoleSortOrders(
  executor: ReferenceOrderExecutor,
): Promise<void> {
  const rows = await executor
    .select({ id: userJobRoles.id, name: userJobRoles.name })
    .from(userJobRoles);
  const sorted = [...rows].sort(compareCatalogReferenceNamesPtBr);

  for (let index = 0; index < sorted.length; index += 1) {
    const row = sorted[index];
    if (!row) continue;

    await executor
      .update(userJobRoles)
      .set({ sortOrder: (index + 1) * 10 })
      .where(eq(userJobRoles.id, row.id));
  }
}

export async function listUserJobRoles(
  query: UserJobRolesQuery = {},
): Promise<UserJobRole[]> {
  const rows = query.activeOnly
    ? await db
        .select()
        .from(userJobRoles)
        .where(eq(userJobRoles.isActive, true))
    : await db.select().from(userJobRoles);

  return rows.map(toUserJobRole).sort(compareCatalogReferenceNamesPtBr);
}

export async function createUserJobRole(
  input: UserJobRoleCreateRequest,
): Promise<UserJobRole> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({
          slug: userJobRoles.slug,
          sortOrder: userJobRoles.sortOrder,
        })
        .from(userJobRoles);
      const usedSlugs = new Set(existing.map((row) => row.slug));
      const slug = uniqueCatalogReferenceSlug(
        catalogReferenceSlugBase(input.name, 'cargo'),
        usedSlugs,
      );
      const nextSortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 10;

      const [created] = await tx
        .insert(userJobRoles)
        .values({
          slug,
          name: input.name,
          isSystem: false,
          isActive: input.isActive ?? true,
          isTechnicalExecution: input.isTechnicalExecution ?? false,
          sortOrder: nextSortOrder,
        })
        .returning();

      if (!created) {
        throw new Error('Unable to create user job role');
      }

      await resequenceUserJobRoleSortOrders(tx);

      const [finalRow] = await tx
        .select()
        .from(userJobRoles)
        .where(eq(userJobRoles.id, created.id))
        .limit(1);

      return toUserJobRole(finalRow ?? created);
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'JOB_ROLE_SLUG_IN_USE',
        'Já existe um cargo com este identificador.',
      );
    }

    throw error;
  }
}

export async function updateUserJobRole(
  roleId: string,
  input: UserJobRoleUpdateRequest,
): Promise<UserJobRole> {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(userJobRoles)
        .where(eq(userJobRoles.id, roleId))
        .limit(1);

      if (!existing) {
        throw new HttpError(404, 'JOB_ROLE_NOT_FOUND', 'Cargo não encontrado.');
      }

      if (existing.isSystem && input.isActive === false) {
        throw new HttpError(
          409,
          'SYSTEM_ROLE',
          'Cargos padrão do sistema não podem ser desativados.',
        );
      }

      const updates: Partial<typeof userJobRoles.$inferInsert> = {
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

      if (input.isTechnicalExecution !== undefined) {
        updates.isTechnicalExecution = input.isTechnicalExecution;
      }

      if (nameChanged && input.name !== undefined && !existing.isSystem) {
        const rows = await tx
          .select({ id: userJobRoles.id, slug: userJobRoles.slug })
          .from(userJobRoles);
        const usedSlugs = new Set(
          rows.filter((row) => row.id !== roleId).map((row) => row.slug),
        );
        updates.slug = uniqueCatalogReferenceSlug(
          catalogReferenceSlugBase(input.name, 'cargo'),
          usedSlugs,
        );
      }

      await tx
        .update(userJobRoles)
        .set(updates)
        .where(eq(userJobRoles.id, roleId));

      await resequenceUserJobRoleSortOrders(tx);

      const [updated] = await tx
        .select()
        .from(userJobRoles)
        .where(eq(userJobRoles.id, roleId))
        .limit(1);

      if (!updated) {
        throw new HttpError(404, 'JOB_ROLE_NOT_FOUND', 'Cargo não encontrado.');
      }

      return toUserJobRole(updated);
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }

    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'JOB_ROLE_SLUG_IN_USE',
        'Já existe um cargo com este identificador.',
      );
    }

    throw error;
  }
}

export async function deleteUserJobRole(
  roleId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [role] = await db
    .select()
    .from(userJobRoles)
    .where(eq(userJobRoles.id, roleId))
    .limit(1);

  if (!role) {
    throw new HttpError(404, 'JOB_ROLE_NOT_FOUND', 'Cargo não encontrado.');
  }

  if (role.isSystem) {
    throw new HttpError(
      409,
      'SYSTEM_ROLE',
      'Cargos padrão do sistema não podem ser excluídos.',
    );
  }

  const [usage] = await db
    .select({ value: count() })
    .from(userJobFunctions)
    .where(eq(userJobFunctions.roleId, roleId));

  if (Number(usage?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o cargo '${role.name}' porque existem ${Number(usage?.value ?? 0)} função(ões) de nível vinculada(s).`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(userJobRoles).where(eq(userJobRoles.id, roleId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'settings',
        entityType: 'user_job_role',
        entityId: role.id,
        snapshot: { id: role.id, slug: role.slug, name: role.name },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o cargo '${role.name}' porque existem funções de nível vinculadas.`,
      );
    }

    throw error;
  }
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
