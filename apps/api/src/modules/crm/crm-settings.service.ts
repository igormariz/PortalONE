import type {
  CrmReferenceCreateRequest,
  CrmReferenceItem,
  CrmReferenceUpdateRequest,
  CrmStage,
  CrmStageCreateRequest,
  CrmStageReorderRequest,
  CrmStageUpdateRequest,
} from '@portalone/shared';
import { asc, count, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  crmEventLines,
  crmLeadEventLines,
  crmLeadSources,
  crmLeads,
  crmLossReasons,
  crmStages,
  crmEventTypes,
} from '../../db/schema/index.js';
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

function slugConflict(error: unknown, message: string): never {
  if (getPostgresErrorCode(error) === '23505') {
    throw new HttpError(409, 'CRM_SLUG_IN_USE', message);
  }

  throw error;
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

export async function deleteCrmStage(stageId: string): Promise<void> {
  const [stage] = await db
    .select({ id: crmStages.id, stageKind: crmStages.stageKind })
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
      'CRM_STAGE_IN_USE',
      'Esta etapa possui leads vinculados e não pode ser excluída.',
    );
  }

  if (stage.stageKind === 'LOST' || stage.stageKind === 'CLOSING') {
    const [sameKindUsage] = await db
      .select({ value: count() })
      .from(crmStages)
      .where(eq(crmStages.stageKind, stage.stageKind));

    if ((sameKindUsage?.value ?? 0) <= 1) {
      throw new HttpError(
        409,
        'CRM_STAGE_REQUIRED',
        stage.stageKind === 'LOST'
          ? 'O funil precisa de pelo menos uma etapa de perda.'
          : 'O funil precisa de pelo menos uma etapa de fechamento.',
      );
    }
  }

  try {
    await db.delete(crmStages).where(eq(crmStages.id, stageId));
  } catch (error) {
    if (getPostgresErrorCode(error) === '23503') {
      throw new HttpError(
        409,
        'CRM_STAGE_IN_USE',
        'Esta etapa está vinculada a leads ou tarefas e não pode ser excluída.',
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
  const rows = await db
    .select()
    .from(crmLeadSources)
    .orderBy(asc(crmLeadSources.sortOrder), asc(crmLeadSources.name));

  return rows.map(toReference);
}

export async function createCrmLeadSource(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  try {
    const [created] = await db
      .insert(crmLeadSources)
      .values({
        slug: input.slug,
        name: input.name,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      })
      .returning();

    if (!created) throw new Error('Unable to create lead source');
    return toReference(created);
  } catch (error) {
    slugConflict(error, 'Já existe uma origem de lead com este identificador.');
  }
}

export async function updateCrmLeadSource(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  const [updated] = await db
    .update(crmLeadSources)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(crmLeadSources.id, id))
    .returning();

  if (!updated) {
    throw new HttpError(404, 'CRM_LEAD_SOURCE_NOT_FOUND', 'Origem de lead não encontrada.');
  }

  return toReference(updated);
}

export async function deleteCrmLeadSource(id: string): Promise<void> {
  const [linked] = await db
    .select({ value: count() })
    .from(crmLeads)
    .where(eq(crmLeads.leadSourceId, id));

  if ((linked?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'CRM_LEAD_SOURCE_IN_USE',
      'Esta origem está vinculada a leads e não pode ser excluída.',
    );
  }

  const [deleted] = await db
    .delete(crmLeadSources)
    .where(eq(crmLeadSources.id, id))
    .returning({ id: crmLeadSources.id });

  if (!deleted) {
    throw new HttpError(404, 'CRM_LEAD_SOURCE_NOT_FOUND', 'Origem de lead não encontrada.');
  }
}

export async function listCrmEventLines(): Promise<CrmReferenceItem[]> {
  const rows = await db
    .select()
    .from(crmEventLines)
    .orderBy(asc(crmEventLines.sortOrder), asc(crmEventLines.name));

  return rows.map(toReference);
}

export async function createCrmEventLine(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  try {
    const [created] = await db
      .insert(crmEventLines)
      .values({
        slug: input.slug,
        name: input.name,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      })
      .returning();

    if (!created) throw new Error('Unable to create event line');
    return toReference(created);
  } catch (error) {
    slugConflict(error, 'Já existe uma linha de evento com este identificador.');
  }
}

export async function updateCrmEventLine(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  const [updated] = await db
    .update(crmEventLines)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(crmEventLines.id, id))
    .returning();

  if (!updated) {
    throw new HttpError(404, 'CRM_EVENT_LINE_NOT_FOUND', 'Linha de evento não encontrada.');
  }

  return toReference(updated);
}

export async function deleteCrmEventLine(id: string): Promise<void> {
  const [linked] = await db
    .select({ value: count() })
    .from(crmLeadEventLines)
    .where(eq(crmLeadEventLines.eventLineId, id));

  if ((linked?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'CRM_EVENT_LINE_IN_USE',
      'Esta linha está vinculada a leads e não pode ser excluída.',
    );
  }

  const [deleted] = await db
    .delete(crmEventLines)
    .where(eq(crmEventLines.id, id))
    .returning({ id: crmEventLines.id });

  if (!deleted) {
    throw new HttpError(404, 'CRM_EVENT_LINE_NOT_FOUND', 'Linha de evento não encontrada.');
  }
}

export async function listCrmEventTypes(): Promise<CrmReferenceItem[]> {
  const rows = await db
    .select()
    .from(crmEventTypes)
    .orderBy(asc(crmEventTypes.sortOrder), asc(crmEventTypes.name));

  return rows.map(toReference);
}

export async function createCrmEventType(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  try {
    const [created] = await db
      .insert(crmEventTypes)
      .values({
        slug: input.slug,
        name: input.name,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      })
      .returning();

    if (!created) throw new Error('Unable to create event type');
    return toReference(created);
  } catch (error) {
    slugConflict(error, 'Já existe um tipo de evento com este identificador.');
  }
}

export async function updateCrmEventType(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  const [updated] = await db
    .update(crmEventTypes)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(crmEventTypes.id, id))
    .returning();

  if (!updated) {
    throw new HttpError(404, 'CRM_EVENT_TYPE_NOT_FOUND', 'Tipo de evento não encontrado.');
  }

  return toReference(updated);
}

export async function deleteCrmEventType(id: string): Promise<void> {
  const [linked] = await db
    .select({ value: count() })
    .from(crmLeads)
    .where(eq(crmLeads.eventTypeId, id));

  if ((linked?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'CRM_EVENT_TYPE_IN_USE',
      'Este tipo está vinculado a leads e não pode ser excluído.',
    );
  }

  const [deleted] = await db
    .delete(crmEventTypes)
    .where(eq(crmEventTypes.id, id))
    .returning({ id: crmEventTypes.id });

  if (!deleted) {
    throw new HttpError(404, 'CRM_EVENT_TYPE_NOT_FOUND', 'Tipo de evento não encontrado.');
  }
}

export async function listCrmLossReasons(): Promise<CrmReferenceItem[]> {
  const rows = await db
    .select()
    .from(crmLossReasons)
    .orderBy(asc(crmLossReasons.sortOrder), asc(crmLossReasons.name));

  return rows.map(toReference);
}

export async function createCrmLossReason(
  input: CrmReferenceCreateRequest,
): Promise<CrmReferenceItem> {
  try {
    const [created] = await db
      .insert(crmLossReasons)
      .values({
        slug: input.slug,
        name: input.name,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      })
      .returning();

    if (!created) throw new Error('Unable to create loss reason');
    return toReference(created);
  } catch (error) {
    slugConflict(error, 'Já existe um motivo de perda com este identificador.');
  }
}

export async function updateCrmLossReason(
  id: string,
  input: CrmReferenceUpdateRequest,
): Promise<CrmReferenceItem> {
  const [updated] = await db
    .update(crmLossReasons)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(crmLossReasons.id, id))
    .returning();

  if (!updated) {
    throw new HttpError(404, 'CRM_LOSS_REASON_NOT_FOUND', 'Motivo de perda não encontrado.');
  }

  return toReference(updated);
}

export async function deleteCrmLossReason(id: string): Promise<void> {
  const [linked] = await db
    .select({ value: count() })
    .from(crmLeads)
    .where(eq(crmLeads.lossReasonId, id));

  if ((linked?.value ?? 0) > 0) {
    throw new HttpError(
      409,
      'CRM_LOSS_REASON_IN_USE',
      'Este motivo está vinculado a leads e não pode ser excluído.',
    );
  }

  const [deleted] = await db
    .delete(crmLossReasons)
    .where(eq(crmLossReasons.id, id))
    .returning({ id: crmLossReasons.id });

  if (!deleted) {
    throw new HttpError(404, 'CRM_LOSS_REASON_NOT_FOUND', 'Motivo de perda não encontrado.');
  }
}
