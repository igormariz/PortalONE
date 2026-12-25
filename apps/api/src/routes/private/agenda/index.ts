import {
  agendaEventsQuerySchema,
  agendaEventsResponseSchema,
  crmLeadResponseSchema,
  crmLeadUpdateRequestSchema,
  eventResponseSchema,
  eventUpdateRequestSchema,
  idParamSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
} from '../../../auth/rbac.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import {
  getAgendaEventDetail,
  getAgendaLeadDetail,
  listAgendaEvents,
  updateAgendaEvent,
  updateAgendaLead,
  type AgendaActor,
} from '../../../modules/agenda/agenda.service.js';
import {
  listMyEventsAffectedUserIds,
  publishMyEventsUpdated,
} from '../../../modules/my-events/my-events.service.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';

export const AGENDA_READ_PERMISSIONS = [
  'events:read',
  'events:manage',
  'crm:read',
  'crm:manage',
  'crm:view_all',
  'logistics:read',
  'logistics:manage',
  'coordinator:read',
  'coordinator:manage',
  'coordinator:view_all',
  'contracts:read',
  'contracts:manage',
  'contracts:view_all',
  'settings:manage',
];

function actorFrom(request: FastifyRequest): AgendaActor {
  const auth = getAuthContext(request);
  return {
    userId: auth.user.id,
    permissions: auth.permissions,
    roles: auth.roles.map((role) => ({ slug: role.slug, name: role.name })),
  };
}

export const agendaRoutes: FastifyPluginAsync = async (app) => {
  const readPermission = requireAnyPermission(AGENDA_READ_PERMISSIONS);

  app.get(
    '/events',
    { preHandler: readPermission },
    async (request) => {
      const query = parseInput(agendaEventsQuerySchema, request.query);
      return agendaEventsResponseSchema.parse({
        rows: await listAgendaEvents(actorFrom(request), query),
      });
    },
  );

  app.get(
    '/events/:id',
    { preHandler: readPermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      return eventResponseSchema.parse({
        event: await getAgendaEventDetail(id, actorFrom(request)),
      });
    },
  );

  app.patch(
    '/events/:id',
    { preHandler: readPermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(eventUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const affectedBefore = await listMyEventsAffectedUserIds(id);
      const event = await updateAgendaEvent(id, input, actorFrom(request));
      const affectedAfter = await listMyEventsAffectedUserIds(id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'agenda.event.update',
          resource: 'events',
          resourceId: id,
          metadata: { fields: Object.keys(input) },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishRealtime({
        domain: 'events',
        action: 'event.updated',
        eventId: id,
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'crm',
        action: 'event.updated',
        entityId: event.leadId,
        eventId: id,
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'logistics_team',
        action: 'event.updated',
        eventId: id,
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'coordinator',
        action: 'event.updated',
        eventId: id,
        actorUserId: auth.user.id,
      });
      publishMyEventsUpdated(
        id,
        [...affectedBefore, ...affectedAfter],
        auth.user.id,
      );

      return eventResponseSchema.parse({ event });
    },
  );

  app.get(
    '/leads/:id',
    { preHandler: readPermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      return crmLeadResponseSchema.parse({
        lead: await getAgendaLeadDetail(id, actorFrom(request)),
      });
    },
  );

  app.patch(
    '/leads/:id',
    { preHandler: readPermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmLeadUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await updateAgendaLead(id, input, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'agenda.lead.update',
          resource: 'crm_leads',
          resourceId: id,
          metadata: { fields: Object.keys(input) },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishRealtime({
        domain: 'crm',
        action: 'crm.updated',
        entityId: lead.id,
        eventId: lead.linkedEvent?.id ?? null,
        actorUserId: auth.user.id,
      });

      return crmLeadResponseSchema.parse({ lead });
    },
  );
};
