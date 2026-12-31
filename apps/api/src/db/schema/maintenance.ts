import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { people } from './people.js';
import { warehouseMaintenanceOrders } from './warehouse-return.js';
import { warehouses } from './warehouses.js';

export const warehouseMaintenanceCosts = pgTable(
  'warehouse_maintenance_costs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    maintenanceOrderId: uuid('maintenance_order_id')
      .notNull()
      .references(() => warehouseMaintenanceOrders.id, { onDelete: 'cascade' }),
    category: text('category').notNull().default('OUTRO'),
    description: text('description').notNull(),
    amountCents: integer('amount_cents').notNull(),
    costDate: text('cost_date').notNull(),
    supplierPersonId: uuid('supplier_person_id').references(() => people.id, {
      onDelete: 'set null',
    }),
    costCenterUnitId: uuid('cost_center_unit_id').references(
      () => warehouses.id,
      { onDelete: 'set null' },
    ),
    invoiceNumber: text('invoice_number'),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdByName: text('created_by_name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'warehouse_maintenance_costs_category_check',
      sql`${table.category} in ('PECA', 'MAO_DE_OBRA', 'FRETE', 'DIAGNOSTICO', 'OUTRO')`,
    ),
    check(
      'warehouse_maintenance_costs_amount_check',
      sql`${table.amountCents} > 0`,
    ),
    check(
      'warehouse_maintenance_costs_date_format',
      sql`${table.costDate} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    index('warehouse_maintenance_costs_order_date_idx').on(
      table.maintenanceOrderId,
      table.costDate.desc(),
    ),
    index('warehouse_maintenance_costs_cost_center_idx').on(
      table.costCenterUnitId,
    ),
  ],
);

export const warehouseMaintenanceLogs = pgTable(
  'warehouse_maintenance_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    maintenanceOrderId: uuid('maintenance_order_id')
      .notNull()
      .references(() => warehouseMaintenanceOrders.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    summary: text('summary').notNull(),
    details: text('details'),
    actorUserId: uuid('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    actorName: text('actor_name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('warehouse_maintenance_logs_order_created_idx').on(
      table.maintenanceOrderId,
      table.createdAt.desc(),
    ),
  ],
);

export type WarehouseMaintenanceCost =
  typeof warehouseMaintenanceCosts.$inferSelect;
export type NewWarehouseMaintenanceCost =
  typeof warehouseMaintenanceCosts.$inferInsert;
export type WarehouseMaintenanceLog =
  typeof warehouseMaintenanceLogs.$inferSelect;
export type NewWarehouseMaintenanceLog =
  typeof warehouseMaintenanceLogs.$inferInsert;
