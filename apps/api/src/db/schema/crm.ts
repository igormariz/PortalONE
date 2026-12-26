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
import { people } from './people.js';
import { users } from './auth.js';
import { venues } from './venues.js';

export const crmLeadNumberSequence = pgSequence('crm_leads_lead_number_seq', {
  startWith: 1,
});

export const crmLeadActivitySequence = pgSequence('crm_lead_activities_seq_seq', {
  startWith: 1,
});

export const crmStages = pgTable(
  'crm_stages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    color: text('color').notNull().default('#334155'),
    sortOrder: integer('sort_order').notNull(),
    stageKind: text('stage_kind').notNull().default('NORMAL'),
    isActive: boolean('is_active').notNull().default(true),
    autoAdvanceOnComplete: boolean('auto_advance_on_complete').notNull().default(true),
    autoAdvanceTrigger: text('auto_advance_trigger').notNull().default('MANUAL_COMPLETE'),
    autoTaskEnabled: boolean('auto_task_enabled').notNull().default(true),
    autoTaskTitle: text('auto_task_title').notNull().default('FOLLOW-UP DA ETAPA'),
    autoTaskInstructions: text('auto_task_instructions'),
    autoTaskDeadlineDays: integer('auto_task_deadline_days').notNull().default(4),
    requireObservationToComplete: boolean('require_observation_to_complete')
      .notNull()
      .default(false),
    requireBudgetToAdvance: boolean('require_budget_to_advance')
      .notNull()
      .default(false),
    requireApprovedBudgetToAdvance: boolean('require_approved_budget_to_advance')
      .notNull()
      .default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'crm_stages_kind_check',
      sql`${table.stageKind} in ('TRIAGE', 'NORMAL', 'CLOSING', 'WON', 'LOST')`,
    ),
    check(
      'crm_stages_auto_advance_trigger_check',
      sql`${table.autoAdvanceTrigger} in ('ON_OWNER_ASSIGNED', 'MANUAL_COMPLETE', 'ON_BUDGET_UPLOAD', 'ON_BUDGET_APPROVED', 'ON_SIGNED_CONTRACT_UPLOAD', 'NONE')`,
    ),
    index('crm_stages_sort_order_idx').on(table.sortOrder),
    index('crm_stages_active_idx').on(table.isActive),
  ],
);

export const crmLeadSources = pgTable(
  'crm_lead_sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('crm_lead_sources_sort_order_idx').on(table.sortOrder)],
);

export const crmEventLines = pgTable(
  'crm_event_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('crm_event_lines_sort_order_idx').on(table.sortOrder)],
);

export const crmEventTypes = pgTable(
  'crm_event_types',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('crm_event_types_sort_order_idx').on(table.sortOrder)],
);

export const crmEventComplexities = pgTable(
  'crm_event_complexities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('crm_event_complexities_name_lower_unique').on(
      sql`lower(${table.name})`,
    ),
    index('crm_event_complexities_sort_order_idx').on(table.sortOrder),
  ],
);

export const crmLossReasons = pgTable(
  'crm_loss_reasons',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('crm_loss_reasons_sort_order_idx').on(table.sortOrder)],
);

export const crmLeads = pgTable(
  'crm_leads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    leadNumber: integer('lead_number')
      .notNull()
      .default(sql`nextval('crm_leads_lead_number_seq')`),
    leadCode: text('lead_code')
      .notNull()
      .generatedAlwaysAs(
        sql`'L' || lpad("lead_number"::text, greatest(5, length("lead_number"::text)), '0')`,
      )
      .unique(),
    stageId: uuid('stage_id')
      .notNull()
      .references(() => crmStages.id, { onDelete: 'restrict' }),
    previousStageId: uuid('previous_stage_id').references(() => crmStages.id, {
      onDelete: 'set null',
    }),
    ownerUserId: uuid('owner_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    eventName: text('event_name').notNull(),
    leadSourceId: uuid('lead_source_id').references(() => crmLeadSources.id, {
      onDelete: 'set null',
    }),
    eventTypeId: uuid('event_type_id').references(() => crmEventTypes.id, {
      onDelete: 'set null',
    }),
    eventComplexityId: uuid('event_complexity_id').references(
      () => crmEventComplexities.id,
      { onDelete: 'set null' },
    ),
    agencyPersonId: uuid('agency_person_id').references(() => people.id, {
      onDelete: 'set null',
    }),
    clientPersonId: uuid('client_person_id').references(() => people.id, {
      onDelete: 'set null',
    }),
    clientPendingViaAgency: boolean('client_pending_via_agency').notNull().default(false),
    tempClientName: text('temp_client_name'),
    tempClientPhone: text('temp_client_phone'),
    tempClientEmail: text('temp_client_email'),
    clientBudgetCents: integer('client_budget_cents'),
    contractPartyType: text('contract_party_type'),
    venueId: uuid('venue_id').references(() => venues.id, { onDelete: 'set null' }),
    expectedEventAt: timestamp('expected_event_at', { withTimezone: true }),
    eventDurationMinutes: integer('event_duration_minutes'),
    estimatedValueCents: bigint('estimated_value_cents', { mode: 'number' }),
    notes: text('notes'),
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
    wonAt: timestamp('won_at', { withTimezone: true }),
    lostAt: timestamp('lost_at', { withTimezone: true }),
    lossReasonId: uuid('loss_reason_id').references(() => crmLossReasons.id, {
      onDelete: 'set null',
    }),
    lossNotes: text('loss_notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'crm_leads_contract_party_type_check',
      sql`${table.contractPartyType} is null or ${table.contractPartyType} in ('PF', 'PJ')`,
    ),
    check(
      'crm_leads_event_duration_check',
      sql`${table.eventDurationMinutes} is null or ${table.eventDurationMinutes} > 0`,
    ),
    check(
      'crm_leads_client_budget_check',
      sql`${table.clientBudgetCents} is null or ${table.clientBudgetCents} >= 0`,
    ),
    check(
      'crm_leads_lead_code_format',
      sql`${table.leadCode} ~ '^L[0-9]{5,}$'`,
    ),
    index('crm_leads_stage_id_idx').on(table.stageId),
    uniqueIndex('crm_leads_lead_number_unique').on(table.leadNumber),
    index('crm_leads_owner_user_id_idx').on(table.ownerUserId),
    index('crm_leads_event_complexity_id_idx').on(table.eventComplexityId),
    index('crm_leads_expected_event_at_idx').on(table.expectedEventAt),
    index('crm_leads_client_person_id_idx').on(table.clientPersonId),
    index('crm_leads_agency_person_id_idx').on(table.agencyPersonId),
    index('crm_leads_dj_person_id_idx').on(table.djPersonId),
    index('crm_leads_vj_person_id_idx').on(table.vjPersonId),
    index('crm_leads_band_person_id_idx').on(table.bandPersonId),
    index('crm_leads_won_at_idx').on(table.wonAt),
  ],
);

export const crmLeadCollaborators = pgTable(
  'crm_lead_collaborators',
  {
    leadId: uuid('lead_id')
      .notNull()
      .references(() => crmLeads.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.leadId, table.userId] }),
    index('crm_lead_collaborators_user_id_idx').on(table.userId),
  ],
);

export const crmLeadEventLines = pgTable(
  'crm_lead_event_lines',
  {
    leadId: uuid('lead_id')
      .notNull()
      .references(() => crmLeads.id, { onDelete: 'cascade' }),
    eventLineId: uuid('event_line_id')
      .notNull()
      .references(() => crmEventLines.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({ columns: [table.leadId, table.eventLineId] }),
    index('crm_lead_event_lines_event_line_id_idx').on(table.eventLineId),
  ],
);

export const crmLeadDocuments = pgTable(
  'crm_lead_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => crmLeads.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    versionNumber: integer('version_number').notNull(),
    amountCents: integer('amount_cents'),
    isApproved: boolean('is_approved').notNull().default(false),
    notes: text('notes'),
    originalFilename: text('original_filename').notNull(),
    storagePath: text('storage_path').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'crm_lead_documents_kind_check',
      sql`${table.kind} in ('BUDGET', 'PROJECT')`,
    ),
    check(
      'crm_lead_documents_amount_check',
      sql`${table.kind} <> 'BUDGET' or ${table.amountCents} is not null`,
    ),
    uniqueIndex('crm_lead_documents_version_unique').on(
      table.leadId,
      table.kind,
      table.versionNumber,
    ),
    uniqueIndex('crm_lead_documents_one_approved_idx')
      .on(table.leadId, table.kind)
      .where(sql`${table.isApproved} = true`),
    index('crm_lead_documents_lead_kind_idx').on(table.leadId, table.kind),
  ],
);

export const crmLeadActivities = pgTable(
  'crm_lead_activities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => crmLeads.id, { onDelete: 'cascade' }),
    seq: bigint('seq', { mode: 'number' })
      .notNull()
      .default(sql`nextval('crm_lead_activities_seq_seq')`),
    activityType: text('activity_type').notNull(),
    stageId: uuid('stage_id').references(() => crmStages.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    description: text('description'),
    dueAt: timestamp('due_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    completedBy: uuid('completed_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    completionNotes: text('completion_notes'),
    requireObservation: boolean('require_observation').notNull().default(false),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'crm_lead_activities_type_check',
      sql`${table.activityType} in ('STAGE_TASK', 'USER_TASK', 'NOTE')`,
    ),
    check(
      'crm_lead_activities_due_at_check',
      sql`(${table.activityType} = 'NOTE' and ${table.dueAt} is null) or (${table.activityType} <> 'NOTE' and ${table.dueAt} is not null)`,
    ),
    index('crm_lead_activities_lead_created_idx').on(
      table.leadId,
      table.createdAt.desc(),
    ),
    index('crm_lead_activities_lead_seq_idx').on(
      table.leadId,
      table.seq.desc(),
    ),
    index('crm_lead_activities_open_stage_task_idx')
      .on(table.leadId, table.activityType, table.stageId)
      .where(sql`${table.completedAt} is null`),
  ],
);

export type CrmStage = typeof crmStages.$inferSelect;
export type CrmLeadSource = typeof crmLeadSources.$inferSelect;
export type CrmEventLine = typeof crmEventLines.$inferSelect;
export type CrmEventType = typeof crmEventTypes.$inferSelect;
export type CrmEventComplexity = typeof crmEventComplexities.$inferSelect;
export type CrmLossReason = typeof crmLossReasons.$inferSelect;
export type CrmLead = typeof crmLeads.$inferSelect;
export type CrmLeadCollaborator = typeof crmLeadCollaborators.$inferSelect;
export type CrmLeadDocument = typeof crmLeadDocuments.$inferSelect;
export type CrmLeadActivity = typeof crmLeadActivities.$inferSelect;
