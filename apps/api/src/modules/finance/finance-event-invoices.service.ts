import {
  getPersonDisplayName,
  type FinanceEventInvoiceItem,
  type FinanceEventInvoiceListQuery,
  type FinanceEventInvoiceReviewRequest,
  type NfeAutoCheckStatus,
  type NfeInvoiceStatus,
} from '@portalone/shared';
import { unlink } from 'node:fs/promises';
import { and, desc, eq, exists, ilike, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  events,
  people,
  userEventInvoiceItems,
  userEventInvoices,
  users,
} from '../../db/schema/index.js';
import { eventCodeSearchSql } from '../../lib/code-search.js';
import { HttpError } from '../../lib/http-error.js';
import {
  eventInvoiceAbsolutePath,
  invoiceHasFile,
  loadInvoiceEventsMap,
} from '../my-events/my-events-invoices.service.js';

function displayPerson(row: {
  isPf: boolean;
  isPj: boolean;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
}): string {
  return getPersonDisplayName({
    isPf: row.isPf,
    isPj: row.isPj,
    name: row.name,
    tradeName: row.tradeName,
    legalName: row.legalName,
  });
}

async function loadFinanceRows(condition: ReturnType<typeof eq> | undefined) {
  const reviewerUser = alias(users, 'finance_reviewer_user');
  const reviewerPerson = alias(people, 'finance_reviewer_person');

  return db
    .select({
      invoice: userEventInvoices,
      userName: people.name,
      userTradeName: people.tradeName,
      userLegalName: people.legalName,
      userIsPf: people.isPf,
      userIsPj: people.isPj,
      userCnpj: people.cnpj,
      reviewerName: reviewerPerson.name,
      reviewerTradeName: reviewerPerson.tradeName,
      reviewerLegalName: reviewerPerson.legalName,
      reviewerIsPf: reviewerPerson.isPf,
      reviewerIsPj: reviewerPerson.isPj,
    })
    .from(userEventInvoices)
    .innerJoin(users, eq(users.id, userEventInvoices.userId))
    .innerJoin(people, eq(people.id, users.personId))
    .leftJoin(reviewerUser, eq(reviewerUser.id, userEventInvoices.reviewedByUserId))
    .leftJoin(
      reviewerPerson,
      eq(reviewerPerson.id, reviewerUser.personId),
    )
    .where(condition)
    .orderBy(desc(userEventInvoices.submittedAt), desc(userEventInvoices.id));
}

function toFinanceItem(
  row: Awaited<ReturnType<typeof loadFinanceRows>>[number],
  events: FinanceEventInvoiceItem['events'],
): FinanceEventInvoiceItem {
  const collaboratorName = displayPerson({
    isPf: row.userIsPf,
    isPj: row.userIsPj,
    name: row.userName,
    tradeName: row.userTradeName,
    legalName: row.userLegalName,
  });
  const reviewedByName =
    row.invoice.reviewedByUserId && row.reviewerName !== null
      ? displayPerson({
          isPf: row.reviewerIsPf ?? false,
          isPj: row.reviewerIsPj ?? false,
          name: row.reviewerName,
          tradeName: row.reviewerTradeName,
          legalName: row.reviewerLegalName,
        })
      : null;

  return {
    id: row.invoice.id,
    userId: row.invoice.userId,
    collaboratorName,
    collaboratorCnpj: row.userCnpj,
    collaborator: {
      id: row.invoice.userId,
      name: collaboratorName,
      cnpj: row.userCnpj,
    },
    referenceYear: row.invoice.referenceYear,
    referenceMonth: row.invoice.referenceMonth,
    status: row.invoice.status as NfeInvoiceStatus,
    autoCheckStatus: row.invoice.autoCheckStatus as NfeAutoCheckStatus,
    expectedTotalCents: row.invoice.expectedTotalCents,
    extractedTotalCents: row.invoice.extractedTotalCents,
    extractedIssuerName: row.invoice.extractedIssuerName,
    extractedIssuerCnpj: row.invoice.extractedIssuerCnpj,
    extractedTakerCnpj: row.invoice.extractedTakerCnpj,
    fileName: row.invoice.fileName,
    fileSizeBytes: row.invoice.fileSizeBytes,
    fileSha256: row.invoice.fileSha256,
    hasFile: invoiceHasFile(row.invoice.status, row.invoice.fileSizeBytes),
    checks: row.invoice.checksJson,
    events,
    submittedAt: row.invoice.submittedAt.toISOString(),
    reviewedAt: row.invoice.reviewedAt?.toISOString() ?? null,
    reviewedByName,
    reviewNotes: row.invoice.reviewNotes,
  };
}

export async function listFinanceEventInvoices(
  query: FinanceEventInvoiceListQuery,
): Promise<FinanceEventInvoiceItem[]> {
  const conditions: SQL[] = [];
  if (query.status !== 'ALL') {
    conditions.push(eq(userEventInvoices.status, query.status));
  }
  if (query.year !== undefined) {
    conditions.push(eq(userEventInvoices.referenceYear, query.year));
  }
  if (query.month !== undefined) {
    conditions.push(eq(userEventInvoices.referenceMonth, query.month));
  }
  if (query.search?.trim()) {
    const search = query.search.trim();
    const pattern = `%${search}%`;
    conditions.push(
      or(
        ilike(people.name, pattern),
        ilike(people.tradeName, pattern),
        ilike(people.legalName, pattern),
        ilike(people.cnpj, pattern),
        ilike(users.email, pattern),
        exists(
          db
            .select({ one: sql`1` })
            .from(userEventInvoiceItems)
            .innerJoin(events, eq(events.id, userEventInvoiceItems.eventId))
            .where(
              and(
                eq(userEventInvoiceItems.invoiceId, userEventInvoices.id),
                or(
                  ilike(events.eventCode, pattern),
                  eventCodeSearchSql(search, events.eventCode),
                  ilike(events.name, pattern),
                ),
              ),
            ),
        ),
      )!,
    );
  }

  const rows = await loadFinanceRows(
    conditions.length > 0 ? and(...conditions) : undefined,
  );
  const eventsByInvoice = await loadInvoiceEventsMap(
    rows.map((row) => row.invoice.id),
  );
  return rows.map((row) =>
    toFinanceItem(row, eventsByInvoice.get(row.invoice.id) ?? []),
  );
}

export async function getFinanceEventInvoiceById(
  invoiceId: string,
): Promise<FinanceEventInvoiceItem> {
  const rows = await loadFinanceRows(eq(userEventInvoices.id, invoiceId));
  const row = rows[0];
  if (!row) {
    throw new HttpError(404, 'INVOICE_NOT_FOUND', 'NF-e não encontrada.');
  }
  const eventsByInvoice = await loadInvoiceEventsMap([invoiceId]);
  return toFinanceItem(row, eventsByInvoice.get(invoiceId) ?? []);
}

export async function reviewFinanceEventInvoice(
  invoiceId: string,
  actorUserId: string,
  input: FinanceEventInvoiceReviewRequest,
): Promise<FinanceEventInvoiceItem> {
  const reviewNotes = input.reviewNotes?.trim() ?? '';
  if (input.decision === 'REJECTED' && !reviewNotes) {
    throw new HttpError(
      400,
      'REVIEW_NOTES_REQUIRED',
      'Informe o motivo da recusa da NF-e.',
    );
  }

  const removeFile = input.decision === 'REJECTED';

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: userEventInvoices.id })
      .from(userEventInvoices)
      .where(eq(userEventInvoices.id, invoiceId))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new HttpError(404, 'INVOICE_NOT_FOUND', 'NF-e não encontrada.');
    }

    await tx
      .update(userEventInvoices)
      .set({
        status: input.decision,
        reviewedAt: new Date(),
        reviewedByUserId: actorUserId,
        reviewNotes,
        ...(removeFile ? { fileSizeBytes: 0 } : {}),
      })
      .where(eq(userEventInvoices.id, invoiceId));
  });

  if (removeFile) {
    await unlink(eventInvoiceAbsolutePath(invoiceId)).catch(
      (error: NodeJS.ErrnoException) => {
        if (error?.code !== 'ENOENT') {
          console.error(
            '[finance] Falha ao remover PDF da NF-e recusada',
            { invoiceId, error },
          );
        }
      },
    );
  }

  return getFinanceEventInvoiceById(invoiceId);
}

export async function getFinanceEventInvoiceFile(invoiceId: string): Promise<{
  invoiceId: string;
  fileName: string;
  userId: string;
  absolutePath: string;
}> {
  const [row] = await db
    .select({
      id: userEventInvoices.id,
      userId: userEventInvoices.userId,
      fileName: userEventInvoices.fileName,
      status: userEventInvoices.status,
      fileSizeBytes: userEventInvoices.fileSizeBytes,
    })
    .from(userEventInvoices)
    .where(eq(userEventInvoices.id, invoiceId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'INVOICE_NOT_FOUND', 'NF-e não encontrada.');
  }

  if (!invoiceHasFile(row.status, row.fileSizeBytes)) {
    throw new HttpError(
      404,
      'INVOICE_FILE_REMOVED',
      'O arquivo PDF desta NF-e foi removido após a recusa.',
    );
  }

  return {
    invoiceId: row.id,
    userId: row.userId,
    fileName: row.fileName,
    absolutePath: eventInvoiceAbsolutePath(row.id),
  };
}
