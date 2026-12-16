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
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  isActive: z.boolean().optional(),
});

export const personCategoryUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) => value.name !== undefined || value.isActive !== undefined,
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
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  isActive: z.boolean().optional(),
});

export const venueTypeUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) => value.name !== undefined || value.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const venueTypeResponseSchema = z.object({
  venueType: venueTypeSchema,
});

export const generalSettingsSchema = z.object({
  coordinatorAllowCustomDatetime: z.boolean(),
});

export const generalSettingsUpdateRequestSchema = generalSettingsSchema;

export const JOB_FUNCTION_FAMILIES = [
  'AUXILIAR',
  'COORDENADOR',
  'PRODUTOR',
  'FREELANCER',
] as const;

export const jobFunctionFamilySchema = z.enum(JOB_FUNCTION_FAMILIES);

export type JobFunctionFamily = z.infer<typeof jobFunctionFamilySchema>;

export const JOB_FUNCTION_FAMILY_LABELS: Record<JobFunctionFamily, string> = {
  AUXILIAR: 'Auxiliar',
  COORDENADOR: 'Coordenador',
  PRODUTOR: 'Produtor',
  FREELANCER: 'Freelancer',
};

export function formatJobFunctionLabel(
  family: JobFunctionFamily,
  level: number,
): string {
  return `${JOB_FUNCTION_FAMILY_LABELS[family]} · Nível ${level}`;
}

export function formatJobFunctionShortLabel(
  family: JobFunctionFamily,
  level: number,
): string {
  return `${JOB_FUNCTION_FAMILY_LABELS[family]} ${level}`;
}

export const userJobFunctionSchema = z.object({
  id: z.uuid(),
  family: jobFunctionFamilySchema,
  level: z.number().int().min(1),
  label: z.string().min(1),
  fixedFeeCents: z.number().int().nonnegative(),
  travelExtraCents: z.number().int().nonnegative(),
  fixedDatesPerMonth: z.number().int().nonnegative(),
  mission: z.string(),
  technicalRequirements: z.string(),
  mainResponsibilities: z.string(),
  behavioralCompetencies: z.string(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const userJobFunctionsResponseSchema = z.object({
  jobFunctions: z.array(userJobFunctionSchema),
});

export const userJobFunctionResponseSchema = z.object({
  jobFunction: userJobFunctionSchema,
});

export const userJobFunctionsQuerySchema = z.object({
  activeOnly: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  family: jobFunctionFamilySchema.optional(),
});

const jobFunctionText = (max: number) =>
  z
    .union([z.string(), z.null()])
    .transform((value) => {
      if (value === null) return '';
      return value.trim();
    })
    .refine((value) => value.length <= max, {
      message: `Use no máximo ${max} caracteres.`,
    });

export const userJobFunctionCreateRequestSchema = z.object({
  family: jobFunctionFamilySchema,
  level: z.number().int().min(1, 'Informe um nível maior ou igual a 1.'),
  fixedFeeCents: z
    .number()
    .int()
    .min(0, 'O cachê fixo não pode ser negativo.')
    .default(0),
  travelExtraCents: z
    .number()
    .int()
    .min(0, 'O adicional de viagem não pode ser negativo.')
    .default(0),
  fixedDatesPerMonth: z
    .number()
    .int()
    .min(0, 'As datas fixas por mês não podem ser negativas.')
    .default(0),
  mission: jobFunctionText(5_000).default(''),
  technicalRequirements: jobFunctionText(5_000).default(''),
  mainResponsibilities: jobFunctionText(5_000).default(''),
  behavioralCompetencies: jobFunctionText(5_000).default(''),
  isActive: z.boolean().default(true),
});

export const userJobFunctionUpdateRequestSchema = z
  .object({
    family: jobFunctionFamilySchema.optional(),
    level: z.number().int().min(1, 'Informe um nível maior ou igual a 1.').optional(),
    fixedFeeCents: z
      .number()
      .int()
      .min(0, 'O cachê fixo não pode ser negativo.')
      .optional(),
    travelExtraCents: z
      .number()
      .int()
      .min(0, 'O adicional de viagem não pode ser negativo.')
      .optional(),
    fixedDatesPerMonth: z
      .number()
      .int()
      .min(0, 'As datas fixas por mês não podem ser negativas.')
      .optional(),
    mission: jobFunctionText(5_000).optional(),
    technicalRequirements: jobFunctionText(5_000).optional(),
    mainResponsibilities: jobFunctionText(5_000).optional(),
    behavioralCompetencies: jobFunctionText(5_000).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'Informe ao menos um campo para atualizar.',
  });

export type PersonCategory = z.infer<typeof personCategorySchema>;
export type PersonCategoriesResponse = z.infer<typeof personCategoriesResponseSchema>;
export type PersonCategoryCreateRequest = z.infer<typeof personCategoryCreateRequestSchema>;
export type PersonCategoryUpdateRequest = z.infer<typeof personCategoryUpdateRequestSchema>;
export type VenueType = z.infer<typeof venueTypeSchema>;
export type VenueTypesResponse = z.infer<typeof venueTypesResponseSchema>;
export type VenueTypeCreateRequest = z.infer<typeof venueTypeCreateRequestSchema>;
export type VenueTypeUpdateRequest = z.infer<typeof venueTypeUpdateRequestSchema>;
export type GeneralSettings = z.infer<typeof generalSettingsSchema>;
export type GeneralSettingsUpdateRequest = z.infer<
  typeof generalSettingsUpdateRequestSchema
>;
export type UserJobFunction = z.infer<typeof userJobFunctionSchema>;
export type UserJobFunctionsResponse = z.infer<typeof userJobFunctionsResponseSchema>;
export type UserJobFunctionResponse = z.infer<typeof userJobFunctionResponseSchema>;
export type UserJobFunctionsQuery = z.infer<typeof userJobFunctionsQuerySchema>;
export type UserJobFunctionCreateRequest = z.infer<
  typeof userJobFunctionCreateRequestSchema
>;
export type UserJobFunctionUpdateRequest = z.infer<
  typeof userJobFunctionUpdateRequestSchema
>;
