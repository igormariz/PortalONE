import { z } from 'zod';
import { paginationQuerySchema } from './common.js';
import { venueTypeSchema } from './settings.js';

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

const nullableHttpUrl = z
  .union([z.string(), z.null()])
  .transform((value) => {
    if (value === null) {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (value) =>
      value === null ||
      /^https?:\/\/[^\s]+$/i.test(value),
    { message: 'Informe uma URL http/https válida.' },
  );

export const venueSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  venueTypeId: z.uuid(),
  venueTypeName: z.string().min(1),
  venueTypeSlug: z.string().min(1),
  isActive: z.boolean(),
  isTravel: z.boolean(),
  addressZipCode: z.string().nullable(),
  addressStateId: z.number().int().positive(),
  addressStateUf: z.string().min(1),
  addressStateName: z.string().min(1),
  addressCityId: z.number().int().positive(),
  addressCityName: z.string().min(1),
  addressStreet: z.string().min(1),
  addressNumber: z.string().nullable(),
  addressNeighborhood: z.string().min(1),
  addressComplement: z.string().nullable(),
  googleMapsUrl: z.string().nullable(),
  createdBy: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const venueCreateRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do local.').max(200),
  venueTypeId: z.uuid(),
  isActive: z.boolean().default(true),
  isTravel: z.boolean().default(false),
  addressZipCode: nullableText(12),
  addressStateId: z.number().int().positive(),
  addressCityId: z.number().int().positive(),
  addressStreet: z.string().trim().min(1, 'Informe a rua.').max(200),
  addressNumber: nullableText(30),
  addressNeighborhood: z.string().trim().min(1, 'Informe o bairro.').max(120),
  addressComplement: nullableText(120),
  googleMapsUrl: nullableHttpUrl,
});

export const venueUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome do local.').max(200).optional(),
    venueTypeId: z.uuid().optional(),
    isActive: z.boolean().optional(),
    isTravel: z.boolean().optional(),
    addressZipCode: nullableText(12).optional(),
    addressStateId: z.number().int().positive().optional(),
    addressCityId: z.number().int().positive().optional(),
    addressStreet: z.string().trim().min(1, 'Informe a rua.').max(200).optional(),
    addressNumber: nullableText(30).optional(),
    addressNeighborhood: z
      .string()
      .trim()
      .min(1, 'Informe o bairro.')
      .max(120)
      .optional(),
    addressComplement: nullableText(120).optional(),
    googleMapsUrl: nullableHttpUrl.optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const venuesQuerySchema = paginationQuerySchema.extend({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
  venueTypeId: z.uuid().optional(),
  stateId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  isTravel: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const venuesResponseSchema = z.object({
  items: z.array(venueSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});

export const venueResponseSchema = z.object({
  venue: venueSchema,
});

export const venueTypeRefSchema = venueTypeSchema;

export type Venue = z.infer<typeof venueSchema>;
export type VenueCreateRequest = z.infer<typeof venueCreateRequestSchema>;
export type VenueUpdateRequest = z.infer<typeof venueUpdateRequestSchema>;
export type VenuesQuery = z.infer<typeof venuesQuerySchema>;
export type VenuesResponse = z.infer<typeof venuesResponseSchema>;
