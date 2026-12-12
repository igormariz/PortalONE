import {
  contractTemplateCreateRequestSchema,
  contractTemplateDuplicateRequestSchema,
  contractTemplateMetaResponseSchema,
  contractTemplateResponseSchema,
  contractTemplateUpdateRequestSchema,
  contractTemplatesQuerySchema,
  contractTemplatesResponseSchema,
  idParamSchema,
  successResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requireDeletePermission,
} from '../../../auth/rbac.js';
import {
  createContractTemplate,
  deleteContractTemplate,
  duplicateContractTemplate,
  getContractTemplate,
  getContractTemplateMeta,
  listContractTemplates,
  renderContractTemplatePreview,
  updateContractTemplate,
  type ContractActor,
} from '../../../modules/contracts/contract-templates.service.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';

function actorFrom(request: FastifyRequest): ContractActor {
  const auth = getAuthContext(request);
  return {
    userId: auth.user.id,
    canAdmin: auth.permissions.includes('settings:manage'),
  };
}

const readPermission = requireAnyPermission([
  'contracts:read',
  'contracts:manage',
  'settings:read',
  'settings:manage',
]);
const managePermission = requireAnyPermission(['contracts:manage', 'settings:manage']);

export const contractTemplateRoutes: FastifyPluginAsync = async (app) => {
  app.get('/meta', { preHandler: readPermission }, async () => {
    return contractTemplateMetaResponseSchema.parse(await getContractTemplateMeta());
  });

  app.get('/', { preHandler: readPermission }, async (request) => {
    const query = parseInput(contractTemplatesQuerySchema, request.query);
    const templates = await listContractTemplates(query, actorFrom(request));
    return contractTemplatesResponseSchema.parse({ templates });
  });

  app.get('/:id', { preHandler: readPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const template = await getContractTemplate(id, actorFrom(request));
    return contractTemplateResponseSchema.parse({ template });
  });

  app.post('/', { preHandler: managePermission }, async (request, reply) => {
    const auth = getAuthContext(request);
    const input = parseInput(contractTemplateCreateRequestSchema, request.body);
    const metadata = getRequestMetadata(request);
    const template = await createContractTemplate(input, actorFrom(request));

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'contract_template.create',
        resource: 'contracts',
        resourceId: template.id,
        metadata: {
          name: template.name,
          visibility: template.visibility,
          partyType: template.partyType,
          eventLineIds: template.eventLines.map((line) => line.id),
          eventTypeIds: template.eventTypes.map((type) => type.id),
        },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    return reply
      .code(201)
      .send(contractTemplateResponseSchema.parse({ template }));
  });

  app.patch('/:id', { preHandler: managePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(contractTemplateUpdateRequestSchema, request.body);
    const metadata = getRequestMetadata(request);
    const template = await updateContractTemplate(id, input, actorFrom(request));

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'contract_template.update',
        resource: 'contracts',
        resourceId: template.id,
        metadata: { fields: Object.keys(input), visibility: template.visibility },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    return contractTemplateResponseSchema.parse({ template });
  });

  app.post('/:id/duplicate', { preHandler: managePermission }, async (request, reply) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(
      contractTemplateDuplicateRequestSchema,
      request.body ?? {},
    );
    const metadata = getRequestMetadata(request);
    const template = await duplicateContractTemplate(id, input, actorFrom(request));

    await recordAudit(
      {
        actorUserId: auth.user.id,
        action: 'contract_template.duplicate',
        resource: 'contracts',
        resourceId: template.id,
        metadata: { sourceTemplateId: id, visibility: template.visibility },
        ipAddress: metadata.ipAddress,
      },
      request.log,
    );

    return reply
      .code(201)
      .send(contractTemplateResponseSchema.parse({ template }));
  });

  app.delete(
    '/:id',
    {
      preHandler: requireDeletePermission([
        'contracts:read',
        'contracts:manage',
        'settings:read',
        'settings:manage',
      ]),
    },
    async (request) => {
      const auth = getAuthContext(request);
      const { id } = parseInput(idParamSchema, request.params);
      const metadata = getRequestMetadata(request);
      await deleteContractTemplate(id, actorFrom(request), {
        actorUserId: auth.user.id,
        ipAddress: metadata.ipAddress,
      });

      return successResponseSchema.parse({ success: true });
    },
  );

  app.post('/:id/preview-pdf', { preHandler: readPermission }, async (request, reply) => {
    const { id } = parseInput(idParamSchema, request.params);
    const pdf = await renderContractTemplatePreview(id, actorFrom(request));

    reply
      .header('Content-Type', 'application/pdf')
      .header(
        'Content-Disposition',
        'inline; filename="previa-modelo-contrato.pdf"',
      )
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff');

    return reply.send(pdf);
  });
};
