import {
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { events } from './events.js';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const eventTechnicalProjects = pgTable(
  'event_technical_projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    originalFilename: text('original_filename').notNull(),
    mimeType: text('mime_type').notNull().default('application/pdf'),
    sizeBytes: integer('size_bytes').notNull(),
    fileData: bytea('file_data').notNull(),
    uploadedByUserId: uuid('uploaded_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    uploadedByName: text('uploaded_by_name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('event_technical_projects_event_version_unique').on(
      table.eventId,
      table.versionNumber,
    ),
    index('event_technical_projects_event_version_desc_idx').on(
      table.eventId,
      table.versionNumber.desc(),
    ),
  ],
);

export type EventTechnicalProject = typeof eventTechnicalProjects.$inferSelect;
export type NewEventTechnicalProject =
  typeof eventTechnicalProjects.$inferInsert;
