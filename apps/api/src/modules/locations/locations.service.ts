import type { CityItem, StateItem } from '@portalone/shared';
import { and, asc, eq, ilike } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { cities, states } from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';

export async function listStates(): Promise<StateItem[]> {
  const rows = await db
    .select({ id: states.id, uf: states.uf, name: states.name })
    .from(states)
    .orderBy(asc(states.name));

  return rows;
}

export async function listCities(
  stateId: number,
  query?: string,
): Promise<CityItem[]> {
  const conditions = [eq(cities.stateId, stateId)];

  if (query) {
    conditions.push(ilike(cities.name, `%${query}%`));
  }

  return db
    .select({
      id: cities.id,
      stateId: cities.stateId,
      name: cities.name,
    })
    .from(cities)
    .where(and(...conditions))
    .orderBy(asc(cities.name));
}

/**
 * Ensures a city belongs to the informed state. Callers must pass the final
 * state/city pair (after merging PATCH payloads with the stored record).
 */
export async function validateCityStatePair(
  stateId: number | null | undefined,
  cityId: number | null | undefined,
  required = false,
): Promise<void> {
  const normalizedStateId = stateId ?? null;
  const normalizedCityId = cityId ?? null;

  if (required && (normalizedStateId === null || normalizedCityId === null)) {
    throw new HttpError(400, 'LOCATION_REQUIRED', 'Informe estado e cidade.');
  }

  if (normalizedStateId === null && normalizedCityId === null) {
    return;
  }

  if (normalizedStateId === null || normalizedCityId === null) {
    throw new HttpError(
      400,
      'INVALID_LOCATION',
      'Estado e cidade devem ser informados juntos.',
    );
  }

  const [city] = await db
    .select({ stateId: cities.stateId })
    .from(cities)
    .where(eq(cities.id, normalizedCityId))
    .limit(1);

  if (!city || city.stateId !== normalizedStateId) {
    throw new HttpError(
      400,
      'INVALID_CITY_STATE',
      'A cidade informada não pertence ao estado selecionado.',
    );
  }
}
