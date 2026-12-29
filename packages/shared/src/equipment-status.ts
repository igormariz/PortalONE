import { z } from 'zod';

export const EQUIPMENT_STATUSES = [
  'AWAITING_DEFINITION',
  'PLANNING',
  'SENT_TO_WAREHOUSE',
  'IN_SEPARATION',
  'SEPARATED',
] as const;

export const equipmentStatusSchema = z.enum(EQUIPMENT_STATUSES);
export type EquipmentStatus = z.infer<typeof equipmentStatusSchema>;

export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatus, string> = {
  AWAITING_DEFINITION: 'Aguardando definição',
  PLANNING: 'Planejando equipamentos',
  SENT_TO_WAREHOUSE: 'Lista eqp. env. ao armazém',
  IN_SEPARATION: 'Em separação',
  SEPARATED: 'Equipamento separado',
};

export const equipmentStatusFilterSchema = z.enum([
  'ALL',
  ...EQUIPMENT_STATUSES,
]);
export type EquipmentStatusFilter = z.infer<
  typeof equipmentStatusFilterSchema
>;

export const FIELD_STATUSES = [
  'NOT_STARTED',
  'ASSEMBLY_PENDING',
  'ASSEMBLY_STARTED',
  'ASSEMBLY',
  'ASSEMBLY_FINISHED',
  'EVENT_PENDING',
  'EXECUTION_PENDING',
  'EXECUTION_STARTED',
  'IN_PROGRESS',
  'EXECUTION',
  'EXECUTION_FINISHED',
  'DISMANTLING_PENDING',
  'DISMANTLING_STARTED',
  'DISMANTLING',
  'DISMANTLING_FINISHED',
  'FINISHED',
] as const;

export const fieldStatusSchema = z.enum(FIELD_STATUSES);
export type FieldStatus = z.infer<typeof fieldStatusSchema>;

export const FIELD_STATUS_LABELS: Record<FieldStatus, string> = {
  NOT_STARTED: 'Não iniciado',
  ASSEMBLY_PENDING: 'Montagem pendente',
  ASSEMBLY_STARTED: 'Montagem iniciada',
  ASSEMBLY: 'Em montagem',
  ASSEMBLY_FINISHED: 'Montagem finalizada',
  EVENT_PENDING: 'Execução pendente',
  EXECUTION_PENDING: 'Execução pendente',
  EXECUTION_STARTED: 'Evento iniciado',
  IN_PROGRESS: 'Em execução',
  EXECUTION: 'Em execução',
  EXECUTION_FINISHED: 'Evento finalizado',
  DISMANTLING_PENDING: 'Desmontagem pendente',
  DISMANTLING_STARTED: 'Desmontagem iniciada',
  DISMANTLING: 'Em desmontagem',
  DISMANTLING_FINISHED: 'Desmontagem finalizada',
  FINISHED: 'Finalizado',
};

export const statusAlertCodeSchema = z.enum([
  'CONTRACT_PENDING',
  'NO_TEAM',
  'LOGISTICS_WINDOW_PENDING',
]);
export type StatusAlertCode = z.infer<typeof statusAlertCodeSchema>;

export const STATUS_ALERT_LABELS: Record<StatusAlertCode, string> = {
  CONTRACT_PENDING: 'Contrato pendente',
  NO_TEAM: 'Equipe pendente',
  LOGISTICS_WINDOW_PENDING: 'Janela logística pendente',
};

export const eventStatusBadgeSchema = z.object({
  code: z.string().min(1),
  label: z.string().min(1),
});
export type EventStatusBadge = z.infer<typeof eventStatusBadgeSchema>;

export const eventStatusSummarySchema = z.object({
  equipmentStatus: eventStatusBadgeSchema,
  fieldStatus: eventStatusBadgeSchema.nullable(),
  displayStatuses: z.array(eventStatusBadgeSchema),
  alerts: z.array(eventStatusBadgeSchema),
});
export type EventStatusSummary = z.infer<typeof eventStatusSummarySchema>;

export function getEquipmentStatusLabel(value: string): string {
  return (
    EQUIPMENT_STATUS_LABELS[value as EquipmentStatus] ??
    value.replace(/_/g, ' ').toLowerCase()
  );
}

export function getFieldStatusLabel(value: string): string {
  return (
    FIELD_STATUS_LABELS[value as FieldStatus] ??
    value.replace(/_/g, ' ').toLowerCase()
  );
}

export function isEquipmentStatusCode(value: string): boolean {
  return (EQUIPMENT_STATUSES as readonly string[]).includes(value);
}

export function isFieldStatusCode(value: string): boolean {
  return (FIELD_STATUSES as readonly string[]).includes(value);
}

export type BuildEventStatusSummaryInput = {
  equipmentStatus: EquipmentStatus;
  fieldStatus?: FieldStatus | null;
  hasTeam: boolean;
  contractSigned: boolean;
  hasLogisticsWindow: boolean;
};

/**
 * Composes the shared status badges and conditional alerts for an event.
 *
 * Display rules:
 * - no field status: only the equipment status;
 * - equipment separated/awaiting definition with field status: only field status;
 * - equipment in planning/sent/in separation with field status: both badges.
 */
export function buildEventStatusSummary(
  input: BuildEventStatusSummaryInput,
): EventStatusSummary {
  const equipmentBadge: EventStatusBadge = {
    code: input.equipmentStatus,
    label: getEquipmentStatusLabel(input.equipmentStatus),
  };
  const fieldBadge: EventStatusBadge | null = input.fieldStatus
    ? {
        code: input.fieldStatus,
        label: getFieldStatusLabel(input.fieldStatus),
      }
    : null;

  let displayStatuses: EventStatusBadge[];
  if (!fieldBadge) {
    displayStatuses = [equipmentBadge];
  } else if (
    input.equipmentStatus === 'SEPARATED' ||
    input.equipmentStatus === 'AWAITING_DEFINITION'
  ) {
    displayStatuses = [fieldBadge];
  } else {
    displayStatuses = [equipmentBadge, fieldBadge];
  }

  const alerts: EventStatusBadge[] = [];
  if (!input.contractSigned) {
    alerts.push({
      code: 'CONTRACT_PENDING',
      label: STATUS_ALERT_LABELS.CONTRACT_PENDING,
    });
  }
  if (!input.hasTeam) {
    alerts.push({
      code: 'NO_TEAM',
      label: STATUS_ALERT_LABELS.NO_TEAM,
    });
  }
  if (!input.hasLogisticsWindow) {
    alerts.push({
      code: 'LOGISTICS_WINDOW_PENDING',
      label: STATUS_ALERT_LABELS.LOGISTICS_WINDOW_PENDING,
    });
  }

  return {
    equipmentStatus: equipmentBadge,
    fieldStatus: fieldBadge,
    displayStatuses,
    alerts,
  };
}
