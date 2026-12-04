/** Extracts a PostgreSQL SQLSTATE code from Drizzle/pg wrapped errors. */
export function getPostgresErrorCode(error: unknown): string | undefined {
  let current: unknown = error;

  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current !== 'object' || current === null) {
      return undefined;
    }

    if ('code' in current && typeof current.code === 'string') {
      return current.code;
    }

    if (!('cause' in current)) {
      return undefined;
    }

    current = current.cause;
  }

  return undefined;
}
