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
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { crmEventLines, crmEventTypes, crmLeads } from './crm.js';
import { people } from './people.js';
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
    leadId: uuid('lead_id')
      .notNull()
      .unique()
      .references(() => crmLeads.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('PLANEJAMENTO'),
    name: text('name').notNull(),
    eventTypeId: uuid('event_type_id')
      .notNull()
      .references(() => crmEventTypes.id, { onDelete: 'restrict' }),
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
      'events_event_period_check',
      sql`${table.eventEndAt} > ${table.eventStartAt}`,
    ),
    check(
      'events_logistics_window_check',
      sql`(${table.logisticsDepartureAt} is null and ${table.logisticsReturnAt} is null) or (${table.logisticsDepartureAt} is not null and ${table.logisticsReturnAt} is not null and ${table.logisticsReturnAt} > ${table.logisticsDepartureAt})`,
    ),
    check(
      'events_logistics_list_status_check',
      sql`${table.logisticsListStatus} in ('RASCUNHO', 'ENVIADA')`,
    ),
    index('events_status_idx').on(table.status),
    index('events_logistics_list_status_idx').on(table.logisticsListStatus),
    index('events_owner_user_id_idx').on(table.ownerUserId),
    index('events_event_start_at_idx').on(table.eventStartAt),
    index('events_logistics_departure_at_idx').on(table.logisticsDepartureAt),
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

export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type EventCollaborator = typeof eventCollaborators.$inferSelect;
export type EventEventLine = typeof eventEventLines.$inferSelect;
export type EventActivity = typeof eventActivities.$inferSelect;
