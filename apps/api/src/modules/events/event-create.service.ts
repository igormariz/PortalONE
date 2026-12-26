import { asc, eq } from 'drizzle-orm';
import { formatLeadCode } from '@portalone/shared';
import { db } from '../../db/client.js';
import {
  crmEventLines,
  crmEventTypes,
  crmLeadCollaborators,
  crmLeadEventLines,
  crmLeads,
  eventActivities,
  eventCollaborators,
  eventEventLines,
  events,
  venues,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { formatEventCode } from './event-lookup.service.js';

type DbExecutor = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete'>;

export type EventCreationResult = {
  event: typeof events.$inferSelect;
  created: boolean;
  eventCode: string;
};

export async function createEventFromWonLead(
  executor: DbExecutor,
  lead: Pick<
    typeof crmLeads.$inferSelect,
    | 'id'
    | 'leadNumber'
    | 'eventName'
    | 'eventTypeId'
    | 'eventComplexityId'
    | 'leadSourceId'
    | 'clientBudgetCents'
    | 'estimatedValueCents'
    | 'contractPartyType'
    | 'clientPersonId'
    | 'agencyPersonId'
    | 'venueId'
    | 'ownerUserId'
    | 'expectedEventAt'
    | 'eventDurationMinutes'
    | 'notes'
    | 'video'
    | 'pisoLightWay'
    | 'pixelLine'
    | 'djPersonId'
    | 'djName'
    | 'vjPersonId'
    | 'vjName'
    | 'bandPersonId'
    | 'bandName'
    | 'createdBy'
  >,
  actorUserId: string,
): Promise<EventCreationResult> {
  const [existing] = await executor
    .select()
    .from(events)
    .where(eq(events.leadId, lead.id))
    .limit(1);

  if (existing) {
    return {
      event: existing,
      created: false,
      eventCode: formatEventCode(existing.eventNumber),
    };
  }

  if (
    !lead.clientPersonId ||
    !lead.venueId ||
    !lead.expectedEventAt
  ) {
    throw new HttpError(
      409,
      'EVENT_LEAD_DATA_INCOMPLETE',
      'O lead ganho não possui cliente, local e data do evento completos para gerar o evento.',
    );
  }

  let eventTypeId = lead.eventTypeId;
  if (!eventTypeId) {
    const [fallbackType] = await executor
      .select({ id: crmEventTypes.id })
      .from(crmEventTypes)
      .where(eq(crmEventTypes.isActive, true))
      .orderBy(asc(crmEventTypes.sortOrder), asc(crmEventTypes.name))
      .limit(1);
    eventTypeId = fallbackType?.id ?? null;
  }

  if (!eventTypeId) {
    throw new HttpError(
      409,
      'EVENT_TYPE_REQUIRED',
      'Nenhum tipo de evento ativo está disponível para gerar o evento.',
    );
  }

  const durationMinutes = lead.eventDurationMinutes ?? 240;
  const eventStartAt = new Date(lead.expectedEventAt);
  const eventEndAt = new Date(
    eventStartAt.getTime() + durationMinutes * 60_000,
  );
  const ownerUserId = lead.ownerUserId ?? actorUserId;

  const [venue] = await executor
    .select({ isTravel: venues.isTravel })
    .from(venues)
    .where(eq(venues.id, lead.venueId))
    .limit(1);

  const [created] = await executor
    .insert(events)
    .values({
      leadId: lead.id,
      status: 'PLANEJAMENTO',
      name: lead.eventName,
      eventTypeId,
      eventComplexityId: lead.eventComplexityId,
      leadSourceId: lead.leadSourceId,
      clientBudgetCents: lead.clientBudgetCents,
      estimatedValueCents: lead.estimatedValueCents,
      contractPartyType: lead.contractPartyType,
      eventDurationMinutes: durationMinutes,
      clientPersonId: lead.clientPersonId,
      agencyPersonId: lead.agencyPersonId,
      venueId: lead.venueId,
      isTravel: venue?.isTravel ?? false,
      ownerUserId,
      eventStartAt,
      eventEndAt,
      operationalNotes: lead.notes,
      video: lead.video,
      pisoLightWay: lead.pisoLightWay,
      pixelLine: lead.pixelLine,
      djPersonId: lead.djPersonId,
      djName: lead.djName,
      vjPersonId: lead.vjPersonId,
      vjName: lead.vjName,
      bandPersonId: lead.bandPersonId,
      bandName: lead.bandName,
      createdBy: actorUserId,
      updatedAt: new Date(),
    })
    .returning();

  if (!created) {
    throw new HttpError(
      500,
      'EVENT_CREATE_FAILED',
      'Não foi possível criar o evento a partir do lead ganho.',
    );
  }

  const collaboratorRows = await executor
    .select({ userId: crmLeadCollaborators.userId })
    .from(crmLeadCollaborators)
    .where(eq(crmLeadCollaborators.leadId, lead.id));

  if (collaboratorRows.length > 0) {
    await executor.insert(eventCollaborators).values(
      collaboratorRows.map((row) => ({
        eventId: created.id,
        userId: row.userId,
      })),
    );
  }

  // Legacy leads may still have multiple event-line links in the database.
  // Conversion must stay safe and copy only the primary (first ordered) line.
  const [lineRow] = await executor
    .select({ eventLineId: crmLeadEventLines.eventLineId })
    .from(crmLeadEventLines)
    .innerJoin(crmEventLines, eq(crmEventLines.id, crmLeadEventLines.eventLineId))
    .where(eq(crmLeadEventLines.leadId, lead.id))
    .orderBy(
      asc(crmEventLines.sortOrder),
      asc(crmEventLines.name),
      asc(crmLeadEventLines.eventLineId),
    )
    .limit(1);

  if (lineRow) {
    await executor.insert(eventEventLines).values({
      eventId: created.id,
      eventLineId: lineRow.eventLineId,
    });
  }

  const eventCode = formatEventCode(created.eventNumber);
  await executor.insert(eventActivities).values({
    eventId: created.id,
    kind: 'SYSTEM',
    title: `Evento ${eventCode} criado automaticamente a partir do lead ${formatLeadCode(lead.leadNumber)} (Ganho). Janela logística pendente de definição.`,
    body: null,
    createdBy: actorUserId,
  });

  return { event: created, created: true, eventCode };
}
