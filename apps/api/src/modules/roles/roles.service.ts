import type {
  PermissionGroupsResponse,
  Role,
  RoleCreateRequest,
  RoleUpdateRequest,
} from '@portalone/shared';
import { asc, count, desc, eq, inArray } from 'drizzle-orm';
import { ROLE_ADMIN_SLUG } from '../../auth/catalog.js';
import { db } from '../../db/client.js';
import {
  permissions,
  rolePermissions,
  roles,
  userRoles,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';

type RoleRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type PermissionRow = {
  permissionId: string | null;
  permissionCode: string | null;
  permissionModule: string | null;
  permissionName: string | null;
  permissionDescription: string | null;
};

function toRole(row: RoleRow, permissionsList: Role['permissions']): Role {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    permissions: permissionsList,
  };
}

function toPermission(row: PermissionRow): Role['permissions'][number] | null {
  if (
    !row.permissionId ||
    !row.permissionCode ||
    !row.permissionModule ||
    !row.permissionName
  ) {
    return null;
  }

  return {
    id: row.permissionId,
    code: row.permissionCode,
    module: row.permissionModule,
    name: row.permissionName,
    description: row.permissionDescription,
  };
}

async function getRolesRows(whereRoleId?: string): Promise<
  Array<{ role: RoleRow; permission: PermissionRow }>
> {
  const query = db
    .select({
      id: roles.id,
      slug: roles.slug,
      name: roles.name,
      description: roles.description,
      isSystem: roles.isSystem,
      createdAt: roles.createdAt,
      updatedAt: roles.updatedAt,
      permissionId: permissions.id,
      permissionCode: permissions.code,
      permissionModule: permissions.module,
      permissionName: permissions.name,
      permissionDescription: permissions.description,
    })
    .from(roles)
    .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .orderBy(desc(roles.isSystem), asc(roles.name), asc(permissions.code));

  if (whereRoleId) {
    query.where(eq(roles.id, whereRoleId));
  }

  const rows = await query;

  return rows.map((row) => ({
    role: {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      isSystem: row.isSystem,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    },
    permission: {
      permissionId: row.permissionId,
      permissionCode: row.permissionCode,
      permissionModule: row.permissionModule,
      permissionName: row.permissionName,
      permissionDescription: row.permissionDescription,
    },
  }));
}

function groupRoles(
  rows: Array<{ role: RoleRow; permission: PermissionRow }>,
): Role[] {
  const map = new Map<string, { role: RoleRow; permissions: Role['permissions'] }>();

  for (const row of rows) {
    const entry = map.get(row.role.id) ?? {
      role: row.role,
      permissions: [],
    };

    const permission = toPermission(row.permission);

    if (permission) {
      entry.permissions.push(permission);
    }

    map.set(row.role.id, entry);
  }

  return [...map.values()].map((entry) => toRole(entry.role, entry.permissions));
}

export async function listRoles(): Promise<Role[]> {
  return groupRoles(await getRolesRows());
}

export async function getRoleById(roleId: string): Promise<Role | null> {
  const rows = await getRolesRows(roleId);
  return groupRoles(rows)[0] ?? null;
}

export async function listPermissionGroups(): Promise<PermissionGroupsResponse> {
  const rows = await db
    .select({
      id: permissions.id,
      code: permissions.code,
      module: permissions.module,
      name: permissions.name,
      description: permissions.description,
    })
    .from(permissions)
    .orderBy(asc(permissions.module), asc(permissions.code));

  const groups = new Map<string, PermissionGroupsResponse['groups'][number]['permissions']>();

  for (const row of rows) {
    const list = groups.get(row.module) ?? [];
    list.push({
      id: row.id,
      code: row.code,
      module: row.module,
      name: row.name,
      description: row.description,
    });
    groups.set(row.module, list);
  }

  return {
    groups: [...groups.entries()].map(([module, list]) => ({
      module,
      permissions: list,
    })),
  };
}

async function assertPermissionsExist(permissionIds: string[]): Promise<void> {
  if (permissionIds.length === 0) {
    return;
  }

  const existing = await db
    .select({ id: permissions.id })
    .from(permissions)
    .where(inArray(permissions.id, permissionIds));

  if (existing.length !== permissionIds.length) {
    throw new HttpError(
      400,
      'INVALID_PERMISSIONS',
      'Uma ou mais permissões informadas não existem.',
    );
  }
}

async function assertAdminKeepsAllPermissions(permissionIds: string[]): Promise<void> {
  const allPermissions = await db.select({ id: permissions.id }).from(permissions);

  if (
    allPermissions.length !== permissionIds.length ||
    !allPermissions.every((permission) => permissionIds.includes(permission.id))
  ) {
    throw new HttpError(
      400,
      'ADMIN_ROLE_PERMISSIONS',
      'O perfil Administrador deve manter todas as permissões do sistema.',
    );
  }
}

export async function createRole(input: RoleCreateRequest): Promise<Role> {
  const [existing] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.slug, input.slug))
    .limit(1);

  if (existing) {
    throw new HttpError(409, 'ROLE_SLUG_IN_USE', 'Já existe um perfil com este identificador.');
  }

  await assertPermissionsExist(input.permissionIds);

  let createdId: string | undefined;

  try {
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(roles)
        .values({
          slug: input.slug,
          name: input.name,
          description: input.description?.trim() || null,
          isSystem: false,
        })
        .returning({ id: roles.id });

      if (!created) {
        throw new Error('Unable to create role');
      }

      createdId = created.id;

      if (input.permissionIds.length > 0) {
        await tx.insert(rolePermissions).values(
          input.permissionIds.map((permissionId) => ({
            roleId: created.id,
            permissionId,
          })),
        );
      }
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'ROLE_SLUG_IN_USE',
        'Já existe um perfil com este identificador.',
      );
    }

    throw error;
  }

  if (!createdId) {
    throw new Error('Role was not created');
  }

  const createdRole = await getRoleById(createdId);

  if (!createdRole) {
    throw new Error('Created role could not be loaded');
  }

  return createdRole;
}

export async function updateRole(
  roleId: string,
  input: RoleUpdateRequest,
): Promise<Role> {
  const target = await getRoleById(roleId);

  if (!target) {
    throw new HttpError(404, 'ROLE_NOT_FOUND', 'Perfil não encontrado.');
  }

  if (input.permissionIds) {
    await assertPermissionsExist(input.permissionIds);

    if (target.slug === ROLE_ADMIN_SLUG) {
      await assertAdminKeepsAllPermissions(input.permissionIds);
    }
  }

  const updates: {
    name?: string;
    description?: string | null;
    updatedAt: Date;
  } = { updatedAt: new Date() };

  if (input.name !== undefined) {
    updates.name = input.name;
  }

  if (input.description !== undefined) {
    updates.description = input.description.trim() || null;
  }

  await db.transaction(async (tx) => {
    await tx.update(roles).set(updates).where(eq(roles.id, roleId));

    if (input.permissionIds !== undefined) {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));

      if (input.permissionIds.length > 0) {
        await tx.insert(rolePermissions).values(
          input.permissionIds.map((permissionId) => ({
            roleId,
            permissionId,
          })),
        );
      }
    }
  });

  const updated = await getRoleById(roleId);

  if (!updated) {
    throw new Error('Updated role could not be loaded');
  }

  return updated;
}

export async function deleteRole(roleId: string): Promise<void> {
  const target = await getRoleById(roleId);

  if (!target) {
    throw new HttpError(404, 'ROLE_NOT_FOUND', 'Perfil não encontrado.');
  }

  if (target.isSystem) {
    throw new HttpError(
      409,
      'SYSTEM_ROLE',
      'Perfis padrão do sistema não podem ser excluídos.',
    );
  }

  const [usage] = await db
    .select({ value: count() })
    .from(userRoles)
    .where(eq(userRoles.roleId, roleId));

  if ((usage?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'ROLE_IN_USE',
      'Este perfil está vinculado a usuários e não pode ser excluído.',
    );
  }

  await db.delete(roles).where(eq(roles.id, roleId));
}
