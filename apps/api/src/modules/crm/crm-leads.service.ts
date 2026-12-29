import { unlink } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import {
  formatLeadCode,
  getCrmAutoAdvanceHint,
  getPersonDisplayName,
  type CrmAutoAdvanceTrigger,
  type CrmBoardCard,
  type CrmBoardQuery,
  type CrmBoardResponse,
  type CrmBoardStageColumn,
  type CrmContractReadiness,
  type CrmContractReadinessItem,
  type CrmEventComplexity,
  type CrmLead,
  type CrmLeadActivity,
  type CrmLeadCreateRequest,
  type CrmLeadDocument,
  type CrmLeadUpdateRequest,
  type CrmLoseLeadRequest,
  type CrmOptionsResponse,
  type CrmPersonSummary,
  type CrmReferenceItem,
  type CrmStage,
  type CrmStageRef,
  type CrmUserSummary,
  type CrmVenueSummary,
  type PersonPhone,
} from '@portalone/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNull,
  ne,
  or,
  gt,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  contracts,
  crmEventComplexities,
  crmEventLines,
  crmEventTypes,
  crmLeadActivities,
  crmLeadCollaborators,
  crmLeadDocuments,
  crmLeadEventLines,
  crmLeadSources,
  crmLeads,
  crmLossReasons,
  crmStages,
  cities,
  events,
  people,
  states,
  users,
  venues,
} from '../../db/schema/index.js';
import { env } from '../../env.js';
import {
  codeExactOrderSql,
  leadCodeSearchSql,
} from '../../lib/code-search.js';
import { HttpError } from '../../lib/http-error.js';
import { assertSingleEventLineSelection } from '../../lib/event-lines.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import {
  compareCrmReferenceNamesPtBr,
  toCrmEventComplexity,
  toCrmStage,
} from './crm-settings.service.js';
import { getLeadAccess } from './crm-access.service.js';
import { listLeadDocuments } from './crm-documents.service.js';
import { getActiveContractSummaries } from '../contracts/contract-lookup.service.js';
import { createEventFromWonLead } from '../events/event-create.service.js';
import {
  getLinkedEventForLead,
  getLinkedEventSummaries,
} from '../events/event-lookup.service.js';
import {
  getLeadLifecycle,
  loadLeadLifecycles,
} from '../events/event-lifecycle.service.js';
import {
  normalizeProductionText,
  productionPersonTypeFromFlags,
  resolveProductionPersonLink,
} from './crm-production-fields.service.js';
import {
  assertCanEditLead,
  canEditLead,
  getLeadCollaboratorIds,
  getLeadCollaborators,
  hasCrmViewAll,
  leadVisibilityCondition,
  setLeadCollaborators,
  type CrmActor,
} from './crm-access.service.js';

type PersonCore = {
  id: string;
  isPf: boolean;
  isPj: boolean;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
  cpf: string | null;
  cnpj: string | null;
  email: string | null;
  phones: PersonPhone[];
  addressStreet: string | null;
  addressNeighborhood: string | null;
  addressStateId: number | null;
  addressCityId: number | null;
  legalRepName: string | null;
  legalRepCpf: string | null;
  legalRepEmail: string | null;
  legalRepPhone: string | null;
};

type UserCore = {
  id: string;
  email: string;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
  isPf: boolean;
  isPj: boolean;
};

type DocumentSummary = {
  leadId: string;
  kind: 'BUDGET' | 'PROJECT';
  amountCents: number | null;
  isApproved: boolean;
  versionNumber: number;
};

type DbExecutor = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete'>;

const PERSON_COLUMNS = {
  id: people.id,
  isPf: people.isPf,
  isPj: people.isPj,
  name: people.name,
  tradeName: people.tradeName,
  legalName: people.legalName,
  cpf: people.cpf,
  cnpj: people.cnpj,
  email: people.email,
  phones: people.phones,
  addressStreet: people.addressStreet,
  addressNeighborhood: people.addressNeighborhood,
  addressStateId: people.addressStateId,
  addressCityId: people.addressCityId,
  legalRepName: people.legalRepName,
  legalRepCpf: people.legalRepCpf,
  legalRepEmail: people.legalRepEmail,
  legalRepPhone: people.legalRepPhone,
} as const;

function personDisplayName(person: {
  isPf: boolean;
  isPj: boolean;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
}): string {
  return getPersonDisplayName(person);
}

function toPersonSummary(person: PersonCore): CrmPersonSummary {
  return {
    id: person.id,
    displayName: personDisplayName(person),
    isPf: person.isPf,
    isPj: person.isPj,
    cpf: person.cpf,
    cnpj: person.cnpj,
    email: person.email,
    phones: person.phones,
  };
}

function toUserSummary(user: UserCore): CrmUserSummary {
  return {
    id: user.id,
    name: personDisplayName(user),
    email: user.email,
  };
}

function toRef(
  row:
    | typeof crmLeadSources.$inferSelect
    | typeof crmEventLines.$inferSelect
    | typeof crmEventTypes.$inferSelect
    | typeof crmLossReasons.$inferSelect,
): CrmReferenceItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function stageToRef(stage: CrmStage): CrmStageRef {
  return {
    id: stage.id,
    slug: stage.slug,
    name: stage.name,
    color: stage.color,
    sortOrder: stage.sortOrder,
    stageKind: stage.stageKind,
  };
}

async function loadPersonCore(
  personId: string | null,
  executor: DbExecutor = db,
): Promise<PersonCore | null> {
  if (!personId) {
    return null;
  }

  const [row] = await executor
    .select(PERSON_COLUMNS)
    .from(people)
    .where(eq(people.id, personId))
    .limit(1);

  return row ?? null;
}

async function loadPersonCores(personIds: string[]): Promise<Map<string, PersonCore>> {
  const result = new Map<string, PersonCore>();

  if (personIds.length === 0) {
    return result;
  }

  const rows = await db
    .select(PERSON_COLUMNS)
    .from(people)
    .where(inArray(people.id, personIds));

  for (const row of rows) {
    result.set(row.id, row);
  }

  return result;
}

async function loadUserCores(userIds: string[]): Promise<Map<string, UserCore>> {
  const result = new Map<string, UserCore>();
  const uniqueIds = [...new Set(userIds)];

  if (uniqueIds.length === 0) {
    return result;
  }

  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      isPf: people.isPf,
      isPj: people.isPj,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(inArray(users.id, uniqueIds));

  for (const row of rows) {
    result.set(row.id, row);
  }

  return result;
}

async function listOwnerSummaries(): Promise<CrmUserSummary[]> {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      isPf: people.isPf,
      isPj: people.isPj,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(eq(users.isActive, true))
    .orderBy(
      asc(
        people.name,
      ),
      asc(people.tradeName),
    );

  return rows
    .map(toUserSummary)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

async function assertUserExists(userId: string): Promise<UserCore> {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      isPf: people.isPf,
      isPj: people.isPj,
    })
    .from(users)
    .innerJoin(people, eq(people.id, users.personId))
    .where(eq(users.id, userId))
    .limit(1);

  if (!row) {
    throw new HttpError(400, 'INVALID_CRM_OWNER', 'Produtor responsável inválido.');
  }

  return row;
}

async function assertLeadSourceExists(id: string): Promise<void> {
  const [row] = await db
    .select({ id: crmLeadSources.id })
    .from(crmLeadSources)
    .where(eq(crmLeadSources.id, id))
    .limit(1);

  if (!row) {
    throw new HttpError(400, 'INVALID_LEAD_SOURCE', 'Origem do lead inválida.');
  }
}

async function assertEventTypeExists(id: string): Promise<void> {
  const [row] = await db
    .select({ id: crmEventTypes.id })
    .from(crmEventTypes)
    .where(eq(crmEventTypes.id, id))
    .limit(1);

  if (!row) {
    throw new HttpError(400, 'INVALID_EVENT_TYPE', 'Tipo de evento inválido.');
  }
}

async function assertEventComplexityAssignable(
  id: string | null | undefined,
  currentId: string | null = null,
): Promise<void> {
  if (!id) return;

  const [row] = await db
    .select({ id: crmEventComplexities.id, isActive: crmEventComplexities.isActive })
    .from(crmEventComplexities)
    .where(eq(crmEventComplexities.id, id))
    .limit(1);

  if (!row) {
    throw new HttpError(
      400,
      'INVALID_EVENT_COMPLEXITY',
      'Complexidade do evento inválida.',
    );
  }

  if (!row.isActive && id !== currentId) {
    throw new HttpError(
      400,
      'INVALID_EVENT_COMPLEXITY',
      'Complexidade do evento inativa não pode ser atribuída.',
    );
  }
}

async function assertLossReasonExists(id: string): Promise<void> {
  const [row] = await db
    .select({ id: crmLossReasons.id })
    .from(crmLossReasons)
    .where(eq(crmLossReasons.id, id))
    .limit(1);

  if (!row) {
    throw new HttpError(400, 'INVALID_LOSS_REASON', 'Motivo de perda inválido.');
  }
}

async function assertVenueExists(id: string): Promise<void> {
  const [row] = await db
    .select({ id: venues.id })
    .from(venues)
    .where(eq(venues.id, id))
    .limit(1);

  if (!row) {
    throw new HttpError(400, 'INVALID_VENUE', 'Local do evento inválido.');
  }
}

async function assertEventLinesExist(ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }

  const rows = await db
    .select({ id: crmEventLines.id })
    .from(crmEventLines)
    .where(inArray(crmEventLines.id, ids));

  if (rows.length !== ids.length) {
    throw new HttpError(
      400,
      'INVALID_EVENT_LINES',
      'Uma ou mais linhas de evento informadas não existem.',
    );
  }
}

async function loadVenueSummary(venueId: string | null): Promise<CrmVenueSummary | null> {
  if (!venueId) {
    return null;
  }

  const [row] = await db
    .select({
      id: venues.id,
      name: venues.name,
      cityName: cities.name,
      stateUf: states.uf,
    })
    .from(venues)
    .leftJoin(cities, eq(cities.id, venues.addressCityId))
    .leftJoin(states, eq(states.id, venues.addressStateId))
    .where(eq(venues.id, venueId))
    .limit(1);

  return row ?? null;
}

async function getStageById(
  stageId: string,
  executor: DbExecutor = db,
): Promise<CrmStage> {
  const [row] = await executor
    .select()
    .from(crmStages)
    .where(eq(crmStages.id, stageId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'CRM_STAGE_NOT_FOUND', 'Etapa do Kanban não encontrada.');
  }

  return toCrmStage(row);
}

async function resolveInitialStage(ownerAssigned: boolean): Promise<CrmStage> {
  const [row] = await db
    .select()
    .from(crmStages)
    .where(
      ownerAssigned
        ? and(eq(crmStages.isActive, true), eq(crmStages.stageKind, 'NORMAL'))
        : and(eq(crmStages.isActive, true), eq(crmStages.stageKind, 'TRIAGE')),
    )
    .orderBy(asc(crmStages.sortOrder))
    .limit(1);

  if (!row) {
    throw new HttpError(
      409,
      'CRM_WITHOUT_STAGES',
      ownerAssigned
        ? 'Nenhuma etapa normal ativa foi configurada para iniciar o lead.'
        : 'Nenhuma etapa de triagem ativa foi configurada para receber o lead.',
    );
  }

  return toCrmStage(row);
}

async function getLostStage(): Promise<CrmStage> {
  const [row] = await db
    .select()
    .from(crmStages)
    .where(eq(crmStages.stageKind, 'LOST'))
    .orderBy(asc(crmStages.sortOrder))
    .limit(1);

  if (!row) {
    throw new HttpError(
      409,
      'CRM_WITHOUT_LOST_STAGE',
      'Nenhuma etapa de perda foi configurada no Kanban.',
    );
  }

  return toCrmStage(row);
}

async function getWonStage(executor: DbExecutor = db): Promise<CrmStage> {
  const [row] = await executor
    .select()
    .from(crmStages)
    .where(and(eq(crmStages.isActive, true), eq(crmStages.stageKind, 'WON')))
    .orderBy(asc(crmStages.sortOrder), asc(crmStages.name))
    .limit(1);

  if (!row) {
    throw new HttpError(
      409,
      'CRM_WITHOUT_WON_STAGE',
      'Nenhuma etapa de Ganho ativa foi configurada no Kanban.',
    );
  }

  return toCrmStage(row);
}

async function findOpenStageTask(
  leadId: string,
  stageId: string,
  executor: DbExecutor = db,
): Promise<typeof crmLeadActivities.$inferSelect | null> {
  const [row] = await executor
    .select()
    .from(crmLeadActivities)
    .where(
      and(
        eq(crmLeadActivities.leadId, leadId),
        eq(crmLeadActivities.activityType, 'STAGE_TASK'),
        eq(crmLeadActivities.stageId, stageId),
        isNull(crmLeadActivities.completedAt),
      ),
    )
    .orderBy(desc(crmLeadActivities.seq))
    .limit(1);

  return row ?? null;
}

async function createStageTask(
  leadId: string,
  stage: CrmStage,
  actorUserId: string,
  executor: DbExecutor = db,
): Promise<void> {
  if (!stage.autoTaskEnabled) {
    return;
  }

  const existing = await findOpenStageTask(leadId, stage.id, executor);

  if (existing) {
    return;
  }

  const dueAt = new Date();
  dueAt.setDate(dueAt.getDate() + stage.autoTaskDeadlineDays);

  await executor.insert(crmLeadActivities).values({
    leadId,
    activityType: 'STAGE_TASK',
    stageId: stage.id,
    title: stage.autoTaskTitle,
    description: stage.autoTaskInstructions,
    dueAt,
    requireObservation: stage.requireObservationToComplete,
    createdBy: actorUserId,
  });
}

async function addSystemNote(
  leadId: string,
  title: string,
  description: string | null,
  actorUserId: string,
  executor: DbExecutor = db,
): Promise<void> {
  await executor.insert(crmLeadActivities).values({
    leadId,
    activityType: 'NOTE',
    title,
    description,
    dueAt: null,
    createdBy: actorUserId,
  });
}

async function findNextActiveStage(
  current: CrmStage,
  executor: DbExecutor = db,
): Promise<CrmStage | null> {
  const [row] = await executor
    .select()
    .from(crmStages)
    .where(
      and(
        eq(crmStages.isActive, true),
        ne(crmStages.stageKind, 'LOST'),
        gt(crmStages.sortOrder, current.sortOrder),
      ),
    )
    .orderBy(asc(crmStages.sortOrder), asc(crmStages.name))
    .limit(1);

  return row ? toCrmStage(row) : null;
}

async function completeOpenStageTask(
  leadId: string,
  stageId: string,
  actorUserId: string,
  notes: string | null,
  executor: DbExecutor = db,
): Promise<boolean> {
  const openTask = await findOpenStageTask(leadId, stageId, executor);

  if (!openTask) return false;

  await executor
    .update(crmLeadActivities)
    .set({
      completedAt: new Date(),
      completedBy: actorUserId,
      completionNotes: notes,
      updatedAt: new Date(),
    })
    .where(eq(crmLeadActivities.id, openTask.id));

  return true;
}

type LeadDocumentAutomationSnapshot = {
  budgets: Array<{
    id: string;
    versionNumber: number;
    amountCents: number | null;
    isApproved: boolean;
  }>;
  latestBudget: {
    id: string;
    versionNumber: number;
    amountCents: number | null;
    isApproved: boolean;
  } | null;
  approvedBudget: {
    id: string;
    versionNumber: number;
    amountCents: number | null;
    isApproved: boolean;
  } | null;
  hasProject: boolean;
};

export type LeadStageEvaluationResult = {
  advanced: boolean;
  steps: number;
  fromStage: CrmStage;
  finalStage: CrmStage;
  completedActivityIds: string[];
  wonEventCode: string | null;
  truncated: boolean;
};

type StageCriterionResult =
  | { satisfied: false }
  | { satisfied: true; type: 'TRIAGE' }
  | {
      satisfied: true;
      type: 'BUDGET_UPLOADED';
      budgetVersionNumber: number;
    }
  | {
      satisfied: true;
      type: 'BUDGET_APPROVED';
      budgetVersionNumber: number;
      amountCents: number | null;
    }
  | { satisfied: true; type: 'SIGNED_CONTRACT' }
  | { satisfied: true; type: 'CLOSING' };

const DEFAULT_STAGE_EVALUATION_MAX_STEPS = 10;

async function loadLeadDocumentAutomationSnapshot(
  leadId: string,
  executor: DbExecutor = db,
): Promise<LeadDocumentAutomationSnapshot> {
  const rows = await executor
    .select({
      id: crmLeadDocuments.id,
      kind: crmLeadDocuments.kind,
      versionNumber: crmLeadDocuments.versionNumber,
      amountCents: crmLeadDocuments.amountCents,
      isApproved: crmLeadDocuments.isApproved,
    })
    .from(crmLeadDocuments)
    .where(eq(crmLeadDocuments.leadId, leadId))
    .orderBy(
      desc(crmLeadDocuments.versionNumber),
      desc(crmLeadDocuments.createdAt),
    );

  const budgets = rows
    .filter((row) => row.kind === 'BUDGET')
    .map((row) => ({
      id: row.id,
      versionNumber: row.versionNumber,
      amountCents: row.amountCents,
      isApproved: row.isApproved,
    }));

  return {
    budgets,
    latestBudget: budgets[0] ?? null,
    approvedBudget: budgets.find((budget) => budget.isApproved) ?? null,
    hasProject: rows.some((row) => row.kind === 'PROJECT'),
  };
}

function formatBrlCents(cents: number): string {
  return `R$ ${(cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function budgetVersionLabel(versionNumber: number): string {
  return `Orçamento Versão ${String(versionNumber).padStart(2, '0')}`;
}

async function computeContractReadinessForLead(
  lead: typeof crmLeads.$inferSelect,
  executor: DbExecutor,
): Promise<CrmContractReadiness> {
  const [client, documents] = await Promise.all([
    loadPersonCore(lead.clientPersonId, executor),
    loadLeadDocumentAutomationSnapshot(lead.id, executor),
  ]);

  return buildContractReadiness({
    eventName: lead.eventName,
    expectedEventAt: lead.expectedEventAt,
    eventDurationMinutes: lead.eventDurationMinutes,
    venueId: lead.venueId,
    contractPartyType: lead.contractPartyType,
    client,
    clientPendingViaAgency: lead.clientPendingViaAgency,
    hasApprovedBudget: Boolean(documents.approvedBudget),
    hasProject: documents.hasProject,
  });
}

async function evaluateStageCriterion(
  lead: typeof crmLeads.$inferSelect,
  stage: CrmStage,
  executor: DbExecutor,
): Promise<StageCriterionResult> {
  if (stage.stageKind === 'TRIAGE') {
    return lead.ownerUserId
      ? { satisfied: true, type: 'TRIAGE' }
      : { satisfied: false };
  }

  if (stage.stageKind === 'CLOSING') {
    const readiness = await computeContractReadinessForLead(lead, executor);
    return readiness.isReady
      ? { satisfied: true, type: 'CLOSING' }
      : { satisfied: false };
  }

  if (stage.stageKind !== 'NORMAL') {
    return { satisfied: false };
  }

  if (stage.autoAdvanceTrigger === 'MANUAL_COMPLETE') {
    // Etapas manuais (Raio-X e Follow-up) só avançam quando o produtor
    // conclui a STAGE_TASK correspondente na coluna direita.
    return { satisfied: false };
  }

  if (stage.autoAdvanceTrigger === 'ON_SIGNED_CONTRACT_UPLOAD') {
    const [signedContract] = await executor
      .select({ id: contracts.id })
      .from(contracts)
      .where(
        and(
          eq(contracts.leadId, lead.id),
          eq(contracts.status, 'ASSINADO'),
        ),
      )
      .limit(1);

    return signedContract
      ? { satisfied: true, type: 'SIGNED_CONTRACT' }
      : { satisfied: false };
  }

  const requiresApprovedBudget =
    stage.autoAdvanceTrigger === 'ON_BUDGET_APPROVED' ||
    stage.requireApprovedBudgetToAdvance;
  const requiresBudgetAttachment =
    stage.autoAdvanceTrigger === 'ON_BUDGET_UPLOAD' ||
    stage.requireBudgetToAdvance ||
    requiresApprovedBudget;

  if (!requiresBudgetAttachment) {
    return { satisfied: false };
  }

  const documents = await loadLeadDocumentAutomationSnapshot(lead.id, executor);

  if (requiresApprovedBudget) {
    if (!documents.approvedBudget) {
      return { satisfied: false };
    }

    return {
      satisfied: true,
      type: 'BUDGET_APPROVED',
      budgetVersionNumber: documents.approvedBudget.versionNumber,
      amountCents: documents.approvedBudget.amountCents,
    };
  }

  if (!documents.latestBudget) {
    return { satisfied: false };
  }

  return {
    satisfied: true,
    type: 'BUDGET_UPLOADED',
    budgetVersionNumber: documents.latestBudget.versionNumber,
  };
}

function buildStageCompletionSummary(
  criterion: Exclude<StageCriterionResult, { satisfied: false }>,
  nextStageName: string,
): string {
  if (criterion.type === 'BUDGET_UPLOADED') {
    return `Etapa concluída automaticamente: ${budgetVersionLabel(
      criterion.budgetVersionNumber,
    )} já estava anexado.\nLead avançou automaticamente para ${nextStageName}.`;
  }

  if (criterion.type === 'BUDGET_APPROVED') {
    const approvedValue =
      criterion.amountCents !== null
        ? ` (Valor aprovado: ${formatBrlCents(criterion.amountCents)})`
        : '';
    return `Etapa concluída automaticamente: ${budgetVersionLabel(
      criterion.budgetVersionNumber,
    )} já estava aprovado${approvedValue}.\nLead avançou automaticamente para ${nextStageName}.`;
  }

  if (criterion.type === 'SIGNED_CONTRACT') {
    return `Etapa concluída automaticamente: contrato assinado já estava registrado.\nLead avançou automaticamente para ${nextStageName}.`;
  }

  return `Lead avançou automaticamente para ${nextStageName}.`;
}

async function completeStageTaskWithSummary(
  leadId: string,
  stage: CrmStage,
  actorUserId: string,
  completionSummary: string,
  executor: DbExecutor,
): Promise<string | null> {
  if (!stage.autoTaskEnabled) {
    return null;
  }

  await createStageTask(leadId, stage, actorUserId, executor);
  const openTask = await findOpenStageTask(leadId, stage.id, executor);

  if (!openTask) {
    return null;
  }

  const completedAt = new Date();
  const [completed] = await executor
    .update(crmLeadActivities)
    .set({
      completedAt,
      completedBy: actorUserId,
      completionNotes: completionSummary,
      updatedAt: completedAt,
    })
    .where(
      and(
        eq(crmLeadActivities.id, openTask.id),
        isNull(crmLeadActivities.completedAt),
      ),
    )
    .returning({ id: crmLeadActivities.id });

  return completed?.id ?? null;
}

async function loadLeadRowForUpdate(
  leadId: string,
  executor: DbExecutor,
): Promise<typeof crmLeads.$inferSelect> {
  const [row] = await executor
    .select()
    .from(crmLeads)
    .where(eq(crmLeads.id, leadId))
    .limit(1)
    .for('update');

  if (!row) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }

  return row;
}

async function evaluateAndAdvanceLeadStagesCore(
  leadId: string,
  actorUserId: string,
  executor: DbExecutor,
  maxSteps: number,
): Promise<LeadStageEvaluationResult> {
  const initialLead = await loadLeadRowForUpdate(leadId, executor);
  const initialStage = await getStageById(initialLead.stageId, executor);
  const completedActivityIds: string[] = [];

  let lead = initialLead;
  let current = initialStage;
  let advanced = false;
  let steps = 0;
  let wonEventCode: string | null = null;

  while (steps < maxSteps) {
    if (
      lead.lostAt ||
      current.stageKind === 'WON' ||
      current.stageKind === 'LOST'
    ) {
      break;
    }

    const criterion = await evaluateStageCriterion(lead, current, executor);

    if (!criterion.satisfied) {
      if (current.autoTaskEnabled) {
        await createStageTask(leadId, current, actorUserId, executor);
      }
      break;
    }

    if (criterion.type === 'CLOSING') {
      // O checklist completo deixa o lead pronto para Ganho, mas a conversão
      // é uma ação explícita do usuário (botão "Enviar para ganho").
      if (current.autoTaskEnabled) {
        await createStageTask(leadId, current, actorUserId, executor);
      }
      break;
    }

    const nextStage = await findNextActiveStage(current, executor);

    if (!nextStage || nextStage.stageKind === 'WON') {
      break;
    }

    const completionSummary = buildStageCompletionSummary(
      criterion,
      nextStage.name,
    );
    const completedActivityId = await completeStageTaskWithSummary(
      leadId,
      current,
      actorUserId,
      completionSummary,
      executor,
    );

    if (completedActivityId) {
      completedActivityIds.push(completedActivityId);
    }

    const [updatedLead] = await executor
      .update(crmLeads)
      .set({
        stageId: nextStage.id,
        previousStageId: null,
        lostAt: null,
        updatedAt: new Date(),
      })
      .where(eq(crmLeads.id, leadId))
      .returning();

    if (!updatedLead) {
      throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
    }

    await createStageTask(leadId, nextStage, actorUserId, executor);

    lead = updatedLead;
    current = nextStage;
    advanced = true;
    steps += 1;
  }

  return {
    advanced,
    steps,
    fromStage: initialStage,
    finalStage: current,
    completedActivityIds,
    wonEventCode,
    truncated: steps >= maxSteps,
  };
}

export async function evaluateAndAdvanceLeadStages(
  leadId: string,
  actorUserId: string,
  options: {
    executor?: DbExecutor;
    maxSteps?: number;
  } = {},
): Promise<LeadStageEvaluationResult> {
  const maxSteps = Math.max(
    1,
    options.maxSteps ?? DEFAULT_STAGE_EVALUATION_MAX_STEPS,
  );

  if (options.executor) {
    return evaluateAndAdvanceLeadStagesCore(
      leadId,
      actorUserId,
      options.executor,
      maxSteps,
    );
  }

  return db.transaction((tx) =>
    evaluateAndAdvanceLeadStagesCore(leadId, actorUserId, tx, maxSteps),
  );
}

export async function evaluateAndAdvanceLeadsForClientPerson(
  clientPersonId: string,
  actorUserId: string,
): Promise<void> {
  const rows = await db
    .select({ id: crmLeads.id })
    .from(crmLeads)
    .innerJoin(crmStages, eq(crmStages.id, crmLeads.stageId))
    .where(
      and(
        eq(crmLeads.clientPersonId, clientPersonId),
        isNull(crmLeads.lostAt),
        ne(crmStages.stageKind, 'WON'),
        ne(crmStages.stageKind, 'LOST'),
      ),
    );

  for (const row of rows) {
    await evaluateAndAdvanceLeadStages(row.id, actorUserId);
  }
}

function documentVersionLabel(document: CrmLeadDocument): string {
  const kind = document.kind === 'BUDGET' ? 'Orçamento' : 'Projeto';
  return `${kind} Versão ${String(document.versionNumber).padStart(2, '0')}`;
}

function joinNoteParts(...parts: Array<string | null>): string | null {
  const filtered = parts.filter((part): part is string => Boolean(part?.trim()));
  return filtered.length > 0 ? filtered.join('\n\n') : null;
}

export async function applyDocumentUploadAutomation(
  leadId: string,
  document: CrmLeadDocument,
  actor: CrmActor,
): Promise<CrmStage | null> {
  const title = `${documentVersionLabel(document)} anexado`;

  const evaluation = await db.transaction(async (tx) => {
    const result = await evaluateAndAdvanceLeadStages(leadId, actor.userId, {
      executor: tx,
    });

    if (!result.advanced) {
      await addSystemNote(
        leadId,
        title,
        joinNoteParts(document.notes),
        actor.userId,
        tx,
      );
    }

    return result;
  });

  return evaluation.advanced ? evaluation.finalStage : null;
}

export async function applyDocumentApprovalAutomation(
  leadId: string,
  document: CrmLeadDocument,
  actor: CrmActor,
): Promise<CrmStage | null> {
  const title = `${documentVersionLabel(document)} aprovado`;
  const amountDescription =
    document.kind === 'BUDGET' && document.amountCents !== null
      ? `Valor aprovado: ${formatBrlCents(document.amountCents)}`
      : null;

  const evaluation = await db.transaction(async (tx) => {
    const result = await evaluateAndAdvanceLeadStages(leadId, actor.userId, {
      executor: tx,
    });

    if (!result.advanced) {
      await addSystemNote(
        leadId,
        title,
        joinNoteParts(amountDescription),
        actor.userId,
        tx,
      );
    }

    return result;
  });

  return evaluation.advanced ? evaluation.finalStage : null;
}

async function countBudgets(
  leadId: string,
): Promise<{ total: number; approved: number }> {
  const [totalRow] = await db
    .select({ value: count() })
    .from(crmLeadDocuments)
    .where(
      and(
        eq(crmLeadDocuments.leadId, leadId),
        eq(crmLeadDocuments.kind, 'BUDGET'),
      ),
    );

  const [approvedRow] = await db
    .select({ value: count() })
    .from(crmLeadDocuments)
    .where(
      and(
        eq(crmLeadDocuments.leadId, leadId),
        eq(crmLeadDocuments.kind, 'BUDGET'),
        eq(crmLeadDocuments.isApproved, true),
      ),
    );

  return {
    total: totalRow?.value ?? 0,
    approved: approvedRow?.value ?? 0,
  };
}

function buildContractItem(
  key: string,
  label: string,
  satisfied: boolean,
  category: 'CLIENT' | 'EVENT',
): CrmContractReadinessItem {
  return { key, label, satisfied, category };
}

function hasFullAddress(person: PersonCore | null): boolean {
  return Boolean(
    person?.addressStreet &&
      person.addressNeighborhood &&
      person.addressStateId &&
      person.addressCityId,
  );
}

export function buildContractReadiness(input: {
  eventName: string;
  expectedEventAt: Date | string | null;
  eventDurationMinutes: number | null;
  venueId: string | null;
  contractPartyType: string | null;
  client: PersonCore | null;
  clientPendingViaAgency: boolean;
  hasApprovedBudget: boolean;
  hasProject: boolean;
}): CrmContractReadiness {
  const items: CrmContractReadinessItem[] = [];
  const client = input.client;
  const pending = input.clientPendingViaAgency || !client;

  let partyType: 'PF' | 'PJ' | null = null;
  let requiresPartyChoice = false;

  if (pending || !client) {
    items.push(
      buildContractItem(
        'client_data',
        pending
          ? 'Aguardando vínculo do cliente (assessoria/dados temporários) para completar o cadastro definitivo'
          : 'Vincular/Completar o cadastro definitivo do cliente',
        false,
        'CLIENT',
      ),
    );
  } else if (client.isPf && client.isPj) {
    if (input.contractPartyType === 'PF' || input.contractPartyType === 'PJ') {
      partyType = input.contractPartyType;
    } else {
      requiresPartyChoice = true;
      items.push(
        buildContractItem(
          'contract_party_type',
          'Definir o contrato como Pessoa Física (PF) ou Pessoa Jurídica (PJ)',
          false,
          'CLIENT',
        ),
      );
    }
  } else if (client.isPf) {
    partyType = 'PF';
  } else if (client.isPj) {
    partyType = 'PJ';
  }

  if (partyType === 'PF' && client) {
    items.push(
      buildContractItem('client_name', 'Nome do cliente', Boolean(client.name), 'CLIENT'),
      buildContractItem('client_cpf', 'CPF do cliente', Boolean(client.cpf), 'CLIENT'),
      buildContractItem(
        'client_address',
        'Endereço completo do cliente',
        hasFullAddress(client),
        'CLIENT',
      ),
      buildContractItem(
        'client_phone',
        'Telefone do cliente',
        client.phones.length > 0,
        'CLIENT',
      ),
      buildContractItem('client_email', 'E-mail do cliente', Boolean(client.email), 'CLIENT'),
    );
  } else if (partyType === 'PJ' && client) {
    items.push(
      buildContractItem(
        'client_legal_name',
        'Razão social',
        Boolean(client.legalName),
        'CLIENT',
      ),
      buildContractItem('client_cnpj', 'CNPJ', Boolean(client.cnpj), 'CLIENT'),
      buildContractItem(
        'client_address',
        'Endereço completo',
        hasFullAddress(client),
        'CLIENT',
      ),
      buildContractItem(
        'client_legal_rep_name',
        'Nome completo do Representante Legal',
        Boolean(client.legalRepName),
        'CLIENT',
      ),
      buildContractItem(
        'client_legal_rep_cpf',
        'CPF do Representante Legal',
        Boolean(client.legalRepCpf),
        'CLIENT',
      ),
      buildContractItem(
        'client_legal_rep_email',
        'E-mail do representante legal',
        Boolean(client.legalRepEmail),
        'CLIENT',
      ),
      buildContractItem(
        'client_legal_rep_phone',
        'Telefone do representante legal',
        Boolean(client.legalRepPhone),
        'CLIENT',
      ),
    );
  }

  items.push(
    buildContractItem(
      'event_datetime',
      'Data e hora do evento',
      Boolean(input.expectedEventAt),
      'EVENT',
    ),
    buildContractItem(
      'event_duration',
      'Duração do evento',
      Boolean(input.eventDurationMinutes && input.eventDurationMinutes > 0),
      'EVENT',
    ),
    buildContractItem(
      'event_name',
      'Nome do evento',
      Boolean(input.eventName.trim()),
      'EVENT',
    ),
    buildContractItem('event_venue', 'Local do evento', Boolean(input.venueId), 'EVENT'),
    buildContractItem(
      'approved_budget',
      'Orçamento aprovado',
      input.hasApprovedBudget,
      'EVENT',
    ),
    buildContractItem('project', 'Projeto anexado', input.hasProject, 'EVENT'),
  );

  const isReady =
    !requiresPartyChoice && items.length > 0 && items.every((item) => item.satisfied);

  return {
    isReady,
    partyType,
    requiresPartyChoice,
    items,
  };
}

function syncContractPartyType(
  client: PersonCore | null,
  requested: 'PF' | 'PJ' | null,
): 'PF' | 'PJ' | null {
  if (!client) {
    return requested;
  }

  if (client.isPf && !client.isPj) {
    return 'PF';
  }

  if (!client.isPf && client.isPj) {
    return 'PJ';
  }

  return requested;
}

// ---------------------------------------------------------------------------
// Lead read
// ---------------------------------------------------------------------------

async function loadLeadRow(
  leadId: string,
  executor: DbExecutor = db,
): Promise<typeof crmLeads.$inferSelect> {
  const [row] = await executor
    .select()
    .from(crmLeads)
    .where(eq(crmLeads.id, leadId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }

  return row;
}

async function loadReference(
  table:
    | typeof crmLeadSources
    | typeof crmEventTypes
    | typeof crmLossReasons,
  id: string | null,
): Promise<CrmReferenceItem | null> {
  if (!id) {
    return null;
  }

  if (table === crmLeadSources) {
    const [row] = await db
      .select()
      .from(crmLeadSources)
      .where(eq(crmLeadSources.id, id))
      .limit(1);
    return row ? toRef(row) : null;
  }

  if (table === crmEventTypes) {
    const [row] = await db
      .select()
      .from(crmEventTypes)
      .where(eq(crmEventTypes.id, id))
      .limit(1);
    return row ? toRef(row) : null;
  }

  const [row] = await db
    .select()
    .from(crmLossReasons)
    .where(eq(crmLossReasons.id, id))
    .limit(1);
  return row ? toRef(row) : null;
}

async function loadEventComplexity(
  id: string | null,
): Promise<CrmEventComplexity | null> {
  if (!id) return null;
  const [row] = await db
    .select()
    .from(crmEventComplexities)
    .where(eq(crmEventComplexities.id, id))
    .limit(1);
  return row ? toCrmEventComplexity(row) : null;
}

async function loadEventLines(leadId: string): Promise<CrmReferenceItem[]> {
  const rows = await db
    .select({ line: crmEventLines })
    .from(crmLeadEventLines)
    .innerJoin(crmEventLines, eq(crmEventLines.id, crmLeadEventLines.eventLineId))
    .where(eq(crmLeadEventLines.leadId, leadId))
    .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name));

  return rows.map((row) => toRef(row.line));
}

async function loadActivities(leadId: string): Promise<CrmLeadActivity[]> {
  const rows = await db
    .select({
      activity: crmLeadActivities,
      stageName: crmStages.name,
    })
    .from(crmLeadActivities)
    .leftJoin(crmStages, eq(crmStages.id, crmLeadActivities.stageId))
    .where(eq(crmLeadActivities.leadId, leadId))
    .orderBy(desc(crmLeadActivities.seq), desc(crmLeadActivities.createdAt));

  const userMap = await loadUserCores(
    rows.flatMap((row) => [
      ...(row.activity.createdBy ? [row.activity.createdBy] : []),
      ...(row.activity.completedBy ? [row.activity.completedBy] : []),
    ]),
  );

  return rows.map(({ activity, stageName }) => ({
    id: activity.id,
    leadId: activity.leadId,
    seq: activity.seq,
    activityType: activity.activityType as CrmLeadActivity['activityType'],
    stageId: activity.stageId,
    stageName,
    title: activity.title,
    description: activity.description,
    dueAt: activity.dueAt?.toISOString() ?? null,
    completedAt: activity.completedAt?.toISOString() ?? null,
    completedBy: activity.completedBy,
    completedByName: activity.completedBy
      ? (() => {
          const user = userMap.get(activity.completedBy);
          return user ? toUserSummary(user).name : null;
        })()
      : null,
    completionNotes: activity.completionNotes,
    requireObservation: activity.requireObservation,
    createdBy: activity.createdBy,
    createdByName: activity.createdBy
      ? (() => {
          const user = userMap.get(activity.createdBy);
          return user ? toUserSummary(user).name : null;
        })()
      : null,
    createdAt: activity.createdAt.toISOString(),
    updatedAt: activity.updatedAt.toISOString(),
  }));
}

export async function getLeadDetail(
  leadId: string,
  actor: CrmActor,
): Promise<CrmLead> {
  const row = await loadLeadRow(leadId);
  const stage = await getStageById(row.stageId);
  const [
    ownerMap,
    client,
    agency,
    eventLines,
    documents,
    activities,
    activeContracts,
    collaboratorIds,
    linkedEvent,
    lifecycle,
  ] = await Promise.all([
    loadUserCores(row.ownerUserId ? [row.ownerUserId] : []),
    loadPersonCore(row.clientPersonId),
    loadPersonCore(row.agencyPersonId),
    loadEventLines(row.id),
    listLeadDocuments(row.id),
    loadActivities(row.id),
    getActiveContractSummaries([row.id], actor),
    getLeadCollaboratorIds(row.id),
    getLinkedEventForLead(row.id),
    getLeadLifecycle(row.id),
  ]);

  const owner = row.ownerUserId ? (ownerMap.get(row.ownerUserId) ?? null) : null;
  const collaboratorMap = await getLeadCollaborators([row.id]);
  const collaborators = collaboratorMap.get(row.id) ?? [];

  const [leadSource, eventType, eventComplexity, lossReason, venue] =
    await Promise.all([
      loadReference(crmLeadSources, row.leadSourceId),
      loadReference(crmEventTypes, row.eventTypeId),
      loadEventComplexity(row.eventComplexityId),
      loadReference(crmLossReasons, row.lossReasonId),
      loadVenueSummary(row.venueId),
    ]);

  const productionPeople = await loadPersonCores(
    [row.djPersonId, row.vjPersonId, row.bandPersonId].filter(
      (personId): personId is string => Boolean(personId),
    ),
  );

  const hasProject = documents.some((document) => document.kind === 'PROJECT');
  const hasApprovedBudget = documents.some(
    (document) => document.kind === 'BUDGET' && document.isApproved,
  );

  const contractReadiness = buildContractReadiness({
    eventName: row.eventName,
    expectedEventAt: row.expectedEventAt,
    eventDurationMinutes: row.eventDurationMinutes,
    venueId: row.venueId,
    contractPartyType: row.contractPartyType,
    client,
    clientPendingViaAgency: row.clientPendingViaAgency,
    hasApprovedBudget,
    hasProject,
  });
  const isLockedForEditing = stage.stageKind === 'WON';
  const canMarkAsWon =
    stage.stageKind === 'CLOSING' &&
    !row.lostAt &&
    !isLockedForEditing &&
    contractReadiness.isReady;

  return {
    id: row.id,
    leadNumber: row.leadNumber,
    leadCode: formatLeadCode(row.leadNumber),
    stage: stageToRef(stage),
    previousStageId: row.previousStageId,
    owner: owner ? toUserSummary(owner) : null,
    eventName: row.eventName,
    leadSource,
    eventType,
    eventComplexityId: row.eventComplexityId,
    eventComplexity,
    agency: agency ? toPersonSummary(agency) : null,
    client: client ? toPersonSummary(client) : null,
    clientPendingViaAgency: row.clientPendingViaAgency,
    tempClientName: row.tempClientName,
    tempClientPhone: row.tempClientPhone,
    tempClientEmail: row.tempClientEmail,
    clientBudgetCents: row.clientBudgetCents,
    contractPartyType:
      row.contractPartyType === 'PF' || row.contractPartyType === 'PJ'
        ? row.contractPartyType
        : null,
    venue,
    expectedEventAt: row.expectedEventAt?.toISOString() ?? null,
    eventDurationMinutes: row.eventDurationMinutes,
    estimatedValueCents: row.estimatedValueCents,
    notes: row.notes,
    wonAt: row.wonAt?.toISOString() ?? null,
    lostAt: row.lostAt?.toISOString() ?? null,
    lossReason,
    lossNotes: row.lossNotes,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    video: row.video,
    pisoLightWay: row.pisoLightWay,
    pixelLine: row.pixelLine,
    djPersonId: row.djPersonId,
    djName: row.djName,
    djPersonType: productionPersonTypeFromFlags(
      row.djPersonId ? productionPeople.get(row.djPersonId) : null,
    ),
    vjPersonId: row.vjPersonId,
    vjName: row.vjName,
    vjPersonType: productionPersonTypeFromFlags(
      row.vjPersonId ? productionPeople.get(row.vjPersonId) : null,
    ),
    bandPersonId: row.bandPersonId,
    bandName: row.bandName,
    bandPersonType: productionPersonTypeFromFlags(
      row.bandPersonId ? productionPeople.get(row.bandPersonId) : null,
    ),
    eventLines,
    collaborators,
    canEdit: stage.stageKind !== 'WON' && canEditLead(actor, row, collaboratorIds),
    isLockedWon: stage.stageKind === 'WON',
    isLockedForEditing,
    canMarkAsWon,
    documents: {
      budgets: documents.filter((document) => document.kind === 'BUDGET'),
      projects: documents.filter((document) => document.kind === 'PROJECT'),
    },
    activities,
    contractReadiness,
    activeContract: activeContracts.get(row.id) ?? null,
    linkedEvent,
    lifecycleStatus: lifecycle.lifecycleStatus,
    lifecycleLabel: lifecycle.lifecycleLabel,
    lifecycleTone: lifecycle.lifecycleTone,
    tags: lifecycle.tags,
  };
}

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

type BoardLeadRow = {
  id: string;
  leadNumber: number;
  stageId: string;
  ownerUserId: string | null;
  eventName: string;
  eventComplexityId: string | null;
  clientPersonId: string | null;
  agencyPersonId: string | null;
  clientPendingViaAgency: boolean;
  tempClientName: string | null;
  tempClientPhone: string | null;
  tempClientEmail: string | null;
  clientBudgetCents: number | null;
  contractPartyType: string | null;
  venueId: string | null;
  expectedEventAt: Date | null;
  eventDurationMinutes: number | null;
  estimatedValueCents: number | null;
  wonAt: Date | null;
  lostAt: Date | null;
  updatedAt: Date;
  stageKind: string;
};

const BOARD_CARD_VALUE_SQL = sql<number>`coalesce(
  (
    select ${crmLeadDocuments.amountCents}
    from ${crmLeadDocuments}
    where ${crmLeadDocuments.leadId} = ${crmLeads.id}
      and ${crmLeadDocuments.kind} = 'BUDGET'
      and ${crmLeadDocuments.isApproved} = true
    order by ${crmLeadDocuments.versionNumber} desc
    limit 1
  ),
  (
    select ${crmLeadDocuments.amountCents}
    from ${crmLeadDocuments}
    where ${crmLeadDocuments.leadId} = ${crmLeads.id}
      and ${crmLeadDocuments.kind} = 'BUDGET'
    order by ${crmLeadDocuments.versionNumber} desc
    limit 1
  ),
  ${crmLeads.estimatedValueCents},
  0
)`;

async function loadBoardCards(
  rows: BoardLeadRow[],
  actor: CrmActor,
): Promise<CrmBoardCard[]> {
  const leadIds = rows.map((row) => row.id);
  const personIds = [
    ...new Set(
      rows.flatMap((row) => [
        ...(row.clientPersonId ? [row.clientPersonId] : []),
        ...(row.agencyPersonId ? [row.agencyPersonId] : []),
      ]),
    ),
  ];

  const [
    personMap,
    ownerMap,
    complexityRows,
    documentSummaries,
    stageTasks,
    activeContracts,
    collaboratorMap,
    linkedEvents,
    lifecycleByLead,
  ] = await Promise.all([
    loadPersonCores(personIds),
    loadUserCores(
      rows
        .map((row) => row.ownerUserId)
        .filter((id): id is string => Boolean(id)),
    ),
    (() => {
      const ids = [
        ...new Set(
          rows
            .map((row) => row.eventComplexityId)
            .filter((id): id is string => Boolean(id)),
        ),
      ];
      if (ids.length === 0) return Promise.resolve([]);
      return db
        .select({ id: crmEventComplexities.id, name: crmEventComplexities.name })
        .from(crmEventComplexities)
        .where(inArray(crmEventComplexities.id, ids));
    })(),
    leadIds.length > 0
      ? db
          .select({
            leadId: crmLeadDocuments.leadId,
            kind: crmLeadDocuments.kind,
            amountCents: crmLeadDocuments.amountCents,
            isApproved: crmLeadDocuments.isApproved,
            versionNumber: crmLeadDocuments.versionNumber,
          })
          .from(crmLeadDocuments)
          .where(inArray(crmLeadDocuments.leadId, leadIds))
      : Promise.resolve([]),
    leadIds.length > 0
      ? db
          .select({
            leadId: crmLeadActivities.leadId,
            stageId: crmLeadActivities.stageId,
            dueAt: crmLeadActivities.dueAt,
            completedAt: crmLeadActivities.completedAt,
            seq: crmLeadActivities.seq,
            createdAt: crmLeadActivities.createdAt,
          })
          .from(crmLeadActivities)
          .where(
            and(
              eq(crmLeadActivities.activityType, 'STAGE_TASK'),
              inArray(crmLeadActivities.leadId, leadIds),
            ),
          )
          .orderBy(desc(crmLeadActivities.seq))
      : Promise.resolve([]),
    getActiveContractSummaries(leadIds, actor),
    getLeadCollaborators(leadIds),
    getLinkedEventSummaries(leadIds),
    loadLeadLifecycles(leadIds),
  ]);

  const complexityNameById = new Map(
    complexityRows.map((row) => [row.id, row.name]),
  );
  const documentsByLead = new Map<string, DocumentSummary[]>();
  for (const document of documentSummaries) {
    const list = documentsByLead.get(document.leadId) ?? [];
    list.push({
      leadId: document.leadId,
      kind: document.kind as DocumentSummary['kind'],
      amountCents: document.amountCents,
      isApproved: document.isApproved,
      versionNumber: document.versionNumber,
    });
    documentsByLead.set(document.leadId, list);
  }

  const stageTasksByLeadStage = new Map<
    string,
    { open: boolean; dueAt: Date | null; completed: boolean }
  >();

  for (const task of stageTasks) {
    if (!task.stageId) continue;

    const key = `${task.leadId}:${task.stageId}`;
    const current = stageTasksByLeadStage.get(key);

    if (!current) {
      stageTasksByLeadStage.set(key, {
        open: task.completedAt === null,
        dueAt: task.dueAt,
        completed: task.completedAt !== null,
      });
    }
  }

  return rows.map((row) => {
    const client = row.clientPersonId ? personMap.get(row.clientPersonId) ?? null : null;
    const documents = documentsByLead.get(row.id) ?? [];
    const budgets = documents.filter((document) => document.kind === 'BUDGET');
    const hasApprovedBudget = budgets.some((document) => document.isApproved);
    const hasProject = documents.some((document) => document.kind === 'PROJECT');
    const approvedBudget = budgets.find((document) => document.isApproved);
    const latestBudget = [...budgets].sort(
      (a, b) => b.versionNumber - a.versionNumber,
    )[0];
    const readiness = buildContractReadiness({
      eventName: row.eventName,
      expectedEventAt: row.expectedEventAt,
      eventDurationMinutes: row.eventDurationMinutes,
      venueId: row.venueId,
      contractPartyType: row.contractPartyType,
      client,
      clientPendingViaAgency: row.clientPendingViaAgency,
      hasApprovedBudget,
      hasProject,
    });
    const task = stageTasksByLeadStage.get(`${row.id}:${row.stageId}`);
    const owner = row.ownerUserId ? (ownerMap.get(row.ownerUserId) ?? null) : null;
    const collaborators = collaboratorMap.get(row.id) ?? [];
    const isLockedForEditing = row.stageKind === 'WON';
    const canMarkAsWon =
      row.stageKind === 'CLOSING' &&
      !row.lostAt &&
      !isLockedForEditing &&
      readiness.isReady;

    const lifecycle = lifecycleByLead.get(row.id);
    let taskStatus: CrmBoardCard['taskStatus'] = 'READY';
    let taskDueAt: string | null = null;

    if (task?.open) {
      taskStatus =
        task.dueAt && task.dueAt.getTime() < Date.now() ? 'OVERDUE' : 'PENDING';
      taskDueAt = task.dueAt?.toISOString() ?? null;
    } else if (task?.completed) {
      taskStatus = 'COMPLETED';
    }

    return {
      id: row.id,
      leadNumber: row.leadNumber,
      leadCode: formatLeadCode(row.leadNumber),
      stageId: row.stageId,
      eventName: row.eventName,
      eventComplexityId: row.eventComplexityId,
      eventComplexityName: row.eventComplexityId
        ? (complexityNameById.get(row.eventComplexityId) ?? null)
        : null,
      client: client ? toPersonSummary(client) : null,
      tempClientName: row.tempClientName,
      tempClientPhone: row.tempClientPhone,
      tempClientEmail: row.tempClientEmail,
      clientBudgetCents: row.clientBudgetCents,
      agency:
        row.agencyPersonId && personMap.get(row.agencyPersonId)
          ? toPersonSummary(personMap.get(row.agencyPersonId) as PersonCore)
          : null,
      clientPendingViaAgency: row.clientPendingViaAgency,
      expectedEventAt: row.expectedEventAt?.toISOString() ?? null,
      estimatedValueCents: row.estimatedValueCents,
      latestBudgetAmountCents:
        approvedBudget?.amountCents ??
        latestBudget?.amountCents ??
        row.estimatedValueCents ??
        null,
      owner: owner ? toUserSummary(owner) : null,
      collaborators,
      canEdit:
        row.stageKind !== 'WON' &&
        canEditLead(
          actor,
          { ownerUserId: row.ownerUserId },
          collaborators.map((collaborator) => collaborator.id),
        ),
      isLockedWon: row.stageKind === 'WON',
      isLockedForEditing,
      canMarkAsWon,
      taskStatus,
      taskDueAt,
      pendingChecklistItems: readiness.items.filter((item) => !item.satisfied).length,
      activeContract: activeContracts.get(row.id) ?? null,
      linkedEvent: linkedEvents.get(row.id) ?? null,
      lifecycleStatus: lifecycle?.lifecycleStatus ?? 'LEAD_EVOLVING',
      lifecycleLabel: lifecycle?.lifecycleLabel ?? 'Lead evoluindo',
      lifecycleTone: lifecycle?.lifecycleTone ?? 'zinc',
      tags: lifecycle?.tags ?? {
        contractPending: !(activeContracts.get(row.id)?.status === 'ASSINADO'),
        teamPending: true,
        equipmentRevision: false,
      },
      isLost: Boolean(row.lostAt) || row.stageKind === 'LOST',
      wonAt: row.wonAt?.toISOString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

export async function getCrmBoard(
  query: CrmBoardQuery,
  actor: CrmActor,
): Promise<CrmBoardResponse> {
  const includeLost = query.includeLost ?? false;
  const includeWon = query.includeWon ?? false;
  const overdueTasksOnly = query.overdueTasksOnly ?? false;
  const limit = query.limit ?? 10;
  const offset = query.offset ?? 0;
  const boardClient = alias(people, 'board_client');
  const boardAgency = alias(people, 'board_agency');

  const conditions: SQL[] = [];
  const visibility = leadVisibilityCondition(actor);

  if (visibility) {
    conditions.push(visibility);
  }

  if (!includeLost) {
    conditions.push(ne(crmStages.stageKind, 'LOST'), isNull(crmLeads.lostAt));
  }

  if (!includeWon) {
    conditions.push(ne(crmStages.stageKind, 'WON'), isNull(crmLeads.wonAt));
  }

  if (query.scope === 'MINE') {
    conditions.push(eq(crmLeads.ownerUserId, actor.userId));
  } else if (query.scope === 'COLLAB') {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(crmLeadCollaborators)
          .where(
            and(
              eq(crmLeadCollaborators.leadId, crmLeads.id),
              eq(crmLeadCollaborators.userId, actor.userId),
            ),
          ),
      ),
    );
  }

  if (
    query.ownerUserId &&
    (hasCrmViewAll(actor) || query.ownerUserId === actor.userId)
  ) {
    conditions.push(eq(crmLeads.ownerUserId, query.ownerUserId));
  }

  if (query.leadSourceId) {
    conditions.push(eq(crmLeads.leadSourceId, query.leadSourceId));
  }

  if (query.eventTypeId) {
    conditions.push(eq(crmLeads.eventTypeId, query.eventTypeId));
  }

  if (overdueTasksOnly) {
    conditions.push(
      sql`exists (
        select 1
        from ${crmLeadActivities} as overdue_task
        where overdue_task.lead_id = ${crmLeads.id}
          and overdue_task.activity_type = 'STAGE_TASK'
          and overdue_task.stage_id = ${crmLeads.stageId}
          and overdue_task.completed_at is null
          and overdue_task.due_at < now()
          and overdue_task.seq = (
            select max(latest_task.seq)
            from ${crmLeadActivities} as latest_task
            where latest_task.lead_id = ${crmLeads.id}
              and latest_task.activity_type = 'STAGE_TASK'
              and latest_task.stage_id = ${crmLeads.stageId}
          )
      )`,
    );
  }

  if (query.q) {
    const pattern = `%${query.q}%`;
    const searchConditions: SQL[] = [
      ilike(crmLeads.leadCode, pattern),
      leadCodeSearchSql(query.q, crmLeads.leadCode),
      ilike(crmLeads.eventName, pattern),
      ilike(crmLeads.tempClientName, pattern),
      ilike(boardClient.name, pattern),
      ilike(boardClient.tradeName, pattern),
      ilike(boardClient.legalName, pattern),
      ilike(boardAgency.name, pattern),
      ilike(boardAgency.tradeName, pattern),
      ilike(boardAgency.legalName, pattern),
    ];

    const search = or(...searchConditions);

    if (search) {
      conditions.push(search);
    }
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const stageConditions: SQL[] = [eq(crmStages.isActive, true)];

  if (!includeLost) {
    stageConditions.push(ne(crmStages.stageKind, 'LOST'));
  }

  if (!includeWon) {
    stageConditions.push(ne(crmStages.stageKind, 'WON'));
  }

  const stageRows = await db
    .select()
    .from(crmStages)
    .where(and(...stageConditions))
    .orderBy(asc(crmStages.sortOrder), asc(crmStages.name));

  const targetStages = query.stageId
    ? stageRows.filter((stage) => stage.id === query.stageId)
    : stageRows;

  const baseFrom = () =>
    db
      .select({
        stageId: crmLeads.stageId,
        totalCount: count(),
        totalValue: sql<number>`coalesce(sum(${BOARD_CARD_VALUE_SQL}), 0)`,
      })
      .from(crmLeads)
      .innerJoin(crmStages, eq(crmStages.id, crmLeads.stageId))
      .leftJoin(boardClient, eq(boardClient.id, crmLeads.clientPersonId))
      .leftJoin(boardAgency, eq(boardAgency.id, crmLeads.agencyPersonId));

  const countRows = await baseFrom()
    .where(where)
    .groupBy(crmLeads.stageId);

  const statsByStage = new Map<
    string,
    { totalCount: number; totalValue: number }
  >();

  for (const row of countRows) {
    statsByStage.set(row.stageId, {
      totalCount: Number(row.totalCount),
      totalValue: Number(row.totalValue ?? 0),
    });
  }

  const boardRows = await Promise.all(
    targetStages.map(async (stage) => {
      const stageConditions: SQL[] = [
        ...conditions,
        eq(crmLeads.stageId, stage.id),
      ];
      if (stage.stageKind !== 'LOST') {
        stageConditions.push(isNull(crmLeads.lostAt));
      }
      const rows = await db
        .select({
          id: crmLeads.id,
          leadNumber: crmLeads.leadNumber,
          stageId: crmLeads.stageId,
          ownerUserId: crmLeads.ownerUserId,
          eventName: crmLeads.eventName,
          eventComplexityId: crmLeads.eventComplexityId,
          clientPersonId: crmLeads.clientPersonId,
          agencyPersonId: crmLeads.agencyPersonId,
          clientPendingViaAgency: crmLeads.clientPendingViaAgency,
          tempClientName: crmLeads.tempClientName,
          tempClientPhone: crmLeads.tempClientPhone,
          tempClientEmail: crmLeads.tempClientEmail,
          clientBudgetCents: crmLeads.clientBudgetCents,
          contractPartyType: crmLeads.contractPartyType,
          venueId: crmLeads.venueId,
          expectedEventAt: crmLeads.expectedEventAt,
          eventDurationMinutes: crmLeads.eventDurationMinutes,
          estimatedValueCents: crmLeads.estimatedValueCents,
          wonAt: crmLeads.wonAt,
          lostAt: crmLeads.lostAt,
          updatedAt: crmLeads.updatedAt,
          stageKind: crmStages.stageKind,
        })
        .from(crmLeads)
        .innerJoin(crmStages, eq(crmStages.id, crmLeads.stageId))
        .leftJoin(boardClient, eq(boardClient.id, crmLeads.clientPersonId))
        .leftJoin(boardAgency, eq(boardAgency.id, crmLeads.agencyPersonId))
        .where(and(...stageConditions))
        .orderBy(
          codeExactOrderSql(query.q, crmLeads.leadCode, 'lead'),
          desc(crmLeads.updatedAt),
        )
        .limit(limit)
        .offset(offset);

      return { stageId: stage.id, rows };
    }),
  );

  const allRows = boardRows.flatMap((entry) => entry.rows);
  const allCards = await loadBoardCards(allRows, actor);
  const cardsByStage = new Map<string, CrmBoardCard[]>();

  for (const card of allCards) {
    const list = cardsByStage.get(card.stageId) ?? [];
    list.push(card);
    cardsByStage.set(card.stageId, list);
  }

  const columns: CrmBoardStageColumn[] = targetStages.map((stage) => {
    const items = cardsByStage.get(stage.id) ?? [];
    const stats = statsByStage.get(stage.id);
    const totalCount = stats?.totalCount ?? 0;
    const totalValue = stats?.totalValue ?? 0;

    return {
      stage: toCrmStage(stage),
      stageId: stage.id,
      totalCount,
      totalValue,
      hasMore: offset + items.length < totalCount,
      items,
    };
  });

  const owners = await listOwnerSummaries();

  return {
    stages: stageRows.map(toCrmStage),
    columns,
    cards: allCards,
    owners,
  };
}

export async function getCrmOptions(): Promise<CrmOptionsResponse> {
  const [stageRows, sources, lines, types, complexities, losses, owners] =
    await Promise.all([
      db
        .select()
        .from(crmStages)
        .orderBy(asc(crmStages.sortOrder), asc(crmStages.name)),
      db
        .select()
        .from(crmLeadSources)
        .orderBy(asc(crmLeadSources.sortOrder), asc(crmLeadSources.name)),
      db
        .select()
        .from(crmEventLines)
        .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name)),
      db
        .select()
        .from(crmEventTypes)
        .orderBy(asc(crmEventTypes.sortOrder), asc(crmEventTypes.name)),
      db
        .select()
        .from(crmEventComplexities)
        .where(eq(crmEventComplexities.isActive, true))
        .orderBy(
          asc(crmEventComplexities.sortOrder),
          asc(crmEventComplexities.name),
        ),
      db
        .select()
        .from(crmLossReasons)
        .orderBy(asc(crmLossReasons.sortOrder), asc(crmLossReasons.name)),
      listOwnerSummaries(),
    ]);

  return {
    stages: stageRows.map(toCrmStage),
    leadSources: sources.map(toRef).sort(compareCrmReferenceNamesPtBr),
    eventLines: lines.map(toRef).sort(compareCrmReferenceNamesPtBr),
    eventTypes: types.map(toRef).sort(compareCrmReferenceNamesPtBr),
    eventComplexities: complexities.map(toCrmEventComplexity),
    lossReasons: losses.map(toRef).sort(compareCrmReferenceNamesPtBr),
    owners,
  };
}

// ---------------------------------------------------------------------------
// Lead write
// ---------------------------------------------------------------------------

export async function createLead(
  input: CrmLeadCreateRequest,
  actor: CrmActor,
): Promise<CrmLead> {
  let ownerUserId = input.ownerUserId;

  if (!hasCrmViewAll(actor)) {
    if (ownerUserId && ownerUserId !== actor.userId) {
      throw new HttpError(
        403,
        'CRM_LEAD_OWNER_FORBIDDEN',
        'Sem a permissão "Ver leads e eventos de outras pessoas", você só pode criar leads atribuídos a você mesmo.',
      );
    }

    ownerUserId = actor.userId;
  }

  if (ownerUserId) await assertUserExists(ownerUserId);

  if (input.leadSourceId) await assertLeadSourceExists(input.leadSourceId);
  await assertEventTypeExists(input.eventTypeId);
  await assertEventComplexityAssignable(input.eventComplexityId);
  if (input.venueId) await assertVenueExists(input.venueId);
  assertSingleEventLineSelection(input.eventLineIds);
  await assertEventLinesExist(input.eventLineIds);

  const [stage, client] = await Promise.all([
    resolveInitialStage(Boolean(ownerUserId)),
    loadPersonCore(input.clientPersonId),
  ]);

  if (input.agencyPersonId) {
    const agency = await loadPersonCore(input.agencyPersonId);
    if (!agency) {
      throw new HttpError(400, 'INVALID_AGENCY', 'Assessoria inválida.');
    }
  }

  if (input.clientPendingViaAgency && !input.agencyPersonId) {
    throw new HttpError(
      400,
      'AGENCY_REQUIRED',
      'Informe a assessoria quando o lead não possuir dados do cliente.',
    );
  }

  if (input.clientPersonId && !client) {
    throw new HttpError(400, 'INVALID_CLIENT', 'Cliente inválido.');
  }

  if (!input.clientPersonId && !input.clientPendingViaAgency) {
    const hasTempName = Boolean(input.tempClientName?.trim());
    const hasTempContact = Boolean(
      input.tempClientPhone?.trim() || input.tempClientEmail?.trim(),
    );

    if (!hasTempName || !hasTempContact) {
      throw new HttpError(
        400,
        'CLIENT_REQUIRED',
        'Vincule um cliente cadastrado ou informe nome temporário e telefone/e-mail do cliente.',
      );
    }
  }

  const contractPartyType = syncContractPartyType(client, input.contractPartyType);
  const clearTempClient = Boolean(input.clientPersonId) && !input.clientPendingViaAgency;
  const [djLink, vjLink, bandLink] = await Promise.all([
    resolveProductionPersonLink(db, 'dj', {
      personId: input.djPersonId,
      name: input.djName,
    }),
    resolveProductionPersonLink(db, 'vj', {
      personId: input.vjPersonId,
      name: input.vjName,
    }),
    resolveProductionPersonLink(db, 'band', {
      personId: input.bandPersonId,
      name: input.bandName,
    }),
  ]);

  let leadId: string | undefined;

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(crmLeads)
      .values({
        stageId: stage.id,
        ownerUserId,
        eventName: input.eventName,
        leadSourceId: input.leadSourceId,
        eventTypeId: input.eventTypeId,
        eventComplexityId: input.eventComplexityId,
        agencyPersonId: input.agencyPersonId,
        clientPersonId: input.clientPersonId,
        clientPendingViaAgency: input.clientPendingViaAgency,
        tempClientName: clearTempClient ? null : input.tempClientName,
        tempClientPhone: clearTempClient ? null : input.tempClientPhone,
        tempClientEmail: clearTempClient ? null : input.tempClientEmail,
        clientBudgetCents: input.clientBudgetCents,
        contractPartyType,
        venueId: input.venueId,
        expectedEventAt: input.expectedEventAt ? new Date(input.expectedEventAt) : null,
        eventDurationMinutes: input.eventDurationMinutes,
        notes: input.notes,
        video: normalizeProductionText(input.video),
        pisoLightWay: normalizeProductionText(input.pisoLightWay),
        pixelLine: normalizeProductionText(input.pixelLine),
        djPersonId: djLink.personId,
        djName: djLink.name,
        vjPersonId: vjLink.personId,
        vjName: vjLink.name,
        bandPersonId: bandLink.personId,
        bandName: bandLink.name,
        createdBy: actor.userId,
        updatedAt: new Date(),
      })
      .returning({ id: crmLeads.id });

    if (!created) {
      throw new Error('Unable to create CRM lead');
    }

    leadId = created.id;

    if (input.eventLineIds.length > 0) {
      await tx.insert(crmLeadEventLines).values(
        input.eventLineIds.map((eventLineId) => ({
          leadId: created.id,
          eventLineId,
        })),
      );
    }
  });

  if (!leadId) {
    throw new Error('CRM lead was not created');
  }

  const createdLeadId = leadId;

  await setLeadCollaborators(createdLeadId, input.collaboratorUserIds);

  await db.transaction(async (tx) => {
    await addSystemNote(
      createdLeadId,
      ownerUserId ? 'Lead criado' : 'Lead criado em Triagem',
      ownerUserId
        ? `Lead criado na etapa ${stage.name} com produtor responsável.`
        : 'Lead recebido sem produtor responsável. Aguardando atribuição para avançar automaticamente.',
      actor.userId,
      tx,
    );

    if (ownerUserId) {
      await createStageTask(createdLeadId, stage, actor.userId, tx);
    }
  });

  return getLeadDetail(createdLeadId, actor);
}

export async function updateLead(
  leadId: string,
  input: CrmLeadUpdateRequest,
  actor: CrmActor,
): Promise<CrmLead> {
  await assertCanEditLead(leadId, actor);
  const existing = await loadLeadRow(leadId);
  assertSingleEventLineSelection(input.eventLineIds);

  if (input.ownerUserId) await assertUserExists(input.ownerUserId);
  if (input.leadSourceId) await assertLeadSourceExists(input.leadSourceId);
  if (input.eventTypeId) await assertEventTypeExists(input.eventTypeId);
  if (input.eventComplexityId !== undefined) {
    await assertEventComplexityAssignable(
      input.eventComplexityId,
      existing.eventComplexityId,
    );
  }
  if (input.venueId) await assertVenueExists(input.venueId);
  if (input.eventLineIds !== undefined) {
    await assertEventLinesExist(input.eventLineIds);
  }

  if (input.agencyPersonId) {
    const agency = await loadPersonCore(input.agencyPersonId);
    if (!agency) {
      throw new HttpError(400, 'INVALID_AGENCY', 'Assessoria inválida.');
    }
  }

  const resultingClientPersonId =
    input.clientPersonId !== undefined
      ? input.clientPersonId
      : existing.clientPersonId;
  const client = await loadPersonCore(resultingClientPersonId);

  if (resultingClientPersonId && !client) {
    throw new HttpError(400, 'INVALID_CLIENT', 'Cliente inválido.');
  }

  const forceLinkedClient = Boolean(
    input.clientPersonId !== undefined && input.clientPersonId !== null,
  );
  const resultingPending =
    forceLinkedClient
      ? false
      : (input.clientPendingViaAgency ?? existing.clientPendingViaAgency);
  const resultingAgencyId =
    input.agencyPersonId !== undefined
      ? input.agencyPersonId
      : existing.agencyPersonId;

  if (resultingPending && !resultingAgencyId) {
    throw new HttpError(
      400,
      'AGENCY_REQUIRED',
      'Informe a assessoria quando o lead não possuir dados do cliente.',
    );
  }

  const resultingTempName =
    forceLinkedClient
      ? null
      : (input.tempClientName !== undefined
          ? input.tempClientName
          : existing.tempClientName);
  const resultingTempPhone =
    forceLinkedClient
      ? null
      : (input.tempClientPhone !== undefined
          ? input.tempClientPhone
          : existing.tempClientPhone);
  const resultingTempEmail =
    forceLinkedClient
      ? null
      : (input.tempClientEmail !== undefined
          ? input.tempClientEmail
          : existing.tempClientEmail);

  if (!resultingClientPersonId && !resultingPending) {
    if (
      !resultingTempName?.trim() ||
      (!resultingTempPhone?.trim() && !resultingTempEmail?.trim())
    ) {
      throw new HttpError(
        400,
        'CLIENT_REQUIRED',
        'Vincule um cliente cadastrado ou informe nome temporário e telefone/e-mail do cliente.',
      );
    }
  }

  const updates: Partial<typeof crmLeads.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.ownerUserId !== undefined) updates.ownerUserId = input.ownerUserId;
  if (input.eventName !== undefined) updates.eventName = input.eventName;
  if (input.leadSourceId !== undefined) updates.leadSourceId = input.leadSourceId;
  if (input.eventTypeId !== undefined) updates.eventTypeId = input.eventTypeId;
  if (input.eventComplexityId !== undefined) {
    updates.eventComplexityId = input.eventComplexityId;
  }
  if (input.agencyPersonId !== undefined) {
    updates.agencyPersonId = input.agencyPersonId;
  }
  if (input.clientPersonId !== undefined) {
    updates.clientPersonId = input.clientPersonId;
  }
  updates.clientPendingViaAgency = resultingPending;
  updates.tempClientName = resultingTempName;
  updates.tempClientPhone = resultingTempPhone;
  updates.tempClientEmail = resultingTempEmail;
  if (input.clientBudgetCents !== undefined) {
    updates.clientBudgetCents = input.clientBudgetCents;
  }
  if (input.contractPartyType !== undefined || input.clientPersonId !== undefined) {
    updates.contractPartyType = syncContractPartyType(
      client,
      input.contractPartyType !== undefined
        ? input.contractPartyType
        : existing.contractPartyType === 'PF' || existing.contractPartyType === 'PJ'
          ? existing.contractPartyType
          : null,
    );
  }
  if (input.venueId !== undefined) updates.venueId = input.venueId;
  if (input.expectedEventAt !== undefined) {
    updates.expectedEventAt = input.expectedEventAt
      ? new Date(input.expectedEventAt)
      : null;
  }
  if (input.eventDurationMinutes !== undefined) {
    updates.eventDurationMinutes = input.eventDurationMinutes;
  }
  if (input.notes !== undefined) updates.notes = input.notes;
  if (input.video !== undefined) {
    updates.video = normalizeProductionText(input.video);
  }
  if (input.pisoLightWay !== undefined) {
    updates.pisoLightWay = normalizeProductionText(input.pisoLightWay);
  }
  if (input.pixelLine !== undefined) {
    updates.pixelLine = normalizeProductionText(input.pixelLine);
  }
  if (input.djPersonId !== undefined || input.djName !== undefined) {
    const djLink = await resolveProductionPersonLink(
      db,
      'dj',
      { personId: input.djPersonId, name: input.djName },
      { personId: existing.djPersonId, name: existing.djName },
    );
    updates.djPersonId = djLink.personId;
    updates.djName = djLink.name;
  }
  if (input.vjPersonId !== undefined || input.vjName !== undefined) {
    const vjLink = await resolveProductionPersonLink(
      db,
      'vj',
      { personId: input.vjPersonId, name: input.vjName },
      { personId: existing.vjPersonId, name: existing.vjName },
    );
    updates.vjPersonId = vjLink.personId;
    updates.vjName = vjLink.name;
  }
  if (input.bandPersonId !== undefined || input.bandName !== undefined) {
    const bandLink = await resolveProductionPersonLink(
      db,
      'band',
      { personId: input.bandPersonId, name: input.bandName },
      { personId: existing.bandPersonId, name: existing.bandName },
    );
    updates.bandPersonId = bandLink.personId;
    updates.bandName = bandLink.name;
  }

  await db.transaction(async (tx) => {
    await tx.update(crmLeads).set(updates).where(eq(crmLeads.id, leadId));

    if (input.eventLineIds !== undefined) {
      await tx.delete(crmLeadEventLines).where(eq(crmLeadEventLines.leadId, leadId));

      if (input.eventLineIds.length > 0) {
        await tx.insert(crmLeadEventLines).values(
          input.eventLineIds.map((eventLineId) => ({
            leadId,
            eventLineId,
          })),
        );
      }
    }
  });

  if (input.collaboratorUserIds !== undefined) {
    await setLeadCollaborators(leadId, input.collaboratorUserIds);
  }

  const ownerAssignedFromUnset = Boolean(
    input.ownerUserId !== undefined &&
      input.ownerUserId &&
      !existing.ownerUserId,
  );
  const previousStage = await getStageById(existing.stageId);
  const evaluation = await evaluateAndAdvanceLeadStages(
    leadId,
    actor.userId,
  );

  if (ownerAssignedFromUnset && input.ownerUserId) {
    const ownerMap = await loadUserCores([input.ownerUserId]);
    const owner = ownerMap.get(input.ownerUserId);
    const ownerName = owner ? toUserSummary(owner).name : 'Produtor';
    const shouldRecordOwnerNote =
      previousStage.stageKind === 'TRIAGE' || !evaluation.advanced;

    if (shouldRecordOwnerNote) {
      await addSystemNote(
        leadId,
        `Produtor ${ownerName} atribuído`,
        evaluation.advanced
          ? `Lead avançou automaticamente para ${evaluation.finalStage.name}.`
          : 'Lead permanece na etapa atual.',
        actor.userId,
      );
    }
  }

  return getLeadDetail(leadId, actor);
}

async function blockForwardMove(leadId: string, current: CrmStage): Promise<void> {
  const openTask = await findOpenStageTask(leadId, current.id);

  if (openTask) {
    throw new HttpError(
      409,
      'CRM_STAGE_TASK_OPEN',
      `Conclua a tarefa "${openTask.title}" antes de avançar de etapa.`,
    );
  }

  if (current.requireBudgetToAdvance) {
    const usage = await countBudgets(leadId);

    if (usage.total === 0) {
      throw new HttpError(
        409,
        'CRM_BUDGET_REQUIRED',
        'Anexe pelo menos um orçamento antes de avançar de etapa.',
      );
    }
  }

  if (current.requireApprovedBudgetToAdvance) {
    const usage = await countBudgets(leadId);

    if (usage.approved === 0) {
      throw new HttpError(
        409,
        'CRM_APPROVED_BUDGET_REQUIRED',
        'Aprove um orçamento antes de avançar de etapa.',
      );
    }
  }
}

export type WinLeadResult = {
  lead: CrmLead;
  createdEventId: string | null;
  eventId: string | null;
};

export async function winLead(
  leadId: string,
  actor: CrmActor,
): Promise<WinLeadResult> {
  const access = await assertCanEditLead(leadId, actor);
  const initialStage = await getStageById(access.lead.stageId);

  if (initialStage.stageKind === 'LOST' || access.lead.lostAt) {
    throw new HttpError(
      409,
      'CRM_LEAD_LOST',
      'Este lead está marcado como perdido e não pode ser enviado para Ganho.',
    );
  }

  let createdEventId: string | null = null;
  let eventId: string | null = null;

  await db.transaction(async (tx) => {
    const leadRow = await loadLeadRowForUpdate(leadId, tx);
    const current = await getStageById(leadRow.stageId, tx);

    if (current.stageKind === 'WON') {
      throw new HttpError(
        409,
        'CRM_LEAD_ALREADY_WON',
        'Este lead já foi concluído e enviado para Ganho.',
      );
    }

    if (current.stageKind === 'LOST' || leadRow.lostAt) {
      throw new HttpError(
        409,
        'CRM_LEAD_LOST',
        'Este lead está marcado como perdido e não pode ser enviado para Ganho.',
      );
    }

    const readiness = await computeContractReadinessForLead(leadRow, tx);

    if (!readiness.isReady) {
      const missingItems = readiness.items
        .filter((item) => !item.satisfied)
        .map((item) => item.label);

      throw new HttpError(
        400,
        'CRM_WIN_CHECKLIST_INCOMPLETE',
        missingItems.length > 0
          ? `Checklist incompleto para enviar o lead ao Ganho: ${missingItems.join('; ')}.`
          : 'O checklist obrigatório do lead ainda não está completo.',
        { pendingItems: missingItems },
      );
    }

    if (current.stageKind !== 'CLOSING') {
      throw new HttpError(
        409,
        'CRM_LEAD_NOT_IN_CLOSING',
        'O lead precisa chegar à etapa de Fechamento para ser concluído e enviado para Ganho.',
      );
    }

    const wonStage = await getWonStage(tx);
    const [updated] = await tx
      .update(crmLeads)
      .set({
        stageId: wonStage.id,
        previousStageId: null,
        wonAt: sql`coalesce(${crmLeads.wonAt}, now())`,
        lostAt: null,
        lossReasonId: null,
        lossNotes: null,
        updatedAt: new Date(),
      })
      .where(and(eq(crmLeads.id, leadId), eq(crmLeads.stageId, current.id)))
      .returning({ id: crmLeads.id });

    if (!updated) {
      throw new HttpError(
        409,
        'CRM_LEAD_STAGE_CHANGED',
        'A etapa do lead mudou durante a conclusão. Atualize a página e tente novamente.',
      );
    }

    const event = await createEventFromWonLead(tx, leadRow, actor.userId);
    eventId = event.event.id;
    createdEventId = event.created ? event.event.id : null;

    const completionSummary = joinNoteParts(
      'Checklist completo. Lead concluído e enviado para Ganho.',
      `Evento ${event.eventCode} criado automaticamente e lead liberado para elaboração de contrato no Adm/Financeiro.`,
    );
    const completed = await completeOpenStageTask(
      leadId,
      current.id,
      actor.userId,
      completionSummary,
      tx,
    );

    if (!completed) {
      await addSystemNote(
        leadId,
        'Lead concluído e enviado para Ganho',
        `Lead concluído pelo comercial e enviado para Ganho. Evento ${event.eventCode} criado automaticamente e lead liberado para elaboração de contrato no Adm/Financeiro.`,
        actor.userId,
        tx,
      );
    }
  });

  const lead = await getLeadDetail(leadId, actor);
  return { lead, createdEventId, eventId };
}

export async function moveLeadStage(
  leadId: string,
  targetStageId: string,
  actor: CrmActor,
): Promise<CrmLead> {
  await assertCanEditLead(leadId, actor);

  const [row, target] = await Promise.all([
    loadLeadRow(leadId),
    getStageById(targetStageId),
  ]);
  const current = await getStageById(row.stageId);

  if (current.id === target.id) {
    return getLeadDetail(leadId, actor);
  }

  if (!target.isActive) {
    throw new HttpError(400, 'INACTIVE_STAGE', 'A etapa de destino está inativa.');
  }

  if (target.stageKind === 'LOST') {
    await db.transaction(async (tx) => {
      await tx
        .update(crmLeads)
        .set({
          previousStageId: current.stageKind === 'LOST' ? row.previousStageId : current.id,
          stageId: target.id,
          lostAt: new Date(),
          wonAt: null,
          lossReasonId: null,
          lossNotes: null,
          updatedAt: new Date(),
        })
        .where(eq(crmLeads.id, leadId));

      await addSystemNote(
        leadId,
        'Lead marcado como perdido',
        `Lead movido de ${current.name} para ${target.name}.`,
        actor.userId,
        tx,
      );
    });

    return getLeadDetail(leadId, actor);
  }

  if (target.stageKind === 'WON') {
    throw new HttpError(
      409,
      'CRM_WIN_REQUIRES_CHECKLIST',
      "Não mova o lead manualmente para Ganho. Na etapa de Fechamento, use o botão 'Enviar para ganho' após completar o checklist.",
    );
  }

  const isForward = target.sortOrder > current.sortOrder;

  if (isForward) {
    await blockForwardMove(leadId, current);
  }

  await db.transaction(async (tx) => {
    await tx
      .update(crmLeads)
      .set({
        stageId: target.id,
        lostAt: null,
        wonAt: target.stageKind === 'WON' ? new Date() : null,
        lossReasonId: null,
        lossNotes: null,
        previousStageId: null,
        updatedAt: new Date(),
      })
      .where(eq(crmLeads.id, leadId));

    await addSystemNote(
      leadId,
      isForward ? 'Lead avançou de etapa' : 'Etapa retrocedida',
      `Lead movido de ${current.name} para ${target.name}.`,
      actor.userId,
      tx,
    );
    await createStageTask(leadId, target, actor.userId, tx);
  });

  await evaluateAndAdvanceLeadStages(leadId, actor.userId);

  return getLeadDetail(leadId, actor);
}

export async function loseLead(
  leadId: string,
  input: CrmLoseLeadRequest,
  actor: CrmActor,
): Promise<CrmLead> {
  await assertCanEditLead(leadId, actor);

  if (input.lossReasonId) {
    await assertLossReasonExists(input.lossReasonId);
  }

  const [row, lostStage] = await Promise.all([loadLeadRow(leadId), getLostStage()]);
  const current = await getStageById(row.stageId);

  await db.transaction(async (tx) => {
    await tx
      .update(crmLeads)
      .set({
        previousStageId: current.stageKind === 'LOST' ? row.previousStageId : current.id,
        stageId: lostStage.id,
        lostAt: new Date(),
        wonAt: null,
        lossReasonId: input.lossReasonId,
        lossNotes: input.lossNotes,
        updatedAt: new Date(),
      })
      .where(eq(crmLeads.id, leadId));

    await addSystemNote(
      leadId,
      'Lead marcado como perdido',
      input.lossNotes ?? `Lead movido de ${current.name} para ${lostStage.name}.`,
      actor.userId,
      tx,
    );
  });

  return getLeadDetail(leadId, actor);
}

export async function reopenLead(
  leadId: string,
  actor: CrmActor,
): Promise<CrmLead> {
  await assertCanEditLead(leadId, actor);
  const row = await loadLeadRow(leadId);
  let target: CrmStage | null = null;

  if (row.previousStageId) {
    const previous = await db
      .select()
      .from(crmStages)
      .where(eq(crmStages.id, row.previousStageId))
      .limit(1);

    if (previous[0] && previous[0].stageKind !== 'LOST') {
      target = toCrmStage(previous[0]);
    }
  }

  if (!target) {
    const [first] = await db
      .select()
      .from(crmStages)
      .where(and(eq(crmStages.isActive, true), ne(crmStages.stageKind, 'LOST')))
      .orderBy(asc(crmStages.sortOrder))
      .limit(1);

    target = first ? toCrmStage(first) : null;
  }

  if (!target) {
    throw new HttpError(
      409,
      'CRM_WITHOUT_STAGES',
      'Nenhuma etapa ativa disponível para reabrir o lead.',
    );
  }

  const current = await getStageById(row.stageId);

  await db.transaction(async (tx) => {
    await tx
      .update(crmLeads)
      .set({
        stageId: target.id,
        previousStageId: null,
        lostAt: null,
        wonAt: null,
        lossReasonId: null,
        lossNotes: null,
        updatedAt: new Date(),
      })
      .where(eq(crmLeads.id, leadId));

    await addSystemNote(
      leadId,
      'Lead reaberto',
      `Lead reaberto a partir de ${current.name} e retornou para ${target.name}.`,
      actor.userId,
      tx,
    );
    await createStageTask(leadId, target, actor.userId, tx);
  });

  if (target.stageKind !== 'WON' && target.stageKind !== 'LOST') {
    await evaluateAndAdvanceLeadStages(leadId, actor.userId);
  }

  return getLeadDetail(leadId, actor);
}

export async function createLeadActivity(
  leadId: string,
  input: {
    activityType: 'USER_TASK' | 'NOTE';
    title: string;
    description: string | null;
    dueAt: string | null;
  },
  actor: CrmActor,
): Promise<CrmLead> {
  await assertCanEditLead(leadId, actor);

  await db.insert(crmLeadActivities).values({
    leadId,
    activityType: input.activityType,
    title: input.title,
    description: input.description,
    dueAt: input.dueAt ? new Date(input.dueAt) : null,
    createdBy: actor.userId,
  });

  return getLeadDetail(leadId, actor);
}

export async function completeLeadActivity(
  leadId: string,
  activityId: string,
  input: { completionNotes: string | null },
  actor: CrmActor,
): Promise<CrmLead> {
  await assertCanEditLead(leadId, actor);

  const [activity] = await db
    .select()
    .from(crmLeadActivities)
    .where(
      and(eq(crmLeadActivities.id, activityId), eq(crmLeadActivities.leadId, leadId)),
    )
    .limit(1);

  if (!activity) {
    throw new HttpError(404, 'CRM_ACTIVITY_NOT_FOUND', 'Tarefa ou anotação não encontrada.');
  }

  if (activity.activityType === 'NOTE') {
    throw new HttpError(400, 'CRM_NOTE_NOT_COMPLETABLE', 'Anotações não podem ser concluídas.');
  }

  if (activity.completedAt) {
    throw new HttpError(409, 'CRM_ACTIVITY_ALREADY_COMPLETED', 'Esta tarefa já foi concluída.');
  }

  let stageRow: typeof crmStages.$inferSelect | null = null;

  if (activity.activityType === 'STAGE_TASK' && activity.stageId) {
    const [row] = await db
      .select()
      .from(crmStages)
      .where(eq(crmStages.id, activity.stageId))
      .limit(1);

    stageRow = row ?? null;

    if (stageRow && stageRow.autoAdvanceTrigger !== 'MANUAL_COMPLETE') {
      if (stageRow.autoAdvanceTrigger === 'NONE') {
        throw new HttpError(
          409,
          'CRM_STAGE_TASK_MANUAL_WIN_REQUIRED',
          "Esta tarefa é concluída pela ação 'Enviar para ganho' após o checklist obrigatório.",
        );
      }

      const hint = getCrmAutoAdvanceHint(
        stageRow.autoAdvanceTrigger as CrmAutoAdvanceTrigger,
      );

      throw new HttpError(
        409,
        'CRM_STAGE_TASK_AUTOMATED',
        hint
          ? `Esta tarefa é concluída automaticamente. ${hint}`
          : 'Esta tarefa é concluída automaticamente pela ação da etapa.',
      );
    }
  }

  if (activity.requireObservation && !input.completionNotes) {
    throw new HttpError(
      400,
      'CRM_OBSERVATION_REQUIRED',
      'Escreva uma observação/feedback antes de concluir esta tarefa.',
    );
  }

  if (stageRow?.requireBudgetToAdvance) {
    const usage = await countBudgets(leadId);

    if (usage.total === 0) {
      throw new HttpError(
        400,
        'CRM_BUDGET_REQUIRED',
        'Anexe pelo menos um orçamento antes de concluir esta tarefa.',
      );
    }
  }

  await db.transaction(async (tx) => {
    const lead = await loadLeadRowForUpdate(leadId, tx);
    let nextStage: CrmStage | null = null;

    if (
      activity.activityType === 'STAGE_TASK' &&
      activity.stageId &&
      stageRow &&
      stageRow.autoAdvanceOnComplete &&
      stageRow.autoAdvanceTrigger === 'MANUAL_COMPLETE' &&
      lead.stageId === activity.stageId
    ) {
      nextStage = await findNextActiveStage(toCrmStage(stageRow), tx);
    }

    if (nextStage) {
      await tx
        .update(crmLeads)
        .set({
          stageId: nextStage.id,
          previousStageId: null,
          lostAt: null,
          updatedAt: new Date(),
        })
        .where(eq(crmLeads.id, leadId));
    }

    await tx
      .update(crmLeadActivities)
      .set({
        completedAt: new Date(),
        completedBy: actor.userId,
        completionNotes: joinNoteParts(
          input.completionNotes,
          nextStage
            ? `Lead avançou automaticamente para ${nextStage.name}.`
            : null,
        ),
        updatedAt: new Date(),
      })
      .where(eq(crmLeadActivities.id, activityId));

    await evaluateAndAdvanceLeadStages(leadId, actor.userId, {
      executor: tx,
    });
  });

  return getLeadDetail(leadId, actor);
}

export async function deleteLead(
  leadId: string,
  actor: CrmActor,
  auditContext: DeleteAuditContext,
): Promise<void> {
  await getLeadAccess(leadId, actor);

  const [lead] = await db
    .select()
    .from(crmLeads)
    .where(eq(crmLeads.id, leadId))
    .limit(1);

  if (!lead) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }

  const [[eventLink], [contractLink]] = await Promise.all([
    db
      .select({ value: count() })
      .from(events)
      .where(eq(events.leadId, leadId)),
    db
      .select({ value: count() })
      .from(contracts)
      .where(eq(contracts.leadId, leadId)),
  ]);

  const reasons: string[] = [];
  if (Number(eventLink?.value ?? 0) > 0) {
    reasons.push(`${Number(eventLink?.value ?? 0)} evento(s)`);
  }
  if (Number(contractLink?.value ?? 0) > 0) {
    reasons.push(`${Number(contractLink?.value ?? 0)} contrato(s)`);
  }

  if (reasons.length > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o lead '${lead.eventName}' (${formatLeadCode(lead.leadNumber)}) porque possui ${reasons.join(' e ')} vinculado(s). Exclua esses registros primeiro.`,
    );
  }

  const docs = await db
    .select({ storagePath: crmLeadDocuments.storagePath })
    .from(crmLeadDocuments)
    .where(eq(crmLeadDocuments.leadId, leadId));

  try {
    await db.transaction(async (tx) => {
      await tx.delete(crmLeads).where(eq(crmLeads.id, leadId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'crm',
        entityType: 'crm_lead',
        entityId: lead.id,
        snapshot: {
          id: lead.id,
          leadCode: formatLeadCode(lead.leadNumber),
          eventName: lead.eventName,
          stageId: lead.stageId,
          estimatedValueCents: lead.estimatedValueCents,
          documentsCount: docs.length,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o lead '${lead.eventName}' porque existem registros vinculados a ele.`,
      );
    }
    throw error;
  }

  const uploadRoot = resolve(env.UPLOAD_DIR);
  for (const doc of docs) {
    if (!doc.storagePath) continue;
    const abs = resolve(uploadRoot, doc.storagePath);
    if (abs.startsWith(`${uploadRoot}${sep}`)) {
      await unlink(abs).catch(() => undefined);
    }
  }
}
