import {
  equipmentListActionResponseSchema,
  equipmentListsResponseSchema,
  eventLogisticsWindowRequestSchema,
  eventTravelUpdateRequestSchema,
  eventTravelUpdateResponseSchema,
  idParamSchema,
  logisticsActionResponseSchema,
  logisticsAvailabilityBreakdownQuerySchema,
  logisticsAvailabilityBreakdownResponseSchema,
  logisticsCatalogModelsQuerySchema,
  logisticsCatalogModelsResponseSchema,
  logisticsDemandCreateRequestSchema,
  logisticsDemandUpdateRequestSchema,
  logisticsEventDetailResponseSchema,
  logisticsEventListQuerySchema,
  logisticsEventListResponseSchema,
  logisticsKitApplyRequestSchema,
  logisticsKitCreateRequestSchema,
  logisticsKitResponseSchema,
  logisticsKitUpdateRequestSchema,
  logisticsKitsQuerySchema,
  logisticsKitsResponseSchema,
  logisticsKpiSummaryResponseSchema,
  logisticsModelAvailabilityResponseSchema,
  successResponseSchema,
  warehouseArchiveRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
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
  applyLogisticsKit,
  createLogisticsDemand,
  deleteLogisticsDemand,
  deleteLogisticsKitGroup,
  updateLogisticsDemand,
} from '../../../modules/logistics/logistics-demands.service.js';
import {
  getLogisticsEventDetail,
  getLogisticsKpiSummary,
  listLogisticsEvents,
  updateLogisticsEventTravelFlag,
} from '../../../modules/logistics/logistics-events.service.js';
import {
  returnLogisticsListToDraft,
  sendLogisticsListToWarehouse,
} from '../../../modules/logistics/logistics-handoff.service.js';
import {
  getEventEquipmentLists,
  reopenEventEquipmentList,
  sendEventEquipmentList,
} from '../../../modules/logistics/event-equipment-lists.service.js';
import {
  createLogisticsKit,
  deleteLogisticsKit,
  getLogisticsKit,
  listLogisticsKits,
  setLogisticsKitActive,
  updateLogisticsKit,
} from '../../../modules/logistics/logistics-kits.service.js';
import {
  listEventModelAvailability,
  listLogisticsCatalogModels,
} from '../../../modules/logistics/logistics-model-availability.service.js';
import { getLogisticsAvailabilityBreakdown } from '../../../modules/logistics/logistics-availability-breakdown.service.js';
import type { LogisticsActor } from '../../../modules/logistics/logistics-shared.service.js';
import { updateLogisticsWindowForLogistics } from '../../../modules/events/events.service.js';
import { eventTeamRoutes } from './team.js';

function publishKitChanged(
  action: string,
  kitId: string,
  actorUserId: string,
): void {
  for (const domain of [
    'warehouse',
    'logistics_events',
    'settings',
    'warehouse_inventory',
  ] as const) {
    publishRealtime({ domain, action, entityId: kitId, actorUserId });
  }
}

const readPermission = requireAnyPermission(['logistics:read', 'logistics:manage']);
const managePermission = requirePermission('logistics:manage');
const kitReadPermission = requireAnyPermission([
  'logistics:read',
  'logistics:manage',
  'equipment:read',
  'equipment:manage',
]);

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
  await app.register(eventTeamRoutes);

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

  app.get(
    '/events/:eventId/model-availability',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      return logisticsModelAvailabilityResponseSchema.parse({
        items: await listEventModelAvailability(eventId),
      });
    },
  );

  app.get(
    '/events/:eventId/availability-breakdown',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const query = parseInput(
        logisticsAvailabilityBreakdownQuerySchema,
        request.query,
      );
      return logisticsAvailabilityBreakdownResponseSchema.parse(
        await getLogisticsAvailabilityBreakdown(eventId, query),
      );
    },
  );

  app.get(
    '/events/:eventId/catalog-models',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const query = parseInput(logisticsCatalogModelsQuerySchema, request.query);
      return logisticsCatalogModelsResponseSchema.parse({
        items: await listLogisticsCatalogModels(eventId, query),
      });
    },
  );

  app.patch(
    '/events/:eventId/travel',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(eventTravelUpdateRequestSchema, request.body);
      const result = await updateLogisticsEventTravelFlag(
        eventId,
        input.isTravel,
        actorFrom(request),
        { syncVenue: input.syncVenue === true },
      );
      await audit(request, 'logistics.event.travel.update', eventId, {
        isTravel: input.isTravel,
        syncVenue: input.syncVenue === true,
      });
      publishRealtime({
        domain: 'logistics_team',
        action: 'travel.updated',
        eventId,
        actorUserId: getAuthContext(request).user.id,
      });
      return eventTravelUpdateResponseSchema.parse({
        success: true,
        ...result,
      });
    },
  );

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
      publishRealtime({
        domain: 'logistics_events',
        action: 'window.updated',
        eventId,
        actorUserId: getAuthContext(request).user.id,
      });
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.post(
    '/events/:eventId/send-to-warehouse',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      await sendLogisticsListToWarehouse(eventId, actorFrom(request));
      await audit(request, 'logistics.list.send_to_warehouse', eventId);
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  // Listas versionadas de equipamentos
  app.get(
    '/events/:eventId/equipment-lists',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      return equipmentListsResponseSchema.parse(
        await getEventEquipmentLists(eventId),
      );
    },
  );

  app.post(
    '/events/:eventId/equipment-lists/send',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const result = await sendEventEquipmentList(eventId, actorFrom(request));
      await audit(request, 'logistics.equipment_list.send', result.list.id, {
        eventId,
        listNumber: result.list.listNumber,
        isDelta: result.list.isDelta,
      });
      return equipmentListActionResponseSchema.parse(result);
    },
  );

  app.post(
    '/events/:eventId/equipment-lists/:listId/reopen',
    { preHandler: managePermission },
    async (request) => {
      const params = parseInput(
        z.object({
          eventId: idParamSchema.shape.id,
          listId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const result = await reopenEventEquipmentList(
        params.eventId,
        params.listId,
        actorFrom(request),
      );
      await audit(
        request,
        'logistics.equipment_list.reopen',
        params.listId,
        { eventId: params.eventId, listNumber: result.list.listNumber },
      );
      return equipmentListActionResponseSchema.parse(result);
    },
  );

  app.post(
    '/events/:eventId/return-to-draft',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      await returnLogisticsListToDraft(eventId, actorFrom(request));
      await audit(request, 'logistics.list.return_to_draft', eventId);
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  // Kits
  app.get('/kits', { preHandler: kitReadPermission }, async (request) => {
    const query = parseInput(logisticsKitsQuerySchema, request.query);
    return logisticsKitsResponseSchema.parse({
      kits: await listLogisticsKits(query),
    });
  });

  app.get('/kits/:id', { preHandler: kitReadPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    return logisticsKitResponseSchema.parse({
      kit: await getLogisticsKit(id),
    });
  });

  app.post('/kits', { preHandler: managePermission }, async (request, reply) => {
    const input = parseInput(logisticsKitCreateRequestSchema, request.body);
    const kit = await createLogisticsKit(input);
    await audit(request, 'logistics.kit.create', kit.id, {
      name: kit.name,
      unitId: kit.unitId,
      itemCount: kit.items.length,
    });
    publishKitChanged(
      'kits.updated',
      kit.id,
      getAuthContext(request).user.id,
    );
    return reply
      .code(201)
      .send(logisticsKitResponseSchema.parse({ kit }));
  });

  app.patch('/kits/:id', { preHandler: managePermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(logisticsKitUpdateRequestSchema, request.body);
    const kit = await updateLogisticsKit(id, input);
    await audit(request, 'logistics.kit.update', id, {
      fields: Object.keys(input),
      unitId: kit.unitId,
    });
    publishKitChanged('kits.updated', id, getAuthContext(request).user.id);
    return logisticsKitResponseSchema.parse({ kit });
  });

  app.patch(
    '/kits/:id/archive',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(warehouseArchiveRequestSchema, request.body);
      const kit = await setLogisticsKitActive(id, input.isActive);
      await audit(
        request,
        input.isActive
          ? 'logistics.kit.unarchive'
          : 'logistics.kit.archive',
        id,
        { isActive: input.isActive, unitId: kit.unitId },
      );
      publishKitChanged('kits.updated', id, getAuthContext(request).user.id);
      return logisticsKitResponseSchema.parse({ kit });
    },
  );

  app.delete(
    '/kits/:id',
    { preHandler: requireDeletePermission(['logistics:read', 'logistics:manage']) },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteLogisticsKit(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      publishKitChanged('kits.updated', id, auth.user.id);
      return successResponseSchema.parse({ success: true });
    },
  );

  // Lista de reserva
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
    '/events/:eventId/kits',
    { preHandler: managePermission },
    async (request, reply) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(logisticsKitApplyRequestSchema, request.body);
      const actor = actorFrom(request);
      const result = await applyLogisticsKit(eventId, input, actor);
      await audit(request, 'logistics.kit.apply', result.kitGroupId, {
        eventId,
        kitId: input.kitId,
        multiplier: input.multiplier,
        demandCount: result.demandIds.length,
      });
      return reply
        .code(201)
        .send(logisticsActionResponseSchema.parse({ success: true }));
    },
  );

  app.delete(
    '/events/:eventId/kit-groups/:bundleGroupId',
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
      await deleteLogisticsKitGroup(
        params.eventId,
        params.bundleGroupId,
        actor,
      );
      await audit(request, 'logistics.kit_group.delete', params.bundleGroupId, {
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
};
