import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import {
  crmActivityCompleteRequestSchema,
  crmActivityCreateRequestSchema,
  crmBoardQuerySchema,
  crmBoardResponseSchema,
  crmDocumentDownloadQuerySchema,
  crmDocumentResponseSchema,
  crmDocumentUploadRequestSchema,
  crmLeadCreateRequestSchema,
  crmLeadResponseSchema,
  crmLeadUpdateRequestSchema,
  crmLeadWinResponseSchema,
  crmLoseLeadRequestSchema,
  crmMoveStageRequestSchema,
  crmOptionsResponseSchema,
  crmPeopleSuggestionsQuerySchema,
  crmPeopleSuggestionsResponseSchema,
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
  completeLeadActivity,
  createLead,
  createLeadActivity,
  deleteLead,
  getCrmBoard,
  getCrmOptions,
  getLeadDetail,
  loseLead,
  moveLeadStage,
  reopenLead,
  updateLead,
  applyDocumentApprovalAutomation,
  applyDocumentUploadAutomation,
  winLead,
} from '../../../modules/crm/crm-leads.service.js';
import {
  assertCanEditLead,
  getLeadAccess,
  type CrmActor,
} from '../../../modules/crm/crm-access.service.js';
import {
  approveLeadDocument,
  deleteLeadDocument,
  getLeadDocumentFile,
  saveLeadDocument,
} from '../../../modules/crm/crm-documents.service.js';
import { listCrmPeopleSuggestions } from '../../../modules/crm/crm-people-suggestions.service.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import { publishLeadLifecycleUpdate } from '../../../modules/events/event-lifecycle-realtime.service.js';

function publishCrmUpdated(
  request: FastifyRequest,
  leadId: string,
  eventId: string | null = null,
): void {
  const actorUserId = getAuthContext(request).user.id;
  publishRealtime({
    domain: 'crm',
    action: 'crm.updated',
    entityId: leadId,
    eventId: eventId ?? undefined,
    actorUserId,
  });
  if (eventId) {
    publishRealtime({
      domain: 'events',
      action: 'event.updated',
      eventId,
      entityId: leadId,
      actorUserId,
    });
  }
}

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
}

function actorFrom(request: FastifyRequest): CrmActor {
  const auth = getAuthContext(request);
  return {
    userId: auth.user.id,
    permissions: auth.permissions,
  };
}

async function canReadLeadOrThrow(
  request: FastifyRequest,
  leadId: string,
): Promise<CrmActor> {
  const actor = actorFrom(request);
  await getLeadAccess(leadId, actor);
  return actor;
}

async function readMultipartDocument(
  request: FastifyRequest,
): Promise<{
  kind: string;
  amountCents: number | null;
  notes: string | null;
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

  const fields: Record<string, string> = {};
  let fileData:
    | { buffer: Buffer; originalFilename: string; mimeType: string }
    | null = null;

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      if (part.fieldname !== 'file') {
        part.file.resume();
        continue;
      }

      if (fileData) {
        part.file.resume();
        continue;
      }

      const buffer = await part.toBuffer();
      fileData = {
        buffer,
        originalFilename: part.filename,
        mimeType: part.mimetype,
      };
    } else {
      fields[part.fieldname] = String(part.value);
    }
  }

  if (!fileData) {
    throw new HttpError(400, 'FILE_REQUIRED', 'Selecione o arquivo PDF.');
  }

  const amountRaw = fields.amountCents?.trim();
  const amountCents = amountRaw ? Number(amountRaw) : null;

  if (amountCents !== null && !Number.isInteger(amountCents)) {
    throw new HttpError(400, 'INVALID_AMOUNT', 'Valor do contrato inválido.');
  }

  const input = parseInput(crmDocumentUploadRequestSchema, {
    kind: fields.kind,
    amountCents,
    notes: fields.notes ?? null,
  });

  return {
    kind: input.kind,
    amountCents: input.amountCents,
    notes: input.notes,
    buffer: fileData.buffer,
    originalFilename: fileData.originalFilename,
    mimeType: fileData.mimeType,
  };
}

export const crmRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/options',
    {
      preHandler: requireAnyPermission([
        'crm:read',
        'crm:manage',
        'crm:view_all',
        'events:read',
        'events:manage',
        'contracts:read',
        'contracts:manage',
        'contracts:view_all',
      ]),
    },
    async () => {
      return crmOptionsResponseSchema.parse(await getCrmOptions());
    },
  );

  const peopleSuggestionsHandler = async (request: FastifyRequest) => {
    const query = parseInput(crmPeopleSuggestionsQuerySchema, request.query);
    return crmPeopleSuggestionsResponseSchema.parse(
      await listCrmPeopleSuggestions({
        search: query.search ?? query.q ?? '',
        limit: query.limit,
      }),
    );
  };
  const peopleSuggestionsPermission = requireAnyPermission([
    'crm:read',
    'crm:manage',
    'crm:view_all',
    'events:read',
    'events:manage',
  ]);

  app.get(
    '/people-suggestions',
    { preHandler: peopleSuggestionsPermission },
    peopleSuggestionsHandler,
  );
  app.get(
    '/people/suggestions',
    { preHandler: peopleSuggestionsPermission },
    peopleSuggestionsHandler,
  );

  app.get(
    '/board',
    { preHandler: requirePermission('crm:read') },
    async (request) => {
      const query = parseInput(crmBoardQuerySchema, request.query);
      return crmBoardResponseSchema.parse(
        await getCrmBoard(query, actorFrom(request)),
      );
    },
  );

  app.post(
    '/leads',
    { preHandler: requirePermission('crm:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(crmLeadCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await createLead(input, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_lead.create',
          resource: 'crm_leads',
          resourceId: lead.id,
          metadata: {
            eventName: lead.eventName,
            stageId: lead.stage.id,
            eventComplexityId: lead.eventComplexityId,
            ownerUserId: lead.owner?.id ?? null,
            clientPersonId: lead.client?.id ?? null,
            agencyPersonId: lead.agency?.id ?? null,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishCrmUpdated(request, lead.id, lead.linkedEvent?.id ?? null);
      return reply.code(201).send(crmLeadResponseSchema.parse({ lead }));
    },
  );

  app.get(
    '/leads/:id',
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const actor = await canReadLeadOrThrow(request, id);
      return crmLeadResponseSchema.parse({
        lead: await getLeadDetail(id, actor),
      });
    },
  );

  app.patch(
    '/leads/:id',
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmLeadUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await updateLead(id, input, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_lead.update',
          resource: 'crm_leads',
          resourceId: id,
          metadata: { fields: Object.keys(input) },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishCrmUpdated(request, lead.id, lead.linkedEvent?.id ?? null);
      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.delete(
    '/leads/:id',
    {
      preHandler: requireDeletePermission([
        'crm:read',
        'crm:manage',
        'crm:view_all',
      ]),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteLead(id, actorFrom(request), {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      publishCrmUpdated(request, id, null);
      await publishLeadLifecycleUpdate({
        leadId: id,
        entityId: id,
        action: 'crm.lead.deleted',
        actorUserId: auth.user.id,
      });
      return successResponseSchema.parse({ success: true });
    },
  );

  const handleWinLead = async (request: FastifyRequest) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const metadata = getRequestMetadata(request);
    const result = await winLead(id, actorFrom(request));
    const { lead, createdEventId, eventId } = result;

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'crm_lead.win',
        resource: 'crm_leads',
        resourceId: id,
        metadata: {
          stageId: lead.stage.id,
          stageName: lead.stage.name,
          wonAt: lead.wonAt,
          eventId,
          createdEventId,
          eventCode: lead.linkedEvent?.eventCode ?? null,
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    publishCrmUpdated(request, lead.id, eventId ?? lead.linkedEvent?.id ?? null);
    await publishLeadLifecycleUpdate({
      leadId: lead.id,
      entityId: eventId ?? lead.linkedEvent?.id ?? lead.id,
      action: 'crm.lead.won',
      actorUserId: auth.user.id,
    });
    return crmLeadWinResponseSchema.parse({
      lead,
      createdEventId,
      eventId,
    });
  };

  app.post('/leads/:id/win', handleWinLead);
  app.post('/leads/:id/mark-won', handleWinLead);

  app.post(
    '/leads/:id/move-stage',
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmMoveStageRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await moveLeadStage(id, input.stageId, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_lead.move_stage',
          resource: 'crm_leads',
          resourceId: id,
          metadata: {
            stageId: lead.stage.id,
            stageName: lead.stage.name,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishCrmUpdated(request, lead.id, lead.linkedEvent?.id ?? null);
      await publishLeadLifecycleUpdate({
        leadId: lead.id,
        entityId: lead.id,
        action: 'crm.lead.stage_moved',
        actorUserId: auth.user.id,
      });
      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/lose',
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmLoseLeadRequestSchema, request.body ?? {});
      const metadata = getRequestMetadata(request);
      const lead = await loseLead(id, input, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_lead.lose',
          resource: 'crm_leads',
          resourceId: id,
          metadata: {
            lossReasonId: input.lossReasonId,
            lossNotes: input.lossNotes,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishCrmUpdated(request, lead.id, lead.linkedEvent?.id ?? null);
      await publishLeadLifecycleUpdate({
        leadId: lead.id,
        entityId: lead.id,
        action: 'crm.lead.lost',
        actorUserId: auth.user.id,
      });
      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/reopen',
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      const lead = await reopenLead(id, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_lead.reopen',
          resource: 'crm_leads',
          resourceId: id,
          metadata: { stageId: lead.stage.id },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishCrmUpdated(request, lead.id, lead.linkedEvent?.id ?? null);
      await publishLeadLifecycleUpdate({
        leadId: lead.id,
        entityId: lead.id,
        action: 'crm.lead.reopened',
        actorUserId: auth.user.id,
      });
      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/activities',
    async (request, reply) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmActivityCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await createLeadActivity(id, input, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action:
            input.activityType === 'USER_TASK'
              ? 'crm_activity.create_task'
              : 'crm_activity.create_note',
          resource: 'crm_leads',
          resourceId: id,
          metadata: {
            activityType: input.activityType,
            title: input.title,
            dueAt: input.dueAt,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishCrmUpdated(request, lead.id, lead.linkedEvent?.id ?? null);
      return reply.code(201).send(crmLeadResponseSchema.parse({ lead }));
    },
  );

  app.post(
    '/leads/:id/activities/:activityId/complete',
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const activityParams = parseInput(
        idParamSchema.extend({ activityId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(
        crmActivityCompleteRequestSchema,
        request.body ?? {},
      );
      const metadata = getRequestMetadata(request);
      const lead = await completeLeadActivity(
        id,
        activityParams.activityId,
        input,
        actorFrom(request),
      );

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_activity.complete',
          resource: 'crm_leads',
          resourceId: id,
          metadata: {
            activityId: activityParams.activityId,
            hasCompletionNotes: Boolean(input.completionNotes),
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishCrmUpdated(request, lead.id, lead.linkedEvent?.id ?? null);
      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/documents',
    async (request, reply) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const actor = actorFrom(request);
      await assertCanEditLead(id, actor);
      const upload = await readMultipartDocument(request);
      const metadata = getRequestMetadata(request);

      const document = await saveLeadDocument({
        leadId: id,
        kind: upload.kind as 'BUDGET' | 'PROJECT',
        amountCents: upload.amountCents,
        notes: upload.notes,
        originalFilename: upload.originalFilename,
        mimeType: upload.mimeType,
        buffer: upload.buffer,
        uploadedBy: auth.user.id,
      });

      await applyDocumentUploadAutomation(id, document, actor);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_document.upload',
          resource: 'crm_leads',
          resourceId: id,
          metadata: {
            documentId: document.id,
            kind: document.kind,
            versionNumber: document.versionNumber,
            fileSizeBytes: document.fileSizeBytes,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      const lead = await getLeadDetail(id, actor);
      publishCrmUpdated(request, id, lead.linkedEvent?.id ?? null);
      return reply
        .code(201)
        .send(crmDocumentResponseSchema.parse({ document, lead }));
    },
  );

  app.post(
    '/leads/:id/documents/:docId/approve',
    async (request) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({ docId: idParamSchema.shape.id }),
        request.params,
      );
      const metadata = getRequestMetadata(request);
      const actor = actorFrom(request);
      await assertCanEditLead(params.id, actor);

      const document = await approveLeadDocument(
        params.id,
        params.docId,
        auth.user.id,
      );
      await applyDocumentApprovalAutomation(params.id, document, actor);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_document.approve',
          resource: 'crm_leads',
          resourceId: params.id,
          metadata: { documentId: params.docId },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      const lead = await getLeadDetail(params.id, actor);
      publishCrmUpdated(request, params.id, lead.linkedEvent?.id ?? null);
      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.delete(
    '/leads/:id/documents/:docId',
    async (request) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({ docId: idParamSchema.shape.id }),
        request.params,
      );
      const metadata = getRequestMetadata(request);
      const actor = actorFrom(request);
      await assertCanEditLead(params.id, actor);

      await deleteLeadDocument(params.id, params.docId, auth.user.id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_document.delete',
          resource: 'crm_leads',
          resourceId: params.id,
          metadata: { documentId: params.docId },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      const lead = await getLeadDetail(params.id, actor);
      publishCrmUpdated(request, params.id, lead.linkedEvent?.id ?? null);
      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.get(
    '/leads/:id/documents/:docId/file',
    async (request, reply) => {
      const params = parseInput(
        idParamSchema.extend({ docId: idParamSchema.shape.id }),
        request.params,
      );
      await canReadLeadOrThrow(request, params.id);
      const query = parseInput(crmDocumentDownloadQuerySchema, request.query);
      const { document, absolutePath } = await getLeadDocumentFile(
        params.id,
        params.docId,
      );

      try {
        await access(absolutePath);
      } catch {
        throw new HttpError(
          404,
          'CRM_DOCUMENT_FILE_NOT_FOUND',
          'Arquivo do documento não encontrado.',
        );
      }

      const disposition = query.download ? 'attachment' : 'inline';
      const asciiName = sanitizeFilename(document.originalFilename);

      reply
        .header('Content-Type', 'application/pdf')
        .header(
          'Content-Disposition',
          `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(document.originalFilename)}`,
        )
        .header('Cache-Control', 'private, no-store')
        .header('X-Content-Type-Options', 'nosniff');

      return reply.send(createReadStream(absolutePath));
    },
  );
};
