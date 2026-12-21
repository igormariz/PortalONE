import {
  crmEventComplexitiesResponseSchema,
  crmEventComplexityCreateRequestSchema,
  crmEventComplexityResponseSchema,
  crmEventComplexityUpdateRequestSchema,
  crmEventLineResponseSchema,
  crmEventLinesResponseSchema,
  crmEventTypeCreateRequestSchema,
  crmEventTypeResponseSchema,
  crmEventTypeUpdateRequestSchema,
  crmEventTypesResponseSchema,
  crmLeadSourceResponseSchema,
  crmLeadSourcesResponseSchema,
  crmLossReasonResponseSchema,
  crmLossReasonsResponseSchema,
  crmReferenceCreateRequestSchema,
  crmReferenceUpdateRequestSchema,
  crmStageCreateRequestSchema,
  crmStageReorderRequestSchema,
  crmStageResponseSchema,
  crmStagesResponseSchema,
  crmStageUpdateRequestSchema,
  idParamSchema,
  successResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import {
  createCrmEventComplexity,
  createCrmEventLine,
  createCrmEventType,
  createCrmLeadSource,
  createCrmLossReason,
  createCrmStage,
  deleteCrmEventComplexity,
  deleteCrmEventLine,
  deleteCrmEventType,
  deleteCrmLeadSource,
  deleteCrmLossReason,
  deleteCrmStage,
  listCrmEventComplexities,
  listCrmEventLines,
  listCrmEventTypes,
  listCrmLeadSources,
  listCrmLossReasons,
  listCrmStages,
  reorderCrmStages,
  updateCrmEventComplexity,
  updateCrmEventLine,
  updateCrmEventType,
  updateCrmLeadSource,
  updateCrmLossReason,
  updateCrmStage,
} from '../../../modules/crm/crm-settings.service.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';

async function audit(
  request: FastifyRequest,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown> | null,
): Promise<void> {
  const auth = getAuthContext(request);
  const requestMetadata = getRequestMetadata(request);

  await recordAudit(
    {
      actorUserId: auth.user.id,
      action,
      resource: 'crm_settings',
      resourceId,
      metadata,
      ipAddress: requestMetadata.ipAddress,
    },
    request.log,
  );
}

function publishEventComplexityChanged(
  request: FastifyRequest,
  action: 'created' | 'updated' | 'deleted',
  complexityId: string,
): void {
  const actorUserId = getAuthContext(request).user.id;
  const eventAction = `crm.event_complexity.${action}`;

  publishRealtime({
    domain: 'settings',
    action: eventAction,
    entityId: complexityId,
    actorUserId,
  });
  publishRealtime({
    domain: 'crm',
    action: eventAction,
    entityId: complexityId,
    actorUserId,
  });
}

const readPermission = requireAnyPermission(['settings:read', 'settings:manage']);
const managePermission = requirePermission('settings:manage');
const deletePermission = requireDeletePermission(['settings:read', 'settings:manage']);

export const crmSettingsRoutes: FastifyPluginAsync = async (app) => {
  // Stages -----------------------------------------------------------------
  app.get('/stages', { preHandler: readPermission }, async () => {
    return crmStagesResponseSchema.parse({ stages: await listCrmStages() });
  });

  app.post('/stages', { preHandler: managePermission }, async (request, reply) => {
    const input = parseInput(crmStageCreateRequestSchema, request.body);
    const stage = await createCrmStage(input);
    await audit(request, 'crm_stage.create', stage.id, {
      slug: stage.slug,
      name: stage.name,
      stageKind: stage.stageKind,
    });
    return reply.code(201).send(crmStageResponseSchema.parse({ stage }));
  });

  app.put('/stages/reorder', { preHandler: managePermission }, async (request) => {
    const input = parseInput(crmStageReorderRequestSchema, request.body);
    const stages = await reorderCrmStages(input);
    await audit(request, 'crm_stage.reorder', 'stages', {
      items: input.items,
    });
    return crmStagesResponseSchema.parse({ stages });
  });

  app.patch('/stages/reorder', { preHandler: managePermission }, async (request) => {
    const input = parseInput(crmStageReorderRequestSchema, request.body);
    const stages = await reorderCrmStages(input);
    await audit(request, 'crm_stage.reorder', 'stages', {
      items: input.items,
    });
    return crmStagesResponseSchema.parse({ stages });
  });

  app.patch('/stages/:id', { preHandler: managePermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(crmStageUpdateRequestSchema, request.body);
    const stage = await updateCrmStage(id, input);
    await audit(request, 'crm_stage.update', stage.id, {
      fields: Object.keys(input),
    });
    return crmStageResponseSchema.parse({ stage });
  });

  app.delete('/stages/:id', { preHandler: deletePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const metadata = getRequestMetadata(request);
    await deleteCrmStage(id, {
      actorUserId: auth.user.id,
      ipAddress: metadata.ipAddress,
    });
    return successResponseSchema.parse({ success: true });
  });

  // Lead sources -----------------------------------------------------------
  app.get('/lead-sources', { preHandler: readPermission }, async () => {
    return crmLeadSourcesResponseSchema.parse({
      leadSources: await listCrmLeadSources(),
    });
  });

  app.post('/lead-sources', { preHandler: managePermission }, async (request, reply) => {
    const input = parseInput(crmReferenceCreateRequestSchema, request.body);
    const leadSource = await createCrmLeadSource(input);
    await audit(request, 'crm_lead_source.create', leadSource.id, {
      slug: leadSource.slug,
      name: leadSource.name,
    });
    return reply
      .code(201)
      .send(crmLeadSourceResponseSchema.parse({ leadSource }));
  });

  app.patch(
    '/lead-sources/:id',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmReferenceUpdateRequestSchema, request.body);
      const leadSource = await updateCrmLeadSource(id, input);
      await audit(request, 'crm_lead_source.update', id, {
        fields: Object.keys(input),
      });
      return crmLeadSourceResponseSchema.parse({ leadSource });
    },
  );

  app.delete(
    '/lead-sources/:id',
    { preHandler: deletePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteCrmLeadSource(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      return successResponseSchema.parse({ success: true });
    },
  );

  // Event lines ------------------------------------------------------------
  app.get('/event-lines', { preHandler: readPermission }, async () => {
    return crmEventLinesResponseSchema.parse({
      eventLines: await listCrmEventLines(),
    });
  });

  app.post('/event-lines', { preHandler: managePermission }, async (request, reply) => {
    const input = parseInput(crmReferenceCreateRequestSchema, request.body);
    const eventLine = await createCrmEventLine(input);
    await audit(request, 'crm_event_line.create', eventLine.id, {
      slug: eventLine.slug,
      name: eventLine.name,
    });
    return reply.code(201).send(crmEventLineResponseSchema.parse({ eventLine }));
  });

  app.patch(
    '/event-lines/:id',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmReferenceUpdateRequestSchema, request.body);
      const eventLine = await updateCrmEventLine(id, input);
      await audit(request, 'crm_event_line.update', id, {
        fields: Object.keys(input),
      });
      return crmEventLineResponseSchema.parse({ eventLine });
    },
  );

  app.delete(
    '/event-lines/:id',
    { preHandler: deletePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteCrmEventLine(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      return successResponseSchema.parse({ success: true });
    },
  );

  // Event types ------------------------------------------------------------
  app.get('/event-types', { preHandler: readPermission }, async () => {
    return crmEventTypesResponseSchema.parse({
      eventTypes: await listCrmEventTypes(),
    });
  });

  app.post('/event-types', { preHandler: managePermission }, async (request, reply) => {
    const input = parseInput(crmEventTypeCreateRequestSchema, request.body);
    const eventType = await createCrmEventType(input);
    await audit(request, 'crm_event_type.create', eventType.id, {
      slug: eventType.slug,
      name: eventType.name,
    });
    return reply.code(201).send(crmEventTypeResponseSchema.parse({ eventType }));
  });

  app.patch(
    '/event-types/:id',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmEventTypeUpdateRequestSchema, request.body);
      const eventType = await updateCrmEventType(id, input);
      await audit(request, 'crm_event_type.update', id, {
        fields: Object.keys(input),
      });
      return crmEventTypeResponseSchema.parse({ eventType });
    },
  );

  app.delete(
    '/event-types/:id',
    { preHandler: deletePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteCrmEventType(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      return successResponseSchema.parse({ success: true });
    },
  );

  // Loss reasons -----------------------------------------------------------
  app.get('/loss-reasons', { preHandler: readPermission }, async () => {
    return crmLossReasonsResponseSchema.parse({
      lossReasons: await listCrmLossReasons(),
    });
  });

  app.post('/loss-reasons', { preHandler: managePermission }, async (request, reply) => {
    const input = parseInput(crmReferenceCreateRequestSchema, request.body);
    const lossReason = await createCrmLossReason(input);
    await audit(request, 'crm_loss_reason.create', lossReason.id, {
      slug: lossReason.slug,
      name: lossReason.name,
    });
    return reply
      .code(201)
      .send(crmLossReasonResponseSchema.parse({ lossReason }));
  });

  app.patch(
    '/loss-reasons/:id',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmReferenceUpdateRequestSchema, request.body);
      const lossReason = await updateCrmLossReason(id, input);
      await audit(request, 'crm_loss_reason.update', id, {
        fields: Object.keys(input),
      });
      return crmLossReasonResponseSchema.parse({ lossReason });
    },
  );

  app.delete(
    '/loss-reasons/:id',
    { preHandler: deletePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteCrmLossReason(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      return successResponseSchema.parse({ success: true });
    },
  );

  // Event complexities -----------------------------------------------------
  app.get('/event-complexities', { preHandler: readPermission }, async () => {
    return crmEventComplexitiesResponseSchema.parse({
      eventComplexities: await listCrmEventComplexities(),
    });
  });

  app.post(
    '/event-complexities',
    { preHandler: managePermission },
    async (request, reply) => {
      const input = parseInput(crmEventComplexityCreateRequestSchema, request.body);
      const eventComplexity = await createCrmEventComplexity(input);
      await audit(request, 'crm_event_complexity.create', eventComplexity.id, {
        name: eventComplexity.name,
        sortOrder: eventComplexity.sortOrder,
        isActive: eventComplexity.isActive,
      });
      publishEventComplexityChanged(request, 'created', eventComplexity.id);
      return reply
        .code(201)
        .send(crmEventComplexityResponseSchema.parse({ eventComplexity }));
    },
  );

  app.patch(
    '/event-complexities/:id',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmEventComplexityUpdateRequestSchema, request.body);
      const eventComplexity = await updateCrmEventComplexity(id, input);
      await audit(request, 'crm_event_complexity.update', id, {
        fields: Object.keys(input),
      });
      publishEventComplexityChanged(request, 'updated', id);
      return crmEventComplexityResponseSchema.parse({ eventComplexity });
    },
  );

  app.delete(
    '/event-complexities/:id',
    { preHandler: deletePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteCrmEventComplexity(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      publishEventComplexityChanged(request, 'deleted', id);
      return successResponseSchema.parse({ success: true });
    },
  );
};
