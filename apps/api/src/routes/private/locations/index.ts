import { citiesQuerySchema, citiesResponseSchema, statesResponseSchema } from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { listCities, listStates } from '../../../modules/locations/locations.service.js';
import { parseInput } from '../../../lib/validation.js';

export const locationRoutes: FastifyPluginAsync = async (app) => {
  app.get('/states', async () => {
    return statesResponseSchema.parse({ states: await listStates() });
  });

  app.get('/cities', async (request) => {
    const { stateId, q } = parseInput(citiesQuerySchema, request.query);

    return citiesResponseSchema.parse({
      cities: await listCities(stateId, q),
    });
  });
};
