import type { CrmActiveContract } from '@portalone/shared';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  contractVersions,
  contracts,
  crmLeadCollaborators,
  crmLeads,
} from '../../db/schema/index.js';
import type { CrmActor } from '../crm/crm-access.service.js';
import { canViewContract, hasContractsViewAll } from './contract-access.service.js';

type VersionRow = {
  id: string;
  contractId: string;
  versionNumber: number;
  status: string;
  isCurrent: boolean;
};

function toSummary(
  contract: typeof contracts.$inferSelect,
  versions: VersionRow[],
  canView: boolean,
): CrmActiveContract {
  const sorted = [...versions].sort((a, b) => a.versionNumber - b.versionNumber);
  const current = contract.currentVersionId
    ? (sorted.find((version) => version.id === contract.currentVersionId) ?? null)
    : (sorted.find((version) => version.isCurrent) ?? null);
  const latest = sorted[sorted.length - 1] ?? null;

  return {
    id: contract.id,
    contractNumber: contract.contractNumber,
    status: contract.status as CrmActiveContract['status'],
    canView,
    currentVersionId: current?.id ?? null,
    currentVersionNumber: current?.versionNumber ?? null,
    latestVersionId: latest?.id ?? null,
    latestVersionNumber: latest?.versionNumber ?? null,
    hasOpenDraft: sorted.some((version) => version.status === 'DRAFT'),
    approvedForSignatureAt: contract.approvedForSignatureAt?.toISOString() ?? null,
    hasSignedPdf: Boolean(contract.signedPdfStoragePath),
    signedAt: contract.signedAt?.toISOString() ?? null,
    updatedAt: contract.updatedAt.toISOString(),
  };
}

export async function getActiveContractSummaries(
  leadIds: string[],
  actor: CrmActor,
): Promise<Map<string, CrmActiveContract>> {
  const result = new Map<string, CrmActiveContract>();
  const uniqueLeadIds = [...new Set(leadIds)];

  if (uniqueLeadIds.length === 0) return result;

  const [leadRows, collaboratorRows] = await Promise.all([
    db
      .select({ id: crmLeads.id, ownerUserId: crmLeads.ownerUserId })
      .from(crmLeads)
      .where(inArray(crmLeads.id, uniqueLeadIds)),
    hasContractsViewAll(actor)
      ? Promise.resolve([] as Array<{ leadId: string }>)
      : db
          .select({ leadId: crmLeadCollaborators.leadId })
          .from(crmLeadCollaborators)
          .where(
            and(
              inArray(crmLeadCollaborators.leadId, uniqueLeadIds),
              eq(crmLeadCollaborators.userId, actor.userId),
            ),
          ),
  ]);

  const leadById = new Map(leadRows.map((lead) => [lead.id, lead]));
  const collaboratorLeadIds = new Map<string, string[]>();

  for (const row of collaboratorRows) {
    const list = collaboratorLeadIds.get(row.leadId) ?? [];
    list.push(actor.userId);
    collaboratorLeadIds.set(row.leadId, list);
  }

  const contractRows = await db
    .select()
    .from(contracts)
    .where(
      inArray(contracts.leadId, uniqueLeadIds),
    );

  const activeContracts = contractRows.filter(
    (contract) => contract.status !== 'CANCELADO',
  );

  if (activeContracts.length === 0) return result;

  const versionRows = await db
    .select({
      id: contractVersions.id,
      contractId: contractVersions.contractId,
      versionNumber: contractVersions.versionNumber,
      status: contractVersions.status,
      isCurrent: contractVersions.isCurrent,
    })
    .from(contractVersions)
    .where(
      inArray(
        contractVersions.contractId,
        activeContracts.map((contract) => contract.id),
      ),
    );

  const versionsByContract = new Map<string, VersionRow[]>();
  for (const version of versionRows) {
    const list = versionsByContract.get(version.contractId) ?? [];
    list.push(version);
    versionsByContract.set(version.contractId, list);
  }

  for (const contract of activeContracts) {
    const lead = leadById.get(contract.leadId);

    result.set(
      contract.leadId,
      toSummary(
        contract,
        versionsByContract.get(contract.id) ?? [],
        lead
          ? canViewContract(
              actor,
              lead,
              collaboratorLeadIds.get(contract.leadId) ?? [],
            )
          : false,
      ),
    );
  }

  return result;
}
