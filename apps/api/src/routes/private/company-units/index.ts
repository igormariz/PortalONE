import {
  companyUnitResponseSchema,
  companyUnitsResponseSchema,
  companyUnitUsersResponseSchema,
  companyUnitUsersUpdateRequestSchema,
  idParamSchema,
  successResponseSchema,
  warehouseArchiveRequestSchema,
  warehouseLocationCreateRequestSchema,
  warehouseLocationQuerySchema,
  warehouseLocationUpdateRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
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
  createCompanyUnit,
  deleteCompanyUnit,
  getWarehouseLocation,
  listCompanyUnits,
  listCompanyUnitUsers,
  setCompanyUnitActive,
  setCompanyUnitUsers,
  updateCompanyUnit,
} from '../../../modules/warehouses/warehouses.service.js';

const readPermission = requireAnyPermission([
  'settings:read',
  'settings:manage',
  'equipment:read',
  'equipment:manage',
  'logistics:read',
  'logistics:manage',
  'users:read',
  'users:update',
]);
const managePermission = requirePermission('settings:manage');
const unitUsersReadPermission = requireAnyPermission([
  'settings:read',
  'settings:manage',
  'users:read',
  'users:update',
]);
const unitUsersManagePermission = requireAnyPermission([
  'settings:manage',
  'users:update',
]);
const unitIdParamsSchema = z.object({ unitId: idParamSchema.shape.id });

function publishUnitChanged(
  action: string,
  entityId: string,
  actorUserId: string,
): void {
  for (const domain of ['settings', 'users', 'warehouse'] as const) {
    publishRealtime({ domain, action, entityId, actorUserId });
  }
}

export const companyUnitRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', { preHandler: readPermission }, async (request) => {
    const query = parseInput(warehouseLocationQuerySchema, request.query);
    return companyUnitsResponseSchema.parse({
      units: await listCompanyUnits(query),
    });
  });

  app.get('/:id', { preHandler: readPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    return companyUnitResponseSchema.parse({
      unit: await getWarehouseLocation(id),
    });
  });

  app.post(
    '/',
    { preHandler: managePermission },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(
        warehouseLocationCreateRequestSchema,
        request.body,
      );
      const unit = await createCompanyUnit(input, auth.user.id);
      const metadata = getRequestMetadata(request);
      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'company_unit.create',
          resource: 'warehouses',
          resourceId: unit.id,
          metadata: {
            name: unit.name,
            unitType: unit.unitType,
            hasWarehouse: unit.hasWarehouse,
            isCostCenter: unit.isCostCenter,
            costCenterCode: unit.costCenterCode,
            cnpj: unit.cnpj,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );
      publishUnitChanged('company_unit.created', unit.id, auth.user.id);
      return reply
        .code(201)
        .send(companyUnitResponseSchema.parse({ unit }));
    },
  );

  app.patch('/:id', { preHandler: managePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(
      warehouseLocationUpdateRequestSchema,
      request.body,
    );
    const unit = await updateCompanyUnit(id, input);
    const metadata = getRequestMetadata(request);
    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'company_unit.update',
        resource: 'warehouses',
        resourceId: id,
        metadata: {
          fields: Object.keys(input),
          unitType: unit.unitType,
          hasWarehouse: unit.hasWarehouse,
          isCostCenter: unit.isCostCenter,
          isActive: unit.isActive,
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );
    publishUnitChanged('company_unit.updated', unit.id, auth.user.id);
    return companyUnitResponseSchema.parse({ unit });
  });

  app.patch(
    '/:id/archive',
    { preHandler: managePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(warehouseArchiveRequestSchema, request.body);
      const unit = await setCompanyUnitActive(id, input.isActive);
      const metadata = getRequestMetadata(request);
      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: input.isActive
            ? 'company_unit.unarchive'
            : 'company_unit.archive',
          resource: 'warehouses',
          resourceId: id,
          metadata: { isActive: input.isActive },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );
      publishUnitChanged(
        input.isActive ? 'company_unit.unarchived' : 'company_unit.archived',
        unit.id,
        auth.user.id,
      );
      return companyUnitResponseSchema.parse({ unit });
    },
  );

  app.delete(
    '/:id',
    { preHandler: requireDeletePermission(['settings:read', 'settings:manage']) },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteCompanyUnit(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      publishUnitChanged('company_unit.deleted', id, auth.user.id);
      return successResponseSchema.parse({ success: true });
    },
  );

  app.get(
    '/:unitId/users',
    { preHandler: unitUsersReadPermission },
    async (request) => {
      const { unitId } = parseInput(unitIdParamsSchema, request.params);
      return companyUnitUsersResponseSchema.parse(
        await listCompanyUnitUsers(unitId),
      );
    },
  );

  app.put(
    '/:unitId/users',
    { preHandler: unitUsersManagePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { unitId } = parseInput(unitIdParamsSchema, request.params);
      const input = parseInput(
        companyUnitUsersUpdateRequestSchema,
        request.body,
      );
      const response = await setCompanyUnitUsers(unitId, input);
      const metadata = getRequestMetadata(request);
      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'company_unit.users.update',
          resource: 'warehouses',
          resourceId: unitId,
          metadata: {
            userIds: input.users.map((item) => item.userId),
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );
      publishUnitChanged('company_unit.users.updated', unitId, auth.user.id);
      return companyUnitUsersResponseSchema.parse(response);
    },
  );
};
