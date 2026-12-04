import { z } from 'zod';

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use letras minúsculas, números e hífens.')
  .min(2)
  .max(60);

export const personCategorySchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  isSystem: z.boolean(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const personCategoriesResponseSchema = z.object({
  categories: z.array(personCategorySchema),
});

export const personCategoryCreateRequestSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
});

export const personCategoryUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.isActive !== undefined ||
      value.sortOrder !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const personCategoryResponseSchema = z.object({
  category: personCategorySchema,
});

export const venueTypeSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const venueTypesResponseSchema = z.object({
  venueTypes: z.array(venueTypeSchema),
});

export const venueTypeCreateRequestSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
});

export const venueTypeUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.isActive !== undefined ||
      value.sortOrder !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const venueTypeResponseSchema = z.object({
  venueType: venueTypeSchema,
});

export type PersonCategory = z.infer<typeof personCategorySchema>;
export type PersonCategoriesResponse = z.infer<typeof personCategoriesResponseSchema>;
export type PersonCategoryCreateRequest = z.infer<typeof personCategoryCreateRequestSchema>;
export type PersonCategoryUpdateRequest = z.infer<typeof personCategoryUpdateRequestSchema>;
export type VenueType = z.infer<typeof venueTypeSchema>;
export type VenueTypesResponse = z.infer<typeof venueTypesResponseSchema>;
export type VenueTypeCreateRequest = z.infer<typeof venueTypeCreateRequestSchema>;
export type VenueTypeUpdateRequest = z.infer<typeof venueTypeUpdateRequestSchema>;
