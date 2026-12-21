import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import {
  financeEventInvoiceListQuerySchema,
  financeEventInvoiceListResponseSchema,
  financeEventInvoiceResponseSchema,
  financeEventInvoiceReviewRequestSchema,
  idParamSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requirePermission,
} from '../../../auth/rbac.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import {
  getFinanceEventInvoiceById,
  getFinanceEventInvoiceFile,
  listFinanceEventInvoices,
  reviewFinanceEventInvoice,
} from '../../../modules/finance/finance-event-invoices.service.js';
import {
  INVOICE_FILE_REMOVED_CODE,
  INVOICE_FILE_REMOVED_MESSAGE,
} from '../../../modules/my-events/my-events-invoices.service.js';

const readPermission = requireAnyPermission([
  'finance:read',
  'finance:manage',
]);
const managePermission = requirePermission('finance:manage');

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
}

export const financeRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/event-invoices',
    { preHandler: readPermission },
    async (request) => {
      const query = parseInput(financeEventInvoiceListQuerySchema, request.query);
      const items = await listFinanceEventInvoices(query);
      return financeEventInvoiceListResponseSchema.parse({
        items,
        invoices: items,
        total: items.length,
      });
    },
  );

  app.get(
    '/event-invoices/:invoiceId/file',
    { preHandler: readPermission },
    async (request, reply) => {
      const { invoiceId } = parseInput(
        z.object({ invoiceId: idParamSchema.shape.id }),
        request.params,
      );
      const file = await getFinanceEventInvoiceFile(invoiceId);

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
    },
  );

  app.patch(
    '/event-invoices/:invoiceId/review',
    { preHandler: managePermission },
    async (request) => {
      const auth = getAuthContext(request);
      const { invoiceId } = parseInput(
        z.object({ invoiceId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(
        financeEventInvoiceReviewRequestSchema,
        request.body,
      );
      const invoice = await reviewFinanceEventInvoice(
        invoiceId,
        auth.user.id,
        input,
      );
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'finance.event_invoice.review',
          resource: 'finance',
          resourceId: invoiceId,
          metadata: {
            decision: input.decision,
            reviewNotes: invoice.reviewNotes || null,
            userId: invoice.userId,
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
        targetUserIds: [invoice.userId],
      });
      publishRealtime({
        domain: 'finance',
        action: 'invoice.reviewed',
        entityId: invoice.id,
        actorUserId: auth.user.id,
      });

      return financeEventInvoiceResponseSchema.parse({
        ...invoice,
        success: true,
        invoice,
      });
    },
  );

  app.get(
    '/event-invoices/:invoiceId',
    { preHandler: readPermission },
    async (request) => {
      const { invoiceId } = parseInput(
        z.object({ invoiceId: idParamSchema.shape.id }),
        request.params,
      );
      const invoice = await getFinanceEventInvoiceById(invoiceId);
      return financeEventInvoiceResponseSchema.parse({
        ...invoice,
        success: true,
        invoice,
      });
    },
  );
};
