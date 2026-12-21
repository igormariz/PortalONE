import type { NfeChecks } from '@portalone/shared';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { events } from './events.js';

export const userEventInvoices = pgTable(
  'user_event_invoices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    referenceYear: integer('reference_year').notNull(),
    referenceMonth: integer('reference_month'),
    expectedTotalCents: integer('expected_total_cents').notNull(),
    status: text('status').notNull().default('IN_REVIEW'),
    autoCheckStatus: text('auto_check_status').notNull(),
    checksJson: jsonb('checks_json').$type<NfeChecks>().notNull(),
    extractedIssuerName: text('extracted_issuer_name'),
    extractedIssuerCnpj: text('extracted_issuer_cnpj'),
    extractedTakerCnpj: text('extracted_taker_cnpj'),
    extractedTotalCents: integer('extracted_total_cents'),
    fileName: text('file_name').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    fileSha256: text('file_sha256').notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewNotes: text('review_notes').notNull().default(''),
  },
  (table) => [
    check(
      'user_event_invoices_status_check',
      sql`${table.status} in ('IN_REVIEW', 'APPROVED', 'REJECTED')`,
    ),
    check(
      'user_event_invoices_auto_check_status_check',
      sql`${table.autoCheckStatus} in ('MATCHED', 'DIVERGENT', 'UNREADABLE')`,
    ),
    check(
      'user_event_invoices_expected_total_cents_check',
      sql`${table.expectedTotalCents} >= 0`,
    ),
    check(
      'user_event_invoices_reference_month_check',
      sql`${table.referenceMonth} is null or (${table.referenceMonth} >= 1 and ${table.referenceMonth} <= 12)`,
    ),
    index('user_event_invoices_user_submitted_idx').on(
      table.userId,
      table.submittedAt.desc(),
    ),
    index('user_event_invoices_status_submitted_idx').on(
      table.status,
      table.submittedAt.desc(),
    ),
  ],
);

export const userEventInvoiceItems = pgTable(
  'user_event_invoice_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => userEventInvoices.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    eventEarnedCents: integer('event_earned_cents').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'user_event_invoice_items_event_earned_cents_check',
      sql`${table.eventEarnedCents} >= 0`,
    ),
    uniqueIndex('user_event_invoice_items_invoice_event_unique').on(
      table.invoiceId,
      table.eventId,
    ),
    index('user_event_invoice_items_user_event_idx').on(
      table.userId,
      table.eventId,
    ),
  ],
);

export type UserEventInvoice = typeof userEventInvoices.$inferSelect;
export type NewUserEventInvoice = typeof userEventInvoices.$inferInsert;
export type UserEventInvoiceItem = typeof userEventInvoiceItems.$inferSelect;
export type NewUserEventInvoiceItem =
  typeof userEventInvoiceItems.$inferInsert;
