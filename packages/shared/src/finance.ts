import { z } from 'zod';

export const nfeInvoiceStatusSchema = z.enum([
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
]);

export const nfeAutoCheckStatusSchema = z.enum([
  'MATCHED',
  'DIVERGENT',
  'UNREADABLE',
]);

export const nfeCheckResultSchema = z.object({
  passed: z.boolean(),
  expected: z.string().nullable(),
  found: z.string().nullable(),
  message: z.string().min(1),
});

export const nfeChecksSchema = z.object({
  issuerName: nfeCheckResultSchema,
  issuerCnpj: nfeCheckResultSchema,
  takerCnpj: nfeCheckResultSchema,
  totalValue: nfeCheckResultSchema,
});

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD.');

export const myEventInvoiceEventSchema = z.object({
  eventId: z.uuid(),
  eventCode: z.string().min(1),
  eventDate: isoDateSchema,
  eventName: z.string().min(1),
  eventEarnedCents: z.number().int().nonnegative(),
});

export const myEventInvoiceSchema = z.object({
  id: z.uuid(),
  referenceYear: z.number().int().min(2020).max(2100),
  referenceMonth: z.number().int().min(1).max(12).nullable(),
  status: nfeInvoiceStatusSchema,
  autoCheckStatus: nfeAutoCheckStatusSchema,
  expectedTotalCents: z.number().int().nonnegative(),
  extractedTotalCents: z.number().int().nonnegative().nullable(),
  extractedIssuerName: z.string().nullable(),
  extractedIssuerCnpj: z.string().nullable(),
  extractedTakerCnpj: z.string().nullable(),
  fileName: z.string().min(1),
  fileSizeBytes: z.number().int().nonnegative(),
  fileSha256: z.string().min(1),
  hasFile: z.boolean(),
  canResubmit: z.boolean(),
  checks: nfeChecksSchema,
  events: z.array(myEventInvoiceEventSchema),
  submittedAt: z.iso.datetime(),
  reviewedAt: z.iso.datetime().nullable(),
  reviewNotes: z.string(),
});

export const myEventInvoiceSummarySchema = z.object({
  invoiceId: z.uuid(),
  status: nfeInvoiceStatusSchema,
  autoCheckStatus: nfeAutoCheckStatusSchema,
  fileName: z.string().min(1),
  hasFile: z.boolean(),
  canResubmit: z.boolean(),
  submittedAt: z.iso.datetime(),
  reviewNotes: z.string(),
  checks: nfeChecksSchema,
});

export const myEventInvoiceCreateRequestSchema = z.object({
  eventIds: z
    .array(z.uuid())
    .min(1, 'Selecione ao menos um evento.')
    .transform((ids) => [...new Set(ids)]),
  referenceYear: z.coerce.number().int().min(2020).max(2100),
  referenceMonth: z.preprocess(
    (value) =>
      value === '' || value === null || value === undefined ? undefined : value,
    z.coerce.number().int().min(1).max(12).optional(),
  ),
});

export const myEventInvoiceResponseSchema = myEventInvoiceSchema.extend({
  success: z.literal(true),
  invoice: myEventInvoiceSchema,
  invoiceId: z.uuid(),
});

export const financeEventInvoiceListQuerySchema = z.object({
  status: z
    .enum(['ALL', 'IN_REVIEW', 'APPROVED', 'REJECTED'])
    .default('ALL'),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  search: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export const financeEventInvoiceItemSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  collaboratorName: z.string().min(1),
  collaboratorCnpj: z.string().nullable(),
  collaborator: z.object({
    id: z.uuid(),
    name: z.string().min(1),
    cnpj: z.string().nullable(),
  }),
  referenceYear: z.number().int().min(2020).max(2100),
  referenceMonth: z.number().int().min(1).max(12).nullable(),
  status: nfeInvoiceStatusSchema,
  autoCheckStatus: nfeAutoCheckStatusSchema,
  expectedTotalCents: z.number().int().nonnegative(),
  extractedTotalCents: z.number().int().nonnegative().nullable(),
  extractedIssuerName: z.string().nullable(),
  extractedIssuerCnpj: z.string().nullable(),
  extractedTakerCnpj: z.string().nullable(),
  fileName: z.string().min(1),
  fileSizeBytes: z.number().int().nonnegative(),
  fileSha256: z.string().min(1),
  hasFile: z.boolean(),
  checks: nfeChecksSchema,
  events: z.array(myEventInvoiceEventSchema),
  submittedAt: z.iso.datetime(),
  reviewedAt: z.iso.datetime().nullable(),
  reviewedByName: z.string().nullable(),
  reviewNotes: z.string(),
});

export const financeEventInvoiceListResponseSchema = z.object({
  items: z.array(financeEventInvoiceItemSchema),
  invoices: z.array(financeEventInvoiceItemSchema),
  total: z.number().int().nonnegative(),
});

export const financeEventInvoiceReviewRequestSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().trim().max(2_000).optional(),
});

export const financeEventInvoiceResponseSchema =
  financeEventInvoiceItemSchema.extend({
    success: z.literal(true),
    invoice: financeEventInvoiceItemSchema,
  });

export type NfeInvoiceStatus = z.infer<typeof nfeInvoiceStatusSchema>;
export type NfeAutoCheckStatus = z.infer<typeof nfeAutoCheckStatusSchema>;
export type NfeCheckResult = z.infer<typeof nfeCheckResultSchema>;
export type NfeChecks = z.infer<typeof nfeChecksSchema>;
export type MyEventInvoiceEvent = z.infer<typeof myEventInvoiceEventSchema>;
export type MyEventInvoice = z.infer<typeof myEventInvoiceSchema>;
export type MyEventInvoiceSummary = z.infer<
  typeof myEventInvoiceSummarySchema
>;
export type MyEventInvoiceCreateRequest = z.infer<
  typeof myEventInvoiceCreateRequestSchema
>;
export type MyEventInvoiceResponse = z.infer<
  typeof myEventInvoiceResponseSchema
>;
export type FinanceEventInvoiceListQuery = z.infer<
  typeof financeEventInvoiceListQuerySchema
>;
export type FinanceEventInvoiceItem = z.infer<
  typeof financeEventInvoiceItemSchema
>;
export type FinanceEventInvoiceListResponse = z.infer<
  typeof financeEventInvoiceListResponseSchema
>;
export type FinanceEventInvoiceReviewRequest = z.infer<
  typeof financeEventInvoiceReviewRequestSchema
>;
export type FinanceEventInvoiceResponse = z.infer<
  typeof financeEventInvoiceResponseSchema
>;
