import type { CrmActiveContract } from '@portalone/shared';
import { inArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { contractVersions, contracts } from '../../db/schema/index.js';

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
): Promise<Map<string, CrmActiveContract>> {
  const result = new Map<string, CrmActiveContract>();
  const uniqueLeadIds = [...new Set(leadIds)];

  if (uniqueLeadIds.length === 0) return result;

  const contractRows = await db
    .select()
    .from(contracts)
    .where(
      inArray(contracts.leadId, uniqueLeadIds),
    );

  const activeContracts = contractRows.filter(
    (contract) => contract.status !== 'CANCELED',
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
    result.set(
      contract.leadId,
      toSummary(contract, versionsByContract.get(contract.id) ?? []),
    );
  }

  return result;
}
