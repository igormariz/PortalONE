import { pool } from '../../db/client.js';
import { publishRealtime } from '../realtime/realtime.broker.js';

const LIFECYCLE_REALTIME_DOMAINS = [
  'events',
  'logistics_events',
  'logistics_team',
  'coordinator',
  'warehouse',
  'crm',
] as const;

export type EventLifecycleRealtimeInput = {
  eventId?: string | null;
  leadId?: string | null;
  entityId?: string | null;
  action?: string;
  actorUserId?: string | null;
};

/**
 * Publica a atualização de ciclo de vida/tags em todos os domínios que
 * exibem o status oficial do evento. É síncrono e seguro para chamar após
 * o commit da transação.
 */
export function broadcastEventLifecycleUpdate(
  input: EventLifecycleRealtimeInput,
): void {
  const action = input.action ?? 'event.lifecycle.updated';
  const entityId = input.entityId ?? input.eventId ?? input.leadId ?? null;
  for (const domain of LIFECYCLE_REALTIME_DOMAINS) {
    publishRealtime({
      domain,
      action,
      eventId: input.eventId ?? null,
      entityId,
      actorUserId: input.actorUserId ?? null,
    });
  }
}

/**
 * Resolve o evento vinculado ao lead (quando existir) e publica o ciclo de
 * vida em todos os domínios. Usado em transições de CRM/contrato que só
 * conhecem o lead.
 */
export async function publishLeadLifecycleUpdate(input: {
  leadId: string;
  entityId?: string | null;
  action?: string;
  actorUserId?: string | null;
}): Promise<void> {
  const result = await pool.query<{ id: string }>(
    `SELECT id FROM events WHERE lead_id = $1 LIMIT 1`,
    [input.leadId],
  );
  const eventId = result.rows[0]?.id ?? null;
  broadcastEventLifecycleUpdate({
    eventId,
    leadId: input.leadId,
    entityId: input.entityId ?? eventId ?? input.leadId,
    action: input.action,
    actorUserId: input.actorUserId,
  });
}
