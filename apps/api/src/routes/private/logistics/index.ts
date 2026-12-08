import {
  idParamSchema,
  logisticsActionResponseSchema,
  logisticsAllocationCreateRequestSchema,
  logisticsAvailableUnitsQuerySchema,
  logisticsAvailableUnitsResponseSchema,
  logisticsBundleApplyRequestSchema,
  logisticsCheckinRequestSchema,
  logisticsDamageRequestSchema,
  logisticsDemandCreateRequestSchema,
  logisticsDemandUpdateRequestSchema,
  logisticsEventDetailResponseSchema,
  logisticsEventListQuerySchema,
  logisticsEventListResponseSchema,
  logisticsKpiSummaryResponseSchema,
  eventLogisticsWindowRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requirePermission,
} from '../../../auth/rbac.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import {
  checkinLogisticsAllocation,
  checkinLogisticsEvent,
  checkoutLogisticsAllocation,
  checkoutLogisticsEvent,
  createLogisticsAllocation,
  deleteLogisticsAllocation,
  registerLogisticsDamage,
} from '../../../modules/logistics/logistics-allocations.service.js';
import { listLogisticsAvailableUnits } from '../../../modules/logistics/logistics-availability.service.js';
import {
  applyLogisticsBundle,
  createLogisticsDemand,
  deleteLogisticsBundleGroup,
  deleteLogisticsDemand,
  updateLogisticsDemand,
} from '../../../modules/logistics/logistics-demands.service.js';
import {
  getLogisticsEventDetail,
  getLogisticsKpiSummary,
  listLogisticsEvents,
} from '../../../modules/logistics/logistics-events.service.js';
import type { LogisticsActor } from '../../../modules/logistics/logistics-shared.service.js';
import { updateLogisticsWindowForLogistics } from '../../../modules/events/events.service.js';

const readPermission = requireAnyPermission(['logistics:read', 'logistics:manage']);
const managePermission = requirePermission('logistics:manage');

function actorFrom(request: FastifyRequest): LogisticsActor {
  const auth = getAuthContext(request);
  return { userId: auth.user.id, permissions: auth.permissions };
}

async function audit(
  request: FastifyRequest,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
) {
  const auth = getAuthContext(request);
  const requestMetadata = getRequestMetadata(request);
  await recordAudit(
    {
      actorUserId: auth.user.id,
      action,
      resource: 'logistics',
      resourceId,
      metadata,
      ipAddress: requestMetadata.ipAddress,
    },
    request.log,
  );
}

export const logisticsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/summary', { preHandler: readPermission }, async () => {
    return logisticsKpiSummaryResponseSchema.parse({
      summary: await getLogisticsKpiSummary(),
    });
  });

  app.get('/events', { preHandler: readPermission }, async (request) => {
    const query = parseInput(logisticsEventListQuerySchema, request.query);
    return logisticsEventListResponseSchema.parse(
      await listLogisticsEvents(query),
    );
  });

  app.get('/events/:eventId', { preHandler: readPermission }, async (request) => {
    const { eventId } = parseInput(
      z.object({ eventId: idParamSchema.shape.id }),
      request.params,
    );
    return logisticsEventDetailResponseSchema.parse(
      await getLogisticsEventDetail(eventId, actorFrom(request)),
    );
  });

  app.patch(
    '/events/:eventId/window',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(eventLogisticsWindowRequestSchema, request.body);
      await updateLogisticsWindowForLogistics(
        eventId,
        input,
        actorFrom(request),
      );
      await audit(request, 'logistics.event.window.update', eventId, {
        logisticsDepartureAt: input.logisticsDepartureAt,
        logisticsReturnAt: input.logisticsReturnAt,
      });
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.get(
    '/events/:eventId/available-units',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const query = parseInput(
        logisticsAvailableUnitsQuerySchema,
        request.query,
      );
      return logisticsAvailableUnitsResponseSchema.parse({
        items: await listLogisticsAvailableUnits(eventId, query),
      });
    },
  );

  app.post(
    '/events/:eventId/demands',
    { preHandler: managePermission },
    async (request, reply) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(logisticsDemandCreateRequestSchema, request.body);
      const actor = actorFrom(request);
      const demandId = await createLogisticsDemand(eventId, input, actor);
      await audit(request, 'logistics.demand.create', demandId, {
        eventId,
        targetType: input.targetType,
        quantity: input.quantity,
      });
      return reply
        .code(201)
        .send(logisticsActionResponseSchema.parse({ success: true }));
    },
  );

  app.post(
    '/events/:eventId/bundles',
    { preHandler: managePermission },
    async (request, reply) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(logisticsBundleApplyRequestSchema, request.body);
      const actor = actorFrom(request);
      const result = await applyLogisticsBundle(eventId, input, actor);
      await audit(request, 'logistics.bundle.apply', result.bundleGroupId, {
        eventId,
        bundleId: input.bundleId,
        multiplier: input.multiplier,
        demandCount: result.demandIds.length,
      });
      return reply
        .code(201)
        .send(logisticsActionResponseSchema.parse({ success: true }));
    },
  );

  app.delete(
    '/events/:eventId/bundle-groups/:bundleGroupId',
    { preHandler: managePermission },
    async (request) => {
      const params = parseInput(
        z.object({
          eventId: idParamSchema.shape.id,
          bundleGroupId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const actor = actorFrom(request);
      await deleteLogisticsBundleGroup(
        params.eventId,
        params.bundleGroupId,
        actor,
      );
      await audit(request, 'logistics.bundle_group.delete', params.bundleGroupId, {
        eventId: params.eventId,
      });
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.patch(
    '/demands/:demandId',
    { preHandler: managePermission },
    async (request) => {
      const { demandId } = parseInput(
        z.object({ demandId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(logisticsDemandUpdateRequestSchema, request.body);
      const actor = actorFrom(request);
      await updateLogisticsDemand(demandId, input, actor);
      await audit(request, 'logistics.demand.update', demandId, {
        fields: Object.keys(input),
      });
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.delete(
    '/demands/:demandId',
    { preHandler: managePermission },
    async (request) => {
      const { demandId } = parseInput(
        z.object({ demandId: idParamSchema.shape.id }),
        request.params,
      );
      const actor = actorFrom(request);
      await deleteLogisticsDemand(demandId, actor);
      await audit(request, 'logistics.demand.delete', demandId);
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.post(
    '/demands/:demandId/allocations',
    { preHandler: managePermission },
    async (request, reply) => {
      const { demandId } = parseInput(
        z.object({ demandId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(
        logisticsAllocationCreateRequestSchema,
        request.body,
      );
      const allocationId = await createLogisticsAllocation(
        demandId,
        input,
        actorFrom(request),
      );
      await audit(request, 'logistics.allocation.create', allocationId, {
        demandId,
        assetId: input.assetId ?? null,
        caseId: input.caseId ?? null,
        allowIncomplete: input.allowIncomplete,
      });
      return reply
        .code(201)
        .send(logisticsActionResponseSchema.parse({ success: true }));
    },
  );

  app.delete(
    '/allocations/:allocationId',
    { preHandler: managePermission },
    async (request) => {
      const { allocationId } = parseInput(
        z.object({ allocationId: idParamSchema.shape.id }),
        request.params,
      );
      await deleteLogisticsAllocation(allocationId, actorFrom(request));
      await audit(request, 'logistics.allocation.delete', allocationId);
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.post(
    '/allocations/:allocationId/checkout',
    { preHandler: managePermission },
    async (request) => {
      const { allocationId } = parseInput(
        z.object({ allocationId: idParamSchema.shape.id }),
        request.params,
      );
      await checkoutLogisticsAllocation(allocationId, actorFrom(request));
      await audit(request, 'logistics.allocation.checkout', allocationId);
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.post(
    '/events/:eventId/checkout-all',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const affectedCount = await checkoutLogisticsEvent(
        eventId,
        actorFrom(request),
      );
      await audit(request, 'logistics.event.checkout_all', eventId, {
        affectedCount,
      });
      return logisticsActionResponseSchema.parse({
        success: true,
        affectedCount,
      });
    },
  );

  app.post(
    '/allocations/:allocationId/checkin',
    { preHandler: managePermission },
    async (request) => {
      const { allocationId } = parseInput(
        z.object({ allocationId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(logisticsCheckinRequestSchema, request.body ?? {});
      await checkinLogisticsAllocation(
        allocationId,
        input,
        actorFrom(request),
      );
      await audit(request, 'logistics.allocation.checkin', allocationId, {
        damagedChildren: input.damagedChildren.map((child) => child.allocationId),
      });
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.post(
    '/events/:eventId/checkin-all',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const affectedCount = await checkinLogisticsEvent(
        eventId,
        actorFrom(request),
      );
      await audit(request, 'logistics.event.checkin_all', eventId, {
        affectedCount,
      });
      return logisticsActionResponseSchema.parse({
        success: true,
        affectedCount,
      });
    },
  );

  app.post(
    '/allocations/:allocationId/damage',
    { preHandler: managePermission },
    async (request) => {
      const { allocationId } = parseInput(
        z.object({ allocationId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(logisticsDamageRequestSchema, request.body);
      await registerLogisticsDamage(allocationId, input, actorFrom(request));
      await audit(request, 'logistics.allocation.damage', allocationId, {
        damageNotes: input.damageNotes,
      });
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );
};
