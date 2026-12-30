import { z } from 'zod';

/**
 * Máquina de estados global do ciclo de vida operacional do evento.
 *
 * O status é sempre calculado no backend a partir das tabelas existentes
 * (listas de equipamentos, separação, checkpoints de campo e conferência de
 * retorno). Nunca é persistido como uma coluna nova.
 */
export const EVENT_LIFECYCLE_STATUSES = [
  'LEAD_EVOLVING',
  'AWAITING_EQUIPMENT_LIST',
  'CREATING_EQUIPMENT_LIST',
  'EQUIPMENT_LIST_AT_WAREHOUSE',
  'SEPARATING_EQUIPMENT',
  'EQUIPMENT_SEPARATED',
  'ASSEMBLY_STARTED',
  'ASSEMBLY_FINISHED',
  'EXECUTION_STARTED',
  'EXECUTION_FINISHED',
  'DISMANTLING_STARTED',
  'DISMANTLING_FINISHED',
  'AWAITING_EQUIPMENT_CHECK',
  'CHECKING_EQUIPMENT',
  'EVENT_COMPLETED',
  'EVENT_CANCELED',
] as const;

export const eventLifecycleStatusSchema = z.enum(EVENT_LIFECYCLE_STATUSES);
export type EventLifecycleStatus = z.infer<typeof eventLifecycleStatusSchema>;

export const EVENT_LIFECYCLE_TONES = [
  'zinc',
  'amber',
  'sky',
  'violet',
  'emerald',
  'purple',
  'rose',
] as const;

export const eventLifecycleToneSchema = z.enum(EVENT_LIFECYCLE_TONES);
export type EventLifecycleTone = z.infer<typeof eventLifecycleToneSchema>;

export const EVENT_LIFECYCLE_LABELS: Record<EventLifecycleStatus, string> = {
  LEAD_EVOLVING: 'Lead evoluindo',
  AWAITING_EQUIPMENT_LIST: 'Aguardando lista de eqp.',
  CREATING_EQUIPMENT_LIST: 'Criando lista de eqp.',
  EQUIPMENT_LIST_AT_WAREHOUSE: 'Lista de eqp. no armazém',
  SEPARATING_EQUIPMENT: 'Separando eqp.',
  EQUIPMENT_SEPARATED: 'Eqp. separado',
  ASSEMBLY_STARTED: 'Montagem iniciada',
  ASSEMBLY_FINISHED: 'Montagem finalizada',
  EXECUTION_STARTED: 'Execução iniciada',
  EXECUTION_FINISHED: 'Execução finalizada',
  DISMANTLING_STARTED: 'Desmontagem iniciada',
  DISMANTLING_FINISHED: 'Desmontagem finalizada',
  AWAITING_EQUIPMENT_CHECK: 'Aguardando conf. eqp.',
  CHECKING_EQUIPMENT: 'Conferindo eqp.',
  EVENT_COMPLETED: 'Evento concluído',
  EVENT_CANCELED: 'Evento cancelado',
};

export const EVENT_LIFECYCLE_TONES_BY_STATUS: Record<
  EventLifecycleStatus,
  EventLifecycleTone
> = {
  LEAD_EVOLVING: 'zinc',
  AWAITING_EQUIPMENT_LIST: 'amber',
  CREATING_EQUIPMENT_LIST: 'amber',
  EQUIPMENT_LIST_AT_WAREHOUSE: 'sky',
  SEPARATING_EQUIPMENT: 'violet',
  EQUIPMENT_SEPARATED: 'emerald',
  ASSEMBLY_STARTED: 'purple',
  ASSEMBLY_FINISHED: 'purple',
  EXECUTION_STARTED: 'purple',
  EXECUTION_FINISHED: 'purple',
  DISMANTLING_STARTED: 'purple',
  DISMANTLING_FINISHED: 'purple',
  AWAITING_EQUIPMENT_CHECK: 'amber',
  CHECKING_EQUIPMENT: 'sky',
  EVENT_COMPLETED: 'emerald',
  EVENT_CANCELED: 'rose',
};

export const eventOperationalTagsSchema = z.object({
  contractPending: z.boolean(),
  teamPending: z.boolean(),
  equipmentRevision: z.boolean(),
});
export type EventOperationalTags = z.infer<typeof eventOperationalTagsSchema>;

export const EventOperationalTagKeySchema = z.enum([
  'contractPending',
  'teamPending',
  'equipmentRevision',
]);
export type EventOperationalTagKey = z.infer<
  typeof EventOperationalTagKeySchema
>;

export const EVENT_OPERATIONAL_TAG_LABELS: Record<
  EventOperationalTagKey,
  string
> = {
  contractPending: 'Contrato pendente',
  teamPending: 'Equipe pendente',
  equipmentRevision: 'Revisão de eqp.',
};

export const EMPTY_EVENT_OPERATIONAL_TAGS: EventOperationalTags = {
  contractPending: false,
  teamPending: false,
  equipmentRevision: false,
};

/**
 * Campos injetados nos contratos de resposta de Agenda, Eventos, Logística,
 * Coordenador e CRM/Kanban.
 */
export const eventLifecycleFieldsShape = {
  lifecycleStatus: eventLifecycleStatusSchema,
  lifecycleLabel: z.string().min(1),
  lifecycleTone: eventLifecycleToneSchema,
  tags: eventOperationalTagsSchema,
};

export const eventLifecycleFieldsSchema = z.object(eventLifecycleFieldsShape);
export type EventLifecycleFields = z.infer<typeof eventLifecycleFieldsSchema>;

export type EventOperationalTagItem = {
  key: EventOperationalTagKey;
  label: string;
};

export function listEventOperationalTags(
  tags: EventOperationalTags | null | undefined,
): EventOperationalTagItem[] {
  if (!tags) return [];
  const items: EventOperationalTagItem[] = [];
  if (tags.contractPending) {
    items.push({
      key: 'contractPending',
      label: EVENT_OPERATIONAL_TAG_LABELS.contractPending,
    });
  }
  if (tags.teamPending) {
    items.push({
      key: 'teamPending',
      label: EVENT_OPERATIONAL_TAG_LABELS.teamPending,
    });
  }
  if (tags.equipmentRevision) {
    items.push({
      key: 'equipmentRevision',
      label: EVENT_OPERATIONAL_TAG_LABELS.equipmentRevision,
    });
  }
  return items;
}

export function buildEventLifecycleFields(input: {
  lifecycleStatus: EventLifecycleStatus;
  lifecycleLabel?: string;
  tags?: Partial<EventOperationalTags>;
}): EventLifecycleFields {
  return {
    lifecycleStatus: input.lifecycleStatus,
    lifecycleLabel:
      input.lifecycleLabel ?? EVENT_LIFECYCLE_LABELS[input.lifecycleStatus],
    lifecycleTone: EVENT_LIFECYCLE_TONES_BY_STATUS[input.lifecycleStatus],
    tags: {
      contractPending: input.tags?.contractPending ?? false,
      teamPending: input.tags?.teamPending ?? false,
      equipmentRevision: input.tags?.equipmentRevision ?? false,
    },
  };
}

/**
 * Lead ainda não convertido em evento: exibe somente `Lead evoluindo`, sem
 * etiquetas operacionais e sem etapas. As etiquetas paralelas só valem depois
 * que o lead vira evento.
 */
export function buildLeadEvolvingLifecycleFields(_input?: {
  contractSigned?: boolean;
  hasFieldStages?: boolean;
  allDaysStaffed?: boolean;
}): EventLifecycleFields {
  return buildEventLifecycleFields({
    lifecycleStatus: 'LEAD_EVOLVING',
    tags: EMPTY_EVENT_OPERATIONAL_TAGS,
  });
}
