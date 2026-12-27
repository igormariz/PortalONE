import {
  warehouseImportExecuteFieldsSchema,
  warehouseImportExecuteResponseSchema,
  warehouseImportExportQuerySchema,
  warehouseImportPreviewFieldsSchema,
  warehouseImportPreviewResponseSchema,
  warehouseImportPurgeRequestSchema,
  warehouseImportPurgeResponseSchema,
  warehouseImportStatsSchema,
  warehouseImportTemplateQuerySchema,
  WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import { parseWarehouseImportFile } from '../../../modules/settings/imports/warehouse-import.parser.js';
import {
  getWarehouseImportStats,
  purgeWarehouseDatabase,
} from '../../../modules/settings/imports/warehouse-import-purge.service.js';
import { buildWarehouseExport } from '../../../modules/settings/imports/warehouse-export.service.js';
import {
  executeWarehouseImport,
  getWarehouseImportTemplate,
  previewWarehouseImport,
} from '../../../modules/settings/imports/warehouse-import.service.js';

type ImportUpload = {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  fields: Record<string, string>;
};

function sanitizeUploadedFileName(value: string): string {
  const base = value.split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 255);
  return cleaned || 'arquivo';
}

function isFileTooLargeError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code =
    'code' in error && typeof error.code === 'string' ? error.code : '';
  const statusCode =
    'statusCode' in error && typeof error.statusCode === 'number'
      ? error.statusCode
      : 0;
  return code.includes('FILE_TOO_LARGE') || statusCode === 413;
}

async function readImportUpload(request: FastifyRequest): Promise<ImportUpload> {
  if (!request.isMultipart()) {
    throw new HttpError(
      400,
      'MULTIPART_REQUIRED',
      'Envie o arquivo usando multipart/form-data.',
    );
  }

  let uploadedFile: {
    buffer: Buffer;
    fileName: string;
    mimeType: string;
  } | null = null;
  const fields: Record<string, string> = {};

  try {
    for await (const part of request.parts()) {
      if (part.type === 'file') {
        if (part.fieldname !== 'file' || uploadedFile) {
          part.file.resume();
          continue;
        }
        const buffer = await part.toBuffer();
        if (buffer.length > WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES) {
          throw new HttpError(
            400,
            'IMPORT_FILE_TOO_LARGE',
            `O arquivo deve ter no máximo ${Math.round(
              WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES / (1024 * 1024),
            )} MB.`,
          );
        }
        uploadedFile = {
          buffer,
          fileName: sanitizeUploadedFileName(part.filename),
          mimeType: part.mimetype,
        };
      } else {
        fields[part.fieldname] = String(part.value);
      }
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (isFileTooLargeError(error)) {
      throw new HttpError(
        400,
        'IMPORT_FILE_TOO_LARGE',
        `O arquivo deve ter no máximo ${Math.round(
          WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES / (1024 * 1024),
        )} MB.`,
      );
    }
    throw error;
  }

  if (!uploadedFile) {
    throw new HttpError(
      400,
      'IMPORT_FILE_REQUIRED',
      'Selecione um arquivo .xlsx ou .csv para importar.',
    );
  }

  return { ...uploadedFile, fields };
}

function requestFieldsWithUpload(
  request: FastifyRequest,
  fields: Record<string, string>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  if (typeof request.query === 'object' && request.query !== null) {
    for (const [key, value] of Object.entries(request.query)) {
      merged[key] = value;
    }
  }
  for (const [key, value] of Object.entries(fields)) {
    merged[key] = value;
  }
  return merged;
}

export const importsSettingsRoutes: FastifyPluginAsync = async (app) => {
  const managePermission = requirePermission('settings:manage');
  const purgePermission = requireDeletePermission(['settings:manage']);

  app.get('/warehouse/stats', { preHandler: managePermission }, async () => {
    return warehouseImportStatsSchema.parse(await getWarehouseImportStats());
  });

  app.get(
    '/warehouse/template',
    { preHandler: managePermission },
    async (request, reply) => {
      const query = parseInput(warehouseImportTemplateQuerySchema, request.query);
      const template = await getWarehouseImportTemplate(query.format);
      return reply
        .header('Content-Type', template.contentType)
        .header(
          'Content-Disposition',
          `attachment; filename="${template.fileName}"`,
        )
        .header('Cache-Control', 'private, no-store')
        .header('Content-Length', String(template.buffer.length))
        .send(template.buffer);
    },
  );

  app.get(
    '/warehouse/export',
    { preHandler: managePermission },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const query = parseInput(warehouseImportExportQuerySchema, request.query);
      const file = await buildWarehouseExport(query.format);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'warehouse.export.executed',
          resource: 'warehouse_exports',
          resourceId: null,
          metadata: {
            format: query.format,
            ...file.counts,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply
        .header('Content-Type', file.contentType)
        .header(
          'Content-Disposition',
          `attachment; filename="${file.fileName}"`,
        )
        .header('Cache-Control', 'private, no-store')
        .header('Content-Length', String(file.buffer.length))
        .send(file.buffer);
    },
  );

  app.post(
    '/warehouse/preview',
    { preHandler: managePermission },
    async (request) => {
      const upload = await readImportUpload(request);
      const fields = parseInput(
        warehouseImportPreviewFieldsSchema,
        requestFieldsWithUpload(request, upload.fields),
      );
      const parsed = await parseWarehouseImportFile(
        upload.buffer,
        upload.fileName,
      );
      const result = await previewWarehouseImport({
        parsed,
        fileName: upload.fileName,
        duplicateStrategy: fields.duplicateStrategy,
      });
      return warehouseImportPreviewResponseSchema.parse(result);
    },
  );

  app.post(
    '/warehouse/execute',
    { preHandler: managePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const upload = await readImportUpload(request);
      const fields = parseInput(
        warehouseImportExecuteFieldsSchema,
        requestFieldsWithUpload(request, upload.fields),
      );
      const parsed = await parseWarehouseImportFile(
        upload.buffer,
        upload.fileName,
      );
      const result = await executeWarehouseImport({
        parsed,
        fileName: upload.fileName,
        duplicateStrategy: fields.duplicateStrategy,
        ignoreInvalidRows: fields.ignoreInvalidRows,
        actorUserId: auth.user.id,
      });
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'warehouse.import.executed',
          resource: 'warehouse_imports',
          resourceId: null,
          metadata: {
            importType: 'warehouse_equipment_cases_kits',
            fileName: upload.fileName,
            fileFormat: parsed.fileFormat,
            duplicateStrategy: fields.duplicateStrategy,
            ignoreInvalidRows: fields.ignoreInvalidRows,
            totalRows: parsed.rows.length,
            summary: result.summary,
            skippedRowsCount: result.skippedRows.length,
            ignoredRowsCount: result.ignoredRows.length,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishRealtime({
        domain: 'warehouse_inventory',
        action: 'inventory.updated',
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'logistics_events',
        action: 'kits.updated',
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'settings',
        action: 'warehouse_import.executed',
        actorUserId: auth.user.id,
      });

      return warehouseImportExecuteResponseSchema.parse(result);
    },
  );

  app.post(
    '/warehouse/purge',
    { preHandler: purgePermission },
    async (request) => {
      const auth = getAuthContext(request);
      parseInput(warehouseImportPurgeRequestSchema, request.body ?? {});
      const summary = await purgeWarehouseDatabase();
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'warehouse.database.purged',
          resource: 'warehouse_database',
          resourceId: null,
          metadata: {
            ...summary,
            summary,
            purgedByUserId: auth.user.id,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishRealtime({
        domain: 'warehouse_inventory',
        action: 'inventory.updated',
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'logistics_events',
        action: 'warehouse.cleared',
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'equipment_lists',
        action: 'warehouse.cleared',
        actorUserId: auth.user.id,
      });
      publishRealtime({
        domain: 'settings',
        action: 'warehouse.purged',
        actorUserId: auth.user.id,
      });

      return warehouseImportPurgeResponseSchema.parse({
        success: true,
        summary,
      });
    },
  );
};
