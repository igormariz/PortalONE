import { getPersonDisplayName, type RoleSummary } from '@portalone/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/client.js';
import {
  people,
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
      personId: users.personId,
      personIsPf: people.isPf,
      personIsPj: people.isPj,
      personName: people.name,
      personTradeName: people.tradeName,
      personLegalName: people.legalName,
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
    .innerJoin(people, eq(people.id, users.personId))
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
      personId: first.personId,
      name: getPersonDisplayName({
        isPf: first.personIsPf,
        isPj: first.personIsPj,
        name: first.personName,
        tradeName: first.personTradeName,
        legalName: first.personLegalName,
      }),
      email: first.userEmail,
      isActive: first.userIsActive,
      lastLoginAt: first.userLastLoginAt?.toISOString() ?? null,
      createdAt: first.userCreatedAt.toISOString(),
    },
    roles: [...roleMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    permissions: [...permissionSet].sort(),
  };
}
