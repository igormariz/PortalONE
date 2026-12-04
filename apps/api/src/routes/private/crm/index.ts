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
  crmLoseLeadRequestSchema,
  crmMoveStageRequestSchema,
  crmOptionsResponseSchema,
  idParamSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requirePermission,
} from '../../../auth/rbac.js';
import {
  completeLeadActivity,
  createLead,
  createLeadActivity,
  getCrmBoard,
  getCrmOptions,
  getLeadDetail,
  loseLead,
  moveLeadStage,
  reopenLead,
  updateLead,
} from '../../../modules/crm/crm-leads.service.js';
import {
  approveLeadDocument,
  deleteLeadDocument,
  getLeadDocumentFile,
  saveLeadDocument,
} from '../../../modules/crm/crm-documents.service.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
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
    { preHandler: requirePermission('crm:read') },
    async () => {
      return crmOptionsResponseSchema.parse(await getCrmOptions());
    },
  );

  app.get(
    '/board',
    { preHandler: requirePermission('crm:read') },
    async (request) => {
      const query = parseInput(crmBoardQuerySchema, request.query);
      return crmBoardResponseSchema.parse(await getCrmBoard(query));
    },
  );

  app.post(
    '/leads',
    { preHandler: requirePermission('crm:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(crmLeadCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await createLead(input, auth.user.id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'crm_lead.create',
          resource: 'crm_leads',
          resourceId: lead.id,
          metadata: {
            eventName: lead.eventName,
            stageId: lead.stage.id,
            ownerUserId: lead.owner.id,
            clientPersonId: lead.client?.id ?? null,
            agencyPersonId: lead.agency?.id ?? null,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply.code(201).send(crmLeadResponseSchema.parse({ lead }));
    },
  );

  app.get(
    '/leads/:id',
    { preHandler: requirePermission('crm:read') },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      return crmLeadResponseSchema.parse({ lead: await getLeadDetail(id) });
    },
  );

  app.patch(
    '/leads/:id',
    { preHandler: requirePermission('crm:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmLeadUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await updateLead(id, input);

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

      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/move-stage',
    { preHandler: requirePermission('crm:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmMoveStageRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await moveLeadStage(id, input.stageId, auth.user.id);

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

      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/lose',
    { preHandler: requirePermission('crm:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmLoseLeadRequestSchema, request.body ?? {});
      const metadata = getRequestMetadata(request);
      const lead = await loseLead(id, input, auth.user.id);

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

      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/reopen',
    { preHandler: requirePermission('crm:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      const lead = await reopenLead(id, auth.user.id);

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

      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/activities',
    { preHandler: requirePermission('crm:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(crmActivityCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const lead = await createLeadActivity(id, input, auth.user.id);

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

      return reply.code(201).send(crmLeadResponseSchema.parse({ lead }));
    },
  );

  app.post(
    '/leads/:id/activities/:activityId/complete',
    { preHandler: requirePermission('crm:manage') },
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
        auth.user.id,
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

      return crmLeadResponseSchema.parse({ lead });
    },
  );

  app.post(
    '/leads/:id/documents',
    { preHandler: requirePermission('crm:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const upload = await readMultipartDocument(request);
      const metadata = getRequestMetadata(request);

      await getLeadDetail(id);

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

      const lead = await getLeadDetail(id);
      return reply
        .code(201)
        .send(crmDocumentResponseSchema.parse({ document, lead }));
    },
  );

  app.post(
    '/leads/:id/documents/:docId/approve',
    { preHandler: requirePermission('crm:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({ docId: idParamSchema.shape.id }),
        request.params,
      );
      const metadata = getRequestMetadata(request);

      await approveLeadDocument(params.id, params.docId, auth.user.id);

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

      return crmLeadResponseSchema.parse({
        lead: await getLeadDetail(params.id),
      });
    },
  );

  app.delete(
    '/leads/:id/documents/:docId',
    { preHandler: requirePermission('crm:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({ docId: idParamSchema.shape.id }),
        request.params,
      );
      const metadata = getRequestMetadata(request);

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

      return crmLeadResponseSchema.parse({
        lead: await getLeadDetail(params.id),
      });
    },
  );

  app.get(
    '/leads/:id/documents/:docId/file',
    { preHandler: requirePermission('crm:read') },
    async (request, reply) => {
      const params = parseInput(
        idParamSchema.extend({ docId: idParamSchema.shape.id }),
        request.params,
      );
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
