import {
  idParamSchema,
  logisticsTeamTemplatesCatalogResponseSchema,
  logisticsTeamTemplateResponseSchema,
  logisticsTeamTemplateUpsertRequestSchema,
  successResponseSchema,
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
  deleteLogisticsTeamTemplate,
  getLogisticsTeamTemplatesCatalog,
  upsertLogisticsTeamTemplate,
} from '../../../modules/settings/logistics-team-templates.service.js';

function publishTeamTemplateUpdated(
  request: FastifyRequest,
  action: string,
  entityId: string,
): void {
  const actorUserId = getAuthContext(request).user.id;
  for (const domain of ['settings', 'logistics_team'] as const) {
    publishRealtime({
      domain,
      action,
      entityId,
      actorUserId,
    });
  }
}

export const logisticsSettingsRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/team-templates',
    {
      preHandler: requireAnyPermission(['settings:read', 'settings:manage']),
    },
    async () => {
      return logisticsTeamTemplatesCatalogResponseSchema.parse(
        await getLogisticsTeamTemplatesCatalog(),
      );
    },
  );

  const saveHandler = async (request: FastifyRequest) => {
    const auth = getAuthContext(request);
    const input = parseInput(
      logisticsTeamTemplateUpsertRequestSchema,
      request.body,
    );
    const { template, created } = await upsertLogisticsTeamTemplate(input);
    const metadata = getRequestMetadata(request);

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'logistics_team_template.upsert',
        resource: 'settings',
        resourceId: template.id,
        metadata: {
          created,
          eventTypeId: template.eventTypeId,
          eventComplexityId: template.eventComplexityId,
          itemCount: template.items.length,
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    publishTeamTemplateUpdated(
      request,
      created
        ? 'logistics_team_template.created'
        : 'logistics_team_template.updated',
      template.id,
    );

    return { created, template };
  };

  app.put(
    '/team-templates',
    { preHandler: requirePermission('settings:manage') },
    async (request, reply) => {
      const result = await saveHandler(request);
      return reply
        .code(result.created ? 201 : 200)
        .send(
          logisticsTeamTemplateResponseSchema.parse({
            success: true,
            template: result.template,
          }),
        );
    },
  );

  app.post(
    '/team-templates',
    { preHandler: requirePermission('settings:manage') },
    async (request, reply) => {
      const result = await saveHandler(request);
      return reply
        .code(result.created ? 201 : 200)
        .send(
          logisticsTeamTemplateResponseSchema.parse({
            success: true,
            template: result.template,
          }),
        );
    },
  );

  app.delete(
    '/team-templates/:templateId',
    {
      preHandler: requireDeletePermission(['settings:read', 'settings:manage']),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { templateId } = parseInput(
        z.object({ templateId: idParamSchema.shape.id }),
        request.params,
      );
      const metadata = getRequestMetadata(request);

      await deleteLogisticsTeamTemplate(templateId, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

      publishTeamTemplateUpdated(
        request,
        'logistics_team_template.deleted',
        templateId,
      );

      return successResponseSchema.parse({ success: true });
    },
  );
};
