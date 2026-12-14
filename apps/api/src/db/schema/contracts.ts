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
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { crmEventLines, crmEventTypes, crmLeads } from './crm.js';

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
    partyType: text('party_type').notNull().default('PJ'),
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
      sql`${table.partyType} in ('PF', 'PJ')`,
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

// ---------------------------------------------------------------------------
// Lead contracts and versions
// ---------------------------------------------------------------------------

export type ContractSnapshotAddressJson = {
  zipCode: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  cityName: string | null;
  stateUf: string | null;
};

export type ContractSnapshotDataJson = {
  contractNumber: string;
  versionNumber: number;
  generatedAt: string;
  partyType: 'PF' | 'PJ';
  client: {
    id: string;
    isPf: boolean;
    isPj: boolean;
    name: string | null;
    tradeName: string | null;
    legalName: string | null;
    cpf: string | null;
    cnpj: string | null;
    email: string | null;
    phones: string[];
    address: ContractSnapshotAddressJson | null;
    legalRepresentative: {
      name: string | null;
      cpf: string | null;
      email: string | null;
      phone: string | null;
      role: string | null;
    } | null;
  };
  event: {
    name: string;
    expectedAt: string | null;
    durationMinutes: number | null;
    eventLineNames: string[];
    eventTypeName: string | null;
  };
  venue: {
    id: string;
    name: string;
    address: ContractSnapshotAddressJson;
    googleMapsUrl: string | null;
  } | null;
  approvedBudget: {
    id: string;
    versionNumber: number;
    amountCents: number;
    approvedAt: string | null;
  } | null;
  producer: {
    id: string;
    name: string;
    email: string;
  };
  agency: { id: string; name: string } | null;
};

/**
 * Internal counter used to allocate `ONE-AAAA-0001` numbers atomically.
 * The upsert on this table avoids race conditions without PostgreSQL-only
 * advisory locks, so the migration stays portable to the test database.
 */
export const contractNumberSequences = pgTable('contract_number_sequences', {
  year: integer('year').primaryKey(),
  lastNumber: integer('last_number').notNull().default(0),
});

export const contracts = pgTable(
  'contracts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contractNumber: text('contract_number').notNull().unique(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => crmLeads.id, { onDelete: 'restrict' }),
    partyType: text('party_type').notNull(),
    status: text('status').notNull().default('RASCUNHO'),
    title: text('title').notNull(),
    // These two columns also receive database-level FKs in migration 0006.
    // They are declared without .references() to avoid a circular import
    // between contracts and contract_versions while keeping the schema typed.
    currentVersionId: uuid('current_version_id'),
    signedVersionId: uuid('signed_version_id'),
    signedAt: timestamp('signed_at', { withTimezone: true }),
    approvedForSignatureAt: timestamp('approved_for_signature_at', {
      withTimezone: true,
    }),
    approvedForSignatureBy: uuid('approved_for_signature_by').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    signedBy: uuid('signed_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    signedPdfOriginalFilename: text('signed_pdf_original_filename'),
    signedPdfStoragePath: text('signed_pdf_storage_path'),
    signedPdfMimeType: text('signed_pdf_mime_type'),
    signedPdfSizeBytes: integer('signed_pdf_size_bytes'),
    canceledAt: timestamp('canceled_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('contracts_party_type_check', sql`${table.partyType} in ('PF', 'PJ')`),
    check(
      'contracts_status_check',
      sql`${table.status} in ('RASCUNHO', 'AGUARDANDO_APROVACAO', 'APROVADO_AGUARDANDO_ASSINATURA', 'ASSINADO', 'CANCELADO')`,
    ),
    uniqueIndex('contracts_one_active_per_lead_idx')
      .on(table.leadId)
      .where(sql`${table.status} <> 'CANCELADO'`),
    index('contracts_lead_id_idx').on(table.leadId),
    index('contracts_status_idx').on(table.status),
    index('contracts_created_by_idx').on(table.createdBy),
    index('contracts_updated_at_idx').on(table.updatedAt.desc()),
  ],
);

export const contractVersions = pgTable(
  'contract_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contractId: uuid('contract_id')
      .notNull()
      .references(() => contracts.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    status: text('status').notNull().default('DRAFT'),
    isCurrent: boolean('is_current').notNull().default(false),
    sourceTemplateId: uuid('source_template_id').references(
      () => contractTemplates.id,
      { onDelete: 'set null' },
    ),
    sourceVersionId: uuid('source_version_id').references(
      (): AnyPgColumn => contractVersions.id,
      { onDelete: 'set null' },
    ),
    totalValueCents: integer('total_value_cents').notNull(),
    bodyHtml: text('body_html').notNull(),
    headerHtml: text('header_html').notNull().default(''),
    footerHtml: text('footer_html').notNull().default(''),
    pageSettings: jsonb('page_settings')
      .$type<ContractPageSettingsJson>()
      .notNull(),
    technicalSpecs: text('technical_specs').notNull().default(''),
    appendTechnicalAnnex: boolean('append_technical_annex').notNull().default(true),
    versionNotes: text('version_notes'),
    snapshotData: jsonb('snapshot_data')
      .$type<ContractSnapshotDataJson>()
      .notNull(),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    updatedBy: uuid('updated_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    finalizedBy: uuid('finalized_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    finalizedAt: timestamp('finalized_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'contract_versions_status_check',
      sql`${table.status} in ('DRAFT', 'FINALIZED')`,
    ),
    check(
      'contract_versions_value_check',
      sql`${table.totalValueCents} >= 0`,
    ),
    uniqueIndex('contract_versions_number_unique').on(
      table.contractId,
      table.versionNumber,
    ),
    uniqueIndex('contract_versions_one_current_idx')
      .on(table.contractId)
      .where(sql`${table.isCurrent} = true`),
    uniqueIndex('contract_versions_one_draft_idx')
      .on(table.contractId)
      .where(sql`${table.status} = 'DRAFT'`),
    index('contract_versions_contract_status_idx').on(
      table.contractId,
      table.status,
    ),
    index('contract_versions_source_template_idx').on(table.sourceTemplateId),
  ],
);

export const contractVersionPhotos = pgTable(
  'contract_version_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    versionId: uuid('version_id')
      .notNull()
      .references(() => contractVersions.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => contractAssets.id, { onDelete: 'restrict' }),
    caption: text('caption'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('contract_version_photos_version_sort_idx').on(
      table.versionId,
      table.sortOrder,
    ),
    index('contract_version_photos_asset_idx').on(table.assetId),
  ],
);

export type ContractNumberSequence = typeof contractNumberSequences.$inferSelect;
export type Contract = typeof contracts.$inferSelect;
export type ContractVersionRow = typeof contractVersions.$inferSelect;
export type ContractVersionPhoto = typeof contractVersionPhotos.$inferSelect;
