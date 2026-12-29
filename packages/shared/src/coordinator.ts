import { z } from 'zod';
import { scheduleBlockConflictSchema } from './agenda.js';
import {
  equipmentListStatusSchema,
  eventStatusLogSchema,
} from './equipment-lists.js';
import { technicalProjectCurrentVersionSchema } from './technical-projects.js';
import {
  eventStatusSummarySchema,
  fieldStatusSchema,
} from './equipment-status.js';
import { eventLifecycleFieldsShape } from './event-lifecycle.js';
import {
  eventTeamAgendaWarningSchema,
  eventTeamAttendanceStatusSchema,
  eventTeamStageTypeSchema,
} from './event-team.js';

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

const optionalBooleanQuerySchema = (defaultValue: boolean) =>
  z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((value) => {
      if (value === undefined) return defaultValue;
      if (typeof value === 'boolean') return value;
      return value === 'true' || value === '1';
    });

export const coordinatorEventsQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
  includePast: optionalBooleanQuerySchema(false),
  coordinatorUserId: z.uuid().optional(),
});
export type CoordinatorEventsQuery = z.infer<typeof coordinatorEventsQuerySchema>;

export const coordinatorEventListItemSchema = z.object({
  eventId: z.uuid(),
  code: z.string().min(1),
  name: z.string().min(1),
  eventDate: z.iso.datetime(),
  eventTypeName: z.string().min(1),
  eventLineName: z.string().min(1).nullable(),
  venueName: z.string().min(1),
  venueAddress: z.string().min(1),
  isTravel: z.boolean(),
  producerName: z.string().min(1).nullable(),
  coordinatorName: z.string().min(1).nullable(),
  coordinatorUserId: z.uuid().nullable(),
  statusSummary: eventStatusSummarySchema,
  ...eventLifecycleFieldsShape,
  daysCount: z.number().int().nonnegative(),
  startedDaysCount: z.number().int().nonnegative(),
  finishedDaysCount: z.number().int().nonnegative(),
  presentCount: z.number().int().nonnegative(),
  absentCount: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
  totalAssignments: z.number().int().nonnegative(),
  allowCustomDatetime: z.boolean(),
});
export type CoordinatorEventListItem = z.infer<
  typeof coordinatorEventListItemSchema
>;

export const coordinatorOptionSchema = z.object({
  userId: z.uuid(),
  name: z.string().min(1),
});
export type CoordinatorOption = z.infer<typeof coordinatorOptionSchema>;

export const coordinatorEventsResponseSchema = z.object({
  events: z.array(coordinatorEventListItemSchema),
  items: z.array(coordinatorEventListItemSchema),
  total: z.number().int().nonnegative(),
  canViewAll: z.boolean(),
  coordinators: z.array(coordinatorOptionSchema),
});
export type CoordinatorEventsResponse = z.infer<
  typeof coordinatorEventsResponseSchema
>;

export const coordinatorEquipmentListSummarySchema = z.object({
  id: z.uuid(),
  listNumber: z.number().int().positive(),
  listLabel: z.string().min(1),
  listSummary: z.string().min(1),
  isDelta: z.boolean(),
  status: equipmentListStatusSchema,
  progressText: z.string().min(1),
  totalQty: z.number().int().nonnegative(),
  processedQty: z.number().int().nonnegative(),
  addedTotalQty: z.number().int().nonnegative(),
  removedTotalQty: z.number().int().nonnegative(),
  sentAt: z.iso.datetime().nullable(),
});
export type CoordinatorEquipmentListSummary = z.infer<
  typeof coordinatorEquipmentListSummarySchema
>;

export const coordinatorAssignmentSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  userName: z.string().min(1),
  roleLabel: z.string(),
  notes: z.string(),
  addedByCoordinator: z.boolean(),
  attendanceStatus: eventTeamAttendanceStatusSchema,
  attendanceMarkedAt: z.iso.datetime().nullable(),
  attendanceMarkedByName: z.string().min(1).nullable(),
  attendanceNotes: z.string(),
  isLate: z.boolean(),
  lateMinutes: z.number().int().nonnegative(),
  isAbsent: z.boolean(),
  isTechnicalExecution: z.boolean(),
  technicalJobRoleId: z.uuid().nullable(),
  technicalJobRoleName: z.string().min(1).nullable(),
  agendaWarnings: z.array(eventTeamAgendaWarningSchema),
});
export type CoordinatorAssignment = z.infer<
  typeof coordinatorAssignmentSchema
>;

export const coordinatorDaySchema = z.object({
  id: z.uuid(),
  stageType: eventTeamStageTypeSchema,
  dayNumber: z.number().int().positive(),
  workDate: isoDateSchema,
  startTime: timeSchema.nullable(),
  endTime: timeSchema.nullable(),
  addedByCoordinator: z.boolean(),
  startedAt: z.iso.datetime().nullable(),
  startedByName: z.string().min(1).nullable(),
  startedIsManual: z.boolean(),
  finishedAt: z.iso.datetime().nullable(),
  finishedByName: z.string().min(1).nullable(),
  finishedIsManual: z.boolean(),
  assignments: z.array(coordinatorAssignmentSchema),
});
export type CoordinatorDay = z.infer<typeof coordinatorDaySchema>;

export const coordinatorEventDetailSchema = z.object({
  eventId: z.uuid(),
  code: z.string().min(1),
  name: z.string().min(1),
  eventDate: z.iso.datetime(),
  eventEndDate: z.iso.datetime(),
  eventTypeName: z.string().min(1),
  eventLineName: z.string().min(1).nullable(),
  isTravel: z.boolean(),
  statusSummary: eventStatusSummarySchema,
  ...eventLifecycleFieldsShape,
  allowCustomDatetime: z.boolean(),
  canManage: z.boolean(),
  coordinatorUserId: z.uuid().nullable(),
  coordinatorName: z.string().min(1).nullable(),
  producerName: z.string().min(1).nullable(),
  venueName: z.string().min(1),
  venueAddress: z.string().min(1),
  loadingAt: z.iso.datetime().nullable(),
  unloadingAt: z.iso.datetime().nullable(),
  equipmentLists: z.array(coordinatorEquipmentListSummarySchema),
  technicalProjectCurrentVersion:
    technicalProjectCurrentVersionSchema.nullable(),
  separatedEquipmentCount: z.number().int().nonnegative(),
  days: z.array(coordinatorDaySchema),
  statusLogs: z.array(eventStatusLogSchema),
});
export type CoordinatorEventDetail = z.infer<
  typeof coordinatorEventDetailSchema
>;

export const coordinatorCheckpointTypeSchema = z.enum(['START', 'FINISH']);
export type CoordinatorCheckpointType = z.infer<
  typeof coordinatorCheckpointTypeSchema
>;

export const coordinatorCheckpointModeSchema = z.enum(['NOW', 'CUSTOM']);
export type CoordinatorCheckpointMode = z.infer<
  typeof coordinatorCheckpointModeSchema
>;

export const coordinatorCheckpointRequestSchema = z.object({
  checkpoint: coordinatorCheckpointTypeSchema,
  mode: coordinatorCheckpointModeSchema,
  occurredAt: z.iso.datetime().optional(),
});
export type CoordinatorCheckpointRequest = z.infer<
  typeof coordinatorCheckpointRequestSchema
>;

export const coordinatorCheckpointResponseSchema = z.object({
  success: z.literal(true),
  eventId: z.uuid(),
  dayId: z.uuid(),
  checkpoint: coordinatorCheckpointTypeSchema,
  stageType: eventTeamStageTypeSchema,
  dayNumber: z.number().int().positive(),
  occurredAt: z.iso.datetime(),
  isManualDatetime: z.boolean(),
  startedAt: z.iso.datetime().nullable(),
  startedIsManual: z.boolean(),
  finishedAt: z.iso.datetime().nullable(),
  finishedIsManual: z.boolean(),
  fieldStatus: fieldStatusSchema.nullable(),
  statusSummary: eventStatusSummarySchema,
  event: coordinatorEventDetailSchema,
});
export type CoordinatorCheckpointResponse = z.infer<
  typeof coordinatorCheckpointResponseSchema
>;

export const coordinatorDayCreateRequestSchema = z.object({
  stageType: eventTeamStageTypeSchema,
  workDate: isoDateSchema,
  startTime: optionalNullableTimeSchema,
  endTime: optionalNullableTimeSchema,
});
export type CoordinatorDayCreateRequest = z.infer<
  typeof coordinatorDayCreateRequestSchema
>;

export const coordinatorDayCreateResponseSchema = z.object({
  success: z.literal(true),
  day: coordinatorDaySchema,
  event: coordinatorEventDetailSchema,
});
export type CoordinatorDayCreateResponse = z.infer<
  typeof coordinatorDayCreateResponseSchema
>;

export const coordinatorCandidatesQuerySchema = z.object({
  workDate: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine(
      (value) => value === undefined || isoDateSchema.safeParse(value).success,
      'Data inválida.',
    ),
  search: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
});
export type CoordinatorCandidatesQuery = z.infer<
  typeof coordinatorCandidatesQuerySchema
>;

export const coordinatorEligibleFunctionSchema = z.object({
  id: z.uuid(),
  roleName: z.string().min(1),
  roleSlug: z.string().min(1),
  level: z.number().int().positive(),
  label: z.string().min(1),
});
export type CoordinatorEligibleFunction = z.infer<
  typeof coordinatorEligibleFunctionSchema
>;

export const coordinatorCandidateSchema = z.object({
  userId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  eligibleFunctions: z.array(coordinatorEligibleFunctionSchema),
  agendaWarnings: z.array(eventTeamAgendaWarningSchema),
  isScheduleBlocked: z.boolean(),
  scheduleBlocks: z.array(scheduleBlockConflictSchema),
});
export type CoordinatorCandidate = z.infer<typeof coordinatorCandidateSchema>;

export const coordinatorCandidatesResponseSchema = z.object({
  candidates: z.array(coordinatorCandidateSchema),
  items: z.array(coordinatorCandidateSchema),
});
export type CoordinatorCandidatesResponse = z.infer<
  typeof coordinatorCandidatesResponseSchema
>;

export const coordinatorAssignmentCreateRequestSchema = z.object({
  userId: z.uuid(),
  jobFunctionId: z.uuid().nullable().optional(),
  notes: z.string().max(2_000).optional(),
});
export type CoordinatorAssignmentCreateRequest = z.infer<
  typeof coordinatorAssignmentCreateRequestSchema
>;

export const coordinatorAssignmentCreateResponseSchema = z.object({
  success: z.literal(true),
  assignment: coordinatorAssignmentSchema,
  day: coordinatorDaySchema,
  event: coordinatorEventDetailSchema,
});
export type CoordinatorAssignmentCreateResponse = z.infer<
  typeof coordinatorAssignmentCreateResponseSchema
>;

export const coordinatorAttendanceUpdateRequestSchema = z.object({
  attendanceStatus: eventTeamAttendanceStatusSchema,
  attendanceNotes: z.string().max(2_000).optional(),
});
export type CoordinatorAttendanceUpdateRequest = z.infer<
  typeof coordinatorAttendanceUpdateRequestSchema
>;

export const coordinatorAttendanceUpdateResponseSchema = z.object({
  success: z.literal(true),
  assignment: coordinatorAssignmentSchema,
  day: coordinatorDaySchema,
  event: coordinatorEventDetailSchema,
});
export type CoordinatorAttendanceUpdateResponse = z.infer<
  typeof coordinatorAttendanceUpdateResponseSchema
>;
