import { sql } from 'drizzle-orm';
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
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { crmEventLines, crmEventTypes } from './crm.js';

export type ContractPageSettingsJson = {
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  backgroundAssetId: string | null;
  backgroundOpacity: number;
  backgroundFit: 'cover' | 'contain' | 'stretch';
  showPageNumbers: boolean;
  defaultFontFamily: string;
  defaultFontSizePt: number;
};

export const contractAssets = pgTable(
  'contract_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').notNull(),
    originalFilename: text('original_filename').notNull(),
    storagePath: text('storage_path').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    widthPx: integer('width_px'),
    heightPx: integer('height_px'),
    uploadedBy: uuid('uploaded_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'contract_assets_kind_check',
      sql`${table.kind} in ('BACKGROUND', 'INLINE_IMAGE', 'HEADER_FOOTER', 'PROJECT_PHOTO')`,
    ),
  ],
);

export const contractTemplates = pgTable(
  'contract_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description'),
    visibility: text('visibility').notNull().default('PUBLIC'),
    partyType: text('party_type').notNull().default('BOTH'),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    bodyHtml: text('body_html').notNull(),
    headerHtml: text('header_html').notNull().default(''),
    footerHtml: text('footer_html').notNull().default(''),
    pageSettings: jsonb('page_settings').$type<ContractPageSettingsJson>().notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'contract_templates_visibility_check',
      sql`${table.visibility} in ('PUBLIC', 'PRIVATE')`,
    ),
    check(
      'contract_templates_party_type_check',
      sql`${table.partyType} in ('PF', 'PJ', 'BOTH')`,
    ),
    index('contract_templates_visibility_created_by_idx').on(
      table.visibility,
      table.createdBy,
    ),
    index('contract_templates_party_type_idx').on(table.partyType),
    index('contract_templates_updated_at_idx').on(table.updatedAt.desc()),
  ],
);

export const contractTemplateEventLines = pgTable(
  'contract_template_event_lines',
  {
    templateId: uuid('template_id')
      .notNull()
      .references(() => contractTemplates.id, { onDelete: 'cascade' }),
    eventLineId: uuid('event_line_id')
      .notNull()
      .references(() => crmEventLines.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({ columns: [table.templateId, table.eventLineId] }),
    index('contract_template_event_lines_event_line_id_idx').on(table.eventLineId),
  ],
);

export const contractTemplateEventTypes = pgTable(
  'contract_template_event_types',
  {
    templateId: uuid('template_id')
      .notNull()
      .references(() => contractTemplates.id, { onDelete: 'cascade' }),
    eventTypeId: uuid('event_type_id')
      .notNull()
      .references(() => crmEventTypes.id, { onDelete: 'restrict' }),
  },
  (table) => [
    primaryKey({ columns: [table.templateId, table.eventTypeId] }),
    index('contract_template_event_types_event_type_id_idx').on(table.eventTypeId),
  ],
);

export type ContractAsset = typeof contractAssets.$inferSelect;
export type ContractTemplate = typeof contractTemplates.$inferSelect;
