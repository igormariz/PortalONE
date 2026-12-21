import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';

export const systemSettings = pgTable(
  'system_settings',
  {
    id: integer('id').primaryKey().default(1),
    coordinatorAllowCustomDatetime: boolean('coordinator_allow_custom_datetime')
      .notNull()
      .default(true),
    companyCnpj: text('company_cnpj').notNull().default(''),
    companyLegalName: text('company_legal_name').notNull().default(''),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    check(
      'system_settings_singleton_check',
      sql`${table.id} = 1`,
    ),
  ],
);

export const userJobRoles = pgTable('user_job_roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  sortOrder: integer('sort_order').notNull().default(0),
  isSystem: boolean('is_system').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  isTechnicalExecution: boolean('is_technical_execution')
    .notNull()
    .default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userJobFunctions = pgTable(
  'user_job_functions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => userJobRoles.id, { onDelete: 'restrict' }),
    level: integer('level').notNull(),
    fixedFeeCents: integer('fixed_fee_cents').notNull().default(0),
    travelExtraCents: integer('travel_extra_cents').notNull().default(0),
    fixedDatesPerMonth: integer('fixed_dates_per_month').notNull().default(0),
    mission: text('mission').notNull().default(''),
    technicalRequirements: text('technical_requirements').notNull().default(''),
    mainResponsibilities: text('main_responsibilities').notNull().default(''),
    behavioralCompetencies: text('behavioral_competencies').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('user_job_functions_level_check', sql`${table.level} >= 1`),
    check(
      'user_job_functions_fixed_fee_cents_check',
      sql`${table.fixedFeeCents} >= 0`,
    ),
    check(
      'user_job_functions_travel_extra_cents_check',
      sql`${table.travelExtraCents} >= 0`,
    ),
    check(
      'user_job_functions_fixed_dates_per_month_check',
      sql`${table.fixedDatesPerMonth} >= 0`,
    ),
    uniqueIndex('user_job_functions_role_level_unique').on(
      table.roleId,
      table.level,
    ),
  ],
);

export const userJobFunctionAssignments = pgTable(
  'user_job_function_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobFunctionId: uuid('job_function_id')
      .notNull()
      .references(() => userJobFunctions.id, { onDelete: 'restrict' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => userJobRoles.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('user_job_function_assignments_user_role_unique').on(
      table.userId,
      table.roleId,
    ),
    index('user_job_function_assignments_job_function_id_idx').on(
      table.jobFunctionId,
    ),
    index('user_job_function_assignments_role_id_idx').on(table.roleId),
  ],
);

export const personCategories = pgTable('person_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  isSystem: boolean('is_system').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const venueTypes = pgTable('venue_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type SystemSettings = typeof systemSettings.$inferSelect;
export type UserJobRole = typeof userJobRoles.$inferSelect;
export type UserJobFunction = typeof userJobFunctions.$inferSelect;
export type UserJobFunctionAssignment =
  typeof userJobFunctionAssignments.$inferSelect;
export type PersonCategory = typeof personCategories.$inferSelect;
export type VenueType = typeof venueTypes.$inferSelect;
