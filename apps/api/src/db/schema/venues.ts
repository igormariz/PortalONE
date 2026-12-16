import { boolean, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { cities, states } from './locations.js';
import { venueTypes } from './settings.js';

export const venues = pgTable(
  'venues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    venueTypeId: uuid('venue_type_id')
      .notNull()
      .references(() => venueTypes.id, { onDelete: 'restrict' }),
    isActive: boolean('is_active').notNull().default(true),
    isTravel: boolean('is_travel').notNull().default(false),
    addressZipCode: text('address_zip_code'),
    addressStateId: integer('address_state_id')
      .notNull()
      .references(() => states.id, { onDelete: 'restrict' }),
    addressCityId: integer('address_city_id')
      .notNull()
      .references(() => cities.id, { onDelete: 'restrict' }),
    addressStreet: text('address_street').notNull(),
    addressNumber: text('address_number'),
    addressNeighborhood: text('address_neighborhood').notNull(),
    addressComplement: text('address_complement'),
    googleMapsUrl: text('google_maps_url'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('venues_state_city_idx').on(table.addressStateId, table.addressCityId),
    index('venues_type_idx').on(table.venueTypeId),
    index('venues_active_idx').on(table.isActive),
  ],
);

export type Venue = typeof venues.$inferSelect;
export type NewVenue = typeof venues.$inferInsert;
