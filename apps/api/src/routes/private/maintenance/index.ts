import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import {
  maintenanceCandidatesQuerySchema,
  maintenanceCandidatesResponseSchema,
  maintenanceCostCreateRequestSchema,
  maintenanceCostParamsSchema,
  maintenanceCostUpdateRequestSchema,
  maintenanceDiscardRequestSchema,
  maintenanceLookupQuerySchema,
  maintenanceLookupResponseSchema,
  maintenanceOptionsResponseSchema,
  maintenanceOrderCreateRequestSchema,
  maintenanceOrderIdParamsSchema,
  maintenanceOrderListQuerySchema,
  maintenanceOrderResponseSchema,
  maintenanceOrderUpdateRequestSchema,
  maintenanceOrdersResponseSchema,
  maintenanceOrderStatusSchema,
  maintenanceProvidersQuerySchema,
  maintenanceProvidersResponseSchema,
  maintenanceResolveRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requirePermission,
} from '../../../auth/rbac.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import {
  addMaintenanceCost,
  createManualMaintenanceOrder,
  deleteMaintenanceCost,
  discardMaintenanceOrder,
  getMaintenanceOptions,
  getMaintenanceOrderDetail,
  listMaintenanceCandidates,
  listMaintenanceOrders,
  listMaintenanceProviders,
  lookupMaintenanceItem,
  resolveMaintenanceOrder,
  updateMaintenanceCost,
  updateMaintenanceOrder,
} from '../../../modules/maintenance/maintenance.service.js';
import { resolveWarehouseMediaPath } from '../../../modules/warehouse/warehouse-media.service.js';

const readPermission = requireAnyPermission([
  'maintenance:read',
  'maintenance:manage',
]);
const managePermission = requirePermission('maintenance:manage');
const mediaParamsSchema = z.object({ filename: z.string().min(1) });

function actorFrom(request: FastifyRequest) {
  const auth = getAuthContext(request);
  return { userId: auth.user.id, name: auth.user.name };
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
      resource: 'warehouse_maintenance_orders',
      resourceId,
      metadata,
      ipAddress: requestMetadata.ipAddress,
    },
    request.log,
  );
}

export const maintenanceRoutes: FastifyPluginAsync = async (app) => {
  app.get('/orders', { preHandler: readPermission }, async (request) => {
    const query = parseInput(maintenanceOrderListQuerySchema, request.query);
    return maintenanceOrdersResponseSchema.parse(
      await listMaintenanceOrders(query),
    );
  });

  app.get(
    '/orders/:orderId',
    { preHandler: readPermission },
    async (request) => {
      const { orderId } = parseInput(maintenanceOrderIdParamsSchema, request.params);
      return maintenanceOrderResponseSchema.parse({
        order: await getMaintenanceOrderDetail(orderId),
      });
    },
  );

  app.post('/orders', { preHandler: managePermission }, async (request, reply) => {
    const input = parseInput(maintenanceOrderCreateRequestSchema, request.body);
    const order = await createManualMaintenanceOrder(input, actorFrom(request));
    await audit(request, 'maintenance.order.created', order.id, {
      orderCode: order.orderCode,
      origin: order.origin,
      maintenanceType: order.maintenanceType,
      targetType: order.targetType,
      equipmentModelId: order.equipmentModelId,
      quantity: order.quantity,
      itemCode: order.itemCode,
      unitId: order.unit?.id ?? null,
      externalProviderPersonId: order.externalProvider?.id ?? null,
      costCenterUnitId: order.costCenter?.id ?? null,
    });
    return reply.code(201).send(
      maintenanceOrderResponseSchema.parse({ order }),
    );
  });

  app.patch(
    '/orders/:orderId',
    { preHandler: managePermission },
    async (request) => {
      const { orderId } = parseInput(maintenanceOrderIdParamsSchema, request.params);
      const input = parseInput(maintenanceOrderUpdateRequestSchema, request.body);
      const order = await updateMaintenanceOrder(
        orderId,
        input,
        actorFrom(request),
      );
      await audit(request, 'maintenance.order.updated', orderId, {
        fields: Object.keys(input),
        status: order.status,
        maintenanceType: order.maintenanceType,
        externalProviderPersonId: order.externalProvider?.id ?? null,
        costCenterUnitId: order.costCenter?.id ?? null,
      });
      return maintenanceOrderResponseSchema.parse({ order });
    },
  );

  app.post(
    '/orders/:orderId/costs',
    { preHandler: managePermission },
    async (request, reply) => {
      const { orderId } = parseInput(maintenanceOrderIdParamsSchema, request.params);
      const input = parseInput(maintenanceCostCreateRequestSchema, request.body);
      const order = await addMaintenanceCost(orderId, input, actorFrom(request));
      await audit(request, 'maintenance.cost.created', orderId, {
        costId: order.costs[0]?.id ?? null,
        category: input.category,
        amountCents: input.amountCents,
        totalCostCents: order.totalCostCents,
      });
      return reply
        .code(201)
        .send(maintenanceOrderResponseSchema.parse({ order }));
    },
  );

  app.patch(
    '/orders/:orderId/costs/:costId',
    { preHandler: managePermission },
    async (request) => {
      const { orderId, costId } = parseInput(
        maintenanceCostParamsSchema,
        request.params,
      );
      const input = parseInput(maintenanceCostUpdateRequestSchema, request.body);
      const order = await updateMaintenanceCost(
        orderId,
        costId,
        input,
        actorFrom(request),
      );
      await audit(request, 'maintenance.cost.updated', orderId, {
        costId,
        fields: Object.keys(input),
        totalCostCents: order.totalCostCents,
      });
      return maintenanceOrderResponseSchema.parse({ order });
    },
  );

  app.delete(
    '/orders/:orderId/costs/:costId',
    { preHandler: managePermission },
    async (request) => {
      const { orderId, costId } = parseInput(
        maintenanceCostParamsSchema,
        request.params,
      );
      const order = await deleteMaintenanceCost(
        orderId,
        costId,
        actorFrom(request),
      );
      await audit(request, 'maintenance.cost.removed', orderId, {
        costId,
        totalCostCents: order.totalCostCents,
      });
      return maintenanceOrderResponseSchema.parse({ order });
    },
  );

  app.post(
    '/orders/:orderId/resolve',
    { preHandler: managePermission },
    async (request) => {
      const { orderId } = parseInput(maintenanceOrderIdParamsSchema, request.params);
      const input = parseInput(maintenanceResolveRequestSchema, request.body ?? {});
      const order = await resolveMaintenanceOrder(
        orderId,
        input,
        actorFrom(request),
      );
      await audit(request, 'maintenance.order.resolved', orderId, {
        orderCode: order.orderCode,
        targetType: order.targetType,
        itemCode: order.itemCode,
        resolutionNotes: order.resolutionNotes,
        totalCostCents: order.totalCostCents,
      });
      return maintenanceOrderResponseSchema.parse({ order });
    },
  );

  app.post(
    '/orders/:orderId/discard',
    { preHandler: managePermission },
    async (request) => {
      const { orderId } = parseInput(maintenanceOrderIdParamsSchema, request.params);
      const input = parseInput(maintenanceDiscardRequestSchema, request.body);
      const order = await discardMaintenanceOrder(
        orderId,
        input,
        actorFrom(request),
      );
      await audit(request, 'maintenance.order.discarded', orderId, {
        orderCode: order.orderCode,
        targetType: order.targetType,
        itemCode: order.itemCode,
        resolutionNotes: order.resolutionNotes,
        totalCostCents: order.totalCostCents,
      });
      return maintenanceOrderResponseSchema.parse({ order });
    },
  );

  app.get('/candidates', { preHandler: readPermission }, async (request) => {
    const query = parseInput(maintenanceCandidatesQuerySchema, request.query);
    return maintenanceCandidatesResponseSchema.parse({
      items: await listMaintenanceCandidates(query),
    });
  });

  app.get('/lookup', { preHandler: readPermission }, async (request) => {
    const query = parseInput(maintenanceLookupQuerySchema, request.query);
    return maintenanceLookupResponseSchema.parse({
      item: await lookupMaintenanceItem(query.code),
    });
  });

  app.get('/providers', { preHandler: readPermission }, async (request) => {
    const query = parseInput(maintenanceProvidersQuerySchema, request.query);
    return maintenanceProvidersResponseSchema.parse({
      items: await listMaintenanceProviders(query),
    });
  });

  app.get('/options', { preHandler: readPermission }, async () => {
    return maintenanceOptionsResponseSchema.parse(
      await getMaintenanceOptions(),
    );
  });

  app.get('/media/:filename', { preHandler: readPermission }, async (request, reply) => {
    const { filename } = parseInput(mediaParamsSchema, request.params);
    const absolutePath = resolveWarehouseMediaPath(filename);
    try {
      await access(absolutePath);
    } catch {
      throw new HttpError(
        404,
        'MAINTENANCE_MEDIA_NOT_FOUND',
        'Imagem não encontrada.',
      );
    }
    reply
      .header('Content-Type', 'image/webp')
      .header('Cache-Control', 'private, max-age=3600')
      .header('X-Content-Type-Options', 'nosniff');
    return reply.send(createReadStream(absolutePath));
  });

  app.get('/meta/status', { preHandler: readPermission }, async () => ({
    statuses: maintenanceOrderStatusSchema.options,
  }));
};
