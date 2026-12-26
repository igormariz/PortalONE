import {
  generalSettingsUpdateRequestSchema,
  generalSettingsSchema,
  idParamSchema,
  personCategoriesResponseSchema,
  personCategoryCreateRequestSchema,
  personCategoryResponseSchema,
  personCategoryUpdateRequestSchema,
  successResponseSchema,
  userJobFunctionCreateRequestSchema,
  userJobFunctionResponseSchema,
  userJobFunctionsQuerySchema,
  userJobFunctionsResponseSchema,
  userJobFunctionUpdateRequestSchema,
  userJobRoleCreateRequestSchema,
  userJobRoleResponseSchema,
  userJobRolesQuerySchema,
  userJobRolesResponseSchema,
  userJobRoleUpdateRequestSchema,
  venueTypeCreateRequestSchema,
  venueTypeResponseSchema,
  venueTypesResponseSchema,
  venueTypeUpdateRequestSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import {
  createPersonCategory,
  createUserJobFunction,
  createUserJobRole,
  createVenueType,
  deletePersonCategory,
  deleteUserJobFunction,
  deleteUserJobRole,
  deleteVenueType,
  getGeneralSettings,
  listPersonCategories,
  listUserJobFunctions,
  listUserJobRoles,
  listVenueTypes,
  updateGeneralSettings,
  updatePersonCategory,
  updateUserJobFunction,
  updateUserJobRole,
  updateVenueType,
} from '../../../modules/settings/settings.service.js';
import { parseInput } from '../../../lib/validation.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import { crmSettingsRoutes } from './crm.js';
import { importsSettingsRoutes } from './imports.js';
import { logisticsSettingsRoutes } from './logistics.js';
import { warehouseSettingsRoutes } from './warehouses.js';

function publishSettingsCatalogUpdated(
  request: FastifyRequest,
  action: string,
  entityId: string,
): void {
  const actorUserId = getAuthContext(request).user.id;
  for (const domain of ['settings', 'logistics_team'] as const) {
    publishRealtime({
      domain,
      action,
      entityId,
      actorUserId,
    });
  }
}

export const settingsRoutes: FastifyPluginAsync = async (app) => {
  await app.register(crmSettingsRoutes, { prefix: '/crm' });
  await app.register(logisticsSettingsRoutes, { prefix: '/logistics' });
  await app.register(warehouseSettingsRoutes, { prefix: '/warehouses' });
  await app.register(importsSettingsRoutes, { prefix: '/imports' });

  app.get(
    '/general',
    { preHandler: requireAnyPermission(['settings:read', 'settings:manage']) },
    async () => {
      return generalSettingsSchema.parse(await getGeneralSettings());
    },
  );

  app.patch(
    '/general',
    { preHandler: requirePermission('settings:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const input = parseInput(generalSettingsUpdateRequestSchema, request.body);
      const settings = await updateGeneralSettings(input, auth.user.id);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'settings.general.update',
          resource: 'settings',
          resourceId: 'general',
          metadata: {
            coordinatorAllowCustomDatetime: settings.coordinatorAllowCustomDatetime,
            companyCnpj: settings.companyCnpj || null,
            companyLegalName: settings.companyLegalName || null,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishRealtime({
        domain: 'coordinator',
        action: 'settings.updated',
        actorUserId: auth.user.id,
      });

      return generalSettingsSchema.parse(settings);
    },
  );

  app.get(
    '/user-job-roles',
    {
      preHandler: requireAnyPermission([
        'settings:read',
        'settings:manage',
        'users:read',
      ]),
    },
    async (request) => {
      const query = parseInput(userJobRolesQuerySchema, request.query);
      return userJobRolesResponseSchema.parse({
        jobRoles: await listUserJobRoles(query),
      });
    },
  );

  app.post(
    '/user-job-roles',
    { preHandler: requirePermission('settings:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(userJobRoleCreateRequestSchema, request.body);
      const jobRole = await createUserJobRole(input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'user_job_role.create',
          resource: 'settings',
          resourceId: jobRole.id,
          metadata: {
            slug: jobRole.slug,
            name: jobRole.name,
            isTechnicalExecution: jobRole.isTechnicalExecution,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishSettingsCatalogUpdated(
        request,
        'user_job_role.created',
        jobRole.id,
      );

      return reply
        .code(201)
        .send(userJobRoleResponseSchema.parse({ jobRole }));
    },
  );

  app.patch(
    '/user-job-roles/:id',
    { preHandler: requirePermission('settings:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(userJobRoleUpdateRequestSchema, request.body);
      const jobRole = await updateUserJobRole(id, input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'user_job_role.update',
          resource: 'settings',
          resourceId: jobRole.id,
          metadata: {
            fields: Object.keys(input),
            slug: jobRole.slug,
            name: jobRole.name,
            isActive: jobRole.isActive,
            isTechnicalExecution: jobRole.isTechnicalExecution,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishSettingsCatalogUpdated(
        request,
        'user_job_role.updated',
        jobRole.id,
      );

      return userJobRoleResponseSchema.parse({ jobRole });
    },
  );

  app.delete(
    '/user-job-roles/:id',
    {
      preHandler: requireDeletePermission(['settings:read', 'settings:manage']),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deleteUserJobRole(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

      publishSettingsCatalogUpdated(request, 'user_job_role.deleted', id);

      return successResponseSchema.parse({ success: true });
    },
  );

  app.get(
    '/user-job-functions',
    {
      preHandler: requireAnyPermission([
        'settings:read',
        'settings:manage',
        'users:read',
      ]),
    },
    async (request) => {
      const query = parseInput(userJobFunctionsQuerySchema, request.query);
      return userJobFunctionsResponseSchema.parse({
        jobFunctions: await listUserJobFunctions(query),
      });
    },
  );

  app.post(
    '/user-job-functions',
    { preHandler: requirePermission('settings:manage') },
    async (request, reply) => {
      const auth = getAuthContext(request);
      const input = parseInput(userJobFunctionCreateRequestSchema, request.body);
      const jobFunction = await createUserJobFunction(input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'user_job_function.create',
          resource: 'settings',
          resourceId: jobFunction.id,
          metadata: {
            roleId: jobFunction.roleId,
            roleName: jobFunction.roleName,
            level: jobFunction.level,
            label: jobFunction.label,
            isActive: jobFunction.isActive,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishSettingsCatalogUpdated(
        request,
        'user_job_function.created',
        jobFunction.id,
      );

      return reply
        .code(201)
        .send(userJobFunctionResponseSchema.parse({ jobFunction }));
    },
  );

  app.patch(
    '/user-job-functions/:id',
    { preHandler: requirePermission('settings:manage') },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(userJobFunctionUpdateRequestSchema, request.body);
      const jobFunction = await updateUserJobFunction(id, input);
      const metadata = getRequestMetadata(request);

      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'user_job_function.update',
          resource: 'settings',
          resourceId: jobFunction.id,
          metadata: {
            fields: Object.keys(input),
            roleId: jobFunction.roleId,
            roleName: jobFunction.roleName,
            level: jobFunction.level,
            isActive: jobFunction.isActive,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );

      publishSettingsCatalogUpdated(
        request,
        'user_job_function.updated',
        jobFunction.id,
      );

      return userJobFunctionResponseSchema.parse({ jobFunction });
    },
  );

  app.delete(
    '/user-job-functions/:id',
    {
      preHandler: requireDeletePermission(['settings:read', 'settings:manage']),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deleteUserJobFunction(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

      publishSettingsCatalogUpdated(request, 'user_job_function.deleted', id);

      return successResponseSchema.parse({ success: true });
    },
  );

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
    { preHandler: requireDeletePermission(['settings:read', 'settings:manage']) },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deletePersonCategory(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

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
    { preHandler: requireDeletePermission(['settings:read', 'settings:manage']) },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);

      await deleteVenueType(id, {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

      return successResponseSchema.parse({ success: true });
    },
  );
};
