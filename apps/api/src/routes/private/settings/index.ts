import {
  idParamSchema,
  personCategoriesResponseSchema,
  personCategoryCreateRequestSchema,
  personCategoryResponseSchema,
  personCategoryUpdateRequestSchema,
  successResponseSchema,
  venueTypeCreateRequestSchema,
  venueTypeResponseSchema,
  venueTypesResponseSchema,
  venueTypeUpdateRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import { getAuthContext, requireAnyPermission, requirePermission } from '../../../auth/rbac.js';
import {
  createPersonCategory,
  createVenueType,
  deletePersonCategory,
  deleteVenueType,
  listPersonCategories,
  listVenueTypes,
  updatePersonCategory,
  updateVenueType,
} from '../../../modules/settings/settings.service.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { crmSettingsRoutes } from './crm.js';
import { warehouseSettingsRoutes } from './warehouses.js';

export const settingsRoutes: FastifyPluginAsync = async (app) => {
  await app.register(crmSettingsRoutes, { prefix: '/crm' });
  await app.register(warehouseSettingsRoutes, { prefix: '/warehouses' });

  app.get(
    '/person-categories',
    { preHandler: requireAnyPermission(['settings:read', 'people:read']) },
    async () => {
      return personCategoriesResponseSchema.parse({
        categories: await listPersonCategories(),
      });
    },
  );

  app.post(
    '/person-categories',
    { preHandler: requirePermission('settings:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(personCategoryCreateRequestSchema, request.body);
      const category = await createPersonCategory(input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'person_category.create',
          resource: 'settings',
          resourceId: category.id,
          metadata: { slug: category.slug, name: category.name },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply.code(201).send(personCategoryResponseSchema.parse({ category }));
    },
  );

  app.patch(
    '/person-categories/:id',
    { preHandler: requirePermission('settings:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(personCategoryUpdateRequestSchema, request.body);
      const category = await updatePersonCategory(id, input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'person_category.update',
          resource: 'settings',
          resourceId: category.id,
          metadata: {
            fields: Object.keys(input),
            isActive: input.isActive,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return personCategoryResponseSchema.parse({ category });
    },
  );

  app.delete(
    '/person-categories/:id',
    { preHandler: requirePermission('settings:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deletePersonCategory(id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'person_category.delete',
          resource: 'settings',
          resourceId: id,
          metadata: null,
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return successResponseSchema.parse({ success: true });
    },
  );

  app.get(
    '/venue-types',
    { preHandler: requireAnyPermission(['settings:read', 'venues:read']) },
    async () => {
      return venueTypesResponseSchema.parse({
        venueTypes: await listVenueTypes(),
      });
    },
  );

  app.post(
    '/venue-types',
    { preHandler: requirePermission('settings:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(venueTypeCreateRequestSchema, request.body);
      const venueType = await createVenueType(input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'venue_type.create',
          resource: 'settings',
          resourceId: venueType.id,
          metadata: { slug: venueType.slug, name: venueType.name },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return reply.code(201).send(venueTypeResponseSchema.parse({ venueType }));
    },
  );

  app.patch(
    '/venue-types/:id',
    { preHandler: requirePermission('settings:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(venueTypeUpdateRequestSchema, request.body);
      const venueType = await updateVenueType(id, input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'venue_type.update',
          resource: 'settings',
          resourceId: venueType.id,
          metadata: {
            fields: Object.keys(input),
            isActive: input.isActive,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return venueTypeResponseSchema.parse({ venueType });
    },
  );

  app.delete(
    '/venue-types/:id',
    { preHandler: requirePermission('settings:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deleteVenueType(id);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'venue_type.delete',
          resource: 'settings',
          resourceId: id,
          metadata: null,
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      return successResponseSchema.parse({ success: true });
    },
  );
};
