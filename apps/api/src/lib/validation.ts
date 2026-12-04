import type { z } from 'zod';
import { HttpError } from './http-error.js';

export function parseInput<TSchema extends z.ZodType>(
  schema: TSchema,
  value: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(value);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.join('.');
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join('; ');

    throw new HttpError(400, 'VALIDATION_ERROR', details || 'Dados inválidos.');
  }

  return result.data;
}
