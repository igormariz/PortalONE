import type { FastifyPluginAsync } from 'fastify';
import { authenticate } from '../../auth/authenticate.js';
import { auditRoutes } from './audit-logs/index.js';
import { privateAuthRoutes } from './auth/index.js';
import { permissionRoutes } from './permissions/index.js';
import { roleRoutes } from './roles/index.js';
import { userRoutes } from './users/index.js';

/**
 * Every route registered below inherits the authentication hook. Permission
 * checks remain explicit per route via requirePermission().
 */
export const privateRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', authenticate);

  await app.register(privateAuthRoutes, { prefix: '/auth' });
  await app.register(userRoutes, { prefix: '/users' });
  await app.register(roleRoutes, { prefix: '/roles' });
  await app.register(permissionRoutes, { prefix: '/permissions' });
  await app.register(auditRoutes, { prefix: '/audit-logs' });
};
