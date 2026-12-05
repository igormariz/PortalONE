import {
  getPersonDisplayName,
  type ContractPageSettings,
  type ContractSnapshotData,
  type ContractTemplate,
} from '@portalone/shared';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  cities,
  crmEventLines,
  crmEventTypes,
  crmLeadDocuments,
  crmLeadEventLines,
  crmLeads,
  people,
  states,
  users,
  venues,
  type ContractSnapshotAddressJson,
  type ContractSnapshotDataJson,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { sanitizeContractHtml } from './contract-sanitizer.js';
import {
  centsToPortugueseBRL,
  resolveContractVariables,
} from './template-variables.js';

const DATE_LONG = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});
const DATE_SHORT = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});
const TIME_SHORT = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
const CURRENCY = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function digits(value: string | null): string {
  return (value ?? '').replace(/\D+/g, '');
}

function formatCpf(value: string | null): string {
  const raw = digits(value);
  if (raw.length !== 11) return value ?? '';
  return `${raw.slice(0, 3)}.${raw.slice(3, 6)}.${raw.slice(6, 9)}-${raw.slice(9)}`;
}

function formatCnpj(value: string | null): string {
  const raw = digits(value);
  if (raw.length !== 14) return value ?? '';
  return `${raw.slice(0, 2)}.${raw.slice(2, 5)}.${raw.slice(5, 8)}/${raw.slice(
    8,
    12,
  )}-${raw.slice(12)}`;
}

export function formatContractAddress(
  address: ContractSnapshotAddressJson | null | undefined,
): string {
  if (!address) return '';

  const street = [address.street, address.number].filter(Boolean).join(', ');
  const parts = [
    street,
    address.complement,
    address.neighborhood,
    [address.cityName, address.stateUf].filter(Boolean).join('/'),
    address.zipCode ? `CEP ${address.zipCode}` : null,
  ].filter((part): part is string => Boolean(part && part.trim()));

  return parts.join(', ');
}

function formatDuration(minutes: number | null): string {
  if (!minutes || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours === 0) return `${remaining} min`;
  return remaining === 0 ? `${hours} horas` : `${hours}h ${remaining}min`;
}

function formatDateLong(value: string | Date | null): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? '' : DATE_LONG.format(date);
}

function formatDateShort(value: string | Date | null): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? '' : DATE_SHORT.format(date);
}

function formatTime(value: string | Date | null): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? '' : TIME_SHORT.format(date);
}

function addressFromColumns(input: {
  addressZipCode: string | null;
  addressStreet: string | null;
  addressNumber: string | null;
  addressComplement: string | null;
  addressNeighborhood: string | null;
  cityName: string | null;
  stateUf: string | null;
}): ContractSnapshotAddressJson | null {
  if (
    !input.addressStreet &&
    !input.addressNeighborhood &&
    !input.cityName &&
    !input.addressZipCode
  ) {
    return null;
  }

  return {
    zipCode: input.addressZipCode,
    street: input.addressStreet,
    number: input.addressNumber,
    complement: input.addressComplement,
    neighborhood: input.addressNeighborhood,
    cityName: input.cityName,
    stateUf: input.stateUf,
  };
}

type PersonSnapshot = ContractSnapshotDataJson['client'];

async function loadPersonSnapshot(personId: string | null): Promise<PersonSnapshot | null> {
  if (!personId) return null;

  const [row] = await db
    .select({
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
      addressZipCode: people.addressZipCode,
      addressStreet: people.addressStreet,
      addressNumber: people.addressNumber,
      addressComplement: people.addressComplement,
      addressNeighborhood: people.addressNeighborhood,
      cityName: cities.name,
      stateUf: states.uf,
      legalRepName: people.legalRepName,
      legalRepCpf: people.legalRepCpf,
      legalRepEmail: people.legalRepEmail,
      legalRepPhone: people.legalRepPhone,
      legalRepRole: people.legalRepRole,
    })
    .from(people)
    .leftJoin(cities, eq(cities.id, people.addressCityId))
    .leftJoin(states, eq(states.id, people.addressStateId))
    .where(eq(people.id, personId))
    .limit(1);

  if (!row) return null;

  const hasLegalRepresentative = Boolean(
    row.legalRepName ||
      row.legalRepCpf ||
      row.legalRepEmail ||
      row.legalRepPhone ||
      row.legalRepRole,
  );

  return {
    id: row.id,
    isPf: row.isPf,
    isPj: row.isPj,
    name: row.name,
    tradeName: row.tradeName,
    legalName: row.legalName,
    cpf: row.cpf,
    cnpj: row.cnpj,
    email: row.email,
    phones: row.phones.map((phone) => phone.number),
    address: addressFromColumns(row),
    legalRepresentative: hasLegalRepresentative
      ? {
          name: row.legalRepName,
          cpf: row.legalRepCpf,
          email: row.legalRepEmail,
          phone: row.legalRepPhone,
          role: row.legalRepRole,
        }
      : null,
  };
}

async function loadVenueSnapshot(
  venueId: string | null,
): Promise<ContractSnapshotDataJson['venue']> {
  if (!venueId) return null;

  const [row] = await db
    .select({
      id: venues.id,
      name: venues.name,
      addressZipCode: venues.addressZipCode,
      addressStreet: venues.addressStreet,
      addressNumber: venues.addressNumber,
      addressComplement: venues.addressComplement,
      addressNeighborhood: venues.addressNeighborhood,
      cityName: cities.name,
      stateUf: states.uf,
      googleMapsUrl: venues.googleMapsUrl,
    })
    .from(venues)
    .leftJoin(cities, eq(cities.id, venues.addressCityId))
    .leftJoin(states, eq(states.id, venues.addressStateId))
    .where(eq(venues.id, venueId))
    .limit(1);

  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    address:
      addressFromColumns(row) ?? {
        zipCode: null,
        street: null,
        number: null,
        complement: null,
        neighborhood: null,
        cityName: null,
        stateUf: null,
      },
    googleMapsUrl: row.googleMapsUrl,
  };
}

async function loadProducerSnapshot(
  userId: string,
): Promise<ContractSnapshotDataJson['producer']> {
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
    throw new HttpError(
      409,
      'CONTRACT_OWNER_MISSING',
      'Produtor responsável pelo contrato não encontrado.',
    );
  }

  return { id: row.id, name: getPersonDisplayName(row), email: row.email };
}

export async function buildContractSnapshot(input: {
  leadId: string;
  contractNumber: string;
  versionNumber: number;
  partyType: 'PF' | 'PJ';
  generatedAt?: Date;
}): Promise<ContractSnapshotDataJson> {
  const [lead] = await db
    .select()
    .from(crmLeads)
    .where(eq(crmLeads.id, input.leadId))
    .limit(1);

  if (!lead) {
    throw new HttpError(404, 'CRM_LEAD_NOT_FOUND', 'Lead não encontrado.');
  }

  const [
    client,
    venue,
    producer,
    eventLineRows,
    eventTypeRow,
    budgetRow,
    agency,
  ] = await Promise.all([
    loadPersonSnapshot(lead.clientPersonId),
    loadVenueSnapshot(lead.venueId),
    loadProducerSnapshot(lead.ownerUserId ?? lead.createdBy ?? ''),
    db
      .select({ name: crmEventLines.name })
      .from(crmLeadEventLines)
      .innerJoin(crmEventLines, eq(crmEventLines.id, crmLeadEventLines.eventLineId))
      .where(eq(crmLeadEventLines.leadId, lead.id))
      .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name)),
    lead.eventTypeId
      ? db
          .select({ name: crmEventTypes.name })
          .from(crmEventTypes)
          .where(eq(crmEventTypes.id, lead.eventTypeId))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({
        id: crmLeadDocuments.id,
        versionNumber: crmLeadDocuments.versionNumber,
        amountCents: crmLeadDocuments.amountCents,
        approvedAt: crmLeadDocuments.createdAt,
      })
      .from(crmLeadDocuments)
      .where(
        and(
          eq(crmLeadDocuments.leadId, lead.id),
          eq(crmLeadDocuments.kind, 'BUDGET'),
          eq(crmLeadDocuments.isApproved, true),
        ),
      )
      .limit(1),
    loadPersonSnapshot(lead.agencyPersonId),
  ]);

  if (!client) {
    throw new HttpError(
      409,
      'CONTRACT_CLIENT_MISSING',
      'O lead não possui cliente vinculado para gerar o contrato.',
    );
  }

  const approvedBudget = budgetRow[0];

  return {
    contractNumber: input.contractNumber,
    versionNumber: input.versionNumber,
    generatedAt: (input.generatedAt ?? new Date()).toISOString(),
    partyType: input.partyType,
    client,
    event: {
      name: lead.eventName,
      expectedAt: lead.expectedEventAt?.toISOString() ?? null,
      durationMinutes: lead.eventDurationMinutes,
      eventLineNames: eventLineRows.map((line) => line.name),
      eventTypeName: eventTypeRow[0]?.name ?? null,
    },
    venue,
    approvedBudget:
      approvedBudget && approvedBudget.amountCents !== null
        ? {
            id: approvedBudget.id,
            versionNumber: approvedBudget.versionNumber,
            amountCents: approvedBudget.amountCents,
            approvedAt: approvedBudget.approvedAt.toISOString(),
          }
        : null,
    producer,
    agency: agency ? { id: agency.id, name: getPersonDisplayName(agency) } : null,
  };
}

export function buildContractVariableValues(input: {
  snapshot: ContractSnapshotDataJson;
  totalValueCents: number;
  technicalSpecs: string;
  contractNumber: string;
  versionNumber: number;
}): Record<string, string> {
  const { snapshot } = input;
  const client = snapshot.client;
  const partyType = snapshot.partyType;
  const isPj = partyType === 'PJ';
  const clientName = isPj
    ? (client.legalName ?? client.tradeName ?? client.name ?? '')
    : (client.name ?? client.legalName ?? client.tradeName ?? '');
  const clientAddress = formatContractAddress(client.address);
  const clientDocument = isPj ? formatCnpj(client.cnpj) : formatCpf(client.cpf);
  const documentLabel = isPj ? 'CNPJ' : 'CPF';
  const representative = client.legalRepresentative;
  const venueAddress = formatContractAddress(snapshot.venue?.address ?? null);
  const mapsQuery = snapshot.venue
    ? encodeURIComponent(
        [snapshot.venue.name, venueAddress].filter(Boolean).join(' - '),
      )
    : '';
  const googleMaps =
    snapshot.venue?.googleMapsUrl ??
    (mapsQuery ? `https://www.google.com/maps/search/?api=1&query=${mapsQuery}` : '');

  let qualification = '';

  if (isPj) {
    const legalName = client.legalName ?? client.tradeName ?? client.name ?? '';
    qualification = [
      legalName,
      client.cnpj ? `inscrita no CNPJ sob nº ${formatCnpj(client.cnpj)}` : null,
      clientAddress ? `com sede em ${clientAddress}` : null,
    ]
      .filter(Boolean)
      .join(', ');
  } else {
    qualification = [
      client.name ?? '',
      client.cpf ? `inscrito(a) no CPF sob nº ${formatCpf(client.cpf)}` : null,
      clientAddress ? `residente e domiciliado(a) em ${clientAddress}` : null,
    ]
      .filter(Boolean)
      .join(', ');
  }

  return {
    'contrato.numero': input.contractNumber,
    'contrato.versao': String(input.versionNumber),
    'contrato.data_emissao': formatDateLong(snapshot.generatedAt),
    'contrato.valor': CURRENCY.format(input.totalValueCents / 100),
    'contrato.valor_extenso': centsToPortugueseBRL(input.totalValueCents),
    'contrato.ficha_tecnica': input.technicalSpecs,

    'cliente.tipo': isPj ? 'Pessoa Jurídica' : 'Pessoa Física',
    'cliente.nome_ou_razao': clientName,
    'cliente.nome_fantasia': client.tradeName ?? '',
    'cliente.documento_label': documentLabel,
    'cliente.documento': clientDocument,
    'cliente.endereco_completo': clientAddress,
    'cliente.telefone': client.phones[0] ?? '',
    'cliente.email': client.email ?? '',
    'cliente.qualificacao_completa': qualification,

    'representante.nome': representative?.name ?? '',
    'representante.cpf': formatCpf(representative?.cpf ?? null),
    'representante.email': representative?.email ?? '',
    'representante.telefone': representative?.phone ?? '',
    'representante.vinculo': representative?.role ?? '',

    'evento.nome': snapshot.event.name,
    'evento.data': formatDateLong(snapshot.event.expectedAt),
    'evento.hora': formatTime(snapshot.event.expectedAt),
    'evento.data_hora': snapshot.event.expectedAt
      ? `${formatDateShort(snapshot.event.expectedAt)} às ${formatTime(
          snapshot.event.expectedAt,
        )}`
      : '',
    'evento.duracao': formatDuration(snapshot.event.durationMinutes),
    'evento.linhas': snapshot.event.eventLineNames.join(', '),
    'evento.tipo': snapshot.event.eventTypeName ?? '',

    'local.nome': snapshot.venue?.name ?? '',
    'local.endereco_completo': venueAddress,
    'local.cidade_uf': [
      snapshot.venue?.address.cityName,
      snapshot.venue?.address.stateUf,
    ]
      .filter(Boolean)
      .join('/'),
    'local.google_maps': googleMaps,

    'assessoria.nome': snapshot.agency?.name ?? '',
    'produtor.nome': snapshot.producer.name,
  };
}

export function renderContractTemplateHtml(input: {
  template: Pick<ContractTemplate, 'bodyHtml' | 'headerHtml' | 'footerHtml'>;
  values: Record<string, string>;
  preserveFichaPlaceholder?: boolean;
}): { bodyHtml: string; headerHtml: string; footerHtml: string } {
  const values = { ...input.values };

  if (input.preserveFichaPlaceholder) {
    delete values['contrato.ficha_tecnica'];
  }

  return {
    bodyHtml: sanitizeContractHtml(
      resolveContractVariables(input.template.bodyHtml, values),
    ),
    headerHtml: sanitizeContractHtml(
      resolveContractVariables(input.template.headerHtml, values),
    ),
    footerHtml: sanitizeContractHtml(
      resolveContractVariables(input.template.footerHtml, values),
    ),
  };
}

export function copyPageSettings(
  settings: ContractPageSettings,
): ContractPageSettings {
  return { ...settings };
}

export function technicalSpecsOrDefault(value: string | null | undefined): string {
  return value ?? '';
}

export type ContractRenderSnapshot = ContractSnapshotData;
