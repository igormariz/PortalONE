import {
  crmDashboardQuerySchema,
  crmDashboardResponseSchema,
  dashboardOverviewResponseSchema,
  warehouseDashboardResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import {
  getAuthContext,
  requireAnyPermission,
} from '../../../auth/rbac.js';
import { parseInput } from '../../../lib/validation.js';
import {
  DASHBOARD_CRM_PERMISSIONS,
  DASHBOARD_WAREHOUSE_PERMISSIONS,
  getCrmDashboard,
  getDashboardOverview,
} from '../../../modules/dashboard/dashboard.service.js';
import { getWarehouseDashboardKpis } from '../../../modules/warehouse/warehouse-dispatch.service.js';

export const dashboardRoutes: FastifyPluginAsync = async (app) => {
  /**
   * Aggregate dashboard endpoint: each module block is gated by its own read
   * permission. Unpermitted blocks are never queried and returned as `null`.
   */
  app.get('/', async (request) => {
    const auth = getAuthContext(request);
    const canReadCrm = DASHBOARD_CRM_PERMISSIONS.some((code) =>
      auth.permissions.includes(code),
    );
    const query = canReadCrm
      ? parseInput(crmDashboardQuerySchema, request.query)
      : crmDashboardQuerySchema.parse({});

    return dashboardOverviewResponseSchema.parse(
      await getDashboardOverview(query, {
        userId: auth.user.id,
        permissions: auth.permissions,
      }),
    );
  });

  app.get(
    '/crm',
    { preHandler: requireAnyPermission([...DASHBOARD_CRM_PERMISSIONS]) },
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

  app.get(
    '/warehouse',
    { preHandler: requireAnyPermission([...DASHBOARD_WAREHOUSE_PERMISSIONS]) },
    async () => {
      return warehouseDashboardResponseSchema.parse({
        warehouse: await getWarehouseDashboardKpis(),
      });
    },
  );
};
