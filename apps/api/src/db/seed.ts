import { readFileSync } from 'node:fs';
import { count, sql } from 'drizzle-orm';
import { z } from 'zod';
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
  cities,
  people,
  permissions,
  personCategories,
  personCategoryLinks,
  rolePermissions,
  roles,
  states,
  userRoles,
  users,
  venueTypes,
} from './schema/index.js';

const SEED_ADVISORY_LOCK_KEY = 7_821_420;

const brazilLocationsSchema = z.object({
  states: z.array(
    z.object({
      id: z.number().int().positive(),
      uf: z.string().length(2),
      name: z.string().min(1),
      cities: z.array(
        z.object({
          id: z.number().int().positive(),
          name: z.string().min(1),
        }),
      ),
    }),
  ),
});

const brazilLocations = brazilLocationsSchema.parse(
  JSON.parse(
    readFileSync(new URL('./data/brazil-locations.json', import.meta.url), 'utf8'),
  ),
);

const PERSON_CATEGORY_SEED = [
  { slug: 'cliente', name: 'Cliente', isSystem: true, sortOrder: 10 },
  { slug: 'assessoria', name: 'Assessoria', isSystem: true, sortOrder: 20 },
  { slug: 'fornecedor', name: 'Fornecedor', isSystem: false, sortOrder: 30 },
  { slug: 'colaborador', name: 'Colaborador', isSystem: true, sortOrder: 5 },
] as const;

const VENUE_TYPE_SEED = [
  { slug: 'cerimonial', name: 'Cerimonial', sortOrder: 10 },
  { slug: 'hotel', name: 'Hotel', sortOrder: 20 },
  { slug: 'centro-de-convencoes', name: 'Centro de Convenções', sortOrder: 30 },
  { slug: 'buffet', name: 'Buffet', sortOrder: 40 },
  { slug: 'area-externa-sitio', name: 'Área Externa / Sítio', sortOrder: 50 },
  { slug: 'auditorio', name: 'Auditório', sortOrder: 60 },
  { slug: 'outro', name: 'Outro', sortOrder: 70 },
] as const;

export type SeedResult = {
  permissionCount: number;
  roleCount: number;
  stateCount: number;
  cityCount: number;
  personCategoryCount: number;
  venueTypeCount: number;
  locationsSeeded: boolean;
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

    for (const category of PERSON_CATEGORY_SEED) {
      await tx
        .insert(personCategories)
        .values({
          ...category,
          isActive: true,
        })
        .onConflictDoNothing();
    }

    const categoryRows = await tx
      .select({ id: personCategories.id, slug: personCategories.slug })
      .from(personCategories);
    const categoryIdBySlug = new Map(
      categoryRows.map((category) => [category.slug, category.id]),
    );

    for (const venueType of VENUE_TYPE_SEED) {
      await tx
        .insert(venueTypes)
        .values({
          ...venueType,
          isActive: true,
        })
        .onConflictDoNothing();
    }

    const [stateCountRow] = await tx.select({ value: count() }).from(states);
    let locationsSeeded = false;
    const totalCities = brazilLocations.states.reduce(
      (sum, state) => sum + state.cities.length,
      0,
    );

    if ((stateCountRow?.value ?? 0) === 0) {
      await tx
        .insert(states)
        .values(
          brazilLocations.states.map((state) => ({
            id: state.id,
            uf: state.uf,
            name: state.name,
          })),
        )
        .onConflictDoNothing();

      const cityRows = brazilLocations.states.flatMap((state) =>
        state.cities.map((city) => ({
          id: city.id,
          stateId: state.id,
          name: city.name,
        })),
      );

      for (let offset = 0; offset < cityRows.length; offset += 1_000) {
        await tx
          .insert(cities)
          .values(cityRows.slice(offset, offset + 1_000))
          .onConflictDoNothing();
      }

      locationsSeeded = true;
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
        const adminName = env.BOOTSTRAP_ADMIN_NAME ?? 'Administrador';

        const [adminPerson] = await tx
          .insert(people)
          .values({
            isPf: true,
            isPj: false,
            name: adminName,
            email: env.BOOTSTRAP_ADMIN_EMAIL,
            isActive: true,
          })
          .returning({ id: people.id });

        if (!adminPerson) {
          throw new Error('Unable to create bootstrap admin person');
        }

        const collaboratorCategoryId = categoryIdBySlug.get('colaborador');

        if (collaboratorCategoryId) {
          await tx.insert(personCategoryLinks).values({
            personId: adminPerson.id,
            categoryId: collaboratorCategoryId,
          });
        }

        const [admin] = await tx
          .insert(users)
          .values({
            personId: adminPerson.id,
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
          actorUserId: admin.id,
          action: 'user.create',
          resource: 'users',
          resourceId: admin.id,
          metadata: { source: 'bootstrap', personId: adminPerson.id },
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
      stateCount: brazilLocations.states.length,
      cityCount: totalCities,
      personCategoryCount: PERSON_CATEGORY_SEED.length,
      venueTypeCount: VENUE_TYPE_SEED.length,
      locationsSeeded,
      bootstrapAdminCreated,
    };
  });
}
