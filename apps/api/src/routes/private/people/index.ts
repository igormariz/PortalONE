import {
  idParamSchema,
  peopleQuerySchema,
  peopleResponseSchema,
  personCreateRequestSchema,
  personDocumentLookupQuerySchema,
  personDocumentLookupResponseSchema,
  personResponseSchema,
  personUpdateRequestSchema,
  successResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import {
  createPerson,
  deletePerson,
  getPersonById,
  listPeople,
  lookupPersonByDocument,
  updatePerson,
} from '../../../modules/people/people.service.js';
import { evaluateAndAdvanceLeadsForClientPerson } from '../../../modules/crm/crm-leads.service.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { HttpError } from '../../../lib/http-error.js';

export const peopleRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/',
    {
      preHandler: requireAnyPermission(['people:read', 'users:create', 'users:update']),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const query = parseInput(peopleQuerySchema, request.query);
      return peopleResponseSchema.parse(
        await listPeople(query, {
          includeLinkedUser: auth.permissions.includes('users:read'),
        }),
      );
    },
  );

  app.get(
    '/lookup-document',
    {
      preHandler: requireAnyPermission([
        'people:read',
        'crm:read',
        'crm:manage',
        'users:create',
        'users:update',
      ]),
    },
    async (request) => {
      const query = parseInput(personDocumentLookupQuerySchema, request.query);
      const person = await lookupPersonByDocument(query.cpf ?? null, query.cnpj ?? null);
      return personDocumentLookupResponseSchema.parse({ person });
    },
  );

  app.get(
    '/:id',
    {
      preHandler: requireAnyPermission(['people:read', 'users:create', 'users:update']),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const person = await getPersonById(id, {
        includeLinkedUser: auth.permissions.includes('users:read'),
      });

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
            isPf: person.isPf,
            isPj: person.isPj,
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
      await evaluateAndAdvanceLeadsForClientPerson(person.id, auth.user.id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'person.update',
          resource: 'people',
          resourceId: person.id,
          metadata: {
            fields: Object.keys(input),
            isPf: person.isPf,
            isPj: person.isPj,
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

  app.delete(
    '/:id',
    { preHandler: requireDeletePermission(['people:read', 'people:manage']) },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deletePerson(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

      return successResponseSchema.parse({ success: true });
    },
  );
};
