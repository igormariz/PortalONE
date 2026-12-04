import {
  authSessionSchema,
  loginRequestSchema,
  refreshSessionResponseSchema,
  logoutResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  clearRefreshCookie,
  setRefreshCookie,
} from '../../../auth/cookies.js';
import { REFRESH_COOKIE_NAME } from '../../../auth/constants.js';
import { loginUser, revokeRefreshSession, rotateRefreshSession } from '../../../modules/auth/auth.service.js';
import { HttpError } from '../../../lib/http-error.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';

export const loginRoute: FastifyPluginAsync = async (app) => {
  app.post(
    '/login',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '15 minutes',
        },
      },
    },
    async (request, reply) => {
      const input = parseInput(loginRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const result = await loginUser(input.email, input.password, metadata);

      if (!result.ok) {
        await recordAudit(
          {
            actorUserId: null,
            action: 'auth.login_failed',
            resource: 'users',
            resourceId: null,
            metadata: { email: input.email, reason: result.reason },
            ipAddress: metadata.ipAddress,
          },
          request.log,
        );

        throw new HttpError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');
      }

      setRefreshCookie(reply, result.data.refreshToken);

      await recordAudit(
        {
          actorUserId: result.data.userId,
          action: 'auth.login',
          resource: 'users',
          resourceId: result.data.userId,
          metadata: { email: input.email },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply.send(authSessionSchema.parse(result.data.session));
    },
  );

  app.post('/refresh', async (request, reply) => {
    const rawRefreshToken = request.cookies[REFRESH_COOKIE_NAME];

    if (!rawRefreshToken) {
      clearRefreshCookie(reply);
      throw new HttpError(401, 'SESSION_EXPIRED', 'Sessão expirada. Faça login novamente.');
    }

    const result = await rotateRefreshSession(
      rawRefreshToken,
      getRequestMetadata(request),
    );

    if (!result) {
      clearRefreshCookie(reply);
      throw new HttpError(401, 'SESSION_EXPIRED', 'Sessão expirada. Faça login novamente.');
    }

    setRefreshCookie(reply, result.refreshToken);

    return reply.send(refreshSessionResponseSchema.parse(result.session));
  });

  app.post('/logout', async (request, reply) => {
    const rawRefreshToken = request.cookies[REFRESH_COOKIE_NAME];

    if (rawRefreshToken) {
      const metadata = getRequestMetadata(request);
      const revoked = await revokeRefreshSession(rawRefreshToken);

      if (revoked) {
        await recordAudit(
          {
            actorUserId: revoked.userId,
            action: 'auth.logout',
            resource: 'users',
            resourceId: revoked.userId,
            metadata: null,
            ipAddress: metadata.ipAddress,
          },
          request.log,
        );
      }
    }

    clearRefreshCookie(reply);
    return reply.send(logoutResponseSchema.parse({ success: true }));
  });
};
