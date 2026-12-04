import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import {
  contractAssetKindSchema,
  contractAssetResponseSchema,
  idParamSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import { getAuthContext, requireAnyPermission } from '../../../auth/rbac.js';
import {
  CONTRACT_ASSET_MAX_BYTES,
  contractAssetAbsolutePath,
  getContractAssetFileRecord,
  saveContractAsset,
} from '../../../modules/contracts/contract-assets.service.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';

async function readUpload(request: FastifyRequest): Promise<{
  kind: string;
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
}> {
  if (!request.isMultipart()) {
    throw new HttpError(
      400,
      'MULTIPART_REQUIRED',
      'Envie a imagem usando multipart/form-data.',
    );
  }

  const fields: Record<string, string> = {};
  let file:
    | { buffer: Buffer; originalFilename: string; mimeType: string }
    | null = null;

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      if (part.fieldname !== 'file' || file) {
        part.file.resume();
        continue;
      }

      const buffer = await part.toBuffer();

      if (buffer.length > CONTRACT_ASSET_MAX_BYTES) {
        throw new HttpError(400, 'FILE_TOO_LARGE', 'A imagem deve ter no máximo 10 MB.');
      }

      file = {
        buffer,
        originalFilename: part.filename,
        mimeType: part.mimetype,
      };
    } else {
      fields[part.fieldname] = String(part.value);
    }
  }

  if (!file) {
    throw new HttpError(400, 'FILE_REQUIRED', 'Selecione uma imagem JPEG ou PNG.');
  }

  return {
    kind: parseInput(contractAssetKindSchema, fields.kind),
    ...file,
  };
}

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
}

export const contractAssetRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    '/',
    {
      preHandler: requireAnyPermission(['contracts:manage', 'settings:manage']),
    },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const upload = await readUpload(request);
      const metadata = getRequestMetadata(request);
      const asset = await saveContractAsset({
        kind: upload.kind as 'BACKGROUND' | 'INLINE_IMAGE' | 'HEADER_FOOTER' | 'PROJECT_PHOTO',
        originalFilename: upload.originalFilename,
        mimeType: upload.mimeType,
        buffer: upload.buffer,
        uploadedBy: auth.user.id,
      });

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'contract_asset.upload',
          resource: 'contracts',
          resourceId: asset.id,
          metadata: {
            kind: asset.kind,
            mimeType: asset.mimeType,
            fileSizeBytes: asset.fileSizeBytes,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply
        .code(201)
        .send(contractAssetResponseSchema.parse({ ...asset, asset }));
    },
  );

  app.get(
    '/:id/file',
    {
      preHandler: requireAnyPermission([
        'contracts:read',
        'contracts:manage',
        'settings:read',
        'settings:manage',
      ]),
    },
    async (request, reply) => {
      const { id } = parseInput(idParamSchema, request.params);
      const asset = await getContractAssetFileRecord(id);

      if (!asset) {
        throw new HttpError(404, 'CONTRACT_ASSET_NOT_FOUND', 'Imagem não encontrada.');
      }

      const absolutePath = contractAssetAbsolutePath(asset.storagePath);

      try {
        await access(absolutePath);
      } catch {
        throw new HttpError(404, 'CONTRACT_ASSET_FILE_NOT_FOUND', 'Arquivo da imagem não encontrado.');
      }

      const extension = asset.mimeType === 'image/png' ? 'png' : 'jpg';

      reply
        .header('Content-Type', asset.mimeType)
        .header(
          'Content-Disposition',
          `inline; filename="${sanitizeFilename(`contract-asset.${extension}`)}"`,
        )
        .header('Cache-Control', 'private, max-age=3600')
        .header('X-Content-Type-Options', 'nosniff');

      return reply.send(createReadStream(absolutePath));
    },
  );
};
