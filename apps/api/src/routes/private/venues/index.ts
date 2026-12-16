import {
  idParamSchema,
  successResponseSchema,
  venueCreateRequestSchema,
  venueResponseSchema,
  venuesQuerySchema,
  venuesResponseSchema,
  venueUpdateRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import {
  createVenue,
  deleteVenue,
  getVenueById,
  listVenues,
  updateVenue,
} from '../../../modules/venues/venues.service.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { HttpError } from '../../../lib/http-error.js';

export const venueRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/',
    { preHandler: requirePermission('venues:read') },
    async (request) => {
      const query = parseInput(venuesQuerySchema, request.query);
      return venuesResponseSchema.parse(await listVenues(query));
    },
  );

  app.get(
    '/:id',
    { preHandler: requirePermission('venues:read') },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const venue = await getVenueById(id);

      if (!venue) {
        throw new HttpError(404, 'VENUE_NOT_FOUND', 'Local não encontrado.');
      }

      return venueResponseSchema.parse({ venue });
    },
  );

  app.post(
    '/',
    { preHandler: requirePermission('venues:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(venueCreateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const venue = await createVenue(input, auth.user.id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'venue.create',
          resource: 'venues',
          resourceId: venue.id,
          metadata: {
            name: venue.name,
            venueTypeId: venue.venueTypeId,
            addressCityId: venue.addressCityId,
            isActive: venue.isActive,
            isTravel: venue.isTravel,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply.code(201).send(venueResponseSchema.parse({ venue }));
    },
  );

  app.patch(
    '/:id',
    { preHandler: requirePermission('venues:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(venueUpdateRequestSchema, request.body);
      const metadata = getRequestMetadata(request);
      const venue = await updateVenue(id, input);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'venue.update',
          resource: 'venues',
          resourceId: venue.id,
          metadata: {
            fields: Object.keys(input),
            isActive: input.isActive,
            isTravel: input.isTravel,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return venueResponseSchema.parse({ venue });
    },
  );

  app.delete(
    '/:id',
    { preHandler: requireDeletePermission(['venues:read', 'venues:manage']) },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deleteVenue(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

      return successResponseSchema.parse({ success: true });
    },
  );
};
