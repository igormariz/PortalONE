import { z } from 'zod';

export const TECHNICAL_PROJECT_MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

export const technicalProjectVersionSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  versionNumber: z.number().int().positive(),
  originalFilename: z.string().min(1),
  mimeType: z.literal('application/pdf'),
  sizeBytes: z.number().int().nonnegative(),
  uploadedAt: z.iso.datetime(),
  uploadedByName: z.string().min(1),
});
export type TechnicalProjectVersion = z.infer<
  typeof technicalProjectVersionSchema
>;

export const technicalProjectCurrentVersionSchema = z.object({
  id: z.uuid(),
  versionNumber: z.number().int().positive(),
  originalFilename: z.string().min(1),
  uploadedAt: z.iso.datetime(),
  uploadedByName: z.string().min(1),
});
export type TechnicalProjectCurrentVersion = z.infer<
  typeof technicalProjectCurrentVersionSchema
>;

export const technicalProjectListResponseSchema = z.object({
  currentVersion: technicalProjectVersionSchema.nullable(),
  previousVersions: z.array(technicalProjectVersionSchema),
  totalVersions: z.number().int().nonnegative(),
});
export type TechnicalProjectListResponse = z.infer<
  typeof technicalProjectListResponseSchema
>;

export const technicalProjectUploadResponseSchema = z.object({
  success: z.literal(true),
  version: technicalProjectVersionSchema,
  currentVersion: technicalProjectVersionSchema,
  previousVersions: z.array(technicalProjectVersionSchema),
  totalVersions: z.number().int().positive(),
});
export type TechnicalProjectUploadResponse = z.infer<
  typeof technicalProjectUploadResponseSchema
>;
