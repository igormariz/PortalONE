import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { crmEventComplexities, crmEventTypes } from './crm.js';
import { userJobFunctions, userJobRoles } from './settings.js';

export const logisticsTeamTemplates = pgTable(
  'logistics_team_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventTypeId: uuid('event_type_id')
      .notNull()
      .references(() => crmEventTypes.id, { onDelete: 'cascade' }),
    eventComplexityId: uuid('event_complexity_id')
      .notNull()
      .references(() => crmEventComplexities.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('logistics_team_templates_event_type_complexity_unique').on(
      table.eventTypeId,
      table.eventComplexityId,
    ),
    index('logistics_team_templates_event_complexity_id_idx').on(
      table.eventComplexityId,
    ),
  ],
);

export const logisticsTeamTemplateItems = pgTable(
  'logistics_team_template_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => logisticsTeamTemplates.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull(),
    jobRoleId: uuid('job_role_id').references(() => userJobRoles.id, {
      onDelete: 'cascade',
    }),
    jobFunctionId: uuid('job_function_id').references(
      () => userJobFunctions.id,
      { onDelete: 'cascade' },
    ),
    functionGroupName: text('function_group_name'),
    minLevel: integer('min_level'),
    quantity: integer('quantity').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'logistics_team_template_items_scope_check',
      sql`${table.scope} in ('REGULAR', 'TECHNICAL_EXECUTION')`,
    ),
    check(
      'logistics_team_template_items_quantity_check',
      sql`${table.quantity} >= 1`,
    ),
    check(
      'logistics_team_template_items_min_level_check',
      sql`${table.minLevel} is null or ${table.minLevel} >= 1`,
    ),
    uniqueIndex('logistics_team_template_items_technical_unique')
      .on(
        table.templateId,
        table.jobRoleId,
        sql`coalesce(${table.minLevel}, 0)`,
      )
      .where(sql`${table.scope} = 'TECHNICAL_EXECUTION'`),
    uniqueIndex('logistics_team_template_items_regular_function_unique')
      .on(table.templateId, table.jobFunctionId)
      .where(
        sql`${table.scope} = 'REGULAR' and ${table.jobFunctionId} is not null`,
      ),
    uniqueIndex('logistics_team_template_items_regular_group_unique')
      .on(
        table.templateId,
        table.functionGroupName,
        sql`coalesce(${table.minLevel}, 0)`,
      )
      .where(
        sql`${table.scope} = 'REGULAR' and ${table.functionGroupName} is not null`,
      ),
    index('logistics_team_template_items_template_id_idx').on(
      table.templateId,
    ),
    index('logistics_team_template_items_job_role_id_idx').on(
      table.jobRoleId,
    ),
    index('logistics_team_template_items_job_function_id_idx').on(
      table.jobFunctionId,
    ),
  ],
);

export type LogisticsTeamTemplate = typeof logisticsTeamTemplates.$inferSelect;
export type NewLogisticsTeamTemplate =
  typeof logisticsTeamTemplates.$inferInsert;
export type LogisticsTeamTemplateItem =
  typeof logisticsTeamTemplateItems.$inferSelect;
export type NewLogisticsTeamTemplateItem =
  typeof logisticsTeamTemplateItems.$inferInsert;
