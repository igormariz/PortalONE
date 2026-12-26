import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import {
  formatLeadCode,
  getPersonDisplayName,
  type ContractDetail,
  type ContractLeadSummary,
  type ContractLifecycleStatus,
  type ContractListQuery,
  type ContractListResponse,
  type ContractListItem,
  type ContractPhoto,
  type ContractSnapshotData,
  type ContractStatus,
  type ContractVersion,
  type ContractVersionCreateRequest,
  type ContractVersionSummary,
  type ContractVersionUpdateRequest,
  type ContractPhotoUpdateRequest,
  type ContractCreateRequest,
  type ContractPageSettings,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  contractAssets,
  contractNumberSequences,
  contractTemplates,
  contractVersionPhotos,
  contractVersions,
  contracts,
  crmLeadActivities,
  crmLeadEventLines,
  crmLeads,
  crmStages,
  events,
  people,
  users,
  venues,
  type ContractPageSettingsJson,
  type ContractSnapshotDataJson,
} from '../../db/schema/index.js';
import { env } from '../../env.js';
import { HttpError } from '../../lib/http-error.js';
import {
  codeExactOrderSql,
  leadCodeSearchSql,
} from '../../lib/code-search.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { getContractTemplate } from './contract-templates.service.js';
import { sanitizeContractHtml } from './contract-sanitizer.js';
import {
  buildContractSnapshot,
  buildContractVariableValues,
  renderContractTemplateHtml,
} from './contract-context.service.js';
import { renderContractVersionPdf } from './contract-pdf.service.js';
import { removeUnreferencedContractAsset } from './contract-assets.service.js';
import {
  evaluateAndAdvanceLeadStages,
  getLeadDetail,
} from '../crm/crm-leads.service.js';
import type { CrmActor } from '../crm/crm-access.service.js';
import {
  contractVisibilityCondition,
  getContractLeadAccess,
} from './contract-access.service.js';
import {
  contractLifecycleStatusSql,
  resolveContractLifecycleStatus,
} from './contract-lifecycle.js';
import { validatePdfFile } from '../crm/crm-documents.service.js';

export type ContractServiceActor = {
  userId: string;
  permissions: string[];
  canAdmin: boolean;
  canManage: boolean;
};


type ContractRow = typeof contracts.$inferSelect;
type VersionRow = typeof contractVersions.$inferSelect;
type ContractTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const YEAR_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

function currentContractYear(): number {
  const formatted = YEAR_FORMATTER.format(new Date());
  const parsed = Number(formatted);
  return Number.isFinite(parsed) ? parsed : new Date().getFullYear();
}

function toCrmActor(actor: ContractServiceActor): CrmActor {
  return { userId: actor.userId, permissions: actor.permissions };
}

async function assertCanManageContract(
  contract: ContractRow,
  actor: ContractServiceActor,
): Promise<boolean> {
  const access = await getContractLeadAccess(contract.leadId, toCrmActor(actor));

  if (!access.canView) {
    throw new HttpError(
      403,
      'CONTRACT_FORBIDDEN',
      'Você não possui acesso a este contrato.',
    );
  }

  const allowed = actor.canManage || access.canEdit;

  if (!allowed) {
    throw new HttpError(
      403,
      'CONTRACT_FORBIDDEN',
      'Você não possui acesso de edição ao contrato deste lead.',
    );
  }

  return allowed;
}

function safeSignedPdfPath(relativePath: string): string {
  const root = resolve(env.UPLOAD_DIR);
  const absolutePath = resolve(root, relativePath);

  if (absolutePath !== root && !absolutePath.startsWith(`${root}${sep}`)) {
    throw new HttpError(400, 'INVALID_STORAGE_PATH', 'Caminho do PDF assinado inválido.');
  }

  return absolutePath;
}


function assertContractMutable(contract: ContractRow): void {
  if (contract.status === 'ASSINADO' || contract.status === 'CANCELADO') {
    throw new HttpError(
      409,
      'CONTRACT_LOCKED',
      contract.status === 'ASSINADO'
        ? 'O contrato está assinado e bloqueado para edição.'
        : 'O contrato está cancelado e bloqueado para edição.',
    );
  }
}

function assertVersionDraft(contract: ContractRow, version: VersionRow): void {
  if (version.status === 'FINALIZED') {
    throw new HttpError(
      409,
      'CONTRACT_VERSION_FINALIZED',
      'Esta versão está finalizada e travada para edição.',
    );
  }

  assertContractMutable(contract);
}

async function loadContractRow(contractId: string): Promise<ContractRow> {
  const [row] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'CONTRACT_NOT_FOUND', 'Contrato não encontrado.');
  }

  return row;
}

async function loadVersionRow(
  contractId: string,
  versionId: string,
): Promise<VersionRow> {
  const [row] = await db
    .select()
    .from(contractVersions)
    .where(
      and(
        eq(contractVersions.id, versionId),
        eq(contractVersions.contractId, contractId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new HttpError(
      404,
      'CONTRACT_VERSION_NOT_FOUND',
      'Versão de contrato não encontrada.',
    );
  }

  return row;
}

async function getUserRefs(
  userIds: Array<string | null>,
): Promise<Map<string, { id: string; name: string }>> {
  const result = new Map<string, { id: string; name: string }>();
  const ids = [...new Set(userIds.filter((id): id is string => Boolean(id)))];

  if (ids.length === 0) return result;

  const rows = await db
    .select({
      id: users.id,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      isPf: people.isPf,
      isPj: people.isPj,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(inArray(users.id, ids));

  for (const row of rows) {
    result.set(row.id, { id: row.id, name: getPersonDisplayName(row) });
  }

  return result;
}

async function loadLeadSummary(leadId: string): Promise<ContractLeadSummary> {
  const [lead] = await db
    .select()
    .from(crmLeads)
    .where(eq(crmLeads.id, leadId))
    .limit(1);

  if (!lead) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }

  const [clientRow, ownerRow, venueRow, lineRows] = await Promise.all([
    lead.clientPersonId
      ? db
          .select({
            id: people.id,
            name: people.name,
            tradeName: people.tradeName,
            legalName: people.legalName,
            isPf: people.isPf,
            isPj: people.isPj,
          })
          .from(people)
          .where(eq(people.id, lead.clientPersonId))
          .limit(1)
      : Promise.resolve([]),
    lead.ownerUserId
      ? db
          .select({
            id: users.id,
            name: people.name,
            tradeName: people.tradeName,
            legalName: people.legalName,
            isPf: people.isPf,
            isPj: people.isPj,
          })
          .from(users)
          .innerJoin(people, eq(people.id, users.personId))
          .where(eq(users.id, lead.ownerUserId))
          .limit(1)
      : Promise.resolve([]),
    lead.venueId
      ? db
          .select({ name: venues.name })
          .from(venues)
          .where(eq(venues.id, lead.venueId))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({ eventLineId: crmLeadEventLines.eventLineId })
      .from(crmLeadEventLines)
      .where(eq(crmLeadEventLines.leadId, lead.id)),
  ]);

  const client = clientRow[0] ?? null;
  const owner = ownerRow[0] ?? null;

  if (!owner) {
    throw new HttpError(
      409,
      'CONTRACT_OWNER_MISSING',
      'Produtor responsável pelo lead não encontrado.',
    );
  }

  return {
    id: lead.id,
    leadNumber: lead.leadNumber,
    leadCode: formatLeadCode(lead.leadNumber),
    eventName: lead.eventName,
    partyType:
      lead.contractPartyType === 'PF' || lead.contractPartyType === 'PJ'
        ? lead.contractPartyType
        : null,
    clientName: client ? getPersonDisplayName(client) : null,
    owner: { id: owner.id, name: getPersonDisplayName(owner) },
    expectedEventAt: lead.expectedEventAt?.toISOString() ?? null,
    venueName: venueRow[0]?.name ?? null,
    eventLineIds: lineRows.map((line) => line.eventLineId),
    eventTypeId: lead.eventTypeId,
  };
}

async function loadPhotoCountMap(
  versionIds: string[],
): Promise<Map<string, number>> {
  const result = new Map<string, number>();

  if (versionIds.length === 0) return result;

  const rows = await db
    .select({
      versionId: contractVersionPhotos.versionId,
      value: count(),
    })
    .from(contractVersionPhotos)
    .where(inArray(contractVersionPhotos.versionId, versionIds))
    .groupBy(contractVersionPhotos.versionId);

  for (const row of rows) {
    result.set(row.versionId, Number(row.value));
  }

  return result;
}

function toVersionSummary(input: {
  version: VersionRow & { sourceTemplateName: string | null };
  contract: ContractRow;
  actor: ContractServiceActor;
  photoCount: number;
  sourceVersionNumber: number | null;
  userRefs: Map<string, { id: string; name: string }>;
}): ContractVersionSummary {
  const canEdit =
    input.actor.canManage &&
    input.version.status === 'DRAFT' &&
    input.contract.status !== 'ASSINADO' &&
    input.contract.status !== 'CANCELADO';
  const getUser = (id: string | null) =>
    id ? (input.userRefs.get(id) ?? null) : null;

  return {
    id: input.version.id,
    contractId: input.version.contractId,
    versionNumber: input.version.versionNumber,
    status: input.version.status as ContractVersionSummary['status'],
    isCurrent: input.version.isCurrent,
    sourceTemplateId: input.version.sourceTemplateId,
    sourceTemplateName: input.version.sourceTemplateName,
    sourceVersionId: input.version.sourceVersionId,
    sourceVersionNumber: input.sourceVersionNumber,
    totalValueCents: input.version.totalValueCents,
    appendTechnicalAnnex: input.version.appendTechnicalAnnex,
    versionNotes: input.version.versionNotes,
    photoCount: input.photoCount,
    createdBy: getUser(input.version.createdBy),
    updatedBy: getUser(input.version.updatedBy),
    finalizedBy: getUser(input.version.finalizedBy),
    finalizedAt: input.version.finalizedAt?.toISOString() ?? null,
    createdAt: input.version.createdAt.toISOString(),
    updatedAt: input.version.updatedAt.toISOString(),
    canEdit,
    canFinalize: canEdit,
  };
}

async function loadVersionSummaries(
  contract: ContractRow,
  actor: ContractServiceActor,
): Promise<ContractVersionSummary[]> {
  const rows = await db
    .select({
      version: contractVersions,
      sourceTemplateName: contractTemplates.name,
    })
    .from(contractVersions)
    .leftJoin(
      contractTemplates,
      eq(contractTemplates.id, contractVersions.sourceTemplateId),
    )
    .where(eq(contractVersions.contractId, contract.id))
    .orderBy(desc(contractVersions.versionNumber));

  const [photoCounts, userRefs] = await Promise.all([
    loadPhotoCountMap(rows.map((row) => row.version.id)),
    getUserRefs(
      rows.flatMap((row) => [
        row.version.createdBy,
        row.version.updatedBy,
        row.version.finalizedBy,
      ]),
    ),
  ]);

  const versionNumberById = new Map(
    rows.map((row) => [row.version.id, row.version.versionNumber]),
  );

  return rows.map((row) =>
    toVersionSummary({
      version: {
        ...row.version,
        sourceTemplateName: row.sourceTemplateName,
      },
      contract,
      actor,
      photoCount: photoCounts.get(row.version.id) ?? 0,
      sourceVersionNumber: row.version.sourceVersionId
        ? (versionNumberById.get(row.version.sourceVersionId) ?? null)
        : null,
      userRefs,
    }),
  );
}

async function loadVersionPhotos(versionId: string): Promise<ContractPhoto[]> {
  const rows = await db
    .select({
      photo: contractVersionPhotos,
      originalFilename: contractAssets.originalFilename,
      mimeType: contractAssets.mimeType,
      widthPx: contractAssets.widthPx,
      heightPx: contractAssets.heightPx,
    })
    .from(contractVersionPhotos)
    .innerJoin(
      contractAssets,
      eq(contractAssets.id, contractVersionPhotos.assetId),
    )
    .where(eq(contractVersionPhotos.versionId, versionId))
    .orderBy(asc(contractVersionPhotos.sortOrder), asc(contractVersionPhotos.createdAt));

  return rows.map((row) => ({
    id: row.photo.id,
    versionId: row.photo.versionId,
    assetId: row.photo.assetId,
    caption: row.photo.caption,
    sortOrder: row.photo.sortOrder,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    widthPx: row.widthPx,
    heightPx: row.heightPx,
    createdAt: row.photo.createdAt.toISOString(),
  }));
}

function pickSelectedVersion(
  contract: ContractRow,
  summaries: ContractVersionSummary[],
  requestedVersionId?: string,
): ContractVersionSummary {
  if (requestedVersionId) {
    const requested = summaries.find((version) => version.id === requestedVersionId);
    if (!requested) {
      throw new HttpError(
        404,
        'CONTRACT_VERSION_NOT_FOUND',
        'Versão de contrato não encontrada.',
      );
    }
    return requested;
  }

  const draft = summaries.find((version) => version.status === 'DRAFT');
  if (draft) return draft;

  const current = contract.currentVersionId
    ? summaries.find((version) => version.id === contract.currentVersionId)
    : summaries.find((version) => version.isCurrent);
  if (current) return current;

  const latest = summaries[0];
  if (!latest) {
    throw new HttpError(
      409,
      'CONTRACT_WITHOUT_VERSION',
      'Contrato sem versão registrada.',
    );
  }

  return latest;
}

export async function getContractDetail(
  contractId: string,
  actor: ContractServiceActor,
  requestedVersionId?: string,
): Promise<ContractDetail> {
  const contract = await loadContractRow(contractId);
  const leadAccess = await getContractLeadAccess(contract.leadId, toCrmActor(actor));

  if (!leadAccess.canView) {
    throw new HttpError(
      403,
      'CONTRACT_FORBIDDEN',
      'Você não possui acesso a este contrato.',
    );
  }

  const effectiveActor: ContractServiceActor = {
    ...actor,
    canManage: actor.canManage || leadAccess.canEdit,
  };

  const [lead, versions, eventRow] = await Promise.all([
    loadLeadSummary(contract.leadId),
    loadVersionSummaries(contract, effectiveActor),
    db
      .select({
        status: events.status,
        eventEndAt: events.eventEndAt,
      })
      .from(events)
      .where(eq(events.leadId, contract.leadId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
  ]);
  const selectedSummary = pickSelectedVersion(contract, versions, requestedVersionId);
  const [selectedRow, photos] = await Promise.all([
    loadVersionRow(contract.id, selectedSummary.id),
    loadVersionPhotos(selectedSummary.id),
  ]);
  const hasOpenDraft = versions.some((version) => version.status === 'DRAFT');
  const currentVersionId = contract.currentVersionId;
  const canManage = effectiveActor.canManage;
  const signedOrCanceled =
    contract.status === 'ASSINADO' || contract.status === 'CANCELADO';
  const hasSignedPdf = Boolean(contract.signedPdfStoragePath);
  const lifecycleStatus: ContractLifecycleStatus = resolveContractLifecycleStatus({
    status: contract.status as ContractStatus,
    eventStatus: eventRow?.status ?? null,
    eventEndAt: eventRow?.eventEndAt ?? null,
    expectedEventAt: lead.expectedEventAt ? new Date(lead.expectedEventAt) : null,
  });
  const canSubmitForApproval =
    canManage &&
    contract.status === 'RASCUNHO' &&
    Boolean(currentVersionId) &&
    !hasOpenDraft &&
    !hasSignedPdf;
  const canApproveForSignature =
    canManage &&
    contract.status === 'AGUARDANDO_APROVACAO' &&
    Boolean(currentVersionId) &&
    !hasOpenDraft &&
    !contract.approvedForSignatureAt &&
    !hasSignedPdf;
  const canUploadSignedPdf =
    canManage &&
    contract.status === 'APROVADO_AGUARDANDO_ASSINATURA' &&
    Boolean(currentVersionId) &&
    Boolean(contract.approvedForSignatureAt) &&
    !hasOpenDraft &&
    !hasSignedPdf;

  const selectedVersion: ContractVersion = {
    ...selectedSummary,
    bodyHtml: selectedRow.bodyHtml,
    headerHtml: selectedRow.headerHtml,
    footerHtml: selectedRow.footerHtml,
    pageSettings: selectedRow.pageSettings as ContractPageSettings,
    technicalSpecs: selectedRow.technicalSpecs,
    snapshotData: selectedRow.snapshotData as ContractSnapshotData,
    photos,
  };

  const createdByRefs = await getUserRefs([
    contract.createdBy,
    contract.approvedForSignatureBy,
    contract.signedBy,
  ]);

  return {
    id: contract.id,
    contractNumber: contract.contractNumber,
    leadId: contract.leadId,
    partyType: contract.partyType as 'PF' | 'PJ',
    status: contract.status as ContractStatus,
    lifecycleStatus,
    title: contract.title,
    currentVersionId: contract.currentVersionId,
    signedVersionId: contract.signedVersionId,
    signedAt: contract.signedAt?.toISOString() ?? null,
    approvedForSignatureAt: contract.approvedForSignatureAt?.toISOString() ?? null,
    approvedForSignatureBy: contract.approvedForSignatureBy
      ? (createdByRefs.get(contract.approvedForSignatureBy) ?? null)
      : null,
    signedBy: contract.signedBy
      ? (createdByRefs.get(contract.signedBy) ?? null)
      : null,
    hasSignedPdf,
    signedPdfOriginalFilename: contract.signedPdfOriginalFilename,
    signedPdfSizeBytes: contract.signedPdfSizeBytes,
    canceledAt: contract.canceledAt?.toISOString() ?? null,
    createdBy: contract.createdBy
      ? (createdByRefs.get(contract.createdBy) ?? null)
      : null,
    createdAt: contract.createdAt.toISOString(),
    updatedAt: contract.updatedAt.toISOString(),
    canManage,
    canSign:
      canManage &&
      contract.status === 'APROVADO_AGUARDANDO_ASSINATURA' &&
      Boolean(currentVersionId) &&
      !hasOpenDraft &&
      !hasSignedPdf,
    canSubmitForApproval,
    canApproveForSignature,
    canUploadSignedPdf,
    canCancel: canManage && contract.status !== 'CANCELADO',
    canCreateVersion:
      canManage &&
      !hasOpenDraft &&
      !signedOrCanceled &&
      versions.some((version) => version.status === 'FINALIZED'),
    lead,
    versions,
    selectedVersion,
  };
}

export async function listContracts(
  query: ContractListQuery,
  actor: ContractServiceActor,
): Promise<ContractListResponse> {
  const client = alias(people, 'contract_client');
  const ownerUser = alias(users, 'contract_owner_user');
  const ownerPerson = alias(people, 'contract_owner_person');

  const conditions: SQL[] = [];
  const crmActor = toCrmActor(actor);
  const visibility = contractVisibilityCondition(crmActor);

  if (visibility) {
    conditions.push(visibility);
  }

  const lifecycleStatusSql = contractLifecycleStatusSql();

  if (query.status) {
    conditions.push(sql`${lifecycleStatusSql} = ${query.status}`);
  }

  if (query.personType) {
    conditions.push(eq(contracts.partyType, query.personType));
  }

  if (query.producerId) {
    conditions.push(eq(crmLeads.ownerUserId, query.producerId));
  }

  if (query.q) {
    const pattern = `%${query.q}%`;
    const search = or(
      ilike(contracts.contractNumber, pattern),
      ilike(crmLeads.leadCode, pattern),
      leadCodeSearchSql(query.q, crmLeads.leadCode),
      ilike(crmLeads.eventName, pattern),
      ilike(client.name, pattern),
      ilike(client.tradeName, pattern),
      ilike(client.legalName, pattern),
    );
    if (search) conditions.push(search);
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const offset = (query.page - 1) * query.pageSize;

  const [rows, totalRows] = await Promise.all([
    db
      .select({
        contract: contracts,
        lifecycleStatus: lifecycleStatusSql,
        leadId: crmLeads.id,
        leadNumber: crmLeads.leadNumber,
        eventName: crmLeads.eventName,
        clientName: client.name,
        clientTradeName: client.tradeName,
        clientLegalName: client.legalName,
        clientIsPf: client.isPf,
        clientIsPj: client.isPj,
        ownerUserId: ownerUser.id,
        ownerName: ownerPerson.name,
        ownerTradeName: ownerPerson.tradeName,
        ownerLegalName: ownerPerson.legalName,
        ownerIsPf: ownerPerson.isPf,
        ownerIsPj: ownerPerson.isPj,
      })
      .from(contracts)
      .innerJoin(crmLeads, eq(crmLeads.id, contracts.leadId))
      .leftJoin(events, eq(events.leadId, contracts.leadId))
      .leftJoin(client, eq(client.id, crmLeads.clientPersonId))
      .innerJoin(ownerUser, eq(ownerUser.id, crmLeads.ownerUserId))
      .innerJoin(ownerPerson, eq(ownerPerson.id, ownerUser.personId))
      .where(where)
      .orderBy(
        codeExactOrderSql(query.q, crmLeads.leadCode, 'lead'),
        desc(contracts.updatedAt),
      )
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ value: count() })
      .from(contracts)
      .innerJoin(crmLeads, eq(crmLeads.id, contracts.leadId))
      .leftJoin(events, eq(events.leadId, contracts.leadId))
      .leftJoin(client, eq(client.id, crmLeads.clientPersonId))
      .where(where),
  ]);

  const contractIds = rows.map((row) => row.contract.id);
  const versionRows =
    contractIds.length > 0
      ? await db
          .select({
            id: contractVersions.id,
            contractId: contractVersions.contractId,
            versionNumber: contractVersions.versionNumber,
            status: contractVersions.status,
            isCurrent: contractVersions.isCurrent,
            totalValueCents: contractVersions.totalValueCents,
          })
          .from(contractVersions)
          .where(inArray(contractVersions.contractId, contractIds))
          .orderBy(asc(contractVersions.versionNumber))
      : [];

  const versionsByContract = new Map<
    string,
    Array<{
      id: string;
      versionNumber: number;
      status: string;
      isCurrent: boolean;
      totalValueCents: number;
    }>
  >();

  for (const version of versionRows) {
    const list = versionsByContract.get(version.contractId) ?? [];
    list.push(version);
    versionsByContract.set(version.contractId, list);
  }

  const contractsResult: ContractListItem[] = rows.map((row) => {
    const versions = versionsByContract.get(row.contract.id) ?? [];
    const current = row.contract.currentVersionId
      ? (versions.find((version) => version.id === row.contract.currentVersionId) ??
        null)
      : (versions.find((version) => version.isCurrent) ?? null);
    const latest = versions[versions.length - 1] ?? null;
    const clientName = row.clientIsPf || row.clientIsPj
      ? (() => {
          if (!row.clientName && !row.clientTradeName && !row.clientLegalName) {
            return null;
          }
          return getPersonDisplayName({
            isPf: row.clientIsPf ?? false,
            isPj: row.clientIsPj ?? false,
            name: row.clientName,
            tradeName: row.clientTradeName,
            legalName: row.clientLegalName,
          });
        })()
      : null;
    const ownerName = getPersonDisplayName({
      isPf: row.ownerIsPf,
      isPj: row.ownerIsPj,
      name: row.ownerName,
      tradeName: row.ownerTradeName,
      legalName: row.ownerLegalName,
    });

    return {
      id: row.contract.id,
      contractNumber: row.contract.contractNumber,
      title: row.contract.title,
      status: row.contract.status as ContractStatus,
      lifecycleStatus: row.lifecycleStatus as ContractLifecycleStatus,
      partyType: row.contract.partyType as 'PF' | 'PJ',
      leadId: row.leadId,
      leadNumber: row.leadNumber,
      leadCode: formatLeadCode(row.leadNumber),
      eventName: row.eventName,
      clientName,
      owner: { id: row.ownerUserId, name: ownerName },
      valueCents: current?.totalValueCents ?? latest?.totalValueCents ?? 0,
      currentVersionId: current?.id ?? null,
      currentVersionNumber: current?.versionNumber ?? null,
      latestVersionId: latest?.id ?? null,
      latestVersionNumber: latest?.versionNumber ?? null,
      hasOpenDraft: versions.some((version) => version.status === 'DRAFT'),
      totalVersions: versions.length,
      updatedAt: row.contract.updatedAt.toISOString(),
    };
  });

  return {
    contracts: contractsResult,
    total: Number(totalRows[0]?.value ?? 0),
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function allocateContractNumber(): Promise<{
  contractNumber: string;
  year: number;
  sequence: number;
}> {
  const year = currentContractYear();
  const [row] = await db
    .insert(contractNumberSequences)
    .values({ year, lastNumber: 1 })
    .onConflictDoUpdate({
      target: contractNumberSequences.year,
      set: {
        lastNumber: sql`${contractNumberSequences.lastNumber} + 1`,
      },
    })
    .returning({ lastNumber: contractNumberSequences.lastNumber });

  const sequence = row?.lastNumber ?? 1;

  return {
    contractNumber: `ONE-${year}-${String(sequence).padStart(4, '0')}`,
    year,
    sequence,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return getPostgresErrorCode(error) === '23505';
}

async function insertLeadNote(
  tx: ContractTx,
  input: {
    leadId: string;
    title: string;
    description: string | null;
    actorUserId: string;
  },
): Promise<void> {
  await tx.insert(crmLeadActivities).values({
    leadId: input.leadId,
    activityType: 'NOTE',
    title: input.title,
    description: input.description,
    dueAt: null,
    createdBy: input.actorUserId,
  });
}

async function insertVersionRow(
  tx: ContractTx,
  input: {
    contractId: string;
    versionNumber: number;
    totalValueCents: number;
    bodyHtml: string;
    headerHtml: string;
    footerHtml: string;
    pageSettings: ContractPageSettings;
    technicalSpecs: string;
    appendTechnicalAnnex: boolean;
    versionNotes: string | null;
    snapshotData: ContractSnapshotDataJson;
    sourceTemplateId: string | null;
    sourceVersionId: string | null;
    actorUserId: string;
  },
): Promise<string> {
  const [created] = await tx
    .insert(contractVersions)
    .values({
      contractId: input.contractId,
      versionNumber: input.versionNumber,
      status: 'DRAFT',
      isCurrent: false,
      sourceTemplateId: input.sourceTemplateId,
      sourceVersionId: input.sourceVersionId,
      totalValueCents: input.totalValueCents,
      bodyHtml: input.bodyHtml,
      headerHtml: input.headerHtml,
      footerHtml: input.footerHtml,
      pageSettings: input.pageSettings as ContractPageSettingsJson,
      technicalSpecs: input.technicalSpecs,
      appendTechnicalAnnex: input.appendTechnicalAnnex,
      versionNotes: input.versionNotes,
      snapshotData: input.snapshotData,
      createdBy: input.actorUserId,
      updatedBy: input.actorUserId,
      updatedAt: new Date(),
    })
    .returning({ id: contractVersions.id });

  if (!created) {
    throw new Error('Unable to create contract version');
  }

  return created.id;
}

function resolveApprovedValue(
  lead: Awaited<ReturnType<typeof getLeadDetail>>,
): number {
  const approvedBudget = lead.documents.budgets.find(
    (document) => document.isApproved && document.amountCents !== null,
  );

  return (
    approvedBudget?.amountCents ??
    lead.documents.budgets.find((document) => document.amountCents !== null)
      ?.amountCents ??
    lead.estimatedValueCents ??
    0
  );
}

export async function createContract(
  input: ContractCreateRequest,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const crmActor = toCrmActor(actor);
  const leadAccess = await getContractLeadAccess(input.leadId, crmActor);

  if (!leadAccess.canView) {
    throw new HttpError(
      403,
      'CONTRACT_FORBIDDEN',
      'Você não possui acesso a este contrato.',
    );
  }

  if (!actor.canManage && !leadAccess.canEdit) {
    throw new HttpError(
      403,
      'CONTRACT_FORBIDDEN',
      'Você não possui acesso de edição ao lead deste contrato.',
    );
  }

  const lead = await getLeadDetail(input.leadId, crmActor);

  if (lead.stage.stageKind !== 'WON') {
    throw new HttpError(
      409,
      'CONTRACT_LEAD_NOT_WON',
      'O lead precisa ser concluído e enviado para Ganho no CRM antes da emissão do contrato pelo Adm/Financeiro.',
    );
  }

  if (!lead.contractReadiness.isReady) {
    const pending = lead.contractReadiness.items
      .filter((item) => !item.satisfied)
      .map((item) => item.label)
      .join('; ');
    throw new HttpError(
      409,
      'CONTRACT_LEAD_NOT_READY',
      pending
        ? `O lead possui pendências para contrato: ${pending}.`
        : 'O lead ainda não está apto para gerar contrato.',
    );
  }

  const partyType = lead.contractReadiness.partyType;
  if (partyType !== 'PF' && partyType !== 'PJ') {
    throw new HttpError(
      409,
      'CONTRACT_PARTY_TYPE_REQUIRED',
      'Defina se o contrato será emitido como PF ou PJ.',
    );
  }

  const [existing] = await db
    .select({ id: contracts.id })
    .from(contracts)
    .where(
      and(eq(contracts.leadId, input.leadId), ne(contracts.status, 'CANCELADO')),
    )
    .limit(1);

  if (existing) {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_EXISTS',
      'Este lead já possui um contrato ativo. Abra o contrato existente para editar ou criar uma nova versão.',
    );
  }

  const template = await getContractTemplate(input.templateId, {
    userId: actor.userId,
    canAdmin: actor.canAdmin,
  });

  if (!template.isActive) {
    throw new HttpError(
      409,
      'CONTRACT_TEMPLATE_INACTIVE',
      'O modelo selecionado está inativo.',
    );
  }

  if (template.partyType !== partyType) {
    throw new HttpError(
      400,
      'CONTRACT_TEMPLATE_PARTY_TYPE_MISMATCH',
      `O modelo selecionado é ${template.partyType}, mas o contrato deste lead é ${partyType}. Escolha um modelo compatível.`,
    );
  }

  const totalValueCents = resolveApprovedValue(lead);
  const allocated = await allocateContractNumber();
  const snapshot = await buildContractSnapshot({
    leadId: lead.id,
    contractNumber: allocated.contractNumber,
    versionNumber: 1,
    partyType,
  });
  const values = buildContractVariableValues({
    snapshot,
    totalValueCents,
    technicalSpecs: '',
    contractNumber: allocated.contractNumber,
    versionNumber: 1,
  });
  const rendered = renderContractTemplateHtml({
    template,
    values,
    preserveFichaPlaceholder: true,
  });

  try {
    const contractId = await db.transaction(async (tx) => {
      const [createdContract] = await tx
        .insert(contracts)
        .values({
          contractNumber: allocated.contractNumber,
          leadId: lead.id,
          partyType,
          status: 'RASCUNHO',
          title: lead.eventName,
          createdBy: actor.userId,
          updatedAt: new Date(),
        })
        .returning({ id: contracts.id });

      if (!createdContract) {
        throw new Error('Unable to create contract');
      }

      await insertVersionRow(tx, {
        contractId: createdContract.id,
        versionNumber: 1,
        totalValueCents,
        bodyHtml: rendered.bodyHtml,
        headerHtml: rendered.headerHtml,
        footerHtml: rendered.footerHtml,
        pageSettings: template.pageSettings,
        technicalSpecs: '',
        appendTechnicalAnnex: true,
        versionNotes: null,
        snapshotData: snapshot,
        sourceTemplateId: template.id,
        sourceVersionId: null,
        actorUserId: actor.userId,
      });

      await insertLeadNote(tx, {
        leadId: lead.id,
        title: `Contrato ${allocated.contractNumber} criado`,
        description: `Versão 01 em rascunho criada a partir do modelo "${template.name}".`,
        actorUserId: actor.userId,
      });

      return createdContract.id;
    });

    await evaluateAndAdvanceLeadStages(lead.id, actor.userId);

    return getContractDetail(contractId, actor);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        'CONTRACT_ALREADY_EXISTS',
        'Este lead já possui um contrato ativo. Recarregue a página para continuar.',
      );
    }
    throw error;
  }
}

export async function createContractVersion(
  contractId: string,
  input: ContractVersionCreateRequest,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const contract = await loadContractRow(contractId);
  await assertCanManageContract(contract, actor);
  assertContractMutable(contract);

  const [openDraft] = await db
    .select({ id: contractVersions.id })
    .from(contractVersions)
    .where(
      and(
        eq(contractVersions.contractId, contractId),
        eq(contractVersions.status, 'DRAFT'),
      ),
    )
    .limit(1);

  if (openDraft) {
    throw new HttpError(
      409,
      'CONTRACT_DRAFT_OPEN',
      'Já existe uma versão em rascunho. Finalize-a antes de criar outra versão.',
    );
  }

  const [currentVersion] = contract.currentVersionId
    ? await db
        .select()
        .from(contractVersions)
        .where(eq(contractVersions.id, contract.currentVersionId))
        .limit(1)
    : [];

  if (!currentVersion) {
    throw new HttpError(
      409,
      'CONTRACT_CURRENT_VERSION_REQUIRED',
      'Finalize a versão atual antes de criar uma nova versão.',
    );
  }

  const [latestRow] = await db
    .select({ versionNumber: contractVersions.versionNumber })
    .from(contractVersions)
    .where(eq(contractVersions.contractId, contractId))
    .orderBy(desc(contractVersions.versionNumber))
    .limit(1);

  const nextVersionNumber = (latestRow?.versionNumber ?? 0) + 1;

  let sourceTemplateId: string | null = null;
  let sourceVersionId: string | null = null;
  let bodyHtml: string;
  let headerHtml: string;
  let footerHtml: string;
  let pageSettings: ContractPageSettings;
  let technicalSpecs: string;
  let appendTechnicalAnnex: boolean;
  let totalValueCents: number;
  let snapshot: ContractSnapshotDataJson;

  if (input.mode === 'CLONE_CURRENT') {
    const latestSnapshot = await buildContractSnapshot({
      leadId: contract.leadId,
      contractNumber: contract.contractNumber,
      versionNumber: nextVersionNumber,
      partyType: contract.partyType as 'PF' | 'PJ',
    });
    totalValueCents =
      latestSnapshot.approvedBudget?.amountCents ??
      currentVersion.totalValueCents;
    snapshot = {
      ...latestSnapshot,
      approvedBudget: latestSnapshot.approvedBudget ?? null,
    };
    sourceTemplateId = currentVersion.sourceTemplateId;
    sourceVersionId = currentVersion.id;
    bodyHtml = currentVersion.bodyHtml;
    headerHtml = currentVersion.headerHtml;
    footerHtml = currentVersion.footerHtml;
    pageSettings = currentVersion.pageSettings as ContractPageSettings;
    technicalSpecs = currentVersion.technicalSpecs;
    appendTechnicalAnnex = currentVersion.appendTechnicalAnnex;
  } else {
    if (!input.templateId) {
      throw new HttpError(
        400,
        'CONTRACT_TEMPLATE_REQUIRED',
        'Escolha o modelo de contrato.',
      );
    }

    const template = await getContractTemplate(input.templateId, {
      userId: actor.userId,
      canAdmin: actor.canAdmin,
    });

    if (!template.isActive) {
      throw new HttpError(
        409,
        'CONTRACT_TEMPLATE_INACTIVE',
        'O modelo selecionado está inativo.',
      );
    }

    if (template.partyType !== contract.partyType) {
      throw new HttpError(
        400,
        'CONTRACT_TEMPLATE_PARTY_TYPE_MISMATCH',
        `O modelo selecionado é ${template.partyType}, mas este contrato é ${contract.partyType}. Escolha um modelo compatível.`,
      );
    }

    snapshot = await buildContractSnapshot({
      leadId: contract.leadId,
      contractNumber: contract.contractNumber,
      versionNumber: nextVersionNumber,
      partyType: contract.partyType as 'PF' | 'PJ',
    });
    totalValueCents =
      snapshot.approvedBudget?.amountCents ?? currentVersion.totalValueCents;
    const values = buildContractVariableValues({
      snapshot,
      totalValueCents,
      technicalSpecs: '',
      contractNumber: contract.contractNumber,
      versionNumber: nextVersionNumber,
    });
    const rendered = renderContractTemplateHtml({
      template,
      values,
      preserveFichaPlaceholder: true,
    });
    sourceTemplateId = template.id;
    bodyHtml = rendered.bodyHtml;
    headerHtml = rendered.headerHtml;
    footerHtml = rendered.footerHtml;
    pageSettings = template.pageSettings;
    technicalSpecs = '';
    appendTechnicalAnnex = true;
  }

  try {
    const versionId = await db.transaction(async (tx) => {
      const createdVersionId = await insertVersionRow(tx, {
        contractId,
        versionNumber: nextVersionNumber,
        totalValueCents,
        bodyHtml,
        headerHtml,
        footerHtml,
        pageSettings,
        technicalSpecs,
        appendTechnicalAnnex,
        versionNotes: input.versionNotes,
        snapshotData: snapshot,
        sourceTemplateId,
        sourceVersionId,
        actorUserId: actor.userId,
      });

      if (input.mode === 'CLONE_CURRENT' && currentVersion) {
        const photos = await tx
          .select()
          .from(contractVersionPhotos)
          .where(eq(contractVersionPhotos.versionId, currentVersion.id))
          .orderBy(
            asc(contractVersionPhotos.sortOrder),
            asc(contractVersionPhotos.createdAt),
          );

        if (photos.length > 0) {
          await tx.insert(contractVersionPhotos).values(
            photos.map((photo) => ({
              versionId: createdVersionId,
              assetId: photo.assetId,
              caption: photo.caption,
              sortOrder: photo.sortOrder,
            })),
          );
        }
      }

      await tx
        .update(contracts)
        .set({ updatedAt: new Date() })
        .where(eq(contracts.id, contractId));

      await insertLeadNote(tx, {
        leadId: contract.leadId,
        title: `Contrato ${contract.contractNumber} — versão ${String(
          nextVersionNumber,
        ).padStart(2, '0')} criada`,
        description:
          input.mode === 'CLONE_CURRENT'
            ? 'Nova versão criada a partir da versão atual.'
            : 'Nova versão criada a partir de um modelo da biblioteca.',
        actorUserId: actor.userId,
      });

      return createdVersionId;
    });

    return getContractDetail(contractId, actor, versionId);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        'CONTRACT_DRAFT_OPEN',
        'Já existe uma versão em rascunho. Recarregue a página para continuar.',
      );
    }
    throw error;
  }
}

export async function updateContractVersion(
  contractId: string,
  versionId: string,
  input: ContractVersionUpdateRequest,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const [contract, version] = await Promise.all([
    loadContractRow(contractId),
    loadVersionRow(contractId, versionId),
  ]);
  await assertCanManageContract(contract, actor);
  assertVersionDraft(contract, version);

  const updates: Partial<typeof contractVersions.$inferInsert> = {
    updatedBy: actor.userId,
    updatedAt: new Date(),
  };

  if (input.bodyHtml !== undefined) {
    updates.bodyHtml = sanitizeContractHtml(input.bodyHtml);
  }
  if (input.headerHtml !== undefined) {
    updates.headerHtml = sanitizeContractHtml(input.headerHtml);
  }
  if (input.footerHtml !== undefined) {
    updates.footerHtml = sanitizeContractHtml(input.footerHtml);
  }
  if (input.pageSettings !== undefined) {
    updates.pageSettings = {
      ...(version.pageSettings as ContractPageSettings),
      ...input.pageSettings,
    } as ContractPageSettingsJson;
  }
  if (input.technicalSpecs !== undefined) {
    updates.technicalSpecs = input.technicalSpecs;
  }
  if (input.appendTechnicalAnnex !== undefined) {
    updates.appendTechnicalAnnex = input.appendTechnicalAnnex;
  }
  if (input.versionNotes !== undefined) {
    updates.versionNotes = input.versionNotes;
  }

  await db.transaction(async (tx) => {
    await tx
      .update(contractVersions)
      .set(updates)
      .where(eq(contractVersions.id, versionId));
    await tx
      .update(contracts)
      .set({ updatedAt: new Date() })
      .where(eq(contracts.id, contractId));
  });

  return getContractDetail(contractId, actor, versionId);
}

export async function finalizeContractVersion(
  contractId: string,
  versionId: string,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const [contract, version] = await Promise.all([
    loadContractRow(contractId),
    loadVersionRow(contractId, versionId),
  ]);
  await assertCanManageContract(contract, actor);

  if (version.status === 'FINALIZED') {
    throw new HttpError(
      409,
      'CONTRACT_VERSION_FINALIZED',
      'Esta versão já está finalizada.',
    );
  }

  assertContractMutable(contract);

  const [photoRow] = await db
    .select({ value: count() })
    .from(contractVersionPhotos)
    .where(eq(contractVersionPhotos.versionId, versionId));

  if (!version.technicalSpecs.trim()) {
    throw new HttpError(
      400,
      'CONTRACT_TECHNICAL_SPECS_REQUIRED',
      'Preencha a Ficha Técnica antes de finalizar a versão.',
    );
  }

  if (Number(photoRow?.value ?? 0) === 0) {
    throw new HttpError(
      400,
      'CONTRACT_PROJECT_PHOTO_REQUIRED',
      'Anexe pelo menos uma foto do projeto antes de finalizar a versão.',
    );
  }

  const snapshot = await buildContractSnapshot({
    leadId: contract.leadId,
    contractNumber: contract.contractNumber,
    versionNumber: version.versionNumber,
    partyType: contract.partyType as 'PF' | 'PJ',
  });

  await db.transaction(async (tx) => {
    await tx
      .update(contractVersions)
      .set({ isCurrent: false, updatedAt: new Date() })
      .where(
        and(
          eq(contractVersions.contractId, contractId),
          eq(contractVersions.isCurrent, true),
        ),
      );

    await tx
      .update(contractVersions)
      .set({
        status: 'FINALIZED',
        isCurrent: true,
        finalizedAt: new Date(),
        finalizedBy: actor.userId,
        updatedBy: actor.userId,
        updatedAt: new Date(),
        snapshotData: snapshot as ContractSnapshotDataJson,
      })
      .where(eq(contractVersions.id, versionId));

    await tx
      .update(contracts)
      .set({
        status: 'RASCUNHO',
        currentVersionId: versionId,
        approvedForSignatureAt: null,
        approvedForSignatureBy: null,
        updatedAt: new Date(),
      })
      .where(eq(contracts.id, contractId));

    await insertLeadNote(tx, {
      leadId: contract.leadId,
      title: `Contrato ${contract.contractNumber} — versão ${String(
        version.versionNumber,
      ).padStart(2, '0')} finalizada`,
      description:
        'Versão finalizada e definida como Contrato Atual do lead. O contrato voltou ao status Rascunho aguardando envio para aprovação.',
      actorUserId: actor.userId,
    });
  });

  return getContractDetail(contractId, actor, versionId);
}

export async function updateContractPhoto(
  contractId: string,
  versionId: string,
  photoId: string,
  input: ContractPhotoUpdateRequest,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const [contract, version] = await Promise.all([
    loadContractRow(contractId),
    loadVersionRow(contractId, versionId),
  ]);
  await assertCanManageContract(contract, actor);
  assertVersionDraft(contract, version);

  const [photo] = await db
    .select()
    .from(contractVersionPhotos)
    .where(
      and(
        eq(contractVersionPhotos.id, photoId),
        eq(contractVersionPhotos.versionId, versionId),
      ),
    )
    .limit(1);

  if (!photo) {
    throw new HttpError(404, 'CONTRACT_PHOTO_NOT_FOUND', 'Foto não encontrada.');
  }

  const updates: Partial<typeof contractVersionPhotos.$inferInsert> = {};

  if (input.caption !== undefined) updates.caption = input.caption;
  if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;

  await db
    .update(contractVersionPhotos)
    .set(updates)
    .where(eq(contractVersionPhotos.id, photoId));
  await db
    .update(contractVersions)
    .set({ updatedBy: actor.userId, updatedAt: new Date() })
    .where(eq(contractVersions.id, versionId));
  await db
    .update(contracts)
    .set({ updatedAt: new Date() })
    .where(eq(contracts.id, contractId));

  return getContractDetail(contractId, actor, versionId);
}

export async function deleteContractPhoto(
  contractId: string,
  versionId: string,
  photoId: string,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const [contract, version] = await Promise.all([
    loadContractRow(contractId),
    loadVersionRow(contractId, versionId),
  ]);
  await assertCanManageContract(contract, actor);
  assertVersionDraft(contract, version);

  const [photo] = await db
    .select({ id: contractVersionPhotos.id })
    .from(contractVersionPhotos)
    .where(
      and(
        eq(contractVersionPhotos.id, photoId),
        eq(contractVersionPhotos.versionId, versionId),
      ),
    )
    .limit(1);

  if (!photo) {
    throw new HttpError(404, 'CONTRACT_PHOTO_NOT_FOUND', 'Foto não encontrada.');
  }

  await db.delete(contractVersionPhotos).where(eq(contractVersionPhotos.id, photoId));
  await db
    .update(contractVersions)
    .set({ updatedBy: actor.userId, updatedAt: new Date() })
    .where(eq(contractVersions.id, versionId));
  await db
    .update(contracts)
    .set({ updatedAt: new Date() })
    .where(eq(contracts.id, contractId));

  return getContractDetail(contractId, actor, versionId);
}

export async function linkContractVersionPhotos(
  contractId: string,
  versionId: string,
  photos: Array<{ assetId: string }>,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const [contract, version] = await Promise.all([
    loadContractRow(contractId),
    loadVersionRow(contractId, versionId),
  ]);
  await assertCanManageContract(contract, actor);
  assertVersionDraft(contract, version);

  const [maxRow] = await db
    .select({ value: sql<number>`coalesce(max(${contractVersionPhotos.sortOrder}), -1)` })
    .from(contractVersionPhotos)
    .where(eq(contractVersionPhotos.versionId, versionId));

  let nextOrder = Number(maxRow?.value ?? -1) + 1;

  await db.transaction(async (tx) => {
    if (photos.length > 0) {
      await tx.insert(contractVersionPhotos).values(
        photos.map((photo) => ({
          versionId,
          assetId: photo.assetId,
          caption: null,
          sortOrder: nextOrder++,
        })),
      );
    }
    await tx
      .update(contractVersions)
      .set({ updatedBy: actor.userId, updatedAt: new Date() })
      .where(eq(contractVersions.id, versionId));
    await tx
      .update(contracts)
      .set({ updatedAt: new Date() })
      .where(eq(contracts.id, contractId));
  });

  return getContractDetail(contractId, actor, versionId);
}

export async function assertCanAccessContract(
  contractId: string,
  actor: ContractServiceActor,
): Promise<void> {
  const contract = await loadContractRow(contractId);
  const access = await getContractLeadAccess(contract.leadId, toCrmActor(actor));

  if (!access.canView) {
    throw new HttpError(
      403,
      'CONTRACT_FORBIDDEN',
      'Você não possui acesso a este contrato.',
    );
  }
}

export async function submitContractForApproval(
  contractId: string,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const contract = await loadContractRow(contractId);
  await assertCanManageContract(contract, actor);

  if (contract.status === 'CANCELADO') {
    throw new HttpError(
      409,
      'CONTRACT_CANCELED',
      'Não é possível enviar um contrato cancelado para aprovação.',
    );
  }

  if (contract.status === 'ASSINADO') {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_SIGNED',
      'Este contrato já está assinado.',
    );
  }

  if (contract.status === 'AGUARDANDO_APROVACAO') {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_WAITING_APPROVAL',
      'O contrato já está aguardando aprovação para assinatura.',
    );
  }

  if (contract.status === 'APROVADO_AGUARDANDO_ASSINATURA') {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_APPROVED',
      'O contrato já foi aprovado para assinatura.',
    );
  }

  if (!contract.currentVersionId) {
    throw new HttpError(
      409,
      'CONTRACT_ACTIVE_VERSION_REQUIRED',
      'Finalize uma versão antes de enviar o contrato para aprovação.',
    );
  }

  const [openDraft] = await db
    .select({ id: contractVersions.id })
    .from(contractVersions)
    .where(
      and(
        eq(contractVersions.contractId, contractId),
        eq(contractVersions.status, 'DRAFT'),
      ),
    )
    .limit(1);

  if (openDraft) {
    throw new HttpError(
      409,
      'CONTRACT_DRAFT_OPEN',
      'Finalize a versão em rascunho antes de enviar o contrato para aprovação.',
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(contracts)
      .set({
        status: 'AGUARDANDO_APROVACAO',
        updatedAt: new Date(),
      })
      .where(eq(contracts.id, contractId));

    await insertLeadNote(tx, {
      leadId: contract.leadId,
      title: `Contrato ${contract.contractNumber} enviado para aprovação`,
      description:
        'Contrato enviado para aprovação de assinatura pelo Adm/Financeiro.',
      actorUserId: actor.userId,
    });
  });

  return getContractDetail(contractId, actor, contract.currentVersionId);
}

export async function approveContractForSignature(
  contractId: string,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const contract = await loadContractRow(contractId);
  await assertCanManageContract(contract, actor);

  if (contract.status !== 'AGUARDANDO_APROVACAO' || !contract.currentVersionId) {
    throw new HttpError(
      409,
      'CONTRACT_WAITING_APPROVAL_REQUIRED',
      'Envie o contrato para aprovação antes de aprová-lo para assinatura.',
    );
  }

  if (contract.signedPdfStoragePath) {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_SIGNED',
      'O PDF assinado deste contrato já foi enviado.',
    );
  }

  if (contract.approvedForSignatureAt) {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_APPROVED',
      'O contrato já foi aprovado para assinatura.',
    );
  }

  const [openDraft] = await db
    .select({ id: contractVersions.id })
    .from(contractVersions)
    .where(
      and(
        eq(contractVersions.contractId, contractId),
        eq(contractVersions.status, 'DRAFT'),
      ),
    )
    .limit(1);

  if (openDraft) {
    throw new HttpError(
      409,
      'CONTRACT_DRAFT_OPEN',
      'Existe uma versão em rascunho. Finalize-a antes de aprovar o contrato.',
    );
  }

  const version = await loadVersionRow(contractId, contract.currentVersionId);

  await db.transaction(async (tx) => {
    await tx
      .update(contracts)
      .set({
        status: 'APROVADO_AGUARDANDO_ASSINATURA',
        approvedForSignatureAt: new Date(),
        approvedForSignatureBy: actor.userId,
        updatedAt: new Date(),
      })
      .where(eq(contracts.id, contractId));

    await tx.insert(crmLeadActivities).values({
      leadId: contract.leadId,
      activityType: 'NOTE',
      title: `Contrato ${contract.contractNumber} aprovado para assinatura`,
      description: `Contrato ${contract.contractNumber} (v${String(
        version.versionNumber,
      ).padStart(2, '0')}) aprovado pelo produtor. Aguardando upload do PDF assinado.`,
      dueAt: null,
      createdBy: actor.userId,
    });
  });

  return getContractDetail(contractId, actor, contract.currentVersionId);
}

export async function uploadSignedContractPdf(
  contractId: string,
  input: {
    buffer: Buffer;
    originalFilename: string;
    mimeType: string;
  },
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const contract = await loadContractRow(contractId);
  await assertCanManageContract(contract, actor);

  if (!contract.currentVersionId) {
    throw new HttpError(
      409,
      'CONTRACT_ACTIVE_VERSION_REQUIRED',
      'O contrato precisa de uma versão finalizada antes do upload do PDF assinado.',
    );
  }

  if (contract.status === 'ASSINADO' || contract.signedPdfStoragePath) {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_SIGNED',
      'O PDF assinado deste contrato já foi enviado.',
    );
  }

  if (contract.status !== 'APROVADO_AGUARDANDO_ASSINATURA') {
    throw new HttpError(
      409,
      'CONTRACT_NOT_APPROVED_FOR_SIGNATURE',
      'Aprove o contrato para assinatura antes de registrar a assinatura.',
    );
  }

  if (!contract.approvedForSignatureAt) {
    throw new HttpError(
      409,
      'CONTRACT_NOT_APPROVED_FOR_SIGNATURE',
      'Aprove o contrato para assinatura antes de enviar o PDF assinado.',
    );
  }

  const [openDraft] = await db
    .select({ id: contractVersions.id })
    .from(contractVersions)
    .where(
      and(
        eq(contractVersions.contractId, contractId),
        eq(contractVersions.status, 'DRAFT'),
      ),
    )
    .limit(1);

  if (openDraft) {
    throw new HttpError(
      409,
      'CONTRACT_DRAFT_OPEN',
      'Existe uma versão em rascunho. Finalize-a antes de registrar a assinatura.',
    );
  }

  validatePdfFile({
    buffer: input.buffer,
    filename: input.originalFilename,
    mimeType: input.mimeType,
  });

  const [wonStage] = await db
    .select()
    .from(crmStages)
    .where(and(eq(crmStages.isActive, true), eq(crmStages.stageKind, 'WON')))
    .orderBy(asc(crmStages.sortOrder), asc(crmStages.name))
    .limit(1);

  if (!wonStage) {
    throw new HttpError(
      409,
      'CRM_WON_STAGE_REQUIRED',
      'Nenhuma etapa de Ganho ativa foi configurada no Kanban.',
    );
  }

  const relativePath = `contracts/${contractId}/signed/${randomUUID()}.pdf`;
  const absolutePath = safeSignedPdfPath(relativePath);

  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, input.buffer, { flag: 'wx' });

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(contracts)
        .set({
          status: 'ASSINADO',
          signedVersionId: contract.currentVersionId,
          signedAt: new Date(),
          signedBy: actor.userId,
          signedPdfOriginalFilename: input.originalFilename,
          signedPdfStoragePath: relativePath,
          signedPdfMimeType: input.mimeType,
          signedPdfSizeBytes: input.buffer.length,
          updatedAt: new Date(),
        })
        .where(eq(contracts.id, contractId));

      const [lead] = await tx
        .select({
          lead: crmLeads,
          stageKind: crmStages.stageKind,
        })
        .from(crmLeads)
        .innerJoin(crmStages, eq(crmStages.id, crmLeads.stageId))
        .where(eq(crmLeads.id, contract.leadId))
        .limit(1);

      if (!lead) {
        throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
      }

      if (lead.stageKind !== 'WON') {
        const [openStageTask] = await tx
          .select()
          .from(crmLeadActivities)
          .where(
            and(
              eq(crmLeadActivities.leadId, contract.leadId),
              eq(crmLeadActivities.activityType, 'STAGE_TASK'),
              eq(crmLeadActivities.stageId, lead.lead.stageId),
              isNull(crmLeadActivities.completedAt),
            ),
          )
          .orderBy(desc(crmLeadActivities.seq))
          .limit(1);

        if (openStageTask) {
          await tx
            .update(crmLeadActivities)
            .set({
              completedAt: new Date(),
              completedBy: actor.userId,
              completionNotes: [
                `Contrato ${contract.contractNumber} assinado.`,
                'PDF do contrato assinado enviado pelo Adm/Financeiro.',
                'Lead movido para Ganho.',
              ].join('\n'),
              updatedAt: new Date(),
            })
            .where(eq(crmLeadActivities.id, openStageTask.id));
        }

        await tx
          .update(crmLeads)
          .set({
            stageId: wonStage.id,
            previousStageId: null,
            wonAt: lead.lead.wonAt ?? new Date(),
            lostAt: null,
            lossReasonId: null,
            lossNotes: null,
            updatedAt: new Date(),
          })
          .where(eq(crmLeads.id, contract.leadId));

        if (!openStageTask) {
          await tx.insert(crmLeadActivities).values({
            leadId: contract.leadId,
            activityType: 'NOTE',
            title: `Contrato ${contract.contractNumber} assinado`,
            description: `PDF do contrato assinado enviado pelo Adm/Financeiro (Contrato ${contract.contractNumber}). Lead movido para Ganho.`,
            dueAt: null,
            createdBy: actor.userId,
          });
        }
      } else {
        await tx.insert(crmLeadActivities).values({
          leadId: contract.leadId,
          activityType: 'NOTE',
          title: `Contrato ${contract.contractNumber} assinado`,
          description: `PDF do contrato assinado enviado pelo Adm/Financeiro (Contrato ${contract.contractNumber}).`,
          dueAt: null,
          createdBy: actor.userId,
        });
      }
    });

    await evaluateAndAdvanceLeadStages(contract.leadId, actor.userId);

    return getContractDetail(contractId, actor, contract.currentVersionId);
  } catch (error) {
    await unlink(absolutePath).catch(() => undefined);
    throw error;
  }
}

export async function getSignedContractPdfFile(
  contractId: string,
  actor: ContractServiceActor,
): Promise<{
  absolutePath: string;
  originalFilename: string;
  mimeType: string;
}> {
  const contract = await loadContractRow(contractId);
  const access = await getContractLeadAccess(contract.leadId, toCrmActor(actor));

  if (!access.canView) {
    throw new HttpError(
      403,
      'CONTRACT_FORBIDDEN',
      'Você não possui acesso a este contrato.',
    );
  }

  if (!contract.signedPdfStoragePath) {
    throw new HttpError(
      404,
      'CONTRACT_SIGNED_PDF_NOT_FOUND',
      'PDF do contrato assinado não encontrado.',
    );
  }

  return {
    absolutePath: safeSignedPdfPath(contract.signedPdfStoragePath),
    originalFilename:
      contract.signedPdfOriginalFilename ?? `${contract.contractNumber}-assinado.pdf`,
    mimeType: contract.signedPdfMimeType ?? 'application/pdf',
  };
}

export async function signContract(
  contractId: string,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const contract = await loadContractRow(contractId);
  await assertCanManageContract(contract, actor);

  if (contract.status === 'CANCELADO') {
    throw new HttpError(
      409,
      'CONTRACT_CANCELED',
      'Não é possível assinar um contrato cancelado.',
    );
  }

  if (contract.status === 'ASSINADO') {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_SIGNED',
      'Este contrato já está assinado.',
    );
  }

  if (contract.status !== 'APROVADO_AGUARDANDO_ASSINATURA') {
    throw new HttpError(
      409,
      'CONTRACT_NOT_APPROVED_FOR_SIGNATURE',
      'Aprove o contrato para assinatura antes de registrá-la.',
    );
  }

  if (!contract.currentVersionId) {
    throw new HttpError(
      409,
      'CONTRACT_CURRENT_VERSION_REQUIRED',
      'Finalize uma versão antes de marcar o contrato como assinado.',
    );
  }

  const [openDraft] = await db
    .select({ id: contractVersions.id })
    .from(contractVersions)
    .where(
      and(
        eq(contractVersions.contractId, contractId),
        eq(contractVersions.status, 'DRAFT'),
      ),
    )
    .limit(1);

  if (openDraft) {
    throw new HttpError(
      409,
      'CONTRACT_DRAFT_OPEN',
      'Existe uma versão em rascunho. Finalize-a antes de assinar o contrato.',
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(contracts)
      .set({
        status: 'ASSINADO',
        signedVersionId: contract.currentVersionId,
        signedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(contracts.id, contractId));

    await insertLeadNote(tx, {
      leadId: contract.leadId,
      title: `Contrato ${contract.contractNumber} assinado`,
      description: 'Contrato marcado como assinado pelo produtor.',
      actorUserId: actor.userId,
    });
  });

  await evaluateAndAdvanceLeadStages(contract.leadId, actor.userId);

  return getContractDetail(contractId, actor, contract.currentVersionId ?? undefined);
}

export async function cancelContract(
  contractId: string,
  actor: ContractServiceActor,
): Promise<ContractDetail> {
  const contract = await loadContractRow(contractId);
  await assertCanManageContract(contract, actor);

  if (contract.status === 'CANCELADO') {
    throw new HttpError(
      409,
      'CONTRACT_ALREADY_CANCELED',
      'Este contrato já está cancelado.',
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(contracts)
      .set({
        status: 'CANCELADO',
        canceledAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(contracts.id, contractId));

    await insertLeadNote(tx, {
      leadId: contract.leadId,
      title: `Contrato ${contract.contractNumber} cancelado`,
      description: 'Contrato cancelado. Um novo contrato pode ser criado para o lead.',
      actorUserId: actor.userId,
    });
  });

  return getContractDetail(contractId, actor);
}

export async function renderContractVersionPdfForContract(
  contractId: string,
  versionId: string,
): Promise<Buffer> {
  const contract = await loadContractRow(contractId);
  const version = await loadVersionRow(contractId, versionId);
  const photos = await loadVersionPhotos(versionId);
  const snapshot = version.snapshotData as ContractSnapshotData;
  const values = buildContractVariableValues({
    snapshot,
    totalValueCents: version.totalValueCents,
    technicalSpecs: version.technicalSpecs,
    contractNumber: contract.contractNumber,
    versionNumber: version.versionNumber,
  });

  return renderContractVersionPdf({
    pageSettings: version.pageSettings as ContractPageSettings,
    bodyHtml: version.bodyHtml,
    headerHtml: version.headerHtml,
    footerHtml: version.footerHtml,
    technicalSpecs: version.technicalSpecs,
    appendTechnicalAnnex: version.appendTechnicalAnnex,
    photos: photos.map((photo) => ({
      assetId: photo.assetId,
      caption: photo.caption,
    })),
    draft: version.status === 'DRAFT',
    values,
  });
}

export async function getContractVersionPdfFilename(
  contractId: string,
  versionId: string,
): Promise<string> {
  const contract = await loadContractRow(contractId);
  const version = await loadVersionRow(contractId, versionId);
  return `${contract.contractNumber}-v${String(version.versionNumber).padStart(
    2,
    '0',
  )}.pdf`;
}

export async function deleteContract(
  contractId: string,
  actor: ContractServiceActor,
  auditContext: DeleteAuditContext,
): Promise<void> {
  await assertCanAccessContract(contractId, actor);
  const contract = await loadContractRow(contractId);

  const versions = await db
    .select({ id: contractVersions.id })
    .from(contractVersions)
    .where(eq(contractVersions.contractId, contractId));

  const versionIds = versions.map((v) => v.id);
  const photos =
    versionIds.length > 0
      ? await db
          .select({ assetId: contractVersionPhotos.assetId })
          .from(contractVersionPhotos)
          .where(inArray(contractVersionPhotos.versionId, versionIds))
      : [];

  const photoAssetIds = [...new Set(photos.map((p) => p.assetId))];
  const signedPdfPath = contract.signedPdfStoragePath;

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(contracts)
        .set({ currentVersionId: null, signedVersionId: null })
        .where(eq(contracts.id, contractId));
      await tx
        .delete(contractVersions)
        .where(eq(contractVersions.contractId, contractId));
      await tx.delete(contracts).where(eq(contracts.id, contractId));

      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'contracts',
        entityType: 'contract',
        entityId: contract.id,
        snapshot: {
          id: contract.id,
          contractNumber: contract.contractNumber,
          title: contract.title,
          leadId: contract.leadId,
          partyType: contract.partyType,
          status: contract.status,
          versionsCount: versions.length,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o contrato '${contract.contractNumber}' porque existem registros vinculados.`,
      );
    }
    throw error;
  }

  if (signedPdfPath) {
    const uploadRoot = resolve(env.UPLOAD_DIR);
    const abs = resolve(uploadRoot, signedPdfPath);
    if (abs.startsWith(`${uploadRoot}${sep}`)) {
      await unlink(abs).catch(() => undefined);
    }
  }

  for (const assetId of photoAssetIds) {
    await removeUnreferencedContractAsset(assetId).catch(() => undefined);
  }
}

