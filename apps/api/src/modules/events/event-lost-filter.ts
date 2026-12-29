import { sql } from 'drizzle-orm';
import { events } from '../../db/schema/index.js';

/**
 * Condição única de isolamento de Perdas: um evento vinculado a lead
 * perdido (stage_kind = LOST ou lost_at preenchido) nunca aparece nas
 * operações/agenda/logística/armazém/coordenador.
 */
export const eventLeadNotLostCondition = sql`not exists (
  select 1
  from crm_leads lost_lead
  inner join crm_stages lost_stage on lost_stage.id = lost_lead.stage_id
  where lost_lead.id = ${events.leadId}
    and (lost_lead.lost_at is not null or lost_stage.stage_kind = 'LOST')
)`;

export function eventNotLostSql(eventAlias: string): string {
  const ref = eventAlias ? `${eventAlias}.` : '';
  return `not exists (
    select 1
    from crm_leads lost_lead
    inner join crm_stages lost_stage on lost_stage.id = lost_lead.stage_id
    where lost_lead.id = ${ref}lead_id
      and (lost_lead.lost_at is not null or lost_stage.stage_kind = 'LOST')
  )`;
}
