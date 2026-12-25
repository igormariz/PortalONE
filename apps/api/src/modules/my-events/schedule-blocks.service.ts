import type {
  ScheduleBlockCreateRequest,
  UserScheduleBlock,
} from '@portalone/shared';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { userScheduleBlocks } from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';

type ScheduleBlockRow = typeof userScheduleBlocks.$inferSelect;

function toScheduleBlock(row: ScheduleBlockRow): UserScheduleBlock {
  return {
    id: row.id,
    userId: row.userId,
    startDate: row.startDate,
    endDate: row.endDate,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listUserScheduleBlocks(
  userId: string,
): Promise<UserScheduleBlock[]> {
  const rows = await db
    .select()
    .from(userScheduleBlocks)
    .where(eq(userScheduleBlocks.userId, userId))
    .orderBy(desc(userScheduleBlocks.startDate), desc(userScheduleBlocks.createdAt));

  return rows.map(toScheduleBlock);
}

export async function createUserScheduleBlock(
  userId: string,
  input: ScheduleBlockCreateRequest,
): Promise<UserScheduleBlock> {
  if (input.endDate < input.startDate) {
    throw new HttpError(
      400,
      'SCHEDULE_BLOCK_INVALID_RANGE',
      'A data final deve ser igual ou posterior à data inicial.',
    );
  }

  const [created] = await db
    .insert(userScheduleBlocks)
    .values({
      userId,
      startDate: input.startDate,
      endDate: input.endDate,
      notes: input.notes,
      updatedAt: new Date(),
    })
    .returning();

  if (!created) {
    throw new HttpError(
      500,
      'SCHEDULE_BLOCK_CREATE_FAILED',
      'Não foi possível criar o bloqueio de agenda.',
    );
  }

  return toScheduleBlock(created);
}

export async function deleteUserScheduleBlock(
  userId: string,
  blockId: string,
): Promise<UserScheduleBlock> {
  const [existing] = await db
    .select()
    .from(userScheduleBlocks)
    .where(
      and(
        eq(userScheduleBlocks.id, blockId),
        eq(userScheduleBlocks.userId, userId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new HttpError(
      404,
      'SCHEDULE_BLOCK_NOT_FOUND',
      'Bloqueio de agenda não encontrado.',
    );
  }

  await db
    .delete(userScheduleBlocks)
    .where(
      and(
        eq(userScheduleBlocks.id, blockId),
        eq(userScheduleBlocks.userId, userId),
      ),
    );

  return toScheduleBlock(existing);
}
