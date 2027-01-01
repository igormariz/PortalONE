import {
  warehouseCaseModelsResponseSchema,
  warehouseCategoriesResponseSchema,
  warehouseItemModelsResponseSchema,
  warehouseModelsQuerySchema,
} from '@portalone/shared';
import type { FastifyPluginAsync } from 'fastify';
import { requireAnyPermission } from '../../../auth/rbac.js';
import { parseInput } from '../../../lib/validation.js';
import {
  listWarehouseCaseModels,
  listWarehouseItemModels,
} from '../../../modules/warehouse/warehouse-models.service.js';
import { listWarehouseCategories } from '../../../modules/warehouse/warehouse-categories.service.js';

const readPermission = requireAnyPermission([
  'logistics:read',
  'logistics:manage',
  'equipment:read',
  'equipment:manage',
]);

/**
 * Catálogo global de Categorias, modelos de Equipamento e modelos de Case usado
 * pelas telas da Logística (kits e demandas de evento), que não dependem da
 * unidade ativa do Armazém. As rotas equivalentes em `/warehouse/*` continuam
 * exigindo contexto de unidade válido.
 */
export const logisticsCatalogRoutes: FastifyPluginAsync = async (app) => {
  app.get('/categories', { preHandler: readPermission }, async () => {
    return warehouseCategoriesResponseSchema.parse({
      categories: await listWarehouseCategories(),
    });
  });

  app.get('/item-models', { preHandler: readPermission }, async (request) => {
    const query = parseInput(warehouseModelsQuerySchema, request.query);
    return warehouseItemModelsResponseSchema.parse({
      items: await listWarehouseItemModels(query, query.unitId),
    });
  });

  app.get('/case-models', { preHandler: readPermission }, async (request) => {
    const query = parseInput(warehouseModelsQuerySchema, request.query);
    return warehouseCaseModelsResponseSchema.parse({
      items: await listWarehouseCaseModels(query, query.unitId),
    });
  });
};
