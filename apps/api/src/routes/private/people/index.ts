import {
  idParamSchema,
  peopleQuerySchema,
  peopleResponseSchema,
  personCreateRequestSchema,
  personResponseSchema,
  personUpdateRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import { getAuthContext, requirePermission } from '../../../auth/rbac.js';
import {
  createPerson,
  getPersonById,
  listPeople,
  updatePerson,
} from '../../../modules/people/people.service.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { HttpError } from '../../../lib/http-error.js';

export const peopleRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/',
    { preHandler: requirePermission('people:read') },
    async (request) => {
      const query = parseInput(peopleQuerySchema, request.query);
      return peopleResponseSchema.parse(await listPeople(query));
    },
  );

  app.get(
    '/:id',
    { preHandler: requirePermission('people:read') },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const person = await getPersonById(id);

      if (!person) {
        throw new HttpError(404, 'PERSON_NOT_FOUND', 'Pessoa não encontrada.');
      }

      return personResponseSchema.parse({ person });
    },
  );

  app.post(
    '/',
    { preHandler: requirePermission('people:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(personCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const person = await createPerson(input, auth.user.id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'person.create',
          resource: 'people',
          resourceId: person.id,
          metadata: {
            profileMode: person.profileMode,
            displayName: person.displayName,
            categoryIds: input.categoryIds,
            isActive: person.isActive,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply.code(201).send(personResponseSchema.parse({ person }));
    },
  );

  app.patch(
    '/:id',
    { preHandler: requirePermission('people:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(personUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const person = await updatePerson(id, input);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'person.update',
          resource: 'people',
          resourceId: person.id,
          metadata: {
            fields: Object.keys(input),
            profileMode: person.profileMode,
            isActive: input.isActive,
            categoryIds: input.categoryIds,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return personResponseSchema.parse({ person });
    },
  );
};
