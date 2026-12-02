import { sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { healthErrorResponseSchema, healthResponseSchema } from '@portalone/shared';
import { db } from '../../db/client.js';

/**
 * Public liveness/readiness probe. Safe to expose: it contains no business data.
 * Returns 200 only when PostgreSQL accepts a real query.
 */
export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async (request, reply) => {
    try {
      await db.execute(sql`select 1`);

      return healthResponseSchema.parse({
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      request.log.error({ err: error }, 'Database health check failed');

      return reply.code(503).send(
        healthErrorResponseSchema.parse({
          status: 'error',
          database: 'disconnected',
          timestamp: new Date().toISOString(),
        }),
      );
    }
  });
};
