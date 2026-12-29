import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import {
  eventActivityCreateRequestSchema,
  eventListQuerySchema,
  eventListResponseSchema,
  eventLogisticsWindowRequestSchema,
  eventResponseSchema,
  eventStatusChangeRequestSchema,
  eventStatusLogsResponseSchema,
  eventTravelUpdateRequestSchema,
  eventUpdateRequestSchema,
  idParamSchema,
  successResponseSchema,
  technicalProjectListResponseSchema,
  technicalProjectUploadResponseSchema,
} from '@portalone/shared';
import type {
  FastifyPluginAsync,
  FastifyReply,
  FastifyRequest,
} from 'fastify';
import { z } from 'zod';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import { broadcastEventLifecycleUpdate } from '../../../modules/events/event-lifecycle-realtime.service.js';
import {
  listMyEventsAffectedUserIds,
  publishMyEventsUpdated,
} from '../../../modules/my-events/my-events.service.js';
import { getLeadDocumentFile } from '../../../modules/crm/crm-documents.service.js';
import {
  assertCanViewEvent,
  type EventActor,
} from '../../../modules/events/event-access.service.js';
import {
  addEventActivity,
  changeEventStatus,
  deleteEvent,
  getEventDetail,
  listEvents,
  updateEvent,
  updateEventTravel,
  updateLogisticsWindow,
} from '../../../modules/events/events.service.js';
import { listEventStatusLogs } from '../../../modules/logistics/event-equipment-lists.service.js';
import {
  buildTechnicalProjectDownloadFilename,
  getEventTechnicalProjectFile,
  listEventTechnicalProjects,
  uploadEventTechnicalProject,
} from '../../../modules/events/event-technical-projects.service.js';
import { generateSeparatedEquipmentPdf } from '../../../modules/events/event-separated-equipment-pdf.service.js';

function actorFrom(request: FastifyRequest): EventActor {
  const auth = getAuthContext(request);
  return {
    userId: auth.user.id,
    permissions: auth.permissions,
  };
}

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
}

function sendPdfAttachment(
  reply: FastifyReply,
  buffer: Buffer,
  filename: string,
) {
  return reply
    .header('Content-Type', 'application/pdf')
    .header(
      'Content-Disposition',
      `attachment; filename="${sanitizeFilename(filename)}"`,
    )
    .header('Cache-Control', 'private, no-store')
    .header('X-Content-Type-Options', 'nosniff')
    .header('Content-Length', String(buffer.length))
    .send(buffer);
}

function isMultipartTooLargeError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: unknown; statusCode?: unknown };
  return (
    candidate.code === 'FST_REQ_FILE_TOO_LARGE' ||
    candidate.statusCode === 413
  );
}

async function readTechnicalProjectPdf(request: FastifyRequest): Promise<{
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
}> {
  if (!request.isMultipart()) {
    throw new HttpError(
      400,
      'MULTIPART_REQUIRED',
      'Envie o PDF usando multipart/form-data.',
    );
  }

  let part: Awaited<ReturnType<FastifyRequest['file']>>;
  try {
    part = await request.file();
  } catch (error) {
    if (isMultipartTooLargeError(error)) {
      throw new HttpError(
        413,
        'FILE_TOO_LARGE',
        'O PDF do projeto técnico deve ter no máximo 25 MB.',
      );
    }
    throw error;
  }

  if (!part) {
    throw new HttpError(
      400,
      'FILE_REQUIRED',
      'Selecione o arquivo PDF do projeto técnico.',
    );
  }

  let buffer: Buffer;
  try {
    buffer = await part.toBuffer();
  } catch (error) {
    if (isMultipartTooLargeError(error)) {
      throw new HttpError(
        413,
        'FILE_TOO_LARGE',
        'O PDF do projeto técnico deve ter no máximo 25 MB.',
      );
    }
    throw error;
  }

  return {
    buffer,
    originalFilename: part.filename,
    mimeType: part.mimetype,
  };
}

const readPermission = requireAnyPermission(['events:read', 'events:manage']);
const technicalProjectReadPermission = requireAnyPermission([
  'logistics:read',
  'logistics:manage',
  'coordinator:read',
  'coordinator:manage',
  'coordinator:view_all',
]);
const technicalProjectManagePermission = requirePermission('logistics:manage');
const technicalProjectEventParamsSchema = z.object({
  eventId: idParamSchema.shape.id,
});
const technicalProjectVersionParamsSchema = z.object({
  eventId: idParamSchema.shape.id,
  versionId: idParamSchema.shape.id,
});

export const eventRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', { preHandler: readPermission }, async (request) => {
    const query = parseInput(eventListQuerySchema, request.query);
    return eventListResponseSchema.parse(await listEvents(query, actorFrom(request)));
  });

  app.get('/:id', { preHandler: readPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    return eventResponseSchema.parse({
      event: await getEventDetail(id, actorFrom(request)),
    });
  });

  const statusLogsReadPermission = requireAnyPermission([
    'events:read',
    'events:manage',
    'logistics:read',
    'logistics:manage',
    'equipment:read',
    'equipment:manage',
  ]);

  app.get(
    '/:eventId/status-logs',
    { preHandler: statusLogsReadPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      return eventStatusLogsResponseSchema.parse(
        await listEventStatusLogs(eventId),
      );
    },
  );

  app.patch('/:id', { preHandler: readPermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(eventUpdateRequestSchema, request.body);
    const metadata = getRequestMetadata(request);
    const affectsMyEvents =
      input.name !== undefined ||
      input.eventStartAt !== undefined ||
      input.eventEndAt !== undefined ||
      input.eventDurationMinutes !== undefined;
    const affectedBefore = affectsMyEvents
      ? await listMyEventsAffectedUserIds(id)
      : [];
    const event = await updateEvent(id, input, actorFrom(request));
    const affectedAfter = affectsMyEvents
      ? await listMyEventsAffectedUserIds(id)
      : [];

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'event.update',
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
    broadcastEventLifecycleUpdate({
      action: 'event.updated',
      eventId: id,
      entityId: id,
      actorUserId: auth.user.id,
    });
    return eventResponseSchema.parse({ event });
  });

  app.patch(
    '/:id/travel',
    { preHandler: readPermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(eventTravelUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const event = await updateEventTravel(id, input.isTravel, actorFrom(request));
      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'event.travel.update',
          resource: 'events',
          resourceId: id,
          metadata: { isTravel: input.isTravel },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );
      publishRealtime({
        domain: 'logistics_team',
        action: 'travel.updated',
        eventId: id,
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'events',
        action: 'event.updated',
        eventId: id,
        actorUserId: auth.user.id,
      });
      broadcastEventLifecycleUpdate({
        action: 'event.updated',
        eventId: id,
        entityId: id,
        actorUserId: auth.user.id,
      });
      return eventResponseSchema.parse({ event });
    },
  );

  app.patch(
    '/:id/logistics-window',
    {
      preHandler: requireAnyPermission([
        'events:read',
        'events:manage',
        'logistics:read',
        'logistics:manage',
      ]),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(eventLogisticsWindowRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const event = await updateLogisticsWindow(id, input, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'event.logistics_window.update',
          resource: 'events',
          resourceId: id,
          metadata: {
            logisticsDepartureAt: input.logisticsDepartureAt,
            logisticsReturnAt: input.logisticsReturnAt,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishRealtime({
        domain: 'logistics_events',
        action: 'window.updated',
        eventId: id,
        actorUserId: auth.user.id,
      });
      broadcastEventLifecycleUpdate({
        action: 'window.updated',
        eventId: id,
        entityId: id,
        actorUserId: auth.user.id,
      });
      return eventResponseSchema.parse({ event });
    },
  );

  app.post('/:id/status', { preHandler: readPermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(eventStatusChangeRequestSchema, request.body);
    const metadata = getRequestMetadata(request);
    const affectedBefore = await listMyEventsAffectedUserIds(id);
    const event = await changeEventStatus(id, input, actorFrom(request));
    const affectedAfter = await listMyEventsAffectedUserIds(id);

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'event.status.change',
        resource: 'events',
        resourceId: id,
        metadata: { status: input.status, reason: input.reason ?? null },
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
    publishMyEventsUpdated(
      id,
      [...affectedBefore, ...affectedAfter],
      auth.user.id,
    );
    broadcastEventLifecycleUpdate({
      action: 'event.status.changed',
      eventId: id,
      entityId: id,
      actorUserId: auth.user.id,
    });
    return eventResponseSchema.parse({ event });
  });

  app.post(
    '/:id/activities',
    { preHandler: readPermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(eventActivityCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const event = await addEventActivity(id, input.body, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'event.activity.create',
          resource: 'events',
          resourceId: id,
          metadata: { kind: 'NOTE' },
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
      return eventResponseSchema.parse({ event });
    },
  );

  app.get(
    '/:id/project-documents/:docId/file',
    { preHandler: readPermission },
    async (request, reply) => {
      const params = parseInput(
        idParamSchema.extend({ docId: idParamSchema.shape.id }),
        request.params,
      );
      const eventAccess = await assertCanViewEvent(params.id, actorFrom(request));
      const { document, absolutePath } = await getLeadDocumentFile(
        eventAccess.event.leadId,
        params.docId,
      );

      if (document.kind !== 'PROJECT') {
        throw new HttpError(
          404,
          'EVENT_PROJECT_DOCUMENT_NOT_FOUND',
          'Projeto técnico não encontrado.',
        );
      }

      try {
        await access(absolutePath);
      } catch {
        throw new HttpError(
          404,
          'EVENT_PROJECT_DOCUMENT_FILE_NOT_FOUND',
          'Arquivo do projeto técnico não encontrado.',
        );
      }

      const asciiName = sanitizeFilename(document.originalFilename);
      reply
        .header('Content-Type', 'application/pdf')
        .header(
          'Content-Disposition',
          `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(
            document.originalFilename,
          )}`,
        )
        .header('Cache-Control', 'private, no-store')
        .header('X-Content-Type-Options', 'nosniff');

      return reply.send(createReadStream(absolutePath));
    },
  );

  app.delete(
    '/:id',
    { preHandler: requireDeletePermission(['events:read', 'events:manage']) },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      // Coleta antes: a exclusão remove atribuições em cascata.
      const affectedBefore = await listMyEventsAffectedUserIds(id);
      await deleteEvent(id, actorFrom(request), {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      publishRealtime({
        domain: 'events',
        action: 'event.updated',
        eventId: id,
        actorUserId: auth.user.id,
      });
      broadcastEventLifecycleUpdate({
        action: 'event.deleted',
        eventId: id,
        entityId: id,
        actorUserId: auth.user.id,
      });
      publishMyEventsUpdated(id, affectedBefore, auth.user.id);
      return successResponseSchema.parse({ success: true });
    },
  );

  app.get(
    '/:eventId/technical-projects',
    { preHandler: technicalProjectReadPermission },
    async (request) => {
      const { eventId } = parseInput(
        technicalProjectEventParamsSchema,
        request.params,
      );
      return technicalProjectListResponseSchema.parse(
        await listEventTechnicalProjects(eventId),
      );
    },
  );

  app.post(
    '/:eventId/technical-projects',
    { preHandler: technicalProjectManagePermission },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const { eventId } = parseInput(
        technicalProjectEventParamsSchema,
        request.params,
      );
      const upload = await readTechnicalProjectPdf(request);
      const result = await uploadEventTechnicalProject({
        eventId,
        buffer: upload.buffer,
        filename: upload.originalFilename,
        mimeType: upload.mimeType,
        uploadedByUserId: auth.user.id,
      });
      const metadata = getRequestMetadata(request);
      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'event.technical_project.uploaded',
          resource: 'events',
          resourceId: eventId,
          metadata: {
            eventId,
            versionNumber: result.version.versionNumber,
            originalFilename: result.version.originalFilename,
            sizeBytes: result.version.sizeBytes,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );
      for (const domain of [
        'events',
        'logistics_events',
        'coordinator',
      ] as const) {
        publishRealtime({
          domain,
          action: 'event.technical_project.uploaded',
          eventId,
          entityId: result.version.id,
          actorUserId: auth.user.id,
        });
      }
      return reply.code(201).send(
        technicalProjectUploadResponseSchema.parse({
          success: true,
          version: result.version,
          currentVersion: result.list.currentVersion ?? result.version,
          previousVersions: result.list.previousVersions,
          totalVersions: result.list.totalVersions,
        }),
      );
    },
  );

  app.get(
    '/:eventId/technical-projects/current/download',
    { preHandler: technicalProjectReadPermission },
    async (request, reply) => {
      const { eventId } = parseInput(
        technicalProjectEventParamsSchema,
        request.params,
      );
      const file = await getEventTechnicalProjectFile(eventId);
      return sendPdfAttachment(
        reply,
        file.buffer,
        buildTechnicalProjectDownloadFilename(
          file.eventCode,
          file.version.versionNumber,
        ),
      );
    },
  );

  app.get(
    '/:eventId/technical-projects/:versionId/download',
    { preHandler: technicalProjectReadPermission },
    async (request, reply) => {
      const { eventId, versionId } = parseInput(
        technicalProjectVersionParamsSchema,
        request.params,
      );
      const file = await getEventTechnicalProjectFile(eventId, versionId);
      return sendPdfAttachment(
        reply,
        file.buffer,
        buildTechnicalProjectDownloadFilename(
          file.eventCode,
          file.version.versionNumber,
        ),
      );
    },
  );

  app.get(
    '/:eventId/separated-equipment-pdf',
    { preHandler: technicalProjectReadPermission },
    async (request, reply) => {
      const { eventId } = parseInput(
        technicalProjectEventParamsSchema,
        request.params,
      );
      const result = await generateSeparatedEquipmentPdf(eventId);
      return sendPdfAttachment(reply, result.buffer, result.filename);
    },
  );
};
