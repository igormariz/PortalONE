import type {
  WarehouseEquipmentMode,
  WarehouseEquipmentModelsBulkBlockedModel,
  WarehouseEquipmentModelsBulkConvertibleModel,
  WarehouseEquipmentModelsBulkGeneratedCode,
  WarehouseEquipmentModelsBulkUpdateRequest,
  WarehouseEquipmentModelsBulkUpdateResponse,
} from '@portalone/shared';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  eventEquipmentListItems,
  eventEquipmentLists,
  eventEquipmentListItemUnits,
  events,
  logisticsAllocations,
  logisticsDemands,
  warehouseAssetHistory,
  warehouseAssets,
  warehouseBundleItems,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCases,
  warehouseItemModels,
  warehouseMaintenanceOrders,
  warehouseReturnChecks,
} from '../../db/schema/index.js';
import { HttpError } from '../../lib/http-error.js';
import { loadQuantityAvailability } from './warehouse-quantity.service.js';
import {
  getCategoryOrThrow,
  nextWarehouseCodes,
} from './warehouse-shared.service.js';

export type WarehouseConversionBlock = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
};

/**
 * Pure rule builders shared by the single-model update and the bulk update.
 * Keeping the exact messages in one place guarantees the same wording and
 * reason codes in both flows.
 */
export function buildCaseConversionBlock(
  compositionRows: Array<{ id: string; name: string }>,
  linkedCases: Array<{ id: string; caseCode: string }>,
): WarehouseConversionBlock | null {
  if (compositionRows.length === 0 && linkedCases.length === 0) return null;

  const reasons: string[] = [];
  const uniqueComposition = [
    ...new Map(compositionRows.map((row) => [row.id, row])).values(),
  ];
  if (uniqueComposition.length > 0) {
    const names = uniqueComposition.slice(0, 3).map((row) => row.name);
    reasons.push(
      `faz parte da composição de ${uniqueComposition.length} modelo(s) de Case${names.length > 0 ? ` (${names.join(', ')})` : ''}`,
    );
  }
  if (linkedCases.length > 0) {
    const codes = linkedCases
      .map((row) => row.caseCode)
      .sort()
      .slice(0, 3);
    reasons.push(
      `possui ${linkedCases.length} Case(s) físico(s) com unidades vinculadas${codes.length > 0 ? ` (${codes.join(', ')})` : ''}`,
    );
  }
  return {
    code: 'MODEL_CONVERSION_BLOCKED_BY_CASE',
    message: `Este modelo não pode ser convertido para controle por quantidade porque ${reasons.join(' e ')}. Desvincule o modelo dos Cases antes de converter.`,
    details: {
      caseModelCount: uniqueComposition.length,
      physicalCaseCount: linkedCases.length,
    },
  };
}

export function buildAllocationConversionBlock(
  activeAllocations: Array<{ eventName: string | null }>,
  separationListIds: string[],
): WarehouseConversionBlock | null {
  if (activeAllocations.length === 0 && separationListIds.length === 0) {
    return null;
  }

  const reasons: string[] = [];
  if (activeAllocations.length > 0) {
    const eventNames = [
      ...new Set(
        activeAllocations
          .map((row) => row.eventName)
          .filter((name): name is string => Boolean(name)),
      ),
    ];
    reasons.push(
      `possui ${activeAllocations.length} unidade(s) alocada(s) ou em campo em evento ainda não devolvida(s)${eventNames.length > 0 ? ` (${eventNames.slice(0, 3).join(', ')})` : ''}`,
    );
  }
  if (separationListIds.length > 0) {
    reasons.push(
      `está em separação em andamento em ${separationListIds.length} lista(s) de equipamentos`,
    );
  }
  return {
    code: 'MODEL_CONVERSION_BLOCKED_BY_ALLOCATION',
    message: `Este modelo não pode ser convertido para controle por quantidade porque ${reasons.join(' e ')}. Finalize a devolução ou a separação antes de converter.`,
    details: {
      activeAllocationsCount: activeAllocations.length,
      activeSeparationListCount: separationListIds.length,
    },
  };
}

export function buildMaintenanceConversionBlock(
  orderCodes: string[],
): WarehouseConversionBlock | null {
  const uniqueCodes = [...new Set(orderCodes)].sort();
  if (uniqueCodes.length === 0) return null;

  return {
    code: 'MODEL_CONVERSION_BLOCKED_BY_MAINTENANCE',
    message: `Este modelo não pode ser convertido para controle por quantidade porque possui ordem(ns) de serviço em aberto: ${uniqueCodes.join(', ')}. Finalize ou cancele a manutenção antes de converter.`,
    details: { maintenanceOrderCodes: uniqueCodes },
  };
}

export function buildEmCaseTrackingBlock(): WarehouseConversionBlock {
  return {
    code: 'MODEL_TRACKING_MODE_LOCKED',
    message:
      'Equipamentos do tipo Em Case exigem controle por código individual no Armazém.',
  };
}

export function buildQuantityToAssetCheckoutBlock(): WarehouseConversionBlock {
  return {
    code: 'MODEL_TRACKING_MODE_LOCKED',
    message:
      'Este modelo possui saídas por quantidade em aberto e não pode passar a ser controlado por código individual.',
  };
}

export function buildQuantityToAssetMaintenanceBlock(
  orderCodes: string[],
): WarehouseConversionBlock {
  const uniqueCodes = [...new Set(orderCodes)].sort();
  return {
    code: 'MODEL_CONVERSION_BLOCKED_BY_MAINTENANCE',
    message:
      uniqueCodes.length > 0
        ? `Este modelo não pode passar a ser controlado por código individual porque possui ordem(ns) de serviço de manutenção por quantidade em aberto: ${uniqueCodes.join(', ')}. Finalize ou cancele a manutenção antes de alterar.`
        : 'Este modelo não pode passar a ser controlado por código individual porque possui manutenção por quantidade em aberto. Finalize ou cancele a manutenção antes de alterar.',
    details: { maintenanceOrderCodes: uniqueCodes },
  };
}

export function buildEquipmentModeChangeBlock(input: {
  existingEquipmentMode: WarehouseEquipmentMode;
  nextEquipmentMode: WarehouseEquipmentMode;
  existingTrackByAsset: boolean;
  compositionCount: number;
  linkedCaseAssetCount: number;
  bundleCount: number;
  activeDemandCount: number;
}): WarehouseConversionBlock | null {
  if (input.existingEquipmentMode === input.nextEquipmentMode) return null;

  if (input.nextEquipmentMode === 'INDIVIDUAL') {
    if (input.compositionCount > 0) {
      return {
        code: 'MODEL_EQUIPMENT_MODE_LOCKED',
        message:
          'Este equipamento faz parte da receita de um ou mais Modelos de Case e não pode ser alterado para Individual.',
      };
    }
    if (input.linkedCaseAssetCount > 0) {
      return {
        code: 'MODEL_EQUIPMENT_MODE_LOCKED',
        message:
          'Existem unidades deste equipamento vinculadas a Cases físicos. Desvincule-as antes de alterar para Individual.',
      };
    }
    return null;
  }

  // INDIVIDUAL -> EM_CASE
  if (!input.existingTrackByAsset) {
    return {
      code: 'MODEL_EQUIPMENT_MODE_LOCKED',
      message:
        'Modelos controlados por quantidade não podem ser alterados para Em Case. Equipamentos em case exigem controle por código individual.',
    };
  }
  if (input.bundleCount > 0) {
    return {
      code: 'MODEL_EQUIPMENT_MODE_LOCKED',
      message:
        'Este equipamento está presente em um ou mais Kits e não pode ser alterado para Em Case. Remova-o dos Kits primeiro.',
    };
  }
  if (input.activeDemandCount > 0) {
    return {
      code: 'MODEL_EQUIPMENT_MODE_LOCKED',
      message:
        'Este equipamento possui reservas avulsas em eventos ativos e não pode ser alterado para Em Case.',
    };
  }
  return null;
}

type ItemModelRow = typeof warehouseItemModels.$inferSelect;

type ModelAssetRow = {
  id: string;
  itemModelId: string;
  caseId: string | null;
  status: string;
};

type ModelEvaluation = {
  model: ItemModelRow;
  blocked: { reasonCode: string; reasonMessage: string } | null;
  converted: boolean;
  nextEquipmentMode: WarehouseEquipmentMode;
  nextTrackByAsset: boolean;
  nextBulkStockQuantity: number;
  nextBulkCode: string | null;
  registeredUnitsCount: number;
  suggestedStockQuantity: number;
  assets: ModelAssetRow[];
};

/**
 * Applies the same changes to many equipment item models in one transaction.
 * All models, assets, Case compositions and logistics links are loaded in
 * batches (no per-model N+1 queries). Conversion blockers and confirmations
 * follow the exact rules of the single-model update.
 */
export async function bulkUpdateWarehouseItemModels(
  input: WarehouseEquipmentModelsBulkUpdateRequest,
  unitId: string,
): Promise<WarehouseEquipmentModelsBulkUpdateResponse> {
  const ids = input.modelIds;
  const changes = input.changes;

  return db.transaction(async (tx) => {
    const lockedModels = await tx
      .select()
      .from(warehouseItemModels)
      .where(inArray(warehouseItemModels.id, ids))
      .orderBy(asc(warehouseItemModels.id))
      .for('update');

    if (
      lockedModels.length !== ids.length ||
      lockedModels.some((model) => model.warehouseId !== unitId)
    ) {
      throw new HttpError(
        403,
        'WAREHOUSE_UNIT_FORBIDDEN',
        'Um ou mais modelos de equipamento não existem ou não pertencem à unidade ativa do Armazém.',
      );
    }

    if (changes.categoryId) {
      await getCategoryOrThrow(tx, changes.categoryId);
    }

    const orderIndex = new Map(ids.map((id, index) => [id, index]));
    const models = [...lockedModels].sort(
      (left, right) =>
        (orderIndex.get(left.id) ?? 0) - (orderIndex.get(right.id) ?? 0),
    );
    const modelIds = models.map((model) => model.id);

    const [
      assets,
      compositionRows,
      bundleCountRows,
      activeDemandRows,
      quantityAvailability,
    ] = await Promise.all([
      tx
        .select({
          id: warehouseAssets.id,
          itemModelId: warehouseAssets.itemModelId,
          caseId: warehouseAssets.caseId,
          status: warehouseAssets.status,
        })
        .from(warehouseAssets)
        .where(
          and(
            inArray(warehouseAssets.itemModelId, modelIds),
            eq(warehouseAssets.warehouseId, unitId),
          ),
        )
        .orderBy(asc(warehouseAssets.id))
        .for('update'),
      tx
        .select({
          itemModelId: warehouseCaseModelItems.itemModelId,
          id: warehouseCaseModels.id,
          name: warehouseCaseModels.name,
        })
        .from(warehouseCaseModelItems)
        .innerJoin(
          warehouseCaseModels,
          eq(warehouseCaseModels.id, warehouseCaseModelItems.caseModelId),
        )
        .where(inArray(warehouseCaseModelItems.itemModelId, modelIds)),
      tx
        .select({
          itemModelId: warehouseBundleItems.itemModelId,
          value: count(),
        })
        .from(warehouseBundleItems)
        .where(inArray(warehouseBundleItems.itemModelId, modelIds))
        .groupBy(warehouseBundleItems.itemModelId),
      tx
        .select({
          itemModelId: logisticsDemands.itemModelId,
          value: count(),
        })
        .from(logisticsDemands)
        .innerJoin(events, eq(events.id, logisticsDemands.eventId))
        .where(
          and(
            inArray(logisticsDemands.itemModelId, modelIds),
            sql`${events.status} not in ('FINALIZADO', 'CANCELADO')`,
          ),
        )
        .groupBy(logisticsDemands.itemModelId),
      loadQuantityAvailability(tx, modelIds),
    ]);

    const assetsByModel = new Map<string, ModelAssetRow[]>();
    for (const asset of assets) {
      const list = assetsByModel.get(asset.itemModelId) ?? [];
      list.push(asset);
      assetsByModel.set(asset.itemModelId, list);
    }

    const linkedCaseIds = [
      ...new Set(
        assets
          .map((asset) => asset.caseId)
          .filter((caseId): caseId is string => Boolean(caseId)),
      ),
    ];
    const linkedCaseRows =
      linkedCaseIds.length > 0
        ? await tx
            .select({
              id: warehouseCases.id,
              caseCode: warehouseCases.caseCode,
            })
            .from(warehouseCases)
            .where(inArray(warehouseCases.id, linkedCaseIds))
        : [];
    const linkedCaseCodeById = new Map(
      linkedCaseRows.map((row) => [row.id, row.caseCode]),
    );

    const compositionByModel = new Map<
      string,
      Array<{ id: string; name: string }>
    >();
    for (const row of compositionRows) {
      const list = compositionByModel.get(row.itemModelId) ?? [];
      list.push({ id: row.id, name: row.name });
      compositionByModel.set(row.itemModelId, list);
    }

    const bundleCountByModel = new Map<string, number>();
    for (const row of bundleCountRows) {
      if (row.itemModelId) {
        bundleCountByModel.set(row.itemModelId, Number(row.value ?? 0));
      }
    }

    const activeDemandCountByModel = new Map<string, number>();
    for (const row of activeDemandRows) {
      if (row.itemModelId) {
        activeDemandCountByModel.set(row.itemModelId, Number(row.value ?? 0));
      }
    }

    const assetIds = assets.map((asset) => asset.id);
    const assetModelId = new Map(
      assets.map((asset) => [asset.id, asset.itemModelId]),
    );

    let activeAllocations: Array<{
      assetId: string | null;
      eventName: string | null;
    }> = [];
    let separationRows: Array<{
      equipmentUnitId: string | null;
      listId: string;
    }> = [];
    let openAssetOrders: Array<{
      assetId: string | null;
      orderCode: string;
    }> = [];

    if (assetIds.length > 0) {
      [activeAllocations, separationRows, openAssetOrders] =
        await Promise.all([
          tx
            .select({
              assetId: logisticsAllocations.assetId,
              eventName: events.name,
            })
            .from(logisticsAllocations)
            .innerJoin(events, eq(events.id, logisticsAllocations.eventId))
            .where(
              and(
                inArray(logisticsAllocations.assetId, assetIds),
                inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO']),
              ),
            ),
          tx
            .select({
              equipmentUnitId: eventEquipmentListItemUnits.equipmentUnitId,
              listId: eventEquipmentLists.id,
            })
            .from(eventEquipmentListItemUnits)
            .innerJoin(
              eventEquipmentListItems,
              eq(
                eventEquipmentListItems.id,
                eventEquipmentListItemUnits.listItemId,
              ),
            )
            .innerJoin(
              eventEquipmentLists,
              eq(eventEquipmentLists.id, eventEquipmentListItems.listId),
            )
            .where(
              and(
                inArray(eventEquipmentListItemUnits.equipmentUnitId, assetIds),
                inArray(eventEquipmentLists.status, [
                  'SENT',
                  'IN_SEPARATION',
                ]),
              ),
            ),
          tx
            .select({
              assetId: warehouseMaintenanceOrders.assetId,
              orderCode: warehouseMaintenanceOrders.orderCode,
            })
            .from(warehouseMaintenanceOrders)
            .where(
              and(
                inArray(warehouseMaintenanceOrders.assetId, assetIds),
                inArray(warehouseMaintenanceOrders.status, [
                  'OPEN',
                  'IN_PROGRESS',
                ]),
              ),
            ),
        ]);
    }

    const allocationsByModel = new Map<
      string,
      Array<{ eventName: string | null }>
    >();
    for (const row of activeAllocations) {
      const modelId = row.assetId ? assetModelId.get(row.assetId) : undefined;
      if (!modelId) continue;
      const list = allocationsByModel.get(modelId) ?? [];
      list.push({ eventName: row.eventName });
      allocationsByModel.set(modelId, list);
    }

    const separationListsByModel = new Map<string, string[]>();
    for (const row of separationRows) {
      const modelId = row.equipmentUnitId
        ? assetModelId.get(row.equipmentUnitId)
        : undefined;
      if (!modelId) continue;
      const list = separationListsByModel.get(modelId) ?? [];
      if (!list.includes(row.listId)) list.push(row.listId);
      separationListsByModel.set(modelId, list);
    }

    const openOrderCodesByModel = new Map<string, string[]>();
    for (const row of openAssetOrders) {
      const modelId = row.assetId ? assetModelId.get(row.assetId) : undefined;
      if (!modelId) continue;
      const list = openOrderCodesByModel.get(modelId) ?? [];
      list.push(row.orderCode);
      openOrderCodesByModel.set(modelId, list);
    }

    const quantityMaintenanceCodesByModel = new Map<string, string[]>();
    if (changes.trackByAsset === true) {
      const rows = await tx
        .select({
          modelId: warehouseMaintenanceOrders.equipmentModelId,
          orderCode: warehouseMaintenanceOrders.orderCode,
        })
        .from(warehouseMaintenanceOrders)
        .where(
          and(
            inArray(warehouseMaintenanceOrders.equipmentModelId, modelIds),
            eq(warehouseMaintenanceOrders.targetType, 'MODEL_QUANTITY'),
            inArray(warehouseMaintenanceOrders.status, [
              'OPEN',
              'IN_PROGRESS',
            ]),
          ),
        );
      for (const row of rows) {
        if (!row.modelId) continue;
        const list = quantityMaintenanceCodesByModel.get(row.modelId) ?? [];
        list.push(row.orderCode);
        quantityMaintenanceCodesByModel.set(row.modelId, list);
      }
    }

    const evaluations: ModelEvaluation[] = models.map((model) => {
      const modelAssets = assetsByModel.get(model.id) ?? [];
      const registeredUnitsCount = modelAssets.length;
      const suggestedStockQuantity = modelAssets.filter(
        (asset) => asset.status !== 'BAIXADO',
      ).length;

      const existingEquipmentMode =
        model.equipmentMode as WarehouseEquipmentMode;
      const nextEquipmentMode =
        changes.equipmentMode ?? existingEquipmentMode;
      const convertToQuantity =
        model.trackByAsset && changes.trackByAsset === false;
      let nextTrackByAsset = model.trackByAsset;
      if (changes.trackByAsset !== undefined) {
        nextTrackByAsset = changes.trackByAsset;
      }
      if (!convertToQuantity && nextEquipmentMode === 'EM_CASE') {
        nextTrackByAsset = true;
      }

      const convertToAsset =
        !model.trackByAsset && nextTrackByAsset && !convertToQuantity;
      const modeChanged = nextEquipmentMode !== existingEquipmentMode;

      const composition = compositionByModel.get(model.id) ?? [];
      const linkedCases = [
        ...new Map(
          modelAssets
            .filter(
              (asset): asset is ModelAssetRow & { caseId: string } =>
                Boolean(asset.caseId),
            )
            .map((asset) => [
              asset.caseId,
              {
                id: asset.caseId,
                caseCode:
                  linkedCaseCodeById.get(asset.caseId) ?? asset.caseId,
              },
            ]),
        ).values(),
      ];
      const linkedCaseAssetCount = modelAssets.filter((asset) =>
        Boolean(asset.caseId),
      ).length;

      let block: WarehouseConversionBlock | null = null;

      if (convertToQuantity) {
        block =
          buildCaseConversionBlock(composition, linkedCases) ??
          buildAllocationConversionBlock(
            allocationsByModel.get(model.id) ?? [],
            separationListsByModel.get(model.id) ?? [],
          ) ??
          buildMaintenanceConversionBlock(
            openOrderCodesByModel.get(model.id) ?? [],
          );
        if (!block && nextEquipmentMode === 'EM_CASE') {
          block = buildEmCaseTrackingBlock();
        }
      } else if (convertToAsset) {
        if (modeChanged) {
          block = buildEquipmentModeChangeBlock({
            existingEquipmentMode,
            nextEquipmentMode,
            existingTrackByAsset: model.trackByAsset,
            compositionCount: composition.length,
            linkedCaseAssetCount,
            bundleCount: bundleCountByModel.get(model.id) ?? 0,
            activeDemandCount: activeDemandCountByModel.get(model.id) ?? 0,
          });
        }
        if (!block) {
          const availability = quantityAvailability.get(model.id);
          const maintenanceCodes =
            quantityMaintenanceCodesByModel.get(model.id) ?? [];
          if (
            (availability?.activeAllocatedUnreturnedQuantity ?? 0) > 0
          ) {
            block = buildQuantityToAssetCheckoutBlock();
          } else if (
            (availability?.activeMaintenanceQuantity ?? 0) > 0 ||
            maintenanceCodes.length > 0
          ) {
            block = buildQuantityToAssetMaintenanceBlock(maintenanceCodes);
          }
        }
      } else if (modeChanged) {
        block = buildEquipmentModeChangeBlock({
          existingEquipmentMode,
          nextEquipmentMode,
          existingTrackByAsset: model.trackByAsset,
          compositionCount: composition.length,
          linkedCaseAssetCount,
          bundleCount: bundleCountByModel.get(model.id) ?? 0,
          activeDemandCount: activeDemandCountByModel.get(model.id) ?? 0,
        });
      }

      let nextBulkStockQuantity: number;
      if (nextTrackByAsset) {
        nextBulkStockQuantity = 0;
      } else if (convertToQuantity) {
        nextBulkStockQuantity =
          changes.stockQuantityMode === 'SET_FIXED'
            ? (changes.fixedStockQuantity ?? 0)
            : suggestedStockQuantity;
      } else {
        nextBulkStockQuantity =
          changes.stockQuantityMode === 'SET_FIXED'
            ? (changes.fixedStockQuantity ?? 0)
            : model.bulkStockQuantity;
      }

      return {
        model,
        blocked: block
          ? { reasonCode: block.code, reasonMessage: block.message }
          : null,
        converted: !block && convertToQuantity,
        nextEquipmentMode,
        nextTrackByAsset,
        nextBulkStockQuantity,
        nextBulkCode: model.bulkCode,
        registeredUnitsCount,
        suggestedStockQuantity,
        assets: modelAssets,
      };
    });

    const blockedModels: WarehouseEquipmentModelsBulkBlockedModel[] =
      evaluations
        .filter((evaluation) => evaluation.blocked)
        .map((evaluation) => ({
          id: evaluation.model.id,
          name: evaluation.model.name,
          reasonCode: evaluation.blocked!.reasonCode,
          reasonMessage: evaluation.blocked!.reasonMessage,
        }));

    const eligibleEvaluations = evaluations.filter(
      (evaluation) => !evaluation.blocked,
    );
    const convertedEvaluations = eligibleEvaluations.filter(
      (evaluation) => evaluation.converted,
    );
    const convertibleModels: WarehouseEquipmentModelsBulkConvertibleModel[] =
      convertedEvaluations.map((evaluation) => ({
        id: evaluation.model.id,
        name: evaluation.model.name,
        registeredUnitsCount: evaluation.registeredUnitsCount,
        suggestedStockQuantity: evaluation.suggestedStockQuantity,
      }));
    const alreadyQuantityModelsCount = eligibleEvaluations.filter(
      (evaluation) =>
        !evaluation.converted && !evaluation.model.trackByAsset,
    ).length;
    const totalIndividualUnitsToDelete = convertibleModels.reduce(
      (total, model) => total + model.registeredUnitsCount,
      0,
    );

    const previewDetails = {
      convertibleModels,
      alreadyQuantityModelsCount,
      totalIndividualUnitsToDelete,
      blockedModels,
    };

    const hasBlocked = blockedModels.length > 0;
    const needsConfirmation =
      totalIndividualUnitsToDelete > 0 || hasBlocked;

    if (!input.confirmConvertToQuantity && needsConfirmation) {
      const parts: string[] = [];
      if (convertibleModels.length > 0) {
        parts.push(
          `${convertibleModels.length} modelo(s) serão convertidos para controle por quantidade (${totalIndividualUnitsToDelete} equipamento(s) individual(is) a excluir).`,
        );
      }
      if (blockedModels.length > 0) {
        parts.push(
          `${blockedModels.length} modelo(s) possuem impedimentos nesta operação.`,
        );
      }
      throw new HttpError(
        409,
        'BULK_MODEL_CONVERSION_CONFIRMATION_REQUIRED',
        parts.join(' ') || 'Confirme a edição em lote para continuar.',
        previewDetails,
      );
    }

    if (hasBlocked) {
      if (input.skipBlockedModels !== true) {
        throw new HttpError(
          409,
          'BULK_MODEL_CONVERSION_BLOCKED',
          `${blockedModels.length} modelo(s) não podem ser alterados nesta operação. Revise os impedimentos ou escolha ignorar os bloqueados.`,
          { ...previewDetails, updatedCount: 0 },
        );
      }
      if (eligibleEvaluations.length === 0) {
        throw new HttpError(
          409,
          'BULK_MODEL_CONVERSION_BLOCKED',
          'Nenhum modelo selecionado pode ser alterado nesta operação porque todos possuem impedimentos.',
          { ...previewDetails, updatedCount: 0 },
        );
      }
    }

    const codeGenerationTargets = eligibleEvaluations.filter(
      (evaluation) => !evaluation.nextTrackByAsset && !evaluation.nextBulkCode,
    );
    const generatedCodeModelIds = new Set(
      codeGenerationTargets.map((evaluation) => evaluation.model.id),
    );
    if (codeGenerationTargets.length > 0) {
      const generated = await nextWarehouseCodes(
        tx,
        codeGenerationTargets.length,
      );
      codeGenerationTargets.forEach((evaluation, index) => {
        const code = generated[index];
        if (!code) {
          throw new HttpError(
            500,
            'WAREHOUSE_CODE_GENERATION_FAILED',
            'Não foi possível gerar o código único do modelo.',
          );
        }
        evaluation.nextBulkCode = code;
      });
    }
    for (const evaluation of eligibleEvaluations) {
      if (!evaluation.nextTrackByAsset && !evaluation.nextBulkCode) {
        throw new HttpError(
          500,
          'WAREHOUSE_CODE_GENERATION_FAILED',
          'Não foi possível gerar o código único do modelo.',
        );
      }
    }

    const assetIdsToDelete = convertedEvaluations.flatMap((evaluation) =>
      evaluation.assets.map((asset) => asset.id),
    );
    const deletedIndividualUnitsCount = assetIdsToDelete.length;

    if (assetIdsToDelete.length > 0) {
      await tx
        .update(warehouseReturnChecks)
        .set({ assetId: null })
        .where(inArray(warehouseReturnChecks.assetId, assetIdsToDelete));
      await tx
        .update(warehouseMaintenanceOrders)
        .set({ assetId: null })
        .where(
          and(
            inArray(warehouseMaintenanceOrders.assetId, assetIdsToDelete),
            inArray(warehouseMaintenanceOrders.status, [
              'RESOLVED',
              'DISCARDED',
            ]),
          ),
        );
      await tx
        .update(logisticsAllocations)
        .set({ assetId: null, updatedAt: new Date() })
        .where(
          and(
            inArray(logisticsAllocations.assetId, assetIdsToDelete),
            inArray(logisticsAllocations.status, [
              'DEVOLVIDO',
              'AVARIADO',
              'CANCELADO',
            ]),
          ),
        );
      await tx
        .update(eventEquipmentListItemUnits)
        .set({ equipmentUnitId: null })
        .where(
          inArray(
            eventEquipmentListItemUnits.equipmentUnitId,
            assetIdsToDelete,
          ),
        );
      await tx
        .delete(warehouseAssetHistory)
        .where(inArray(warehouseAssetHistory.assetId, assetIdsToDelete));
      await tx
        .delete(warehouseAssets)
        .where(inArray(warehouseAssets.id, assetIdsToDelete));
    }

    const now = new Date();
    for (const evaluation of eligibleEvaluations) {
      await tx
        .update(warehouseItemModels)
        .set({
          ...(changes.categoryId !== undefined
            ? { categoryId: changes.categoryId }
            : {}),
          ...(changes.brand !== undefined ? { brand: changes.brand } : {}),
          ...(changes.modelCode !== undefined
            ? { modelCode: changes.modelCode }
            : {}),
          ...(changes.description !== undefined
            ? { description: changes.description }
            : {}),
          ...(changes.weightKg !== undefined
            ? {
                weightKg:
                  changes.weightKg === null
                    ? null
                    : String(changes.weightKg),
              }
            : {}),
          ...(changes.heightCm !== undefined
            ? {
                heightCm:
                  changes.heightCm === null
                    ? null
                    : String(changes.heightCm),
              }
            : {}),
          ...(changes.lengthCm !== undefined
            ? {
                lengthCm:
                  changes.lengthCm === null
                    ? null
                    : String(changes.lengthCm),
              }
            : {}),
          ...(changes.widthCm !== undefined
            ? {
                widthCm:
                  changes.widthCm === null
                    ? null
                    : String(changes.widthCm),
              }
            : {}),
          ...(changes.powerWatts !== undefined
            ? { powerWatts: changes.powerWatts }
            : {}),
          equipmentMode: evaluation.nextEquipmentMode,
          trackByAsset: evaluation.nextTrackByAsset,
          bulkCode: evaluation.nextBulkCode,
          bulkStockQuantity: evaluation.nextBulkStockQuantity,
          updatedAt: now,
        })
        .where(eq(warehouseItemModels.id, evaluation.model.id));
    }

    const generatedCodes: WarehouseEquipmentModelsBulkGeneratedCode[] =
      eligibleEvaluations
        .filter(
          (evaluation) =>
            evaluation.converted ||
            generatedCodeModelIds.has(evaluation.model.id),
        )
        .map((evaluation) => ({
          modelId: evaluation.model.id,
          name: evaluation.model.name,
          code: evaluation.nextBulkCode!,
        }));

    const skippedBlockedModels =
      input.skipBlockedModels === true ? blockedModels : [];

    return {
      updatedCount: eligibleEvaluations.length,
      convertedCount: convertedEvaluations.length,
      deletedIndividualUnitsCount,
      generatedCodes,
      skippedBlockedModels,
    };
  });
}
