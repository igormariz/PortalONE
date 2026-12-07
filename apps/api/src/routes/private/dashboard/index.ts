import {
  crmDashboardQuerySchema,
  crmDashboardResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { getAuthContext, requireAnyPermission } from '../../../auth/rbac.js';
import { parseInput } from '../../../lib/validation.js';
import { getCrmDashboard } from '../../../modules/dashboard/dashboard.service.js';

export const dashboardRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/crm',
    {
      preHandler: requireAnyPermission([
        'crm:read',
        'crm:manage',
        'crm:view_all',
      ]),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const query = parseInput(crmDashboardQuerySchema, request.query);

      return crmDashboardResponseSchema.parse(
        await getCrmDashboard(query, {
          userId: auth.user.id,
          permissions: auth.permissions,
        }),
      );
    },
  );
};
