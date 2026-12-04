import {
  contractCreateRequestSchema,
  contractDetailResponseSchema,
  contractListQuerySchema,
  contractListResponseSchema,
  contractPdfQuerySchema,
  contractPhotoUpdateRequestSchema,
  contractVersionCreateRequestSchema,
  contractVersionQuerySchema,
  contractVersionUpdateRequestSchema,
  idParamSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
} from '../../../auth/rbac.js';
import {
  cancelContract,
  createContract,
  createContractVersion,
  deleteContractPhoto,
  finalizeContractVersion,
  getContractDetail,
  getContractVersionPdfFilename,
  linkContractVersionPhotos,
  listContracts,
  renderContractVersionPdfForContract,
  signContract,
  updateContractPhoto,
  updateContractVersion,
  type ContractServiceActor,
} from '../../../modules/contracts/contracts.service.js';
import {
  removeUnreferencedContractAsset,
  saveContractAsset,
} from '../../../modules/contracts/contract-assets.service.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';

const MAX_PHOTOS_PER_REQUEST = 10;

const readPermission = requireAnyPermission([
  'contracts:read',
  'contracts:manage',
  'settings:read',
  'settings:manage',
]);
const managePermission = requireAnyPermission(['contracts:manage', 'settings:manage']);

function actorFrom(request: FastifyRequest): ContractServiceActor {
  const auth = getAuthContext(request);
  const canAdmin = auth.permissions.includes('settings:manage');
  return {
    userId: auth.user.id,
    canAdmin,
    canManage: canAdmin || auth.permissions.includes('contracts:manage'),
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

export const contractRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', { preHandler: readPermission }, async (request) => {
    const query = parseInput(contractListQuerySchema, request.query);
    return contractListResponseSchema.parse(
      await listContracts(query, actorFrom(request)),
    );
  });

  app.post('/', { preHandler: managePermission }, async (request, reply) => {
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

    return reply
      .code(201)
      .send(contractDetailResponseSchema.parse({ contract }));
  });

  app.get('/:id', { preHandler: readPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const query = parseInput(contractVersionQuerySchema, request.query);
    return contractDetailResponseSchema.parse({
      contract: await getContractDetail(id, actorFrom(request), query.versionId),
    });
  });

  app.post(
    '/:id/versions',
    { preHandler: managePermission },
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

      return reply
        .code(201)
        .send(contractDetailResponseSchema.parse({ contract }));
    },
  );

  app.patch(
    '/:id/versions/:versionId',
    { preHandler: managePermission },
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

      return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.post(
    '/:id/versions/:versionId/finalize',
    { preHandler: managePermission },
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

      return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.post(
    '/:id/versions/:versionId/photos',
    { preHandler: managePermission },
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
    { preHandler: managePermission },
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

      return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.delete(
    '/:id/versions/:versionId/photos/:photoId',
    { preHandler: managePermission },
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

      return contractDetailResponseSchema.parse({ contract });
    },
  );

  app.post('/:id/sign', { preHandler: managePermission }, async (request) => {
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

    return contractDetailResponseSchema.parse({ contract });
  });

  app.post('/:id/cancel', { preHandler: managePermission }, async (request) => {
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

    return contractDetailResponseSchema.parse({ contract });
  });

  app.get(
    '/:id/versions/:versionId/pdf',
    { preHandler: readPermission },
    async (request, reply) => {
      const params = parseInput(
        idParamSchema.extend({ versionId: idParamSchema.shape.id }),
        request.params,
      );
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
};
