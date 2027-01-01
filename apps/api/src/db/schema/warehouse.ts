import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  numeric,
  pgSequence,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { events } from './events.js';
import { warehouses } from './warehouses.js';

export const warehouseAssetHistorySequence = pgSequence(
  'warehouse_asset_history_seq',
  { startWith: 1 },
);

export const warehouseCategories = pgTable(
  'warehouse_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    prefix: text('prefix').notNull(),
    color: text('color').notNull().default('#f59e0b'),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('warehouse_categories_name_unique').on(sql`lower(${table.name})`),
    uniqueIndex('warehouse_categories_prefix_unique').on(sql`upper(${table.prefix})`),
    check(
      'warehouse_categories_prefix_format',
      sql`${table.prefix} ~ '^[A-Z0-9]{2,8}$'`,
    ),
    check(
      'warehouse_categories_color_format',
      sql`${table.color} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
    index('warehouse_categories_active_idx').on(table.isActive),
  ],
);

export const warehouseCodeCounters = pgTable(
  'warehouse_code_counters',
  {
    scope: text('scope').primaryKey(),
    lastNumber: integer('last_number').notNull().default(0),
  },
  (table) => [
    check(
      'warehouse_code_counters_scope_check',
      sql`${table.scope} = 'WAREHOUSE'`,
    ),
    check(
      'warehouse_code_counters_last_number_check',
      sql`${table.lastNumber} >= 0`,
    ),
  ],
);

export const warehouseItemModels = pgTable(
  'warehouse_item_models',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => warehouseCategories.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id, {
      onDelete: 'restrict',
    }),
    name: text('name').notNull(),
    brand: text('brand'),
    modelCode: text('model_code'),
    itemKind: text('item_kind').notNull().default('EQUIPAMENTO'),
    trackByAsset: boolean('track_by_asset').notNull().default(true),
    bulkCode: text('bulk_code'),
    bulkStockQuantity: integer('bulk_stock_quantity').notNull().default(0),
    description: text('description'),
    weightKg: numeric('weight_kg', { precision: 10, scale: 3 }),
    heightCm: numeric('height_cm', { precision: 8, scale: 2 }),
    lengthCm: numeric('length_cm', { precision: 8, scale: 2 }),
    widthCm: numeric('width_cm', { precision: 8, scale: 2 }),
    powerWatts: integer('power_watts'),
    imagePath: text('image_path'),
    thumbPath: text('thumb_path'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'warehouse_item_models_kind_check',
      sql`${table.itemKind} in ('EQUIPAMENTO')`,
    ),
    check(
      'warehouse_item_models_bulk_stock_quantity_check',
      sql`${table.bulkStockQuantity} >= 0`,
    ),
    check(
      'warehouse_item_models_bulk_code_format',
      sql`${table.bulkCode} is null or ${table.bulkCode} ~ '^[0-9]{5,}$'`,
    ),
    uniqueIndex('warehouse_item_models_bulk_code_unique')
      .on(table.bulkCode)
      .where(sql`${table.bulkCode} is not null`),
    check(
      'warehouse_item_models_height_cm_check',
      sql`${table.heightCm} is null or ${table.heightCm} > 0`,
    ),
    check(
      'warehouse_item_models_length_cm_check',
      sql`${table.lengthCm} is null or ${table.lengthCm} > 0`,
    ),
    check(
      'warehouse_item_models_width_cm_check',
      sql`${table.widthCm} is null or ${table.widthCm} > 0`,
    ),
    index('warehouse_item_models_category_active_idx').on(
      table.categoryId,
      table.isActive,
    ),
    index('warehouse_item_models_kind_active_idx').on(
      table.itemKind,
      table.isActive,
    ),
    index('warehouse_item_models_name_idx').on(table.name),
    index('warehouse_item_models_warehouse_id_idx').on(table.warehouseId),
  ],
);

export const warehouseCaseModels = pgTable(
  'warehouse_case_models',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => warehouseCategories.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id, {
      onDelete: 'restrict',
    }),
    name: text('name').notNull(),
    caseType: text('case_type').notNull().default('INDIVIDUAL'),
    description: text('description'),
    tareWeightKg: numeric('tare_weight_kg', { precision: 10, scale: 3 }),
    heightCm: numeric('height_cm', { precision: 8, scale: 2 }),
    lengthCm: numeric('length_cm', { precision: 8, scale: 2 }),
    widthCm: numeric('width_cm', { precision: 8, scale: 2 }),
    imagePath: text('image_path'),
    thumbPath: text('thumb_path'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'warehouse_case_models_case_type_check',
      sql`${table.caseType} in ('INDIVIDUAL', 'MULTIPLO_IGUAL', 'MULTIPLO_MISTO')`,
    ),
    check(
      'warehouse_case_models_height_cm_check',
      sql`${table.heightCm} is null or ${table.heightCm} > 0`,
    ),
    check(
      'warehouse_case_models_length_cm_check',
      sql`${table.lengthCm} is null or ${table.lengthCm} > 0`,
    ),
    check(
      'warehouse_case_models_width_cm_check',
      sql`${table.widthCm} is null or ${table.widthCm} > 0`,
    ),
    index('warehouse_case_models_category_active_idx').on(
      table.categoryId,
      table.isActive,
    ),
    index('warehouse_case_models_name_idx').on(table.name),
    index('warehouse_case_models_warehouse_id_idx').on(table.warehouseId),
  ],
);

export const warehouseCaseModelItems = pgTable(
  'warehouse_case_model_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    caseModelId: uuid('case_model_id')
      .notNull()
      .references(() => warehouseCaseModels.id, { onDelete: 'restrict' }),
    itemModelId: uuid('item_model_id')
      .notNull()
      .references(() => warehouseItemModels.id, { onDelete: 'restrict' }),
    expectedQuantity: integer('expected_quantity').notNull(),
  },
  (table) => [
    uniqueIndex('warehouse_case_model_items_unique').on(
      table.caseModelId,
      table.itemModelId,
    ),
    check(
      'warehouse_case_model_items_expected_quantity_check',
      sql`${table.expectedQuantity} >= 1`,
    ),
  ],
);

export const warehouseCases = pgTable(
  'warehouse_cases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    caseCode: text('case_code').notNull().unique(),
    caseModelId: uuid('case_model_id')
      .notNull()
      .references(() => warehouseCaseModels.id, { onDelete: 'restrict' }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id, {
      onDelete: 'restrict',
    }),
    status: text('status').notNull().default('DISPONIVEL'),
    integrityStatus: text('integrity_status').notNull().default('INCOMPLETO'),
    nickname: text('nickname'),
    serialNumber: text('serial_number'),
    locationLabel: text('location_label'),
    notes: text('notes'),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    retiredReason: text('retired_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'warehouse_cases_status_check',
      sql`${table.status} in ('DISPONIVEL', 'MANUTENCAO', 'AVARIADO', 'BAIXADO')`,
    ),
    check(
      'warehouse_cases_integrity_status_check',
      sql`${table.integrityStatus} in ('COMPLETO', 'INCOMPLETO', 'AVARIADO')`,
    ),
    check(
      'warehouse_cases_case_code_format',
      sql`${table.caseCode} ~ '^[0-9]{5,}$'`,
    ),
    index('warehouse_cases_model_status_idx').on(table.caseModelId, table.status),
    index('warehouse_cases_warehouse_id_idx').on(table.warehouseId),
    index('warehouse_cases_integrity_status_idx').on(table.integrityStatus),
  ],
);

export const warehouseAssets = pgTable(
  'warehouse_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assetCode: text('asset_code').notNull().unique(),
    itemModelId: uuid('item_model_id')
      .notNull()
      .references(() => warehouseItemModels.id, { onDelete: 'restrict' }),
    caseId: uuid('case_id').references(() => warehouseCases.id, {
      onDelete: 'restrict',
    }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id, {
      onDelete: 'restrict',
    }),
    status: text('status').notNull().default('DISPONIVEL'),
    serialNumber: text('serial_number'),
    acquiredAt: text('acquired_at'),
    locationLabel: text('location_label'),
    notes: text('notes'),
    retiredAt: timestamp('retired_at', { withTimezone: true }),
    retiredReason: text('retired_reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'warehouse_assets_status_check',
      sql`${table.status} in ('DISPONIVEL', 'MANUTENCAO', 'AVARIADO', 'BAIXADO')`,
    ),
    check(
      'warehouse_assets_acquired_at_format',
      sql`${table.acquiredAt} is null or ${table.acquiredAt} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`,
    ),
    check(
      'warehouse_assets_asset_code_format',
      sql`${table.assetCode} ~ '^[0-9]{5,}$'`,
    ),
    index('warehouse_assets_model_status_idx').on(table.itemModelId, table.status),
    index('warehouse_assets_case_id_idx').on(table.caseId),
    index('warehouse_assets_warehouse_id_idx').on(table.warehouseId),
  ],
);

export const warehouseCaseQuantityItems = pgTable(
  'warehouse_case_quantity_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    caseId: uuid('case_id')
      .notNull()
      .references(() => warehouseCases.id, { onDelete: 'cascade' }),
    equipmentModelId: uuid('equipment_model_id')
      .notNull()
      .references(() => warehouseItemModels.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('warehouse_case_quantity_items_case_model_unique').on(
      table.caseId,
      table.equipmentModelId,
    ),
    check(
      'warehouse_case_quantity_items_quantity_check',
      sql`${table.quantity} > 0`,
    ),
    index('warehouse_case_quantity_items_case_idx').on(table.caseId),
    index('warehouse_case_quantity_items_model_idx').on(
      table.equipmentModelId,
    ),
  ],
);

export const warehouseBundles = pgTable(
  'warehouse_bundles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    categoryId: uuid('category_id').references(() => warehouseCategories.id, {
      onDelete: 'restrict',
    }),
    warehouseId: uuid('warehouse_id').references(() => warehouses.id, {
      onDelete: 'restrict',
    }),
    name: text('name').notNull(),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'warehouse_bundles_code_format',
      sql`${table.code} ~ '^[0-9]{5,}$'`,
    ),
    uniqueIndex('warehouse_bundles_warehouse_name_unique').on(
      table.warehouseId,
      sql`lower(${table.name})`,
    ),
    index('warehouse_bundles_active_idx').on(table.isActive),
    index('warehouse_bundles_category_id_idx').on(table.categoryId),
    index('warehouse_bundles_warehouse_id_idx').on(table.warehouseId),
  ],
);

export const warehouseBundleItems = pgTable(
  'warehouse_bundle_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bundleId: uuid('bundle_id')
      .notNull()
      .references(() => warehouseBundles.id, { onDelete: 'restrict' }),
    itemModelId: uuid('item_model_id').references(() => warehouseItemModels.id, {
      onDelete: 'restrict',
    }),
    caseModelId: uuid('case_model_id').references(() => warehouseCaseModels.id, {
      onDelete: 'restrict',
    }),
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    check(
      'warehouse_bundle_items_quantity_check',
      sql`${table.quantity} >= 1`,
    ),
    check(
      'warehouse_bundle_items_polymorphic_check',
      sql`((${table.itemModelId} is not null and ${table.caseModelId} is null) or (${table.itemModelId} is null and ${table.caseModelId} is not null))`,
    ),
    uniqueIndex('warehouse_bundle_items_item_unique')
      .on(table.bundleId, table.itemModelId)
      .where(sql`${table.itemModelId} is not null`),
    uniqueIndex('warehouse_bundle_items_case_unique')
      .on(table.bundleId, table.caseModelId)
      .where(sql`${table.caseModelId} is not null`),
  ],
);

export const warehouseAssetHistory = pgTable(
  'warehouse_asset_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    seq: bigint('seq', { mode: 'number' })
      .notNull()
      .default(sql`nextval('warehouse_asset_history_seq')`),
    entityType: text('entity_type').notNull(),
    assetId: uuid('asset_id').references(() => warehouseAssets.id, {
      onDelete: 'restrict',
    }),
    caseId: uuid('case_id').references(() => warehouseCases.id, {
      onDelete: 'restrict',
    }),
    action: text('action').notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    relatedCaseId: uuid('related_case_id').references(() => warehouseCases.id, {
      onDelete: 'restrict',
    }),
    relatedEventId: uuid('related_event_id').references(() => events.id, {
      onDelete: 'restrict',
    }),
    notes: text('notes'),
    actorUserId: uuid('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'warehouse_asset_history_entity_type_check',
      sql`${table.entityType} in ('ASSET', 'CASE')`,
    ),
    check(
      'warehouse_asset_history_action_check',
      sql`${table.action} in ('CREATED', 'UPDATED', 'STATUS_CHANGED', 'LINKED_TO_CASE', 'UNLINKED_FROM_CASE', 'RETIRED', 'INTEGRITY_CHANGED', 'ALLOCATED', 'DEALLOCATED', 'CHECKED_OUT', 'CHECKED_IN', 'DAMAGED_IN_EVENT')`,
    ),
    check(
      'warehouse_asset_history_polymorphic_check',
      sql`((${table.entityType} = 'ASSET' and ${table.assetId} is not null and ${table.caseId} is null) or (${table.entityType} = 'CASE' and ${table.caseId} is not null and ${table.assetId} is null))`,
    ),
    index('warehouse_asset_history_related_event_idx').on(table.relatedEventId),
    index('warehouse_asset_history_asset_seq_idx').on(
      table.assetId,
      table.seq.desc(),
    ),
    index('warehouse_asset_history_case_seq_idx').on(
      table.caseId,
      table.seq.desc(),
    ),
  ],
);

export type WarehouseCategory = typeof warehouseCategories.$inferSelect;
export type WarehouseItemModel = typeof warehouseItemModels.$inferSelect;
export type WarehouseCaseModel = typeof warehouseCaseModels.$inferSelect;
export type WarehouseCase = typeof warehouseCases.$inferSelect;
export type WarehouseCaseQuantityItem =
  typeof warehouseCaseQuantityItems.$inferSelect;
export type WarehouseAsset = typeof warehouseAssets.$inferSelect;
export type WarehouseBundle = typeof warehouseBundles.$inferSelect;
export type WarehouseBundleItem = typeof warehouseBundleItems.$inferSelect;
export type WarehouseAssetHistory = typeof warehouseAssetHistory.$inferSelect;
