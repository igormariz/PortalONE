import { z } from 'zod';
import { isValidCnpj, isValidCpf, onlyDigits } from './brazil.js';
import { paginationQuerySchema } from './common.js';
import { personCategorySchema } from './settings.js';

export function getPersonDisplayName(person: {
  isPf: boolean;
  isPj: boolean;
  name: string | null;
  tradeName: string | null;
  legalName: string | null;
}): string {
  const personName = person.name?.trim();
  const organizationName = person.tradeName?.trim() || person.legalName?.trim();

  if (person.isPf && person.isPj) {
    return [organizationName, personName].filter(Boolean).join(' · ') || 'Sem nome';
  }

  if (person.isPf) {
    return personName || 'Sem nome';
  }

  return organizationName || personName || 'Sem nome';
}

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

const nullableEmail = z
  .union([z.string(), z.null()])
  .transform((value) => {
    if (value === null) {
      return null;
    }

    const trimmed = value.trim().toLowerCase();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine((value) => value === null || z.email().safeParse(value).success, {
    message: 'E-mail inválido.',
  });

const nullableCpf = z
  .union([z.string(), z.null()])
  .transform((value) => {
    if (value === null) {
      return null;
    }

    const digits = onlyDigits(value);
    return digits.length > 0 ? digits : null;
  })
  .refine((value) => value === null || isValidCpf(value), {
    message: 'CPF inválido.',
  });

const nullableCnpj = z
  .union([z.string(), z.null()])
  .transform((value) => {
    if (value === null) {
      return null;
    }

    const digits = onlyDigits(value);
    return digits.length > 0 ? digits : null;
  })
  .refine((value) => value === null || isValidCnpj(value), {
    message: 'CNPJ inválido.',
  });

const nullableDate = z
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
      (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())),
    { message: 'Data inválida.' },
  );

export const personPhoneSchema = z.object({
  number: z.string().trim().min(3, 'Informe o telefone.').max(30),
  label: z.string().trim().max(60).optional(),
});

export const linkedUserSummarySchema = z.object({
  id: z.uuid(),
  email: z.string().min(1),
  isActive: z.boolean(),
});

export const personPixKeySchema = z.object({
  type: z.enum(['cpf', 'cnpj', 'email', 'phone', 'random']).optional(),
  key: z.string().trim().min(1, 'Informe a chave PIX.').max(500),
  label: z.string().trim().max(60).optional(),
});

export const personExtraContactSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Informe o nome do contato.').max(160),
  role: z.string().trim().max(120).optional(),
  email: z.string().trim().max(320).optional(),
  phones: z.array(z.string().trim().max(30)).default([]),
});

const categoryIdsSchema = z
  .array(z.uuid())
  .transform((ids) => [...new Set(ids)]);

const personInputShape = {
  name: nullableText(200),
  cpf: nullableCpf,
  birthDate: nullableDate,
  professionRole: nullableText(120),

  tradeName: nullableText(200),
  legalName: nullableText(200),
  cnpj: nullableCnpj,
  stateRegistration: nullableText(60),
  municipalRegistration: nullableText(60),
  isSimplesNacional: z.boolean().nullable(),
  businessActivity: nullableText(200),

  legalRepName: nullableText(160),
  legalRepCpf: nullableCpf,
  legalRepEmail: nullableEmail,
  legalRepPhone: nullableText(30),
  legalRepRole: nullableText(120),

  email: nullableEmail,
  websiteSocial: nullableText(500),

  addressZipCode: nullableText(12),
  addressStreet: nullableText(200),
  addressNumber: nullableText(30),
  addressComplement: nullableText(120),
  addressNeighborhood: nullableText(120),
  addressStateId: z.number().int().positive().nullable(),
  addressCityId: z.number().int().positive().nullable(),

  notes: nullableText(5_000),
};

export const personCreateRequestSchema = z
  .object({
    isPf: z.boolean().default(true),
    isPj: z.boolean().default(false),
    isActive: z.boolean().default(true),
    ...personInputShape,
    phones: z.array(personPhoneSchema).max(20).default([]),
    pixKeys: z.array(personPixKeySchema).max(20).default([]),
    extraContacts: z.array(personExtraContactSchema).max(50).default([]),
    categoryIds: categoryIdsSchema.default([]),
  })
  .superRefine((value, context) => {
    if (!value.isPf && !value.isPj) {
      context.addIssue({
        code: 'custom',
        path: ['isPf'],
        message: 'Selecione ao menos PF ou PJ.',
      });
    }

    if (value.isPf && !value.name) {
      context.addIssue({
        code: 'custom',
        path: ['name'],
        message: 'Nome é obrigatório para pessoa física.',
      });
    }

    if (value.isPj && !value.tradeName && !value.legalName) {
      context.addIssue({
        code: 'custom',
        path: ['tradeName'],
        message: 'Informe o nome fantasia ou a razão social.',
      });
    }

    if ((value.addressStateId ?? null) === null && (value.addressCityId ?? null) !== null) {
      context.addIssue({
        code: 'custom',
        path: ['addressStateId'],
        message: 'Selecione o estado antes da cidade.',
      });
    }

    if ((value.addressStateId ?? null) !== null && (value.addressCityId ?? null) === null) {
      context.addIssue({
        code: 'custom',
        path: ['addressCityId'],
        message: 'Selecione a cidade.',
      });
    }
  });

export const personUpdateRequestSchema = z
  .object({
    isPf: z.boolean().optional(),
    isPj: z.boolean().optional(),
    isActive: z.boolean().optional(),
    name: nullableText(200).optional(),
    cpf: nullableCpf.optional(),
    birthDate: nullableDate.optional(),
    professionRole: nullableText(120).optional(),
    tradeName: nullableText(200).optional(),
    legalName: nullableText(200).optional(),
    cnpj: nullableCnpj.optional(),
    stateRegistration: nullableText(60).optional(),
    municipalRegistration: nullableText(60).optional(),
    isSimplesNacional: z.boolean().nullable().optional(),
    businessActivity: nullableText(200).optional(),
    legalRepName: nullableText(160).optional(),
    legalRepCpf: nullableCpf.optional(),
    legalRepEmail: nullableEmail.optional(),
    legalRepPhone: nullableText(30).optional(),
    legalRepRole: nullableText(120).optional(),
    email: nullableEmail.optional(),
    websiteSocial: nullableText(500).optional(),
    phones: z.array(personPhoneSchema).max(20).optional(),
    pixKeys: z.array(personPixKeySchema).max(20).optional(),
    extraContacts: z.array(personExtraContactSchema).max(50).optional(),
    addressZipCode: nullableText(12).optional(),
    addressStreet: nullableText(200).optional(),
    addressNumber: nullableText(30).optional(),
    addressComplement: nullableText(120).optional(),
    addressNeighborhood: nullableText(120).optional(),
    addressStateId: z.number().int().positive().nullable().optional(),
    addressCityId: z.number().int().positive().nullable().optional(),
    notes: nullableText(5_000).optional(),
    categoryIds: categoryIdsSchema.optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export const personCategoryRefSchema = personCategorySchema;

export const personDocumentLookupSchema = z.object({
  id: z.uuid(),
  displayName: z.string().min(1),
  name: z.string().nullable(),
  legalName: z.string().nullable(),
  tradeName: z.string().nullable(),
  isPf: z.boolean(),
  isPj: z.boolean(),
  cpf: z.string().nullable(),
  cnpj: z.string().nullable(),
  email: z.string().nullable(),
  phones: z.array(personPhoneSchema),
  cityName: z.string().nullable(),
  stateUf: z.string().nullable(),
});

export const personDocumentLookupQuerySchema = z
  .object({
    cpf: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? onlyDigits(value) : undefined))
      .refine((value) => !value || isValidCpf(value), {
        message: 'CPF inválido.',
      }),
    cnpj: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? onlyDigits(value) : undefined))
      .refine((value) => !value || isValidCnpj(value), {
        message: 'CNPJ inválido.',
      }),
  })
  .refine((value) => Boolean(value.cpf || value.cnpj), {
    message: 'Informe o CPF ou o CNPJ para consulta.',
  });

export const personDocumentLookupResponseSchema = z.object({
  person: personDocumentLookupSchema.nullable(),
});

export const personDocumentDuplicateFieldSchema = z.enum(['cpf', 'cnpj']);

export const personDocumentDuplicateErrorSchema = z.object({
  error: z.object({
    code: z.literal('PERSON_DOCUMENT_DUPLICATE'),
    field: personDocumentDuplicateFieldSchema,
    message: z.string().min(1),
    existingPerson: personDocumentLookupSchema,
  }),
});

export const personListSchema = z.object({
  id: z.uuid(),
  isPf: z.boolean(),
  isPj: z.boolean(),
  isActive: z.boolean(),
  name: z.string().nullable(),
  tradeName: z.string().nullable(),
  legalName: z.string().nullable(),
  cpf: z.string().nullable(),
  cnpj: z.string().nullable(),
  email: z.string().nullable(),
  phones: z.array(personPhoneSchema),
  displayName: z.string().min(1),
  categories: z.array(personCategorySchema),
  hasSystemUser: z.boolean(),
  linkedUser: linkedUserSummarySchema.nullable(),
  addressStateId: z.number().int().nullable(),
  addressStateUf: z.string().nullable(),
  addressStateName: z.string().nullable(),
  addressCityId: z.number().int().nullable(),
  addressCityName: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const personSchema = personListSchema.extend({
  birthDate: z.string().nullable(),
  professionRole: z.string().nullable(),
  stateRegistration: z.string().nullable(),
  municipalRegistration: z.string().nullable(),
  isSimplesNacional: z.boolean().nullable(),
  businessActivity: z.string().nullable(),
  legalRepName: z.string().nullable(),
  legalRepCpf: z.string().nullable(),
  legalRepEmail: z.string().nullable(),
  legalRepPhone: z.string().nullable(),
  legalRepRole: z.string().nullable(),
  websiteSocial: z.string().nullable(),
  pixKeys: z.array(personPixKeySchema),
  extraContacts: z.array(personExtraContactSchema),
  addressZipCode: z.string().nullable(),
  addressStreet: z.string().nullable(),
  addressNumber: z.string().nullable(),
  addressComplement: z.string().nullable(),
  addressNeighborhood: z.string().nullable(),
  notes: z.string().nullable(),
  createdBy: z.uuid().nullable(),
});

export const peopleQuerySchema = paginationQuerySchema.extend({
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
  profileFilter: z.enum(['ALL', 'PF', 'PJ']).default('ALL'),
  categorySlug: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((value) => (value ? value : undefined)),
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  withoutUser: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const peopleResponseSchema = z.object({
  items: z.array(personListSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});

export const personResponseSchema = z.object({
  person: personSchema,
});

export type PersonPhone = z.infer<typeof personPhoneSchema>;
export type PersonPixKey = z.infer<typeof personPixKeySchema>;
export type PersonExtraContact = z.infer<typeof personExtraContactSchema>;
export type PersonListItem = z.infer<typeof personListSchema>;
export type LinkedUserSummary = z.infer<typeof linkedUserSummarySchema>;
export type Person = z.infer<typeof personSchema>;
export type PersonDocumentLookup = z.infer<typeof personDocumentLookupSchema>;
export type PersonDocumentDuplicateError = z.infer<
  typeof personDocumentDuplicateErrorSchema
>;
export type PeopleQuery = z.infer<typeof peopleQuerySchema>;
export type PeopleResponse = z.infer<typeof peopleResponseSchema>;
export type PersonCreateRequest = z.infer<typeof personCreateRequestSchema>;
export type PersonUpdateRequest = z.infer<typeof personUpdateRequestSchema>;
