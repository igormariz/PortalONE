import { z } from 'zod';

export const contractVisibilitySchema = z.enum(['PUBLIC', 'PRIVATE']);
export const contractPartyTypeSchema = z.enum(['PF', 'PJ', 'BOTH']);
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
  partyType: contractPartyTypeSchema.optional(),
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
  partyType: contractPartyTypeSchema.default('BOTH'),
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
