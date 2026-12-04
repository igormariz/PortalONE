import type { RoleSummary } from '@portalone/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/client.js';
import {
  permissions,
  rolePermissions,
  roles,
  userRoles,
  users,
  userSessions,
} from '../db/schema/index.js';
import type { AuthContext } from './types.js';

/**
 * Loads the authoritative authorization context from PostgreSQL on every
 * private request. This is what makes deactivation and role changes effective
 * immediately, without waiting for the access token to expire.
 */
export async function loadAuthContext(
  userId: string,
  sessionId: string,
): Promise<AuthContext | null> {
  const rows = await db
    .select({
      userId: users.id,
      userName: users.name,
      userEmail: users.email,
      userIsActive: users.isActive,
      userLastLoginAt: users.lastLoginAt,
      userCreatedAt: users.createdAt,
      roleId: roles.id,
      roleSlug: roles.slug,
      roleName: roles.name,
      permissionCode: permissions.code,
    })
    .from(userSessions)
    .innerJoin(users, eq(users.id, userSessions.userId))
    .leftJoin(userRoles, eq(userRoles.userId, users.id))
    .leftJoin(roles, eq(roles.id, userRoles.roleId))
    .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(
      and(
        eq(userSessions.id, sessionId),
        eq(users.id, userId),
        eq(users.isActive, true),
        isNull(userSessions.revokedAt),
        gt(userSessions.expiresAt, new Date()),
      ),
    );

  const first = rows[0];

  if (!first) {
    return null;
  }

  const roleMap = new Map<string, RoleSummary>();
  const permissionSet = new Set<string>();

  for (const row of rows) {
    if (row.roleId && row.roleSlug && row.roleName) {
      roleMap.set(row.roleId, {
        id: row.roleId,
        slug: row.roleSlug,
        name: row.roleName,
      });
    }

    if (row.permissionCode) {
      permissionSet.add(row.permissionCode);
    }
  }

  return {
    sessionId,
    user: {
      id: first.userId,
      name: first.userName,
      email: first.userEmail,
      isActive: first.userIsActive,
      lastLoginAt: first.userLastLoginAt?.toISOString() ?? null,
      createdAt: first.userCreatedAt.toISOString(),
    },
    roles: [...roleMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    permissions: [...permissionSet].sort(),
  };
}
