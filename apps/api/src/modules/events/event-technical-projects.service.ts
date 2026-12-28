import { extname } from 'node:path';
import {
  TECHNICAL_PROJECT_MAX_FILE_SIZE_BYTES,
  type TechnicalProjectCurrentVersion,
  type TechnicalProjectListResponse,
  type TechnicalProjectVersion,
} from '@portalone/shared';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  eventTechnicalProjects,
  events,
  people,
  users,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { formatEventCode } from './event-lookup.service.js';

const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');

type VersionMetadataRow = {
  id: string;
  eventId: string;
  versionNumber: number;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string;
  createdAt: Date;
};

const versionMetadataColumns = {
  id: eventTechnicalProjects.id,
  eventId: eventTechnicalProjects.eventId,
  versionNumber: eventTechnicalProjects.versionNumber,
  originalFilename: eventTechnicalProjects.originalFilename,
  mimeType: eventTechnicalProjects.mimeType,
  sizeBytes: eventTechnicalProjects.sizeBytes,
  uploadedByName: eventTechnicalProjects.uploadedByName,
  createdAt: eventTechnicalProjects.createdAt,
};

function toVersion(row: VersionMetadataRow): TechnicalProjectVersion {
  return {
    id: row.id,
    eventId: row.eventId,
    versionNumber: row.versionNumber,
    originalFilename: row.originalFilename,
    mimeType: 'application/pdf',
    sizeBytes: row.sizeBytes,
    uploadedAt: row.createdAt.toISOString(),
    uploadedByName: row.uploadedByName,
  };
}

export function sanitizeTechnicalProjectFilename(filename: string): string {
  const base = filename.replace(/^.*[\\/]/, '').replace(/[\u0000-\u001f]/g, '');
  const trimmed = base.trim();
  return (trimmed || 'projeto-tecnico.pdf').slice(0, 255);
}

export function validateTechnicalProjectPdf(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}): void {
  const normalizedMime = input.mimeType.split(';')[0]?.trim().toLowerCase();
  if (normalizedMime !== 'application/pdf') {
    throw new HttpError(
      400,
      'INVALID_FILE_TYPE',
      'Envie apenas arquivos PDF (Content-Type application/pdf).',
    );
  }

  if (extname(input.filename.trim()).toLowerCase() !== '.pdf') {
    throw new HttpError(
      400,
      'INVALID_FILE_EXTENSION',
      'O arquivo deve ter extensão .pdf.',
    );
  }

  if (input.buffer.length === 0) {
    throw new HttpError(400, 'EMPTY_FILE', 'O arquivo enviado está vazio.');
  }

  if (input.buffer.length > TECHNICAL_PROJECT_MAX_FILE_SIZE_BYTES) {
    throw new HttpError(
      413,
      'FILE_TOO_LARGE',
      'O PDF do projeto técnico deve ter no máximo 25 MB.',
    );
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

export async function listEventTechnicalProjects(
  eventId: string,
): Promise<TechnicalProjectListResponse> {
  const [event] = await db
    .select({ id: events.id })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const rows = await db
    .select(versionMetadataColumns)
    .from(eventTechnicalProjects)
    .where(eq(eventTechnicalProjects.eventId, eventId))
    .orderBy(desc(eventTechnicalProjects.versionNumber));

  const versions = rows.map((row) =>
    toVersion(row as VersionMetadataRow),
  );
  return {
    currentVersion: versions[0] ?? null,
    previousVersions: versions.slice(1),
    totalVersions: versions.length,
  };
}

export async function uploadEventTechnicalProject(input: {
  eventId: string;
  buffer: Buffer;
  filename: string;
  mimeType: string;
  uploadedByUserId: string;
}): Promise<{
  version: TechnicalProjectVersion;
  list: TechnicalProjectListResponse;
}> {
  const originalFilename = sanitizeTechnicalProjectFilename(input.filename);
  validateTechnicalProjectPdf({
    buffer: input.buffer,
    filename: originalFilename,
    mimeType: input.mimeType,
  });

  const created = await db.transaction(async (tx) => {
    const [eventRow] = await tx
      .select({ id: events.id })
      .from(events)
      .where(eq(events.id, input.eventId))
      .limit(1)
      .for('update');
    if (!eventRow) {
      throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
    }

    const [uploader] = await tx
      .select({
        name: people.name,
        tradeName: people.tradeName,
        legalName: people.legalName,
      })
      .from(users)
      .innerJoin(people, eq(people.id, users.personId))
      .where(eq(users.id, input.uploadedByUserId))
      .limit(1);
    const uploadedByName =
      uploader?.name?.trim() ||
      uploader?.tradeName?.trim() ||
      uploader?.legalName?.trim() ||
      'Usuário';

    const [lastVersion] = await tx
      .select({ versionNumber: eventTechnicalProjects.versionNumber })
      .from(eventTechnicalProjects)
      .where(eq(eventTechnicalProjects.eventId, input.eventId))
      .orderBy(desc(eventTechnicalProjects.versionNumber))
      .limit(1);
    const versionNumber = (lastVersion?.versionNumber ?? 0) + 1;

    const [inserted] = await tx
      .insert(eventTechnicalProjects)
      .values({
        eventId: input.eventId,
        versionNumber,
        originalFilename,
        mimeType: 'application/pdf',
        sizeBytes: input.buffer.length,
        fileData: input.buffer,
        uploadedByUserId: input.uploadedByUserId,
        uploadedByName,
      })
      .returning(versionMetadataColumns);

    if (!inserted) {
      throw new Error('Unable to insert technical project version');
    }
    return toVersion(inserted as VersionMetadataRow);
  });

  const list = await listEventTechnicalProjects(input.eventId);
  return { version: created, list };
}

export function buildTechnicalProjectDownloadFilename(
  eventCode: string,
  versionNumber: number,
): string {
  return `${eventCode}-projeto-tecnico-v${String(versionNumber).padStart(2, '0')}.pdf`;
}

export async function getEventTechnicalProjectFile(
  eventId: string,
  versionId?: string,
): Promise<{
  version: TechnicalProjectVersion;
  buffer: Buffer;
  eventCode: string;
}> {
  const [eventRow] = await db
    .select({ id: events.id, eventNumber: events.eventNumber })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  if (!eventRow) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const whereCondition = versionId
    ? and(
        eq(eventTechnicalProjects.eventId, eventId),
        eq(eventTechnicalProjects.id, versionId),
      )
    : eq(eventTechnicalProjects.eventId, eventId);

  const [row] = await db
    .select({
      ...versionMetadataColumns,
      fileData: eventTechnicalProjects.fileData,
    })
    .from(eventTechnicalProjects)
    .where(whereCondition)
    .orderBy(desc(eventTechnicalProjects.versionNumber))
    .limit(1);

  if (!row) {
    if (versionId) {
      throw new HttpError(
        404,
        'TECHNICAL_PROJECT_VERSION_NOT_FOUND',
        'Versão do projeto técnico não encontrada.',
      );
    }
    throw new HttpError(
      404,
      'TECHNICAL_PROJECT_NOT_FOUND',
      'Nenhum projeto técnico enviado para este evento.',
    );
  }

  return {
    version: toVersion(row as VersionMetadataRow),
    buffer: row.fileData,
    eventCode: formatEventCode(eventRow.eventNumber),
  };
}

export async function getCurrentTechnicalProjectSummaries(
  eventIds: string[],
): Promise<Map<string, TechnicalProjectCurrentVersion>> {
  const uniqueIds = [...new Set(eventIds)];
  const map = new Map<string, TechnicalProjectCurrentVersion>();
  if (uniqueIds.length === 0) return map;

  const rows = await db
    .select({
      id: eventTechnicalProjects.id,
      eventId: eventTechnicalProjects.eventId,
      versionNumber: eventTechnicalProjects.versionNumber,
      originalFilename: eventTechnicalProjects.originalFilename,
      uploadedByName: eventTechnicalProjects.uploadedByName,
      createdAt: eventTechnicalProjects.createdAt,
    })
    .from(eventTechnicalProjects)
    .where(inArray(eventTechnicalProjects.eventId, uniqueIds))
    .orderBy(
      asc(eventTechnicalProjects.eventId),
      desc(eventTechnicalProjects.versionNumber),
    );

  for (const row of rows) {
    if (map.has(row.eventId)) continue;
    map.set(row.eventId, {
      id: row.id,
      versionNumber: row.versionNumber,
      originalFilename: row.originalFilename,
      uploadedAt: row.createdAt.toISOString(),
      uploadedByName: row.uploadedByName,
    });
  }
  return map;
}
