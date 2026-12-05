import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import type { CrmDocumentKind, CrmLeadDocument } from '@portalone/shared';
import { and, desc, eq, ne } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  crmLeadActivities,
  crmLeadDocuments,
  crmLeads,
  people,
  users,
} from '../../db/schema/index.js';
import { env } from '../../env.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';

const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');
export const CRM_MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;

export function validatePdfFile(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}): void {
  if (input.mimeType !== 'application/pdf') {
    throw new HttpError(400, 'INVALID_FILE_TYPE', 'Envie apenas arquivos PDF.');
  }

  if (extname(input.filename).toLowerCase() !== '.pdf') {
    throw new HttpError(400, 'INVALID_FILE_EXTENSION', 'O arquivo deve ter extensão .pdf.');
  }

  if (input.buffer.length === 0) {
    throw new HttpError(400, 'EMPTY_FILE', 'O arquivo enviado está vazio.');
  }

  if (input.buffer.length > CRM_MAX_FILE_SIZE_BYTES) {
    throw new HttpError(400, 'FILE_TOO_LARGE', 'O PDF deve ter no máximo 20 MB.');
  }

  if (
    input.buffer.length < PDF_MAGIC.length ||
    !input.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)
  ) {
    throw new HttpError(
      400,
      'INVALID_PDF_SIGNATURE',
      'O conteúdo do arquivo não é um PDF válido.',
    );
  }
}

function kindDirectory(kind: CrmDocumentKind): 'budgets' | 'projects' {
  return kind === 'BUDGET' ? 'budgets' : 'projects';
}

function safeStoragePath(relativePath: string): string {
  const root = resolve(env.UPLOAD_DIR);
  const absolutePath = resolve(root, relativePath);

  if (absolutePath !== root && !absolutePath.startsWith(`${root}${sep}`)) {
    throw new HttpError(400, 'INVALID_STORAGE_PATH', 'Caminho de arquivo inválido.');
  }

  return absolutePath;
}

function toDocument(row: {
  document: typeof crmLeadDocuments.$inferSelect;
  uploadedByName: string | null;
}): CrmLeadDocument {
  return {
    id: row.document.id,
    leadId: row.document.leadId,
    kind: row.document.kind as CrmDocumentKind,
    versionNumber: row.document.versionNumber,
    amountCents: row.document.amountCents,
    isApproved: row.document.isApproved,
    notes: row.document.notes,
    originalFilename: row.document.originalFilename,
    mimeType: row.document.mimeType,
    fileSizeBytes: row.document.fileSizeBytes,
    uploadedBy: row.document.uploadedBy,
    uploadedByName: row.uploadedByName,
    createdAt: row.document.createdAt.toISOString(),
  };
}

export async function listLeadDocuments(leadId: string): Promise<CrmLeadDocument[]> {
  const rows = await db
    .select({
      document: crmLeadDocuments,
      uploadedByName: people.name,
      uploadedByTradeName: people.tradeName,
      uploadedByLegalName: people.legalName,
    })
    .from(crmLeadDocuments)
    .leftJoin(users, eq(users.id, crmLeadDocuments.uploadedBy))
    .leftJoin(people, eq(people.id, users.personId))
    .where(eq(crmLeadDocuments.leadId, leadId))
    .orderBy(desc(crmLeadDocuments.createdAt));

  return rows.map((row) =>
    toDocument({
      document: row.document,
      uploadedByName:
        row.uploadedByName?.trim() ||
        row.uploadedByTradeName?.trim() ||
        row.uploadedByLegalName?.trim() ||
        null,
    }),
  );
}

export async function saveLeadDocument(input: {
  leadId: string;
  kind: CrmDocumentKind;
  amountCents: number | null;
  notes: string | null;
  originalFilename: string;
  mimeType: string;
  buffer: Buffer;
  uploadedBy: string;
}): Promise<CrmLeadDocument> {
  if (input.kind === 'BUDGET' && (!input.amountCents || input.amountCents <= 0)) {
    throw new HttpError(
      400,
      'BUDGET_AMOUNT_REQUIRED',
      'Informe o valor do contrato para o orçamento.',
    );
  }

  validatePdfFile({
    buffer: input.buffer,
    filename: input.originalFilename,
    mimeType: input.mimeType,
  });

  const relativePath = `crm/leads/${input.leadId}/${kindDirectory(input.kind)}/${randomUUID()}.pdf`;
  const absolutePath = safeStoragePath(relativePath);

  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, input.buffer, { flag: 'wx' });

  try {
    const created = await db.transaction(async (tx) => {
      const [lastVersion] = await tx
        .select({ versionNumber: crmLeadDocuments.versionNumber })
        .from(crmLeadDocuments)
        .where(
          and(
            eq(crmLeadDocuments.leadId, input.leadId),
            eq(crmLeadDocuments.kind, input.kind),
          ),
        )
        .orderBy(desc(crmLeadDocuments.versionNumber))
        .limit(1);

      const [inserted] = await tx
        .insert(crmLeadDocuments)
        .values({
          leadId: input.leadId,
          kind: input.kind,
          versionNumber: (lastVersion?.versionNumber ?? 0) + 1,
          amountCents: input.kind === 'BUDGET' ? input.amountCents : null,
          notes: input.notes,
          originalFilename: input.originalFilename,
          storagePath: relativePath,
          mimeType: input.mimeType,
          fileSizeBytes: input.buffer.length,
          uploadedBy: input.uploadedBy,
        })
        .returning();

      if (!inserted) {
        throw new Error('Unable to create CRM document');
      }

      await tx.insert(crmLeadActivities).values({
        leadId: input.leadId,
        activityType: 'NOTE',
        title:
          input.kind === 'BUDGET'
            ? `Orçamento Versão ${String(inserted.versionNumber).padStart(2, '0')} anexado`
            : `Projeto Versão ${String(inserted.versionNumber).padStart(2, '0')} anexado`,
        description: input.notes,
        dueAt: null,
        createdBy: input.uploadedBy,
      });

      return inserted;
    });

    return toDocument({ document: created, uploadedByName: null });
  } catch (error) {
    await unlink(absolutePath).catch(() => undefined);

    if (getPostgresErrorCode(error) === '23505') {
      throw new HttpError(
        409,
        'CRM_DOCUMENT_VERSION_CONFLICT',
        'Não foi possível gerar a próxima versão do documento. Tente novamente.',
      );
    }

    throw error;
  }
}

export async function approveLeadDocument(
  leadId: string,
  documentId: string,
  actorUserId: string,
): Promise<CrmLeadDocument> {
  let approvedDocument: typeof crmLeadDocuments.$inferSelect | null = null;

  await db.transaction(async (tx) => {
    const [document] = await tx
      .select()
      .from(crmLeadDocuments)
      .where(
        and(
          eq(crmLeadDocuments.id, documentId),
          eq(crmLeadDocuments.leadId, leadId),
        ),
      )
      .limit(1);

    if (!document) {
      throw new HttpError(404, 'CRM_DOCUMENT_NOT_FOUND', 'Documento não encontrado.');
    }

    approvedDocument = document;

    await tx
      .update(crmLeadDocuments)
      .set({ isApproved: false })
      .where(
        and(
          eq(crmLeadDocuments.leadId, leadId),
          eq(crmLeadDocuments.kind, document.kind),
          ne(crmLeadDocuments.id, documentId),
          eq(crmLeadDocuments.isApproved, true),
        ),
      );

    await tx
      .update(crmLeadDocuments)
      .set({ isApproved: true })
      .where(eq(crmLeadDocuments.id, documentId));

    if (document.kind === 'BUDGET') {
      await tx
        .update(crmLeads)
        .set({
          estimatedValueCents: document.amountCents,
          updatedAt: new Date(),
        })
        .where(eq(crmLeads.id, leadId));
    }

    await tx.insert(crmLeadActivities).values({
      leadId,
      activityType: 'NOTE',
      title:
        document.kind === 'BUDGET'
          ? `Orçamento Versão ${String(document.versionNumber).padStart(2, '0')} aprovado`
          : `Projeto Versão ${String(document.versionNumber).padStart(2, '0')} aprovado`,
      description:
        document.kind === 'BUDGET' && document.amountCents !== null
          ? `Valor aprovado: ${(document.amountCents / 100).toLocaleString('pt-BR', {
              style: 'currency',
              currency: 'BRL',
            })}`
          : null,
      dueAt: null,
      createdBy: actorUserId,
    });
  });

  if (!approvedDocument) {
    throw new Error('Approved document could not be loaded');
  }

  return toDocument({ document: approvedDocument, uploadedByName: null });
}

export async function deleteLeadDocument(
  leadId: string,
  documentId: string,
  actorUserId: string,
): Promise<void> {
  const [document] = await db
    .select()
    .from(crmLeadDocuments)
    .where(
      and(
        eq(crmLeadDocuments.id, documentId),
        eq(crmLeadDocuments.leadId, leadId),
      ),
    )
    .limit(1);

  if (!document) {
    throw new HttpError(404, 'CRM_DOCUMENT_NOT_FOUND', 'Documento não encontrado.');
  }

  await db.transaction(async (tx) => {
    await tx.delete(crmLeadDocuments).where(eq(crmLeadDocuments.id, documentId));

    if (document.kind === 'BUDGET') {
      const [remainingApproved] = await tx
        .select({ amountCents: crmLeadDocuments.amountCents })
        .from(crmLeadDocuments)
        .where(
          and(
            eq(crmLeadDocuments.leadId, leadId),
            eq(crmLeadDocuments.kind, 'BUDGET'),
            eq(crmLeadDocuments.isApproved, true),
          ),
        )
        .limit(1);

      await tx
        .update(crmLeads)
        .set({
          estimatedValueCents: remainingApproved?.amountCents ?? null,
          updatedAt: new Date(),
        })
        .where(eq(crmLeads.id, leadId));
    }

    await tx.insert(crmLeadActivities).values({
      leadId,
      activityType: 'NOTE',
      title:
        document.kind === 'BUDGET'
          ? `Orçamento Versão ${String(document.versionNumber).padStart(2, '0')} excluído`
          : `Projeto Versão ${String(document.versionNumber).padStart(2, '0')} excluído`,
      description: null,
      dueAt: null,
      createdBy: actorUserId,
    });
  });

  await unlink(safeStoragePath(document.storagePath)).catch(() => undefined);
}

export async function getLeadDocumentFile(
  leadId: string,
  documentId: string,
): Promise<{
  document: CrmLeadDocument;
  absolutePath: string;
}> {
  const [row] = await db
    .select({
      document: crmLeadDocuments,
      uploadedByName: people.name,
      uploadedByTradeName: people.tradeName,
      uploadedByLegalName: people.legalName,
    })
    .from(crmLeadDocuments)
    .leftJoin(users, eq(users.id, crmLeadDocuments.uploadedBy))
    .leftJoin(people, eq(people.id, users.personId))
    .where(
      and(
        eq(crmLeadDocuments.id, documentId),
        eq(crmLeadDocuments.leadId, leadId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'CRM_DOCUMENT_NOT_FOUND', 'Documento não encontrado.');
  }

  return {
    document: toDocument({
      document: row.document,
      uploadedByName:
        row.uploadedByName?.trim() ||
        row.uploadedByTradeName?.trim() ||
        row.uploadedByLegalName?.trim() ||
        null,
    }),
    absolutePath: safeStoragePath(row.document.storagePath),
  };
}

export async function ensureLeadExists(leadId: string): Promise<void> {
  const [row] = await db
    .select({ id: crmLeads.id })
    .from(crmLeads)
    .where(eq(crmLeads.id, leadId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }
}
