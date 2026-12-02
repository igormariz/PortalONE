import type { FastifyPluginAsync } from 'fastify';
import { healthRoutes } from './health.js';

/** Routes that may be reached without authentication. */
export const publicRoutes: FastifyPluginAsync = async (app) => {
  await app.register(healthRoutes);
};
