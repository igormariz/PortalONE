import { sql } from 'drizzle-orm';
import {
  check,
  date,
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
import { logisticsAllocations } from './logistics.js';
import { people } from './people.js';
import {
  warehouseAssets,
  warehouseCases,
  warehouseItemModels,
} from './warehouse.js';
import { warehouses } from './warehouses.js';

export const warehouseReturnChecks = pgTable(
  'warehouse_return_checks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    allocationId: uuid('allocation_id').references(
      () => logisticsAllocations.id,
      { onDelete: 'restrict' },
    ),
    targetType: text('target_type').notNull(),
    caseId: uuid('case_id').references(() => warehouseCases.id, {
      onDelete: 'restrict',
    }),
    assetId: uuid('asset_id').references(() => warehouseAssets.id, {
      onDelete: 'set null',
    }),
    equipmentModelId: uuid('equipment_model_id').references(
      () => warehouseItemModels.id,
      { onDelete: 'set null' },
    ),
    quantity: integer('quantity').notNull().default(1),
    itemCode: text('item_code').notNull(),
    itemName: text('item_name').notNull(),
    mode: text('mode').notNull(),
    outcome: text('outcome').notNull(),
    notes: text('notes'),
    checkedByUserId: uuid('checked_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    checkedByName: text('checked_by_name').notNull(),
    checkedAt: timestamp('checked_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('warehouse_return_checks_allocation_unique').on(
      table.allocationId,
    ),
    check(
      'warehouse_return_checks_target_type_check',
      sql`${table.targetType} in ('CASE', 'ASSET', 'MODEL_QUANTITY')`,
    ),
    check(
      'warehouse_return_checks_polymorphic_check',
      sql`((${table.targetType} = 'CASE' and ${table.caseId} is not null and ${table.assetId} is null and ${table.equipmentModelId} is null) or (${table.targetType} = 'ASSET' and ${table.caseId} is null and ${table.equipmentModelId} is null) or (${table.targetType} = 'MODEL_QUANTITY' and ${table.caseId} is null and ${table.assetId} is null and ${table.equipmentModelId} is not null))`,
    ),
    check(
      'warehouse_return_checks_quantity_check',
      sql`${table.quantity} > 0`,
    ),
    check(
      'warehouse_return_checks_mode_check',
      sql`${table.mode} in ('EVENT', 'FREE')`,
    ),
    check(
      'warehouse_return_checks_outcome_check',
      sql`${table.outcome} in ('OK', 'MAINTENANCE')`,
    ),
    index('warehouse_return_checks_event_checked_idx').on(
      table.eventId,
      table.checkedAt.desc(),
    ),
    index('warehouse_return_checks_checked_idx').on(table.checkedAt.desc()),
    index('warehouse_return_checks_case_idx').on(table.caseId),
    index('warehouse_return_checks_asset_idx').on(table.assetId),
    index('warehouse_return_checks_equipment_model_idx').on(
      table.equipmentModelId,
    ),
  ],
);

export const warehouseMaintenanceOrders = pgTable(
  'warehouse_maintenance_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    targetType: text('target_type').notNull(),
    caseId: uuid('case_id').references(() => warehouseCases.id, {
      onDelete: 'restrict',
    }),
    assetId: uuid('asset_id').references(() => warehouseAssets.id, {
      onDelete: 'set null',
    }),
    equipmentModelId: uuid('equipment_model_id').references(
      () => warehouseItemModels.id,
      { onDelete: 'set null' },
    ),
    quantity: integer('quantity').notNull().default(1),
    itemCode: text('item_code').notNull(),
    itemName: text('item_name').notNull(),
    orderNumber: integer('order_number').notNull(),
    orderCode: text('order_code').notNull(),
    origin: text('origin').notNull().default('RETURN_CHECK'),
    maintenanceType: text('maintenance_type').notNull().default('INTERNAL'),
    unitId: uuid('unit_id').references(() => warehouses.id, {
      onDelete: 'set null',
    }),
    externalProviderPersonId: uuid('external_provider_person_id').references(
      () => people.id,
      { onDelete: 'set null' },
    ),
    costCenterUnitId: uuid('cost_center_unit_id').references(
      () => warehouses.id,
      { onDelete: 'set null' },
    ),
    assignedTechnicianName: text('assigned_technician_name'),
    sentToExternalAt: timestamp('sent_to_external_at', { withTimezone: true }),
    expectedReturnDate: date('expected_return_date', { mode: 'string' }),
    returnedFromExternalAt: timestamp('returned_from_external_at', {
      withTimezone: true,
    }),
    diagnosisNotes: text('diagnosis_notes'),
    totalCostCents: integer('total_cost_cents').notNull().default(0),
    sourceEventId: uuid('source_event_id').references(() => events.id, {
      onDelete: 'set null',
    }),
    returnCheckId: uuid('return_check_id').references(
      () => warehouseReturnChecks.id,
      { onDelete: 'set null' },
    ),
    status: text('status').notNull().default('OPEN'),
    reportedNotes: text('reported_notes'),
    reportedByUserId: uuid('reported_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reportedByName: text('reported_by_name').notNull(),
    reportedAt: timestamp('reported_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    resolvedByName: text('resolved_by_name'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolutionNotes: text('resolution_notes'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('warehouse_maintenance_orders_return_check_unique').on(
      table.returnCheckId,
    ),
    uniqueIndex('warehouse_maintenance_orders_order_number_unique').on(
      table.orderNumber,
    ),
    uniqueIndex('warehouse_maintenance_orders_order_code_unique').on(
      table.orderCode,
    ),
    check(
      'warehouse_maintenance_orders_target_type_check',
      sql`${table.targetType} in ('CASE', 'ASSET', 'MODEL_QUANTITY')`,
    ),
    check(
      'warehouse_maintenance_orders_polymorphic_check',
      sql`((${table.targetType} = 'CASE' and ${table.caseId} is not null and ${table.assetId} is null and ${table.equipmentModelId} is null) or (${table.targetType} = 'ASSET' and ${table.caseId} is null and ${table.equipmentModelId} is null) or (${table.targetType} = 'MODEL_QUANTITY' and ${table.caseId} is null and ${table.assetId} is null and ${table.equipmentModelId} is not null))`,
    ),
    check(
      'warehouse_maintenance_orders_quantity_check',
      sql`${table.quantity} > 0`,
    ),
    check(
      'warehouse_maintenance_orders_status_check',
      sql`${table.status} in ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'DISCARDED')`,
    ),
    check(
      'warehouse_maintenance_orders_origin_check',
      sql`${table.origin} in ('RETURN_CHECK', 'MANUAL')`,
    ),
    check(
      'warehouse_maintenance_orders_maintenance_type_check',
      sql`${table.maintenanceType} in ('INTERNAL', 'EXTERNAL')`,
    ),
    check(
      'warehouse_maintenance_orders_total_cost_check',
      sql`${table.totalCostCents} >= 0`,
    ),
    check(
      'warehouse_maintenance_orders_order_code_format',
      sql`${table.orderCode} ~ '^OS[0-9]{5,}$'`,
    ),
    check(
      'warehouse_maintenance_orders_order_number_check',
      sql`${table.orderNumber} > 0`,
    ),
    index('warehouse_maintenance_orders_status_reported_idx').on(
      table.status,
      table.reportedAt.desc(),
    ),
    index('warehouse_maintenance_orders_status_type_idx').on(
      table.status,
      table.maintenanceType,
    ),
    index('warehouse_maintenance_orders_external_provider_idx').on(
      table.externalProviderPersonId,
    ),
    index('warehouse_maintenance_orders_unit_idx').on(table.unitId),
    index('warehouse_maintenance_orders_cost_center_idx').on(
      table.costCenterUnitId,
    ),
    index('warehouse_maintenance_orders_case_idx').on(table.caseId),
    index('warehouse_maintenance_orders_asset_idx').on(table.assetId),
    index('warehouse_maintenance_orders_equipment_model_idx').on(
      table.equipmentModelId,
    ),
    index('warehouse_maintenance_orders_source_event_idx').on(
      table.sourceEventId,
    ),
  ],
);

export type WarehouseReturnCheck = typeof warehouseReturnChecks.$inferSelect;
export type NewWarehouseReturnCheck =
  typeof warehouseReturnChecks.$inferInsert;
export type WarehouseMaintenanceOrder =
  typeof warehouseMaintenanceOrders.$inferSelect;
export type NewWarehouseMaintenanceOrder =
  typeof warehouseMaintenanceOrders.$inferInsert;
