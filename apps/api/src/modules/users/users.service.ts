import {
  getPersonDisplayName,
  type AdminUser,
  type CompanyUnitType,
  type PersonPhone,
  type RoleSummary,
  type UserCreateRequest,
  type UserJobFunction,
  type UserUpdateRequest,
} from '@portalone/shared';
import { and, asc, count, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { ROLE_ADMIN_SLUG } from '../../auth/catalog.js';
import { hashPassword } from '../../auth/password.js';
import { db } from '../../db/client.js';
import {
  crmLeads,
  events,
  people,
  roles,
  userJobFunctionAssignments,
  userJobFunctions,
  userJobRoles,
  userRoles,
  users,
  userCompanyUnitPermissions,
  userSessions,
  warehouseContacts,
  warehouses,
  type NewUser,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import {
  compareUserJobFunctions,
  toUserJobFunction,
} from '../settings/settings.service.js';

const USER_COLUMNS = {
  id: users.id,
  personId: users.personId,
  email: users.email,
  isActive: users.isActive,
  lastLoginAt: users.lastLoginAt,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
  personName: people.name,
  personTradeName: people.tradeName,
  personLegalName: people.legalName,
  personIsPf: people.isPf,
  personIsPj: people.isPj,
  personCpf: people.cpf,
  personCnpj: people.cnpj,
  personEmail: people.email,
  personPhones: people.phones,
} as const;

type UserRow = {
  id: string;
  personId: string;
  email: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  personName: string | null;
  personTradeName: string | null;
  personLegalName: string | null;
  personIsPf: boolean;
  personIsPj: boolean;
  personCpf: string | null;
  personCnpj: string | null;
  personEmail: string | null;
  personPhones: PersonPhone[];
};

async function getCompanyUnitsByUserIds(
  userIds: string[],
): Promise<Map<string, AdminUser['companyUnits']>> {
  const result = new Map<string, AdminUser['companyUnits']>();
  if (userIds.length === 0) return result;
  const rows = await db
    .select({
      userId: userCompanyUnitPermissions.userId,
      unitId: warehouses.id,
      name: warehouses.name,
      unitType: warehouses.unitType,
      canAccessWarehouse: userCompanyUnitPermissions.canAccessWarehouse,
    })
    .from(userCompanyUnitPermissions)
    .innerJoin(warehouses, eq(warehouses.id, userCompanyUnitPermissions.unitId))
    .where(inArray(userCompanyUnitPermissions.userId, userIds))
    .orderBy(
      sql`case when ${warehouses.unitType} = 'MATRIZ' then 0 else 1 end`,
      asc(warehouses.name),
    );
  for (const row of rows) {
    const list = result.get(row.userId) ?? [];
    list.push({
      unitId: row.unitId,
      name: row.name,
      unitType: row.unitType as CompanyUnitType,
      canAccessWarehouse: row.canAccessWarehouse,
    });
    result.set(row.userId, list);
  }
  return result;
}

function toAdminUser(
  row: UserRow,
  userRolesList: RoleSummary[],
  jobFunctions: UserJobFunction[],
  companyUnits: AdminUser['companyUnits'],
): AdminUser {
  const displayName = getPersonDisplayName({
    isPf: row.personIsPf,
    isPj: row.personIsPj,
    name: row.personName,
    tradeName: row.personTradeName,
    legalName: row.personLegalName,
  });

  return {
    id: row.id,
    personId: row.personId,
    name: displayName,
    email: row.email,
    isActive: row.isActive,
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    person: {
      id: row.personId,
      displayName,
      name: row.personName,
      isPf: row.personIsPf,
      isPj: row.personIsPj,
      cpf: row.personCpf,
      cnpj: row.personCnpj,
      email: row.personEmail,
      phones: row.personPhones,
    },
    roles: userRolesList,
    jobFunctions,
    companyUnits,
  };
}

async function getRolesByUserIds(userIds: string[]): Promise<Map<string, RoleSummary[]>> {
  const result = new Map<string, RoleSummary[]>();

  if (userIds.length === 0) {
    return result;
  }

  const rows = await db
    .select({
      userId: userRoles.userId,
      id: roles.id,
      slug: roles.slug,
      name: roles.name,
    })
    .from(userRoles)
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(inArray(userRoles.userId, userIds))
    .orderBy(asc(roles.name));

  for (const row of rows) {
    const list = result.get(row.userId) ?? [];
    list.push({ id: row.id, slug: row.slug, name: row.name });
    result.set(row.userId, list);
  }

  return result;
}

async function getJobFunctionsByUserIds(
  userIds: string[],
): Promise<Map<string, UserJobFunction[]>> {
  const result = new Map<string, UserJobFunction[]>();

  if (userIds.length === 0) {
    return result;
  }

  const rows = await db
    .select({
      userId: userJobFunctionAssignments.userId,
      jobFunction: userJobFunctions,
      jobRole: userJobRoles,
    })
    .from(userJobFunctionAssignments)
    .innerJoin(
      userJobFunctions,
      eq(userJobFunctions.id, userJobFunctionAssignments.jobFunctionId),
    )
    .innerJoin(
      userJobRoles,
      eq(userJobRoles.id, userJobFunctions.roleId),
    )
    .where(inArray(userJobFunctionAssignments.userId, userIds));

  for (const row of rows) {
    const list = result.get(row.userId) ?? [];
    list.push(toUserJobFunction(row.jobFunction, row.jobRole));
    result.set(row.userId, list);
  }

  for (const list of result.values()) {
    list.sort(compareUserJobFunctions);
  }

  return result;
}

type JobFunctionSelection = {
  id: string;
  roleId: string;
  isActive: boolean;
  roleIsActive: boolean;
};

async function validateJobFunctionSelection(
  jobFunctionIds: string[],
  existingAssignedIds: ReadonlySet<string>,
): Promise<JobFunctionSelection[]> {
  if (jobFunctionIds.length === 0) {
    return [];
  }

  const rows = await db
    .select({
      id: userJobFunctions.id,
      roleId: userJobFunctions.roleId,
      isActive: userJobFunctions.isActive,
      roleIsActive: userJobRoles.isActive,
    })
    .from(userJobFunctions)
    .innerJoin(userJobRoles, eq(userJobRoles.id, userJobFunctions.roleId))
    .where(inArray(userJobFunctions.id, jobFunctionIds));

  if (rows.length !== jobFunctionIds.length) {
    throw new HttpError(
      400,
      'INVALID_JOB_FUNCTIONS',
      'Uma ou mais funções informadas não existem.',
    );
  }

  const seenRoleIds = new Set<string>();
  for (const row of rows) {
    if (seenRoleIds.has(row.roleId)) {
      throw new HttpError(
        400,
        'USER_JOB_FUNCTION_ROLE_CONFLICT',
        'Um usuário não pode possuir dois níveis do mesmo cargo simultaneamente.',
      );
    }
    seenRoleIds.add(row.roleId);
  }

  for (const row of rows) {
    if (
      (!row.isActive || !row.roleIsActive) &&
      !existingAssignedIds.has(row.id)
    ) {
      throw new HttpError(
        400,
        'USER_JOB_FUNCTION_INACTIVE',
        'Funções ou cargos inativos não podem ser atribuídos a um usuário.',
      );
    }
  }

  return rows;
}

async function assertRolesExist(roleIds: string[]): Promise<void> {
  if (roleIds.length === 0) {
    return;
  }

  const existing = await db
    .select({ id: roles.id })
    .from(roles)
    .where(inArray(roles.id, roleIds));

  if (existing.length !== roleIds.length) {
    throw new HttpError(400, 'INVALID_ROLES', 'Um ou mais perfis informados não existem.');
  }
}

async function countOtherActiveAdmins(excludingUserId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(userRoles)
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(
      and(
        eq(roles.slug, ROLE_ADMIN_SLUG),
        eq(users.isActive, true),
        ne(users.id, excludingUserId),
      ),
    );

  return row?.value ?? 0;
}

export async function listUsers(): Promise<AdminUser[]> {
  const rows = await db
    .select(USER_COLUMNS)
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .orderBy(
      sql`coalesce(${people.tradeName}, ${people.name}, ${people.legalName}, '') asc`,
    );
  const userIds = rows.map((row) => row.id);
  const [rolesByUser, jobFunctionsByUser, companyUnitsByUser] =
    await Promise.all([
      getRolesByUserIds(userIds),
      getJobFunctionsByUserIds(userIds),
      getCompanyUnitsByUserIds(userIds),
    ]);

  return rows.map((row) =>
    toAdminUser(
      row,
      rolesByUser.get(row.id) ?? [],
      jobFunctionsByUser.get(row.id) ?? [],
      companyUnitsByUser.get(row.id) ?? [],
    ),
  );
}

export async function getUserById(userId: string): Promise<AdminUser | null> {
  const [row] = await db
    .select(USER_COLUMNS)
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(eq(users.id, userId))
    .limit(1);

  if (!row) {
    return null;
  }

  const [rolesByUser, jobFunctionsByUser, companyUnitsByUser] =
    await Promise.all([
      getRolesByUserIds([row.id]),
      getJobFunctionsByUserIds([row.id]),
      getCompanyUnitsByUserIds([row.id]),
    ]);
  return toAdminUser(
    row,
    rolesByUser.get(row.id) ?? [],
    jobFunctionsByUser.get(row.id) ?? [],
    companyUnitsByUser.get(row.id) ?? [],
  );
}

export async function createUser(input: UserCreateRequest): Promise<AdminUser> {
  const [person] = await db
    .select({ id: people.id })
    .from(people)
    .where(eq(people.id, input.personId))
    .limit(1);

  if (!person) {
    throw new HttpError(404, 'PERSON_NOT_FOUND', 'Pessoa vinculada não encontrada.');
  }

  const [linkedUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.personId, input.personId))
    .limit(1);

  if (linkedUser) {
    throw new HttpError(
      409,
      'PERSON_ALREADY_LINKED',
      'Esta pessoa já possui um usuário vinculado.',
    );
  }

  const [existingEmail] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (existingEmail) {
    throw new HttpError(409, 'EMAIL_IN_USE', 'Já existe um usuário com este e-mail.');
  }

  await assertRolesExist(input.roleIds);
  const selectedJobFunctions = await validateJobFunctionSelection(
    input.jobFunctionIds,
    new Set(),
  );

  const passwordHash = await hashPassword(input.password);
  let createdId: string | undefined;

  try {
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          personId: input.personId,
          email: input.email,
          passwordHash,
          isActive: input.isActive,
        })
        .returning({ id: users.id });

      if (!created) {
        throw new Error('Unable to create user');
      }

      createdId = created.id;

      if (input.roleIds.length > 0) {
        await tx.insert(userRoles).values(
          input.roleIds.map((roleId) => ({
            userId: created.id,
            roleId,
          })),
        );
      }

      if (selectedJobFunctions.length > 0) {
        await tx.insert(userJobFunctionAssignments).values(
          selectedJobFunctions.map((jobFunction) => ({
            userId: created.id,
            jobFunctionId: jobFunction.id,
            roleId: jobFunction.roleId,
          })),
        );
      }
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'USER_CONFLICT',
        'E-mail de acesso ou pessoa já vinculada a outro usuário.',
      );
    }

    throw error;
  }

  if (!createdId) {
    throw new Error('User was not created');
  }

  const createdUser = await getUserById(createdId);

  if (!createdUser) {
    throw new Error('Created user could not be loaded');
  }

  return createdUser;
}

export async function updateUser(
  userId: string,
  actorUserId: string,
  input: UserUpdateRequest,
): Promise<AdminUser> {
  const target = await getUserById(userId);

  if (!target) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
  }

  if (input.isActive === false && userId === actorUserId) {
    throw new HttpError(
      409,
      'CANNOT_DEACTIVATE_SELF',
      'Você não pode desativar a própria conta.',
    );
  }

  if (input.roleIds) {
    await assertRolesExist(input.roleIds);
  }

  const selectedJobFunctions =
    input.jobFunctionIds !== undefined
      ? await validateJobFunctionSelection(
          input.jobFunctionIds,
          new Set(target.jobFunctions.map((jobFunction) => jobFunction.id)),
        )
      : null;

  const resultingRoleIds = input.roleIds ?? target.roles.map((role) => role.id);
  const targetWasActiveAdmin =
    target.isActive && target.roles.some((role) => role.slug === ROLE_ADMIN_SLUG);
  const resultingIsActiveAdmin =
    (input.isActive ?? target.isActive) &&
    target.roles.some(
      (role) => role.slug === ROLE_ADMIN_SLUG && resultingRoleIds.includes(role.id),
    );

  if (targetWasActiveAdmin && !resultingIsActiveAdmin) {
    const otherAdmins = await countOtherActiveAdmins(userId);

    if (otherAdmins === 0) {
      throw new HttpError(
        409,
        'LAST_ACTIVE_ADMIN',
        'O sistema precisa de pelo menos um administrador ativo.',
      );
    }
  }

  if (input.email && input.email !== target.email) {
    const [owner] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, input.email), ne(users.id, userId)))
      .limit(1);

    if (owner) {
      throw new HttpError(409, 'EMAIL_IN_USE', 'Já existe um usuário com este e-mail.');
    }
  }

  const passwordHash = input.password ? await hashPassword(input.password) : undefined;
  const now = new Date();
  const updates: Partial<NewUser> = { updatedAt: now };

  if (input.email !== undefined) {
    updates.email = input.email;
  }

  if (input.isActive !== undefined) {
    updates.isActive = input.isActive;
  }

  if (passwordHash !== undefined) {
    updates.passwordHash = passwordHash;
  }

  const mustRevokeSessions = input.isActive === false || passwordHash !== undefined;

  try {
    await db.transaction(async (tx) => {
      await tx.update(users).set(updates).where(eq(users.id, userId));

      if (input.roleIds !== undefined) {
        await tx.delete(userRoles).where(eq(userRoles.userId, userId));

        if (input.roleIds.length > 0) {
          await tx.insert(userRoles).values(
            input.roleIds.map((roleId) => ({
              userId,
              roleId,
            })),
          );
        }
      }

      if (selectedJobFunctions !== null) {
        await tx
          .delete(userJobFunctionAssignments)
          .where(eq(userJobFunctionAssignments.userId, userId));

        if (selectedJobFunctions.length > 0) {
          await tx.insert(userJobFunctionAssignments).values(
            selectedJobFunctions.map((jobFunction) => ({
              userId,
              jobFunctionId: jobFunction.id,
              roleId: jobFunction.roleId,
            })),
          );
        }
      }

      if (mustRevokeSessions) {
        await tx
          .update(userSessions)
          .set({ revokedAt: now })
          .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));
      }
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(409, 'EMAIL_IN_USE', 'Já existe um usuário com este e-mail.');
    }

    throw error;
  }

  const updated = await getUserById(userId);

  if (!updated) {
    throw new Error('Updated user could not be loaded');
  }

  return updated;
}

export async function deleteUser(
  userId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  if (userId === auditContext.actorUserId) {
    throw new HttpError(
      409,
      'CANNOT_DELETE_SELF',
      'Você não pode excluir o próprio usuário conectado.',
    );
  }

  const target = await getUserById(userId);

  if (!target) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
  }

  const isTargetActiveAdmin =
    target.isActive && target.roles.some((role) => role.slug === ROLE_ADMIN_SLUG);

  if (isTargetActiveAdmin) {
    const otherAdmins = await countOtherActiveAdmins(userId);
    if (otherAdmins === 0) {
      throw new HttpError(
        409,
        'CANNOT_DELETE_LAST_ADMIN',
        'Não é possível excluir o último administrador ativo do sistema.',
      );
    }
  }

  const [[leadCount], [eventCount]] = await Promise.all([
    db
      .select({ value: count() })
      .from(crmLeads)
      .where(eq(crmLeads.ownerUserId, userId)),
    db
      .select({ value: count() })
      .from(events)
      .where(eq(events.ownerUserId, userId)),
  ]);

  const blockingReasons: string[] = [];
  if (Number(leadCount?.value ?? 0) > 0) {
    blockingReasons.push(`${Number(leadCount?.value ?? 0)} lead(s) como responsável no CRM`);
  }
  if (Number(eventCount?.value ?? 0) > 0) {
    blockingReasons.push(`${Number(eventCount?.value ?? 0)} evento(s) como responsável`);
  }

  if (blockingReasons.length > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o usuário '${target.name}' porque está vinculado a ${blockingReasons.join(' e ')}. Transfira a responsabilidade antes de excluir.`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(warehouseContacts).where(eq(warehouseContacts.userId, userId));
      await tx.delete(users).where(eq(users.id, userId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'users',
        entityType: 'user',
        entityId: target.id,
        snapshot: {
          id: target.id,
          personId: target.personId,
          name: target.name,
          email: target.email,
          isActive: target.isActive,
          roles: target.roles.map((r) => r.slug),
          jobFunctions: target.jobFunctions.map((jobFunction) => jobFunction.label),
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o usuário '${target.name}' porque existem registros vinculados a ele no sistema.`,
      );
    }
    throw error;
  }
}
