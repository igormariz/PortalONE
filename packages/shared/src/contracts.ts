import { z } from 'zod';

export const contractVisibilitySchema = z.enum(['PUBLIC', 'PRIVATE']);
export const contractPartyTypeSchema = z.enum(['PF', 'PJ']);
export const contractPartyTypeFilterSchema = z.enum(['ALL', 'PF', 'PJ']);
export const contractAssetKindSchema = z.enum([
  'BACKGROUND',
  'INLINE_IMAGE',
  'HEADER_FOOTER',
  'PROJECT_PHOTO',
]);
export const contractBackgroundFitSchema = z.enum(['cover', 'contain', 'stretch']);

const nullableText = (max: number) =>
  z
    .union([z.string(), z.null()])
    .transform((value) => {
      if (value === null) {
        return null;
      }

      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((value) => value === null || value.length <= max, {
      message: `Use no máximo ${max} caracteres.`,
    });

export const contractPageSettingsSchema = z.object({
  marginTopMm: z.number().min(5).max(50).default(20),
  marginRightMm: z.number().min(5).max(50).default(20),
  marginBottomMm: z.number().min(5).max(50).default(20),
  marginLeftMm: z.number().min(5).max(50).default(20),
  backgroundAssetId: z.uuid().nullable().default(null),
  backgroundOpacity: z.number().min(0.05).max(1).default(0.35),
  backgroundFit: contractBackgroundFitSchema.default('cover'),
  showPageNumbers: z.boolean().default(true),
  defaultFontFamily: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-zA-Z0-9\s,'"-]+$/, 'Informe uma família de fonte válida.')
    .default('Arial'),
  defaultFontSizePt: z.number().min(8).max(36).default(11),
});

export const contractAssetSchema = z.object({
  id: z.uuid(),
  kind: contractAssetKindSchema,
  originalFilename: z.string().min(1),
  mimeType: z.string().min(1),
  fileSizeBytes: z.number().int().min(0),
  widthPx: z.number().int().positive().nullable(),
  heightPx: z.number().int().positive().nullable(),
  createdAt: z.iso.datetime(),
});

export const contractAssetResponseSchema = z.object({
  ...contractAssetSchema.shape,
  asset: contractAssetSchema,
});

export const contractOwnerSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
});

export const contractReferenceSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
});

export const contractTemplateListItemSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
  description: z.string().nullable(),
  visibility: contractVisibilitySchema,
  partyType: contractPartyTypeSchema,
  isDefault: z.boolean(),
  isActive: z.boolean(),
  eventLines: z.array(contractReferenceSchema),
  eventTypes: z.array(contractReferenceSchema),
  owner: contractOwnerSchema.nullable(),
  updatedByUser: contractOwnerSchema.nullable(),
  createdBy: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  canEdit: z.boolean(),
  canDelete: z.boolean(),
  isOtherUsersPrivate: z.boolean(),
});

export const contractTemplateSchema = contractTemplateListItemSchema.extend({
  bodyHtml: z.string(),
  headerHtml: z.string(),
  footerHtml: z.string(),
  pageSettings: contractPageSettingsSchema,
});

export const contractTemplateResponseSchema = z.object({
  template: contractTemplateSchema,
});

export const contractTemplatesResponseSchema = z.object({
  templates: z.array(contractTemplateListItemSchema),
});

export const contractTemplatesQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
  visibility: z.enum(['ALL', 'PUBLIC', 'PRIVATE']).default('ALL'),
  partyType: contractPartyTypeFilterSchema.optional(),
  eventLineId: z.uuid().optional(),
  eventTypeId: z.uuid().optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const contractTemplateCreateRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do modelo.').max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use letras minúsculas, números e hífens.')
    .min(2)
    .max(80)
    .optional(),
  description: nullableText(1_000).default(null),
  visibility: contractVisibilitySchema.default('PUBLIC'),
  partyType: contractPartyTypeSchema.default('PJ'),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  bodyHtml: z.string().max(500_000).default('<p></p>'),
  headerHtml: z.string().max(100_000).default(''),
  footerHtml: z.string().max(100_000).default(''),
  pageSettings: contractPageSettingsSchema.optional(),
  eventLineIds: z
    .array(z.uuid())
    .default([])
    .transform((ids) => [...new Set(ids)]),
  eventTypeIds: z
    .array(z.uuid())
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

export const contractTemplateUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome do modelo.').max(200).optional(),
    description: nullableText(1_000).optional(),
    visibility: contractVisibilitySchema.optional(),
    partyType: contractPartyTypeSchema.optional(),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
    bodyHtml: z.string().max(500_000).optional(),
    headerHtml: z.string().max(100_000).optional(),
    footerHtml: z.string().max(100_000).optional(),
    pageSettings: contractPageSettingsSchema.partial().optional(),
    eventLineIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .optional(),
    eventTypeIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const contractTemplateDuplicateRequestSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  visibility: contractVisibilitySchema.default('PRIVATE'),
});

export const contractVariableSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1),
  example: z.string(),
  group: z.string().min(1),
});

export const contractTemplateMetaResponseSchema = z.object({
  variables: z.array(contractVariableSchema),
  eventLines: z.array(contractReferenceSchema),
  eventTypes: z.array(contractReferenceSchema),
});

// ---------------------------------------------------------------------------
// Lead contracts and versioning
// ---------------------------------------------------------------------------

/**
 * Persisted contract lifecycle. `CANCELADO` is kept for historical records and
 * is intentionally not offered by the operational status filter.
 */
export const contractStatusSchema = z.enum([
  'RASCUNHO',
  'AGUARDANDO_APROVACAO',
  'APROVADO_AGUARDANDO_ASSINATURA',
  'ASSINADO',
  'CANCELADO',
]);
export const contractStatusFilterSchema = z.enum([
  'RASCUNHO',
  'AGUARDANDO_APROVACAO',
  'APROVADO_AGUARDANDO_ASSINATURA',
  'ASSINADO_A_EXECUTAR',
  'CONCLUIDO_EVENTO_REALIZADO',
]);
/**
 * Effective status exposed to the UI. Signed contracts are split between
 * "to be executed" and "event already happened" from the linked event data.
 */
export const contractLifecycleStatusSchema = z.enum([
  'RASCUNHO',
  'AGUARDANDO_APROVACAO',
  'APROVADO_AGUARDANDO_ASSINATURA',
  'ASSINADO_A_EXECUTAR',
  'CONCLUIDO_EVENTO_REALIZADO',
  'CANCELADO',
]);
export const contractVersionStatusSchema = z.enum(['DRAFT', 'FINALIZED']);
export const contractVersionModeSchema = z.enum(['CLONE_CURRENT', 'FROM_TEMPLATE']);

export const contractUserRefSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
});

export const contractSnapshotAddressSchema = z.object({
  zipCode: z.string().nullable(),
  street: z.string().nullable(),
  number: z.string().nullable(),
  complement: z.string().nullable(),
  neighborhood: z.string().nullable(),
  cityName: z.string().nullable(),
  stateUf: z.string().nullable(),
});

export const contractSnapshotLegalRepresentativeSchema = z.object({
  name: z.string().nullable(),
  cpf: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  role: z.string().nullable(),
});

export const contractSnapshotClientSchema = z.object({
  id: z.uuid(),
  isPf: z.boolean(),
  isPj: z.boolean(),
  name: z.string().nullable(),
  tradeName: z.string().nullable(),
  legalName: z.string().nullable(),
  cpf: z.string().nullable(),
  cnpj: z.string().nullable(),
  email: z.string().nullable(),
  phones: z.array(z.string()),
  address: contractSnapshotAddressSchema.nullable(),
  legalRepresentative: contractSnapshotLegalRepresentativeSchema.nullable(),
});

export const contractSnapshotEventSchema = z.object({
  name: z.string().min(1),
  expectedAt: z.iso.datetime().nullable(),
  durationMinutes: z.number().int().nullable(),
  eventLineNames: z.array(z.string()),
  eventTypeName: z.string().nullable(),
});

export const contractSnapshotVenueSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  address: contractSnapshotAddressSchema,
  googleMapsUrl: z.string().nullable(),
});

export const contractSnapshotApprovedBudgetSchema = z.object({
  id: z.uuid(),
  versionNumber: z.number().int().positive(),
  amountCents: z.number().int().nonnegative(),
  approvedAt: z.iso.datetime().nullable(),
});

export const contractSnapshotProducerSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
});

export const contractSnapshotDataSchema = z.object({
  contractNumber: z.string().min(1),
  versionNumber: z.number().int().positive(),
  generatedAt: z.iso.datetime(),
  partyType: z.enum(['PF', 'PJ']),
  client: contractSnapshotClientSchema,
  event: contractSnapshotEventSchema,
  venue: contractSnapshotVenueSchema.nullable(),
  approvedBudget: contractSnapshotApprovedBudgetSchema.nullable(),
  producer: contractSnapshotProducerSchema,
  agency: contractReferenceSchema.nullable(),
});

export const contractVersionSummarySchema = z.object({
  id: z.uuid(),
  contractId: z.uuid(),
  versionNumber: z.number().int().positive(),
  status: contractVersionStatusSchema,
  isCurrent: z.boolean(),
  sourceTemplateId: z.uuid().nullable(),
  sourceTemplateName: z.string().nullable(),
  sourceVersionId: z.uuid().nullable(),
  sourceVersionNumber: z.number().int().positive().nullable(),
  totalValueCents: z.number().int().nonnegative(),
  appendTechnicalAnnex: z.boolean(),
  versionNotes: z.string().nullable(),
  photoCount: z.number().int().nonnegative(),
  createdBy: contractUserRefSchema.nullable(),
  updatedBy: contractUserRefSchema.nullable(),
  finalizedBy: contractUserRefSchema.nullable(),
  finalizedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  canEdit: z.boolean(),
  canFinalize: z.boolean(),
});

export const contractPhotoSchema = z.object({
  id: z.uuid(),
  versionId: z.uuid(),
  assetId: z.uuid(),
  caption: z.string().nullable(),
  sortOrder: z.number().int().nonnegative(),
  originalFilename: z.string().min(1),
  mimeType: z.string().min(1),
  widthPx: z.number().int().positive().nullable(),
  heightPx: z.number().int().positive().nullable(),
  createdAt: z.iso.datetime(),
});

export const contractVersionSchema = contractVersionSummarySchema.extend({
  bodyHtml: z.string(),
  headerHtml: z.string(),
  footerHtml: z.string(),
  pageSettings: contractPageSettingsSchema,
  technicalSpecs: z.string(),
  snapshotData: contractSnapshotDataSchema,
  photos: z.array(contractPhotoSchema),
});

export const contractLeadSummarySchema = z.object({
  id: z.uuid(),
  leadNumber: z.number().int().positive(),
  leadCode: z.string().min(1),
  eventName: z.string().min(1),
  partyType: z.enum(['PF', 'PJ']).nullable(),
  clientName: z.string().nullable(),
  owner: contractUserRefSchema,
  expectedEventAt: z.iso.datetime().nullable(),
  venueName: z.string().nullable(),
  eventLineIds: z.array(z.uuid()),
  eventTypeId: z.uuid().nullable(),
});

export const contractListItemSchema = z.object({
  id: z.uuid(),
  contractNumber: z.string().min(1),
  title: z.string().min(1),
  status: contractStatusSchema,
  lifecycleStatus: contractLifecycleStatusSchema,
  partyType: z.enum(['PF', 'PJ']),
  leadId: z.uuid(),
  leadNumber: z.number().int().positive(),
  leadCode: z.string().min(1),
  eventName: z.string().min(1),
  clientName: z.string().nullable(),
  owner: contractUserRefSchema,
  valueCents: z.number().int().nonnegative(),
  currentVersionId: z.uuid().nullable(),
  currentVersionNumber: z.number().int().positive().nullable(),
  latestVersionId: z.uuid().nullable(),
  latestVersionNumber: z.number().int().positive().nullable(),
  hasOpenDraft: z.boolean(),
  totalVersions: z.number().int().nonnegative(),
  updatedAt: z.iso.datetime(),
});

export const contractDetailSchema = z.object({
  id: z.uuid(),
  contractNumber: z.string().min(1),
  leadId: z.uuid(),
  partyType: z.enum(['PF', 'PJ']),
  status: contractStatusSchema,
  lifecycleStatus: contractLifecycleStatusSchema,
  title: z.string().min(1),
  currentVersionId: z.uuid().nullable(),
  signedVersionId: z.uuid().nullable(),
  signedAt: z.iso.datetime().nullable(),
  approvedForSignatureAt: z.iso.datetime().nullable(),
  approvedForSignatureBy: contractUserRefSchema.nullable(),
  signedBy: contractUserRefSchema.nullable(),
  hasSignedPdf: z.boolean(),
  signedPdfOriginalFilename: z.string().nullable(),
  signedPdfSizeBytes: z.number().int().nonnegative().nullable(),
  canceledAt: z.iso.datetime().nullable(),
  createdBy: contractUserRefSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  canManage: z.boolean(),
  canSign: z.boolean(),
  canSubmitForApproval: z.boolean(),
  canApproveForSignature: z.boolean(),
  canUploadSignedPdf: z.boolean(),
  canCancel: z.boolean(),
  canCreateVersion: z.boolean(),
  lead: contractLeadSummarySchema,
  versions: z.array(contractVersionSummarySchema),
  selectedVersion: contractVersionSchema,
});

export const contractListQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
  status: z
    .union([contractStatusFilterSchema, z.literal('ALL')])
    .optional()
    .transform((value) => (value === 'ALL' ? undefined : value)),
  personType: z.enum(['PF', 'PJ']).optional(),
  producerId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const contractListResponseSchema = z.object({
  contracts: z.array(contractListItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export const contractPendingLeadQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
  ownerUserId: z.uuid().optional(),
});

export const contractPendingLeadReadinessSchema = z.object({
  isReady: z.boolean(),
  missingItems: z.array(z.string()),
});

export const contractPendingLeadSchema = z.object({
  leadId: z.uuid(),
  leadNumber: z.number().int().positive(),
  leadCode: z.string().min(1),
  eventName: z.string().min(1),
  partyType: contractPartyTypeSchema.nullable(),
  clientDisplayName: z.string().min(1),
  ownerName: z.string().nullable(),
  wonAt: z.iso.datetime().nullable(),
  expectedEventAt: z.iso.datetime().nullable(),
  approvedValueCents: z.number().int().nonnegative(),
  eventTypeId: z.uuid().nullable(),
  eventTypeName: z.string().nullable(),
  eventLines: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().min(1),
    }),
  ),
  contractReadiness: contractPendingLeadReadinessSchema,
});

export const contractPendingLeadsResponseSchema = z.object({
  leads: z.array(contractPendingLeadSchema),
});

export const contractCreateRequestSchema = z.object({
  leadId: z.uuid(),
  templateId: z.uuid(),
});

export const contractVersionCreateRequestSchema = z
  .object({
    mode: contractVersionModeSchema,
    templateId: z.uuid().optional(),
    versionNotes: nullableText(2_000).default(null),
  })
  .superRefine((value, context) => {
    if (value.mode === 'FROM_TEMPLATE' && !value.templateId) {
      context.addIssue({
        code: 'custom',
        path: ['templateId'],
        message: 'Escolha o modelo de contrato.',
      });
    }
  });

export const contractVersionUpdateRequestSchema = z
  .object({
    bodyHtml: z.string().max(500_000).optional(),
    headerHtml: z.string().max(100_000).optional(),
    footerHtml: z.string().max(100_000).optional(),
    pageSettings: contractPageSettingsSchema.partial().optional(),
    technicalSpecs: z.string().max(20_000).optional(),
    appendTechnicalAnnex: z.boolean().optional(),
    versionNotes: nullableText(2_000).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const contractPhotoUpdateRequestSchema = z
  .object({
    caption: nullableText(500).optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe a legenda ou a nova ordem da foto.',
  });

export const contractVersionQuerySchema = z.object({
  versionId: z.uuid().optional(),
});

export const contractPdfQuerySchema = z.object({
  download: z
    .enum(['0', '1', 'true', 'false'])
    .transform((value) => value === '1' || value === 'true')
    .optional(),
});

export const contractDetailResponseSchema = z.object({
  contract: contractDetailSchema,
});

export type ContractStatus = z.infer<typeof contractStatusSchema>;
export type ContractStatusFilter = z.infer<typeof contractStatusFilterSchema>;
export type ContractLifecycleStatus = z.infer<
  typeof contractLifecycleStatusSchema
>;
export type ContractVersionStatus = z.infer<typeof contractVersionStatusSchema>;
export type ContractVersionMode = z.infer<typeof contractVersionModeSchema>;
export type ContractSnapshotData = z.infer<typeof contractSnapshotDataSchema>;
export type ContractVersionSummary = z.infer<typeof contractVersionSummarySchema>;
export type ContractVersion = z.infer<typeof contractVersionSchema>;
export type ContractPhoto = z.infer<typeof contractPhotoSchema>;
export type ContractLeadSummary = z.infer<typeof contractLeadSummarySchema>;
export type ContractListItem = z.infer<typeof contractListItemSchema>;
export type ContractDetail = z.infer<typeof contractDetailSchema>;
export type ContractListQuery = z.infer<typeof contractListQuerySchema>;
export type ContractListResponse = z.infer<typeof contractListResponseSchema>;
export type ContractPendingLeadQuery = z.infer<
  typeof contractPendingLeadQuerySchema
>;
export type ContractPendingLead = z.infer<typeof contractPendingLeadSchema>;
export type ContractPendingLeadsResponse = z.infer<
  typeof contractPendingLeadsResponseSchema
>;
export type ContractCreateRequest = z.infer<typeof contractCreateRequestSchema>;
export type ContractVersionCreateRequest = z.infer<
  typeof contractVersionCreateRequestSchema
>;
export type ContractVersionUpdateRequest = z.infer<
  typeof contractVersionUpdateRequestSchema
>;
export type ContractPhotoUpdateRequest = z.infer<
  typeof contractPhotoUpdateRequestSchema
>;

export type ContractVisibility = z.infer<typeof contractVisibilitySchema>;
export type ContractPartyType = z.infer<typeof contractPartyTypeSchema>;
export type ContractAssetKind = z.infer<typeof contractAssetKindSchema>;
export type ContractBackgroundFit = z.infer<typeof contractBackgroundFitSchema>;
export type ContractPageSettings = z.infer<typeof contractPageSettingsSchema>;
export type ContractAsset = z.infer<typeof contractAssetSchema>;
export type ContractOwner = z.infer<typeof contractOwnerSchema>;
export type ContractReference = z.infer<typeof contractReferenceSchema>;
export type ContractTemplateListItem = z.infer<typeof contractTemplateListItemSchema>;
export type ContractTemplate = z.infer<typeof contractTemplateSchema>;
export type ContractTemplatesQuery = z.infer<typeof contractTemplatesQuerySchema>;
export type ContractTemplateCreateRequest = z.infer<
  typeof contractTemplateCreateRequestSchema
>;
export type ContractTemplateUpdateRequest = z.infer<
  typeof contractTemplateUpdateRequestSchema
>;
export type ContractTemplateDuplicateRequest = z.infer<
  typeof contractTemplateDuplicateRequestSchema
>;
export type ContractVariable = z.infer<typeof contractVariableSchema>;
export type ContractTemplateMetaResponse = z.infer<
  typeof contractTemplateMetaResponseSchema
>;
