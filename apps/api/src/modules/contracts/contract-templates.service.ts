import {
  getPersonDisplayName,
  type ContractOwner,
  type ContractPageSettings,
  type ContractPartyType,
  type ContractReference,
  type ContractTemplate,
  type ContractTemplateCreateRequest,
  type ContractTemplateDuplicateRequest,
  type ContractTemplateListItem,
  type ContractTemplateMetaResponse,
  type ContractTemplatesQuery,
  type ContractTemplateUpdateRequest,
  type ContractVisibility,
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
  or,
  sql,
} from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  contractTemplateEventLines,
  contractTemplateEventTypes,
  contractTemplates,
  contractVersions,
  crmEventLines,
  crmEventTypes,
  people,
  users,
  type ContractPageSettingsJson,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';
import { sanitizeContractHtml } from './contract-sanitizer.js';
import { renderContractTemplatePreviewPdf } from './contract-pdf.service.js';
import { CONTRACT_TEMPLATE_VARIABLES } from './template-variables.js';

export type ContractActor = {
  userId: string;
  canAdmin: boolean;
};

type TemplateRow = typeof contractTemplates.$inferSelect;

const DEFAULT_PAGE_SETTINGS: ContractPageSettings = {
  marginTopMm: 20,
  marginRightMm: 20,
  marginBottomMm: 20,
  marginLeftMm: 20,
  backgroundAssetId: null,
  backgroundOpacity: 0.35,
  backgroundFit: 'cover',
  showPageNumbers: true,
  defaultFontFamily: 'Arial',
  defaultFontSizePt: 11,
};

export const CONTRACT_DEFAULT_PAGE_SETTINGS = DEFAULT_PAGE_SETTINGS;

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

async function ensureUniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || `modelo-${Date.now()}`;
  let candidate = root;
  let suffix = 2;

  for (;;) {
    const [existing] = await db
      .select({ id: contractTemplates.id })
      .from(contractTemplates)
      .where(eq(contractTemplates.slug, candidate))
      .limit(1);

    if (!existing || existing.id === excludeId) {
      return candidate;
    }

    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
}

async function assertEventLinesExist(ids: string[]): Promise<void> {
  if (ids.length === 0) return;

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

async function assertEventTypesExist(ids: string[]): Promise<void> {
  if (ids.length === 0) return;

  const rows = await db
    .select({ id: crmEventTypes.id })
    .from(crmEventTypes)
    .where(inArray(crmEventTypes.id, ids));

  if (rows.length !== ids.length) {
    throw new HttpError(
      400,
      'INVALID_EVENT_TYPES',
      'Um ou mais tipos de evento informados não existem.',
    );
  }
}

async function getOwnerMap(
  userIds: string[],
): Promise<Map<string, ContractOwner>> {
  const result = new Map<string, ContractOwner>();
  const uniqueIds = [...new Set(userIds.filter(Boolean))];

  if (uniqueIds.length === 0) return result;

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
    .where(inArray(users.id, uniqueIds));

  for (const row of rows) {
    result.set(row.id, {
      id: row.id,
      name: getPersonDisplayName(row),
    });
  }

  return result;
}

async function getRelationsByTemplateIds(
  templateIds: string[],
): Promise<{
  lines: Map<string, ContractReference[]>;
  types: Map<string, ContractReference[]>;
}> {
  const lines = new Map<string, ContractReference[]>();
  const types = new Map<string, ContractReference[]>();

  if (templateIds.length === 0) {
    return { lines, types };
  }

  const [lineRows, typeRows] = await Promise.all([
    db
      .select({
        templateId: contractTemplateEventLines.templateId,
        id: crmEventLines.id,
        name: crmEventLines.name,
      })
      .from(contractTemplateEventLines)
      .innerJoin(crmEventLines, eq(crmEventLines.id, contractTemplateEventLines.eventLineId))
      .where(inArray(contractTemplateEventLines.templateId, templateIds))
      .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name)),
    db
      .select({
        templateId: contractTemplateEventTypes.templateId,
        id: crmEventTypes.id,
        name: crmEventTypes.name,
      })
      .from(contractTemplateEventTypes)
      .innerJoin(crmEventTypes, eq(crmEventTypes.id, contractTemplateEventTypes.eventTypeId))
      .where(inArray(contractTemplateEventTypes.templateId, templateIds))
      .orderBy(asc(crmEventTypes.sortOrder), asc(crmEventTypes.name)),
  ]);

  for (const row of lineRows) {
    const list = lines.get(row.templateId) ?? [];
    list.push({ id: row.id, name: row.name });
    lines.set(row.templateId, list);
  }

  for (const row of typeRows) {
    const list = types.get(row.templateId) ?? [];
    list.push({ id: row.id, name: row.name });
    types.set(row.templateId, list);
  }

  return { lines, types };
}

function canModify(row: TemplateRow, actor: ContractActor): boolean {
  return actor.canAdmin || row.createdBy === actor.userId;
}

function assertReadable(row: TemplateRow, actor: ContractActor): void {
  if (
    row.visibility === 'PRIVATE' &&
    !actor.canAdmin &&
    row.createdBy !== actor.userId
  ) {
    // Do not reveal whether another producer's private template exists.
    throw new HttpError(404, 'CONTRACT_TEMPLATE_NOT_FOUND', 'Modelo não encontrado.');
  }
}

function toListItem(
  row: TemplateRow,
  actor: ContractActor,
  ownerMap: Map<string, ContractOwner>,
  lines: ContractReference[],
  types: ContractReference[],
): ContractTemplateListItem {
  const owner = row.createdBy ? (ownerMap.get(row.createdBy) ?? null) : null;
  const updatedByUser = row.updatedBy
    ? (ownerMap.get(row.updatedBy) ?? null)
    : null;
  const canEdit = canModify(row, actor);

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    visibility: row.visibility as ContractVisibility,
    partyType: row.partyType as ContractPartyType,
    isDefault: row.isDefault,
    isActive: row.isActive,
    eventLines: lines,
    eventTypes: types,
    owner,
    updatedByUser,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    canEdit,
    canDelete: canEdit,
    isOtherUsersPrivate:
      row.visibility === 'PRIVATE' && row.createdBy !== actor.userId,
  };
}

function toTemplate(
  row: TemplateRow,
  actor: ContractActor,
  ownerMap: Map<string, ContractOwner>,
  lines: ContractReference[],
  types: ContractReference[],
): ContractTemplate {
  return {
    ...toListItem(row, actor, ownerMap, lines, types),
    bodyHtml: row.bodyHtml,
    headerHtml: row.headerHtml,
    footerHtml: row.footerHtml,
    pageSettings: row.pageSettings as ContractPageSettings,
  };
}

async function loadTemplateRow(templateId: string): Promise<TemplateRow> {
  const [row] = await db
    .select()
    .from(contractTemplates)
    .where(eq(contractTemplates.id, templateId))
    .limit(1);

  if (!row) {
    throw new HttpError(404, 'CONTRACT_TEMPLATE_NOT_FOUND', 'Modelo não encontrado.');
  }

  return row;
}

async function loadTemplateDetail(
  row: TemplateRow,
  actor: ContractActor,
): Promise<ContractTemplate> {
  assertReadable(row, actor);
  const ownerMap = await getOwnerMap(
    [row.createdBy, row.updatedBy].filter((id): id is string => Boolean(id)),
  );
  const relations = await getRelationsByTemplateIds([row.id]);
  return toTemplate(
    row,
    actor,
    ownerMap,
    relations.lines.get(row.id) ?? [],
    relations.types.get(row.id) ?? [],
  );
}

export async function listContractTemplates(
  query: ContractTemplatesQuery,
  actor: ContractActor,
): Promise<ContractTemplateListItem[]> {
  const conditions = [];

  if (!actor.canAdmin) {
    conditions.push(
      or(
        eq(contractTemplates.visibility, 'PUBLIC'),
        and(
          eq(contractTemplates.visibility, 'PRIVATE'),
          eq(contractTemplates.createdBy, actor.userId),
        ),
      ),
    );
  }

  if (query.visibility !== 'ALL') {
    conditions.push(eq(contractTemplates.visibility, query.visibility));
  }

  if (query.q) {
    const pattern = `%${query.q}%`;
    const search = or(
      ilike(contractTemplates.name, pattern),
      ilike(contractTemplates.slug, pattern),
      ilike(contractTemplates.description, pattern),
    );
    if (search) conditions.push(search);
  }

  if (query.partyType && query.partyType !== 'ALL') {
    conditions.push(eq(contractTemplates.partyType, query.partyType));
  }

  if (query.isActive !== undefined) {
    conditions.push(eq(contractTemplates.isActive, query.isActive));
  }

  if (query.eventLineId) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(contractTemplateEventLines)
          .where(
            and(
              eq(contractTemplateEventLines.templateId, contractTemplates.id),
              eq(contractTemplateEventLines.eventLineId, query.eventLineId),
            ),
          ),
      ),
    );
  }

  if (query.eventTypeId) {
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(contractTemplateEventTypes)
          .where(
            and(
              eq(contractTemplateEventTypes.templateId, contractTemplates.id),
              eq(contractTemplateEventTypes.eventTypeId, query.eventTypeId),
            ),
          ),
      ),
    );
  }

  const rows = await db
    .select()
    .from(contractTemplates)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(contractTemplates.updatedAt), asc(contractTemplates.name));

  const ids = rows.map((row) => row.id);
  const [ownerMap, relations] = await Promise.all([
    getOwnerMap(
      rows.flatMap((row) => [row.createdBy, row.updatedBy]).filter(
        (id): id is string => Boolean(id),
      ),
    ),
    getRelationsByTemplateIds(ids),
  ]);

  return rows.map((row) =>
    toListItem(
      row,
      actor,
      ownerMap,
      relations.lines.get(row.id) ?? [],
      relations.types.get(row.id) ?? [],
    ),
  );
}

export async function getContractTemplate(
  templateId: string,
  actor: ContractActor,
): Promise<ContractTemplate> {
  const row = await loadTemplateRow(templateId);
  return loadTemplateDetail(row, actor);
}

export async function getContractTemplateMeta(): Promise<ContractTemplateMetaResponse> {
  const [lines, types] = await Promise.all([
    db
      .select({ id: crmEventLines.id, name: crmEventLines.name })
      .from(crmEventLines)
      .where(eq(crmEventLines.isActive, true))
      .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name)),
    db
      .select({ id: crmEventTypes.id, name: crmEventTypes.name })
      .from(crmEventTypes)
      .where(eq(crmEventTypes.isActive, true))
      .orderBy(asc(crmEventTypes.sortOrder), asc(crmEventTypes.name)),
  ]);

  return {
    variables: CONTRACT_TEMPLATE_VARIABLES,
    eventLines: lines,
    eventTypes: types,
  };
}

async function insertRelations(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  templateId: string,
  eventLineIds: string[],
  eventTypeIds: string[],
): Promise<void> {
  if (eventLineIds.length > 0) {
    await tx.insert(contractTemplateEventLines).values(
      eventLineIds.map((eventLineId) => ({ templateId, eventLineId })),
    );
  }

  if (eventTypeIds.length > 0) {
    await tx.insert(contractTemplateEventTypes).values(
      eventTypeIds.map((eventTypeId) => ({ templateId, eventTypeId })),
    );
  }
}

export async function createContractTemplate(
  input: ContractTemplateCreateRequest,
  actor: ContractActor,
): Promise<ContractTemplate> {
  await Promise.all([
    assertEventLinesExist(input.eventLineIds),
    assertEventTypesExist(input.eventTypeIds),
  ]);

  const slug = await ensureUniqueSlug(input.slug ?? slugify(input.name));
  const bodyHtml = sanitizeContractHtml(input.bodyHtml);
  const headerHtml = sanitizeContractHtml(input.headerHtml);
  const footerHtml = sanitizeContractHtml(input.footerHtml);

  let createdId: string | undefined;

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(contractTemplates)
      .values({
        name: input.name,
        slug,
        description: input.description,
        visibility: input.visibility,
        partyType: input.partyType,
        isDefault: input.isDefault,
        isActive: input.isActive,
        bodyHtml,
        headerHtml,
        footerHtml,
        pageSettings: (input.pageSettings ?? CONTRACT_DEFAULT_PAGE_SETTINGS) as ContractPageSettingsJson,
        createdBy: actor.userId,
        updatedBy: actor.userId,
        updatedAt: new Date(),
      })
      .returning({ id: contractTemplates.id });

    if (!created) throw new Error('Unable to create contract template');
    createdId = created.id;
    await insertRelations(tx, created.id, input.eventLineIds, input.eventTypeIds);
  });

  if (!createdId) throw new Error('Contract template was not created');
  return getContractTemplate(createdId, actor);
}

export async function updateContractTemplate(
  templateId: string,
  input: ContractTemplateUpdateRequest,
  actor: ContractActor,
): Promise<ContractTemplate> {
  const row = await loadTemplateRow(templateId);
  assertReadable(row, actor);

  if (!canModify(row, actor)) {
    throw new HttpError(
      403,
      'CONTRACT_TEMPLATE_FORBIDDEN',
      'Você só pode editar seus próprios modelos.',
    );
  }

  if (input.eventLineIds) await assertEventLinesExist(input.eventLineIds);
  if (input.eventTypeIds) await assertEventTypesExist(input.eventTypeIds);

  const updates: Partial<typeof contractTemplates.$inferInsert> = {
    updatedBy: actor.userId,
    updatedAt: new Date(),
  };

  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description;
  if (input.visibility !== undefined) updates.visibility = input.visibility;
  if (input.partyType !== undefined) updates.partyType = input.partyType;
  if (input.isDefault !== undefined) updates.isDefault = input.isDefault;
  if (input.isActive !== undefined) updates.isActive = input.isActive;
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
      ...(row.pageSettings as ContractPageSettings),
      ...input.pageSettings,
    } as ContractPageSettingsJson;
  }

  await db.transaction(async (tx) => {
    await tx
      .update(contractTemplates)
      .set(updates)
      .where(eq(contractTemplates.id, templateId));

    if (input.eventLineIds !== undefined) {
      await tx
        .delete(contractTemplateEventLines)
        .where(eq(contractTemplateEventLines.templateId, templateId));
      await insertRelations(tx, templateId, input.eventLineIds, []);
    }

    if (input.eventTypeIds !== undefined) {
      await tx
        .delete(contractTemplateEventTypes)
        .where(eq(contractTemplateEventTypes.templateId, templateId));
      await insertRelations(tx, templateId, [], input.eventTypeIds);
    }
  });

  return getContractTemplate(templateId, actor);
}

export async function duplicateContractTemplate(
  templateId: string,
  input: ContractTemplateDuplicateRequest,
  actor: ContractActor,
): Promise<ContractTemplate> {
  const source = await loadTemplateRow(templateId);
  assertReadable(source, actor);

  const [lines, types] = await Promise.all([
    db
      .select({ id: contractTemplateEventLines.eventLineId })
      .from(contractTemplateEventLines)
      .where(eq(contractTemplateEventLines.templateId, templateId)),
    db
      .select({ id: contractTemplateEventTypes.eventTypeId })
      .from(contractTemplateEventTypes)
      .where(eq(contractTemplateEventTypes.templateId, templateId)),
  ]);

  const name = input.name ?? `${source.name} (cópia)`;
  const slug = await ensureUniqueSlug(slugify(name));

  const [created] = await db
    .insert(contractTemplates)
    .values({
      name,
      slug,
      description: source.description,
      visibility: input.visibility,
      partyType: source.partyType,
      isDefault: false,
      isActive: true,
      bodyHtml: source.bodyHtml,
      headerHtml: source.headerHtml,
      footerHtml: source.footerHtml,
      pageSettings: source.pageSettings,
      createdBy: actor.userId,
      updatedBy: actor.userId,
      updatedAt: new Date(),
    })
    .returning({ id: contractTemplates.id });

  if (!created) throw new Error('Unable to duplicate contract template');

  await db.transaction(async (tx) => {
    await insertRelations(
      tx,
      created.id,
      lines.map((line) => line.id),
      types.map((type) => type.id),
    );
  });

  return getContractTemplate(created.id, actor);
}

export async function deleteContractTemplate(
  templateId: string,
  actor: ContractActor,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const row = await loadTemplateRow(templateId);
  assertReadable(row, actor);

  if (!canModify(row, actor)) {
    throw new HttpError(
      403,
      'CONTRACT_TEMPLATE_FORBIDDEN',
      'Você só pode excluir seus próprios modelos.',
    );
  }

  const [usage] = await db
    .select({ value: count() })
    .from(contractVersions)
    .where(eq(contractVersions.sourceTemplateId, templateId));

  if (Number(usage?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o modelo '${row.name}' porque ele já foi usado em ${Number(usage?.value ?? 0)} versão(ões) de contrato.`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(contractTemplates).where(eq(contractTemplates.id, templateId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'contract_templates',
        entityType: 'contract_template',
        entityId: row.id,
        snapshot: {
          id: row.id,
          name: row.name,
          slug: row.slug,
          visibility: row.visibility,
          partyType: row.partyType,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o modelo '${row.name}' porque existem contratos vinculados.`,
      );
    }
    throw error;
  }
}

export async function renderContractTemplatePreview(
  templateId: string,
  actor: ContractActor,
): Promise<Buffer> {
  const row = await loadTemplateRow(templateId);
  assertReadable(row, actor);
  const detail = await loadTemplateDetail(row, actor);
  return renderContractTemplatePreviewPdf(detail);
}
