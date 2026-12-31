import { z } from 'zod';
import { roleSummarySchema } from './auth.js';
import { emailSchema, passwordSchema } from './common.js';
import { personPhoneSchema } from './people.js';
import { userJobFunctionSchema } from './settings.js';
import { companyUnitTypeSchema } from './warehouse.js';

export const userPersonSummarySchema = z.object({
  id: z.uuid(),
  displayName: z.string().min(1),
  name: z.string().nullable(),
  isPf: z.boolean(),
  isPj: z.boolean(),
  cpf: z.string().nullable(),
  cnpj: z.string().nullable(),
  email: z.string().nullable(),
  phones: z.array(personPhoneSchema),
});

export const adminUserCompanyUnitSummarySchema = z.object({
  unitId: z.uuid(),
  name: z.string().min(1),
  unitType: companyUnitTypeSchema,
  canAccessWarehouse: z.boolean(),
});

export const adminUserSchema = z.object({
  id: z.uuid(),
  personId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  isActive: z.boolean(),
  lastLoginAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  person: userPersonSummarySchema,
  roles: z.array(roleSummarySchema),
  jobFunctions: z.array(userJobFunctionSchema),
  companyUnits: z.array(adminUserCompanyUnitSummarySchema),
});

export const userListResponseSchema = z.object({
  users: z.array(adminUserSchema),
});

export const userResponseSchema = z.object({
  user: adminUserSchema,
});

export const userCreateRequestSchema = z.object({
  personId: z.uuid(),
  email: emailSchema,
  password: passwordSchema,
  roleIds: z
    .array(z.uuid())
    .default([])
    .transform((ids) => [...new Set(ids)]),
  jobFunctionIds: z
    .array(z.uuid())
    .default([])
    .transform((ids) => [...new Set(ids)]),
  isActive: z.boolean().default(true),
});

export const userUpdateRequestSchema = z
  .object({
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
    roleIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .optional(),
    jobFunctionIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.email !== undefined ||
      value.password !== undefined ||
      value.roleIds !== undefined ||
      value.jobFunctionIds !== undefined ||
      value.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export type UserPersonSummary = z.infer<typeof userPersonSummarySchema>;
export type AdminUser = z.infer<typeof adminUserSchema>;
export type UserListResponse = z.infer<typeof userListResponseSchema>;
export type UserResponse = z.infer<typeof userResponseSchema>;
export type UserCreateRequest = z.infer<typeof userCreateRequestSchema>;
export type UserUpdateRequest = z.infer<typeof userUpdateRequestSchema>;
