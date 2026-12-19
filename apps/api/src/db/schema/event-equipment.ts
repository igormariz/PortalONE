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
import { eventTeamDays, events } from './events.js';
import {
  warehouseAssets,
  warehouseCaseModels,
  warehouseCases,
  warehouseItemModels,
} from './warehouse.js';

export const eventEquipmentLists = pgTable(
  'event_equipment_lists',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    listNumber: integer('list_number').notNull(),
    status: text('status').notNull().default('EDITING'),
    isDelta: boolean('is_delta').notNull().default(false),
    addedTotalQty: integer('added_total_qty').notNull().default(0),
    removedTotalQty: integer('removed_total_qty').notNull().default(0),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    sentBy: uuid('sent_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    editingStartedAt: timestamp('editing_started_at', { withTimezone: true }),
    editingStartedBy: uuid('editing_started_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    separationStartedAt: timestamp('separation_started_at', {
      withTimezone: true,
    }),
    separationStartedBy: uuid('separation_started_by').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    separationCompletedAt: timestamp('separation_completed_at', {
      withTimezone: true,
    }),
    separationCompletedBy: uuid('separation_completed_by').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'event_equipment_lists_list_number_check',
      sql`${table.listNumber} >= 1`,
    ),
    check(
      'event_equipment_lists_status_check',
      sql`${table.status} in ('EDITING', 'SENT', 'IN_SEPARATION', 'COMPLETED')`,
    ),
    check(
      'event_equipment_lists_added_total_qty_check',
      sql`${table.addedTotalQty} >= 0`,
    ),
    check(
      'event_equipment_lists_removed_total_qty_check',
      sql`${table.removedTotalQty} >= 0`,
    ),
    uniqueIndex('event_equipment_lists_event_number_unique').on(
      table.eventId,
      table.listNumber,
    ),
    uniqueIndex('event_equipment_lists_one_editing_idx')
      .on(table.eventId)
      .where(sql`${table.status} = 'EDITING'`),
    index('event_equipment_lists_event_status_idx').on(
      table.eventId,
      table.status,
    ),
  ],
);

export const eventEquipmentListItems = pgTable(
  'event_equipment_list_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listId: uuid('list_id')
      .notNull()
      .references(() => eventEquipmentLists.id, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull().default('ITEM_MODEL'),
    equipmentId: uuid('equipment_id').references(
      () => warehouseItemModels.id,
      { onDelete: 'restrict' },
    ),
    caseModelId: uuid('case_model_id').references(
      () => warehouseCaseModels.id,
      { onDelete: 'restrict' },
    ),
    equipmentName: text('equipment_name').notNull(),
    actionType: text('action_type').notNull(),
    quantity: integer('quantity').notNull(),
    processedQuantity: integer('processed_quantity').notNull().default(0),
    isChecked: boolean('is_checked').notNull().default(false),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    processedByUserId: uuid('processed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'event_equipment_list_items_target_type_check',
      sql`${table.targetType} in ('ITEM_MODEL', 'CASE_MODEL')`,
    ),
    check(
      'event_equipment_list_items_polymorphic_check',
      sql`((${table.targetType} = 'ITEM_MODEL' and ${table.equipmentId} is not null and ${table.caseModelId} is null) or (${table.targetType} = 'CASE_MODEL' and ${table.caseModelId} is not null and ${table.equipmentId} is null))`,
    ),
    check(
      'event_equipment_list_items_action_type_check',
      sql`${table.actionType} in ('ADDED', 'REMOVED')`,
    ),
    check(
      'event_equipment_list_items_quantity_check',
      sql`${table.quantity} >= 1`,
    ),
    check(
      'event_equipment_list_items_processed_quantity_check',
      sql`${table.processedQuantity} >= 0 and ${table.processedQuantity} <= ${table.quantity}`,
    ),
    uniqueIndex('event_equipment_list_items_list_equipment_unique')
      .on(table.listId, table.equipmentId, table.actionType)
      .where(sql`${table.equipmentId} is not null`),
    uniqueIndex('event_equipment_list_items_list_case_unique')
      .on(table.listId, table.caseModelId, table.actionType)
      .where(sql`${table.caseModelId} is not null`),
    index('event_equipment_list_items_list_action_idx').on(
      table.listId,
      table.actionType,
    ),
  ],
);

export const eventEquipmentListItemUnits = pgTable(
  'event_equipment_list_item_units',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listItemId: uuid('list_item_id')
      .notNull()
      .references(() => eventEquipmentListItems.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    unitCode: text('unit_code').notNull(),
    physicalCaseId: uuid('physical_case_id').references(
      () => warehouseCases.id,
      { onDelete: 'set null' },
    ),
    equipmentUnitId: uuid('equipment_unit_id').references(
      () => warehouseAssets.id,
      { onDelete: 'set null' },
    ),
    unitNameSnapshot: text('unit_name_snapshot').notNull().default(''),
    actionType: text('action_type').notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    processedByUserId: uuid('processed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    check(
      'event_equipment_list_item_units_action_type_check',
      sql`${table.actionType} in ('ADDED', 'REMOVED')`,
    ),
    index('event_equipment_list_item_units_item_processed_idx').on(
      table.listItemId,
      table.processedAt,
    ),
    index('event_equipment_list_item_units_event_unit_idx').on(
      table.eventId,
      table.unitCode,
    ),
  ],
);

export const eventStatusLogs = pgTable(
  'event_status_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    statusCode: text('status_code').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    listId: uuid('list_id').references(() => eventEquipmentLists.id, {
      onDelete: 'set null',
    }),
    teamDayId: uuid('team_day_id').references(() => eventTeamDays.id, {
      onDelete: 'set null',
    }),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    recordedAt: timestamp('recorded_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    isManualDatetime: boolean('is_manual_datetime').notNull().default(false),
    recordedByUserId: uuid('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    check(
      'event_status_logs_category_check',
      sql`${table.category} in ('EQUIPMENT_LIST', 'WAREHOUSE', 'FIELD_STATUS', 'SYSTEM')`,
    ),
    index('event_status_logs_event_occurred_idx').on(
      table.eventId,
      table.occurredAt.desc(),
      table.recordedAt.desc(),
    ),
  ],
);

export type EventEquipmentList = typeof eventEquipmentLists.$inferSelect;
export type NewEventEquipmentList = typeof eventEquipmentLists.$inferInsert;
export type EventEquipmentListItem = typeof eventEquipmentListItems.$inferSelect;
export type NewEventEquipmentListItem =
  typeof eventEquipmentListItems.$inferInsert;
export type EventEquipmentListItemUnit =
  typeof eventEquipmentListItemUnits.$inferSelect;
export type NewEventEquipmentListItemUnit =
  typeof eventEquipmentListItemUnits.$inferInsert;
export type EventStatusLog = typeof eventStatusLogs.$inferSelect;
export type NewEventStatusLog = typeof eventStatusLogs.$inferInsert;
