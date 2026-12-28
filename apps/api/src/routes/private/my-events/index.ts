import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import {
  idParamSchema,
  myEventInvoiceCreateRequestSchema,
  myEventInvoiceResponseSchema,
  myEventsQuerySchema,
  myEventsResponseSchema,
  scheduleBlockCreateRequestSchema,
  scheduleBlockResponseSchema,
  scheduleBlocksResponseSchema,
  successResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { recordAudit } from '../../../auth/audit.js';
import { getAuthContext } from '../../../auth/rbac.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import { getMyEvents } from '../../../modules/my-events/my-events.service.js';
import {
  createUserScheduleBlock,
  deleteUserScheduleBlock,
  listUserScheduleBlocks,
} from '../../../modules/my-events/schedule-blocks.service.js';
import {
  createMyEventInvoice,
  getMyEventInvoiceFile,
  INVOICE_FILE_REMOVED_CODE,
  INVOICE_FILE_REMOVED_MESSAGE,
  resubmitMyEventInvoice,
} from '../../../modules/my-events/my-events-invoices.service.js';

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
}

function publishScheduleBlockChanged(
  actorUserId: string,
  action: 'agenda.schedule_block.created' | 'agenda.schedule_block.deleted',
  blockId: string,
): void {
  for (const domain of [
    'events',
    'logistics_team',
    'logistics_events',
    'coordinator',
  ] as const) {
    publishRealtime({
      domain,
      action,
      entityId: blockId,
      actorUserId,
    });
  }
}

async function readInvoiceUpload(request: FastifyRequest): Promise<{
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
  fields: Record<string, string>;
  eventIds: string[];
}> {
  if (!request.isMultipart()) {
    throw new HttpError(
      400,
      'MULTIPART_REQUIRED',
      'Envie a NF-e usando multipart/form-data.',
    );
  }

  const fields: Record<string, string> = {};
  const eventIds: string[] = [];
  let fileData:
    | { buffer: Buffer; originalFilename: string; mimeType: string }
    | null = null;

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      if (part.fieldname !== 'file' || fileData) {
        part.file.resume();
        continue;
      }
      const buffer = await part.toBuffer();
      fileData = {
        buffer,
        originalFilename: part.filename,
        mimeType: part.mimetype,
      };
    } else if (
      part.fieldname === 'eventIds' ||
      part.fieldname === 'eventIds[]'
    ) {
      eventIds.push(
        ...String(part.value)
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
      );
    } else {
      fields[part.fieldname] = String(part.value);
    }
  }

  if (!fileData) {
    throw new HttpError(
      400,
      'INVALID_FILE_TYPE',
      'Selecione um arquivo PDF para enviar a NF-e.',
    );
  }

  return { ...fileData, fields, eventIds };
}

/**
 * Rotas pessoais: exigem apenas sessão autenticada (herdada de privateRoutes).
 * O usuário é sempre resolvido pelo token, nunca por parâmetro de entrada.
 */
export const myEventsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async (request) => {
    const auth = getAuthContext(request);
    const query = parseInput(myEventsQuerySchema, request.query);
    return myEventsResponseSchema.parse(
      await getMyEvents(auth.user.id, query),
    );
  });

  app.get('/schedule-blocks', async (request) => {
    const auth = getAuthContext(request);
    return scheduleBlocksResponseSchema.parse({
      blocks: await listUserScheduleBlocks(auth.user.id),
    });
  });

  app.post('/schedule-blocks', async (request, reply) => {
    const auth = getAuthContext(request);
    const input = parseInput(scheduleBlockCreateRequestSchema, request.body ?? {});
    const metadata = getRequestMetadata(request);
    const block = await createUserScheduleBlock(auth.user.id, input);

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'my_events.schedule_block.create',
        resource: 'user_schedule_blocks',
        resourceId: block.id,
        metadata: {
          userId: auth.user.id,
          startDate: block.startDate,
          endDate: block.endDate,
          hasNotes: block.notes.length > 0,
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    publishRealtime({
      domain: 'my_events',
      action: 'my_events.updated',
      entityId: block.id,
      actorUserId: auth.user.id,
      targetUserIds: [auth.user.id],
    });
    publishScheduleBlockChanged(
      auth.user.id,
      'agenda.schedule_block.created',
      block.id,
    );

    return reply.code(201).send(scheduleBlockResponseSchema.parse({ block }));
  });

  app.delete('/schedule-blocks/:blockId', async (request) => {
    const auth = getAuthContext(request);
    const { blockId } = parseInput(
      z.object({ blockId: idParamSchema.shape.id }),
      request.params,
    );
    const metadata = getRequestMetadata(request);
    const block = await deleteUserScheduleBlock(auth.user.id, blockId);

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'my_events.schedule_block.delete',
        resource: 'user_schedule_blocks',
        resourceId: block.id,
        metadata: {
          userId: auth.user.id,
          startDate: block.startDate,
          endDate: block.endDate,
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    publishRealtime({
      domain: 'my_events',
      action: 'my_events.updated',
      entityId: block.id,
      actorUserId: auth.user.id,
      targetUserIds: [auth.user.id],
    });
    publishScheduleBlockChanged(
      auth.user.id,
      'agenda.schedule_block.deleted',
      block.id,
    );

    return successResponseSchema.parse({ success: true });
  });

  app.post('/invoices', async (request, reply) => {
    const auth = getAuthContext(request);
    const upload = await readInvoiceUpload(request);
    const input = parseInput(myEventInvoiceCreateRequestSchema, {
      eventIds: upload.eventIds,
      referenceYear: upload.fields.referenceYear,
      referenceMonth: upload.fields.referenceMonth,
    });

    const invoice = await createMyEventInvoice(auth.user.id, {
      eventIds: input.eventIds,
      referenceYear: input.referenceYear,
      referenceMonth: input.referenceMonth,
      buffer: upload.buffer,
      originalFilename: upload.originalFilename,
      mimeType: upload.mimeType,
    });

    publishRealtime({
      domain: 'my_events',
      action: 'my_events.updated',
      entityId: invoice.id,
      actorUserId: auth.user.id,
      targetUserIds: [auth.user.id],
    });
    publishRealtime({
      domain: 'finance',
      action: 'invoice.submitted',
      entityId: invoice.id,
      actorUserId: auth.user.id,
    });

    return reply.code(201).send(
      myEventInvoiceResponseSchema.parse({
        success: true,
        invoice,
        invoiceId: invoice.id,
        ...invoice,
      }),
    );
  });

  app.post('/invoices/:invoiceId/resubmit', async (request, reply) => {
    const auth = getAuthContext(request);
    const { invoiceId } = parseInput(
      z.object({ invoiceId: idParamSchema.shape.id }),
      request.params,
    );
    const upload = await readInvoiceUpload(request);
    const invoice = await resubmitMyEventInvoice(auth.user.id, invoiceId, {
      buffer: upload.buffer,
      originalFilename: upload.originalFilename,
      mimeType: upload.mimeType,
    });
    const metadata = getRequestMetadata(request);

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'my_events.invoice.resubmitted',
        resource: 'my_events',
        resourceId: invoice.id,
        metadata: {
          oldInvoiceId: invoiceId,
          newInvoiceId: invoice.id,
          autoCheckStatus: invoice.autoCheckStatus,
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    publishRealtime({
      domain: 'my_events',
      action: 'my_events.updated',
      entityId: invoice.id,
      actorUserId: auth.user.id,
      targetUserIds: [auth.user.id],
    });
    publishRealtime({
      domain: 'finance',
      action: 'invoice.resubmitted',
      entityId: invoice.id,
      actorUserId: auth.user.id,
    });

    return reply.code(201).send(
      myEventInvoiceResponseSchema.parse({
        success: true,
        invoice,
        invoiceId: invoice.id,
        ...invoice,
      }),
    );
  });

  app.get('/invoices/:invoiceId/file', async (request, reply) => {
    const auth = getAuthContext(request);
    const { invoiceId } = parseInput(
      z.object({ invoiceId: idParamSchema.shape.id }),
      request.params,
    );
    const file = await getMyEventInvoiceFile(invoiceId, auth.user.id);

    try {
      await access(file.absolutePath);
    } catch {
      throw new HttpError(
        404,
        INVOICE_FILE_REMOVED_CODE,
        INVOICE_FILE_REMOVED_MESSAGE,
      );
    }

    const asciiName = sanitizeFilename(file.fileName);
    reply
      .header('Content-Type', 'application/pdf')
      .header(
        'Content-Disposition',
        `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(
          file.fileName,
        )}`,
      )
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff');

    return reply.send(createReadStream(file.absolutePath));
  });
};
