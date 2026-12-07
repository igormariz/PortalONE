import type { CrmLinkedEvent } from '@portalone/shared';
import { inArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { events } from '../../db/schema/index.js';

export function formatEventCode(eventNumber: number): string {
  return `EVT-${String(eventNumber).padStart(4, '0')}`;
}

export function toLinkedEvent(
  event: Pick<typeof events.$inferSelect, 'id' | 'eventNumber' | 'status'>,
): CrmLinkedEvent {
  return {
    id: event.id,
    eventNumber: event.eventNumber,
    eventCode: formatEventCode(event.eventNumber),
    status: event.status as CrmLinkedEvent['status'],
  };
}

export async function getLinkedEventSummaries(
  leadIds: string[],
): Promise<Map<string, CrmLinkedEvent>> {
  const uniqueLeadIds = [...new Set(leadIds)];
  const result = new Map<string, CrmLinkedEvent>();

  if (uniqueLeadIds.length === 0) return result;

  const rows = await db
    .select({
      leadId: events.leadId,
      id: events.id,
      eventNumber: events.eventNumber,
      status: events.status,
    })
    .from(events)
    .where(inArray(events.leadId, uniqueLeadIds));

  for (const row of rows) {
    result.set(row.leadId, toLinkedEvent(row));
  }

  return result;
}

export async function getLinkedEventForLead(
  leadId: string,
): Promise<CrmLinkedEvent | null> {
  const summaries = await getLinkedEventSummaries([leadId]);
  return summaries.get(leadId) ?? null;
}
