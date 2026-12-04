import { count, eq, sql } from 'drizzle-orm';
import {
  PERMISSION_CATALOG,
  ROLE_ADMIN_SLUG,
  SYSTEM_ROLE_CATALOG,
} from '../auth/catalog.js';
import { hashPassword } from '../auth/password.js';
import { env } from '../env.js';
import { db } from './client.js';
import {
  auditLogs,
  permissions,
  rolePermissions,
  roles,
  userRoles,
  users,
} from './schema/index.js';

const SEED_ADVISORY_LOCK_KEY = 7_821_420;

export type SeedResult = {
  permissionCount: number;
  roleCount: number;
  bootstrapAdminCreated: boolean;
};

/**
 * Idempotent catalog/bootstrap seed. Runs after migrations on every boot.
 * A transaction-scoped advisory lock makes it safe when several API replicas
 * start at the same time.
 */
export async function seedDatabase(): Promise<SeedResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SEED_ADVISORY_LOCK_KEY})`);

    for (const permission of PERMISSION_CATALOG) {
      await tx
        .insert(permissions)
        .values(permission)
        .onConflictDoUpdate({
          target: permissions.code,
          set: {
            module: permission.module,
            name: permission.name,
            description: permission.description,
          },
        });
    }

    const permissionRows = await tx
      .select({ id: permissions.id, code: permissions.code })
      .from(permissions);
    const permissionIdByCode = new Map(
      permissionRows.map((permission) => [permission.code, permission.id]),
    );

    const roleIdBySlug = new Map<string, string>();

    for (const roleDefinition of SYSTEM_ROLE_CATALOG) {
      const [role] = await tx
        .insert(roles)
        .values({
          slug: roleDefinition.slug,
          name: roleDefinition.name,
          description: roleDefinition.description,
          isSystem: true,
        })
        .onConflictDoUpdate({
          target: roles.slug,
          set: { isSystem: true },
        })
        .returning({ id: roles.id });

      if (!role) {
        throw new Error(`Unable to seed role ${roleDefinition.slug}`);
      }

      roleIdBySlug.set(roleDefinition.slug, role.id);

      const permissionCodes =
        roleDefinition.permissionCodes === 'all'
          ? PERMISSION_CATALOG.map((permission) => permission.code)
          : roleDefinition.permissionCodes;

      const shouldSyncPermissions =
        roleDefinition.slug === ROLE_ADMIN_SLUG ||
        (
          await tx
            .select({ permissionId: rolePermissions.permissionId })
            .from(rolePermissions)
            .where(eq(rolePermissions.roleId, role.id))
            .limit(1)
        ).length === 0;

      if (!shouldSyncPermissions) {
        continue;
      }

      const permissionIds = permissionCodes
        .map((code) => permissionIdByCode.get(code))
        .filter((permissionId): permissionId is string => Boolean(permissionId));

      if (permissionIds.length > 0) {
        await tx
          .insert(rolePermissions)
          .values(
            permissionIds.map((permissionId) => ({
              roleId: role.id,
              permissionId,
            })),
          )
          .onConflictDoNothing();
      }
    }

    const [userCountRow] = await tx.select({ value: count() }).from(users);
    const userCount = userCountRow?.value ?? 0;
    let bootstrapAdminCreated = false;

    if (userCount === 0) {
      const adminRoleId = roleIdBySlug.get(ROLE_ADMIN_SLUG);

      if (!adminRoleId) {
        throw new Error('Admin role was not seeded');
      }

      if (env.BOOTSTRAP_ADMIN_EMAIL && env.BOOTSTRAP_ADMIN_PASSWORD) {
        const passwordHash = await hashPassword(env.BOOTSTRAP_ADMIN_PASSWORD);

        const [admin] = await tx
          .insert(users)
          .values({
            name: env.BOOTSTRAP_ADMIN_NAME ?? 'Administrador',
            email: env.BOOTSTRAP_ADMIN_EMAIL,
            passwordHash,
            isActive: true,
          })
          .returning({ id: users.id });

        if (!admin) {
          throw new Error('Unable to create bootstrap admin');
        }

        await tx.insert(userRoles).values({
          userId: admin.id,
          roleId: adminRoleId,
        });

        await tx.insert(auditLogs).values({
          actorUserId: null,
          action: 'user.create',
          resource: 'users',
          resourceId: admin.id,
          metadata: { source: 'bootstrap' },
          ipAddress: null,
        });

        bootstrapAdminCreated = true;
      } else {
        console.warn(
          '[seed] No users exist. Define BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to create the first administrator.',
        );
      }
    }

    return {
      permissionCount: PERMISSION_CATALOG.length,
      roleCount: SYSTEM_ROLE_CATALOG.length,
      bootstrapAdminCreated,
    };
  });
}
