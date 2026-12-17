import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { eventEquipmentLists } from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import {
  reopenEventEquipmentList,
  sendEventEquipmentList,
} from './event-equipment-lists.service.js';
import {
  lockEventForLogistics,
  type LogisticsActor,
} from './logistics-shared.service.js';

export async function sendLogisticsListToWarehouse(
  eventId: string,
  actor: LogisticsActor,
): Promise<void> {
  await sendEventEquipmentList(eventId, actor);
}

export async function returnLogisticsListToDraft(
  eventId: string,
  actor: LogisticsActor,
): Promise<void> {
  const listId = await db.transaction(async (tx) => {
    await lockEventForLogistics(tx, eventId);
    const [list] = await tx
      .select({ id: eventEquipmentLists.id })
      .from(eventEquipmentLists)
      .where(
        and(
          eq(eventEquipmentLists.eventId, eventId),
          eq(eventEquipmentLists.status, 'SENT'),
        ),
      )
      .orderBy(desc(eventEquipmentLists.listNumber))
      .limit(1);

    if (!list) {
      throw new HttpError(
        409,
        'EQUIPMENT_LIST_NOT_SENT',
        'Não há lista enviada aguardando início de separação para reabrir.',
      );
    }
    return list.id;
  });

  await reopenEventEquipmentList(eventId, listId, actor);
}
