import type { FastifyPluginAsync } from 'fastify';
import { authenticate } from '../../auth/authenticate.js';
import { agendaRoutes } from './agenda/index.js';
import { auditRoutes } from './audit-logs/index.js';
import { privateAuthRoutes } from './auth/index.js';
import { contractAssetRoutes } from './contracts/assets.js';
import { contractRoutes } from './contracts/index.js';
import { contractTemplateRoutes } from './contracts/templates.js';
import { companyUnitRoutes } from './company-units/index.js';
import { coordinatorRoutes } from './coordinator/index.js';
import { crmRoutes } from './crm/index.js';
import { dashboardRoutes } from './dashboard/index.js';
import { eventRoutes } from './events/index.js';
import { financeRoutes } from './finance/index.js';
import { locationRoutes } from './locations/index.js';
import { logisticsCatalogRoutes } from './logistics/catalog.js';
import { maintenanceRoutes } from './maintenance/index.js';
import { logisticsRoutes } from './logistics/index.js';
import { myEventsRoutes } from './my-events/index.js';
import { peopleRoutes } from './people/index.js';
import { realtimeRoutes } from './realtime/index.js';
import { permissionRoutes } from './permissions/index.js';
import { roleRoutes } from './roles/index.js';
import { settingsRoutes } from './settings/index.js';
import { userRoutes } from './users/index.js';
import { venueRoutes } from './venues/index.js';
import { warehouseRoutes } from './warehouse/index.js';

/**
 * Every route registered below inherits the authentication hook. Permission
 * checks remain explicit per route via requirePermission()/requireAnyPermission().
 */
export const privateRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', authenticate);

  await app.register(privateAuthRoutes, { prefix: '/auth' });
  await app.register(realtimeRoutes, { prefix: '/realtime' });
  await app.register(locationRoutes, { prefix: '/locations' });
  await app.register(userRoutes, { prefix: '/users' });
  await app.register(roleRoutes, { prefix: '/roles' });
  await app.register(permissionRoutes, { prefix: '/permissions' });
  await app.register(settingsRoutes, { prefix: '/settings' });
  await app.register(companyUnitRoutes, { prefix: '/company-units' });
  await app.register(peopleRoutes, { prefix: '/people' });
  await app.register(venueRoutes, { prefix: '/venues' });
  await app.register(crmRoutes, { prefix: '/crm' });
  await app.register(agendaRoutes, { prefix: '/agenda' });
  await app.register(eventRoutes, { prefix: '/events' });
  await app.register(myEventsRoutes, { prefix: '/my-events' });
  await app.register(financeRoutes, { prefix: '/finance' });
  await app.register(coordinatorRoutes, { prefix: '/coordinator' });
  await app.register(logisticsCatalogRoutes, { prefix: '/logistics/catalog' });
  await app.register(logisticsRoutes, { prefix: '/logistics' });
  await app.register(maintenanceRoutes, { prefix: '/maintenance' });
  await app.register(warehouseRoutes, { prefix: '/warehouse' });
  await app.register(dashboardRoutes, { prefix: '/dashboard' });
  await app.register(contractAssetRoutes, { prefix: '/contract-assets' });
  await app.register(contractTemplateRoutes, { prefix: '/contract-templates' });
  await app.register(contractRoutes, { prefix: '/contracts' });
  await app.register(auditRoutes, { prefix: '/audit-logs' });
};
