import {
  boolean,
  check,
  index,
  integer,
  jsonb,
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
    unitType: text('unit_type').notNull().default('FILIAL'),
    hasWarehouse: boolean('has_warehouse').notNull().default(true),
    isCostCenter: boolean('is_cost_center').notNull().default(false),
    costCenterCode: text('cost_center_code'),
    cnpj: text('cnpj'),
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
    uniqueIndex('warehouses_cnpj_unique')
      .on(table.cnpj)
      .where(sql`${table.cnpj} is not null`),
    check(
      'warehouses_unit_type_check',
      sql`${table.unitType} in ('MATRIZ', 'FILIAL', 'UNIDADE')`,
    ),
    check(
      'warehouses_cnpj_format_check',
      sql`${table.cnpj} is null or ${table.cnpj} ~ '^[0-9]{14}$'`,
    ),
    index('warehouses_unit_type_idx').on(table.unitType),
    index('warehouses_has_warehouse_idx').on(table.hasWarehouse),
    index('warehouses_state_city_idx').on(
      table.addressStateId,
      table.addressCityId,
    ),
    index('warehouses_active_idx').on(table.isActive),
  ],
);

export const userCompanyUnitPermissions = pgTable(
  'user_company_unit_permissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    unitId: uuid('unit_id')
      .notNull()
      .references(() => warehouses.id, { onDelete: 'cascade' }),
    canAccessWarehouse: boolean('can_access_warehouse').notNull().default(true),
    modulePermissions: jsonb('module_permissions')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('user_company_unit_permissions_user_unit_unique').on(
      table.userId,
      table.unitId,
    ),
    index('user_company_unit_permissions_user_id_idx').on(table.userId),
    index('user_company_unit_permissions_unit_id_idx').on(table.unitId),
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
export type UserCompanyUnitPermission =
  typeof userCompanyUnitPermissions.$inferSelect;
export type NewUserCompanyUnitPermission =
  typeof userCompanyUnitPermissions.$inferInsert;
