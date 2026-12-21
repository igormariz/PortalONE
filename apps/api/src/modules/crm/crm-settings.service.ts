import type {
  CrmEventComplexity,
  CrmEventComplexityCreateRequest,
  CrmEventComplexityUpdateRequest,
  CrmEventTypeCreateRequest,
  CrmEventTypeUpdateRequest,
  CrmReferenceCreateRequest,
  CrmReferenceItem,
  CrmReferenceUpdateRequest,
  CrmStage,
  CrmStageCreateRequest,
  CrmStageReorderRequest,
  CrmStageUpdateRequest,
} from '@portalone/shared';
import { and, asc, count, eq, inArray, ne, sql } from 'drizzle-orm';
import { recordDeleteAuditTx, type DeleteAuditContext } from '../../auth/audit.js';
import { db } from '../../db/client.js';
import {
  contractTemplateEventLines,
  contractTemplateEventTypes,
  crmEventComplexities,
  crmEventLines,
  crmLeadEventLines,
  crmLeadSources,
  crmLeads,
  crmLossReasons,
  crmStages,
  crmEventTypes,
  eventEventLines,
  events,
} from '../../db/schema/index.js';
import {
  catalogReferenceSlugBase,
  compareCatalogReferenceNamesPtBr,
  uniqueCatalogReferenceSlug,
} from '../../lib/catalog-reference.js';
import { HttpError } from '../../lib/http-error.js';
import { getPostgresErrorCode } from '../../lib/postgres.js';

export function toCrmStage(row: typeof crmStages.$inferSelect): CrmStage {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    color: row.color,
    sortOrder: row.sortOrder,
    stageKind: row.stageKind as CrmStage['stageKind'],
    isActive: row.isActive,
    autoAdvanceOnComplete: row.autoAdvanceOnComplete,
    autoAdvanceTrigger: row.autoAdvanceTrigger as CrmStage['autoAdvanceTrigger'],
    autoTaskEnabled: row.autoTaskEnabled,
    autoTaskTitle: row.autoTaskTitle,
    autoTaskInstructions: row.autoTaskInstructions,
    autoTaskDeadlineDays: row.autoTaskDeadlineDays,
    requireObservationToComplete: row.requireObservationToComplete,
    requireBudgetToAdvance: row.requireBudgetToAdvance,
    requireApprovedBudgetToAdvance: row.requireApprovedBudgetToAdvance,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toReference(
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

export function toCrmEventComplexity(
  row: typeof crmEventComplexities.$inferSelect,
): CrmEventComplexity {
  return {
    id: row.id,
    name: row.name,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function slugConflict(error: unknown, message: string): never {
  if (getPostgresErrorCode(error) === '23505') {
    throw new HttpError(409, 'CRM_SLUG_IN_USE', message);
  }

  throw error;
}

export function compareCrmReferenceNamesPtBr(
  left: { name: string },
  right: { name: string },
): number {
  return compareCatalogReferenceNamesPtBr(left, right);
}

type CrmReferenceTable =
  | typeof crmLeadSources
  | typeof crmEventLines
  | typeof crmEventTypes
  | typeof crmLossReasons;

type ReferenceOrderExecutor = Pick<typeof db, 'select' | 'update'>;

async function resequenceCrmReferenceSortOrders(
  executor: ReferenceOrderExecutor,
  table: CrmReferenceTable,
): Promise<void> {
  const rows = await executor
    .select({ id: table.id, name: table.name })
    .from(table);
  const sorted = [...rows].sort(compareCrmReferenceNamesPtBr);

  for (let index = 0; index < sorted.length; index += 1) {
    const row = sorted[index];
    if (!row) continue;

    await executor
      .update(table)
      .set({ sortOrder: (index + 1) * 10 })
      .where(eq(table.id, row.id));
  }
}

// ---------------------------------------------------------------------------
// Stages
// ---------------------------------------------------------------------------

export async function listCrmStages(): Promise<CrmStage[]> {
  const rows = await db
    .select()
    .from(crmStages)
    .orderBy(asc(crmStages.sortOrder), asc(crmStages.name));

  return rows.map(toCrmStage);
}

export async function getCrmStageById(stageId: string): Promise<CrmStage | null> {
  const [row] = await db
    .select()
    .from(crmStages)
    .where(eq(crmStages.id, stageId))
    .limit(1);

  return row ? toCrmStage(row) : null;
}

export async function createCrmStage(
  input: CrmStageCreateRequest,
): Promise<CrmStage> {
  try {
    const [created] = await db
      .insert(crmStages)
      .values({
        slug: input.slug,
        name: input.name,
        color: input.color,
        sortOrder: input.sortOrder,
        stageKind: input.stageKind,
        isActive: input.isActive,
        autoAdvanceOnComplete: input.autoAdvanceOnComplete,
        autoAdvanceTrigger: input.autoAdvanceTrigger,
        autoTaskEnabled: input.autoTaskEnabled,
        autoTaskTitle: input.autoTaskTitle,
        autoTaskInstructions: input.autoTaskInstructions,
        autoTaskDeadlineDays: input.autoTaskDeadlineDays,
        requireObservationToComplete: input.requireObservationToComplete,
        requireBudgetToAdvance: input.requireBudgetToAdvance,
        requireApprovedBudgetToAdvance: input.requireApprovedBudgetToAdvance,
      })
      .returning();

    if (!created) {
      throw new Error('Unable to create CRM stage');
    }

    return toCrmStage(created);
  } catch (error) {
    slugConflict(error, 'Já existe uma etapa do Kanban com este identificador.');
  }
}

export async function updateCrmStage(
  stageId: string,
  input: CrmStageUpdateRequest,
): Promise<CrmStage> {
  const updates: Partial<typeof crmStages.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.name !== undefined) updates.name = input.name;
  if (input.color !== undefined) updates.color = input.color;
  if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;
  if (input.stageKind !== undefined) updates.stageKind = input.stageKind;
  if (input.isActive !== undefined) updates.isActive = input.isActive;
  if (input.autoAdvanceOnComplete !== undefined) {
    updates.autoAdvanceOnComplete = input.autoAdvanceOnComplete;
  }
  if (input.autoAdvanceTrigger !== undefined) {
    updates.autoAdvanceTrigger = input.autoAdvanceTrigger;
  }
  if (input.autoTaskEnabled !== undefined) {
    updates.autoTaskEnabled = input.autoTaskEnabled;
  }
  if (input.autoTaskTitle !== undefined) updates.autoTaskTitle = input.autoTaskTitle;
  if (input.autoTaskInstructions !== undefined) {
    updates.autoTaskInstructions = input.autoTaskInstructions;
  }
  if (input.autoTaskDeadlineDays !== undefined) {
    updates.autoTaskDeadlineDays = input.autoTaskDeadlineDays;
  }
  if (input.requireObservationToComplete !== undefined) {
    updates.requireObservationToComplete = input.requireObservationToComplete;
  }
  if (input.requireBudgetToAdvance !== undefined) {
    updates.requireBudgetToAdvance = input.requireBudgetToAdvance;
  }
  if (input.requireApprovedBudgetToAdvance !== undefined) {
    updates.requireApprovedBudgetToAdvance =
      input.requireApprovedBudgetToAdvance;
  }

  const [updated] = await db
    .update(crmStages)
    .set(updates)
    .where(eq(crmStages.id, stageId))
    .returning();

  if (!updated) {
    throw new HttpError(404, 'CRM_STAGE_NOT_FOUND', 'Etapa do Kanban não encontrada.');
  }

  return toCrmStage(updated);
}

export async function deleteCrmStage(
  stageId: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [stage] = await db
    .select()
    .from(crmStages)
    .where(eq(crmStages.id, stageId))
    .limit(1);

  if (!stage) {
    throw new HttpError(404, 'CRM_STAGE_NOT_FOUND', 'Etapa do Kanban não encontrada.');
  }

  const [leadUsage] = await db
    .select({ value: count() })
    .from(crmLeads)
    .where(eq(crmLeads.stageId, stageId));

  if ((leadUsage?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir a etapa '${stage.name}' porque existem ${Number(leadUsage?.value ?? 0)} lead(s) vinculado(s).`,
    );
  }

  if (
    stage.stageKind === 'TRIAGE' ||
    stage.stageKind === 'WON' ||
    stage.stageKind === 'LOST' ||
    stage.stageKind === 'CLOSING'
  ) {
    const [sameKindUsage] = await db
      .select({ value: count() })
      .from(crmStages)
      .where(eq(crmStages.stageKind, stage.stageKind));

    if ((sameKindUsage?.value ?? 0) <= 1) {
      throw new HttpError(
        409,
        'CRM_STAGE_REQUIRED',
        `Não é possível excluir a única etapa obrigatória '${stage.name}' do funil.`,
      );
    }
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(crmStages).where(eq(crmStages.id, stageId));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'crm_settings',
        entityType: 'crm_stage',
        entityId: stage.id,
        snapshot: {
          id: stage.id,
          slug: stage.slug,
          name: stage.name,
          stageKind: stage.stageKind,
        },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir a etapa '${stage.name}' porque existem leads ou tarefas vinculados.`,
      );
    }

    throw error;
  }
}

export async function reorderCrmStages(input: CrmStageReorderRequest): Promise<CrmStage[]> {
  const ids = input.items.map((item) => item.id);
  const existing = await db
    .select({ id: crmStages.id })
    .from(crmStages)
    .where(inArray(crmStages.id, ids));

  if (existing.length !== ids.length) {
    throw new HttpError(
      400,
      'INVALID_STAGE_ORDER',
      'Uma ou mais etapas informadas não existem.',
    );
  }

  await db.transaction(async (tx) => {
    for (const item of input.items) {
      await tx
        .update(crmStages)
        .set({ sortOrder: item.sortOrder, updatedAt: new Date() })
        .where(eq(crmStages.id, item.id));
    }
  });

  return listCrmStages();
}

// ---------------------------------------------------------------------------
// Reference lists
// ---------------------------------------------------------------------------

export async function listCrmLeadSources(): Promise<CrmReferenceItem[]> {
  const rows = await db.select().from(crmLeadSources);

  return rows.map(toReference).sort(compareCrmReferenceNamesPtBr);
}

export async function createCrmLeadSource(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({
          slug: crmLeadSources.slug,
          sortOrder: crmLeadSources.sortOrder,
        })
        .from(crmLeadSources);
      const usedSlugs = new Set(existing.map((row) => row.slug));
      const slug = uniqueCatalogReferenceSlug(
        catalogReferenceSlugBase(input.name, 'origem'),
        usedSlugs,
      );
      const nextSortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 10;

      const [created] = await tx
        .insert(crmLeadSources)
        .values({
          slug,
          name: input.name,
          isActive: input.isActive ?? true,
          sortOrder: nextSortOrder,
        })
        .returning();

      if (!created) throw new Error('Unable to create lead source');

      await resequenceCrmReferenceSortOrders(tx, crmLeadSources);

      const [finalRow] = await tx
        .select()
        .from(crmLeadSources)
        .where(eq(crmLeadSources.id, created.id))
        .limit(1);

      return toReference(finalRow ?? created);
    });
  } catch (error) {
    slugConflict(error, 'Já existe uma origem de lead com este identificador.');
  }
}

export async function updateCrmLeadSource(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(crmLeadSources)
        .where(eq(crmLeadSources.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(
          404,
          'CRM_LEAD_SOURCE_NOT_FOUND',
          'Origem de lead não encontrada.',
        );
      }

      const updates: Partial<typeof crmLeadSources.$inferInsert> = {
        updatedAt: new Date(),
      };
      const nameChanged =
        input.name !== undefined && input.name !== existing.name;

      if (input.name !== undefined) {
        updates.name = input.name;
      }

      if (input.isActive !== undefined) {
        updates.isActive = input.isActive;
      }

      if (nameChanged && input.name !== undefined) {
        const rows = await tx
          .select({ id: crmLeadSources.id, slug: crmLeadSources.slug })
          .from(crmLeadSources);
        const usedSlugs = new Set(
          rows.filter((row) => row.id !== id).map((row) => row.slug),
        );
        updates.slug = uniqueCatalogReferenceSlug(
          catalogReferenceSlugBase(input.name, 'origem'),
          usedSlugs,
        );
      }

      await tx
        .update(crmLeadSources)
        .set(updates)
        .where(eq(crmLeadSources.id, id));

      if (nameChanged) {
        await resequenceCrmReferenceSortOrders(tx, crmLeadSources);
      }

      const [updated] = await tx
        .select()
        .from(crmLeadSources)
        .where(eq(crmLeadSources.id, id))
        .limit(1);

      if (!updated) {
        throw new HttpError(
          404,
          'CRM_LEAD_SOURCE_NOT_FOUND',
          'Origem de lead não encontrada.',
        );
      }

      return toReference(updated);
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    slugConflict(error, 'Já existe uma origem de lead com este identificador.');
  }
}

export async function deleteCrmLeadSource(
  id: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [target] = await db
    .select()
    .from(crmLeadSources)
    .where(eq(crmLeadSources.id, id))
    .limit(1);

  if (!target) {
    throw new HttpError(404, 'CRM_LEAD_SOURCE_NOT_FOUND', 'Origem de lead não encontrada.');
  }

  const [linked] = await db
    .select({ value: count() })
    .from(crmLeads)
    .where(eq(crmLeads.leadSourceId, id));

  if ((linked?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir a origem '${target.name}' porque está vinculada a ${Number(linked?.value ?? 0)} lead(s).`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(crmLeadSources).where(eq(crmLeadSources.id, id));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'crm_settings',
        entityType: 'crm_lead_source',
        entityId: target.id,
        snapshot: { id: target.id, slug: target.slug, name: target.name },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir a origem '${target.name}' porque existem registros vinculados.`,
      );
    }
    throw error;
  }
}

export async function listCrmEventLines(): Promise<CrmReferenceItem[]> {
  const rows = await db.select().from(crmEventLines);

  return rows.map(toReference).sort(compareCrmReferenceNamesPtBr);
}

export async function createCrmEventLine(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({
          slug: crmEventLines.slug,
          sortOrder: crmEventLines.sortOrder,
        })
        .from(crmEventLines);
      const usedSlugs = new Set(existing.map((row) => row.slug));
      const slug = uniqueCatalogReferenceSlug(
        catalogReferenceSlugBase(input.name, 'linha-de-evento'),
        usedSlugs,
      );
      const nextSortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 10;

      const [created] = await tx
        .insert(crmEventLines)
        .values({
          slug,
          name: input.name,
          isActive: input.isActive ?? true,
          sortOrder: nextSortOrder,
        })
        .returning();

      if (!created) throw new Error('Unable to create event line');

      await resequenceCrmReferenceSortOrders(tx, crmEventLines);

      const [finalRow] = await tx
        .select()
        .from(crmEventLines)
        .where(eq(crmEventLines.id, created.id))
        .limit(1);

      return toReference(finalRow ?? created);
    });
  } catch (error) {
    slugConflict(error, 'Já existe uma linha de evento com este identificador.');
  }
}

export async function updateCrmEventLine(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(crmEventLines)
        .where(eq(crmEventLines.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(
          404,
          'CRM_EVENT_LINE_NOT_FOUND',
          'Linha de evento não encontrada.',
        );
      }

      const updates: Partial<typeof crmEventLines.$inferInsert> = {
        updatedAt: new Date(),
      };
      const nameChanged =
        input.name !== undefined && input.name !== existing.name;

      if (input.name !== undefined) {
        updates.name = input.name;
      }

      if (input.isActive !== undefined) {
        updates.isActive = input.isActive;
      }

      if (nameChanged && input.name !== undefined) {
        const rows = await tx
          .select({ id: crmEventLines.id, slug: crmEventLines.slug })
          .from(crmEventLines);
        const usedSlugs = new Set(
          rows.filter((row) => row.id !== id).map((row) => row.slug),
        );
        updates.slug = uniqueCatalogReferenceSlug(
          catalogReferenceSlugBase(input.name, 'linha-de-evento'),
          usedSlugs,
        );
      }

      await tx
        .update(crmEventLines)
        .set(updates)
        .where(eq(crmEventLines.id, id));

      if (nameChanged) {
        await resequenceCrmReferenceSortOrders(tx, crmEventLines);
      }

      const [updated] = await tx
        .select()
        .from(crmEventLines)
        .where(eq(crmEventLines.id, id))
        .limit(1);

      if (!updated) {
        throw new HttpError(
          404,
          'CRM_EVENT_LINE_NOT_FOUND',
          'Linha de evento não encontrada.',
        );
      }

      return toReference(updated);
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    slugConflict(error, 'Já existe uma linha de evento com este identificador.');
  }
}

export async function deleteCrmEventLine(
  id: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [target] = await db
    .select()
    .from(crmEventLines)
    .where(eq(crmEventLines.id, id))
    .limit(1);

  if (!target) {
    throw new HttpError(404, 'CRM_EVENT_LINE_NOT_FOUND', 'Linha de evento não encontrada.');
  }

  const [[leadLinks], [eventLinks], [templateLinks]] = await Promise.all([
    db
      .select({ value: count() })
      .from(crmLeadEventLines)
      .where(eq(crmLeadEventLines.eventLineId, id)),
    db
      .select({ value: count() })
      .from(eventEventLines)
      .where(eq(eventEventLines.eventLineId, id)),
    db
      .select({ value: count() })
      .from(contractTemplateEventLines)
      .where(eq(contractTemplateEventLines.eventLineId, id)),
  ]);

  const reasons: string[] = [];
  if (Number(leadLinks?.value ?? 0) > 0) reasons.push(`${Number(leadLinks?.value ?? 0)} lead(s)`);
  if (Number(eventLinks?.value ?? 0) > 0) reasons.push(`${Number(eventLinks?.value ?? 0)} evento(s)`);
  if (Number(templateLinks?.value ?? 0) > 0) {
    reasons.push(`${Number(templateLinks?.value ?? 0)} modelo(s) de contrato`);
  }

  if (reasons.length > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir a linha '${target.name}' porque está vinculada a ${reasons.join(', ')}.`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(crmEventLines).where(eq(crmEventLines.id, id));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'crm_settings',
        entityType: 'crm_event_line',
        entityId: target.id,
        snapshot: { id: target.id, slug: target.slug, name: target.name },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir a linha '${target.name}' porque existem registros vinculados.`,
      );
    }
    throw error;
  }
}

export async function listCrmEventTypes(): Promise<CrmReferenceItem[]> {
  const rows = await db.select().from(crmEventTypes);

  return rows.map(toReference).sort(compareCrmReferenceNamesPtBr);
}

export async function createCrmEventType(
  input: CrmEventTypeCreateRequest,
): Promise<CrmReferenceItem> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({
          slug: crmEventTypes.slug,
          sortOrder: crmEventTypes.sortOrder,
        })
        .from(crmEventTypes);
      const usedSlugs = new Set(existing.map((row) => row.slug));
      const slug = uniqueCatalogReferenceSlug(
        catalogReferenceSlugBase(input.name, 'tipo-de-evento'),
        usedSlugs,
      );
      const nextSortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 10;

      const [created] = await tx
        .insert(crmEventTypes)
        .values({
          slug,
          name: input.name,
          isActive: input.isActive ?? true,
          sortOrder: nextSortOrder,
        })
        .returning();

      if (!created) throw new Error('Unable to create event type');

      await resequenceCrmReferenceSortOrders(tx, crmEventTypes);

      const [finalRow] = await tx
        .select()
        .from(crmEventTypes)
        .where(eq(crmEventTypes.id, created.id))
        .limit(1);

      return toReference(finalRow ?? created);
    });
  } catch (error) {
    slugConflict(error, 'Já existe um tipo de evento com este identificador.');
  }
}

export async function updateCrmEventType(
  id: string,
  input: CrmEventTypeUpdateRequest,
): Promise<CrmReferenceItem> {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(crmEventTypes)
        .where(eq(crmEventTypes.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(
          404,
          'CRM_EVENT_TYPE_NOT_FOUND',
          'Tipo de evento não encontrado.',
        );
      }

      const updates: Partial<typeof crmEventTypes.$inferInsert> = {
        updatedAt: new Date(),
      };
      const nameChanged =
        input.name !== undefined && input.name !== existing.name;

      if (input.name !== undefined) {
        updates.name = input.name;
      }

      if (input.isActive !== undefined) {
        updates.isActive = input.isActive;
      }

      if (nameChanged && input.name !== undefined) {
        const rows = await tx
          .select({ id: crmEventTypes.id, slug: crmEventTypes.slug })
          .from(crmEventTypes);
        const usedSlugs = new Set(
          rows.filter((row) => row.id !== id).map((row) => row.slug),
        );
        updates.slug = uniqueCatalogReferenceSlug(
          catalogReferenceSlugBase(input.name, 'tipo-de-evento'),
          usedSlugs,
        );
      }

      await tx
        .update(crmEventTypes)
        .set(updates)
        .where(eq(crmEventTypes.id, id));

      if (nameChanged) {
        await resequenceCrmReferenceSortOrders(tx, crmEventTypes);
      }

      const [updated] = await tx
        .select()
        .from(crmEventTypes)
        .where(eq(crmEventTypes.id, id))
        .limit(1);

      if (!updated) {
        throw new HttpError(
          404,
          'CRM_EVENT_TYPE_NOT_FOUND',
          'Tipo de evento não encontrado.',
        );
      }

      return toReference(updated);
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    slugConflict(error, 'Já existe um tipo de evento com este identificador.');
  }
}

export async function deleteCrmEventType(
  id: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [target] = await db
    .select()
    .from(crmEventTypes)
    .where(eq(crmEventTypes.id, id))
    .limit(1);

  if (!target) {
    throw new HttpError(404, 'CRM_EVENT_TYPE_NOT_FOUND', 'Tipo de evento não encontrado.');
  }

  const [[leadLinks], [eventLinks], [templateLinks]] = await Promise.all([
    db
      .select({ value: count() })
      .from(crmLeads)
      .where(eq(crmLeads.eventTypeId, id)),
    db
      .select({ value: count() })
      .from(events)
      .where(eq(events.eventTypeId, id)),
    db
      .select({ value: count() })
      .from(contractTemplateEventTypes)
      .where(eq(contractTemplateEventTypes.eventTypeId, id)),
  ]);

  const reasons: string[] = [];
  if (Number(leadLinks?.value ?? 0) > 0) reasons.push(`${Number(leadLinks?.value ?? 0)} lead(s)`);
  if (Number(eventLinks?.value ?? 0) > 0) reasons.push(`${Number(eventLinks?.value ?? 0)} evento(s)`);
  if (Number(templateLinks?.value ?? 0) > 0) {
    reasons.push(`${Number(templateLinks?.value ?? 0)} modelo(s) de contrato`);
  }

  if (reasons.length > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o tipo de evento '${target.name}' porque está vinculado a ${reasons.join(', ')}.`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(crmEventTypes).where(eq(crmEventTypes.id, id));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'crm_settings',
        entityType: 'crm_event_type',
        entityId: target.id,
        snapshot: { id: target.id, slug: target.slug, name: target.name },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o tipo de evento '${target.name}' porque existem registros vinculados.`,
      );
    }
    throw error;
  }
}

export async function listCrmLossReasons(): Promise<CrmReferenceItem[]> {
  const rows = await db.select().from(crmLossReasons);

  return rows.map(toReference).sort(compareCrmReferenceNamesPtBr);
}

export async function createCrmLossReason(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({
          slug: crmLossReasons.slug,
          sortOrder: crmLossReasons.sortOrder,
        })
        .from(crmLossReasons);
      const usedSlugs = new Set(existing.map((row) => row.slug));
      const slug = uniqueCatalogReferenceSlug(
        catalogReferenceSlugBase(input.name, 'motivo-de-perda'),
        usedSlugs,
      );
      const nextSortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 10;

      const [created] = await tx
        .insert(crmLossReasons)
        .values({
          slug,
          name: input.name,
          isActive: input.isActive ?? true,
          sortOrder: nextSortOrder,
        })
        .returning();

      if (!created) throw new Error('Unable to create loss reason');

      await resequenceCrmReferenceSortOrders(tx, crmLossReasons);

      const [finalRow] = await tx
        .select()
        .from(crmLossReasons)
        .where(eq(crmLossReasons.id, created.id))
        .limit(1);

      return toReference(finalRow ?? created);
    });
  } catch (error) {
    slugConflict(error, 'Já existe um motivo de perda com este identificador.');
  }
}

export async function updateCrmLossReason(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(crmLossReasons)
        .where(eq(crmLossReasons.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(
          404,
          'CRM_LOSS_REASON_NOT_FOUND',
          'Motivo de perda não encontrado.',
        );
      }

      const updates: Partial<typeof crmLossReasons.$inferInsert> = {
        updatedAt: new Date(),
      };
      const nameChanged =
        input.name !== undefined && input.name !== existing.name;

      if (input.name !== undefined) {
        updates.name = input.name;
      }

      if (input.isActive !== undefined) {
        updates.isActive = input.isActive;
      }

      if (nameChanged && input.name !== undefined) {
        const rows = await tx
          .select({ id: crmLossReasons.id, slug: crmLossReasons.slug })
          .from(crmLossReasons);
        const usedSlugs = new Set(
          rows.filter((row) => row.id !== id).map((row) => row.slug),
        );
        updates.slug = uniqueCatalogReferenceSlug(
          catalogReferenceSlugBase(input.name, 'motivo-de-perda'),
          usedSlugs,
        );
      }

      await tx
        .update(crmLossReasons)
        .set(updates)
        .where(eq(crmLossReasons.id, id));

      if (nameChanged) {
        await resequenceCrmReferenceSortOrders(tx, crmLossReasons);
      }

      const [updated] = await tx
        .select()
        .from(crmLossReasons)
        .where(eq(crmLossReasons.id, id))
        .limit(1);

      if (!updated) {
        throw new HttpError(
          404,
          'CRM_LOSS_REASON_NOT_FOUND',
          'Motivo de perda não encontrado.',
        );
      }

      return toReference(updated);
    });
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    slugConflict(error, 'Já existe um motivo de perda com este identificador.');
  }
}

export async function deleteCrmLossReason(
  id: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [target] = await db
    .select()
    .from(crmLossReasons)
    .where(eq(crmLossReasons.id, id))
    .limit(1);

  if (!target) {
    throw new HttpError(404, 'CRM_LOSS_REASON_NOT_FOUND', 'Motivo de perda não encontrado.');
  }

  const [linked] = await db
    .select({ value: count() })
    .from(crmLeads)
    .where(eq(crmLeads.lossReasonId, id));

  if ((linked?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'DELETE_CONFLICT',
      `Não é possível excluir o motivo '${target.name}' porque está vinculado a ${Number(linked?.value ?? 0)} lead(s).`,
    );
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(crmLossReasons).where(eq(crmLossReasons.id, id));
      await recordDeleteAuditTx(tx, {
        actorUserId: auditContext.actorUserId,
        ipAddress: auditContext.ipAddress,
        module: 'crm_settings',
        entityType: 'crm_loss_reason',
        entityId: target.id,
        snapshot: { id: target.id, slug: target.slug, name: target.name },
      });
    });
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'DELETE_CONFLICT',
        `Não é possível excluir o motivo '${target.name}' porque existem registros vinculados.`,
      );
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Event complexities
// ---------------------------------------------------------------------------

function eventComplexityDuplicateError(): HttpError {
  return new HttpError(
    409,
    'CRM_EVENT_COMPLEXITY_DUPLICATE',
    'Já existe uma complexidade de evento com este nome.',
  );
}

async function assertEventComplexityNameAvailable(
  executor: Pick<typeof db, 'select'>,
  name: string,
  excludeId?: string,
): Promise<void> {
  const conditions = [sql`lower(${crmEventComplexities.name}) = lower(${name})`];
  if (excludeId) {
    conditions.push(ne(crmEventComplexities.id, excludeId));
  }

  const [existing] = await executor
    .select({ id: crmEventComplexities.id })
    .from(crmEventComplexities)
    .where(and(...conditions))
    .limit(1);

  if (existing) {
    throw eventComplexityDuplicateError();
  }
}

export async function listCrmEventComplexities(): Promise<CrmEventComplexity[]> {
  const rows = await db
    .select()
    .from(crmEventComplexities)
    .orderBy(asc(crmEventComplexities.sortOrder), asc(crmEventComplexities.name));

  return rows.map(toCrmEventComplexity);
}

export async function listActiveCrmEventComplexities(): Promise<
  CrmEventComplexity[]
> {
  const rows = await db
    .select()
    .from(crmEventComplexities)
    .where(eq(crmEventComplexities.isActive, true))
    .orderBy(asc(crmEventComplexities.sortOrder), asc(crmEventComplexities.name));

  return rows.map(toCrmEventComplexity);
}

export async function createCrmEventComplexity(
  input: CrmEventComplexityCreateRequest,
): Promise<CrmEventComplexity> {
  try {
    return await db.transaction(async (tx) => {
      await assertEventComplexityNameAvailable(tx, input.name);

      const existing = await tx
        .select({ sortOrder: crmEventComplexities.sortOrder })
        .from(crmEventComplexities);
      const nextSortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 10;

      const [created] = await tx
        .insert(crmEventComplexities)
        .values({
          name: input.name,
          sortOrder: nextSortOrder,
          isActive: input.isActive ?? true,
        })
        .returning();

      if (!created) {
        throw new Error('Unable to create event complexity');
      }

      return toCrmEventComplexity(created);
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (getPostgresErrorCode(error) === '23505') {
      throw eventComplexityDuplicateError();
    }
    throw error;
  }
}

export async function updateCrmEventComplexity(
  id: string,
  input: CrmEventComplexityUpdateRequest,
): Promise<CrmEventComplexity> {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(crmEventComplexities)
        .where(eq(crmEventComplexities.id, id))
        .limit(1);

      if (!existing) {
        throw new HttpError(
          404,
          'CRM_EVENT_COMPLEXITY_NOT_FOUND',
          'Complexidade do evento não encontrada.',
        );
      }

      if (
        input.name !== undefined &&
        input.name.trim().toLowerCase() !== existing.name.trim().toLowerCase()
      ) {
        await assertEventComplexityNameAvailable(tx, input.name, id);
      }

      const updates: Partial<typeof crmEventComplexities.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (input.name !== undefined) updates.name = input.name;
      if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;
      if (input.isActive !== undefined) updates.isActive = input.isActive;

      const [updated] = await tx
        .update(crmEventComplexities)
        .set(updates)
        .where(eq(crmEventComplexities.id, id))
        .returning();

      if (!updated) {
        throw new HttpError(
          404,
          'CRM_EVENT_COMPLEXITY_NOT_FOUND',
          'Complexidade do evento não encontrada.',
        );
      }

      return toCrmEventComplexity(updated);
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (getPostgresErrorCode(error) === '23505') {
      throw eventComplexityDuplicateError();
    }
    throw error;
  }
}

export async function deleteCrmEventComplexity(
  id: string,
  auditContext: DeleteAuditContext,
): Promise<void> {
  const [target] = await db
    .select()
    .from(crmEventComplexities)
    .where(eq(crmEventComplexities.id, id))
    .limit(1);

  if (!target) {
    throw new HttpError(
      404,
      'CRM_EVENT_COMPLEXITY_NOT_FOUND',
      'Complexidade do evento não encontrada.',
    );
  }

  await db.transaction(async (tx) => {
    await tx.delete(crmEventComplexities).where(eq(crmEventComplexities.id, id));
    await recordDeleteAuditTx(tx, {
      actorUserId: auditContext.actorUserId,
      ipAddress: auditContext.ipAddress,
      module: 'crm_settings',
      entityType: 'crm_event_complexity',
      entityId: target.id,
      snapshot: {
        id: target.id,
        name: target.name,
        sortOrder: target.sortOrder,
        isActive: target.isActive,
      },
    });
  });
}
