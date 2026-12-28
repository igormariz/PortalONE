import {
  eventTeamAssignmentCreateRequestSchema,
  eventTeamAssignmentResponseSchema,
  eventTeamAssignmentUpdateRequestSchema,
  eventTeamBoardQuerySchema,
  eventTeamBoardResponseSchema,
  eventTeamCandidatesQuerySchema,
  eventTeamCandidatesResponseSchema,
  eventTeamCoordinatorResponseSchema,
  eventTeamCoordinatorUpdateRequestSchema,
  eventTeamDayCountsRequestSchema,
  eventTeamDayCreateRequestSchema,
  eventTeamDayResponseSchema,
  eventTeamDayUpdateRequestSchema,
  eventTeamEventLinesResponseSchema,
  eventTeamMutationResponseSchema,
  eventTeamPickerQuerySchema,
  eventTeamPickerResponseSchema,
  eventTeamResponseSchema,
  eventTeamTechnicalExecutionSyncRequestSchema,
  eventTeamTechnicalExecutionUsersQuerySchema,
  eventTeamTechnicalExecutionUsersResponseSchema,
  idParamSchema,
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
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import {
  getEventCoordinatorUserId,
  publishMyEventsUpdated,
} from '../../../modules/my-events/my-events.service.js';
import {
  createEventTeamAssignment,
  createEventTeamDay,
  deleteEventTeamAssignment,
  deleteEventTeamDay,
  getEventTeam,
  getEventTeamBoard,
  getEventTeamPicker,
  getEventTechnicalExecutionUsers,
  listEventTeamCandidates,
  listEventTeamEventLines,
  syncEventTechnicalExecutionTeam,
  updateEventTeamAssignment,
  updateEventTeamCoordinator,
  updateEventTeamDay,
  updateEventTeamDayCounts,
} from '../../../modules/logistics/event-team.service.js';

const readPermission = requireAnyPermission([
  'logistics:read',
  'logistics:manage',
]);
const managePermission = requirePermission('logistics:manage');

async function publishTeamUpdated(
  request: FastifyRequest,
  eventId: string,
  affectedUserIds: Iterable<string>,
): Promise<void> {
  const actorUserId = getAuthContext(request).user.id;
  for (const domain of ['logistics_team', 'coordinator'] as const) {
    publishRealtime({
      domain,
      action: 'team.updated',
      eventId,
      actorUserId,
    });
  }
  publishMyEventsUpdated(eventId, affectedUserIds, actorUserId);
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

function eventIdParam(request: FastifyRequest) {
  return parseInput(
    z.object({ eventId: idParamSchema.shape.id }),
    request.params,
  );
}

function eventDayParams(request: FastifyRequest) {
  return parseInput(
    z.object({
      eventId: idParamSchema.shape.id,
      dayId: idParamSchema.shape.id,
    }),
    request.params,
  );
}

function eventAssignmentParams(request: FastifyRequest) {
  return parseInput(
    z.object({
      eventId: idParamSchema.shape.id,
      assignmentId: idParamSchema.shape.id,
    }),
    request.params,
  );
}

export const eventTeamRoutes: FastifyPluginAsync = async (app) => {
  app.get('/event-lines', { preHandler: readPermission }, async () => {
    return eventTeamEventLinesResponseSchema.parse({
      eventLines: await listEventTeamEventLines(),
    });
  });

  app.get(
    '/team/technical-execution-users',
    { preHandler: readPermission },
    async (request) => {
      const query = parseInput(
        eventTeamTechnicalExecutionUsersQuerySchema,
        request.query,
      );
      const users = await getEventTechnicalExecutionUsers(query.eventId);
      return eventTeamTechnicalExecutionUsersResponseSchema.parse({
        users,
        items: users,
      });
    },
  );

  app.get('/team-board', { preHandler: readPermission }, async (request) => {
    const query = parseInput(eventTeamBoardQuerySchema, request.query);
    return eventTeamBoardResponseSchema.parse(await getEventTeamBoard(query));
  });

  app.get('/team/candidates', { preHandler: readPermission }, async (request) => {
    const query = parseInput(eventTeamCandidatesQuerySchema, request.query);
    const candidates = await listEventTeamCandidates(query);
    return eventTeamCandidatesResponseSchema.parse({
      candidates,
      items: candidates,
    });
  });

  app.get(
    '/events/:eventId/team/picker',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = eventIdParam(request);
      const query = parseInput(eventTeamPickerQuerySchema, request.query);
      return eventTeamPickerResponseSchema.parse(
        await getEventTeamPicker(eventId, query),
      );
    },
  );

  app.get(
    '/events/:eventId/team',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = eventIdParam(request);
      return eventTeamResponseSchema.parse(await getEventTeam(eventId));
    },
  );

  app.patch(
    '/events/:eventId/team/coordinator',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = eventIdParam(request);
      const input = parseInput(
        eventTeamCoordinatorUpdateRequestSchema,
        request.body,
      );
      const previousCoordinatorUserId = await getEventCoordinatorUserId(eventId);
      const team = await updateEventTeamCoordinator(eventId, input);
      const affectedUserIds = [
        previousCoordinatorUserId,
        team.coordinator?.userId ?? null,
      ].filter((userId): userId is string => Boolean(userId));
      await audit(request, 'logistics.team.coordinator.update', eventId, {
        coordinatorUserId: input.coordinatorUserId,
        coordinatorJobFunctionId: input.coordinatorJobFunctionId ?? null,
        coordinatorFeeCents: input.coordinatorFeeCents ?? null,
      });
      await publishTeamUpdated(request, eventId, affectedUserIds);
      return eventTeamCoordinatorResponseSchema.parse({
        success: true,
        team,
        coordinator: team.coordinator,
      });
    },
  );

  app.put(
    '/events/:eventId/team/days/counts',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = eventIdParam(request);
      const input = parseInput(eventTeamDayCountsRequestSchema, request.body);
      const team = await updateEventTeamDayCounts(eventId, input);
      await audit(request, 'logistics.team.days.counts.update', eventId, {
        montagem: input.montagem ?? null,
        execucao: input.execucao ?? null,
        desmontagem: input.desmontagem ?? null,
      });
      await publishTeamUpdated(request, eventId, []);
      return eventTeamMutationResponseSchema.parse({ success: true, team });
    },
  );

  app.post(
    '/events/:eventId/team/days',
    { preHandler: managePermission },
    async (request, reply) => {
      const { eventId } = eventIdParam(request);
      const input = parseInput(eventTeamDayCreateRequestSchema, request.body);
      const { team, day } = await createEventTeamDay(eventId, input);
      await audit(request, 'logistics.team.day.create', day.id, {
        eventId,
        stageType: day.stageType,
        workDate: day.workDate,
      });
      await publishTeamUpdated(request, eventId, []);
      return reply
        .code(201)
        .send(eventTeamDayResponseSchema.parse({ success: true, team, day }));
    },
  );

  app.patch(
    '/events/:eventId/team/days/:dayId',
    { preHandler: managePermission },
    async (request) => {
      const { eventId, dayId } = eventDayParams(request);
      const input = parseInput(eventTeamDayUpdateRequestSchema, request.body);
      const { team, day, affectedUserIds } = await updateEventTeamDay(
        eventId,
        dayId,
        input,
      );
      await audit(request, 'logistics.team.day.update', dayId, {
        eventId,
        fields: Object.keys(input),
        workDate: day.workDate,
        startTime: day.startTime,
        endTime: day.endTime,
      });
      await publishTeamUpdated(request, eventId, affectedUserIds);
      return eventTeamDayResponseSchema.parse({ success: true, team, day });
    },
  );

  app.delete(
    '/events/:eventId/team/days/:dayId',
    { preHandler: managePermission },
    async (request) => {
      const { eventId, dayId } = eventDayParams(request);
      const { team, affectedUserIds } = await deleteEventTeamDay(
        eventId,
        dayId,
      );
      await audit(request, 'logistics.team.day.delete', dayId, { eventId });
      await publishTeamUpdated(request, eventId, affectedUserIds);
      return eventTeamMutationResponseSchema.parse({ success: true, team });
    },
  );

  app.route({
    method: ['PUT', 'POST'],
    url: '/events/:eventId/team/technical-execution',
    preHandler: managePermission,
    handler: async (request) => {
      const { eventId } = eventIdParam(request);
      const input = parseInput(
        eventTeamTechnicalExecutionSyncRequestSchema,
        request.body,
      );
      const { team, affectedUserIds } = await syncEventTechnicalExecutionTeam(
        eventId,
        input,
      );
      await audit(request, 'logistics.team.technical_execution.sync', eventId, {
        itemCount: input.items.length,
        dayIds: [...new Set(input.items.map((item) => item.dayId))],
        userIds: [...new Set(input.items.map((item) => item.userId))],
      });
      await publishTeamUpdated(request, eventId, affectedUserIds);
      return eventTeamMutationResponseSchema.parse({ success: true, team });
    },
  });

  app.post(
    '/events/:eventId/team/days/:dayId/assignments',
    { preHandler: managePermission },
    async (request, reply) => {
      const { eventId, dayId } = eventDayParams(request);
      const input = parseInput(
        eventTeamAssignmentCreateRequestSchema,
        request.body,
      );
      const { team, assignment } = await createEventTeamAssignment(
        eventId,
        dayId,
        input,
      );
      await audit(
        request,
        'logistics.team.assignment.create',
        assignment.id,
        {
          eventId,
          dayId,
          userId: assignment.userId,
          jobFunctionId: assignment.jobFunctionId,
        },
      );
      await publishTeamUpdated(request, eventId, [assignment.userId]);
      return reply
        .code(201)
        .send(
          eventTeamAssignmentResponseSchema.parse({
            success: true,
            team,
            assignment,
          }),
        );
    },
  );

  app.patch(
    '/events/:eventId/team/assignments/:assignmentId',
    { preHandler: managePermission },
    async (request) => {
      const { eventId, assignmentId } = eventAssignmentParams(request);
      const input = parseInput(
        eventTeamAssignmentUpdateRequestSchema,
        request.body,
      );
      const { team, assignment } = await updateEventTeamAssignment(
        eventId,
        assignmentId,
        input,
      );
      await audit(
        request,
        'logistics.team.assignment.update',
        assignmentId,
        {
          eventId,
          fields: Object.keys(input),
          userId: assignment.userId,
          jobFunctionId: assignment.jobFunctionId,
        },
      );
      await publishTeamUpdated(request, eventId, [assignment.userId]);
      publishRealtime({
        domain: 'coordinator',
        action: 'field.assignment.updated',
        eventId,
        entityId: assignment.id,
        actorUserId: getAuthContext(request).user.id,
      });
      return eventTeamAssignmentResponseSchema.parse({
        success: true,
        team,
        assignment,
      });
    },
  );

  app.delete(
    '/events/:eventId/team/assignments/:assignmentId',
    { preHandler: managePermission },
    async (request) => {
      const { eventId, assignmentId } = eventAssignmentParams(request);
      const { team, affectedUserIds } = await deleteEventTeamAssignment(
        eventId,
        assignmentId,
      );
      await audit(
        request,
        'logistics.team.assignment.delete',
        assignmentId,
        { eventId },
      );
      await publishTeamUpdated(request, eventId, affectedUserIds);
      return eventTeamMutationResponseSchema.parse({ success: true, team });
    },
  );
};
