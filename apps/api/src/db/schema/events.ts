import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import {
  crmEventComplexities,
  crmEventLines,
  crmEventTypes,
  crmLeadSources,
  crmLeads,
} from './crm.js';
import { people } from './people.js';
import { userJobFunctions, userJobRoles } from './settings.js';
import { venues } from './venues.js';

export const eventsEventNumberSequence = pgSequence('events_event_number_seq', {
  startWith: 1,
});

export const eventActivitiesSequence = pgSequence('event_activities_seq_seq', {
  startWith: 1,
});

export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventNumber: integer('event_number')
      .notNull()
      .default(sql`nextval('events_event_number_seq')`)
      .unique(),
    eventCode: text('event_code')
      .notNull()
      .generatedAlwaysAs(
        sql`'E' || lpad("event_number"::text, greatest(5, length("event_number"::text)), '0')`,
      )
      .unique(),
    leadId: uuid('lead_id')
      .notNull()
      .unique()
      .references(() => crmLeads.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('PLANEJAMENTO'),
    equipmentStatus: text('equipment_status')
      .notNull()
      .default('AWAITING_DEFINITION'),
    fieldStatus: text('field_status'),
    name: text('name').notNull(),
    eventTypeId: uuid('event_type_id')
      .notNull()
      .references(() => crmEventTypes.id, { onDelete: 'restrict' }),
    eventComplexityId: uuid('event_complexity_id').references(
      () => crmEventComplexities.id,
      { onDelete: 'set null' },
    ),
    leadSourceId: uuid('lead_source_id').references(() => crmLeadSources.id, {
      onDelete: 'set null',
    }),
    clientBudgetCents: integer('client_budget_cents'),
    estimatedValueCents: bigint('estimated_value_cents', { mode: 'number' }),
    contractPartyType: text('contract_party_type'),
    eventDurationMinutes: integer('event_duration_minutes'),
    dateChangedAt: timestamp('date_changed_at', { withTimezone: true }),
    clientPersonId: uuid('client_person_id')
      .notNull()
      .references(() => people.id, { onDelete: 'restrict' }),
    agencyPersonId: uuid('agency_person_id').references(() => people.id, {
      onDelete: 'restrict',
    }),
    venueId: uuid('venue_id')
      .notNull()
      .references(() => venues.id, { onDelete: 'restrict' }),
    isTravel: boolean('is_travel').notNull().default(false),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    coordinatorUserId: uuid('coordinator_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    coordinatorJobFunctionId: uuid('coordinator_job_function_id').references(
      () => userJobFunctions.id,
      { onDelete: 'set null' },
    ),
    coordinatorFeeCents: integer('coordinator_fee_cents'),
    eventStartAt: timestamp('event_start_at', { withTimezone: true }).notNull(),
    eventEndAt: timestamp('event_end_at', { withTimezone: true }).notNull(),
    logisticsDepartureAt: timestamp('logistics_departure_at', {
      withTimezone: true,
    }),
    logisticsReturnAt: timestamp('logistics_return_at', { withTimezone: true }),
    logisticsWindowUpdatedBy: uuid('logistics_window_updated_by').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    logisticsWindowUpdatedAt: timestamp('logistics_window_updated_at', {
      withTimezone: true,
    }),
    logisticsListStatus: text('logistics_list_status')
      .notNull()
      .default('RASCUNHO'),
    logisticsListSentAt: timestamp('logistics_list_sent_at', {
      withTimezone: true,
    }),
    logisticsListSentBy: uuid('logistics_list_sent_by').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    logisticsListUpdatedAt: timestamp('logistics_list_updated_at', {
      withTimezone: true,
    }),
    operationalNotes: text('operational_notes'),
    video: text('video_notes').notNull().default(''),
    pisoLightWay: text('piso_light_way').notNull().default(''),
    pixelLine: text('pixel_line').notNull().default(''),
    djPersonId: uuid('dj_person_id').references(() => people.id, {
      onDelete: 'set null',
    }),
    djName: text('dj_name').notNull().default(''),
    vjPersonId: uuid('vj_person_id').references(() => people.id, {
      onDelete: 'set null',
    }),
    vjName: text('vj_name').notNull().default(''),
    bandPersonId: uuid('band_person_id').references(() => people.id, {
      onDelete: 'set null',
    }),
    bandName: text('band_name').notNull().default(''),
    cancellationReason: text('cancellation_reason'),
    canceledAt: timestamp('canceled_at', { withTimezone: true }),
    canceledBy: uuid('canceled_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    finishedBy: uuid('finished_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'events_status_check',
      sql`${table.status} in ('PLANEJAMENTO', 'CONFIRMADO', 'EM_EXECUCAO', 'FINALIZADO', 'CANCELADO')`,
    ),
    check(
      'events_equipment_status_check',
      sql`${table.equipmentStatus} in ('AWAITING_DEFINITION', 'PLANNING', 'SENT_TO_WAREHOUSE', 'IN_SEPARATION', 'SEPARATED')`,
    ),
    check(
      'events_field_status_check',
      sql`${table.fieldStatus} is null or ${table.fieldStatus} in ('NOT_STARTED', 'ASSEMBLY_PENDING', 'ASSEMBLY_STARTED', 'ASSEMBLY', 'ASSEMBLY_FINISHED', 'EVENT_PENDING', 'EXECUTION_PENDING', 'EXECUTION_STARTED', 'IN_PROGRESS', 'EXECUTION', 'EXECUTION_FINISHED', 'DISMANTLING_PENDING', 'DISMANTLING_STARTED', 'DISMANTLING', 'DISMANTLING_FINISHED', 'FINISHED')`,
    ),
    check(
      'events_event_period_check',
      sql`${table.eventEndAt} > ${table.eventStartAt}`,
    ),
    check(
      'events_contract_party_type_check',
      sql`${table.contractPartyType} is null or ${table.contractPartyType} in ('PF', 'PJ')`,
    ),
    check(
      'events_event_code_format',
      sql`${table.eventCode} ~ '^E[0-9]{5,}$'`,
    ),
    check(
      'events_client_budget_check',
      sql`${table.clientBudgetCents} is null or ${table.clientBudgetCents} >= 0`,
    ),
    check(
      'events_estimated_value_check',
      sql`${table.estimatedValueCents} is null or ${table.estimatedValueCents} >= 0`,
    ),
    check(
      'events_event_duration_check',
      sql`${table.eventDurationMinutes} is null or ${table.eventDurationMinutes} > 0`,
    ),
    check(
      'events_logistics_window_check',
      sql`(${table.logisticsDepartureAt} is null and ${table.logisticsReturnAt} is null) or (${table.logisticsDepartureAt} is not null and ${table.logisticsReturnAt} is not null and ${table.logisticsReturnAt} > ${table.logisticsDepartureAt})`,
    ),
    check(
      'events_logistics_list_status_check',
      sql`${table.logisticsListStatus} in ('RASCUNHO', 'ENVIADA')`,
    ),
    check(
      'events_coordinator_fee_cents_check',
      sql`${table.coordinatorFeeCents} is null or ${table.coordinatorFeeCents} >= 0`,
    ),
    index('events_status_idx').on(table.status),
    index('events_equipment_status_idx').on(table.equipmentStatus),
    index('events_logistics_list_status_idx').on(table.logisticsListStatus),
    index('events_owner_user_id_idx').on(table.ownerUserId),
    index('events_event_complexity_id_idx').on(table.eventComplexityId),
    index('events_lead_source_id_idx').on(table.leadSourceId),
    index('events_date_changed_at_idx').on(table.dateChangedAt),
    index('events_coordinator_user_id_idx').on(table.coordinatorUserId),
    index('events_event_start_at_idx').on(table.eventStartAt),
    index('events_logistics_departure_at_idx').on(table.logisticsDepartureAt),
    index('events_dj_person_id_idx').on(table.djPersonId),
    index('events_vj_person_id_idx').on(table.vjPersonId),
    index('events_band_person_id_idx').on(table.bandPersonId),
  ],
);

export const eventCollaborators = pgTable(
  'event_collaborators',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.userId] }),
    index('event_collaborators_user_id_idx').on(table.userId),
  ],
);

export const eventEventLines = pgTable(
  'event_event_lines',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    eventLineId: uuid('event_line_id')
      .notNull()
      .references(() => crmEventLines.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.eventLineId] }),
    index('event_event_lines_event_line_id_idx').on(table.eventLineId),
  ],
);

export const eventActivities = pgTable(
  'event_activities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    seq: bigint('seq', { mode: 'number' })
      .notNull()
      .default(sql`nextval('event_activities_seq_seq')`),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'event_activities_kind_check',
      sql`${table.kind} in ('SYSTEM', 'NOTE', 'STATUS_CHANGE', 'LOGISTICS_WINDOW')`,
    ),
    index('event_activities_event_seq_idx').on(table.eventId, table.seq.desc()),
  ],
);

export const eventTeamDays = pgTable(
  'event_team_days',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    stageType: text('stage_type').notNull(),
    dayNumber: integer('day_number').notNull(),
    workDate: text('work_date').notNull(),
    startTime: text('start_time'),
    endTime: text('end_time'),
    addedByCoordinator: boolean('added_by_coordinator').notNull().default(false),
    startedAt: timestamp('started_at', { withTimezone: true }),
    startedByUserId: uuid('started_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    startedIsManual: boolean('started_is_manual').notNull().default(false),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    finishedByUserId: uuid('finished_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    finishedIsManual: boolean('finished_is_manual').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'event_team_days_stage_type_check',
      sql`${table.stageType} in ('MONTAGEM', 'EXECUCAO', 'DESMONTAGEM')`,
    ),
    check('event_team_days_day_number_check', sql`${table.dayNumber} >= 1`),
    check(
      'event_team_days_work_date_check',
      sql`${table.workDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'event_team_days_start_time_check',
      sql`${table.startTime} is null or ${table.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
    check(
      'event_team_days_end_time_check',
      sql`${table.endTime} is null or ${table.endTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
    uniqueIndex('event_team_days_event_stage_day_unique').on(
      table.eventId,
      table.stageType,
      table.dayNumber,
    ),
    index('event_team_days_event_stage_date_idx').on(
      table.eventId,
      table.stageType,
      table.workDate,
    ),
    index('event_team_days_work_date_idx').on(table.workDate),
  ],
);

export const eventTeamAssignments = pgTable(
  'event_team_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    eventTeamDayId: uuid('event_team_day_id')
      .notNull()
      .references(() => eventTeamDays.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    jobFunctionId: uuid('job_function_id').references(
      () => userJobFunctions.id,
      { onDelete: 'set null' },
    ),
    roleLabelSnapshot: text('role_label_snapshot').notNull().default(''),
    feeCents: integer('fee_cents'),
    travelExtraCents: integer('travel_extra_cents'),
    otherExtraCents: integer('other_extra_cents'),
    notes: text('notes').notNull().default(''),
    attendanceStatus: text('attendance_status').notNull().default('PENDING'),
    addedByCoordinator: boolean('added_by_coordinator').notNull().default(false),
    isTechnicalExecution: boolean('is_technical_execution')
      .notNull()
      .default(false),
    technicalJobRoleId: uuid('technical_job_role_id').references(
      () => userJobRoles.id,
      { onDelete: 'set null' },
    ),
    attendanceMarkedAt: timestamp('attendance_marked_at', { withTimezone: true }),
    attendanceMarkedByUserId: uuid('attendance_marked_by_user_id').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    attendanceNotes: text('attendance_notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'event_team_assignments_attendance_status_check',
      sql`${table.attendanceStatus} in ('PENDING', 'PRESENT', 'ABSENT')`,
    ),
    check(
      'event_team_assignments_fee_cents_check',
      sql`${table.feeCents} is null or ${table.feeCents} >= 0`,
    ),
    check(
      'event_team_assignments_travel_extra_cents_check',
      sql`${table.travelExtraCents} is null or ${table.travelExtraCents} >= 0`,
    ),
    check(
      'event_team_assignments_other_extra_cents_check',
      sql`${table.otherExtraCents} is null or ${table.otherExtraCents} >= 0`,
    ),
    uniqueIndex('event_team_assignments_day_user_unique').on(
      table.eventTeamDayId,
      table.userId,
    ),
    index('event_team_assignments_user_event_idx').on(table.userId, table.eventId),
    index('event_team_assignments_event_id_idx').on(table.eventId),
    index('event_team_assignments_technical_job_role_id_idx').on(
      table.technicalJobRoleId,
    ),
  ],
);

export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type EventCollaborator = typeof eventCollaborators.$inferSelect;
export type EventEventLine = typeof eventEventLines.$inferSelect;
export type EventActivity = typeof eventActivities.$inferSelect;
export type EventTeamDay = typeof eventTeamDays.$inferSelect;
export type NewEventTeamDay = typeof eventTeamDays.$inferInsert;
export type EventTeamAssignment = typeof eventTeamAssignments.$inferSelect;
export type NewEventTeamAssignment = typeof eventTeamAssignments.$inferInsert;
