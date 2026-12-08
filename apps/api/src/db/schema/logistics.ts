import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { events } from './events.js';
import {
  warehouseBundles,
  warehouseCaseModels,
  warehouseCases,
  warehouseAssets,
  warehouseItemModels,
} from './warehouse.js';

const tstzrange = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'tstzrange';
  },
});

export const logisticsDemands = pgTable(
  'logistics_demands',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    targetType: text('target_type').notNull(),
    itemModelId: uuid('item_model_id').references(() => warehouseItemModels.id, {
      onDelete: 'restrict',
    }),
    caseModelId: uuid('case_model_id').references(() => warehouseCaseModels.id, {
      onDelete: 'restrict',
    }),
    quantity: integer('quantity').notNull(),
    bundleGroupId: uuid('bundle_group_id'),
    sourceBundleId: uuid('source_bundle_id').references(() => warehouseBundles.id, {
      onDelete: 'restrict',
    }),
    sourceBundleName: text('source_bundle_name'),
    notes: text('notes'),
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
    check(
      'logistics_demands_target_type_check',
      sql`${table.targetType} in ('ITEM_MODEL', 'CASE_MODEL')`,
    ),
    check(
      'logistics_demands_polymorphic_check',
      sql`((${table.targetType} = 'ITEM_MODEL' and ${table.itemModelId} is not null and ${table.caseModelId} is null) or (${table.targetType} = 'CASE_MODEL' and ${table.caseModelId} is not null and ${table.itemModelId} is null))`,
    ),
    check(
      'logistics_demands_quantity_check',
      sql`${table.quantity} >= 1`,
    ),
    uniqueIndex('logistics_demands_event_item_loose_unique')
      .on(table.eventId, table.itemModelId)
      .where(
        sql`${table.itemModelId} is not null and ${table.bundleGroupId} is null`,
      ),
    uniqueIndex('logistics_demands_event_case_loose_unique')
      .on(table.eventId, table.caseModelId)
      .where(
        sql`${table.caseModelId} is not null and ${table.bundleGroupId} is null`,
      ),
    uniqueIndex('logistics_demands_event_group_item_unique')
      .on(table.eventId, table.bundleGroupId, table.itemModelId)
      .where(
        sql`${table.itemModelId} is not null and ${table.bundleGroupId} is not null`,
      ),
    uniqueIndex('logistics_demands_event_group_case_unique')
      .on(table.eventId, table.bundleGroupId, table.caseModelId)
      .where(
        sql`${table.caseModelId} is not null and ${table.bundleGroupId} is not null`,
      ),
    index('logistics_demands_event_created_idx').on(
      table.eventId,
      table.createdAt,
    ),
  ],
);

export const logisticsBulkCheckouts = pgTable(
  'logistics_bulk_checkouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    demandId: uuid('demand_id')
      .notNull()
      .unique()
      .references(() => logisticsDemands.id, { onDelete: 'restrict' }),
    itemModelId: uuid('item_model_id')
      .notNull()
      .references(() => warehouseItemModels.id, { onDelete: 'restrict' }),
    checkedOutQuantity: integer('checked_out_quantity').notNull().default(0),
    checkedInQuantity: integer('checked_in_quantity').notNull().default(0),
    damagedOrMissingQuantity: integer('damaged_or_missing_quantity')
      .notNull()
      .default(0),
    checkedOutAt: timestamp('checked_out_at', { withTimezone: true }),
    checkedOutBy: uuid('checked_out_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    checkedInBy: uuid('checked_in_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'logistics_bulk_checkouts_checked_out_quantity_check',
      sql`${table.checkedOutQuantity} >= 0`,
    ),
    check(
      'logistics_bulk_checkouts_checked_in_quantity_check',
      sql`${table.checkedInQuantity} >= 0`,
    ),
    check(
      'logistics_bulk_checkouts_damaged_or_missing_quantity_check',
      sql`${table.damagedOrMissingQuantity} >= 0`,
    ),
    check(
      'logistics_bulk_checkouts_return_limit_check',
      sql`${table.checkedInQuantity} + ${table.damagedOrMissingQuantity} <= ${table.checkedOutQuantity}`,
    ),
    index('logistics_bulk_checkouts_event_idx').on(table.eventId),
    index('logistics_bulk_checkouts_item_model_idx').on(table.itemModelId),
  ],
);

export const logisticsAllocations = pgTable(
  'logistics_allocations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    demandId: uuid('demand_id')
      .notNull()
      .references(() => logisticsDemands.id, { onDelete: 'restrict' }),
    parentAllocationId: uuid('parent_allocation_id').references(
      (): AnyPgColumn => logisticsAllocations.id,
      { onDelete: 'restrict' },
    ),
    entityType: text('entity_type').notNull(),
    assetId: uuid('asset_id').references(() => warehouseAssets.id, {
      onDelete: 'restrict',
    }),
    caseId: uuid('case_id').references(() => warehouseCases.id, {
      onDelete: 'restrict',
    }),
    status: text('status').notNull().default('ALOCADO'),
    reservedPeriod: tstzrange('reserved_period').notNull(),
    checkedOutAt: timestamp('checked_out_at', { withTimezone: true }),
    checkedOutBy: uuid('checked_out_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
    checkedInBy: uuid('checked_in_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    damageNotes: text('damage_notes'),
    notes: text('notes'),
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
    check(
      'logistics_allocations_entity_type_check',
      sql`${table.entityType} in ('ASSET', 'CASE')`,
    ),
    check(
      'logistics_allocations_polymorphic_check',
      sql`((${table.entityType} = 'ASSET' and ${table.assetId} is not null and ${table.caseId} is null) or (${table.entityType} = 'CASE' and ${table.caseId} is not null and ${table.assetId} is null and ${table.parentAllocationId} is null))`,
    ),
    check(
      'logistics_allocations_status_check',
      sql`${table.status} in ('ALOCADO', 'RETIRADO', 'DEVOLVIDO', 'AVARIADO', 'CANCELADO')`,
    ),
    check(
      'logistics_allocations_reserved_period_check',
      sql`not isempty(${table.reservedPeriod}) and lower_inc(${table.reservedPeriod}) and not upper_inc(${table.reservedPeriod})`,
    ),
    check(
      'logistics_allocations_allocated_timestamps_check',
      sql`${table.status} <> 'ALOCADO' or (${table.checkedOutAt} is null and ${table.checkedInAt} is null)`,
    ),
    check(
      'logistics_allocations_checked_out_timestamps_check',
      sql`${table.status} <> 'RETIRADO' or (${table.checkedOutAt} is not null and ${table.checkedInAt} is null)`,
    ),
    check(
      'logistics_allocations_returned_timestamps_check',
      sql`${table.status} not in ('DEVOLVIDO', 'AVARIADO') or (${table.checkedOutAt} is not null and ${table.checkedInAt} is not null)`,
    ),
    index('logistics_allocations_event_status_idx').on(
      table.eventId,
      table.status,
    ),
    index('logistics_allocations_demand_status_idx').on(
      table.demandId,
      table.status,
    ),
    index('logistics_allocations_parent_idx').on(table.parentAllocationId),
    index('logistics_allocations_asset_idx').on(table.assetId),
    index('logistics_allocations_case_idx').on(table.caseId),
  ],
);

export type LogisticsDemand = typeof logisticsDemands.$inferSelect;
export type NewLogisticsDemand = typeof logisticsDemands.$inferInsert;
export type LogisticsBulkCheckout = typeof logisticsBulkCheckouts.$inferSelect;
export type NewLogisticsBulkCheckout = typeof logisticsBulkCheckouts.$inferInsert;
export type LogisticsAllocation = typeof logisticsAllocations.$inferSelect;
export type NewLogisticsAllocation = typeof logisticsAllocations.$inferInsert;
