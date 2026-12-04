import { permissionGroupsResponseSchema } from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { requirePermission } from '../../../auth/rbac.js';
import { listPermissionGroups } from '../../../modules/roles/roles.service.js';

export const permissionRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/',
    { preHandler: requirePermission('roles:read') },
    async () => {
      return permissionGroupsResponseSchema.parse(await listPermissionGroups());
    },
  );
};
