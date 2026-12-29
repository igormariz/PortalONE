import {
  coordinatorAssignmentCreateRequestSchema,
  coordinatorAssignmentCreateResponseSchema,
  coordinatorAttendanceUpdateRequestSchema,
  coordinatorAttendanceUpdateResponseSchema,
  coordinatorCandidatesQuerySchema,
  coordinatorCandidatesResponseSchema,
  coordinatorCheckpointRequestSchema,
  coordinatorCheckpointResponseSchema,
  coordinatorDayCreateRequestSchema,
  coordinatorDayCreateResponseSchema,
  coordinatorEventDetailSchema,
  coordinatorEventsQuerySchema,
  coordinatorEventsResponseSchema,
  idParamSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
} from '../../../auth/rbac.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import { publishMyEventsUpdated } from '../../../modules/my-events/my-events.service.js';
import {
  type CoordinatorActor,
  createCoordinatorAssignment,
  createCoordinatorDay,
  getCoordinatorEventDetail,
  listCoordinatorCandidates,
  listCoordinatorEvents,
  registerCoordinatorCheckpoint,
  updateCoordinatorAssignmentAttendance,
} from '../../../modules/coordinator/coordinator.service.js';

const readPermission = requireAnyPermission([
  'coordinator:read',
  'coordinator:manage',
  'coordinator:view_all',
]);
const managePermission = requireAnyPermission([
  'coordinator:manage',
  'coordinator:view_all',
]);

const eventParamsSchema = z.object({ eventId: idParamSchema.shape.id });
const dayParamsSchema = z.object({
  eventId: idParamSchema.shape.id,
  dayId: idParamSchema.shape.id,
});
const assignmentParamsSchema = z.object({
  eventId: idParamSchema.shape.id,
  assignmentId: idParamSchema.shape.id,
});

function actorFrom(request: FastifyRequest): CoordinatorActor {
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
      resource: 'coordinator',
      resourceId,
      metadata,
      ipAddress: requestMetadata.ipAddress,
    },
    request.log,
  );
}

function publishCoordinatorUpdate(
  request: FastifyRequest,
  action: string,
  eventId: string,
  entityId?: string | null,
) {
  const actorUserId = getAuthContext(request).user.id;
  for (const domain of ['coordinator', 'events', 'logistics_team'] as const) {
    publishRealtime({
      domain,
      action,
      eventId,
      entityId: entityId ?? null,
      actorUserId,
    });
  }
}

export const coordinatorRoutes: FastifyPluginAsync = async (app) => {
  app.get('/events', { preHandler: readPermission }, async (request) => {
    const query = parseInput(coordinatorEventsQuerySchema, request.query);
    return coordinatorEventsResponseSchema.parse(
      await listCoordinatorEvents(actorFrom(request), query),
    );
  });

  app.get(
    '/events/:eventId',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(eventParamsSchema, request.params);
      return coordinatorEventDetailSchema.parse(
        await getCoordinatorEventDetail(actorFrom(request), eventId),
      );
    },
  );

  app.post(
    '/events/:eventId/days/:dayId/checkpoint',
    { preHandler: managePermission },
    async (request) => {
      const { eventId, dayId } = parseInput(dayParamsSchema, request.params);
      const input = parseInput(
        coordinatorCheckpointRequestSchema,
        request.body,
      );
      const result = await registerCoordinatorCheckpoint(
        actorFrom(request),
        eventId,
        dayId,
        input,
      );
      await audit(
        request,
        'coordinator.checkpoint.register',
        result.dayId,
        {
          eventId,
          checkpoint: input.checkpoint,
          mode: input.mode,
          isManualDatetime: result.isManualDatetime,
          occurredAt: result.occurredAt,
        },
      );
      publishCoordinatorUpdate(
        request,
        input.checkpoint === 'START' ? 'field.started' : 'field.finished',
        eventId,
        result.dayId,
      );
      return coordinatorCheckpointResponseSchema.parse(result);
    },
  );

  app.post(
    '/events/:eventId/days',
    { preHandler: managePermission },
    async (request, reply) => {
      const { eventId } = parseInput(eventParamsSchema, request.params);
      const input = parseInput(coordinatorDayCreateRequestSchema, request.body);
      const result = await createCoordinatorDay(
        actorFrom(request),
        eventId,
        input,
      );
      await audit(request, 'coordinator.day.create', result.day.id, {
        eventId,
        stageType: input.stageType,
        workDate: input.workDate,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
      });
      publishCoordinatorUpdate(request, 'field.day.added', eventId, result.day.id);
      return reply
        .code(201)
        .send(coordinatorDayCreateResponseSchema.parse(result));
    },
  );

  app.get(
    '/events/:eventId/candidates',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(eventParamsSchema, request.params);
      const query = parseInput(
        coordinatorCandidatesQuerySchema,
        request.query,
      );
      return coordinatorCandidatesResponseSchema.parse(
        await listCoordinatorCandidates(actorFrom(request), eventId, query),
      );
    },
  );

  app.post(
    '/events/:eventId/days/:dayId/assignments',
    { preHandler: managePermission },
    async (request, reply) => {
      const { eventId, dayId } = parseInput(dayParamsSchema, request.params);
      const input = parseInput(
        coordinatorAssignmentCreateRequestSchema,
        request.body,
      );
      const result = await createCoordinatorAssignment(
        actorFrom(request),
        eventId,
        dayId,
        input,
      );
      await audit(
        request,
        'coordinator.assignment.create',
        result.assignment.id,
        {
          eventId,
          dayId,
          userId: input.userId,
          jobFunctionId: input.jobFunctionId ?? null,
        },
      );
      publishCoordinatorUpdate(
        request,
        'field.assignment.added',
        eventId,
        result.assignment.id,
      );
      publishMyEventsUpdated(eventId, [result.assignment.userId], getAuthContext(request).user.id);
      return reply
        .code(201)
        .send(coordinatorAssignmentCreateResponseSchema.parse(result));
    },
  );

  app.patch(
    '/events/:eventId/assignments/:assignmentId/attendance',
    { preHandler: managePermission },
    async (request) => {
      const { eventId, assignmentId } = parseInput(
        assignmentParamsSchema,
        request.params,
      );
      const input = parseInput(
        coordinatorAttendanceUpdateRequestSchema,
        request.body,
      );
      const result = await updateCoordinatorAssignmentAttendance(
        actorFrom(request),
        eventId,
        assignmentId,
        input,
      );
      await audit(
        request,
        'coordinator.attendance.update',
        result.assignment.id,
        {
          eventId,
          assignmentId: result.assignment.id,
          userId: result.assignment.userId,
          attendanceStatus: input.attendanceStatus,
          isAbsent: result.assignment.isAbsent,
          isLate: result.assignment.isLate,
          lateMinutes: result.assignment.lateMinutes,
          attendanceMarkedAt: result.assignment.attendanceMarkedAt,
          valuesZeroed: result.assignment.isAbsent,
          zeroedValues: result.assignment.isAbsent
            ? { feeCents: 0, travelExtraCents: 0, otherExtraCents: 0 }
            : null,
        },
      );
      publishCoordinatorUpdate(
        request,
        'field.attendance.updated',
        eventId,
        result.assignment.id,
      );
      publishMyEventsUpdated(
        eventId,
        [result.assignment.userId],
        getAuthContext(request).user.id,
      );
      return coordinatorAttendanceUpdateResponseSchema.parse(result);
    },
  );
};
