import type { CrmUserSummary } from '@portalone/shared';
import { and, eq, exists, inArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  crmLeadCollaborators,
  crmLeads,
  crmStages,
  people,
  users,
} from '../../db/schema/index.js';
import { getPersonDisplayName } from '@portalone/shared';
import { HttpError } from '../../lib/http-error.js';

export type CrmActor = {
  userId: string;
  permissions: string[];
};

export type LeadAccess = {
  lead: typeof crmLeads.$inferSelect;
  stageKind: string | null;
  collaboratorIds: string[];
  canEdit: boolean;
};

export function isCrmAdmin(actor: CrmActor): boolean {
  return actor.permissions.includes('settings:manage');
}

export function hasCrmManage(actor: CrmActor): boolean {
  return isCrmAdmin(actor) || actor.permissions.includes('crm:manage');
}

export function hasCrmViewAll(actor: CrmActor): boolean {
  return actor.permissions.includes('crm:view_all');
}

export function canViewLead(
  actor: CrmActor,
  lead: Pick<typeof crmLeads.$inferSelect, 'ownerUserId'>,
  collaboratorUserIds: string[],
): boolean {
  return (
    hasCrmViewAll(actor) ||
    lead.ownerUserId === actor.userId ||
    collaboratorUserIds.includes(actor.userId)
  );
}

export function leadOwnerCondition(actor: CrmActor): SQL {
  return eq(crmLeads.ownerUserId, actor.userId);
}

export function leadCollaboratorCondition(actor: CrmActor): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(crmLeadCollaborators)
      .where(
        and(
          eq(crmLeadCollaborators.leadId, crmLeads.id),
          eq(crmLeadCollaborators.userId, actor.userId),
        ),
      ),
  );
}

export function leadVisibilityCondition(actor: CrmActor): SQL | undefined {
  if (hasCrmViewAll(actor)) {
    return undefined;
  }

  return or(leadOwnerCondition(actor), leadCollaboratorCondition(actor));
}

export function canEditLead(
  actor: CrmActor,
  lead: Pick<typeof crmLeads.$inferSelect, 'ownerUserId'>,
  collaboratorIds: string[],
): boolean {
  return (
    isCrmAdmin(actor) ||
    actor.permissions.includes('crm:manage') ||
    lead.ownerUserId === actor.userId ||
    collaboratorIds.includes(actor.userId)
  );
}

export async function getLeadCollaboratorIds(leadId: string): Promise<string[]> {
  const rows = await db
    .select({ userId: crmLeadCollaborators.userId })
    .from(crmLeadCollaborators)
    .where(eq(crmLeadCollaborators.leadId, leadId));

  return rows.map((row) => row.userId);
}

export async function getLeadAccess(
  leadId: string,
  actor: CrmActor,
): Promise<LeadAccess> {
  const [row] = await db
    .select({ lead: crmLeads, stageKind: crmStages.stageKind })
    .from(crmLeads)
    .innerJoin(crmStages, eq(crmStages.id, crmLeads.stageId))
    .where(eq(crmLeads.id, leadId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }

  const { lead, stageKind } = row;
  const collaboratorIds = await getLeadCollaboratorIds(leadId);

  if (!canViewLead(actor, lead, collaboratorIds)) {
    throw new HttpError(
      403,
      'CRM_LEAD_FORBIDDEN',
      'Você não possui acesso a este lead. Ele pertence a outro produtor e você não é colaborador.',
    );
  }

  return {
    lead,
    stageKind,
    collaboratorIds,
    canEdit:
      stageKind === 'WON'
        ? false
        : canEditLead(actor, lead, collaboratorIds),
  };
}

type LeadStageLockInput =
  | { stageKind?: string | null }
  | string
  | null
  | undefined;

export function assertLeadNotWonLocked(leadStage: LeadStageLockInput): void {
  const stageKind =
    typeof leadStage === 'string' ? leadStage : leadStage?.stageKind;

  if (stageKind === 'WON') {
    throw new HttpError(
      409,
      'CRM_LEAD_WON_LOCKED',
      'Este lead foi concluído como Ganho e está bloqueado para edição. Faça todas as alterações no Evento correspondente.',
    );
  }
}

export async function assertCanEditLead(
  leadId: string,
  actor: CrmActor,
): Promise<LeadAccess> {
  const access = await getLeadAccess(leadId, actor);
  assertLeadNotWonLocked(access.stageKind);

  if (!access.canEdit) {
    throw new HttpError(
      403,
      'CRM_LEAD_FORBIDDEN',
      'Você não possui acesso de edição a este lead. Peça ao responsável para adicionar você como Colab.',
    );
  }

  return access;
}

export async function getLeadCollaborators(
  leadIds: string[],
): Promise<Map<string, CrmUserSummary[]>> {
  const result = new Map<string, CrmUserSummary[]>();
  const uniqueLeadIds = [...new Set(leadIds)];

  if (uniqueLeadIds.length === 0) return result;

  const rows = await db
    .select({
      leadId: crmLeadCollaborators.leadId,
      id: users.id,
      email: users.email,
      name: people.name,
      tradeName: people.tradeName,
      legalName: people.legalName,
      isPf: people.isPf,
      isPj: people.isPj,
    })
    .from(crmLeadCollaborators)
    .innerJoin(users, eq(users.id, crmLeadCollaborators.userId))
    .innerJoin(people, eq(people.id, users.personId))
    .where(inArray(crmLeadCollaborators.leadId, uniqueLeadIds))
    .orderBy(people.name, people.tradeName, people.legalName);

  for (const row of rows) {
    const list = result.get(row.leadId) ?? [];
    list.push({
      id: row.id,
      email: row.email,
      name: getPersonDisplayName(row),
    });
    result.set(row.leadId, list);
  }

  return result;
}

export async function setLeadCollaborators(
  leadId: string,
  userIds: string[],
): Promise<void> {
  const uniqueIds = [...new Set(userIds)];

  if (uniqueIds.length > 0) {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.id, uniqueIds));

    if (existing.length !== uniqueIds.length) {
      throw new HttpError(
        400,
        'INVALID_COLLABORATORS',
        'Um ou mais colaboradores informados não existem.',
      );
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(crmLeadCollaborators)
      .where(eq(crmLeadCollaborators.leadId, leadId));

    if (uniqueIds.length > 0) {
      await tx.insert(crmLeadCollaborators).values(
        uniqueIds.map((userId) => ({
          leadId,
          userId,
        })),
      );
    }
  });
}
