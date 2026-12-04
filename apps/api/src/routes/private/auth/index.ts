import {
  authProfileSchema,
  changePasswordRequestSchema,
  successResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import { getAuthContext } from '../../../auth/rbac.js';
import { changeOwnPassword } from '../../../modules/auth/auth.service.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';

export const privateAuthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/me', async (request) => {
    const auth = getAuthContext(request);

    return authProfileSchema.parse({
      user: auth.user,
      roles: auth.roles,
      permissions: auth.permissions,
    });
  });

  app.post(
    '/change-password',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
        },
      },
    },
    async (request) => {
      const auth = getAuthContext(request);
      const input = parseInput(changePasswordRequestSchema, request.body);
      const metadata = getRequestMetadata(request);

      await changeOwnPassword(
        auth.user.id,
        auth.sessionId,
        input.currentPassword,
        input.newPassword,
      );

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'auth.password_change',
          resource: 'users',
          resourceId: auth.user.id,
          metadata: null,
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return successResponseSchema.parse({ success: true });
    },
  );
};
