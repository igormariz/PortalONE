import {
  idParamSchema,
  roleCreateRequestSchema,
  roleResponseSchema,
  rolesResponseSchema,
  roleUpdateRequestSchema,
  successResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import { getAuthContext, requirePermission } from '../../../auth/rbac.js';
import {
  createRole,
  deleteRole,
  listRoles,
  updateRole,
} from '../../../modules/roles/roles.service.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';

export const roleRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/',
    { preHandler: requirePermission('roles:read') },
    async () => {
      return rolesResponseSchema.parse({ roles: await listRoles() });
    },
  );
  app.post(
    '/',
    { preHandler: requirePermission('roles:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(roleCreateRequestSchema, request.body);
      const role = await createRole(input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'role.create',
          resource: 'roles',
          resourceId: role.id,
          metadata: {
            slug: role.slug,
            permissionIds: input.permissionIds,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply.code(201).send(roleResponseSchema.parse({ role }));
    },
  );

  app.patch(
    '/:id',
    { preHandler: requirePermission('roles:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(roleUpdateRequestSchema, request.body);
      const role = await updateRole(id, input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'role.update',
          resource: 'roles',
          resourceId: role.id,
          metadata: {
            fields: Object.keys(input),
            permissionIds: input.permissionIds,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return roleResponseSchema.parse({ role });
    },
  );

  app.delete(
    '/:id',
    { preHandler: requirePermission('roles:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deleteRole(id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'role.delete',
          resource: 'roles',
          resourceId: id,
          metadata: null,
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return successResponseSchema.parse({ success: true });
    },
  );
};
