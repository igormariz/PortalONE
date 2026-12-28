import {
  formatScheduleBlockPeriodLabel,
  scheduleBlockOverlapsWorkDate,
  type ScheduleBlockConflict,
} from '@portalone/shared';
import { and, asc, gte, inArray, lte, type SQL } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { userScheduleBlocks } from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';

export type ScheduleBlockQueryExecutor = Pick<typeof db, 'select'>;

type ScheduleBlockRow = Pick<
  typeof userScheduleBlocks.$inferSelect,
  'id' | 'userId' | 'startDate' | 'endDate' | 'notes'
>;

export type ScheduleBlockRange = {
  startDate?: string;
  endDate?: string;
};

export type ScheduleBlockedAssignment = {
  userId: string;
  userName: string;
  workDate: string;
};

export const SCHEDULE_BLOCKED_FOR_STAGE_CODE = 'SCHEDULE_BLOCKED_FOR_STAGE';

function civilDateStartIso(startDate: string): string {
  return new Date(`${startDate}T00:00:00.000-03:00`).toISOString();
}

function civilDateEndIso(endDate: string): string {
  return new Date(`${endDate}T23:59:59.999-03:00`).toISOString();
}

function toScheduleBlockConflict(
  row: ScheduleBlockRow,
): ScheduleBlockConflict {
  return {
    id: row.id,
    startDate: row.startDate,
    endDate: row.endDate,
    startAt: civilDateStartIso(row.startDate),
    endAt: civilDateEndIso(row.endDate),
    reason: row.notes.trim(),
    periodLabel: formatScheduleBlockPeriodLabel(row.startDate, row.endDate),
  };
}

/**
 * Carrega todos os bloqueios ativos dos usuários informados em uma única
 * consulta agregada. O bloqueio é vinculado a `users.id` (que possui vínculo
 * 1:1 obrigatório com `people` via `users.person_id`), exatamente a mesma
 * chave usada pelos vínculos de equipe (`event_team_assignments.user_id`).
 * Não existe coluna de status: todo registro em `user_schedule_blocks` é ativo.
 */
export async function loadScheduleBlocksForUsers(
  executor: ScheduleBlockQueryExecutor,
  userIds: string[],
  range?: ScheduleBlockRange,
): Promise<Map<string, ScheduleBlockConflict[]>> {
  const result = new Map<string, ScheduleBlockConflict[]>();
  const uniqueUserIds = [...new Set(userIds)].filter(Boolean);

  if (uniqueUserIds.length === 0) {
    return result;
  }

  const conditions: SQL[] = [
    inArray(userScheduleBlocks.userId, uniqueUserIds),
  ];

  // Sobreposição com o intervalo [range.startDate, range.endDate] inclusivo:
  // o bloqueio termina depois (ou no mesmo dia) do início do intervalo e
  // começa antes (ou no mesmo dia) do fim do intervalo.
  if (range?.startDate) {
    conditions.push(gte(userScheduleBlocks.endDate, range.startDate));
  }
  if (range?.endDate) {
    conditions.push(lte(userScheduleBlocks.startDate, range.endDate));
  }

  const rows = await executor
    .select({
      id: userScheduleBlocks.id,
      userId: userScheduleBlocks.userId,
      startDate: userScheduleBlocks.startDate,
      endDate: userScheduleBlocks.endDate,
      notes: userScheduleBlocks.notes,
    })
    .from(userScheduleBlocks)
    .where(and(...conditions))
    .orderBy(
      asc(userScheduleBlocks.startDate),
      asc(userScheduleBlocks.endDate),
      asc(userScheduleBlocks.createdAt),
      asc(userScheduleBlocks.id),
    );

  for (const row of rows) {
    const list = result.get(row.userId) ?? [];
    list.push(toScheduleBlockConflict(row));
    result.set(row.userId, list);
  }

  return result;
}

export function scheduleBlocksForWorkDate(
  blocks: ScheduleBlockConflict[],
  workDate: string,
): ScheduleBlockConflict[] {
  return blocks.filter((block) =>
    scheduleBlockOverlapsWorkDate(block, workDate),
  );
}

export function scheduleBlockConflictMessage(
  userName: string,
  block: ScheduleBlockConflict,
): string {
  return `${userName} possui bloqueio de agenda (${block.periodLabel}) no período desta etapa e não pode ser incluído(a).`;
}

function throwScheduleBlockedForStage(
  userName: string,
  block: ScheduleBlockConflict,
): never {
  throw new HttpError(
    409,
    SCHEDULE_BLOCKED_FOR_STAGE_CODE,
    scheduleBlockConflictMessage(userName, block),
  );
}

/**
 * Bloqueio duro para inclusão de uma pessoa em uma etapa/dia. Deve ser chamado
 * dentro da transação que grava o vínculo (ou antes de qualquer escrita) para
 * que a rejeição cancele a operação por completo.
 */
export async function assertUserNotScheduleBlockedForWorkDate(
  executor: ScheduleBlockQueryExecutor,
  input: ScheduleBlockedAssignment,
): Promise<void> {
  const blocksByUser = await loadScheduleBlocksForUsers(
    executor,
    [input.userId],
    { startDate: input.workDate, endDate: input.workDate },
  );
  const conflicting = scheduleBlocksForWorkDate(
    blocksByUser.get(input.userId) ?? [],
    input.workDate,
  );
  const firstConflict = conflicting[0];
  if (firstConflict) {
    throwScheduleBlockedForStage(input.userName, firstConflict);
  }
}

/**
 * Versão em lote para mutações que adicionam várias pessoas/dias de uma vez
 * (ex.: sincronização da equipe técnica de execução). Consulta os bloqueios
 * uma única vez e valida na ordem recebida.
 */
export async function assertNoScheduleBlockConflictsForAssignments(
  executor: ScheduleBlockQueryExecutor,
  items: ScheduleBlockedAssignment[],
): Promise<void> {
  if (items.length === 0) return;

  const workDates = items.map((item) => item.workDate).sort();
  const range: ScheduleBlockRange = {
    startDate: workDates[0],
    endDate: workDates[workDates.length - 1],
  };
  const blocksByUser = await loadScheduleBlocksForUsers(
    executor,
    items.map((item) => item.userId),
    range,
  );

  for (const item of items) {
    const conflicting = scheduleBlocksForWorkDate(
      blocksByUser.get(item.userId) ?? [],
      item.workDate,
    );
    const firstConflict = conflicting[0];
    if (firstConflict) {
      throwScheduleBlockedForStage(item.userName, firstConflict);
    }
  }
}
