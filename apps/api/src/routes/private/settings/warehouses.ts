import {
  idParamSchema,
  successResponseSchema,
  warehouseContactOptionsQuerySchema,
  warehouseContactOptionsResponseSchema,
  warehouseLocationCreateRequestSchema,
  warehouseLocationQuerySchema,
  warehouseLocationUpdateRequestSchema,
  warehouseResponseSchema,
  warehousesResponseSchema,
  warehouseArchiveRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import {
  createWarehouseLocation,
  deleteWarehouseLocation,
  getWarehouseLocation,
  listWarehouseContactOptions,
  listWarehouseLocations,
  setWarehouseLocationActive,
  updateWarehouseLocation,
} from '../../../modules/warehouses/warehouses.service.js';

const readPermission = requireAnyPermission([
  'settings:read',
  'settings:manage',
  'equipment:read',
  'equipment:manage',
  'logistics:read',
  'logistics:manage',
]);
const managePermission = requirePermission('settings:manage');

function publishWarehouseLocationChanged(
  action: string,
  entityId: string,
  actorUserId: string,
): void {
  for (const domain of ['settings', 'users', 'warehouse'] as const) {
    publishRealtime({ domain, action, entityId, actorUserId });
  }
}

async function audit(
  request: FastifyRequest,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown>,
) {
  const auth = getAuthContext(request);
  const requestMetadata = getRequestMetadata(request);
  await recordAudit(
    {
      actorUserId: auth.user.id,
      action,
      resource: 'warehouses',
      resourceId,
      metadata,
      ipAddress: requestMetadata.ipAddress,
    },
    request.log,
  );
}

export const warehouseSettingsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', { preHandler: readPermission }, async (request) => {
    const query = parseInput(warehouseLocationQuerySchema, request.query);
    return warehousesResponseSchema.parse({
      warehouses: await listWarehouseLocations(query),
    });
  });

  app.get(
    '/contact-options',
    { preHandler: managePermission },
    async (request) => {
      const query = parseInput(
        warehouseContactOptionsQuerySchema,
        request.query,
      );
      return warehouseContactOptionsResponseSchema.parse({
        users: await listWarehouseContactOptions(query),
      });
    },
  );

  app.get('/:id', { preHandler: readPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    return warehouseResponseSchema.parse({
      warehouse: await getWarehouseLocation(id),
    });
  });

  app.post(
    '/',
    { preHandler: managePermission },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(warehouseLocationCreateRequestSchema, request.body);
      const warehouse = await createWarehouseLocation(input, auth.user.id);
      await audit(request, 'warehouse.create', warehouse.id, {
        name: warehouse.name,
        contactUserIds: input.contactUserIds,
        unitType: warehouse.unitType,
        hasWarehouse: warehouse.hasWarehouse,
        isCostCenter: warehouse.isCostCenter,
      });
      publishWarehouseLocationChanged(
        'company_unit.created',
        warehouse.id,
        auth.user.id,
      );
      return reply.code(201).send(warehouseResponseSchema.parse({ warehouse }));
    },
  );

  app.patch('/:id', { preHandler: managePermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(
      warehouseLocationUpdateRequestSchema,
      request.body,
    );
    const warehouse = await updateWarehouseLocation(id, input);
    await audit(request, 'warehouse.update', id, {
      fields: Object.keys(input),
      contactUserIds: input.contactUserIds ?? null,
    });
    publishWarehouseLocationChanged(
      'company_unit.updated',
      warehouse.id,
      getAuthContext(request).user.id,
    );
    return warehouseResponseSchema.parse({ warehouse });
  });

  app.patch(
    '/:id/archive',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(warehouseArchiveRequestSchema, request.body);
      const warehouse = await setWarehouseLocationActive(id, input.isActive);
      await audit(
        request,
        input.isActive ? 'warehouse.unarchive' : 'warehouse.archive',
        id,
        { isActive: input.isActive },
      );
      publishWarehouseLocationChanged(
        input.isActive ? 'company_unit.unarchived' : 'company_unit.archived',
        warehouse.id,
        getAuthContext(request).user.id,
      );
      return warehouseResponseSchema.parse({ warehouse });
    },
  );

  app.delete(
    '/:id',
    { preHandler: requireDeletePermission(['settings:read', 'settings:manage']) },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deleteWarehouseLocation(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      publishWarehouseLocationChanged(
        'company_unit.deleted',
        id,
        auth.user.id,
      );

      return successResponseSchema.parse({ success: true });
    },
  );
};
