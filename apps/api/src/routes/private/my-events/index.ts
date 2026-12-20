import {
  myEventsQuerySchema,
  myEventsResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { getAuthContext } from '../../../auth/rbac.js';
import { parseInput } from '../../../lib/validation.js';
import { getMyEvents } from '../../../modules/my-events/my-events.service.js';

/**
 * Rota pessoal: exige apenas sessão autenticada (herdada de privateRoutes).
 * O usuário é sempre resolvido pelo token, nunca por parâmetro de entrada.
 */
export const myEventsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async (request) => {
    const auth = getAuthContext(request);
    const query = parseInput(myEventsQuerySchema, request.query);
    return myEventsResponseSchema.parse(
      await getMyEvents(auth.user.id, query),
    );
  });
};
