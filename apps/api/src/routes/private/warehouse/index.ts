import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import {
  equipmentListActionResponseSchema,
  idParamSchema,
  successResponseSchema,
  warehouseArchiveRequestSchema,
  warehouseAssetBatchCreateRequestSchema,
  warehouseAssetListQuerySchema,
  warehouseAssetResponseSchema,
  warehouseAssetUpdateRequestSchema,
  warehouseAssetsBatchResponseSchema,
  warehouseAssetsResponseSchema,
  warehouseAutoAllocateRequestSchema,
  warehouseAvailableAssetsQuerySchema,
  warehouseAvailableAssetsResponseSchema,
  warehouseCaseBatchCreateRequestSchema,
  warehouseCaseLinkAssetsRequestSchema,
  warehouseCaseListQuerySchema,
  warehouseCaseModelCreateRequestSchema,
  warehouseCaseModelResponseSchema,
  warehouseCaseModelsResponseSchema,
  warehouseCaseModelUpdateRequestSchema,
  warehouseCaseModelUpdateResponseSchema,
  warehouseCaseQuantityItemSetRequestSchema,
  warehouseCaseResponseSchema,
  warehouseCasesBatchResponseSchema,
  warehouseCasesResponseSchema,
  warehouseCaseUpdateRequestSchema,
  warehouseCategoriesResponseSchema,
  warehouseCategoryCreateRequestSchema,
  warehouseCategoryResponseSchema,
  warehouseCategoryUpdateRequestSchema,
  warehouseItemModelCreateRequestSchema,
  warehouseItemModelDetailResponseSchema,
  warehouseItemModelResponseSchema,
  warehouseItemModelsResponseSchema,
  warehouseItemModelUpdateRequestSchema,
  warehouseModelsQuerySchema,
  warehouseStatusChangeRequestSchema,
  warehouseSummaryResponseSchema,
  warehouseMyUnitsResponseSchema,
  logisticsActionResponseSchema,
  logisticsAllocationCreateRequestSchema,
  logisticsAvailableUnitsQuerySchema,
  logisticsAvailableUnitsResponseSchema,
  logisticsCheckinRequestSchema,
  logisticsDamageRequestSchema,
  warehouseEquipmentModelsBulkUpdateRequestSchema,
  warehouseEquipmentModelsBulkUpdateResponseSchema,
  warehouseDispatchEventDetailResponseSchema,
  warehouseDispatchEventListQuerySchema,
  warehouseDispatchEventListResponseSchema,
  warehouseBulkCheckinRequestSchema,
  warehouseBulkCheckoutRequestSchema,
  warehouseBulkCheckoutResponseSchema,
  warehouseScanOptionsQuerySchema,
  warehouseScanOptionsResponseSchema,
  warehouseScanRequestSchema,
  warehouseScanResponseSchema,
  warehouseEquipmentListAvailableItemsResponseSchema,
  warehouseEquipmentListConfirmSelectionRequestSchema,
  warehouseEquipmentListConfirmSelectionResponseSchema,
  warehouseEquipmentListConfirmUnitRequestSchema,
  warehouseEquipmentListItemUpdateRequestSchema,
  warehouseEquipmentListItemUpdateResponseSchema,
  warehouseEquipmentListLookupQuerySchema,
  warehouseEquipmentListLookupResponseSchema,
  warehouseEquipmentListUnitMutationResponseSchema,
  warehouseSeparationListDetailSchema,
  warehouseSeparationListQueueQuerySchema,
  warehouseSeparationListQueueResponseSchema,
  warehouseReturnCheckConfirmRequestSchema,
  warehouseReturnCheckConfirmResponseSchema,
  warehouseReturnCheckEventsQuerySchema,
  warehouseReturnCheckEventsResponseSchema,
  warehouseReturnCheckHistoryQuerySchema,
  warehouseReturnCheckHistoryResponseSchema,
  warehouseReturnCheckItemsQuerySchema,
  warehouseReturnCheckItemsResponseSchema,
  warehouseReturnCheckLookupQuerySchema,
  warehouseReturnCheckLookupResponseSchema,
} from '@portalone/shared';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { recordAudit } from '../../../auth/audit.js';
import {
  getAuthContext,
  requireAnyPermission,
  requireDeletePermission,
  requirePermission,
} from '../../../auth/rbac.js';
import { HttpError } from '../../../lib/http-error.js';
import { getRequestMetadata } from '../../../lib/request-meta.js';
import { parseInput } from '../../../lib/validation.js';
import { publishRealtime } from '../../../modules/realtime/realtime.broker.js';
import {
  createWarehouseAssetsBatch,
  deleteWarehouseAsset,
  getWarehouseAssetDetail,
  listWarehouseAssets,
  updateWarehouseAsset,
} from '../../../modules/warehouse/warehouse-assets.service.js';
import {
  createWarehouseCasesBatch,
  deleteWarehouseCase,
  deleteWarehouseCaseQuantityItem,
  getWarehouseCaseDetail,
  linkWarehouseAssetsToCase,
  listWarehouseCaseAvailableAssets,
  listWarehouseCases,
  setWarehouseCaseQuantityItem,
  unlinkWarehouseAssetFromCase,
  updateWarehouseCase,
} from '../../../modules/warehouse/warehouse-cases.service.js';
import {
  createWarehouseCategory,
  deleteWarehouseCategory,
  getWarehouseCategory,
  listWarehouseCategories,
  setWarehouseCategoryActive,
  updateWarehouseCategory,
} from '../../../modules/warehouse/warehouse-categories.service.js';
import {
  removeWarehouseImage,
  resolveWarehouseMediaPath,
  saveWarehouseImage,
} from '../../../modules/warehouse/warehouse-media.service.js';
import {
  createWarehouseCaseModel,
  createWarehouseItemModel,
  deleteWarehouseCaseModel,
  deleteWarehouseItemModel,
  getWarehouseCaseModel,
  getWarehouseItemModel,
  getWarehouseItemModelDetail,
  listWarehouseCaseModels,
  listWarehouseItemModels,
  setWarehouseCaseModelActive,
  setWarehouseCaseModelImage,
  setWarehouseItemModelActive,
  setWarehouseItemModelImage,
  updateWarehouseCaseModel,
  updateWarehouseItemModel,
} from '../../../modules/warehouse/warehouse-models.service.js';
import { bulkUpdateWarehouseItemModels } from '../../../modules/warehouse/warehouse-models-bulk.service.js';
import {
  changeAssetStatus,
  changeCaseStatus,
} from '../../../modules/warehouse/warehouse-state.service.js';
import { getWarehouseSummary } from '../../../modules/warehouse/warehouse-summary.service.js';
import {
  assertAllocationInWarehouseUnit,
  assertAssetInWarehouseUnit,
  assertCaseInWarehouseUnit,
  assertCaseModelInWarehouseUnit,
  assertItemModelInWarehouseUnit,
  assertPhysicalEntityInWarehouseUnit,
  getWarehouseUnitContext,
  resolveWarehouseUnitContextFromRequest,
} from '../../../modules/warehouse/warehouse-unit-context.service.js';
import { listUserWarehouseUnits } from '../../../modules/warehouses/warehouses.service.js';
import {
  getWarehouseDispatchEventDetail,
  listWarehouseDispatchEvents,
} from '../../../modules/warehouse/warehouse-dispatch.service.js';
import {
  autoAllocateWarehouseDispatchEvent,
  checkinLogisticsAllocation,
  checkinLogisticsEvent,
  checkoutLogisticsAllocation,
  checkoutLogisticsEvent,
  createLogisticsAllocation,
  deleteLogisticsAllocation,
  registerLogisticsDamage,
} from '../../../modules/logistics/logistics-allocations.service.js';
import { listLogisticsAvailableUnits } from '../../../modules/logistics/logistics-availability.service.js';
import {
  bulkCheckinDemand,
  bulkCheckoutDemand,
} from '../../../modules/warehouse/warehouse-bulk.service.js';
import {
  listWarehouseScanOptions,
  scanWarehouseEvent,
} from '../../../modules/warehouse/warehouse-scan.service.js';
import {
  startWarehouseEventEquipmentList,
  updateWarehouseEquipmentListItem,
} from '../../../modules/logistics/event-equipment-lists.service.js';
import {
  confirmWarehouseEquipmentListSelection,
  confirmWarehouseEquipmentListUnit,
  listAvailableWarehouseEquipmentListItems,
  lookupWarehouseEquipmentListUnit,
  removeWarehouseEquipmentListUnit,
} from '../../../modules/warehouse/warehouse-equipment-list-units.service.js';
import {
  getWarehouseSeparationListDetail,
  listWarehouseSeparationLists,
} from '../../../modules/warehouse/warehouse-separation-queue.service.js';
import {
  confirmWarehouseReturnCheck,
  listWarehouseReturnCheckEvents,
  listWarehouseReturnCheckHistory,
  listWarehouseReturnCheckItems,
  lookupWarehouseReturnCheckItem,
} from '../../../modules/warehouse/warehouse-return-check.service.js';

const readPermission = requireAnyPermission(['equipment:read', 'equipment:manage']);
const managePermission = requirePermission('equipment:manage');
const deletePermission = requireDeletePermission(['equipment:read', 'equipment:manage']);
const catalogReadPermission = requireAnyPermission([
  'equipment:read',
  'equipment:manage',
  'logistics:read',
  'logistics:manage',
]);
const mediaParamsSchema = z.object({ filename: z.string().min(1) });

async function readWarehouseImage(request: FastifyRequest) {
  if (!request.isMultipart()) {
    throw new HttpError(
      400,
      'MULTIPART_REQUIRED',
      'Envie a imagem usando multipart/form-data.',
    );
  }

  for await (const part of request.parts()) {
    if (part.type !== 'file') continue;
    if (part.fieldname !== 'file') {
      part.file.resume();
      continue;
    }

    return {
      buffer: await part.toBuffer(),
      originalFilename: part.filename,
      mimeType: part.mimetype,
    };
  }

  throw new HttpError(400, 'FILE_REQUIRED', 'Selecione uma imagem JPEG, PNG ou WebP.');
}

function actorFrom(request: FastifyRequest) {
  const auth = getAuthContext(request);
  return { userId: auth.user.id, permissions: auth.permissions };
}

async function audit(
  request: FastifyRequest,
  action: string,
  resource: string,
  resourceId: string,
  metadata: Record<string, unknown>,
) {
  const auth = getAuthContext(request);
  const requestMetadata = getRequestMetadata(request);
  await recordAudit(
    {
      actorUserId: auth.user.id,
      action,
      resource,
      resourceId,
      metadata,
      ipAddress: requestMetadata.ipAddress,
    },
    request.log,
  );
}

export const warehouseRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', async (request) => {
    const routePath = request.routeOptions.url ?? '';
    if (
      request.method === 'GET' &&
      (routePath === '/my-units' || routePath.endsWith('/my-units'))
    ) {
      return;
    }
    await resolveWarehouseUnitContextFromRequest(request);
  });

  app.addHook('onResponse', (request, reply, done) => {
    if (request.method !== 'GET' && reply.statusCode < 400) {
      let actorUserId: string | null = null;
      try {
        actorUserId = getAuthContext(request).user.id;
      } catch {
        actorUserId = null;
      }
      for (const domain of [
        'warehouse_inventory',
        'warehouse',
        'logistics_events',
        'events',
        'settings',
      ] as const) {
        publishRealtime({
          domain,
          action: 'inventory.updated',
          actorUserId,
        });
      }
    }
    done();
  });

  app.get('/my-units', { preHandler: readPermission }, async (request) => {
    const auth = getAuthContext(request);
    return warehouseMyUnitsResponseSchema.parse(
      await listUserWarehouseUnits(auth.user.id),
    );
  });

  app.get('/summary', { preHandler: readPermission }, async (request) => {
    const { unitId } = getWarehouseUnitContext(request);
    return warehouseSummaryResponseSchema.parse({
      summary: await getWarehouseSummary(unitId),
    });
  });

  // Categorias
  app.get('/categories', { preHandler: catalogReadPermission }, async () => {
    return warehouseCategoriesResponseSchema.parse({
      categories: await listWarehouseCategories(),
    });
  });

  app.post(
    '/categories',
    { preHandler: managePermission },
    async (request, reply) => {
      const input = parseInput(warehouseCategoryCreateRequestSchema, request.body);
      const category = await createWarehouseCategory(input);
      await audit(request, 'warehouse.category.create', 'warehouse_categories', category.id, {
        name: category.name,
        prefix: category.prefix,
      });
      return reply
        .code(201)
        .send(warehouseCategoryResponseSchema.parse({ category }));
    },
  );

  app.patch('/categories/:id', { preHandler: managePermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const input = parseInput(warehouseCategoryUpdateRequestSchema, request.body);
    const category = await updateWarehouseCategory(id, input);
    await audit(request, 'warehouse.category.update', 'warehouse_categories', id, {
      fields: Object.keys(input),
    });
    return warehouseCategoryResponseSchema.parse({ category });
  });

  app.patch(
    '/categories/:id/archive',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const input = parseInput(warehouseArchiveRequestSchema, request.body);
      const category = await setWarehouseCategoryActive(id, input.isActive);
      await audit(
        request,
        input.isActive
          ? 'warehouse.category.unarchive'
          : 'warehouse.category.archive',
        'warehouse_categories',
        id,
        { isActive: input.isActive },
      );
      return warehouseCategoryResponseSchema.parse({ category });
    },
  );

  app.get('/categories/:id', { preHandler: catalogReadPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    return warehouseCategoryResponseSchema.parse({
      category: await getWarehouseCategory(id),
    });
  });

  app.delete('/categories/:id', { preHandler: deletePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const metadata = getRequestMetadata(request);
    await deleteWarehouseCategory(id, {
      actorUserId: auth.user.id,
      ipAddress: metadata.ipAddress,
    });
    return successResponseSchema.parse({ success: true });
  });

  app.delete('/item-models/:id', { preHandler: deletePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertItemModelInWarehouseUnit(id, unitId);
    const metadata = getRequestMetadata(request);
    await deleteWarehouseItemModel(id, {
      actorUserId: auth.user.id,
      ipAddress: metadata.ipAddress,
    });
    return successResponseSchema.parse({ success: true });
  });

  app.delete('/case-models/:id', { preHandler: deletePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertCaseModelInWarehouseUnit(id, unitId);
    const metadata = getRequestMetadata(request);
    await deleteWarehouseCaseModel(id, {
      actorUserId: auth.user.id,
      ipAddress: metadata.ipAddress,
    });
    return successResponseSchema.parse({ success: true });
  });

  app.delete('/assets/:id', { preHandler: deletePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertAssetInWarehouseUnit(id, unitId);
    const metadata = getRequestMetadata(request);
    await deleteWarehouseAsset(id, {
      actorUserId: auth.user.id,
      ipAddress: metadata.ipAddress,
    });
    return successResponseSchema.parse({ success: true });
  });

  app.delete('/cases/:id', { preHandler: deletePermission }, async (request) => {
    const auth = getAuthContext(request);
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertCaseInWarehouseUnit(id, unitId);
    const metadata = getRequestMetadata(request);
    await deleteWarehouseCase(id, {
      actorUserId: auth.user.id,
      ipAddress: metadata.ipAddress,
    });
    return successResponseSchema.parse({ success: true });
  });

  // Modelos de item
  app.get('/item-models', { preHandler: catalogReadPermission }, async (request) => {
    const { unitId } = getWarehouseUnitContext(request);
    const query = parseInput(warehouseModelsQuerySchema, request.query);
    return warehouseItemModelsResponseSchema.parse({
      items: await listWarehouseItemModels(query, unitId),
    });
  });

  app.post('/item-models', { preHandler: managePermission }, async (request, reply) => {
    const { unitId } = getWarehouseUnitContext(request);
    const input = parseInput(warehouseItemModelCreateRequestSchema, request.body);
    if (input.warehouseId && input.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Não é possível criar um modelo de equipamento em outra unidade.',
      );
    }
    const itemModel = await createWarehouseItemModel(input, unitId);
    await audit(request, 'warehouse.item_model.create', 'warehouse_item_models', itemModel.id, {
      name: itemModel.name,
      categoryId: itemModel.categoryId,
      warehouseId: unitId,
    });
    return reply
      .code(201)
      .send(warehouseItemModelResponseSchema.parse({ itemModel }));
  });

  app.post(
    '/item-models/bulk-update',
    { preHandler: managePermission },
    async (request) => {
      const { unitId } = getWarehouseUnitContext(request);
      const input = parseInput(
        warehouseEquipmentModelsBulkUpdateRequestSchema,
        request.body,
      );
      const result = await bulkUpdateWarehouseItemModels(input, unitId);
      await audit(
        request,
        'warehouse.equipment_models.bulk_updated',
        'warehouse_item_models',
        unitId,
        {
          warehouseId: unitId,
          updatedCount: result.updatedCount,
          convertedCount: result.convertedCount,
          deletedIndividualUnitsCount: result.deletedIndividualUnitsCount,
          changedFields: Object.keys(input.changes),
          skippedBlockedCount: result.skippedBlockedModels.length,
        },
      );
      return warehouseEquipmentModelsBulkUpdateResponseSchema.parse(result);
    },
  );

  app.get('/item-models/:id', { preHandler: catalogReadPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertItemModelInWarehouseUnit(id, unitId);
    return warehouseItemModelDetailResponseSchema.parse({
      itemModel: await getWarehouseItemModelDetail(id, unitId),
    });
  });

  app.patch('/item-models/:id', { preHandler: managePermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertItemModelInWarehouseUnit(id, unitId);
    const input = parseInput(warehouseItemModelUpdateRequestSchema, request.body);
    if (input.warehouseId !== undefined && input.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Não é possível mover um modelo de equipamento para outra unidade.',
      );
    }
    const auth = getAuthContext(request);
    const metadata = getRequestMetadata(request);
    const itemModel = await updateWarehouseItemModel(id, input, unitId, {
      actorUserId: auth.user.id,
      ipAddress: metadata.ipAddress,
    });
    await audit(request, 'warehouse.item_model.update', 'warehouse_item_models', id, {
      fields: Object.keys(input),
      warehouseId: unitId,
    });
    return warehouseItemModelResponseSchema.parse({ itemModel });
  });

  app.patch(
    '/item-models/:id/archive',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertItemModelInWarehouseUnit(id, unitId);
      const input = parseInput(warehouseArchiveRequestSchema, request.body);
      const itemModel = await setWarehouseItemModelActive(id, input.isActive);
      await audit(
        request,
        input.isActive
          ? 'warehouse.item_model.unarchive'
          : 'warehouse.item_model.archive',
        'warehouse_item_models',
        id,
        { isActive: input.isActive, warehouseId: unitId },
      );
      return warehouseItemModelResponseSchema.parse({ itemModel });
    },
  );

  app.post(
    '/item-models/:id/image',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertItemModelInWarehouseUnit(id, unitId);
      const existing = await getWarehouseItemModel(id, unitId);
      const upload = await readWarehouseImage(request);
      const image = await saveWarehouseImage(upload);

      try {
        const itemModel = await setWarehouseItemModelImage(
          id,
          image.imagePath,
          image.thumbPath,
        );
        await removeWarehouseImage(existing.imagePath);
        await removeWarehouseImage(existing.thumbPath);
        await audit(request, 'warehouse.item_model.image.update', 'warehouse_item_models', id, {
          imagePath: image.imagePath,
          warehouseId: unitId,
        });
        return warehouseItemModelResponseSchema.parse({ itemModel });
      } catch (error) {
        await removeWarehouseImage(image.imagePath);
        await removeWarehouseImage(image.thumbPath);
        throw error;
      }
    },
  );

  app.delete(
    '/item-models/:id/image',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertItemModelInWarehouseUnit(id, unitId);
      const existing = await getWarehouseItemModel(id, unitId);
      const itemModel = await setWarehouseItemModelImage(id, null, null);
      await removeWarehouseImage(existing.imagePath);
      await removeWarehouseImage(existing.thumbPath);
      await audit(request, 'warehouse.item_model.image.delete', 'warehouse_item_models', id, { warehouseId: unitId });
      return warehouseItemModelResponseSchema.parse({ itemModel });
    },
  );

  // Modelos de case
  app.get('/case-models', { preHandler: catalogReadPermission }, async (request) => {
    const { unitId } = getWarehouseUnitContext(request);
    const query = parseInput(warehouseModelsQuerySchema, request.query);
    return warehouseCaseModelsResponseSchema.parse({
      items: await listWarehouseCaseModels(query, unitId),
    });
  });

  app.post('/case-models', { preHandler: managePermission }, async (request, reply) => {
    const { unitId } = getWarehouseUnitContext(request);
    const input = parseInput(warehouseCaseModelCreateRequestSchema, request.body);
    if (input.warehouseId && input.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Não é possível criar um modelo de case em outra unidade.',
      );
    }
    const caseModel = await createWarehouseCaseModel(input, unitId);
    await audit(request, 'warehouse.case_model.create', 'warehouse_case_models', caseModel.id, {
      name: caseModel.name,
      categoryId: caseModel.categoryId,
      itemCount: caseModel.items.length,
      warehouseId: unitId,
    });
    return reply
      .code(201)
      .send(warehouseCaseModelResponseSchema.parse({ caseModel }));
  });

  app.get('/case-models/:id', { preHandler: catalogReadPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertCaseModelInWarehouseUnit(id, unitId);
    return warehouseCaseModelResponseSchema.parse({
      caseModel: await getWarehouseCaseModel(id, unitId),
    });
  });

  app.patch('/case-models/:id', { preHandler: managePermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertCaseModelInWarehouseUnit(id, unitId);
    const input = parseInput(warehouseCaseModelUpdateRequestSchema, request.body);
    if (input.warehouseId !== undefined && input.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Não é possível mover um modelo de case para outra unidade.',
      );
    }
    const result = await updateWarehouseCaseModel(id, input, unitId);
    await audit(request, 'warehouse.case_model.update', 'warehouse_case_models', id, {
      fields: Object.keys(input),
      affectedCasesCount: result.affectedCasesCount,
      warehouseId: unitId,
    });
    return warehouseCaseModelUpdateResponseSchema.parse(result);
  });

  app.patch(
    '/case-models/:id/archive',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertCaseModelInWarehouseUnit(id, unitId);
      const input = parseInput(warehouseArchiveRequestSchema, request.body);
      const caseModel = await setWarehouseCaseModelActive(id, input.isActive);
      await audit(
        request,
        input.isActive
          ? 'warehouse.case_model.unarchive'
          : 'warehouse.case_model.archive',
        'warehouse_case_models',
        id,
        { isActive: input.isActive, warehouseId: unitId },
      );
      return warehouseCaseModelResponseSchema.parse({ caseModel });
    },
  );

  app.post(
    '/case-models/:id/image',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertCaseModelInWarehouseUnit(id, unitId);
      const existing = await getWarehouseCaseModel(id, unitId);
      const upload = await readWarehouseImage(request);
      const image = await saveWarehouseImage(upload);

      try {
        const caseModel = await setWarehouseCaseModelImage(
          id,
          image.imagePath,
          image.thumbPath,
        );
        await removeWarehouseImage(existing.imagePath);
        await removeWarehouseImage(existing.thumbPath);
        await audit(request, 'warehouse.case_model.image.update', 'warehouse_case_models', id, {
          imagePath: image.imagePath,
          warehouseId: unitId,
        });
        return warehouseCaseModelResponseSchema.parse({ caseModel });
      } catch (error) {
        await removeWarehouseImage(image.imagePath);
        await removeWarehouseImage(image.thumbPath);
        throw error;
      }
    },
  );

  app.delete(
    '/case-models/:id/image',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertCaseModelInWarehouseUnit(id, unitId);
      const existing = await getWarehouseCaseModel(id, unitId);
      const caseModel = await setWarehouseCaseModelImage(id, null, null);
      await removeWarehouseImage(existing.imagePath);
      await removeWarehouseImage(existing.thumbPath);
      await audit(request, 'warehouse.case_model.image.delete', 'warehouse_case_models', id, { warehouseId: unitId });
      return warehouseCaseModelResponseSchema.parse({ caseModel });
    },
  );

  // Bens
  app.get('/assets', { preHandler: readPermission }, async (request) => {
    const { unitId } = getWarehouseUnitContext(request);
    const query = parseInput(warehouseAssetListQuerySchema, request.query);
    return warehouseAssetsResponseSchema.parse(
      await listWarehouseAssets({ ...query, warehouseId: unitId }),
    );
  });

  app.post(
    '/assets/batch',
    { preHandler: managePermission },
    async (request, reply) => {
      const { unitId } = getWarehouseUnitContext(request);
      const input = parseInput(warehouseAssetBatchCreateRequestSchema, request.body);
      if (input.warehouseId && input.warehouseId !== unitId) {
        throw new HttpError(
          403,
          'WAREHOUSE_UNIT_FORBIDDEN',
          'Não é possível criar equipamentos em outra unidade de armazém.',
        );
      }
      const actor = actorFrom(request);
      const assets = await createWarehouseAssetsBatch(
        { ...input, warehouseId: unitId },
        actor.userId,
      );
      await audit(request, 'warehouse.asset.batch_create', 'warehouse_assets', assets[0]?.id ?? 'batch', {
        itemModelId: input.itemModelId,
        quantity: input.quantity,
        warehouseId: unitId,
        codes: assets.map((asset) => asset.assetCode),
      });
      return reply.code(201).send(warehouseAssetsBatchResponseSchema.parse({ assets }));
    },
  );

  app.get('/assets/:id', { preHandler: readPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertAssetInWarehouseUnit(id, unitId);
    return warehouseAssetResponseSchema.parse({
      asset: await getWarehouseAssetDetail(id),
    });
  });

  app.patch('/assets/:id', { preHandler: managePermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertAssetInWarehouseUnit(id, unitId);
    const input = parseInput(warehouseAssetUpdateRequestSchema, request.body);
    if (input.warehouseId !== undefined && input.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Não é possível mover este equipamento para outra unidade de armazém.',
      );
    }
    const actor = actorFrom(request);
    const asset = await updateWarehouseAsset(
      id,
      input.warehouseId !== undefined ? { ...input, warehouseId: unitId } : input,
      actor.userId,
    );
    await audit(request, 'warehouse.asset.update', 'warehouse_assets', id, {
      fields: Object.keys(input),
    });
    return warehouseAssetResponseSchema.parse({ asset });
  });

  app.post(
    '/assets/:id/status',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertAssetInWarehouseUnit(id, unitId);
      const input = parseInput(warehouseStatusChangeRequestSchema, request.body);
      const actor = actorFrom(request);
      await changeAssetStatus(id, input, actor.userId);
      const asset = await getWarehouseAssetDetail(id);
      await audit(request, 'warehouse.asset.status.change', 'warehouse_assets', id, {
        status: input.status,
        reason: input.reason ?? null,
      });
      return warehouseAssetResponseSchema.parse({ asset });
    },
  );

  // Cases físicos
  app.get('/cases', { preHandler: readPermission }, async (request) => {
    const { unitId } = getWarehouseUnitContext(request);
    const query = parseInput(warehouseCaseListQuerySchema, request.query);
    return warehouseCasesResponseSchema.parse(
      await listWarehouseCases({ ...query, warehouseId: unitId }),
    );
  });

  app.post(
    '/cases/batch',
    { preHandler: managePermission },
    async (request, reply) => {
      const { unitId } = getWarehouseUnitContext(request);
      const input = parseInput(warehouseCaseBatchCreateRequestSchema, request.body);
      if (input.warehouseId && input.warehouseId !== unitId) {
        throw new HttpError(
          403,
          'WAREHOUSE_UNIT_FORBIDDEN',
          'Não é possível criar cases em outra unidade de armazém.',
        );
      }
      const actor = actorFrom(request);
      const cases = await createWarehouseCasesBatch(
        { ...input, warehouseId: unitId },
        actor.userId,
      );
      await audit(request, 'warehouse.case.batch_create', 'warehouse_cases', cases[0]?.id ?? 'batch', {
        caseModelId: input.caseModelId,
        quantity: input.quantity,
        warehouseId: unitId,
        codes: cases.map((caseItem) => caseItem.caseCode),
      });
      return reply.code(201).send(warehouseCasesBatchResponseSchema.parse({ cases }));
    },
  );

  app.get('/cases/:id', { preHandler: readPermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertCaseInWarehouseUnit(id, unitId);
    return warehouseCaseResponseSchema.parse({
      case: await getWarehouseCaseDetail(id),
    });
  });

  app.get(
    '/cases/:id/available-assets',
    { preHandler: readPermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertCaseInWarehouseUnit(id, unitId);
      const query = parseInput(warehouseAvailableAssetsQuerySchema, request.query);
      return warehouseAvailableAssetsResponseSchema.parse({
        assets: await listWarehouseCaseAvailableAssets(id, query, unitId),
      });
    },
  );

  app.patch('/cases/:id', { preHandler: managePermission }, async (request) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertCaseInWarehouseUnit(id, unitId);
    const input = parseInput(warehouseCaseUpdateRequestSchema, request.body);
    if (input.warehouseId !== undefined && input.warehouseId !== unitId) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Não é possível mover este case para outra unidade de armazém.',
      );
    }
    const actor = actorFrom(request);
    const caseItem = await updateWarehouseCase(
      id,
      input.warehouseId !== undefined ? { ...input, warehouseId: unitId } : input,
      actor.userId,
    );
    await audit(request, 'warehouse.case.update', 'warehouse_cases', id, {
      fields: Object.keys(input),
    });
    return warehouseCaseResponseSchema.parse({ case: caseItem });
  });

  app.post(
    '/cases/:id/status',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertCaseInWarehouseUnit(id, unitId);
      const input = parseInput(warehouseStatusChangeRequestSchema, request.body);
      const actor = actorFrom(request);
      await changeCaseStatus(id, input, actor.userId);
      const caseItem = await getWarehouseCaseDetail(id);
      await audit(request, 'warehouse.case.status.change', 'warehouse_cases', id, {
        status: input.status,
        reason: input.reason ?? null,
      });
      return warehouseCaseResponseSchema.parse({ case: caseItem });
    },
  );

  app.post(
    '/cases/:id/assets',
    { preHandler: managePermission },
    async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { unitId } = getWarehouseUnitContext(request);
      await assertCaseInWarehouseUnit(id, unitId);
      const input = parseInput(warehouseCaseLinkAssetsRequestSchema, request.body);
      for (const assetId of input.assetIds) {
        await assertAssetInWarehouseUnit(assetId, unitId);
      }
      const actor = actorFrom(request);
      const caseItem = await linkWarehouseAssetsToCase(id, input, actor.userId);
      await audit(request, 'warehouse.case.asset.link', 'warehouse_cases', id, {
        assetIds: input.assetIds,
      });
      return warehouseCaseResponseSchema.parse({ case: caseItem });
    },
  );

  app.delete(
    '/cases/:id/assets/:assetId',
    { preHandler: managePermission },
    async (request) => {
      const params = parseInput(
        idParamSchema.extend({ assetId: idParamSchema.shape.id }),
        request.params,
      );
      const { unitId } = getWarehouseUnitContext(request);
      await assertCaseInWarehouseUnit(params.id, unitId);
      await assertAssetInWarehouseUnit(params.assetId, unitId);
      const actor = actorFrom(request);
      const caseItem = await unlinkWarehouseAssetFromCase(
        params.id,
        params.assetId,
        actor.userId,
      );
      await audit(request, 'warehouse.case.asset.unlink', 'warehouse_cases', params.id, {
        assetId: params.assetId,
      });
      return warehouseCaseResponseSchema.parse({ case: caseItem });
    },
  );

  const setCaseQuantityItemHandler = async (request: FastifyRequest) => {
    const { id } = parseInput(idParamSchema, request.params);
    const { unitId } = getWarehouseUnitContext(request);
    await assertCaseInWarehouseUnit(id, unitId);
    const input = parseInput(
      warehouseCaseQuantityItemSetRequestSchema,
      request.body,
    );
    const actor = actorFrom(request);
    const caseItem = await setWarehouseCaseQuantityItem(id, input, actor.userId);
    await audit(
      request,
      'warehouse.case.quantity_item.set',
      'warehouse_cases',
      id,
      {
        equipmentModelId: input.equipmentModelId,
        quantity: input.quantity,
      },
    );
    return warehouseCaseResponseSchema.parse({ case: caseItem });
  };

  app.put(
    '/cases/:id/quantity-items',
    { preHandler: managePermission },
    setCaseQuantityItemHandler,
  );
  app.post(
    '/cases/:id/quantity-items',
    { preHandler: managePermission },
    setCaseQuantityItemHandler,
  );

  app.delete(
    '/cases/:id/quantity-items/:equipmentModelId',
    { preHandler: managePermission },
    async (request) => {
      const params = parseInput(
        idParamSchema.extend({
          equipmentModelId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const { unitId } = getWarehouseUnitContext(request);
      await assertCaseInWarehouseUnit(params.id, unitId);
      const actor = actorFrom(request);
      const caseItem = await deleteWarehouseCaseQuantityItem(
        params.id,
        params.equipmentModelId,
        actor.userId,
      );
      await audit(
        request,
        'warehouse.case.quantity_item.remove',
        'warehouse_cases',
        params.id,
        { equipmentModelId: params.equipmentModelId },
      );
      return warehouseCaseResponseSchema.parse({ case: caseItem });
    },
  );

  // Expedição / listas recebidas da Logística
  app.get('/dispatch/events', { preHandler: readPermission }, async (request) => {
    const query = parseInput(
      warehouseDispatchEventListQuerySchema,
      request.query,
    );
    return warehouseDispatchEventListResponseSchema.parse(
      await listWarehouseDispatchEvents(query),
    );
  });

  app.get(
    '/dispatch/events/:eventId',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const auth = getAuthContext(request);
      return warehouseDispatchEventDetailResponseSchema.parse(
        await getWarehouseDispatchEventDetail(
          eventId,
          auth.permissions.includes('equipment:manage'),
        ),
      );
    },
  );

  app.get(
    '/dispatch/events/:eventId/available-units',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const query = parseInput(
        logisticsAvailableUnitsQuerySchema,
        request.query,
      );
      const { unitId } = getWarehouseUnitContext(request);
      return logisticsAvailableUnitsResponseSchema.parse({
        items: await listLogisticsAvailableUnits(eventId, query, unitId),
      });
    },
  );

  app.post(
    '/dispatch/demands/:demandId/allocations',
    { preHandler: managePermission },
    async (request, reply) => {
      const { demandId } = parseInput(
        z.object({ demandId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(
        logisticsAllocationCreateRequestSchema,
        request.body,
      );
      const { unitId } = getWarehouseUnitContext(request);
      await assertPhysicalEntityInWarehouseUnit(
        { assetId: input.assetId, caseId: input.caseId },
        unitId,
      );
      const allocationId = await createLogisticsAllocation(
        demandId,
        input,
        actorFrom(request),
      );
      await audit(request, 'warehouse.dispatch.allocation.create', 'logistics_allocations', allocationId, {
        demandId,
        assetId: input.assetId ?? null,
        caseId: input.caseId ?? null,
        allowIncomplete: input.allowIncomplete,
      });
      return reply
        .code(201)
        .send(logisticsActionResponseSchema.parse({ success: true }));
    },
  );

  app.post(
    '/dispatch/events/:eventId/auto-allocate',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(
        warehouseAutoAllocateRequestSchema,
        request.body ?? {},
      );
      const { unitId } = getWarehouseUnitContext(request);
      const affectedCount = await autoAllocateWarehouseDispatchEvent(
        eventId,
        input,
        actorFrom(request),
        unitId,
      );
      await audit(
        request,
        'warehouse.dispatch.event.auto_allocate',
        'events',
        eventId,
        {
          demandId: input.demandId ?? null,
          affectedCount,
        },
      );
      return logisticsActionResponseSchema.parse({
        success: true,
        affectedCount,
      });
    },
  );

  app.delete(
    '/dispatch/allocations/:allocationId',
    { preHandler: managePermission },
    async (request) => {
      const { allocationId } = parseInput(
        z.object({ allocationId: idParamSchema.shape.id }),
        request.params,
      );
      const { unitId } = getWarehouseUnitContext(request);
      await assertAllocationInWarehouseUnit(allocationId, unitId);
      await deleteLogisticsAllocation(allocationId, actorFrom(request));
      await audit(request, 'warehouse.dispatch.allocation.delete', 'logistics_allocations', allocationId, {});
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.post(
    '/dispatch/allocations/:allocationId/checkout',
    { preHandler: managePermission },
    async (request) => {
      const { allocationId } = parseInput(
        z.object({ allocationId: idParamSchema.shape.id }),
        request.params,
      );
      const { unitId } = getWarehouseUnitContext(request);
      await assertAllocationInWarehouseUnit(allocationId, unitId);
      await checkoutLogisticsAllocation(allocationId, actorFrom(request));
      await audit(request, 'warehouse.dispatch.allocation.checkout', 'logistics_allocations', allocationId, {});
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.post(
    '/dispatch/events/:eventId/checkout-all',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const affectedCount = await checkoutLogisticsEvent(
        eventId,
        actorFrom(request),
      );
      await audit(request, 'warehouse.dispatch.event.checkout_all', 'events', eventId, {
        affectedCount,
      });
      return logisticsActionResponseSchema.parse({
        success: true,
        affectedCount,
      });
    },
  );

  app.post(
    '/dispatch/allocations/:allocationId/checkin',
    { preHandler: managePermission },
    async (request) => {
      const { allocationId } = parseInput(
        z.object({ allocationId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(logisticsCheckinRequestSchema, request.body ?? {});
      const { unitId } = getWarehouseUnitContext(request);
      await assertAllocationInWarehouseUnit(allocationId, unitId);
      await checkinLogisticsAllocation(
        allocationId,
        input,
        actorFrom(request),
      );
      await audit(request, 'warehouse.dispatch.allocation.checkin', 'logistics_allocations', allocationId, {
        damagedChildren: input.damagedChildren.map((child) => child.allocationId),
      });
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );

  app.post(
    '/dispatch/events/:eventId/checkin-all',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const affectedCount = await checkinLogisticsEvent(
        eventId,
        actorFrom(request),
      );
      await audit(request, 'warehouse.dispatch.event.checkin_all', 'events', eventId, {
        affectedCount,
      });
      return logisticsActionResponseSchema.parse({
        success: true,
        affectedCount,
      });
    },
  );

  app.post(
    '/dispatch/allocations/:allocationId/damage',
    { preHandler: managePermission },
    async (request) => {
      const { allocationId } = parseInput(
        z.object({ allocationId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(logisticsDamageRequestSchema, request.body);
      const { unitId } = getWarehouseUnitContext(request);
      await assertAllocationInWarehouseUnit(allocationId, unitId);
      await registerLogisticsDamage(allocationId, input, actorFrom(request));
      await audit(request, 'warehouse.dispatch.allocation.damage', 'logistics_allocations', allocationId, {
        damageNotes: input.damageNotes,
      });
      return logisticsActionResponseSchema.parse({ success: true });
    },
  );


  app.post(
    '/dispatch/demands/:demandId/bulk-checkout',
    { preHandler: managePermission },
    async (request) => {
      const { demandId } = parseInput(
        z.object({ demandId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(
        warehouseBulkCheckoutRequestSchema,
        request.body,
      );
      const response = await bulkCheckoutDemand(
        demandId,
        input,
        actorFrom(request),
      );
      await audit(
        request,
        'warehouse.dispatch.bulk_checkout',
        'logistics_demands',
        demandId,
        {
          checkedOutQuantity: input.checkedOutQuantity,
        },
      );
      return warehouseBulkCheckoutResponseSchema.parse(response);
    },
  );

  app.post(
    '/dispatch/demands/:demandId/bulk-checkin',
    { preHandler: managePermission },
    async (request) => {
      const { demandId } = parseInput(
        z.object({ demandId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(
        warehouseBulkCheckinRequestSchema,
        request.body,
      );
      const response = await bulkCheckinDemand(
        demandId,
        input,
        actorFrom(request),
      );
      await audit(
        request,
        'warehouse.dispatch.bulk_checkin',
        'logistics_demands',
        demandId,
        {
          checkedInQuantity: input.checkedInQuantity,
          damagedOrMissingQuantity: input.damagedOrMissingQuantity,
        },
      );
      return warehouseBulkCheckoutResponseSchema.parse(response);
    },
  );

  app.post(
    '/dispatch/events/:eventId/scan',
    { preHandler: managePermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(warehouseScanRequestSchema, request.body);
      const { unitId } = getWarehouseUnitContext(request);
      const response = await scanWarehouseEvent(
        eventId,
        input,
        actorFrom(request),
        unitId,
      );
      await audit(
        request,
        'warehouse.dispatch.scan',
        'events',
        eventId,
        {
          mode: input.mode,
          code: input.code ?? null,
          assetId: input.assetId ?? null,
          caseId: input.caseId ?? null,
          action: response.action,
        },
      );
      return warehouseScanResponseSchema.parse(response);
    },
  );

  // Listas versionadas de equipamentos (separação / conferência)
  app.get('/equipment-lists', { preHandler: readPermission }, async (request) => {
    const query = parseInput(
      warehouseSeparationListQueueQuerySchema,
      request.query,
    );
    return warehouseSeparationListQueueResponseSchema.parse(
      await listWarehouseSeparationLists(query),
    );
  });

  app.get(
    '/equipment-lists/:listId',
    { preHandler: readPermission },
    async (request) => {
      const { listId } = parseInput(
        z.object({ listId: idParamSchema.shape.id }),
        request.params,
      );
      return warehouseSeparationListDetailSchema.parse(
        await getWarehouseSeparationListDetail(listId),
      );
    },
  );

  app.get(
    '/equipment-lists/:listId/lookup-item',
    { preHandler: readPermission },
    async (request, reply) => {
      const { listId } = parseInput(
        z.object({ listId: idParamSchema.shape.id }),
        request.params,
      );
      const query = parseInput(
        warehouseEquipmentListLookupQuerySchema,
        request.query,
      );
      const { unitId } = getWarehouseUnitContext(request);
      const response = await lookupWarehouseEquipmentListUnit(
        listId,
        query,
        unitId,
      );
      const parsed = warehouseEquipmentListLookupResponseSchema.parse(response);
      if (parsed.status === 'NOT_FOUND') {
        return reply.code(404).send(parsed);
      }
      return parsed;
    },
  );

  app.post(
    '/equipment-lists/:listId/confirm-unit',
    { preHandler: managePermission },
    async (request, reply) => {
      const { listId } = parseInput(
        z.object({ listId: idParamSchema.shape.id }),
        request.params,
      );
      const input = parseInput(
        warehouseEquipmentListConfirmUnitRequestSchema,
        request.body,
      );
      const { unitId } = getWarehouseUnitContext(request);
      const response = await confirmWarehouseEquipmentListUnit(
        listId,
        input,
        actorFrom(request),
        unitId,
      );
      const auth = getAuthContext(request);
      const metadata = getRequestMetadata(request);
      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'warehouse.equipment_list.unit.confirm',
          resource: 'event_equipment_list_item_units',
          resourceId: response.item.id,
          metadata: {
            listId,
            listStatus: response.list.status,
            code: input.code,
            mode: input.mode,
            unitCodes: response.item.separatedUnits.map(
              (unit) => unit.unitCode,
            ),
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );
      return reply.send(
        warehouseEquipmentListUnitMutationResponseSchema.parse(response),
      );
    },
  );

  app.get(
    '/equipment-lists/:listId/items/:itemId/available-items',
    { preHandler: readPermission },
    async (request) => {
      const params = parseInput(
        z.object({
          listId: idParamSchema.shape.id,
          itemId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const { unitId } = getWarehouseUnitContext(request);
      return warehouseEquipmentListAvailableItemsResponseSchema.parse(
        await listAvailableWarehouseEquipmentListItems(
          params.listId,
          params.itemId,
          unitId,
        ),
      );
    },
  );

  app.post(
    '/equipment-lists/:listId/items/:itemId/confirm-selection',
    { preHandler: managePermission },
    async (request) => {
      const params = parseInput(
        z.object({
          listId: idParamSchema.shape.id,
          itemId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const input = parseInput(
        warehouseEquipmentListConfirmSelectionRequestSchema,
        request.body,
      );
      const { unitId } = getWarehouseUnitContext(request);
      const response = await confirmWarehouseEquipmentListSelection(
        params.listId,
        params.itemId,
        input,
        actorFrom(request),
        unitId,
      );
      const auth = getAuthContext(request);
      const metadata = getRequestMetadata(request);
      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'warehouse.equipment_list.selection.confirm',
          resource: 'event_equipment_list_items',
          resourceId: response.item.id,
          metadata: {
            listId: params.listId,
            listStatus: response.list.status,
            confirmedCodes: response.confirmedCodes,
            separatedQty: response.separatedQty,
            remainingQty: response.remainingQty,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );
      return warehouseEquipmentListConfirmSelectionResponseSchema.parse(
        response,
      );
    },
  );

  app.delete(
    '/equipment-lists/:listId/items/:itemId/units/:unitRecordId',
    { preHandler: managePermission },
    async (request) => {
      const params = parseInput(
        z.object({
          listId: idParamSchema.shape.id,
          itemId: idParamSchema.shape.id,
          unitRecordId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const response = await removeWarehouseEquipmentListUnit(
        params.listId,
        params.itemId,
        params.unitRecordId,
        actorFrom(request),
      );
      const auth = getAuthContext(request);
      const metadata = getRequestMetadata(request);
      await recordAudit(
        {
          actorUserId: auth.user.id,
          action: 'warehouse.equipment_list.unit.undo',
          resource: 'event_equipment_list_item_units',
          resourceId: params.unitRecordId,
          metadata: {
            listId: params.listId,
            itemId: params.itemId,
            listStatus: response.list.status,
          },
          ipAddress: metadata.ipAddress,
        },
        request.log,
      );
      return warehouseEquipmentListUnitMutationResponseSchema.parse(response);
    },
  );

  app.post(
    '/equipment-lists/:listId/start-separation',
    { preHandler: managePermission },
    async (request) => {
      const { listId } = parseInput(
        z.object({ listId: idParamSchema.shape.id }),
        request.params,
      );
      const response = await startWarehouseEventEquipmentList(
        listId,
        actorFrom(request),
      );
      await audit(
        request,
        'warehouse.equipment_list.start_separation',
        'event_equipment_lists',
        listId,
        {
          eventId: response.list.eventId,
          listId: response.list.id,
          listNumber: response.list.listNumber,
          status: response.list.status,
        },
      );
      return equipmentListActionResponseSchema.parse(response);
    },
  );

  app.patch(
    '/equipment-lists/:listId/items/:itemId',
    { preHandler: managePermission },
    async (request) => {
      const params = parseInput(
        z.object({
          listId: idParamSchema.shape.id,
          itemId: idParamSchema.shape.id,
        }),
        request.params,
      );
      const input = parseInput(
        warehouseEquipmentListItemUpdateRequestSchema,
        request.body,
      );
      const response = await updateWarehouseEquipmentListItem(
        params.listId,
        params.itemId,
        input,
        actorFrom(request),
      );
      await audit(
        request,
        'warehouse.equipment_list.item.update',
        'event_equipment_list_items',
        params.itemId,
        {
          listId: params.listId,
          isChecked: input.isChecked ?? null,
          processedQuantity: input.processedQuantity ?? null,
          listStatus: response.list.status,
        },
      );
      return warehouseEquipmentListItemUpdateResponseSchema.parse(response);
    },
  );

  app.get(
    '/dispatch/events/:eventId/scan-options',
    { preHandler: readPermission },
    async (request) => {
      const { eventId } = parseInput(
        z.object({ eventId: idParamSchema.shape.id }),
        request.params,
      );
      const query = parseInput(
        warehouseScanOptionsQuerySchema,
        request.query,
      );
      const { unitId } = getWarehouseUnitContext(request);
      return warehouseScanOptionsResponseSchema.parse(
        await listWarehouseScanOptions(eventId, query, unitId),
      );
    },
  );

  // Conferência de retorno de equipamentos
  app.get('/return-check/events', { preHandler: readPermission }, async (request) => {
    const query = parseInput(
      warehouseReturnCheckEventsQuerySchema,
      request.query,
    );
    const { unitId } = getWarehouseUnitContext(request);
    return warehouseReturnCheckEventsResponseSchema.parse(
      await listWarehouseReturnCheckEvents(query, unitId),
    );
  });

  app.get('/return-check/items', { preHandler: readPermission }, async (request) => {
    const query = parseInput(
      warehouseReturnCheckItemsQuerySchema,
      request.query,
    );
    const { unitId } = getWarehouseUnitContext(request);
    return warehouseReturnCheckItemsResponseSchema.parse(
      await listWarehouseReturnCheckItems(query, unitId),
    );
  });

  app.get('/return-check/lookup', { preHandler: readPermission }, async (request) => {
    const query = parseInput(
      warehouseReturnCheckLookupQuerySchema,
      request.query,
    );
    const { unitId } = getWarehouseUnitContext(request);
    return warehouseReturnCheckLookupResponseSchema.parse(
      await lookupWarehouseReturnCheckItem(query, unitId),
    );
  });

  app.post(
    '/return-check/confirm',
    { preHandler: managePermission },
    async (request, reply) => {
      const input = parseInput(
        warehouseReturnCheckConfirmRequestSchema,
        request.body,
      );
      const { unitId } = getWarehouseUnitContext(request);
      const response = await confirmWarehouseReturnCheck(
        input,
        actorFrom(request),
        unitId,
      );
      await audit(request, 'warehouse.return_check.confirmed', 'warehouse_return_checks', response.check.id, {
        eventId: response.check.eventId,
        allocationId: response.check.allocationId,
        equipmentModelId: response.check.equipmentModelId,
        quantity: response.check.quantity,
        targetType: response.check.targetType,
        itemCode: response.check.itemCode,
        itemName: response.check.itemName,
        mode: response.check.mode,
        outcome: response.check.outcome,
        notes: response.check.notes,
        maintenanceOrderId: response.maintenanceOrder?.id ?? null,
      });
      if (response.maintenanceOrder) {
        await audit(request, 'warehouse.maintenance.opened', 'warehouse_maintenance_orders', response.maintenanceOrder.id, {
          targetType: response.maintenanceOrder.targetType,
          equipmentModelId: response.maintenanceOrder.equipmentModelId,
          quantity: response.maintenanceOrder.quantity,
          itemCode: response.maintenanceOrder.itemCode,
          itemName: response.maintenanceOrder.itemName,
          orderCode: response.maintenanceOrder.orderCode,
          sourceEventId: response.maintenanceOrder.sourceEventId,
          returnCheckId: response.maintenanceOrder.returnCheckId,
          reportedNotes: response.maintenanceOrder.reportedNotes,
        });
        await audit(request, 'maintenance.order.created', 'warehouse_maintenance_orders', response.maintenanceOrder.id, {
          orderCode: response.maintenanceOrder.orderCode,
          origin: response.maintenanceOrder.origin,
          targetType: response.maintenanceOrder.targetType,
          equipmentModelId: response.maintenanceOrder.equipmentModelId,
          quantity: response.maintenanceOrder.quantity,
          itemCode: response.maintenanceOrder.itemCode,
          sourceEventId: response.maintenanceOrder.sourceEventId,
          returnCheckId: response.maintenanceOrder.returnCheckId,
        });
      }
      return reply.send(
        warehouseReturnCheckConfirmResponseSchema.parse(response),
      );
    },
  );

  app.get('/return-check/history', { preHandler: readPermission }, async (request) => {
    const query = parseInput(
      warehouseReturnCheckHistoryQuerySchema,
      request.query,
    );
    return warehouseReturnCheckHistoryResponseSchema.parse(
      await listWarehouseReturnCheckHistory(query),
    );
  });

  // Mídia autenticada
  app.get('/media/:filename', { preHandler: catalogReadPermission }, async (request, reply) => {
    const { filename } = parseInput(mediaParamsSchema, request.params);
    const absolutePath = resolveWarehouseMediaPath(filename);

    try {
      await access(absolutePath);
    } catch {
      throw new HttpError(
        404,
        'WAREHOUSE_MEDIA_NOT_FOUND',
        'Mídia não encontrada.',
      );
    }

    reply
      .header('Content-Type', 'image/webp')
      .header('Cache-Control', 'private, max-age=3600')
      .header('X-Content-Type-Options', 'nosniff');
    return reply.send(createReadStream(absolutePath));
  });
};
