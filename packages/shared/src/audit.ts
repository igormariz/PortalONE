import { z } from 'zod';
import { paginationQuerySchema } from './common.js';

export const auditActorSchema = z.object({
  id: z.uuid(),
  personId: z.uuid(),
  name: z.string().min(1),
  email: z.string().min(1),
});

export const auditLogSchema = z.object({
  id: z.uuid(),
  action: z.string().min(1),
  resource: z.string().min(1),
  resourceId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()).nullable(),
  ipAddress: z.string().nullable(),
  createdAt: z.iso.datetime(),
  actor: auditActorSchema.nullable(),
});

export const auditLogsQuerySchema = paginationQuerySchema;

export const auditLogsResponseSchema = z.object({
  items: z.array(auditLogSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});

export type AuditLog = z.infer<typeof auditLogSchema>;
export type AuditLogsResponse = z.infer<typeof auditLogsResponseSchema>;
