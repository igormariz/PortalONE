import { getPersonDisplayName, type ContractPendingLead } from '@portalone/shared';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  notExists,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client.js';
import {
  contracts,
  crmEventLines,
  crmEventTypes,
  crmLeadDocuments,
  crmLeadEventLines,
  crmLeads,
  crmStages,
  people,
  users,
} from '../../db/schema/index.js';
import { buildContractReadiness } from '../crm/crm-leads.service.js';
import {
  contractVisibilityCondition,
  hasContractsViewAll,
} from './contract-access.service.js';
import type { ContractServiceActor } from './contracts.service.js';

export async function listPendingContractLeads(
  query: { q?: string; ownerUserId?: string },
  actor: ContractServiceActor,
): Promise<{ leads: ContractPendingLead[] }> {
  const clientPerson = alias(people, 'pending_contract_client');
  const ownerUser = alias(users, 'pending_contract_owner_user');
  const ownerPerson = alias(people, 'pending_contract_owner_person');
  const canViewAll = hasContractsViewAll(actor);
  const conditions: SQL[] = [
    eq(crmStages.isActive, true),
    eq(crmStages.stageKind, 'WON'),
    notExists(
      db
        .select({ one: sql`1` })
        .from(contracts)
        .where(
          and(
            eq(contracts.leadId, crmLeads.id),
            sql`${contracts.status} <> 'CANCELADO'`,
          ),
        ),
    ),
  ];

  if (!canViewAll) {
    const visibility = contractVisibilityCondition(actor);
    if (visibility) conditions.push(visibility);
  } else if (query.ownerUserId) {
    conditions.push(eq(crmLeads.ownerUserId, query.ownerUserId));
  }

  if (query.q) {
    const pattern = `%${query.q}%`;
    const numeric = query.q.replace(/\D/g, '');
    const leadNumber = numeric ? Number(numeric) : Number.NaN;
    const search = or(
      ilike(crmLeads.eventName, pattern),
      ilike(clientPerson.name, pattern),
      ilike(clientPerson.tradeName, pattern),
      ilike(clientPerson.legalName, pattern),
      ilike(ownerPerson.name, pattern),
      ...(Number.isSafeInteger(leadNumber) &&
      leadNumber > 0 &&
      leadNumber <= 2_147_483_647
        ? [eq(crmLeads.leadNumber, leadNumber)]
        : []),
    );
    if (search) conditions.push(search);
  }

  const rows = await db
    .select({
      id: crmLeads.id,
      leadNumber: crmLeads.leadNumber,
      eventName: crmLeads.eventName,
      contractPartyType: crmLeads.contractPartyType,
      expectedEventAt: crmLeads.expectedEventAt,
      wonAt: crmLeads.wonAt,
      estimatedValueCents: crmLeads.estimatedValueCents,
      venueId: crmLeads.venueId,
      eventDurationMinutes: crmLeads.eventDurationMinutes,
      eventTypeId: crmLeads.eventTypeId,
      eventTypeName: crmEventTypes.name,
      clientPendingViaAgency: crmLeads.clientPendingViaAgency,
      tempClientName: crmLeads.tempClientName,
      clientId: clientPerson.id,
      clientIsPf: clientPerson.isPf,
      clientIsPj: clientPerson.isPj,
      clientName: clientPerson.name,
      clientTradeName: clientPerson.tradeName,
      clientLegalName: clientPerson.legalName,
      clientCpf: clientPerson.cpf,
      clientCnpj: clientPerson.cnpj,
      clientEmail: clientPerson.email,
      clientPhones: clientPerson.phones,
      clientAddressStreet: clientPerson.addressStreet,
      clientAddressNeighborhood: clientPerson.addressNeighborhood,
      clientAddressStateId: clientPerson.addressStateId,
      clientAddressCityId: clientPerson.addressCityId,
      clientLegalRepName: clientPerson.legalRepName,
      clientLegalRepCpf: clientPerson.legalRepCpf,
      clientLegalRepEmail: clientPerson.legalRepEmail,
      clientLegalRepPhone: clientPerson.legalRepPhone,
      ownerId: ownerUser.id,
      ownerName: ownerPerson.name,
      ownerTradeName: ownerPerson.tradeName,
      ownerLegalName: ownerPerson.legalName,
      ownerIsPf: ownerPerson.isPf,
      ownerIsPj: ownerPerson.isPj,
    })
    .from(crmLeads)
    .innerJoin(crmStages, eq(crmStages.id, crmLeads.stageId))
    .leftJoin(clientPerson, eq(clientPerson.id, crmLeads.clientPersonId))
    .leftJoin(ownerUser, eq(ownerUser.id, crmLeads.ownerUserId))
    .leftJoin(ownerPerson, eq(ownerPerson.id, ownerUser.personId))
    .leftJoin(crmEventTypes, eq(crmEventTypes.id, crmLeads.eventTypeId))
    .where(and(...conditions))
    .orderBy(desc(crmLeads.updatedAt))
    .limit(200);

  const leadIds = rows.map((row) => row.id);
  const [documentRows, eventLineRows] =
    leadIds.length === 0
      ? [[], []]
      : await Promise.all([
          db
            .select({
              leadId: crmLeadDocuments.leadId,
              kind: crmLeadDocuments.kind,
              isApproved: crmLeadDocuments.isApproved,
              amountCents: crmLeadDocuments.amountCents,
            })
            .from(crmLeadDocuments)
            .where(inArray(crmLeadDocuments.leadId, leadIds))
            .orderBy(asc(crmLeadDocuments.createdAt)),
          db
            .select({
              leadId: crmLeadEventLines.leadId,
              id: crmEventLines.id,
              name: crmEventLines.name,
            })
            .from(crmLeadEventLines)
            .innerJoin(crmEventLines, eq(crmEventLines.id, crmLeadEventLines.eventLineId))
            .where(inArray(crmLeadEventLines.leadId, leadIds))
            .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name)),
        ]);

  const documentsByLead = new Map<string, typeof documentRows>();
  for (const document of documentRows) {
    const list = documentsByLead.get(document.leadId) ?? [];
    list.push(document);
    documentsByLead.set(document.leadId, list);
  }

  const eventLinesByLead = new Map<
    string,
    Array<{ id: string; name: string }>
  >();
  for (const line of eventLineRows) {
    const list = eventLinesByLead.get(line.leadId) ?? [];
    list.push({ id: line.id, name: line.name });
    eventLinesByLead.set(line.leadId, list);
  }

  const leads = rows.map<ContractPendingLead>((row) => {
    const documents = documentsByLead.get(row.id) ?? [];
    const approvedBudget = documents.find(
      (document) => document.kind === 'BUDGET' && document.isApproved,
    );
    const hasApprovedBudget = Boolean(approvedBudget);
    const hasProject = documents.some((document) => document.kind === 'PROJECT');
    const client =
      row.clientId && row.clientIsPf !== null && row.clientIsPj !== null
        ? {
            id: row.clientId,
            isPf: row.clientIsPf,
            isPj: row.clientIsPj,
            name: row.clientName,
            tradeName: row.clientTradeName,
            legalName: row.clientLegalName,
            cpf: row.clientCpf,
            cnpj: row.clientCnpj,
            email: row.clientEmail,
            phones: row.clientPhones ?? [],
            addressStreet: row.clientAddressStreet,
            addressNeighborhood: row.clientAddressNeighborhood,
            addressStateId: row.clientAddressStateId,
            addressCityId: row.clientAddressCityId,
            legalRepName: row.clientLegalRepName,
            legalRepCpf: row.clientLegalRepCpf,
            legalRepEmail: row.clientLegalRepEmail,
            legalRepPhone: row.clientLegalRepPhone,
          }
        : null;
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
    const partyType =
      readiness.partyType ??
      (row.contractPartyType === 'PF' || row.contractPartyType === 'PJ'
        ? row.contractPartyType
        : null);
    const ownerName =
      row.ownerId &&
      (row.ownerName || row.ownerTradeName || row.ownerLegalName)
        ? getPersonDisplayName({
            isPf: row.ownerIsPf ?? false,
            isPj: row.ownerIsPj ?? false,
            name: row.ownerName,
            tradeName: row.ownerTradeName,
            legalName: row.ownerLegalName,
          })
        : null;
    const clientDisplayName = client
      ? getPersonDisplayName(client)
      : row.tempClientName?.trim() ||
        (row.clientPendingViaAgency
          ? 'Cliente via assessoria'
          : 'Cliente não vinculado');

    return {
      leadId: row.id,
      leadNumber: row.leadNumber,
      leadCode: `#${String(row.leadNumber).padStart(4, '0')}`,
      eventName: row.eventName,
      partyType,
      clientDisplayName,
      ownerName,
      wonAt: row.wonAt?.toISOString() ?? null,
      expectedEventAt: row.expectedEventAt?.toISOString() ?? null,
      approvedValueCents:
        approvedBudget?.amountCents ?? row.estimatedValueCents ?? 0,
      eventTypeId: row.eventTypeId,
      eventTypeName: row.eventTypeName,
      eventLines: eventLinesByLead.get(row.id) ?? [],
      contractReadiness: {
        isReady: readiness.isReady,
        missingItems: readiness.items
          .filter((item) => !item.satisfied)
          .map((item) => item.label),
      },
    };
  });

  return { leads };
}
