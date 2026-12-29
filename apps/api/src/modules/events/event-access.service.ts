import type { EventStatus } from '@portalone/shared';
import { and, eq, exists, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  eventCollaborators,
  events,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { eventLeadNotLostCondition } from './event-lost-filter.js';

export type EventActor = {
  userId: string;
  permissions: string[];
};

export type EventAccess = {
  event: typeof events.$inferSelect;
  collaboratorIds: string[];
  canView: boolean;
  canEdit: boolean;
};

export const EVENT_STATUSES: readonly EventStatus[] = [
  'PLANEJAMENTO',
  'CONFIRMADO',
  'EM_EXECUCAO',
  'FINALIZADO',
  'CANCELADO',
];

export const EVENT_STATUS_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  PLANEJAMENTO: ['EM_EXECUCAO', 'CANCELADO'],
  CONFIRMADO: ['EM_EXECUCAO', 'CANCELADO'],
  EM_EXECUCAO: ['FINALIZADO', 'CANCELADO'],
  FINALIZADO: [],
  CANCELADO: [],
};

export function hasCrmViewAll(actor: EventActor): boolean {
  return actor.permissions.includes('crm:view_all');
}

export function isSettingsAdmin(actor: EventActor): boolean {
  return actor.permissions.includes('settings:manage');
}

export function canViewEvent(
  actor: EventActor,
  event: Pick<typeof events.$inferSelect, 'ownerUserId'>,
  collaboratorUserIds: string[],
): boolean {
  return (
    isSettingsAdmin(actor) ||
    hasCrmViewAll(actor) ||
    event.ownerUserId === actor.userId ||
    collaboratorUserIds.includes(actor.userId)
  );
}

export function canEditEvent(
  actor: EventActor,
  event: Pick<typeof events.$inferSelect, 'ownerUserId'>,
  collaboratorUserIds: string[],
): boolean {
  return (
    isSettingsAdmin(actor) ||
    event.ownerUserId === actor.userId ||
    collaboratorUserIds.includes(actor.userId)
  );
}

export function eventVisibilityCondition(actor: EventActor): SQL | undefined {
  if (hasCrmViewAll(actor)) {
    return undefined;
  }

  return or(
    eq(events.ownerUserId, actor.userId),
    exists(
      db
        .select({ one: sql`1` })
        .from(eventCollaborators)
        .where(
          and(
            eq(eventCollaborators.eventId, events.id),
            eq(eventCollaborators.userId, actor.userId),
          ),
        ),
    ),
  );
}

export function eventCollaboratorCondition(actor: EventActor): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(eventCollaborators)
      .where(
        and(
          eq(eventCollaborators.eventId, events.id),
          eq(eventCollaborators.userId, actor.userId),
        ),
      ),
  );
}

export async function getEventAccess(
  eventId: string,
  actor: EventActor,
): Promise<EventAccess> {
  const [event] = await db
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eventLeadNotLostCondition))
    .limit(1);

  if (!event) {
    throw new HttpError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado.');
  }

  const collaboratorRows = await db
    .select({ userId: eventCollaborators.userId })
    .from(eventCollaborators)
    .where(eq(eventCollaborators.eventId, eventId));
  const collaboratorIds = collaboratorRows.map((row) => row.userId);

  if (!canViewEvent(actor, event, collaboratorIds)) {
    throw new HttpError(
      403,
      'EVENT_FORBIDDEN',
      'Você não possui acesso a este evento.',
    );
  }

  return {
    event,
    collaboratorIds,
    canView: true,
    canEdit: canEditEvent(actor, event, collaboratorIds),
  };
}

export async function assertCanViewEvent(
  eventId: string,
  actor: EventActor,
): Promise<EventAccess> {
  return getEventAccess(eventId, actor);
}

export async function assertCanEditEvent(
  eventId: string,
  actor: EventActor,
): Promise<EventAccess> {
  const access = await getEventAccess(eventId, actor);

  if (!access.canEdit) {
    throw new HttpError(
      403,
      'EVENT_FORBIDDEN',
      'Você não possui acesso de edição a este evento.',
    );
  }

  return access;
}

export function eventAllowedNextStatuses(status: EventStatus): EventStatus[] {
  return EVENT_STATUS_TRANSITIONS[status] ?? [];
}
