import { z } from 'zod';
import { successResponseSchema } from './common.js';

export const permissionSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  module: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
});

export const roleSchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
  isSystem: z.boolean(),
  permissions: z.array(permissionSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const rolesResponseSchema = z.object({
  roles: z.array(roleSchema),
});

export const roleResponseSchema = z.object({
  role: roleSchema,
});

export const roleSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Use apenas letras minúsculas, números e hífens.',
  )
  .min(2)
  .max(60);

export const roleCreateRequestSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do perfil.').max(120),
  slug: roleSlugSchema,
  description: z.string().trim().max(500).optional(),
  permissionIds: z
    .array(z.uuid())
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

export const roleUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome do perfil.').max(120).optional(),
    description: z.string().trim().max(500).optional(),
    permissionIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.description !== undefined ||
      value.permissionIds !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  );

export const permissionSchemaResponse = permissionSchema;
export const permissionGroupsResponseSchema = z.object({
  groups: z.array(
    z.object({
      module: z.string().min(1),
      permissions: z.array(permissionSchema),
    }),
  ),
});

export const deleteRoleResponseSchema = successResponseSchema;

export type Permission = z.infer<typeof permissionSchema>;
export type Role = z.infer<typeof roleSchema>;
export type RolesResponse = z.infer<typeof rolesResponseSchema>;
export type RoleResponse = z.infer<typeof roleResponseSchema>;
export type RoleCreateRequest = z.infer<typeof roleCreateRequestSchema>;
export type RoleUpdateRequest = z.infer<typeof roleUpdateRequestSchema>;
export type PermissionGroupsResponse = z.infer<typeof permissionGroupsResponseSchema>;
