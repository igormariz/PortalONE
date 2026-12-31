import { z } from 'zod';

export const REALTIME_DOMAINS = [
  'equipment_lists',
  'warehouse',
  'warehouse_inventory',
  'logistics_team',
  'logistics_events',
  'events',
  'contracts',
  'crm',
  'coordinator',
  'my_events',
  'finance',
  'settings',
  'users',
  'maintenance',
] as const;

export const realtimeDomainSchema = z.enum(REALTIME_DOMAINS);
export type RealtimeDomain = z.infer<typeof realtimeDomainSchema>;

export const REALTIME_EVENT_NAME = 'portal-update';
export const REALTIME_CONNECTED_EVENT_NAME = 'connected';

export const realtimeEventEnvelopeSchema = z.object({
  id: z.string().min(1),
  domain: realtimeDomainSchema,
  action: z.string().min(1),
  entityId: z.uuid().nullable().optional(),
  eventId: z.uuid().nullable().optional(),
  actorUserId: z.uuid().nullable().optional(),
  occurredAt: z.iso.datetime(),
});
export type RealtimeEventEnvelope = z.infer<
  typeof realtimeEventEnvelopeSchema
>;

export type RealtimePublishInput = Omit<
  RealtimeEventEnvelope,
  'id' | 'occurredAt'
> & {
  /** Quando informado, apenas clientes SSE destes usuários recebem o evento. */
  targetUserIds?: string[];
};
