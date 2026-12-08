import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './auth.js';
import { cities, states } from './locations.js';

export const warehouses = pgTable(
  'warehouses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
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
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('warehouses_name_unique').on(sql`lower(${table.name})`),
    index('warehouses_state_city_idx').on(
      table.addressStateId,
      table.addressCityId,
    ),
    index('warehouses_active_idx').on(table.isActive),
  ],
);

export const warehouseContacts = pgTable(
  'warehouse_contacts',
  {
    warehouseId: uuid('warehouse_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.warehouseId, table.userId] }),
    index('warehouse_contacts_user_id_idx').on(table.userId),
  ],
);

export type Warehouse = typeof warehouses.$inferSelect;
export type NewWarehouse = typeof warehouses.$inferInsert;
export type WarehouseContact = typeof warehouseContacts.$inferSelect;
