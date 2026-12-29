import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import {
  contractCreateRequestSchema,
  contractDetailResponseSchema,
  contractListQuerySchema,
  contractListResponseSchema,
  contractPdfQuerySchema,
  contractPendingLeadQuerySchema,
  contractPendingLeadsResponseSchema,
  contractPhotoUpdateRequestSchema,
  contractVersionCreateRequestSchema,
  contractVersionQuerySchema,
  contractVersionUpdateRequestSchema,
  idParamSchema,
  successResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requireDeletePermission,
} from '../../../auth/rbac.js';
import {
  approveContractForSignature,
  assertCanAccessContract,
  cancelContract,
  createContract,
  createContractVersion,
  deleteContract,
  deleteContractPhoto,
  finalizeContractVersion,
  getContractDetail,
  getContractVersionPdfFilename,
  getSignedContractPdfFile,
  linkContractVersionPhotos,
  listContracts,
  renderContractVersionPdfForContract,
  signContract,
  submitContractForApproval,
  updateContractPhoto,
  updateContractVersion,
  uploadSignedContractPdf,
  type ContractServiceActor,
} from '../../../modules/contracts/contracts.service.js';
import {
  removeUnreferencedContractAsset,
  saveContractAsset,
} from '../../../modules/contracts/contract-assets.service.js';
import { listPendingContractLeads } from '../../../modules/contracts/contract-pending.service.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import { publishLeadLifecycleUpdate } from '../../../modules/events/event-lifecycle-realtime.service.js';

function publishContractUpdated(
  request: FastifyRequest,
  contractId: string,
): void {
  publishRealtime({
    domain: 'contracts',
    action: 'contract.updated',
    entityId: contractId,
    actorUserId: getAuthContext(request).user.id,
  });
}

const MAX_PHOTOS_PER_REQUEST = 10;

const readPermission = requireAnyPermission([
  'contracts:read',
  'contracts:manage',
  'contracts:view_all',
  'settings:read',
  'settings:manage',
]);

const pendingLeadsPermission = requireAnyPermission([
  'contracts:read',
  'contracts:manage',
  'contracts:view_all',
]);

const writePermission = requireAnyPermission([
  'contracts:manage',
  'settings:manage',
]);

function actorFrom(request: FastifyRequest): ContractServiceActor {
  const auth = getAuthContext(request);
  const canAdmin = auth.permissions.includes('settings:manage');
  const canManage = canAdmin || auth.permissions.includes('contracts:manage');
  return {
    userId: auth.user.id,
    permissions: auth.permissions,
    canAdmin,
    canManage,
  };
}

type UploadedPhoto = {
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
};

async function readProjectPhotos(request: FastifyRequest): Promise<UploadedPhoto[]> {
  if (!request.isMultipart()) {
    throw new HttpError(
      400,
      'MULTIPART_REQUIRED',
      'Envie as fotos usando multipart/form-data.',
    );
  }

  const files: UploadedPhoto[] = [];

  for await (const part of request.parts()) {
    if (part.type !== 'file') continue;

    if (!['file', 'files'].includes(part.fieldname)) {
      part.file.resume();
      continue;
    }

    if (files.length >= MAX_PHOTOS_PER_REQUEST) {
      part.file.resume();
      continue;
    }

    files.push({
      buffer: await part.toBuffer(),
      originalFilename: part.filename,
      mimeType: part.mimetype,
    });
  }

  if (files.length === 0) {
    throw new HttpError(400, 'FILE_REQUIRED', 'Selecione pelo menos uma foto JPEG ou PNG.');
  }

  return files;
}

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
}

async function readSignedPdf(request: FastifyRequest): Promise<{
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
}> {
  if (!request.isMultipart()) {
    throw new HttpError(
      400,
      'MULTIPART_REQUIRED',
      'Envie o PDF assinado usando multipart/form-data.',
    );
  }

  let file:
    | { buffer: Buffer; originalFilename: string; mimeType: string }
    | null = null;

  for await (const part of request.parts()) {
    if (part.type !== 'file') continue;

    if (part.fieldname !== 'file' || file) {
      part.file.resume();
      continue;
    }

    const buffer = await part.toBuffer();

    if (buffer.length > 20 * 1024 * 1024) {
      throw new HttpError(400, 'FILE_TOO_LARGE', 'O PDF deve ter no máximo 20 MB.');
    }

    file = {
      buffer,
      originalFilename: part.filename,
      mimeType: part.mimetype,
    };
  }

  if (!file) {
    throw new HttpError(400, 'FILE_REQUIRED', 'Selecione o PDF assinado.');
  }

  return file;
}

export const contractRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', { preHandler: readPermission }, async (request) => {
    const query = parseInput(contractListQuerySchema, request.query);
    return contractListResponseSchema.parse(
      await listContracts(query, actorFrom(request)),
    );
  });

  app.get(
    '/pending-leads',
    { preHandler: pendingLeadsPermission },
    async (request) => {
      const query = parseInput(contractPendingLeadQuerySchema, request.query);
      return contractPendingLeadsResponseSchema.parse(
        await listPendingContractLeads(query, actorFrom(request)),
      );
    },
  );

  app.post('/', { preHandler: writePermission }, async (request, reply) => {
    const auth = getAuthContext(request);
    const input = parseInput(contractCreateRequestSchema, request.body);
    const metadata = getRequestMetadata(request);
    const contract = await createContract(input, actorFrom(request));

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'contract.create',
        resource: 'contracts',
        resourceId: contract.id,
        metadata: {
          contractNumber: contract.contractNumber,
          leadId: contract.leadId,
          templateId: input.templateId,
          partyType: contract.partyType,
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    publishContractUpdated(request, contract.id);
    return reply
      .code(201)
      .send(contractDetailResponseSchema.parse({ contract }));
  });

  app.get('/:id', async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const query = parseInput(contractVersionQuerySchema, request.query);
    return contractDetailResponseSchema.parse({
      contract: await getContractDetail(id, actorFrom(request), query.versionId),
    });
  });

  app.post(
    '/:id/versions',
    { preHandler: writePermission },
        async (request, reply) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(contractVersionCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const contract = await createContractVersion(id, input, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract.version.create',
          resource: 'contracts',
          resourceId: id,
          metadata: {
            mode: input.mode,
            templateId: input.templateId ?? null,
            versionId: contract.selectedVersion.id,
            versionNumber: contract.selectedVersion.versionNumber,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishContractUpdated(request, contract.id);
      return reply
        .code(201)
        .send(contractDetailResponseSchema.parse({ contract }));
    },
  );

  app.patch(
    '/:id/versions/:versionId',
    { preHandler: writePermission },
        async (request) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({ versionId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(contractVersionUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const contract = await updateContractVersion(
        params.id,
        params.versionId,
        input,
        actorFrom(request),
      );

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract.version.update',
          resource: 'contracts',
          resourceId: params.id,
          metadata: {
            versionId: params.versionId,
            fields: Object.keys(input),
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishContractUpdated(request, contract.id);
    return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.post(
    '/:id/versions/:versionId/finalize',
    { preHandler: writePermission },
        async (request) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({ versionId: idParamSchema.shape.id }),
        request.params,
      );
      const metadata = getRequestMetadata(request);
      const contract = await finalizeContractVersion(
        params.id,
        params.versionId,
        actorFrom(request),
      );

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract.version.finalize',
          resource: 'contracts',
          resourceId: params.id,
          metadata: {
            contractNumber: contract.contractNumber,
            versionId: params.versionId,
            versionNumber: contract.selectedVersion.versionNumber,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishContractUpdated(request, contract.id);
    return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.post(
    '/:id/versions/:versionId/photos',
    { preHandler: writePermission },
        async (request, reply) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({ versionId: idParamSchema.shape.id }),
        request.params,
      );
      const metadata = getRequestMetadata(request);
      const uploads = await readProjectPhotos(request);
      const createdAssetIds: string[] = [];

      try {
        for (const upload of uploads) {
          const asset = await saveContractAsset({
            kind: 'PROJECT_PHOTO',
            originalFilename: upload.originalFilename,
            mimeType: upload.mimeType,
            buffer: upload.buffer,
            uploadedBy: auth.user.id,
          });
          createdAssetIds.push(asset.id);
        }

        const contract = await linkContractVersionPhotos(
          params.id,
          params.versionId,
          createdAssetIds.map((assetId) => ({ assetId })),
          actorFrom(request),
        );

        await recordAudit(
          {
            actorUserId: auth.user.id,
            action: 'contract.photo.upload',
            resource: 'contracts',
            resourceId: params.id,
            metadata: {
              versionId: params.versionId,
              photoCount: createdAssetIds.length,
            },
            ipAddress: metadata.ipAddress,
          },
          request.log,
        );

        publishContractUpdated(request, contract.id);
        return reply
          .code(201)
          .send(contractDetailResponseSchema.parse({ contract }));
      } catch (error) {
        for (const assetId of createdAssetIds) {
          await removeUnreferencedContractAsset(assetId).catch(() => undefined);
        }
        throw error;
      }
    },
  );

  app.patch(
    '/:id/versions/:versionId/photos/:photoId',
    { preHandler: writePermission },
        async (request) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({
          versionId: idParamSchema.shape.id,
          photoId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const input = parseInput(contractPhotoUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const contract = await updateContractPhoto(
        params.id,
        params.versionId,
        params.photoId,
        input,
        actorFrom(request),
      );

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract.photo.update',
          resource: 'contracts',
          resourceId: params.id,
          metadata: {
            versionId: params.versionId,
            photoId: params.photoId,
            fields: Object.keys(input),
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishContractUpdated(request, contract.id);
    return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.delete(
    '/:id/versions/:versionId/photos/:photoId',
    { preHandler: writePermission },
        async (request) => {
      const auth = getAuthContext(request);
      const params = parseInput(
        idParamSchema.extend({
          versionId: idParamSchema.shape.id,
          photoId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const metadata = getRequestMetadata(request);
      const contract = await deleteContractPhoto(
        params.id,
        params.versionId,
        params.photoId,
        actorFrom(request),
      );

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract.photo.delete',
          resource: 'contracts',
          resourceId: params.id,
          metadata: {
            versionId: params.versionId,
            photoId: params.photoId,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishContractUpdated(request, contract.id);
    return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.post(
    '/:id/submit-for-approval',
    { preHandler: writePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      const contract = await submitContractForApproval(id, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract.submit_for_approval',
          resource: 'contracts',
          resourceId: id,
          metadata: {
            contractNumber: contract.contractNumber,
            versionId: contract.currentVersionId,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishContractUpdated(request, contract.id);
    return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.post(
    '/:id/approve-for-signature',
    { preHandler: writePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      const contract = await approveContractForSignature(id, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract.approve_for_signature',
          resource: 'contracts',
          resourceId: id,
          metadata: {
            contractNumber: contract.contractNumber,
            versionId: contract.currentVersionId,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishContractUpdated(request, contract.id);
    return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.post(
    '/:id/signed-pdf',
    { preHandler: writePermission },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      const upload = await readSignedPdf(request);
      const contract = await uploadSignedContractPdf(id, upload, actorFrom(request));

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract.signed_pdf.upload',
          resource: 'contracts',
          resourceId: id,
          metadata: {
            contractNumber: contract.contractNumber,
            signedVersionId: contract.signedVersionId,
            fileSizeBytes: upload.buffer.length,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishContractUpdated(request, contract.id);
      return reply
        .code(201)
        .send(contractDetailResponseSchema.parse({ contract }));
    },
  );

  app.get('/:id/signed-pdf', async (request, reply) => {
    const { id } = parseInput(idParamSchema, request.params);
    const file = await getSignedContractPdfFile(id, actorFrom(request));

    try {
      await access(file.absolutePath);
    } catch {
      throw new HttpError(
        404,
        'CONTRACT_SIGNED_PDF_NOT_FOUND',
        'PDF do contrato assinado não encontrado.',
      );
    }

    reply
      .header('Content-Type', file.mimeType)
      .header(
        'Content-Disposition',
        `attachment; filename="${sanitizeFilename(file.originalFilename)}"`,
      )
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff');

    return reply.send(createReadStream(file.absolutePath));
  });

  app.post('/:id/sign', { preHandler: writePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const metadata = getRequestMetadata(request);
    const contract = await signContract(id, actorFrom(request));

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'contract.sign',
        resource: 'contracts',
        resourceId: id,
        metadata: {
          contractNumber: contract.contractNumber,
          signedVersionId: contract.signedVersionId,
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    publishContractUpdated(request, contract.id);
    await publishLeadLifecycleUpdate({
      leadId: contract.leadId,
      entityId: contract.id,
      action: 'contract.signed',
      actorUserId: auth.user.id,
    });
    return contractDetailResponseSchema.parse({ contract });
  });

  app.post('/:id/cancel', { preHandler: writePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const metadata = getRequestMetadata(request);
    const contract = await cancelContract(id, actorFrom(request));

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'contract.cancel',
        resource: 'contracts',
        resourceId: id,
        metadata: { contractNumber: contract.contractNumber },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    publishContractUpdated(request, contract.id);
    await publishLeadLifecycleUpdate({
      leadId: contract.leadId,
      entityId: contract.id,
      action: 'contract.canceled',
      actorUserId: auth.user.id,
    });
    return contractDetailResponseSchema.parse({ contract });
  });

  app.get(
    '/:id/versions/:versionId/pdf',
    async (request, reply) => {
      const params = parseInput(
        idParamSchema.extend({ versionId: idParamSchema.shape.id }),
        request.params,
      );
      await assertCanAccessContract(params.id, actorFrom(request));
      const query = parseInput(contractPdfQuerySchema, request.query);
      const [pdf, filename] = await Promise.all([
        renderContractVersionPdfForContract(params.id, params.versionId),
        getContractVersionPdfFilename(params.id, params.versionId),
      ]);
      const disposition = query.download ? 'attachment' : 'inline';

      reply
        .header('Content-Type', 'application/pdf')
        .header(
          'Content-Disposition',
          `${disposition}; filename="${sanitizeFilename(filename)}"`,
        )
        .header('Cache-Control', 'private, no-store')
        .header('X-Content-Type-Options', 'nosniff');

      return reply.send(pdf);
    },
  );

  app.delete(
    '/:id',
    {
      preHandler: requireDeletePermission([
        'contracts:read',
        'contracts:manage',
        'contracts:view_all',
        'settings:read',
        'settings:manage',
      ]),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteContract(id, actorFrom(request), {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });
      publishContractUpdated(request, id);
      return successResponseSchema.parse({ success: true });
    },
  );
};
