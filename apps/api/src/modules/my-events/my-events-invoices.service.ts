import { createHash, randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type {
  MyEventInvoice,
  MyEventInvoiceEvent,
  MyEventInvoiceSummary,
  NfeAutoCheckStatus,
  NfeInvoiceStatus,
} from '@portalone/shared';
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  eventTeamAssignments,
  events,
  people,
  systemSettings,
  userEventInvoiceItems,
  userEventInvoices,
  users,
} from '../../db/schema/index.js';
import { env } from '../../env.js';
import { HttpError } from '../../lib/http-error.js';
import {
  assertValidNfePdfFile,
  validateNfePdfContent,
} from './nfe-pdf-validator.js';

function formatDateSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function sanitizeFileName(filename: string): string {
  const cleaned = filename
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/["\\]/g, '_')
    .trim()
    .slice(0, 180);
  return cleaned || 'nfe.pdf';
}

export function eventInvoiceAbsolutePath(invoiceId: string): string {
  const root = resolve(env.UPLOAD_DIR);
  const absolutePath = resolve(root, 'my-events', 'invoices', `${invoiceId}.pdf`);
  if (!absolutePath.startsWith(`${root}${sep}`)) {
    throw new HttpError(400, 'INVALID_STORAGE_PATH', 'Caminho de arquivo inválido.');
  }
  return absolutePath;
}

function toInvoice(
  row: typeof userEventInvoices.$inferSelect,
  invoiceEvents: MyEventInvoiceEvent[],
): MyEventInvoice {
  return {
    id: row.id,
    referenceYear: row.referenceYear,
    referenceMonth: row.referenceMonth,
    status: row.status as NfeInvoiceStatus,
    autoCheckStatus: row.autoCheckStatus as NfeAutoCheckStatus,
    expectedTotalCents: row.expectedTotalCents,
    extractedTotalCents: row.extractedTotalCents,
    extractedIssuerName: row.extractedIssuerName,
    extractedIssuerCnpj: row.extractedIssuerCnpj,
    extractedTakerCnpj: row.extractedTakerCnpj,
    fileName: row.fileName,
    fileSizeBytes: row.fileSizeBytes,
    fileSha256: row.fileSha256,
    checks: row.checksJson,
    events: invoiceEvents,
    submittedAt: row.submittedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewNotes: row.reviewNotes,
  };
}

export async function loadInvoiceEventsMap(
  invoiceIds: string[],
): Promise<Map<string, MyEventInvoiceEvent[]>> {
  const result = new Map<string, MyEventInvoiceEvent[]>();
  if (invoiceIds.length === 0) return result;

  const rows = await db
    .select({
      invoiceId: userEventInvoiceItems.invoiceId,
      eventId: userEventInvoiceItems.eventId,
      eventEarnedCents: userEventInvoiceItems.eventEarnedCents,
      eventName: events.name,
      eventStartAt: events.eventStartAt,
    })
    .from(userEventInvoiceItems)
    .innerJoin(events, eq(events.id, userEventInvoiceItems.eventId))
    .where(inArray(userEventInvoiceItems.invoiceId, invoiceIds))
    .orderBy(asc(events.eventStartAt), asc(events.id));

  for (const row of rows) {
    const list = result.get(row.invoiceId) ?? [];
    list.push({
      eventId: row.eventId,
      eventDate: formatDateSaoPaulo(row.eventStartAt),
      eventName: row.eventName,
      eventEarnedCents: row.eventEarnedCents,
    });
    result.set(row.invoiceId, list);
  }
  return result;
}

export async function listUserInvoicesForPeriod(
  userId: string,
  year: number,
  month: number | null,
): Promise<MyEventInvoice[]> {
  const periodCondition =
    month === null
      ? eq(userEventInvoices.referenceYear, year)
      : and(
          eq(userEventInvoices.referenceYear, year),
          or(
            eq(userEventInvoices.referenceMonth, month),
            isNull(userEventInvoices.referenceMonth),
          ),
        );

  const rows = await db
    .select()
    .from(userEventInvoices)
    .where(and(eq(userEventInvoices.userId, userId), periodCondition))
    .orderBy(desc(userEventInvoices.submittedAt), desc(userEventInvoices.id));

  const eventsByInvoice = await loadInvoiceEventsMap(rows.map((row) => row.id));
  return rows.map((row) => toInvoice(row, eventsByInvoice.get(row.id) ?? []));
}

export async function getLatestInvoiceSummariesByEvent(
  userId: string,
  eventIds: string[],
): Promise<Map<string, MyEventInvoiceSummary>> {
  const result = new Map<string, MyEventInvoiceSummary>();
  if (eventIds.length === 0) return result;

  const rows = await db
    .select({
      eventId: userEventInvoiceItems.eventId,
      invoiceId: userEventInvoices.id,
      status: userEventInvoices.status,
      autoCheckStatus: userEventInvoices.autoCheckStatus,
      fileName: userEventInvoices.fileName,
      submittedAt: userEventInvoices.submittedAt,
      reviewNotes: userEventInvoices.reviewNotes,
      checksJson: userEventInvoices.checksJson,
    })
    .from(userEventInvoiceItems)
    .innerJoin(
      userEventInvoices,
      eq(userEventInvoices.id, userEventInvoiceItems.invoiceId),
    )
    .where(
      and(
        eq(userEventInvoiceItems.userId, userId),
        inArray(userEventInvoiceItems.eventId, eventIds),
      ),
    )
    .orderBy(
      desc(userEventInvoices.submittedAt),
      desc(userEventInvoices.id),
    );

  for (const row of rows) {
    if (result.has(row.eventId)) continue;
    result.set(row.eventId, {
      invoiceId: row.invoiceId,
      status: row.status as NfeInvoiceStatus,
      autoCheckStatus: row.autoCheckStatus as NfeAutoCheckStatus,
      fileName: row.fileName,
      submittedAt: row.submittedAt.toISOString(),
      reviewNotes: row.reviewNotes,
      checks: row.checksJson,
    });
  }
  return result;
}

export async function createMyEventInvoice(
  userId: string,
  input: {
    eventIds: string[];
    referenceYear: number;
    referenceMonth?: number;
    buffer: Buffer;
    originalFilename: string;
    mimeType: string;
  },
): Promise<MyEventInvoice> {
  assertValidNfePdfFile({
    buffer: input.buffer,
    filename: input.originalFilename,
    mimeType: input.mimeType,
  });

  const eventIds = [...new Set(input.eventIds)];
  if (eventIds.length === 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Selecione ao menos um evento.');
  }

  const invoiceId = randomUUID();
  const storedFileName = sanitizeFileName(input.originalFilename);
  const fileSha256 = createHash('sha256').update(input.buffer).digest('hex');
  const absolutePath = eventInvoiceAbsolutePath(invoiceId);
  let writtenPath: string | null = null;

  try {
    const created = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${userId}))`,
      );

      const [userRow] = await tx
        .select({
          id: users.id,
          personName: people.name,
          personTradeName: people.tradeName,
          personLegalName: people.legalName,
          personCnpj: people.cnpj,
        })
        .from(users)
        .innerJoin(people, eq(people.id, users.personId))
        .where(eq(users.id, userId))
        .limit(1);

      if (!userRow) {
        throw new HttpError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
      }

      const [settingsRow] = await tx
        .select({
          companyCnpj: systemSettings.companyCnpj,
          companyLegalName: systemSettings.companyLegalName,
        })
        .from(systemSettings)
        .where(eq(systemSettings.id, 1))
        .limit(1);

      const eventRows = await tx
        .select({
          id: events.id,
          name: events.name,
          eventStartAt: events.eventStartAt,
          status: events.status,
          coordinatorUserId: events.coordinatorUserId,
          coordinatorFeeCents: events.coordinatorFeeCents,
        })
        .from(events)
        .where(inArray(events.id, eventIds));

      const assignmentRows = await tx
        .select({
          eventId: eventTeamAssignments.eventId,
          amount: sql<string>`sum(
            coalesce(${eventTeamAssignments.feeCents}, 0) +
            coalesce(${eventTeamAssignments.travelExtraCents}, 0) +
            coalesce(${eventTeamAssignments.otherExtraCents}, 0)
          )::bigint`,
        })
        .from(eventTeamAssignments)
        .where(
          and(
            eq(eventTeamAssignments.userId, userId),
            inArray(eventTeamAssignments.eventId, eventIds),
          ),
        )
        .groupBy(eventTeamAssignments.eventId);

      const assignmentAmountByEvent = new Map<string, number>();
      for (const row of assignmentRows) {
        assignmentAmountByEvent.set(row.eventId, Number(row.amount));
      }

      const eligibleEvents = eventRows
        .filter(
          (event) =>
            event.status !== 'CANCELADO' &&
            (assignmentAmountByEvent.has(event.id) ||
              event.coordinatorUserId === userId),
        )
        .sort(
          (left, right) =>
            left.eventStartAt.getTime() - right.eventStartAt.getTime() ||
            left.id.localeCompare(right.id),
        );

      if (eligibleEvents.length !== eventIds.length) {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'Você só pode enviar NF-e para eventos próprios.',
        );
      }

      const [conflict] = await tx
        .select({
          invoiceId: userEventInvoices.id,
          status: userEventInvoices.status,
        })
        .from(userEventInvoiceItems)
        .innerJoin(
          userEventInvoices,
          eq(userEventInvoices.id, userEventInvoiceItems.invoiceId),
        )
        .where(
          and(
            eq(userEventInvoiceItems.userId, userId),
            inArray(userEventInvoiceItems.eventId, eventIds),
            inArray(userEventInvoices.status, ['IN_REVIEW', 'APPROVED']),
          ),
        )
        .limit(1);

      if (conflict) {
        throw new HttpError(
          409,
          'EVENT_ALREADY_INVOICED',
          'Um ou mais eventos selecionados já possuem NF-e em revisão ou aprovada.',
        );
      }

      const invoiceEvents: MyEventInvoiceEvent[] = eligibleEvents.map(
        (event) => {
          const assignmentAmount = assignmentAmountByEvent.get(event.id) ?? 0;
          const coordinatorAmount =
            event.coordinatorUserId === userId
              ? (event.coordinatorFeeCents ?? 0)
              : 0;
          return {
            eventId: event.id,
            eventDate: formatDateSaoPaulo(event.eventStartAt),
            eventName: event.name,
            eventEarnedCents: assignmentAmount + coordinatorAmount,
          };
        },
      );
      const expectedTotalCents = invoiceEvents.reduce(
        (total, event) => total + event.eventEarnedCents,
        0,
      );

      const issuerNames = [
        userRow.personName,
        userRow.personTradeName,
        userRow.personLegalName,
      ]
        .map((value) => value?.trim() ?? '')
        .filter(Boolean);
      const expectedIssuerName =
        userRow.personName?.trim() ||
        userRow.personTradeName?.trim() ||
        userRow.personLegalName?.trim() ||
        null;

      const validation = await validateNfePdfContent(input.buffer, {
        issuerNames,
        expectedIssuerName,
        issuerCnpj: userRow.personCnpj,
        takerCnpj: settingsRow?.companyCnpj || null,
        expectedTotalCents,
      });

      const submittedAt = new Date();
      await mkdir(dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, input.buffer, { flag: 'wx' });
      writtenPath = absolutePath;

      const [createdInvoice] = await tx
        .insert(userEventInvoices)
        .values({
          id: invoiceId,
          userId,
          referenceYear: input.referenceYear,
          referenceMonth: input.referenceMonth ?? null,
          expectedTotalCents,
          status: 'IN_REVIEW',
          autoCheckStatus: validation.autoCheckStatus,
          checksJson: validation.checks,
          extractedIssuerName: validation.extractedIssuerName,
          extractedIssuerCnpj: validation.extractedIssuerCnpj,
          extractedTakerCnpj: validation.extractedTakerCnpj,
          extractedTotalCents: validation.extractedTotalCents,
          fileName: storedFileName,
          fileSizeBytes: input.buffer.length,
          fileSha256,
          submittedAt,
        })
        .returning();

      if (!createdInvoice) {
        throw new Error('Unable to create event invoice');
      }

      await tx.insert(userEventInvoiceItems).values(
        invoiceEvents.map((event) => ({
          invoiceId,
          eventId: event.eventId,
          userId,
          eventEarnedCents: event.eventEarnedCents,
        })),
      );

      return { row: createdInvoice, events: invoiceEvents };
    });

    return toInvoice(created.row, created.events);
  } catch (error) {
    if (writtenPath) {
      await unlink(writtenPath).catch(() => undefined);
    }
    throw error;
  }
}

export async function getMyEventInvoiceFile(
  invoiceId: string,
  userId: string,
): Promise<{ invoiceId: string; fileName: string; absolutePath: string }> {
  const [row] = await db
    .select({
      id: userEventInvoices.id,
      userId: userEventInvoices.userId,
      fileName: userEventInvoices.fileName,
    })
    .from(userEventInvoices)
    .where(
      and(
        eq(userEventInvoices.id, invoiceId),
        eq(userEventInvoices.userId, userId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'INVOICE_NOT_FOUND', 'NF-e não encontrada.');
  }

  return {
    invoiceId: row.id,
    fileName: row.fileName,
    absolutePath: eventInvoiceAbsolutePath(row.id),
  };
}
