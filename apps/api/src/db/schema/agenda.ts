import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';

export const userScheduleBlocks = pgTable(
  'user_schedule_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'user_schedule_blocks_start_date_check',
      sql`${table.startDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'user_schedule_blocks_end_date_check',
      sql`${table.endDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'user_schedule_blocks_range_check',
      sql`${table.endDate} >= ${table.startDate}`,
    ),
    index('user_schedule_blocks_user_id_idx').on(table.userId),
    index('user_schedule_blocks_start_date_idx').on(table.startDate),
    index('user_schedule_blocks_end_date_idx').on(table.endDate),
  ],
);

export type UserScheduleBlock = typeof userScheduleBlocks.$inferSelect;
export type NewUserScheduleBlock = typeof userScheduleBlocks.$inferInsert;
