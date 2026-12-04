import { z } from 'zod';
import { roleSummarySchema } from './auth.js';
import { emailSchema, passwordSchema } from './common.js';

export const adminUserSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  isActive: z.boolean(),
  lastLoginAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  roles: z.array(roleSummarySchema),
});

export const userListResponseSchema = z.object({
  users: z.array(adminUserSchema),
});

export const userResponseSchema = z.object({
  user: adminUserSchema,
});

export const userCreateRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome.').max(120),
  email: emailSchema,
  password: passwordSchema,
  roleIds: z
    .array(z.uuid())
    .default([])
    .transform((ids) => [...new Set(ids)]),
  isActive: z.boolean().default(true),
});

export const userUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
    roleIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.email !== undefined ||
      value.password !== undefined ||
      value.roleIds !== undefined ||
      value.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export type AdminUser = z.infer<typeof adminUserSchema>;
export type UserListResponse = z.infer<typeof userListResponseSchema>;
export type UserResponse = z.infer<typeof userResponseSchema>;
export type UserCreateRequest = z.infer<typeof userCreateRequestSchema>;
export type UserUpdateRequest = z.infer<typeof userUpdateRequestSchema>;
