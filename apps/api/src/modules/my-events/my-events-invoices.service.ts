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
  type NfePdfValidationExpected,
} from './nfe-pdf-validator.js';
import { eventLeadNotLostCondition } from '../events/event-lost-filter.js';

export const INVOICE_FILE_REMOVED_CODE = 'INVOICE_FILE_REMOVED';
export const INVOICE_FILE_REMOVED_MESSAGE =
  'O arquivo PDF desta NF-e foi removido após a recusa.';

export function invoiceHasFile(
  status: string,
  fileSizeBytes: number,
): boolean {
  return status !== 'REJECTED' && fileSizeBytes > 0;
}

export function invoiceCanResubmit(
  status: string,
  autoCheckStatus: string,
): boolean {
  return (
    status === 'IN_REVIEW' &&
    (autoCheckStatus === 'DIVERGENT' || autoCheckStatus === 'UNREADABLE')
  );
}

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
    hasFile: invoiceHasFile(row.status, row.fileSizeBytes),
    canResubmit: invoiceCanResubmit(row.status, row.autoCheckStatus),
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
      eventCode: events.eventCode,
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
      eventCode: row.eventCode,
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
      fileSizeBytes: userEventInvoices.fileSizeBytes,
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
      hasFile: invoiceHasFile(row.status, row.fileSizeBytes),
      canResubmit: invoiceCanResubmit(row.status, row.autoCheckStatus),
      submittedAt: row.submittedAt.toISOString(),
      reviewNotes: row.reviewNotes,
      checks: row.checksJson,
    });
  }
  return result;
}

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type InvoiceContextRow = {
  id: string;
  personName: string | null;
  personTradeName: string | null;
  personLegalName: string | null;
  personCnpj: string | null;
};

async function loadInvoiceContext(
  tx: DbTransaction,
  userId: string,
): Promise<{ userRow: InvoiceContextRow; companyCnpj: string | null }> {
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
    })
    .from(systemSettings)
    .where(eq(systemSettings.id, 1))
    .limit(1);

  return {
    userRow,
    companyCnpj: settingsRow?.companyCnpj || null,
  };
}

async function computeInvoiceEvents(
  tx: DbTransaction,
  userId: string,
  eventIds: string[],
  forbiddenMessage: string,
): Promise<{
  invoiceEvents: MyEventInvoiceEvent[];
  expectedTotalCents: number;
}> {
  const eventRows = await tx
    .select({
      id: events.id,
      code: events.eventCode,
      name: events.name,
      eventStartAt: events.eventStartAt,
      status: events.status,
      coordinatorUserId: events.coordinatorUserId,
      coordinatorFeeCents: events.coordinatorFeeCents,
    })
    .from(events)
    .where(and(inArray(events.id, eventIds), eventLeadNotLostCondition));

  const assignmentRows = await tx
    .select({
      eventId: eventTeamAssignments.eventId,
      amount: sql<string>`sum(
        case
          when ${eventTeamAssignments.attendanceStatus} = 'ABSENT' then 0
          else coalesce(${eventTeamAssignments.feeCents}, 0) +
               coalesce(${eventTeamAssignments.travelExtraCents}, 0) +
               coalesce(${eventTeamAssignments.otherExtraCents}, 0)
        end
      )::bigint`,
      assignmentCount: sql<number>`count(*)::int`,
      absentCount: sql<number>`cast(count(*) filter (where ${eventTeamAssignments.attendanceStatus} = 'ABSENT') as integer)`,
    })
    .from(eventTeamAssignments)
    .where(
      and(
        eq(eventTeamAssignments.userId, userId),
        inArray(eventTeamAssignments.eventId, eventIds),
      ),
    )
    .groupBy(eventTeamAssignments.eventId);

  const assignmentStatsByEvent = new Map<
    string,
    { amountCents: number; assignmentCount: number; absentCount: number }
  >();
  for (const row of assignmentRows) {
    assignmentStatsByEvent.set(row.eventId, {
      amountCents: Number(row.amount),
      assignmentCount: Number(row.assignmentCount),
      absentCount: Number(row.absentCount),
    });
  }

  const eligibleEvents = eventRows
    .filter(
      (event) =>
        event.status !== 'CANCELADO' &&
        (assignmentStatsByEvent.has(event.id) ||
          event.coordinatorUserId === userId),
    )
    .sort(
      (left, right) =>
        left.eventStartAt.getTime() - right.eventStartAt.getTime() ||
        left.id.localeCompare(right.id),
    );

  if (eligibleEvents.length !== eventIds.length) {
    throw new HttpError(403, 'FORBIDDEN', forbiddenMessage);
  }

  const absentOnlyEvent = eligibleEvents.find((event) => {
    const stats = assignmentStatsByEvent.get(event.id);
    return (
      stats !== undefined &&
      stats.assignmentCount > 0 &&
      stats.absentCount === stats.assignmentCount
    );
  });
  if (absentOnlyEvent) {
    throw new HttpError(
      400,
      'EVENT_ABSENT_ONLY',
      `Não é possível enviar NF-e para o evento ${absentOnlyEvent.code} porque todas as etapas foram marcadas como falta e não há valor a faturar.`,
    );
  }

  const invoiceEvents: MyEventInvoiceEvent[] = eligibleEvents.map((event) => {
    const assignmentAmount =
      assignmentStatsByEvent.get(event.id)?.amountCents ?? 0;
    const coordinatorAmount =
      event.coordinatorUserId === userId
        ? (event.coordinatorFeeCents ?? 0)
        : 0;
    return {
      eventId: event.id,
      eventCode: event.code,
      eventDate: formatDateSaoPaulo(event.eventStartAt),
      eventName: event.name,
      eventEarnedCents: assignmentAmount + coordinatorAmount,
    };
  });
  const expectedTotalCents = invoiceEvents.reduce(
    (total, event) => total + event.eventEarnedCents,
    0,
  );

  return { invoiceEvents, expectedTotalCents };
}

function buildValidationExpected(
  userRow: InvoiceContextRow,
  companyCnpj: string | null,
  expectedTotalCents: number,
): NfePdfValidationExpected {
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

  return {
    issuerNames,
    expectedIssuerName,
    issuerCnpj: userRow.personCnpj,
    takerCnpj: companyCnpj,
    expectedTotalCents,
  };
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

      const { userRow, companyCnpj } = await loadInvoiceContext(tx, userId);

      const { invoiceEvents, expectedTotalCents } = await computeInvoiceEvents(
        tx,
        userId,
        eventIds,
        'Você só pode enviar NF-e para eventos próprios.',
      );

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

      const validation = await validateNfePdfContent(
        input.buffer,
        buildValidationExpected(userRow, companyCnpj, expectedTotalCents),
      );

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

export async function resubmitMyEventInvoice(
  userId: string,
  invoiceId: string,
  input: {
    buffer: Buffer;
    originalFilename: string;
    mimeType: string;
  },
): Promise<MyEventInvoice> {
  // Valida o novo arquivo antes de qualquer acesso ao banco ou ao PDF antigo.
  assertValidNfePdfFile({
    buffer: input.buffer,
    filename: input.originalFilename,
    mimeType: input.mimeType,
  });

  const newInvoiceId = randomUUID();
  const storedFileName = sanitizeFileName(input.originalFilename);
  const fileSha256 = createHash('sha256').update(input.buffer).digest('hex');
  const newAbsolutePath = eventInvoiceAbsolutePath(newInvoiceId);
  let writtenNewPath: string | null = null;

  let created: {
    row: typeof userEventInvoices.$inferSelect;
    events: MyEventInvoiceEvent[];
  };

  try {
    created = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${userId}))`,
      );

      const [oldInvoice] = await tx
        .select()
        .from(userEventInvoices)
        .where(eq(userEventInvoices.id, invoiceId))
        .limit(1)
        .for('update');

      // 404 também quando a nota pertence a outro usuário, para não vazar existência.
      if (!oldInvoice || oldInvoice.userId !== userId) {
        throw new HttpError(404, 'INVOICE_NOT_FOUND', 'NF-e não encontrada.');
      }

      if (oldInvoice.status !== 'IN_REVIEW') {
        throw new HttpError(
          409,
          'INVOICE_NOT_RESUBMITTABLE',
          'Esta NF-e já foi revisada pelo Adm/Financeiro e não pode ser reenviada.',
        );
      }

      if (!invoiceCanResubmit(oldInvoice.status, oldInvoice.autoCheckStatus)) {
        throw new HttpError(
          409,
          'INVOICE_NOT_RESUBMITTABLE',
          'Somente NF-es em revisão com divergência ou PDF sem texto legível podem ser reenviadas.',
        );
      }

      const itemRows = await tx
        .select({ eventId: userEventInvoiceItems.eventId })
        .from(userEventInvoiceItems)
        .where(eq(userEventInvoiceItems.invoiceId, invoiceId));
      const eventIds = [...new Set(itemRows.map((row) => row.eventId))];

      if (eventIds.length === 0) {
        throw new HttpError(
          409,
          'INVOICE_NOT_RESUBMITTABLE',
          'A NF-e original não possui eventos vinculados para reenvio.',
        );
      }

      const { userRow, companyCnpj } = await loadInvoiceContext(tx, userId);
      const { invoiceEvents, expectedTotalCents } = await computeInvoiceEvents(
        tx,
        userId,
        eventIds,
        'Os eventos vinculados a esta NF-e não estão mais disponíveis para reenvio.',
      );

      const validation = await validateNfePdfContent(
        input.buffer,
        buildValidationExpected(userRow, companyCnpj, expectedTotalCents),
      );

      await mkdir(dirname(newAbsolutePath), { recursive: true });
      await writeFile(newAbsolutePath, input.buffer, { flag: 'wx' });
      writtenNewPath = newAbsolutePath;

      const [createdInvoice] = await tx
        .insert(userEventInvoices)
        .values({
          id: newInvoiceId,
          userId,
          referenceYear: oldInvoice.referenceYear,
          referenceMonth: oldInvoice.referenceMonth,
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
          submittedAt: new Date(),
        })
        .returning();

      if (!createdInvoice) {
        throw new Error('Unable to create resubmitted event invoice');
      }

      await tx.insert(userEventInvoiceItems).values(
        invoiceEvents.map((event) => ({
          invoiceId: newInvoiceId,
          eventId: event.eventId,
          userId,
          eventEarnedCents: event.eventEarnedCents,
        })),
      );

      await tx
        .delete(userEventInvoices)
        .where(
          and(
            eq(userEventInvoices.id, invoiceId),
            eq(userEventInvoices.userId, userId),
          ),
        );

      return { row: createdInvoice, events: invoiceEvents };
    });
  } catch (error) {
    if (writtenNewPath) {
      await unlink(writtenNewPath).catch(() => undefined);
    }
    throw error;
  }

  // Somente depois do commit a NF-e anterior e seu PDF são descartados.
  await unlink(eventInvoiceAbsolutePath(invoiceId)).catch(
    (error: NodeJS.ErrnoException) => {
      if (error?.code !== 'ENOENT') {
        console.error(
          '[my-events] Falha ao remover PDF antigo após reenvio de NF-e',
          { oldInvoiceId: invoiceId, newInvoiceId, error },
        );
      }
    },
  );

  return toInvoice(created.row, created.events);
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
      status: userEventInvoices.status,
      fileSizeBytes: userEventInvoices.fileSizeBytes,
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

  if (!invoiceHasFile(row.status, row.fileSizeBytes)) {
    throw new HttpError(
      404,
      INVOICE_FILE_REMOVED_CODE,
      INVOICE_FILE_REMOVED_MESSAGE,
    );
  }

  return {
    invoiceId: row.id,
    fileName: row.fileName,
    absolutePath: eventInvoiceAbsolutePath(row.id),
  };
}
