import { z } from 'zod';
import { personDocumentLookupSchema } from './people.js';

/**
 * Successful health check response.
 * Also used by the web app to validate the API payload at runtime.
 */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  database: z.literal('connected'),
  timestamp: z.iso.datetime(),
});

/**
 * Health check response used when the API is reachable but PostgreSQL is not.
 */
export const healthErrorResponseSchema = z.object({
  status: z.literal('error'),
  database: z.literal('disconnected'),
  timestamp: z.iso.datetime(),
});

export const healthStatusSchema = z.discriminatedUnion('status', [
  healthResponseSchema,
  healthErrorResponseSchema,
]);

/** Standard error envelope returned by the API. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    field: z.string().optional(),
    existingPerson: personDocumentLookupSchema.optional(),
  }),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type HealthErrorResponse = z.infer<typeof healthErrorResponseSchema>;
export type HealthStatus = z.infer<typeof healthStatusSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
