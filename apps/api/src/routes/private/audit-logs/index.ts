import { auditLogsQuerySchema, auditLogsResponseSchema } from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { requirePermission } from '../../../auth/rbac.js';
import { listAuditLogs } from '../../../modules/audit/audit.service.js';
import { parseInput } from '../../../lib/validation.js';

export const auditRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/',
    { preHandler: requirePermission('audit:read') },
    async (request) => {
      const { page, pageSize } = parseInput(auditLogsQuerySchema, request.query);
      return auditLogsResponseSchema.parse(await listAuditLogs(page, pageSize));
    },
  );
};
