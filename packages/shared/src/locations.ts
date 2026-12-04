import { z } from 'zod';

export const stateSchema = z.object({
  id: z.number().int().positive(),
  uf: z.string().length(2),
  name: z.string().min(1),
});

export const citySchema = z.object({
  id: z.number().int().positive(),
  stateId: z.number().int().positive(),
  name: z.string().min(1),
});

export const statesResponseSchema = z.object({
  states: z.array(stateSchema),
});

export const citiesQuerySchema = z.object({
  stateId: z.coerce.number().int().positive(),
  q: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export const citiesResponseSchema = z.object({
  cities: z.array(citySchema),
});

export type StateItem = z.infer<typeof stateSchema>;
export type CityItem = z.infer<typeof citySchema>;
export type StatesResponse = z.infer<typeof statesResponseSchema>;
export type CitiesQuery = z.infer<typeof citiesQuerySchema>;
export type CitiesResponse = z.infer<typeof citiesResponseSchema>;
