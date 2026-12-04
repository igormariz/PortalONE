import type { CityItem, StateItem } from '@portalone/shared';
import { listCities, listStates } from '@/lib/resources';

let statesCache: StateItem[] | null = null;
let statesPromise: Promise<StateItem[]> | null = null;
const citiesCache = new Map<number, CityItem[]>();
const citiesPromises = new Map<number, Promise<CityItem[]>>();

export async function getStatesCached(): Promise<StateItem[]> {
  if (statesCache) {
    return statesCache;
  }

  statesPromise ??= listStates()
    .then((states) => {
      statesCache = states;
      return states;
    })
    .finally(() => {
      statesPromise = null;
    });

  return statesPromise;
}

export async function getCitiesCached(stateId: number): Promise<CityItem[]> {
  const cached = citiesCache.get(stateId);

  if (cached) {
    return cached;
  }

  let promise = citiesPromises.get(stateId);

  if (!promise) {
    promise = listCities(stateId)
      .then((cities) => {
        citiesCache.set(stateId, cities);
        return cities;
      })
      .finally(() => {
        citiesPromises.delete(stateId);
      });
    citiesPromises.set(stateId, promise);
  }

  return promise;
}
