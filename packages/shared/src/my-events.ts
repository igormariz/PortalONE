import { z } from 'zod';

const CURRENT_YEAR_MIN = 2020;
const CURRENT_YEAR_MAX = 2100;

export const myEventsQuerySchema = z
  .object({
    year: z.coerce
      .number()
      .int()
      .min(CURRENT_YEAR_MIN)
      .max(CURRENT_YEAR_MAX)
      .optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
  })
  .strict();

export const myEventsFiltersSchema = z.object({
  year: z.number().int().min(CURRENT_YEAR_MIN).max(CURRENT_YEAR_MAX),
  month: z.number().int().min(1).max(12).nullable(),
});

export const myEventRowSchema = z.object({
  eventId: z.string().min(1),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato YYYY-MM-DD.'),
  eventName: z.string().min(1),
  totalEarnedCents: z.number().int().nonnegative(),
});

export const myEventsSummarySchema = z.object({
  eventsCount: z.number().int().nonnegative(),
  totalEarnedCents: z.number().int().nonnegative(),
});

export const myEventsResponseSchema = z.object({
  filters: myEventsFiltersSchema,
  availableYears: z.array(
    z.number().int().min(CURRENT_YEAR_MIN).max(CURRENT_YEAR_MAX),
  ),
  items: z.array(myEventRowSchema),
  summary: myEventsSummarySchema,
});

export type MyEventsQuery = z.infer<typeof myEventsQuerySchema>;
export type MyEventRow = z.infer<typeof myEventRowSchema>;
export type MyEventsSummary = z.infer<typeof myEventsSummarySchema>;
export type MyEventsResponse = z.infer<typeof myEventsResponseSchema>;
