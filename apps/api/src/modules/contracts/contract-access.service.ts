import { and, eq, exists, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  crmLeadCollaborators,
  crmLeads,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  canEditLead,
  getLeadCollaboratorIds,
  type CrmActor,
} from '../crm/crm-access.service.js';

export type ContractLeadAccess = {
  lead: typeof crmLeads.$inferSelect;
  collaboratorIds: string[];
  canView: boolean;
  canEdit: boolean;
};

export function hasContractsViewAll(actor: CrmActor): boolean {
  return actor.permissions.includes('contracts:view_all');
}

export function canViewContract(
  actor: CrmActor,
  lead: Pick<typeof crmLeads.$inferSelect, 'ownerUserId'>,
  collaboratorUserIds: string[],
): boolean {
  return (
    hasContractsViewAll(actor) ||
    lead.ownerUserId === actor.userId ||
    collaboratorUserIds.includes(actor.userId)
  );
}

export function contractOwnerCondition(actor: CrmActor): SQL {
  return eq(crmLeads.ownerUserId, actor.userId);
}

export function contractCollaboratorCondition(actor: CrmActor): SQL {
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

export function contractVisibilityCondition(actor: CrmActor): SQL | undefined {
  if (hasContractsViewAll(actor)) {
    return undefined;
  }

  return or(
    contractOwnerCondition(actor),
    contractCollaboratorCondition(actor),
  );
}

export async function getContractLeadAccess(
  leadId: string,
  actor: CrmActor,
): Promise<ContractLeadAccess> {
  const [lead] = await db
    .select()
    .from(crmLeads)
    .where(eq(crmLeads.id, leadId))
    .limit(1);

  if (!lead) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }

  const collaboratorIds = await getLeadCollaboratorIds(leadId);

  return {
    lead,
    collaboratorIds,
    canView: canViewContract(actor, lead, collaboratorIds),
    canEdit: canEditLead(actor, lead, collaboratorIds),
  };
}
