import { z } from 'zod';
import { scheduleBlockConflictSchema } from './agenda.js';
import {
  logisticsTeamSuggestedTeamSchema,
  logisticsTeamTemplateSchema,
} from './logistics-team-planning.js';

export const EVENT_TEAM_STAGE_TYPES = [
  'MONTAGEM',
  'EXECUCAO',
  'DESMONTAGEM',
] as const;

export const EVENT_TEAM_STAGE_LABELS: Record<
  (typeof EVENT_TEAM_STAGE_TYPES)[number],
  string
> = {
  MONTAGEM: 'Montagem',
  EXECUCAO: 'Execução',
  DESMONTAGEM: 'Desmontagem',
};

export const eventTeamStageTypeSchema = z.enum(EVENT_TEAM_STAGE_TYPES);

export const eventTeamAttendanceStatusSchema = z.enum([
  'PENDING',
  'PRESENT',
  'ABSENT',
]);

export const eventTeamAgendaWarningCodeSchema = z.enum([
  'IN_TRAVEL',
  'RECENT_SHIFT_UNDER_12H',
  'WORKED_PREVIOUS_DAY',
  'SAME_DAY_EXECUTION_OR_DISMANTLING',
  'SAME_DAY_OTHER_EVENT',
]);

export const EVENT_TEAM_AGENDA_WARNING_LABELS: Record<
  z.infer<typeof eventTeamAgendaWarningCodeSchema>,
  string
> = {
  IN_TRAVEL: 'Em viagem',
  RECENT_SHIFT_UNDER_12H: 'Menos de 12h',
  WORKED_PREVIOUS_DAY: 'Dia anterior',
  SAME_DAY_EXECUTION_OR_DISMANTLING: 'Mesmo dia',
  SAME_DAY_OTHER_EVENT: 'Outro evento no mesmo dia',
};

export const eventTeamAgendaWarningSchema = z.object({
  code: eventTeamAgendaWarningCodeSchema,
  label: z.string().min(1),
  details: z.string(),
});

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, 'Data inválida.');

const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato HH:MM.');

const optionalNullableTimeSchema = z
  .preprocess(
    (value) => {
      if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed === '' ? null : trimmed;
      }
      return value;
    },
    z.union([timeSchema, z.null()]),
  )
  .optional();

const nullableMoneyCentsSchema = z
  .number()
  .int()
  .min(0, 'O valor não pode ser negativo.')
  .nullable();

export const eventTeamProducerSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
});

export const eventTeamCoordinatorSchema = z.object({
  userId: z.uuid(),
  userName: z.string().min(1),
  jobFunctionId: z.uuid().nullable(),
  roleLabel: z.string(),
  feeCents: z.number().int().nonnegative().nullable(),
});

export const eventTeamAssignmentSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  userName: z.string().min(1),
  jobFunctionId: z.uuid().nullable(),
  roleLabel: z.string(),
  feeCents: z.number().int().nonnegative().nullable(),
  travelExtraCents: z.number().int().nonnegative().nullable(),
  otherExtraCents: z.number().int().nonnegative().nullable(),
  notes: z.string(),
  attendanceStatus: eventTeamAttendanceStatusSchema,
  attendanceMarkedAt: z.iso.datetime().nullable(),
  attendanceNotes: z.string(),
  isLate: z.boolean(),
  lateMinutes: z.number().int().nonnegative(),
  isAbsent: z.boolean(),
  addedByCoordinator: z.boolean(),
  isTechnicalExecution: z.boolean(),
  technicalJobRoleId: z.uuid().nullable(),
  technicalJobRoleName: z.string().min(1).nullable(),
  agendaWarnings: z.array(eventTeamAgendaWarningSchema),
});

export const eventTeamDaySchema = z.object({
  id: z.uuid(),
  stageType: eventTeamStageTypeSchema,
  dayNumber: z.number().int().positive(),
  workDate: isoDateSchema,
  startTime: timeSchema.nullable(),
  endTime: timeSchema.nullable(),
  addedByCoordinator: z.boolean(),
  startedAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  assignments: z.array(eventTeamAssignmentSchema),
});

export const eventTeamSummarySchema = z.object({
  montagemDays: z.number().int().nonnegative(),
  execucaoDays: z.number().int().nonnegative(),
  desmontagemDays: z.number().int().nonnegative(),
  teamMembersCount: z.number().int().nonnegative(),
  uniqueMembersCount: z.number().int().nonnegative(),
  hasTeam: z.boolean(),
  coordinatorFeeCents: z.number().int().nonnegative(),
  stageFeesCents: z.number().int().nonnegative(),
  travelExtrasCents: z.number().int().nonnegative(),
  otherExtrasCents: z.number().int().nonnegative(),
  grandTotalCents: z.number().int().nonnegative(),
});

export const eventTeamResponseSchema = z.object({
  producer: eventTeamProducerSchema,
  isTravel: z.boolean(),
  coordinator: eventTeamCoordinatorSchema.nullable(),
  days: z.array(eventTeamDaySchema),
  summary: eventTeamSummarySchema,
});

export const eventTeamEligibleFunctionSchema = z.object({
  id: z.uuid(),
  roleId: z.uuid(),
  roleName: z.string().min(1),
  roleSlug: z.string().min(1),
  roleIsTechnicalExecution: z.boolean(),
  level: z.number().int().positive(),
  label: z.string().min(1),
  fixedFeeCents: z.number().int().nonnegative(),
  travelExtraCents: z.number().int().nonnegative(),
});

export const eventTeamCandidateSchema = z.object({
  userId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  eligibleFunctions: z.array(eventTeamEligibleFunctionSchema),
  agendaWarnings: z.array(eventTeamAgendaWarningSchema),
  isScheduleBlocked: z.boolean(),
  scheduleBlocks: z.array(scheduleBlockConflictSchema),
});

export const eventTeamCandidatesResponseSchema = z.object({
  candidates: z.array(eventTeamCandidateSchema),
  items: z.array(eventTeamCandidateSchema),
});

export const eventTeamCandidatesQuerySchema = z.object({
  eventId: z.uuid(),
  workDate: z
    .string()
    .trim()
    .transform((value) => (value ? value : undefined))
    .refine(
      (value) => value === undefined || isoDateSchema.safeParse(value).success,
      'Data inválida.',
    )
    .optional(),
  mode: z.enum(['STAGE', 'COORDINATOR']).default('STAGE'),
  search: z
    .string()
    .trim()
    .max(200)
    .transform((value) => (value ? value : undefined))
    .optional(),
});

export const eventTeamCoordinatorUpdateRequestSchema = z.object({
  coordinatorUserId: z.uuid().nullable(),
  coordinatorJobFunctionId: z.uuid().nullable().optional(),
  coordinatorFeeCents: z.number().int().min(0).nullable().optional(),
});

const dayCountFieldSchema = z.coerce
  .number()
  .int()
  .min(0, 'Informe uma quantidade maior ou igual a 0.')
  .max(99, 'Informe no máximo 99 dias por etapa.');

export const eventTeamDayCountsRequestSchema = z
  .object({
    montagem: dayCountFieldSchema.optional(),
    execucao: dayCountFieldSchema.optional(),
    desmontagem: dayCountFieldSchema.optional(),
    montagemDays: dayCountFieldSchema.optional(),
    execucaoDays: dayCountFieldSchema.optional(),
    desmontagemDays: dayCountFieldSchema.optional(),
    MONTAGEM: dayCountFieldSchema.optional(),
    EXECUCAO: dayCountFieldSchema.optional(),
    DESMONTAGEM: dayCountFieldSchema.optional(),
  })
  .transform((value) => ({
    montagem: value.montagem ?? value.montagemDays ?? value.MONTAGEM,
    execucao: value.execucao ?? value.execucaoDays ?? value.EXECUCAO,
    desmontagem: value.desmontagem ?? value.desmontagemDays ?? value.DESMONTAGEM,
  }))
  .refine(
    (value) =>
      value.montagem !== undefined ||
      value.execucao !== undefined ||
      value.desmontagem !== undefined,
    { message: 'Informe ao menos uma etapa.' },
  );

export const eventTeamDayCreateRequestSchema = z.object({
  stageType: eventTeamStageTypeSchema,
  workDate: isoDateSchema,
  startTime: optionalNullableTimeSchema,
  endTime: optionalNullableTimeSchema,
});

export const eventTeamDayUpdateRequestSchema = z
  .object({
    workDate: isoDateSchema.optional(),
    startTime: optionalNullableTimeSchema,
    endTime: optionalNullableTimeSchema,
  })
  .refine(
    (value) =>
      value.workDate !== undefined ||
      value.startTime !== undefined ||
      value.endTime !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const eventTeamAssignmentCreateRequestSchema = z.object({
  userId: z.uuid(),
  jobFunctionId: z.uuid().nullable().optional(),
  feeCents: nullableMoneyCentsSchema.optional(),
  travelExtraCents: nullableMoneyCentsSchema.optional(),
  otherExtraCents: nullableMoneyCentsSchema.optional(),
  notes: z.string().max(2_000).optional(),
});

export const eventTeamAssignmentUpdateRequestSchema = z
  .object({
    jobFunctionId: z.uuid().nullable().optional(),
    feeCents: nullableMoneyCentsSchema.optional(),
    travelExtraCents: nullableMoneyCentsSchema.optional(),
    otherExtraCents: nullableMoneyCentsSchema.optional(),
    notes: z.string().max(2_000).optional(),
  })
  .refine(
    (value) =>
      value.jobFunctionId !== undefined ||
      value.feeCents !== undefined ||
      value.travelExtraCents !== undefined ||
      value.otherExtraCents !== undefined ||
      value.notes !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const eventTeamMutationResponseSchema = z.object({
  success: z.literal(true),
  team: eventTeamResponseSchema,
});

export const eventTeamCoordinatorResponseSchema =
  eventTeamMutationResponseSchema.extend({
    coordinator: eventTeamCoordinatorSchema.nullable(),
  });

export const eventTeamDayResponseSchema = eventTeamMutationResponseSchema.extend(
  {
    day: eventTeamDaySchema,
  },
);

export const eventTeamAssignmentResponseSchema =
  eventTeamMutationResponseSchema.extend({
    assignment: eventTeamAssignmentSchema,
  });

export const eventTeamLightSummarySchema = z.object({
  hasTeam: z.boolean(),
  coordinatorName: z.string().nullable(),
  teamDaysCount: z.number().int().nonnegative(),
  teamMembersCount: z.number().int().nonnegative(),
});

const optionalBoardDateQuerySchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))
  .refine((value) => value === undefined || !Number.isNaN(Date.parse(value)), {
    message: 'Data inválida.',
  });

const optionalBoardBooleanQuerySchema = (defaultValue: boolean) =>
  z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((value) => {
      if (value === undefined) return defaultValue;
      if (typeof value === 'boolean') return value;
      return value === 'true' || value === '1';
    });

const eventLineIdsQuerySchema = z.preprocess((value) => {
  if (value === undefined || value === null) return [];
  const rawValues = Array.isArray(value) ? value : [value];
  return rawValues
    .flatMap((entry) => String(entry).split(','))
    .map((entry) => entry.trim())
    .filter(Boolean);
}, z.array(z.uuid()).transform((ids) => [...new Set(ids)]));

export const eventTeamBoardQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
  dateFrom: optionalBoardDateQuerySchema,
  dateTo: optionalBoardDateQuerySchema,
  includePast: optionalBoardBooleanQuerySchema(false),
  eventId: z.uuid().optional(),
  eventLineIds: eventLineIdsQuerySchema,
});

export const eventTeamBoardVenueSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  addressFormatted: z.string().min(1),
  isTravel: z.boolean(),
});

export const eventTeamBoardProducerSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
});

export const eventTeamBoardAssignmentSchema = eventTeamAssignmentSchema.extend({
  eligibleFunctions: z.array(eventTeamEligibleFunctionSchema),
});

export const eventTeamBoardDaySchema = z.object({
  id: z.uuid(),
  stageType: eventTeamStageTypeSchema,
  dayNumber: z.number().int().positive(),
  workDate: isoDateSchema,
  startTime: timeSchema.nullable(),
  endTime: timeSchema.nullable(),
  addedByCoordinator: z.boolean(),
  startedAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  assignments: z.array(eventTeamBoardAssignmentSchema),
});

export const eventTeamBoardEventSchema = z.object({
  eventId: z.uuid(),
  code: z.string().min(1),
  eventDate: z.iso.datetime(),
  name: z.string().min(1),
  eventTypeId: z.uuid(),
  eventTypeName: z.string().min(1),
  eventComplexityId: z.uuid().nullable(),
  eventComplexityName: z.string().min(1).nullable(),
  eventLineId: z.uuid().nullable(),
  eventLineName: z.string().min(1).nullable(),
  venue: eventTeamBoardVenueSchema.nullable(),
  producer: eventTeamBoardProducerSchema.nullable(),
  isTravel: z.boolean(),
  coordinator: eventTeamCoordinatorSchema.nullable(),
  loadingAt: z.iso.datetime().nullable(),
  unloadingAt: z.iso.datetime().nullable(),
  suggestedTeam: logisticsTeamSuggestedTeamSchema.nullable(),
  days: z.array(eventTeamBoardDaySchema),
  summary: eventTeamSummarySchema,
});

export const eventTeamTechnicalRoleSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
});

export const eventTeamTechnicalExecutionUserSchema = z.object({
  userId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  technicalJobRoleId: z.uuid(),
  technicalJobRoleName: z.string().min(1),
  technicalJobRoles: z.array(eventTeamTechnicalRoleSchema).min(1),
  defaultJobFunctionId: z.uuid().nullable(),
  eligibleFunctions: z.array(eventTeamEligibleFunctionSchema),
  isScheduleBlocked: z.boolean(),
  scheduleBlocks: z.array(scheduleBlockConflictSchema),
});

export const eventTeamTechnicalExecutionUsersQuerySchema = z.object({
  eventId: z.uuid().optional(),
});

export const eventTeamTechnicalExecutionUsersResponseSchema = z.object({
  users: z.array(eventTeamTechnicalExecutionUserSchema),
  items: z.array(eventTeamTechnicalExecutionUserSchema),
});

export const eventTeamBoardResponseSchema = z.object({
  events: z.array(eventTeamBoardEventSchema),
  items: z.array(eventTeamBoardEventSchema),
  total: z.number().int().nonnegative(),
  allJobFunctions: z.array(eventTeamEligibleFunctionSchema),
  technicalExecutionUsers: z.array(eventTeamTechnicalExecutionUserSchema),
  teamTemplates: z.array(logisticsTeamTemplateSchema),
});

const eventTeamTechnicalExecutionSyncMemberSchema = z.object({
  userId: z.uuid(),
  dayIds: z.array(z.uuid()).max(200).default([]),
  technicalJobRoleId: z.uuid().nullable().optional(),
});

const eventTeamTechnicalExecutionSyncAssignmentSchema = z.object({
  userId: z.uuid(),
  dayId: z.uuid(),
  technicalJobRoleId: z.uuid().nullable().optional(),
});

export const eventTeamTechnicalExecutionSyncRequestSchema = z
  .union([
    z.object({
      members: z.array(eventTeamTechnicalExecutionSyncMemberSchema),
    }),
    z.object({
      assignments: z.array(
        eventTeamTechnicalExecutionSyncAssignmentSchema,
      ),
    }),
  ])
  .transform((value) => {
    const items: Array<{
      userId: string;
      dayId: string;
      technicalJobRoleId?: string | null;
    }> = [];

    if ('members' in value) {
      for (const member of value.members) {
        for (const dayId of member.dayIds) {
          items.push({
            userId: member.userId,
            dayId,
            technicalJobRoleId: member.technicalJobRoleId,
          });
        }
      }
    } else {
      for (const assignment of value.assignments) {
        items.push({
          userId: assignment.userId,
          dayId: assignment.dayId,
          technicalJobRoleId: assignment.technicalJobRoleId,
        });
      }
    }

    return { items };
  });

export const eventTeamEventLineOptionSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
});

export const eventTeamEventLinesResponseSchema = z.object({
  eventLines: z.array(eventTeamEventLineOptionSchema),
});

export const eventTeamPickerQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export const eventTeamPickerStageStatusSchema = z.object({
  dayId: z.uuid(),
  stageType: eventTeamStageTypeSchema,
  workDate: isoDateSchema,
  startTime: timeSchema.nullable(),
  isAssigned: z.boolean(),
  warnings: z.array(eventTeamAgendaWarningSchema),
  isScheduleBlocked: z.boolean(),
  scheduleBlocks: z.array(scheduleBlockConflictSchema),
});

export const eventTeamPickerCandidateSchema = z.object({
  userId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  eligibleFunctions: z.array(eventTeamEligibleFunctionSchema),
  assignedDayIds: z.array(z.uuid()),
  overallWarnings: z.array(eventTeamAgendaWarningSchema),
  stageStatuses: z.array(eventTeamPickerStageStatusSchema),
  isScheduleBlocked: z.boolean(),
  scheduleBlocks: z.array(scheduleBlockConflictSchema),
});

export const eventTeamPickerResponseSchema = z.object({
  eventId: z.uuid(),
  candidates: z.array(eventTeamPickerCandidateSchema),
  items: z.array(eventTeamPickerCandidateSchema),
});

export type EventTeamStageType = z.infer<typeof eventTeamStageTypeSchema>;
export type EventTeamAttendanceStatus = z.infer<
  typeof eventTeamAttendanceStatusSchema
>;
export type EventTeamAgendaWarningCode = z.infer<
  typeof eventTeamAgendaWarningCodeSchema
>;
export type EventTeamAgendaWarning = z.infer<typeof eventTeamAgendaWarningSchema>;
export type EventTeamProducer = z.infer<typeof eventTeamProducerSchema>;
export type EventTeamCoordinator = z.infer<typeof eventTeamCoordinatorSchema>;
export type EventTeamAssignment = z.infer<typeof eventTeamAssignmentSchema>;
export type EventTeamDay = z.infer<typeof eventTeamDaySchema>;
export type EventTeamSummary = z.infer<typeof eventTeamSummarySchema>;
export type EventTeamResponse = z.infer<typeof eventTeamResponseSchema>;
export type EventTeamEligibleFunction = z.infer<
  typeof eventTeamEligibleFunctionSchema
>;
export type EventTeamCandidate = z.infer<typeof eventTeamCandidateSchema>;
export type EventTeamCandidatesResponse = z.infer<
  typeof eventTeamCandidatesResponseSchema
>;
export type EventTeamCandidatesQuery = z.infer<
  typeof eventTeamCandidatesQuerySchema
>;
export type EventTeamCoordinatorUpdateRequest = z.infer<
  typeof eventTeamCoordinatorUpdateRequestSchema
>;
export type EventTeamDayCountsRequest = z.infer<typeof eventTeamDayCountsRequestSchema>;
export type EventTeamDayCreateRequest = z.infer<
  typeof eventTeamDayCreateRequestSchema
>;
export type EventTeamDayUpdateRequest = z.infer<
  typeof eventTeamDayUpdateRequestSchema
>;
export type EventTeamAssignmentCreateRequest = z.infer<
  typeof eventTeamAssignmentCreateRequestSchema
>;
export type EventTeamAssignmentUpdateRequest = z.infer<
  typeof eventTeamAssignmentUpdateRequestSchema
>;
export type EventTeamMutationResponse = z.infer<
  typeof eventTeamMutationResponseSchema
>;
export type EventTeamCoordinatorResponse = z.infer<
  typeof eventTeamCoordinatorResponseSchema
>;
export type EventTeamDayResponse = z.infer<typeof eventTeamDayResponseSchema>;
export type EventTeamAssignmentResponse = z.infer<
  typeof eventTeamAssignmentResponseSchema
>;
export type EventTeamLightSummary = z.infer<typeof eventTeamLightSummarySchema>;
export type EventTeamBoardQuery = z.infer<typeof eventTeamBoardQuerySchema>;
export type EventTeamBoardVenue = z.infer<typeof eventTeamBoardVenueSchema>;
export type EventTeamBoardProducer = z.infer<
  typeof eventTeamBoardProducerSchema
>;
export type EventTeamBoardAssignment = z.infer<
  typeof eventTeamBoardAssignmentSchema
>;
export type EventTeamBoardDay = z.infer<typeof eventTeamBoardDaySchema>;
export type EventTeamBoardEvent = z.infer<typeof eventTeamBoardEventSchema>;
export type EventTeamBoardResponse = z.infer<
  typeof eventTeamBoardResponseSchema
>;
export type EventTeamTechnicalRole = z.infer<
  typeof eventTeamTechnicalRoleSchema
>;
export type EventTeamTechnicalExecutionUser = z.infer<
  typeof eventTeamTechnicalExecutionUserSchema
>;
export type EventTeamTechnicalExecutionUsersResponse = z.infer<
  typeof eventTeamTechnicalExecutionUsersResponseSchema
>;
export type EventTeamTechnicalExecutionUsersQuery = z.infer<
  typeof eventTeamTechnicalExecutionUsersQuerySchema
>;
export type EventTeamTechnicalExecutionSyncRequest = z.input<
  typeof eventTeamTechnicalExecutionSyncRequestSchema
>;
export type EventTeamTechnicalExecutionSyncPayload = z.output<
  typeof eventTeamTechnicalExecutionSyncRequestSchema
>;
export type EventTeamEventLineOption = z.infer<
  typeof eventTeamEventLineOptionSchema
>;
export type EventTeamEventLinesResponse = z.infer<
  typeof eventTeamEventLinesResponseSchema
>;
export type EventTeamPickerQuery = z.infer<typeof eventTeamPickerQuerySchema>;
export type EventTeamPickerStageStatus = z.infer<
  typeof eventTeamPickerStageStatusSchema
>;
export type EventTeamPickerCandidate = z.infer<
  typeof eventTeamPickerCandidateSchema
>;
export type EventTeamPickerResponse = z.infer<
  typeof eventTeamPickerResponseSchema
>;
