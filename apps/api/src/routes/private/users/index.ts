import {
  idParamSchema,
  successResponseSchema,
  userCreateRequestSchema,
  userListResponseSchema,
  userResponseSchema,
  userUpdateRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import {
  createUser,
  deleteUser,
  listUsers,
  updateUser,
} from '../../../modules/users/users.service.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';

export const userRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/',
    { preHandler: requirePermission('users:read') },
    async () => {
      return userListResponseSchema.parse({ users: await listUsers() });
    },
  );

  app.post(
    '/',
    { preHandler: requirePermission('users:create') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(userCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const user = await createUser(input);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'user.create',
          resource: 'users',
          resourceId: user.id,
          metadata: {
            personId: user.personId,
            email: user.email,
            roleIds: input.roleIds,
            jobFunctionIds: input.jobFunctionIds,
            isActive: user.isActive,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply.code(201).send(userResponseSchema.parse({ user }));
    },
  );

  app.patch(
    '/:id',
    { preHandler: requirePermission('users:update') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(userUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const user = await updateUser(id, auth.user.id, input);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'user.update',
          resource: 'users',
          resourceId: user.id,
          metadata: {
            fields: Object.keys(input),
            personId: user.personId,
            isActive: input.isActive,
            roleIds: input.roleIds,
            jobFunctionIds: input.jobFunctionIds,
            passwordReset: input.password !== undefined,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return userResponseSchema.parse({ user });
    },
  );

  app.delete(
    '/:id',
    {
      preHandler: requireDeletePermission([
        'users:read',
        'users:update',
        'users:delete',
      ]),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deleteUser(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

      return successResponseSchema.parse({ success: true });
    },
  );
};
