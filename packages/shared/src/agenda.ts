import { z } from 'zod';
import { equipmentStatusSchema } from './equipment-status.js';
import {
  eventLifecycleStatusSchema,
  eventLifecycleToneSchema,
  eventOperationalTagsSchema,
} from './event-lifecycle.js';

function isRealDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const agendaDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD.')
  .refine(isRealDateString, 'Informe uma data válida.');

export const userScheduleBlockSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  startDate: agendaDateStringSchema,
  endDate: agendaDateStringSchema,
  notes: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const scheduleBlocksResponseSchema = z.object({
  blocks: z.array(userScheduleBlockSchema),
});

export const scheduleBlockResponseSchema = z.object({
  block: userScheduleBlockSchema,
});

export const scheduleBlockCreateRequestSchema = z
  .object({
    startDate: agendaDateStringSchema,
    endDate: agendaDateStringSchema,
    notes: z
      .string()
      .max(2_000)
      .nullable()
      .optional()
      .transform((value) => value?.trim() ?? ''),
  })
  .superRefine((value, context) => {
    if (value.endDate < value.startDate) {
      context.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'A data final deve ser igual ou posterior à data inicial.',
      });
    }
  });

function formatAgendaDateLabel(value: string): string {
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

/**
 * Rótulo legível do período bloqueado. `startDate` e `endDate` são datas civis
 * inclusivas (YYYY-MM-DD), sem conversão de fuso.
 */
export function formatScheduleBlockPeriodLabel(
  startDate: string,
  endDate: string,
): string {
  return startDate === endDate
    ? formatAgendaDateLabel(startDate)
    : `${formatAgendaDateLabel(startDate)} a ${formatAgendaDateLabel(endDate)}`;
}

/**
 * Regra única de sobreposição entre um bloqueio de agenda (intervalo de dias
 * civis inclusivo em America/Sao_Paulo) e o dia de uma etapa (`workDate`).
 */
export function scheduleBlockOverlapsWorkDate(
  block: Pick<ScheduleBlockConflict, 'startDate' | 'endDate'>,
  workDate: string,
): boolean {
  return block.startDate <= workDate && workDate <= block.endDate;
}

export const scheduleBlockConflictSchema = z.object({
  id: z.uuid(),
  startDate: agendaDateStringSchema,
  endDate: agendaDateStringSchema,
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
  reason: z.string(),
  periodLabel: z.string().min(1),
});
export type ScheduleBlockConflict = z.infer<
  typeof scheduleBlockConflictSchema
>;

export const agendaSourceTypeSchema = z.enum([
  'EVENT',
  'LEAD',
  'SCHEDULE_BLOCK',
]);

export const agendaLineCategorySchema = z.enum([
  'PINK',
  'CENICA',
  'ONE_NICE_EXPERIENCE',
  'OTHER',
  'NONE',
]);

export const agendaRowToneSchema = z.enum([
  'BLUE_BLOCKED',
  'RED_CANCELED',
  'ORANGE_DATE_CHANGED',
  'PINK_CLOSED',
  'PINK_RESERVED',
  'CENICA_CLOSED',
  'CENICA_RESERVED',
  'YELLOW_RESERVED',
  'DEFAULT_CLOSED',
]);

export const AGENDA_STAGE_PHASES = [
  'MONTAGEM',
  'EXECUCAO',
  'DESMONTAGEM',
] as const;

export const agendaStagePhaseSchema = z.enum(AGENDA_STAGE_PHASES);

export const agendaStageStatusSchema = z.enum([
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETED',
]);

export const agendaStageSummarySchema = z.object({
  phase: agendaStagePhaseSchema,
  label: z.string().min(1),
  status: agendaStageStatusSchema,
  daysCount: z.number().int().nonnegative(),
  completedDaysCount: z.number().int().nonnegative(),
  datesLabel: z.string().min(1).nullable(),
});

export const agendaEventStatusSchema = z.enum([
  'PLANEJAMENTO',
  'CONFIRMADO',
  'EM_EXECUCAO',
  'FINALIZADO',
  'CANCELADO',
]);

export const agendaRowSchema = z.object({
  rowKey: z.string().min(1),
  sourceType: agendaSourceTypeSchema,
  sourceId: z.uuid(),
  eventId: z.uuid().nullable(),
  leadId: z.uuid().nullable(),
  eventCode: z.string().nullable(),
  leadCode: z.string().nullable(),
  eventStatus: agendaEventStatusSchema.nullable(),
  equipmentStatus: equipmentStatusSchema.nullable(),
  statusLabel: z.string().nullable(),
  lifecycleStatus: eventLifecycleStatusSchema.nullable(),
  lifecycleLabel: z.string().min(1),
  lifecycleTone: eventLifecycleToneSchema.nullable(),
  tags: eventOperationalTagsSchema,
  stages: z.array(agendaStageSummarySchema),
  lineId: z.uuid().nullable(),
  lineKey: z.string().min(1),
  lineName: z.string().nullable(),
  lineCategory: agendaLineCategorySchema,
  complexityId: z.uuid().nullable(),
  complexityName: z.string().nullable(),
  eventDate: z.union([agendaDateStringSchema, z.literal('')]),
  eventEndDate: z.union([agendaDateStringSchema, z.literal('')]).nullable(),
  contractorName: z.string(),
  agencyName: z.string().nullable(),
  eventName: z.string(),
  venueName: z.string().nullable(),
  producerName: z.string().nullable(),
  coordinatorName: z.string().nullable(),
  video: z.string(),
  pisoLightWay: z.string(),
  pixelLine: z.string(),
  djName: z.string(),
  vjName: z.string(),
  bandName: z.string(),
  rowTone: agendaRowToneSchema,
  isDateRecentlyChanged: z.boolean(),
  canEditInfo: z.boolean(),
  isReservation: z.boolean(),
  contractSigned: z.boolean(),
  scheduleBlockNotes: z.string().nullable(),
});

export const agendaEventsQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
  dateFrom: agendaDateStringSchema.optional(),
  dateTo: agendaDateStringSchema.optional(),
  line: z
    .enum(['ALL', 'ONE_NICE_EXPERIENCE', 'PINK', 'CENICA'])
    .default('ALL'),
  complexityId: z.uuid().optional(),
  includeUnscheduled: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const agendaEventsResponseSchema = z.object({
  rows: z.array(agendaRowSchema),
});

export type UserScheduleBlock = z.infer<typeof userScheduleBlockSchema>;
export type ScheduleBlocksResponse = z.infer<
  typeof scheduleBlocksResponseSchema
>;
export type ScheduleBlockResponse = z.infer<typeof scheduleBlockResponseSchema>;
export type ScheduleBlockCreateRequest = z.infer<
  typeof scheduleBlockCreateRequestSchema
>;
export type AgendaSourceType = z.infer<typeof agendaSourceTypeSchema>;
export type AgendaLineCategory = z.infer<typeof agendaLineCategorySchema>;
export type AgendaRowTone = z.infer<typeof agendaRowToneSchema>;
export type AgendaStagePhase = z.infer<typeof agendaStagePhaseSchema>;
export type AgendaStageStatus = z.infer<typeof agendaStageStatusSchema>;
export type AgendaStageSummary = z.infer<typeof agendaStageSummarySchema>;
export type AgendaEventStatus = z.infer<typeof agendaEventStatusSchema>;
export type AgendaRow = z.infer<typeof agendaRowSchema>;
export type AgendaEventsQuery = z.infer<typeof agendaEventsQuerySchema>;
export type AgendaEventsResponse = z.infer<typeof agendaEventsResponseSchema>;
