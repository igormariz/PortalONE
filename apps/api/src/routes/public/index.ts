import type { FastifyPluginAsync } from 'fastify';
import { healthRoutes } from './health.js';
import { loginRoute } from './auth/index.js';

/** Routes that may be reached without authentication. */
export const publicRoutes: FastifyPluginAsync = async (app) => {
  await app.register(healthRoutes);
  await app.register(loginRoute, { prefix: '/auth' });
};
