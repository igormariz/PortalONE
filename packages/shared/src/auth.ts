import { z } from 'zod';
import { passwordSchema, successResponseSchema } from './common.js';

export const RECORDS_DELETE_PERMISSION = 'records:delete' as const;

export const RECORDS_DELETE_PERMISSION_META = {
  code: RECORDS_DELETE_PERMISSION,
  module: 'security',
  name: 'Excluir registros do sistema',
  description:
    'Exibe o botão de exclusão e permite apagar permanentemente registros criados por usuários em todos os módulos. Pode ser desabilitada a qualquer momento para evitar exclusões acidentais.',
} as const;

export const roleSummarySchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
});

export const authUserSchema = z.object({
  id: z.uuid(),
  personId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
  isActive: z.boolean(),
  lastLoginAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

export const authProfileSchema = z.object({
  user: authUserSchema,
  roles: z.array(roleSummarySchema),
  permissions: z.array(z.string()),
});

export const authSessionSchema = authProfileSchema.extend({
  accessToken: z.string().min(1),
});

export const loginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1, 'Informe a senha.').max(200),
});

export const refreshSessionResponseSchema = authSessionSchema;

export const logoutResponseSchema = successResponseSchema;

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual.').max(200),
  newPassword: passwordSchema,
});

export type RoleSummary = z.infer<typeof roleSummarySchema>;
export type AuthUser = z.infer<typeof authUserSchema>;
export type AuthProfile = z.infer<typeof authProfileSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
