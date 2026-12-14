import type {
  ContractLifecycleStatus,
  ContractStatus,
} from '@portalone/shared';
import { sql, type SQL } from 'drizzle-orm';
import { contracts, crmLeads, events } from '../../db/schema/index.js';

/**
 * The operational lifecycle adds a derived split to the `ASSINADO` status:
 * - `ASSINADO_A_EXECUTAR` while the event has not happened yet;
 * - `CONCLUIDO_EVENTO_REALIZADO` once the event is finalized or its end is in
 *   the past.
 *
 * The same rule is implemented in SQL for list filtering and in TypeScript for
 * the contract detail payload. Keep both branches in sync.
 */
export function resolveContractLifecycleStatus(input: {
  status: ContractStatus;
  eventStatus?: string | null;
  eventEndAt?: Date | null;
  expectedEventAt?: Date | null;
  now?: Date;
}): ContractLifecycleStatus {
  switch (input.status) {
    case 'RASCUNHO':
    case 'AGUARDANDO_APROVACAO':
    case 'APROVADO_AGUARDANDO_ASSINATURA':
      return input.status;
    case 'CANCELADO':
      return 'CANCELADO';
    case 'ASSINADO': {
      if (input.eventStatus === 'FINALIZADO') {
        return 'CONCLUIDO_EVENTO_REALIZADO';
      }

      const endAt = input.eventEndAt ?? input.expectedEventAt ?? null;
      const now = input.now ?? new Date();

      // Instants are compared in absolute time. Using the current instant keeps
      // the result identical regardless of the server timezone; the business
      // date is rendered with America/Sao_Paulo in the UI.
      if (endAt && endAt.getTime() < now.getTime()) {
        return 'CONCLUIDO_EVENTO_REALIZADO';
      }

      return 'ASSINADO_A_EXECUTAR';
    }
    default:
      return 'CANCELADO';
  }
}

/**
 * SQL mirror of `resolveContractLifecycleStatus`, used by the list endpoint so
 * the status filter and the returned `lifecycleStatus` never diverge.
 */
export function contractLifecycleStatusSql(): SQL<string> {
  return sql<string>`case
    when ${contracts.status} = 'CANCELADO' then 'CANCELADO'
    when ${contracts.status} = 'ASSINADO' and (
      ${events.status} = 'FINALIZADO'
      or (${events.id} is not null and ${events.eventEndAt} < now())
      or (
        ${events.id} is null
        and ${crmLeads.expectedEventAt} is not null
        and ${crmLeads.expectedEventAt} < now()
      )
    ) then 'CONCLUIDO_EVENTO_REALIZADO'
    when ${contracts.status} = 'ASSINADO' then 'ASSINADO_A_EXECUTAR'
    when ${contracts.status} = 'RASCUNHO' then 'RASCUNHO'
    when ${contracts.status} = 'AGUARDANDO_APROVACAO' then 'AGUARDANDO_APROVACAO'
    when ${contracts.status} = 'APROVADO_AGUARDANDO_ASSINATURA' then 'APROVADO_AGUARDANDO_ASSINATURA'
    else 'CANCELADO'
  end`;
}
