import { apiErrorSchema } from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';

/**
 * Routes under /api/private are deny-by-default. Authentication/RBAC will be
 * implemented in a dedicated security task; until then the only endpoint is an
 * explicit 401 placeholder that proves the prefix is separated.
 */
export const privateRoutes: FastifyPluginAsync = async (app) => {
  app.get('/session', async (_request, reply) => {
    return reply.code(401).send(
      apiErrorSchema.parse({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication is not implemented yet.',
        },
      }),
    );
  });
};
