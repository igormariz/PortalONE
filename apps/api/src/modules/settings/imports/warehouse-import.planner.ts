import {
  formatWarehouseCode,
  type WarehouseImportDuplicateStrategy,
  type WarehouseImportEntityType,
  type WarehouseImportPreviewRow,
  type WarehouseImportSummary,
  type WarehouseStatus,
} from '@portalone/shared';
import { asc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import {
  logisticsAllocations,
  warehouseAssets,
  warehouseBundleItems,
  warehouseBundles,
  warehouseCaseModelItems,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../../db/schema/index.js';
import {
  addWarehouseHistory,
  advanceWarehouseCodeCounter,
  lockWarehouseCodeSequence,
  nextWarehouseCodes,
  toNullableNumber,
  type WarehouseDb,
} from '../../warehouse/warehouse-shared.service.js';
import {
  recalculateCaseIntegrity,
  WAREHOUSE_STATUS_TRANSITIONS,
} from '../../warehouse/warehouse-state.service.js';
import {
  normalizeImportKey,
  type ParsedWarehouseImportFile,
  type WarehouseImportField,
} from './warehouse-import.parser.js';

type CategoryRow = typeof warehouseCategories.$inferSelect;
type ItemModelRow = typeof warehouseItemModels.$inferSelect;
type CaseModelRow = typeof warehouseCaseModels.$inferSelect;
type CaseRow = typeof warehouseCases.$inferSelect;
type AssetRow = typeof warehouseAssets.$inferSelect;
type CaseModelItemRow = typeof warehouseCaseModelItems.$inferSelect;
type BundleRow = typeof warehouseBundles.$inferSelect;

type ParsedBasicRow = {
  index: number;
  rowNumber: number;
  sheetName?: string;
  rawType: string;
  entityType: WarehouseImportEntityType;
  type: 'CASE' | 'EQUIPAMENTO' | 'KIT' | null;
  code: string | null;
  unitName: string | null;
  warehouseId: string | null;
  name: string;
  categoryName: string;
  categoryProvided: boolean;
  brand: string | null;
  modelCode: string | null;
  quantity: number;
  quantityProvided: boolean;
  stockQuantity: number | null;
  stockQuantityProvided: boolean;
  trackByAsset: boolean;
  trackByAssetProvided: boolean;
  serialNumber: string | null;
  caseRef: string | null;
  notes: string | null;
  status: WarehouseStatus | null;
  statusProvided: boolean;
  kitActive: boolean | null;
  kitItem: string | null;
  kitItemType: 'CASE' | 'EQUIPAMENTO' | null;
  kitItemTypeProvided: boolean;
  weightKg: number | null;
  heightCm: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  errors: string[];
  warnings: string[];
};

export type ImportCategoryRef = {
  key: string;
  existingId: string | null;
  name: string;
  prefix: string;
  color: string;
};

type CaseModelPlan = {
  key: string;
  existing: CaseModelRow | null;
  category: ImportCategoryRef;
  warehouseId: string | null;
  name: string;
  description: string | null;
  tareWeightKg: number | null;
  heightCm: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  shouldUpdate: boolean;
};

type CaseTarget = {
  key: string;
  kind: 'existing' | 'new';
  rowIndex: number | null;
  existingId: string | null;
  existingCode: string | null;
  warehouseId: string | null;
  name: string;
  status: WarehouseStatus;
  caseModelKey: string;
};

type CasePlan = {
  rowIndex: number;
  basic: ParsedBasicRow;
  action: 'CREATE' | 'UPDATE' | 'SKIP';
  category: ImportCategoryRef;
  name: string;
  warehouseId: string | null;
  inputCode: string | null;
  finalCode: string | null;
  existingCase: CaseRow | null;
  status: WarehouseStatus;
  notes: string | null;
  serialNumber: string | null;
  weightKg: number | null;
  heightCm: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  caseModelKey: string;
  target: CaseTarget;
  infoMessages: string[];
};

type ItemModelPlan = {
  key: string;
  existing: ItemModelRow | null;
  category: ImportCategoryRef;
  warehouseId: string | null;
  name: string;
  brand: string | null;
  modelCode: string | null;
  description: string | null;
  weightKg: number | null;
  heightCm: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  trackByAsset: boolean;
  stockQuantity: number;
  stockQuantityProvided: boolean;
  shouldCreate: boolean;
  shouldUpdate: boolean;
};

type ExistingUnitUpdate = {
  asset: AssetRow;
  nextAssetCode: string;
  nextSerialNumber: string | null;
  nextStatus: WarehouseStatus;
  nextNotes: string | null;
  codeChanged: boolean;
  serialChanged: boolean;
  statusChanged: boolean;
  notesChanged: boolean;
  statusProvided: boolean;
  linkTarget: CaseTarget | null;
};

type NewUnitPlan = {
  customCode: string | null;
  serialNumber: string | null;
  status: WarehouseStatus;
  notes: string | null;
  linkTarget: CaseTarget | null;
};

type EquipmentRowPlan = {
  rowIndex: number;
  basic: ParsedBasicRow;
  category: ImportCategoryRef;
  modelKey: string;
  caseTarget: CaseTarget | null;
  action: 'CREATE' | 'UPDATE' | 'SKIP';
  newUnits: NewUnitPlan[];
  existingUpdates: ExistingUnitUpdate[];
  skippedExistingCount: number;
  infoMessages: string[];
};

export type RecipeLinePlan = {
  caseModelKey: string;
  itemModelKey: string;
  expectedQuantity: number;
  mode: 'insert' | 'update';
  existingLineId: string | null;
};

type KitItemTarget =
  | {
      kind: 'CASE';
      existingId: string | null;
      caseModelKey: string | null;
      label: string;
    }
  | {
      kind: 'EQUIPAMENTO';
      existingId: string | null;
      itemModelKey: string | null;
      label: string;
    };

type KitItemPlan = {
  rowIndex: number;
  target: KitItemTarget;
  quantity: number;
  rawRef: string;
  itemType: 'CASE' | 'EQUIPAMENTO';
};

type KitPlan = {
  normalizedName: string;
  name: string;
  description: string | null;
  category: ImportCategoryRef | null;
  isActive: boolean;
  existingBundle: BundleRow | null;
  inputCode: string | null;
  finalCode: string | null;
  action: 'CREATE' | 'UPDATE' | 'SKIP';
  items: KitItemPlan[];
  rowIndexes: number[];
  infoMessages: string[];
};

type KitRowOutcome = {
  action: 'CREATE' | 'UPDATE' | 'SKIP' | 'ERROR';
  messages: string[];
  itemRef: string | null;
  itemType: 'CASE' | 'EQUIPAMENTO' | null;
};

export type WarehouseImportPlan = {
  fileFormat: 'xlsx' | 'csv';
  duplicateStrategy: WarehouseImportDuplicateStrategy;
  perRowMessages: Map<number, string[]>;
  casePlans: CasePlan[];
  caseModelPlans: CaseModelPlan[];
  itemModelPlans: ItemModelPlan[];
  equipmentPlans: EquipmentRowPlan[];
  kitPlans: KitPlan[];
  recipeLines: RecipeLinePlan[];
  modifiedExistingCaseModelIds: string[];
  categoriesToCreate: ImportCategoryRef[];
  caseTargets: CaseTarget[];
  existingCaseCodes: string[];
  existingAssetCodes: string[];
  previewRows: WarehouseImportPreviewRow[];
  summary: WarehouseImportSummary;
};

export async function buildWarehouseImportPlan(
  executor: WarehouseDb,
  parsed: ParsedWarehouseImportFile,
  options: { duplicateStrategy: WarehouseImportDuplicateStrategy },
): Promise<WarehouseImportPlan> {
  const duplicateStrategy = options.duplicateStrategy;
  const basicRows = parsed.rows.map((row, index) => parseBasicRow(row, index));

  const [
    categoryRows,
    warehouseRows,
    itemModelRows,
    caseModelRows,
    caseRows,
    caseModelItemRows,
    assetCodeRows,
    bundleRows,
    allocationRows,
    linkedAssetCaseRows,
  ] = await Promise.all([
    executor.select().from(warehouseCategories),
    executor.select().from(warehouses),
    executor
      .select()
      .from(warehouseItemModels)
      .orderBy(
        asc(warehouseItemModels.createdAt),
        asc(warehouseItemModels.name),
      ),
    executor
      .select()
      .from(warehouseCaseModels)
      .orderBy(
        asc(warehouseCaseModels.createdAt),
        asc(warehouseCaseModels.name),
      ),
    executor
      .select()
      .from(warehouseCases)
      .orderBy(asc(warehouseCases.createdAt), asc(warehouseCases.caseCode)),
    executor.select().from(warehouseCaseModelItems),
    executor
      .select({
        assetCode: warehouseAssets.assetCode,
        itemModelId: warehouseAssets.itemModelId,
        serialNumber: warehouseAssets.serialNumber,
      })
      .from(warehouseAssets),
    executor
      .select()
      .from(warehouseBundles)
      .orderBy(asc(warehouseBundles.createdAt), asc(warehouseBundles.name)),
    executor
      .select({
        caseId: logisticsAllocations.caseId,
        assetId: logisticsAllocations.assetId,
      })
      .from(logisticsAllocations)
      .where(inArray(logisticsAllocations.status, ['ALOCADO', 'RETIRADO'])),
    executor
      .select({ caseId: warehouseAssets.caseId })
      .from(warehouseAssets)
      .where(isNotNull(warehouseAssets.caseId)),
  ]);

  const warehouseById = new Map<string, (typeof warehouseRows)[number]>();
  const warehouseByNormalizedName = new Map<
    string,
    (typeof warehouseRows)[number]
  >();
  for (const row of warehouseRows) {
    warehouseById.set(row.id, row);
    const key = normalizeImportKey(row.name);
    if (key && !warehouseByNormalizedName.has(key)) {
      warehouseByNormalizedName.set(key, row);
    }
  }
  const availableUnitNames = warehouseRows
    .map((row) => row.name)
    .sort((left, right) => left.localeCompare(right, 'pt-BR'))
    .join(', ');
  for (const basic of basicRows) {
    if (!basic.unitName || basic.type === 'KIT') continue;
    const unit = warehouseByNormalizedName.get(
      normalizeImportKey(basic.unitName),
    );
    if (!unit) {
      basic.errors.push(
        `A Unidade "${basic.unitName}" não foi encontrada.${
          availableUnitNames
            ? ` Unidades disponíveis: ${availableUnitNames}.`
            : ' Nenhuma unidade de armazém está cadastrada.'
        }`,
      );
      continue;
    }
    basic.warehouseId = unit.id;
  }

  const activeCaseAllocationIds = new Set<string>();
  const activeAssetAllocationIds = new Set<string>();
  for (const row of allocationRows) {
    if (row.caseId) activeCaseAllocationIds.add(row.caseId);
    if (row.assetId) activeAssetAllocationIds.add(row.assetId);
  }
  const linkedCaseAssetIds = new Set<string>();
  for (const row of linkedAssetCaseRows) {
    if (row.caseId) linkedCaseAssetIds.add(row.caseId);
  }

  const existingCategoryById = new Map<string, CategoryRow>();
  const existingCategoryByNormalizedName = new Map<
    string,
    ImportCategoryRef
  >();
  const usedPrefixes = new Set<string>();
  for (const category of categoryRows) {
    existingCategoryById.set(category.id, category);
    usedPrefixes.add(category.prefix.toUpperCase());
    const key = normalizeImportKey(category.name) || 'geral';
    if (!existingCategoryByNormalizedName.has(key)) {
      existingCategoryByNormalizedName.set(key, {
        key: `E:${category.id}`,
        existingId: category.id,
        name: category.name,
        prefix: category.prefix,
        color: category.color,
      });
    }
  }

  const plannedCategories = new Map<string, ImportCategoryRef>();
  const categoriesToCreate: ImportCategoryRef[] = [];
  const categoryRefByKey = new Map<string, ImportCategoryRef>();

  function resolveCategory(rawName: string): ImportCategoryRef {
    const trimmed = rawName.trim() || 'Geral';
    const normalized = normalizeImportKey(trimmed) || 'geral';
    const existing = existingCategoryByNormalizedName.get(normalized);
    if (existing) {
      categoryRefByKey.set(existing.key, existing);
      return existing;
    }
    const planned = plannedCategories.get(normalized);
    if (planned) return planned;
    const prefix = buildCategoryPrefix(trimmed, usedPrefixes);
    usedPrefixes.add(prefix);
    const ref: ImportCategoryRef = {
      key: `N:${normalized}`,
      existingId: null,
      name: trimmed,
      prefix,
      color: '#f59e0b',
    };
    plannedCategories.set(normalized, ref);
    categoriesToCreate.push(ref);
    categoryRefByKey.set(ref.key, ref);
    return ref;
  }

  const existingItemModelByLookup = new Map<string, ItemModelRow>();
  const existingItemModelLegacyByLookup = new Map<string, ItemModelRow>();
  const existingItemModelByUnitLookup = new Map<string, ItemModelRow>();
  const existingItemModelById = new Map<string, ItemModelRow>();
  for (const row of itemModelRows) {
    existingItemModelById.set(row.id, row);
    const normalizedName = normalizeImportKey(row.name);
    const key = `E:${row.categoryId}|${normalizedName}`;
    if (!existingItemModelByLookup.has(key)) {
      existingItemModelByLookup.set(key, row);
    }
    if (!row.warehouseId && !existingItemModelLegacyByLookup.has(key)) {
      existingItemModelLegacyByLookup.set(key, row);
    }
    if (row.warehouseId) {
      const unitKey = `${row.warehouseId}|${key}`;
      if (!existingItemModelByUnitLookup.has(unitKey)) {
        existingItemModelByUnitLookup.set(unitKey, row);
      }
    }
  }

  function findExistingItemModel(
    category: ImportCategoryRef,
    warehouseId: string | null,
    normalizedName: string,
  ): ItemModelRow | null {
    const key = `${category.key}|${normalizedName}`;
    if (warehouseId) {
      return (
        existingItemModelByUnitLookup.get(`${warehouseId}|${key}`) ??
        existingItemModelLegacyByLookup.get(key) ??
        null
      );
    }
    return existingItemModelByLookup.get(key) ?? null;
  }

  const existingBundleByNormalizedName = new Map<string, BundleRow>();
  const existingBundleByCode = new Map<string, BundleRow>();
  for (const row of bundleRows) {
    const key = normalizeImportKey(row.name);
    if (key && !existingBundleByNormalizedName.has(key)) {
      existingBundleByNormalizedName.set(key, row);
    }
    const codeKey = row.code.toLowerCase();
    if (codeKey && !existingBundleByCode.has(codeKey)) {
      existingBundleByCode.set(codeKey, row);
    }
  }

  const existingCaseModelById = new Map<string, CaseModelRow>();
  const existingCaseModelByLookup = new Map<string, CaseModelRow>();
  const existingCaseModelLegacyByLookup = new Map<string, CaseModelRow>();
  const existingCaseModelByUnitLookup = new Map<string, CaseModelRow>();
  for (const row of caseModelRows) {
    existingCaseModelById.set(row.id, row);
    const key = `E:${row.categoryId}|${normalizeImportKey(row.name)}`;
    if (!existingCaseModelByLookup.has(key)) {
      existingCaseModelByLookup.set(key, row);
    }
    if (!row.warehouseId && !existingCaseModelLegacyByLookup.has(key)) {
      existingCaseModelLegacyByLookup.set(key, row);
    }
    if (row.warehouseId) {
      const unitKey = `${row.warehouseId}|${key}`;
      if (!existingCaseModelByUnitLookup.has(unitKey)) {
        existingCaseModelByUnitLookup.set(unitKey, row);
      }
    }
  }

  function findExistingCaseModel(
    category: ImportCategoryRef,
    warehouseId: string | null,
    normalizedName: string,
  ): CaseModelRow | null {
    const key = `${category.key}|${normalizedName}`;
    if (warehouseId) {
      return (
        existingCaseModelByUnitLookup.get(`${warehouseId}|${key}`) ??
        existingCaseModelLegacyByLookup.get(key) ??
        null
      );
    }
    return existingCaseModelByLookup.get(key) ?? null;
  }

  const existingCaseByCode = new Map<string, CaseRow>();
  const existingCasesByModel = new Map<string, CaseRow[]>();
  for (const row of caseRows) {
    const lowerCode = row.caseCode.toLowerCase();
    if (!existingCaseByCode.has(lowerCode)) {
      existingCaseByCode.set(lowerCode, row);
    }
    const list = existingCasesByModel.get(row.caseModelId) ?? [];
    list.push(row);
    existingCasesByModel.set(row.caseModelId, list);
  }

  const existingAssetCodeOwner = new Map<
    string,
    (typeof assetCodeRows)[number]
  >();
  for (const row of assetCodeRows) {
    const lowerCode = row.assetCode.toLowerCase();
    if (!existingAssetCodeOwner.has(lowerCode)) {
      existingAssetCodeOwner.set(lowerCode, row);
    }
  }

  const existingCodeOwner = (
    code: string,
  ): 'CASE' | 'EQUIPAMENTO' | 'KIT' | null => {
    const key = code.toLowerCase();
    if (existingCaseByCode.has(key)) return 'CASE';
    if (existingAssetCodeOwner.has(key)) return 'EQUIPAMENTO';
    if (existingBundleByCode.has(key)) return 'KIT';
    return null;
  };

  const existingCaseRecipeByKey = new Map<string, CaseModelItemRow>();
  for (const row of caseModelItemRows) {
    existingCaseRecipeByKey.set(
      `E:${row.caseModelId}|E:${row.itemModelId}`,
      row,
    );
  }

  const caseModelPlans = new Map<string, CaseModelPlan>();
  const caseModelPlanList: CaseModelPlan[] = [];
  const casePlansByRow = new Map<number, CasePlan>();
  const casePlanList: CasePlan[] = [];
  const caseTargetsByKey = new Map<string, CaseTarget>();
  const caseTargetsByCode = new Map<string, CaseTarget>();
  const caseTargetsByName = new Map<string, CaseTarget[]>();
  const caseTargetList: CaseTarget[] = [];
  const perRowMessages = new Map<number, string[]>();

  function registerCaseTarget(target: CaseTarget): CaseTarget {
    if (!caseTargetsByKey.has(target.key)) {
      caseTargetsByKey.set(target.key, target);
      caseTargetList.push(target);
    }
    return target;
  }

  function getOrCreateCaseModelPlan(
    existingModel: CaseModelRow | null,
    category: ImportCategoryRef,
    basic: Pick<
      ParsedBasicRow,
      'name' | 'notes' | 'weightKg' | 'heightCm' | 'lengthCm' | 'widthCm'
    >,
    warehouseId: string | null,
  ): CaseModelPlan {
    const key = existingModel
      ? `CM:E:${existingModel.id}`
      : `CM:N:${category.key}|${normalizeImportKey(basic.name)}`;
    const current = caseModelPlans.get(key);
    if (current) return current;

    const plan: CaseModelPlan = existingModel
      ? {
          key,
          existing: existingModel,
          category: {
            key: `E:${existingModel.categoryId}`,
            existingId: existingModel.categoryId,
            name:
              existingCategoryById.get(existingModel.categoryId)?.name ??
              category.name,
            prefix:
              existingCategoryById.get(existingModel.categoryId)?.prefix ??
              category.prefix,
            color:
              existingCategoryById.get(existingModel.categoryId)?.color ??
              category.color,
          },
          warehouseId: existingModel.warehouseId ?? warehouseId,
          name: existingModel.name,
          description: existingModel.description,
          tareWeightKg: toNullableNumber(existingModel.tareWeightKg),
          heightCm: toNullableNumber(existingModel.heightCm),
          lengthCm: toNullableNumber(existingModel.lengthCm),
          widthCm: toNullableNumber(existingModel.widthCm),
          shouldUpdate: false,
        }
      : {
          key,
          existing: null,
          category,
          warehouseId,
          name: basic.name,
          description: basic.notes,
          tareWeightKg: basic.weightKg,
          heightCm: basic.heightCm,
          lengthCm: basic.lengthCm,
          widthCm: basic.widthCm,
          shouldUpdate: false,
        };

    caseModelPlans.set(key, plan);
    caseModelPlanList.push(plan);
    return plan;
  }

  function updateCaseModelPlanFields(
    plan: CaseModelPlan,
    category: ImportCategoryRef,
    basic: ParsedBasicRow,
  ): void {
    plan.shouldUpdate = true;
    plan.category = category;
    if (basic.warehouseId) plan.warehouseId = basic.warehouseId;
    plan.name = basic.name;
    if (basic.notes !== null) plan.description = basic.notes;
    if (basic.weightKg !== null) plan.tareWeightKg = basic.weightKg;
    if (basic.heightCm !== null) plan.heightCm = basic.heightCm;
    if (basic.lengthCm !== null) plan.lengthCm = basic.lengthCm;
    if (basic.widthCm !== null) plan.widthCm = basic.widthCm;
  }

  function targetFromExistingCase(caseRow: CaseRow): CaseTarget {
    const cacheKey = `C:${caseRow.id}`;
    const cached = caseTargetsByKey.get(cacheKey);
    if (cached) return cached;

    const modelRow = existingCaseModelById.get(caseRow.caseModelId);
    if (!modelRow) {
      throw new Error('Case model missing for existing case');
    }
    const categoryRow = existingCategoryById.get(modelRow.categoryId);
    if (!categoryRow) {
      throw new Error('Category missing for existing case model');
    }
    const categoryRef: ImportCategoryRef = {
      key: `E:${categoryRow.id}`,
      existingId: categoryRow.id,
      name: categoryRow.name,
      prefix: categoryRow.prefix,
      color: categoryRow.color,
    };
    const caseModelPlan = getOrCreateCaseModelPlan(
      modelRow,
      categoryRef,
      {
        name: modelRow.name,
        notes: caseRow.notes,
        weightKg: null,
        heightCm: null,
        lengthCm: null,
        widthCm: null,
      },
      modelRow.warehouseId ?? caseRow.warehouseId,
    );
    const target: CaseTarget = {
      key: cacheKey,
      kind: 'existing',
      rowIndex: null,
      existingId: caseRow.id,
      existingCode: caseRow.caseCode,
      warehouseId: caseRow.warehouseId ?? modelRow.warehouseId,
      name: modelRow.name,
      status: caseRow.status as WarehouseStatus,
      caseModelKey: caseModelPlan.key,
    };
    return registerCaseTarget(target);
  }

  // ---- Unicidade global de códigos (arquivo + banco) ---------------------
  const seenFileCodes = new Map<
    string,
    {
      type: 'CASE' | 'EQUIPAMENTO' | 'KIT';
      rowNumber: number;
      kitGroupKey?: string;
    }
  >();
  for (const basic of basicRows) {
    if (basic.errors.length > 0 || !basic.code || !basic.type) continue;
    const key = basic.code.toLowerCase();
    const kitGroupKey =
      basic.type === 'KIT' ? normalizeImportKey(basic.name) : undefined;
    const previous = seenFileCodes.get(key);
    if (previous) {
      if (
        basic.type === 'KIT' &&
        previous.type === 'KIT' &&
        previous.kitGroupKey === kitGroupKey
      ) {
        continue;
      }
      basic.errors.push(
        `Código "${basic.code}" repetido no arquivo (já informado na linha ${previous.rowNumber}).`,
      );
      continue;
    }
    seenFileCodes.set(key, {
      type: basic.type,
      rowNumber: basic.rowNumber,
      ...(kitGroupKey ? { kitGroupKey } : {}),
    });
    const owner = existingCodeOwner(basic.code);
    if (owner && owner !== basic.type) {
      basic.errors.push(
        `O código "${basic.code}" já está em uso por um ${
          owner === 'CASE'
            ? 'Case'
            : owner === 'EQUIPAMENTO'
              ? 'Equipamento'
              : 'Kit'
        } no Armazém.`,
      );
    }
  }

  // ---- Casos ------------------------------------------------------------
  for (const basic of basicRows) {
    if (basic.type !== 'CASE' || basic.errors.length > 0) continue;
    const category = resolveCategory(basic.categoryName);

    const existingByCode = basic.code
      ? (existingCaseByCode.get(basic.code.toLowerCase()) ?? null)
      : null;
    let existingCase: CaseRow | null = existingByCode;
    let existingModel: CaseModelRow | null = null;

    if (existingCase) {
      existingModel =
        existingCaseModelById.get(existingCase.caseModelId) ?? null;
      if (!existingModel) {
        basic.errors.push('Modelo de Case vinculado não encontrado.');
        continue;
      }
    } else {
      const foundModel = findExistingCaseModel(
        category,
        basic.warehouseId,
        normalizeImportKey(basic.name),
      );
      existingModel = foundModel;
      if (
        foundModel &&
        basic.warehouseId &&
        foundModel.warehouseId &&
        foundModel.warehouseId !== basic.warehouseId
      ) {
        basic.errors.push(
          `O Modelo de Case "${foundModel.name}" pertence a outra unidade de armazém.`,
        );
        continue;
      }
      if (!basic.code && foundModel) {
        const cases = existingCasesByModel.get(foundModel.id) ?? [];
        if (cases.length > 0) {
          existingCase = cases[0] ?? null;
        }
      }
    }

    let action: 'CREATE' | 'UPDATE' | 'SKIP' = 'CREATE';
    if (existingCase) {
      action = duplicateStrategy === 'SKIP' ? 'SKIP' : 'UPDATE';
    }

    const currentStatus = existingCase
      ? (existingCase.status as WarehouseStatus)
      : null;
    const nextStatus: WarehouseStatus =
      basic.status ?? currentStatus ?? 'DISPONIVEL';

    if (action === 'UPDATE' && existingCase && currentStatus) {
      if (currentStatus === 'BAIXADO') {
        basic.errors.push(
          `O Case ${existingCase.caseCode} está baixado e não pode ser atualizado.`,
        );
        continue;
      }
      if (basic.statusProvided && nextStatus !== currentStatus) {
        if (!WAREHOUSE_STATUS_TRANSITIONS[currentStatus].includes(nextStatus)) {
          basic.errors.push(
            `Transição de status do Case ${existingCase.caseCode} de ${currentStatus} para ${nextStatus} não permitida.`,
          );
          continue;
        }
        if (activeCaseAllocationIds.has(existingCase.id)) {
          basic.errors.push(
            `O Case ${existingCase.caseCode} está alocado ou em campo e não pode ter o status alterado.`,
          );
          continue;
        }
        if (nextStatus === 'BAIXADO' && linkedCaseAssetIds.has(existingCase.id)) {
          basic.errors.push(
            `Desvincule todos os equipamentos do Case ${existingCase.caseCode} antes de dar baixa.`,
          );
          continue;
        }
      }
    }

    const modelPlan = getOrCreateCaseModelPlan(
      existingModel,
      category,
      basic,
      basic.warehouseId ?? existingModel?.warehouseId ?? null,
    );
    if (
      duplicateStrategy === 'UPDATE' &&
      existingModel !== null &&
      action !== 'SKIP'
    ) {
      updateCaseModelPlanFields(modelPlan, category, basic);
    }

    const targetStatus = action === 'SKIP' && currentStatus
      ? currentStatus
      : nextStatus;

    let target: CaseTarget;
    if (existingCase) {
      const existingTargetKey = `C:${existingCase.id}`;
      const existingTarget = caseTargetsByKey.get(existingTargetKey);
      target = existingTarget ?? {
        key: existingTargetKey,
        kind: 'existing',
        rowIndex: basic.index,
        existingId: existingCase.id,
        existingCode: existingCase.caseCode,
        warehouseId: existingCase.warehouseId ?? modelPlan.warehouseId,
        name: basic.name,
        status: targetStatus,
        caseModelKey: modelPlan.key,
      };
      target.rowIndex = basic.index;
      target.name = basic.name;
      target.status = targetStatus;
      target.caseModelKey = modelPlan.key;
      if (!target.warehouseId) target.warehouseId = modelPlan.warehouseId;
      registerCaseTarget(target);
    } else {
      target = registerCaseTarget({
        key: `NC:${basic.index}`,
        kind: 'new',
        rowIndex: basic.index,
        existingId: null,
        existingCode: null,
        warehouseId: basic.warehouseId ?? modelPlan.warehouseId,
        name: basic.name,
        status: targetStatus,
        caseModelKey: modelPlan.key,
      });
    }

    const infoMessages: string[] = [];
    if (action === 'UPDATE') {
      infoMessages.push('Case existente será atualizado.');
    } else if (action === 'SKIP') {
      infoMessages.push('Case existente será ignorado.');
    }

    const casePlan: CasePlan = {
      rowIndex: basic.index,
      basic,
      action,
      category: modelPlan.category,
      name: basic.name,
      warehouseId: basic.warehouseId ?? modelPlan.warehouseId,
      inputCode: basic.code,
      finalCode: existingCase
        ? existingCase.caseCode
        : (basic.code ?? null),
      existingCase,
      status: targetStatus,
      notes: basic.notes,
      serialNumber: basic.serialNumber,
      weightKg: basic.weightKg,
      heightCm: basic.heightCm,
      lengthCm: basic.lengthCm,
      widthCm: basic.widthCm,
      caseModelKey: modelPlan.key,
      target,
      infoMessages,
    };
    casePlansByRow.set(basic.index, casePlan);
    casePlanList.push(casePlan);
    perRowMessages.set(basic.index, infoMessages);

    const codeKey = (existingCase?.caseCode ?? basic.code ?? '').toLowerCase();
    if (codeKey) caseTargetsByCode.set(codeKey, target);
    if (target.kind === 'new' || !basic.code) {
      const nameKey = normalizeImportKey(basic.name);
      const list = caseTargetsByName.get(nameKey) ?? [];
      if (!list.includes(target)) list.push(target);
      caseTargetsByName.set(nameKey, list);
    }
  }

  function resolveCaseTarget(rawRef: string): {
    target: CaseTarget | null;
    error: string | null;
  } {
    const trimmed = rawRef.trim();
    if (!trimmed) return { target: null, error: null };
    const lowerCode = trimmed.toLowerCase();
    const planned = caseTargetsByCode.get(lowerCode);
    if (planned) return { target: planned, error: null };

    const existing = existingCaseByCode.get(lowerCode);
    if (existing) {
      return { target: targetFromExistingCase(existing), error: null };
    }
    const nameKey = normalizeImportKey(trimmed);
    const byName = caseTargetsByName.get(nameKey) ?? [];
    if (byName.length === 1) {
      return { target: byName[0] ?? null, error: null };
    }
    if (byName.length > 1) {
      return {
        target: null,
        error: `A referência "${trimmed}" corresponde a mais de um Case no arquivo.`,
      };
    }
    return {
      target: null,
      error: `O Case "${trimmed}" não foi encontrado no arquivo nem no cadastro do Armazém.`,
    };
  }

  // ---- Equipamentos -----------------------------------------------------
  const equipmentBasicRows = basicRows.filter(
    (row) => row.type === 'EQUIPAMENTO',
  );
  const equipmentCaseTargetByRow = new Map<number, CaseTarget | null>();
  const equipmentCategoryByRow = new Map<number, ImportCategoryRef>();
  const seenEquipmentSerialRows = new Map<string, number>();

  for (const basic of equipmentBasicRows) {
    if (basic.errors.length > 0) continue;
    equipmentCategoryByRow.set(
      basic.index,
      resolveCategory(basic.categoryName),
    );

    if (!basic.trackByAsset) {
      if (basic.code || basic.serialNumber) {
        basic.errors.push(
          'Modelos controlados por quantidade não usam Código individual nem Número de Série. Remova esses campos ou marque o controle por código individual como SIM.',
        );
      }
      if (basic.caseRef) {
        basic.errors.push(
          'Modelos controlados por quantidade não vinculam unidades individuais a Cases pela coluna Código do Case.',
        );
      }
      if (basic.quantityProvided && basic.quantity !== 1) {
        basic.errors.push(
          'Para modelos controlados por quantidade, informe o estoque na coluna Quantidade em Estoque e use Quantidade 1.',
        );
      }
      equipmentCaseTargetByRow.set(basic.index, null);
      if (basic.errors.length > 0) continue;
      continue;
    }

    if (basic.serialNumber) {
      const lower = basic.serialNumber.toLowerCase();
      const previous = seenEquipmentSerialRows.get(lower);
      if (previous !== undefined) {
        basic.errors.push(
          `Número de série "${basic.serialNumber}" repetido no arquivo (já informado na linha ${previous}).`,
        );
        continue;
      }
      seenEquipmentSerialRows.set(lower, basic.rowNumber);
    }

    if (basic.caseRef) {
      const resolved = resolveCaseTarget(basic.caseRef);
      if (resolved.error || !resolved.target) {
        basic.errors.push(
          resolved.error ?? `Case "${basic.caseRef}" não encontrado.`,
        );
        continue;
      }
      if (
        basic.warehouseId &&
        resolved.target.warehouseId &&
        resolved.target.warehouseId !== basic.warehouseId
      ) {
        basic.errors.push(
          `O Case "${basic.caseRef}" pertence a outra unidade de armazém.`,
        );
        continue;
      }
      equipmentCaseTargetByRow.set(basic.index, resolved.target);
    } else {
      equipmentCaseTargetByRow.set(basic.index, null);
    }
  }

  type ModelGroup = {
    key: string;
    existing: ItemModelRow | null;
    category: ImportCategoryRef;
    warehouseId: string | null;
    normalizedName: string;
    trackByAsset: boolean;
    rowIndexes: number[];
  };
  const modelGroups = new Map<string, ModelGroup>();
  const equipmentModelKeyByRow = new Map<number, string>();

  for (const basic of equipmentBasicRows) {
    if (basic.errors.length > 0) continue;
    const category = equipmentCategoryByRow.get(basic.index);
    if (!category) continue;
    const normalizedName = normalizeImportKey(basic.name);
    const existing = findExistingItemModel(
      category,
      basic.warehouseId,
      normalizedName,
    );
    const lookup = `${basic.warehouseId ?? ''}|${category.key}|${normalizedName}`;
    const key = existing ? `IM:E:${existing.id}` : `IM:N:${lookup}`;
    let group = modelGroups.get(key);
    if (!group) {
      group = {
        key,
        existing,
        category,
        warehouseId: basic.warehouseId ?? existing?.warehouseId ?? null,
        normalizedName,
        trackByAsset: basic.trackByAsset,
        rowIndexes: [],
      };
      modelGroups.set(key, group);
    }
    group.rowIndexes.push(basic.index);
    equipmentModelKeyByRow.set(basic.index, group.key);
  }

  // Incompatibilidades de modelo que não dependem de unidades.
  for (const group of modelGroups.values()) {
    const rows = group.rowIndexes
      .map((index) => basicRows[index])
      .filter((row): row is ParsedBasicRow => Boolean(row));
    const trackValues = new Set(rows.map((row) => row.trackByAsset));
    if (trackValues.size > 1) {
      const message =
        'As linhas deste modelo informam formas de controle diferentes (código individual x quantidade). Use a mesma forma para o modelo.';
      for (const row of rows) {
        if (row.errors.length === 0) row.errors.push(message);
      }
      continue;
    }
    if (group.existing) {
      if (group.existing.trackByAsset !== group.trackByAsset) {
        const message = group.existing.trackByAsset
          ? `O modelo "${group.existing.name}" é controlado por código individual e não pode ser importado como quantidade.`
          : `O modelo "${group.existing.name}" é controlado por quantidade e não permite unidades individuais.`;
        for (const row of rows) {
          if (row.errors.length === 0) row.errors.push(message);
        }
        continue;
      }
      if (!group.existing.isActive) {
        const message = `O modelo "${group.existing.name}" está arquivado; reative-o antes de importar.`;
        for (const row of rows) {
          if (row.errors.length === 0) row.errors.push(message);
        }
        continue;
      }
    }
    if (group.trackByAsset) {
      if (group.existing && !group.existing.trackByAsset) {
        // já tratado acima
      }
    }
  }

  const existingModelIdsForAssets = new Set<string>();
  const explicitCodesLower = new Set<string>();
  const explicitSerialsLower = new Set<string>();
  for (const basic of equipmentBasicRows) {
    if (basic.errors.length > 0 || !basic.trackByAsset) continue;
    const category = equipmentCategoryByRow.get(basic.index);
    if (!category) continue;
    const existing = findExistingItemModel(
      category,
      basic.warehouseId,
      normalizeImportKey(basic.name),
    );
    if (existing) existingModelIdsForAssets.add(existing.id);
    if (basic.code) explicitCodesLower.add(basic.code.toLowerCase());
    if (basic.serialNumber) {
      explicitSerialsLower.add(basic.serialNumber.toLowerCase());
    }
  }

  const assetConditions = [];
  if (existingModelIdsForAssets.size > 0) {
    assetConditions.push(
      inArray(warehouseAssets.itemModelId, [...existingModelIdsForAssets]),
    );
  }
  if (explicitCodesLower.size > 0) {
    assetConditions.push(
      inArray(
        sql`lower(${warehouseAssets.assetCode})`,
        [...explicitCodesLower],
      ),
    );
  }
  if (explicitSerialsLower.size > 0) {
    assetConditions.push(
      inArray(
        sql`lower(${warehouseAssets.serialNumber})`,
        [...explicitSerialsLower],
      ),
    );
  }

  const relevantAssets =
    assetConditions.length === 0
      ? []
      : await executor
          .select()
          .from(warehouseAssets)
          .where(or(...assetConditions))
          .orderBy(asc(warehouseAssets.assetCode));

  const assetByCodeLower = new Map<string, AssetRow>();
  const assetBySerialLower = new Map<string, AssetRow>();
  const assetsByModelId = new Map<string, AssetRow[]>();
  const existingLinkedCountByCaseModel = new Map<string, number>();
  for (const asset of relevantAssets) {
    const lowerCode = asset.assetCode.toLowerCase();
    if (!assetByCodeLower.has(lowerCode)) {
      assetByCodeLower.set(lowerCode, asset);
    }
    if (asset.serialNumber) {
      const lowerSerial = asset.serialNumber.toLowerCase();
      if (!assetBySerialLower.has(lowerSerial)) {
        assetBySerialLower.set(lowerSerial, asset);
      }
    }
    const list = assetsByModelId.get(asset.itemModelId) ?? [];
    list.push(asset);
    assetsByModelId.set(asset.itemModelId, list);
    if (asset.caseId) {
      const key = `${asset.caseId}|E:${asset.itemModelId}`;
      existingLinkedCountByCaseModel.set(
        key,
        (existingLinkedCountByCaseModel.get(key) ?? 0) + 1,
      );
    }
  }

  const claimedAssetIds = new Set<string>();
  const equipmentPlansByRow = new Map<number, EquipmentRowPlan>();
  const equipmentPlanList: EquipmentRowPlan[] = [];

  function validateTargetForNewLink(
    target: CaseTarget,
    basic: ParsedBasicRow,
  ): boolean {
    if (
      basic.warehouseId &&
      target.warehouseId &&
      basic.warehouseId !== target.warehouseId
    ) {
      basic.errors.push(
        `O Case "${target.existingCode ?? target.name}" pertence a outra unidade de armazém.`,
      );
      return false;
    }
    if (target.status !== 'DISPONIVEL') {
      basic.errors.push(
        `Somente Cases disponíveis podem receber equipamentos. O Case "${target.existingCode ?? target.name}" está com status ${target.status}.`,
      );
      return false;
    }
    if (
      target.kind === 'existing' &&
      target.existingId &&
      activeCaseAllocationIds.has(target.existingId)
    ) {
      basic.errors.push(
        `O Case ${target.existingCode ?? target.name} está alocado ou em campo e não pode receber equipamentos.`,
      );
      return false;
    }
    return true;
  }

  for (const basic of equipmentBasicRows) {
    if (basic.errors.length > 0 || !basic.trackByAsset) continue;
    const category = equipmentCategoryByRow.get(basic.index);
    if (!category) continue;
    const existingModel = findExistingItemModel(
      category,
      basic.warehouseId,
      normalizeImportKey(basic.name),
    );
    const groupKey =
      equipmentModelKeyByRow.get(basic.index) ??
      (existingModel
        ? `IM:E:${existingModel.id}`
        : `IM:N:${basic.warehouseId ?? ''}|${category.key}|${normalizeImportKey(basic.name)}`);
    const caseTarget = equipmentCaseTargetByRow.get(basic.index) ?? null;

    const newUnits: NewUnitPlan[] = [];
    const existingUpdates: ExistingUnitUpdate[] = [];
    let rowSelected: AssetRow[] = [];
    let skippedExistingCount = 0;
    const infoMessages: string[] = [];
    const rowErrors: string[] = [];

    function prepareNewUnit(
      customCode: string | null,
      serialNumber: string | null,
    ): NewUnitPlan | null {
      const status: WarehouseStatus = basic.status ?? 'DISPONIVEL';
      const linkTarget = caseTarget;
      if (linkTarget) {
        if (status === 'BAIXADO') {
          rowErrors.push(
            'Equipamento baixado não pode ser vinculado a um Case.',
          );
          return null;
        }
        if (!validateTargetForNewLink(linkTarget, basic)) {
          return null;
        }
      }
      return {
        customCode,
        serialNumber,
        status,
        notes: basic.notes,
        linkTarget,
      };
    }

    if (basic.code || basic.serialNumber) {
      const existingByCode = basic.code
        ? (assetByCodeLower.get(basic.code.toLowerCase()) ?? null)
        : null;
      const existingBySerial = basic.serialNumber
        ? (assetBySerialLower.get(basic.serialNumber.toLowerCase()) ?? null)
        : null;

      if (
        existingByCode &&
        existingBySerial &&
        existingByCode.id !== existingBySerial.id
      ) {
        basic.errors.push(
          'O Código e o Número de Série informados pertencem a equipamentos diferentes.',
        );
        continue;
      }

      const existingAsset = existingByCode ?? existingBySerial ?? null;
      if (existingAsset) {
        if (!existingModel || existingAsset.itemModelId !== existingModel.id) {
          basic.errors.push(
            existingByCode
              ? `O Código "${basic.code}" já está vinculado a outro modelo de equipamento.`
              : `O Número de Série "${basic.serialNumber}" já está vinculado a outro modelo de equipamento.`,
          );
          continue;
        }

        if (duplicateStrategy === 'SKIP') {
          skippedExistingCount = 1;
          infoMessages.push('Equipamento existente será ignorado.');
        } else {
          if (existingAsset.status === 'BAIXADO') {
            basic.errors.push(
              `O equipamento ${existingAsset.assetCode} está baixado e não pode ser atualizado.`,
            );
            continue;
          }
          const nextAssetCode = basic.code ?? existingAsset.assetCode;
          const nextSerialNumber = basic.serialNumber ?? existingAsset.serialNumber;
          const nextStatus = (basic.statusProvided
            ? (basic.status ?? existingAsset.status)
            : existingAsset.status) as WarehouseStatus;
          const nextNotes = basic.notes ?? existingAsset.notes;

          if (nextStatus !== existingAsset.status) {
            if (
              !WAREHOUSE_STATUS_TRANSITIONS[
                existingAsset.status as WarehouseStatus
              ].includes(nextStatus as WarehouseStatus)
            ) {
              basic.errors.push(
                `Transição de status do equipamento ${existingAsset.assetCode} de ${existingAsset.status} para ${nextStatus} não permitida.`,
              );
              continue;
            }
            if (activeAssetAllocationIds.has(existingAsset.id)) {
              basic.errors.push(
                `O equipamento ${existingAsset.assetCode} está alocado ou em campo e não pode ter o status alterado.`,
              );
              continue;
            }
            if (nextStatus === 'BAIXADO' && existingAsset.caseId) {
              basic.errors.push(
                `Desvincule o equipamento ${existingAsset.assetCode} do Case antes de dar baixa.`,
              );
              continue;
            }
          }

          let linkTarget: CaseTarget | null = null;
          if (caseTarget) {
            if (existingAsset.caseId) {
              if (
                caseTarget.kind !== 'existing' ||
                caseTarget.existingId !== existingAsset.caseId
              ) {
                basic.errors.push(
                  `O equipamento ${existingAsset.assetCode} já está vinculado a outro Case.`,
                );
                continue;
              }
            } else {
              linkTarget = caseTarget;
              if (nextStatus === 'BAIXADO') {
                basic.errors.push(
                  'Equipamento baixado não pode ser vinculado a um Case.',
                );
                continue;
              }
              if (!validateTargetForNewLink(caseTarget, basic)) continue;
            }
          }

          existingUpdates.push({
            asset: existingAsset,
            nextAssetCode,
            nextSerialNumber,
            nextStatus,
            nextNotes,
            codeChanged: nextAssetCode !== existingAsset.assetCode,
            serialChanged: nextSerialNumber !== existingAsset.serialNumber,
            statusChanged: nextStatus !== existingAsset.status,
            notesChanged: nextNotes !== existingAsset.notes,
            statusProvided: basic.statusProvided,
            linkTarget,
          });
          infoMessages.push('Equipamento existente será atualizado.');
        }
      } else {
        const next = prepareNewUnit(
          basic.code ?? null,
          basic.serialNumber ?? null,
        );
        if (next) newUnits.push(next);
      }
    } else if (existingModel) {
      let eligible: AssetRow[] = [];
      if (caseTarget) {
        if (caseTarget.kind === 'existing' && caseTarget.existingId) {
          eligible = (assetsByModelId.get(existingModel.id) ?? []).filter(
            (asset) =>
              asset.caseId === caseTarget.existingId &&
              !claimedAssetIds.has(asset.id),
          );
        }
      } else {
        eligible = (assetsByModelId.get(existingModel.id) ?? []).filter(
          (asset) => asset.caseId === null && !claimedAssetIds.has(asset.id),
        );
      }

      const selected = eligible.slice(0, basic.quantity);
      const rowUpdates: ExistingUnitUpdate[] = [];

      if (duplicateStrategy === 'SKIP') {
        rowSelected.push(...selected);
        skippedExistingCount += selected.length;
        if (selected.length > 0) {
          infoMessages.push(
            `${selected.length} unidade(s) existente(s) serão ignoradas.`,
          );
        }
      } else {
        for (const asset of selected) {
          if (asset.status === 'BAIXADO') {
            rowErrors.push(
              `O equipamento ${asset.assetCode} está baixado e não pode ser atualizado.`,
            );
            break;
          }
          const nextStatus = (basic.statusProvided
            ? (basic.status ?? asset.status)
            : asset.status) as WarehouseStatus;
          if (nextStatus !== asset.status) {
            if (
              !WAREHOUSE_STATUS_TRANSITIONS[
                asset.status as WarehouseStatus
              ].includes(nextStatus as WarehouseStatus)
            ) {
              rowErrors.push(
                `Transição de status do equipamento ${asset.assetCode} de ${asset.status} para ${nextStatus} não permitida.`,
              );
              break;
            }
            if (activeAssetAllocationIds.has(asset.id)) {
              rowErrors.push(
                `O equipamento ${asset.assetCode} está alocado ou em campo e não pode ter o status alterado.`,
              );
              break;
            }
            if (nextStatus === 'BAIXADO' && asset.caseId) {
              rowErrors.push(
                `Desvincule o equipamento ${asset.assetCode} do Case antes de dar baixa.`,
              );
              break;
            }
          }
          const nextNotes = basic.notes ?? asset.notes;
          rowUpdates.push({
            asset,
            nextAssetCode: asset.assetCode,
            nextSerialNumber: asset.serialNumber,
            nextStatus,
            nextNotes,
            codeChanged: false,
            serialChanged: false,
            statusChanged: nextStatus !== asset.status,
            notesChanged: nextNotes !== asset.notes,
            statusProvided: basic.statusProvided,
            linkTarget: null,
          });
        }
        if (rowErrors.length === 0) {
          rowSelected = [...selected];
          existingUpdates.push(...rowUpdates);
          if (selected.length > 0) {
            infoMessages.push(
              `${selected.length} unidade(s) existente(s) serão atualizadas.`,
            );
          }
        }
      }

      const remaining = basic.quantity - rowSelected.length;
      if (remaining > 0) {
        if (caseTarget && !validateTargetForNewLink(caseTarget, basic)) {
          // erro de vínculo já registrado em basic.errors
        } else {
          for (let unitIndex = 0; unitIndex < remaining; unitIndex += 1) {
            const next = prepareNewUnit(null, null);
            if (next) newUnits.push(next);
          }
        }
      }
    } else {
      for (let unitIndex = 0; unitIndex < basic.quantity; unitIndex += 1) {
        const next = prepareNewUnit(null, null);
        if (next) newUnits.push(next);
      }
    }

    if (rowErrors.length > 0) {
      basic.errors.push(...rowErrors);
      continue;
    }
    if (basic.errors.length > 0) continue;

    for (const asset of rowSelected) claimedAssetIds.add(asset.id);

    let action: 'CREATE' | 'UPDATE' | 'SKIP';
    if (newUnits.length > 0 && existingUpdates.length === 0) {
      action = 'CREATE';
    } else if (newUnits.length === 0 && existingUpdates.length > 0) {
      action = 'UPDATE';
    } else if (newUnits.length > 0 && existingUpdates.length > 0) {
      action = 'UPDATE';
    } else if (skippedExistingCount > 0) {
      action = 'SKIP';
    } else {
      action = 'CREATE';
    }

    const plan: EquipmentRowPlan = {
      rowIndex: basic.index,
      basic,
      category,
      modelKey: groupKey,
      caseTarget,
      action,
      newUnits,
      existingUpdates,
      skippedExistingCount,
      infoMessages,
    };
    equipmentPlansByRow.set(basic.index, plan);
    equipmentPlanList.push(plan);
    perRowMessages.set(basic.index, infoMessages);
  }

  // ---- Finaliza planos de modelos de equipamento ------------------------
  const itemModelPlanByKey = new Map<string, ItemModelPlan>();
  const itemModelPlanList: ItemModelPlan[] = [];
  const quantityRowOutcomes = new Map<
    number,
    {
      modelKey: string;
      action: 'CREATE' | 'UPDATE' | 'SKIP';
      messages: string[];
    }
  >();

  for (const group of modelGroups.values()) {
    const groupRows = group.rowIndexes
      .map((index) => basicRows[index])
      .filter((row): row is ParsedBasicRow => Boolean(row));
    const validBasics = groupRows.filter((row) => row.errors.length === 0);
    if (validBasics.length === 0) continue;

    let brand: string | null = null;
    let modelCode: string | null = null;
    let description: string | null = null;
    let weightKg: number | null = null;
    let heightCm: number | null = null;
    let lengthCm: number | null = null;
    let widthCm: number | null = null;
    for (const basic of validBasics) {
      brand ??= basic.brand;
      modelCode ??= basic.modelCode;
      description ??= basic.notes;
      weightKg ??= basic.weightKg;
      heightCm ??= basic.heightCm;
      lengthCm ??= basic.lengthCm;
      widthCm ??= basic.widthCm;
    }

    let stockQuantityProvided = false;
    let stockQuantity = group.existing?.bulkStockQuantity ?? 0;
    if (!group.trackByAsset) {
      const providedValues = new Set(
        validBasics
          .filter((basic) => basic.stockQuantityProvided)
          .map((basic) => basic.stockQuantity ?? 0),
      );
      if (providedValues.size > 1) {
        const message =
          'As linhas deste modelo informam quantidades em estoque diferentes. Use o mesmo valor para o modelo.';
        for (const basic of validBasics) basic.errors.push(message);
        continue;
      }
      if (providedValues.size === 1) {
        stockQuantityProvided = true;
        stockQuantity = [...providedValues][0] ?? 0;
      }
    }

    const plan: ItemModelPlan = {
      key: group.key,
      existing: group.existing,
      category: group.category,
      warehouseId: group.warehouseId,
      name: validBasics[0]?.name ?? group.normalizedName,
      brand,
      modelCode,
      description,
      weightKg,
      heightCm,
      lengthCm,
      widthCm,
      trackByAsset: group.trackByAsset,
      stockQuantity,
      stockQuantityProvided,
      shouldCreate: group.existing === null,
      shouldUpdate: group.existing !== null && duplicateStrategy === 'UPDATE',
    };
    itemModelPlanByKey.set(plan.key, plan);
    itemModelPlanList.push(plan);

    if (!group.trackByAsset) {
      const action: 'CREATE' | 'UPDATE' | 'SKIP' = plan.existing
        ? duplicateStrategy === 'SKIP'
          ? 'SKIP'
          : 'UPDATE'
        : 'CREATE';
      const messages: string[] = [];
      if (action === 'SKIP') {
        messages.push('Modelo controlado por quantidade existente será ignorado.');
      } else if (action === 'CREATE') {
        messages.push(
          `Modelo controlado por quantidade será criado com ${stockQuantity} unidade(s) em estoque.`,
        );
      } else if (stockQuantityProvided) {
        messages.push(
          `Estoque do modelo controlado por quantidade será atualizado para ${stockQuantity} unidade(s).`,
        );
      } else {
        messages.push('Modelo controlado por quantidade existente será atualizado.');
      }
      for (const basic of groupRows) {
        quantityRowOutcomes.set(basic.index, {
          modelKey: plan.key,
          action,
          messages,
        });
      }
    }
  }

  // ---- Kits de equipamentos --------------------------------------------
  const caseRefIndex = new Map<string, Map<string, KitItemTarget>>();
  const equipmentRefIndex = new Map<string, Map<string, KitItemTarget>>();
  const existingCaseKitTargetById = new Map<string, KitItemTarget>();
  const existingItemKitTargetById = new Map<string, KitItemTarget>();

  function kitTargetIdentity(target: KitItemTarget): string {
    return target.kind === 'CASE'
      ? `CASE:${target.existingId ?? target.caseModelKey}`
      : `EQUIPMENT:${target.existingId ?? target.itemModelKey}`;
  }

  function addKitReference(
    index: Map<string, Map<string, KitItemTarget>>,
    rawReference: string | null | undefined,
    target: KitItemTarget,
  ): void {
    if (!rawReference) return;
    const key = normalizeImportKey(rawReference);
    if (!key) return;
    let bucket = index.get(key);
    if (!bucket) {
      bucket = new Map();
      index.set(key, bucket);
    }
    const identity = kitTargetIdentity(target);
    if (!bucket.has(identity)) bucket.set(identity, target);
  }

  function existingCaseKitTarget(model: CaseModelRow): KitItemTarget {
    const cached = existingCaseKitTargetById.get(model.id);
    if (cached) return cached;
    const target: KitItemTarget = {
      kind: 'CASE',
      existingId: model.id,
      caseModelKey:
        caseModelPlans.get(`CM:E:${model.id}`)?.key ?? `CM:E:${model.id}`,
      label: model.name,
    };
    existingCaseKitTargetById.set(model.id, target);
    return target;
  }

  function existingItemKitTarget(model: ItemModelRow): KitItemTarget {
    const cached = existingItemKitTargetById.get(model.id);
    if (cached) return cached;
    const target: KitItemTarget = {
      kind: 'EQUIPAMENTO',
      existingId: model.id,
      itemModelKey: null,
      label: model.name,
    };
    existingItemKitTargetById.set(model.id, target);
    return target;
  }

  for (const model of caseModelRows) {
    addKitReference(caseRefIndex, model.name, existingCaseKitTarget(model));
  }
  for (const caseRow of caseRows) {
    const model = existingCaseModelById.get(caseRow.caseModelId);
    if (!model) continue;
    addKitReference(
      caseRefIndex,
      caseRow.caseCode,
      existingCaseKitTarget(model),
    );
  }
  for (const plan of casePlanList) {
    const modelPlan = caseModelPlans.get(plan.caseModelKey);
    const target: KitItemTarget = modelPlan?.existing
      ? existingCaseKitTarget(modelPlan.existing)
      : {
          kind: 'CASE',
          existingId: null,
          caseModelKey: plan.caseModelKey,
          label: modelPlan?.name ?? plan.name,
        };
    addKitReference(caseRefIndex, plan.name, target);
    if (modelPlan) addKitReference(caseRefIndex, modelPlan.name, target);
    addKitReference(caseRefIndex, plan.inputCode, target);
    addKitReference(caseRefIndex, plan.existingCase?.caseCode, target);
  }

  const itemKitTargetByPlanKey = new Map<string, KitItemTarget>();
  for (const model of itemModelRows) {
    const target = existingItemKitTarget(model);
    addKitReference(equipmentRefIndex, model.name, target);
    addKitReference(equipmentRefIndex, model.modelCode, target);
  }
  for (const plan of itemModelPlanList) {
    const target: KitItemTarget = plan.existing
      ? existingItemKitTarget(plan.existing)
      : {
          kind: 'EQUIPAMENTO',
          existingId: null,
          itemModelKey: plan.key,
          label: plan.name,
        };
    itemKitTargetByPlanKey.set(plan.key, target);
    addKitReference(equipmentRefIndex, plan.name, target);
    addKitReference(equipmentRefIndex, plan.modelCode, target);
  }
  for (const rowPlan of equipmentPlanList) {
    const target = itemKitTargetByPlanKey.get(rowPlan.modelKey);
    if (!target) continue;
    addKitReference(equipmentRefIndex, rowPlan.basic.code, target);
    addKitReference(equipmentRefIndex, rowPlan.basic.serialNumber, target);
  }
  for (const assetRow of assetCodeRows) {
    const model = existingItemModelById.get(assetRow.itemModelId);
    if (!model) continue;
    const target = existingItemKitTarget(model);
    addKitReference(equipmentRefIndex, assetRow.assetCode, target);
    addKitReference(equipmentRefIndex, assetRow.serialNumber, target);
  }

  const kitRowOutcomes = new Map<number, KitRowOutcome>();
  const kitPlans: KitPlan[] = [];
  const kitGroups = new Map<string, ParsedBasicRow[]>();
  for (const basic of basicRows) {
    if (basic.type !== 'KIT') continue;
    const key = normalizeImportKey(basic.name);
    if (!key) continue;
    const list = kitGroups.get(key) ?? [];
    list.push(basic);
    kitGroups.set(key, list);
  }

  for (const [groupKey, groupRows] of kitGroups) {
    const first = groupRows[0];
    if (!first) continue;
    const groupCodes = new Set(
      groupRows
        .filter((row) => row.errors.length === 0 && row.code)
        .map((row) => row.code as string),
    );
    if (groupCodes.size > 1) {
      const message = `As linhas do kit "${first.name}" informam códigos diferentes. Utilize um único código.`;
      for (const row of groupRows) {
        if (row.errors.length === 0) row.errors.push(message);
      }
    }
    const explicitCode = groupCodes.size === 1 ? [...groupCodes][0] ?? null : null;
    const existingBundle =
      (explicitCode
        ? (existingBundleByCode.get(explicitCode.toLowerCase()) ?? null)
        : null) ??
      existingBundleByNormalizedName.get(groupKey) ??
      null;
    const action: KitPlan['action'] = existingBundle
      ? duplicateStrategy === 'SKIP'
        ? 'SKIP'
        : 'UPDATE'
      : 'CREATE';
    const finalCode =
      action === 'SKIP'
        ? (existingBundle?.code ?? explicitCode ?? null)
        : (explicitCode ?? existingBundle?.code ?? null);

    let category: ImportCategoryRef | null = null;
    for (const row of groupRows) {
      if (row.categoryProvided) {
        category = resolveCategory(row.categoryName);
        break;
      }
    }
    const description = groupRows.find((row) => row.notes !== null)?.notes ?? null;
    const statusRow = groupRows.find((row) => row.statusProvided);
    const isActive = statusRow
      ? Boolean(statusRow.kitActive)
      : (existingBundle?.isActive ?? true);

    const rowItemPlans = new Map<number, KitItemPlan>();
    const seenTargets = new Map<string, number>();

    for (const basic of groupRows) {
      if (basic.errors.length > 0) continue;
      if (!basic.kitItem) {
        if (groupRows.length > 1) {
          basic.errors.push(
            `Informe o Item do Kit nesta linha ou remova a linha sem item do kit "${basic.name}".`,
          );
        }
        continue;
      }
      const refKey = normalizeImportKey(basic.kitItem);
      const caseMatches = caseRefIndex.get(refKey);
      const equipmentMatches = equipmentRefIndex.get(refKey);
      let target: KitItemTarget | null = null;

      if (basic.kitItemType === 'CASE') {
        if (!caseMatches || caseMatches.size === 0) {
          basic.errors.push(
            `Item do kit "${basic.kitItem}" não foi encontrado como Case no arquivo nem no cadastro do Armazém.`,
          );
        } else if (caseMatches.size > 1) {
          basic.errors.push(
            `A referência "${basic.kitItem}" corresponde a mais de um Case. Utilize um código único.`,
          );
        } else {
          target = [...caseMatches.values()][0] ?? null;
        }
      } else if (basic.kitItemType === 'EQUIPAMENTO') {
        if (!equipmentMatches || equipmentMatches.size === 0) {
          basic.errors.push(
            `Item do kit "${basic.kitItem}" não foi encontrado como Equipamento no arquivo nem no cadastro do Armazém.`,
          );
        } else if (equipmentMatches.size > 1) {
          basic.errors.push(
            `A referência "${basic.kitItem}" corresponde a mais de um Equipamento. Utilize um código único.`,
          );
        } else {
          target = [...equipmentMatches.values()][0] ?? null;
        }
      } else {
        const hasCase = Boolean(caseMatches?.size);
        const hasEquipment = Boolean(equipmentMatches?.size);
        if (hasCase && hasEquipment) {
          basic.errors.push(
            `A referência "${basic.kitItem}" é ambígua entre Case e Equipamento. Informe o Tipo do Item (CASE ou EQUIPAMENTO).`,
          );
        } else if (hasCase && caseMatches) {
          if (caseMatches.size > 1) {
            basic.errors.push(
              `A referência "${basic.kitItem}" corresponde a mais de um Case. Utilize um código único.`,
            );
          } else {
            target = [...caseMatches.values()][0] ?? null;
          }
        } else if (hasEquipment && equipmentMatches) {
          if (equipmentMatches.size > 1) {
            basic.errors.push(
              `A referência "${basic.kitItem}" corresponde a mais de um Equipamento. Utilize um código único.`,
            );
          } else {
            target = [...equipmentMatches.values()][0] ?? null;
          }
        } else {
          basic.errors.push(
            `Item do kit "${basic.kitItem}" não encontrado no arquivo nem no cadastro do Armazém.`,
          );
        }
      }

      if (!target) continue;
      const identity = kitTargetIdentity(target);
      const previousRow = seenTargets.get(identity);
      if (previousRow !== undefined) {
        basic.errors.push(
          `Item repetido no kit "${basic.name}": "${basic.kitItem}" aponta para o mesmo ${target.kind === 'CASE' ? 'Case' : 'Equipamento'} da linha ${previousRow}.`,
        );
        continue;
      }
      seenTargets.set(identity, basic.rowNumber);
      rowItemPlans.set(basic.index, {
        rowIndex: basic.index,
        target,
        quantity: basic.quantity,
        rawRef: basic.kitItem,
        itemType: target.kind === 'CASE' ? 'CASE' : 'EQUIPAMENTO',
      });
    }

    const groupHasErrors = groupRows.some((row) => row.errors.length > 0);
    if (groupHasErrors) {
      for (const basic of groupRows) {
        if (basic.errors.length === 0) {
          basic.errors.push(
            `Kit "${basic.name}" não será importado porque outra linha do kit contém erro.`,
          );
        }
        const rowPlan = rowItemPlans.get(basic.index);
        kitRowOutcomes.set(basic.index, {
          action: 'ERROR',
          messages: [],
          itemRef: basic.kitItem,
          itemType: rowPlan?.itemType ?? basic.kitItemType,
        });
      }
      continue;
    }

    const items = [...rowItemPlans.values()];
    const infoMessages: string[] = [];
    if (action === 'UPDATE') {
      infoMessages.push(
        'Kit existente será atualizado e seus itens sincronizados.',
      );
    } else if (action === 'SKIP') {
      infoMessages.push('Kit existente será ignorado.');
    }
    const kitPlan: KitPlan = {
      normalizedName: groupKey,
      name: first.name,
      description,
      category,
      isActive,
      existingBundle,
      inputCode: explicitCode,
      finalCode,
      action,
      items,
      rowIndexes: groupRows.map((row) => row.index),
      infoMessages,
    };
    kitPlans.push(kitPlan);
    for (const basic of groupRows) {
      const rowPlan = rowItemPlans.get(basic.index);
      kitRowOutcomes.set(basic.index, {
        action,
        messages: infoMessages,
        itemRef: basic.kitItem,
        itemType: rowPlan?.itemType ?? null,
      });
    }
  }

  // ---- Receitas de Case (Modelos de Case) -------------------------------
  const recipeRequiredByCaseModelItem = new Map<
    string,
    {
      caseModelKey: string;
      itemModelKey: string;
      requiredQuantity: number;
    }
  >();

  const linkCountsByModelAndTarget = new Map<
    string,
    { target: CaseTarget; modelKey: string; count: number }
  >();
  for (const rowPlan of equipmentPlanList) {
    const links = [
      ...rowPlan.newUnits
        .filter((unit) => unit.linkTarget !== null)
        .map((unit) => unit.linkTarget as CaseTarget),
      ...rowPlan.existingUpdates
        .filter((update) => update.linkTarget !== null)
        .map((update) => update.linkTarget as CaseTarget),
    ];
    for (const target of links) {
      const key = `${rowPlan.modelKey}|${target.key}`;
      const current = linkCountsByModelAndTarget.get(key);
      if (current) current.count += 1;
      else {
        linkCountsByModelAndTarget.set(key, {
          target,
          modelKey: rowPlan.modelKey,
          count: 1,
        });
      }
    }
  }
  for (const { target, modelKey, count } of linkCountsByModelAndTarget.values()) {
    const caseModelPlan = caseModelPlans.get(target.caseModelKey);
    if (!caseModelPlan) continue;
    const existingModelId = modelKey.startsWith('IM:E:')
      ? modelKey.slice('IM:E:'.length)
      : null;
    const existingLinkedCount =
      target.kind === 'existing' &&
      target.existingId &&
      existingModelId
        ? (existingLinkedCountByCaseModel.get(
            `${target.existingId}|E:${existingModelId}`,
          ) ?? 0)
        : 0;
    const required = existingLinkedCount + count;
    const recipeKey = `${caseModelPlan.key}|${modelKey}`;
    const current = recipeRequiredByCaseModelItem.get(recipeKey);
    if (!current || required > current.requiredQuantity) {
      recipeRequiredByCaseModelItem.set(recipeKey, {
        caseModelKey: caseModelPlan.key,
        itemModelKey: modelKey,
        requiredQuantity: required,
      });
    }
  }

  const recipeLines: RecipeLinePlan[] = [];
  const modifiedExistingCaseModelIds = new Set<string>();
  for (const requirement of recipeRequiredByCaseModelItem.values()) {
    const existingCaseModelId = requirement.caseModelKey.startsWith('CM:E:')
      ? requirement.caseModelKey.slice('CM:E:'.length)
      : null;
    const existingItemModelId = requirement.itemModelKey.startsWith('IM:E:')
      ? requirement.itemModelKey.slice('IM:E:'.length)
      : null;
    const existingLine =
      existingCaseModelId && existingItemModelId
        ? existingCaseRecipeByKey.get(
            `E:${existingCaseModelId}|E:${existingItemModelId}`,
          )
        : undefined;
    if (existingLine) {
      if (requirement.requiredQuantity > existingLine.expectedQuantity) {
        recipeLines.push({
          caseModelKey: requirement.caseModelKey,
          itemModelKey: requirement.itemModelKey,
          expectedQuantity: requirement.requiredQuantity,
          mode: 'update',
          existingLineId: existingLine.id,
        });
        if (existingCaseModelId) {
          modifiedExistingCaseModelIds.add(existingCaseModelId);
        }
      }
    } else {
      recipeLines.push({
        caseModelKey: requirement.caseModelKey,
        itemModelKey: requirement.itemModelKey,
        expectedQuantity: requirement.requiredQuantity,
        mode: 'insert',
        existingLineId: null,
      });
      if (existingCaseModelId) {
        modifiedExistingCaseModelIds.add(existingCaseModelId);
      }
    }
  }

  // Mantém apenas categorias realmente necessárias para os planos válidos.
  const usedCategoryKeys = new Set<string>();
  for (const plan of caseModelPlanList) {
    if (plan.shouldUpdate || plan.existing === null) {
      usedCategoryKeys.add(plan.category.key);
    }
  }
  for (const plan of itemModelPlanList) {
    if (plan.shouldCreate || plan.shouldUpdate) {
      usedCategoryKeys.add(plan.category.key);
    }
  }
  for (const plan of kitPlans) {
    if (plan.action !== 'SKIP' && plan.category) {
      usedCategoryKeys.add(plan.category.key);
    }
  }
  const neededCategoriesToCreate = categoriesToCreate.filter((category) =>
    usedCategoryKeys.has(category.key),
  );

  // ---- Prévia e resumo --------------------------------------------------
  const previewRows: WarehouseImportPreviewRow[] = [];
  let warningCount = 0;
  let errorCount = 0;

  for (const basic of basicRows) {
    warningCount += basic.warnings.length;
    const sheetPart = basic.sheetName ? { sheetName: basic.sheetName } : {};
    if (basic.errors.length > 0) {
      errorCount += 1;
      previewRows.push({
        rowNumber: basic.rowNumber,
        ...sheetPart,
        entityType: basic.entityType,
        code: basic.code ?? '',
        name: basic.name,
        quantity: basic.quantity,
        caseRef: basic.caseRef,
        ...(basic.type === 'KIT'
          ? { itemRef: basic.kitItem, itemType: basic.kitItemType }
          : {}),
        ...(basic.type === 'EQUIPAMENTO'
          ? {
              unitName: basic.unitName,
              trackByAsset: basic.trackByAsset,
              stockQuantity: basic.stockQuantity,
            }
          : basic.type === 'CASE'
            ? { unitName: basic.unitName }
            : {}),
        action: 'ERROR',
        messages: uniqueMessages(basic.errors),
      });
      continue;
    }

    if (basic.type === 'CASE') {
      const plan = casePlansByRow.get(basic.index);
      if (!plan) {
        errorCount += 1;
        previewRows.push({
          rowNumber: basic.rowNumber,
          ...sheetPart,
          entityType: 'CASE',
          code: basic.code ?? '',
          name: basic.name,
          quantity: basic.quantity,
          caseRef: basic.caseRef,
          action: 'ERROR',
          messages: ['Não foi possível planejar esta linha.'],
        });
        continue;
      }
      previewRows.push({
        rowNumber: basic.rowNumber,
        ...sheetPart,
        entityType: 'CASE',
        code:
          plan.action === 'CREATE'
            ? (plan.inputCode ?? '')
            : (plan.existingCase?.caseCode ?? plan.inputCode ?? ''),
        name: basic.name,
        quantity: basic.quantity,
        caseRef: basic.caseRef,
        unitName: basic.unitName,
        action: plan.action,
        messages: uniqueMessages(plan.infoMessages),
      });
      continue;
    }

    if (basic.type === 'EQUIPAMENTO') {
      if (!basic.trackByAsset) {
        const outcome = quantityRowOutcomes.get(basic.index);
        if (!outcome) {
          errorCount += 1;
          previewRows.push({
            rowNumber: basic.rowNumber,
            ...sheetPart,
            entityType: 'EQUIPAMENTO',
            code: basic.code ?? '',
            name: basic.name,
            quantity: basic.quantity,
            caseRef: null,
            unitName: basic.unitName,
            trackByAsset: false,
            stockQuantity: basic.stockQuantity ?? 0,
            action: 'ERROR',
            messages: ['Não foi possível planejar esta linha.'],
          });
          continue;
        }
        previewRows.push({
          rowNumber: basic.rowNumber,
          ...sheetPart,
          entityType: 'EQUIPAMENTO',
          code: basic.code ?? '',
          name: basic.name,
          quantity: basic.quantity,
          caseRef: null,
          unitName: basic.unitName,
          trackByAsset: false,
          stockQuantity: basic.stockQuantity ?? 0,
          action: outcome.action,
          messages: uniqueMessages(outcome.messages),
        });
        continue;
      }
      const plan = equipmentPlansByRow.get(basic.index);
      if (!plan) {
        errorCount += 1;
        previewRows.push({
          rowNumber: basic.rowNumber,
          ...sheetPart,
          entityType: 'EQUIPAMENTO',
          code: basic.code ?? '',
          name: basic.name,
          quantity: basic.quantity,
          caseRef: basic.caseRef,
          unitName: basic.unitName,
          trackByAsset: true,
          stockQuantity: null,
          action: 'ERROR',
          messages: ['Não foi possível planejar esta linha.'],
        });
        continue;
      }
      previewRows.push({
        rowNumber: basic.rowNumber,
        ...sheetPart,
        entityType: 'EQUIPAMENTO',
        code: basic.code ?? '',
        name: basic.name,
        quantity: basic.quantity,
        caseRef: basic.caseRef,
        unitName: basic.unitName,
        trackByAsset: true,
        stockQuantity: null,
        action: plan.action,
        messages: uniqueMessages(plan.infoMessages),
      });
      continue;
    }

    if (basic.type === 'KIT') {
      const outcome = kitRowOutcomes.get(basic.index);
      if (!outcome) {
        errorCount += 1;
        previewRows.push({
          rowNumber: basic.rowNumber,
          ...sheetPart,
          entityType: 'KIT',
          code: basic.code ?? '',
          name: basic.name,
          quantity: basic.quantity,
          caseRef: null,
          itemRef: basic.kitItem,
          itemType: basic.kitItemType,
          action: 'ERROR',
          messages: ['Não foi possível planejar esta linha.'],
        });
        continue;
      }
      previewRows.push({
        rowNumber: basic.rowNumber,
        ...sheetPart,
        entityType: 'KIT',
        code: basic.code ?? '',
        name: basic.name,
        quantity: basic.quantity,
        caseRef: null,
        itemRef: outcome.itemRef,
        itemType: outcome.itemType,
        action: outcome.action,
        messages: uniqueMessages(outcome.messages),
      });
      continue;
    }

    errorCount += 1;
    previewRows.push({
      rowNumber: basic.rowNumber,
      ...sheetPart,
      entityType: 'INVALID',
      code: basic.code ?? '',
      name: basic.name,
      quantity: basic.quantity,
      caseRef: basic.caseRef,
      action: 'ERROR',
      messages: uniqueMessages(basic.errors.length > 0 ? basic.errors : ['Tipo inválido.']),
    });
  }

  const summary: WarehouseImportSummary = {
    casesToCreate: casePlanList.filter((plan) => plan.action === 'CREATE')
      .length,
    casesToUpdate: casePlanList.filter((plan) => plan.action === 'UPDATE')
      .length,
    casesToSkip: casePlanList.filter((plan) => plan.action === 'SKIP').length,
    equipmentModelsToCreate: itemModelPlanList.filter(
      (plan) => plan.shouldCreate,
    ).length,
    equipmentModelsToUpdate: itemModelPlanList.filter(
      (plan) => plan.shouldUpdate,
    ).length,
    equipmentUnitsToCreate: equipmentPlanList.reduce(
      (total, plan) => total + plan.newUnits.length,
      0,
    ),
    equipmentToSkip: equipmentPlanList.reduce(
      (total, plan) => total + plan.skippedExistingCount,
      0,
    ),
    linksToCreate: equipmentPlanList.reduce(
      (total, plan) =>
        total +
        plan.newUnits.filter((unit) => unit.linkTarget !== null).length +
        plan.existingUpdates.filter((update) => update.linkTarget !== null)
          .length,
      0,
    ),
    kitsToCreate: kitPlans.filter((plan) => plan.action === 'CREATE').length,
    kitsToUpdate: kitPlans.filter((plan) => plan.action === 'UPDATE').length,
    kitsToSkip: kitPlans.filter((plan) => plan.action === 'SKIP').length,
    kitItemsToCreate: kitPlans
      .filter((plan) => plan.action !== 'SKIP')
      .reduce((total, plan) => total + plan.items.length, 0),
    warningCount,
    errorCount,
  };

  return {
    fileFormat: parsed.fileFormat,
    duplicateStrategy,
    perRowMessages,
    casePlans: casePlanList,
    caseModelPlans: caseModelPlanList,
    itemModelPlans: itemModelPlanList,
    equipmentPlans: equipmentPlanList,
    kitPlans,
    recipeLines,
    modifiedExistingCaseModelIds: [...modifiedExistingCaseModelIds],
    categoriesToCreate: neededCategoriesToCreate,
    caseTargets: caseTargetList,
    existingCaseCodes: caseRows.map((row) => row.caseCode.toLowerCase()),
    existingAssetCodes: assetCodeRows.map((row) =>
      row.assetCode.toLowerCase(),
    ),
    previewRows,
    summary,
  };
}

// ---- Aplicação transacional ---------------------------------------------

export async function applyWarehouseImportPlan(
  executor: WarehouseDb,
  plan: WarehouseImportPlan,
  actorUserId: string,
): Promise<void> {
  let maxManualCode = 0;
  const considerCode = (code: string | null | undefined) => {
    if (!code || !/^\d+$/.test(code)) return;
    const numeric = Number(code);
    if (Number.isSafeInteger(numeric) && numeric > maxManualCode) {
      maxManualCode = numeric;
    }
  };
  for (const casePlan of plan.casePlans) {
    considerCode(casePlan.inputCode);
  }
  for (const equipmentPlan of plan.equipmentPlans) {
    for (const unit of equipmentPlan.newUnits) considerCode(unit.customCode);
    for (const update of equipmentPlan.existingUpdates) {
      if (update.codeChanged) considerCode(update.nextAssetCode);
    }
  }
  for (const kitPlan of plan.kitPlans) {
    considerCode(kitPlan.finalCode);
    considerCode(kitPlan.inputCode);
  }
  if (maxManualCode > 0) {
    await lockWarehouseCodeSequence(executor);
    await advanceWarehouseCodeCounter(executor, maxManualCode);
  }

  const categoryIdByKey = new Map<string, string>();
  for (const category of plan.categoriesToCreate) {
    const [inserted] = await executor
      .insert(warehouseCategories)
      .values({
        name: category.name,
        prefix: category.prefix,
        color: category.color,
        description: null,
        isActive: true,
        updatedAt: new Date(),
      })
      .returning({ id: warehouseCategories.id });
    if (!inserted) throw new Error('Unable to create import category');
    categoryIdByKey.set(category.key, inserted.id);
  }

  function categoryIdFor(ref: ImportCategoryRef): string {
    if (ref.existingId) return ref.existingId;
    const id = categoryIdByKey.get(ref.key);
    if (!id) throw new Error(`Category not resolved for ${ref.key}`);
    return id;
  }

  // Modelos de Case ------------------------------------------------------
  const caseModelIdByKey = new Map<string, string>();

  for (const caseModel of plan.caseModelPlans) {
    const categoryId = categoryIdFor(caseModel.category);
    if (caseModel.existing) {
      caseModelIdByKey.set(caseModel.key, caseModel.existing.id);
      if (!caseModel.shouldUpdate) continue;
      await executor
        .update(warehouseCaseModels)
        .set({
          categoryId,
          warehouseId: caseModel.existing.warehouseId ?? caseModel.warehouseId,
          name: caseModel.name,
          description: caseModel.description ?? caseModel.existing.description,
          tareWeightKg:
            caseModel.tareWeightKg !== null
              ? String(caseModel.tareWeightKg)
              : caseModel.existing.tareWeightKg,
          heightCm:
            caseModel.heightCm !== null
              ? String(caseModel.heightCm)
              : caseModel.existing.heightCm,
          lengthCm:
            caseModel.lengthCm !== null
              ? String(caseModel.lengthCm)
              : caseModel.existing.lengthCm,
          widthCm:
            caseModel.widthCm !== null
              ? String(caseModel.widthCm)
              : caseModel.existing.widthCm,
          updatedAt: new Date(),
        })
        .where(eq(warehouseCaseModels.id, caseModel.existing.id));
      continue;
    }

    const [inserted] = await executor
      .insert(warehouseCaseModels)
      .values({
        categoryId,
        warehouseId: caseModel.warehouseId,
        name: caseModel.name,
        caseType: 'INDIVIDUAL',
        description: caseModel.description,
        tareWeightKg:
          caseModel.tareWeightKg === null
            ? null
            : String(caseModel.tareWeightKg),
        heightCm:
          caseModel.heightCm === null ? null : String(caseModel.heightCm),
        lengthCm:
          caseModel.lengthCm === null ? null : String(caseModel.lengthCm),
        widthCm:
          caseModel.widthCm === null ? null : String(caseModel.widthCm),
        updatedAt: new Date(),
      })
      .returning({ id: warehouseCaseModels.id });
    if (!inserted) throw new Error('Unable to create imported case model');
    caseModelIdByKey.set(caseModel.key, inserted.id);
  }

  // Cases físicos --------------------------------------------------------
  const targetInfoByKey = new Map<
    string,
    { caseId: string; caseCode: string; status: WarehouseStatus }
  >();
  for (const target of plan.caseTargets) {
    if (target.kind === 'existing' && target.existingId) {
      targetInfoByKey.set(target.key, {
        caseId: target.existingId,
        caseCode: target.existingCode ?? '',
        status: target.status,
      });
    }
  }

  const newCaseIds: string[] = [];
  for (const casePlan of plan.casePlans) {
    if (casePlan.action === 'SKIP') continue;
    const caseModelId = caseModelIdByKey.get(casePlan.caseModelKey);
    if (!caseModelId) throw new Error('Imported case model missing');

    if (casePlan.action === 'UPDATE' && casePlan.existingCase) {
      const existing = casePlan.existingCase;
      const statusChanged = existing.status !== casePlan.status;
      const now = new Date();
      await executor
        .update(warehouseCases)
        .set({
          warehouseId: existing.warehouseId ?? casePlan.warehouseId,
          status: casePlan.status,
          notes: casePlan.notes ?? existing.notes,
          serialNumber: casePlan.serialNumber ?? existing.serialNumber,
          retiredAt:
            casePlan.status === 'BAIXADO'
              ? (existing.retiredAt ?? now)
              : null,
          retiredReason:
            casePlan.status === 'BAIXADO'
              ? (existing.retiredReason ??
                casePlan.notes ??
                'Case importado com status baixado.')
              : null,
          updatedAt: now,
        })
        .where(eq(warehouseCases.id, existing.id));

      if (statusChanged) {
        await addWarehouseHistory(executor, {
          entityType: 'CASE',
          caseId: existing.id,
          action: casePlan.status === 'BAIXADO' ? 'RETIRED' : 'STATUS_CHANGED',
          fromStatus: existing.status,
          toStatus: casePlan.status,
          notes:
            casePlan.notes ?? 'Status do Case alterado por importação.',
          actorUserId,
        });
      }
      await addWarehouseHistory(executor, {
        entityType: 'CASE',
        caseId: existing.id,
        action: 'UPDATED',
        notes: 'Dados do Case atualizados por importação.',
        actorUserId,
      });
      targetInfoByKey.set(casePlan.target.key, {
        caseId: existing.id,
        caseCode: existing.caseCode,
        status: casePlan.status,
      });
      continue;
    }

    if (casePlan.action !== 'CREATE') continue;

    let caseCode = casePlan.inputCode;
    if (!caseCode) {
      const [allocated] = await nextWarehouseCodes(executor, 1);
      if (!allocated) throw new Error('Unable to allocate imported case code');
      caseCode = allocated;
    }
    const now = new Date();
    const [inserted] = await executor
      .insert(warehouseCases)
      .values({
        caseCode,
        caseModelId,
        warehouseId: casePlan.warehouseId,
        status: casePlan.status,
        integrityStatus: 'INCOMPLETO',
        nickname: null,
        serialNumber: casePlan.serialNumber,
        locationLabel: null,
        notes: casePlan.notes,
        retiredAt: casePlan.status === 'BAIXADO' ? now : null,
        retiredReason:
          casePlan.status === 'BAIXADO'
            ? (casePlan.notes ?? 'Case importado com status baixado.')
            : null,
        updatedAt: now,
      })
      .returning({ id: warehouseCases.id, caseCode: warehouseCases.caseCode });
    if (!inserted) throw new Error('Unable to create imported case');
    newCaseIds.push(inserted.id);
    targetInfoByKey.set(casePlan.target.key, {
      caseId: inserted.id,
      caseCode: inserted.caseCode,
      status: casePlan.status,
    });
    await addWarehouseHistory(executor, {
      entityType: 'CASE',
      caseId: inserted.id,
      action: 'CREATED',
      toStatus: casePlan.status,
      notes: 'Case criado por importação.',
      actorUserId,
    });
  }

  // Modelos de Equipamento ----------------------------------------------
  const itemModelIdByKey = new Map<string, string>();
  const itemModelPlanByKey = new Map(
    plan.itemModelPlans.map((itemModel) => [itemModel.key, itemModel]),
  );
  const newQuantityModelsCount = plan.itemModelPlans.filter(
    (itemModel) => !itemModel.existing && !itemModel.trackByAsset,
  ).length;
  const newQuantityModelCodes =
    newQuantityModelsCount > 0
      ? await nextWarehouseCodes(executor, newQuantityModelsCount)
      : [];
  let quantityModelCodeCursor = 0;
  for (const itemModel of plan.itemModelPlans) {
    const categoryId = categoryIdFor(itemModel.category);
    if (itemModel.existing) {
      itemModelIdByKey.set(itemModel.key, itemModel.existing.id);
      if (!itemModel.shouldUpdate) continue;
      await executor
        .update(warehouseItemModels)
        .set({
          categoryId,
          warehouseId: itemModel.existing.warehouseId ?? itemModel.warehouseId,
          name: itemModel.name,
          brand: itemModel.brand ?? itemModel.existing.brand,
          modelCode: itemModel.modelCode ?? itemModel.existing.modelCode,
          ...(itemModel.trackByAsset
            ? {}
            : {
                bulkStockQuantity: itemModel.stockQuantityProvided
                  ? itemModel.stockQuantity
                  : itemModel.existing.bulkStockQuantity,
              }),
          description:
            itemModel.description ?? itemModel.existing.description,
          weightKg:
            itemModel.weightKg !== null
              ? String(itemModel.weightKg)
              : itemModel.existing.weightKg,
          heightCm:
            itemModel.heightCm !== null
              ? String(itemModel.heightCm)
              : itemModel.existing.heightCm,
          lengthCm:
            itemModel.lengthCm !== null
              ? String(itemModel.lengthCm)
              : itemModel.existing.lengthCm,
          widthCm:
            itemModel.widthCm !== null
              ? String(itemModel.widthCm)
              : itemModel.existing.widthCm,
          updatedAt: new Date(),
        })
        .where(eq(warehouseItemModels.id, itemModel.existing.id));
      continue;
    }

    let bulkCode: string | null = null;
    if (!itemModel.trackByAsset) {
      bulkCode = newQuantityModelCodes[quantityModelCodeCursor] ?? null;
      quantityModelCodeCursor += 1;
      if (!bulkCode) {
        const [allocated] = await nextWarehouseCodes(executor, 1);
        if (!allocated) throw new Error('Unable to allocate imported bulk code');
        bulkCode = allocated;
      }
    }
    const [inserted] = await executor
      .insert(warehouseItemModels)
      .values({
        categoryId,
        warehouseId: itemModel.warehouseId,
        name: itemModel.name,
        brand: itemModel.brand,
        modelCode: itemModel.modelCode,
        itemKind: 'EQUIPAMENTO',
        trackByAsset: itemModel.trackByAsset,
        bulkCode,
        bulkStockQuantity: itemModel.trackByAsset ? 0 : itemModel.stockQuantity,
        description: itemModel.description,
        weightKg:
          itemModel.weightKg === null ? null : String(itemModel.weightKg),
        heightCm:
          itemModel.heightCm === null ? null : String(itemModel.heightCm),
        lengthCm:
          itemModel.lengthCm === null ? null : String(itemModel.lengthCm),
        widthCm:
          itemModel.widthCm === null ? null : String(itemModel.widthCm),
        powerWatts: null,
        isActive: true,
        updatedAt: new Date(),
      })
      .returning({ id: warehouseItemModels.id });
    if (!inserted) throw new Error('Unable to create imported item model');
    itemModelIdByKey.set(itemModel.key, inserted.id);
  }

  // Unidades de Equipamento ---------------------------------------------
  const pendingLinks: Array<{
    assetId: string;
    assetCode: string;
    status: WarehouseStatus;
    target: CaseTarget;
  }> = [];

  for (const equipmentPlan of plan.equipmentPlans) {
    const modelPlan = itemModelPlanByKey.get(equipmentPlan.modelKey);
    const itemModelId = itemModelIdByKey.get(equipmentPlan.modelKey);
    if (!modelPlan || !itemModelId) {
      throw new Error('Imported item model missing');
    }
    const autoUnitsCount = equipmentPlan.newUnits.filter(
      (unit) => !unit.customCode,
    ).length;
    const autoCodes =
      autoUnitsCount > 0
        ? await nextWarehouseCodes(executor, autoUnitsCount)
        : [];
    let autoCodeCursor = 0;

    for (const update of equipmentPlan.existingUpdates) {
      const existing = update.asset;
      const now = new Date();
      await executor
        .update(warehouseAssets)
        .set({
          warehouseId:
            existing.warehouseId ??
            equipmentPlan.basic.warehouseId ??
            modelPlan.warehouseId ??
            null,
          assetCode: update.nextAssetCode,
          serialNumber: update.nextSerialNumber,
          status: update.nextStatus,
          notes: update.nextNotes,
          ...(update.statusChanged
            ? {
                retiredAt: update.nextStatus === 'BAIXADO' ? now : null,
                retiredReason:
                  update.nextStatus === 'BAIXADO'
                    ? (update.nextNotes ??
                      'Equipamento importado com status baixado.')
                    : null,
              }
            : {}),
          updatedAt: now,
        })
        .where(eq(warehouseAssets.id, existing.id));

      if (
        update.codeChanged ||
        update.serialChanged ||
        update.notesChanged
      ) {
        await addWarehouseHistory(executor, {
          entityType: 'ASSET',
          assetId: existing.id,
          action: 'UPDATED',
          notes: 'Dados do equipamento atualizados por importação.',
          actorUserId,
        });
      }
      if (update.statusChanged) {
        await addWarehouseHistory(executor, {
          entityType: 'ASSET',
          assetId: existing.id,
          action:
            update.nextStatus === 'BAIXADO' ? 'RETIRED' : 'STATUS_CHANGED',
          fromStatus: existing.status,
          toStatus: update.nextStatus,
          relatedCaseId: existing.caseId,
          notes:
            update.nextNotes ?? 'Status do equipamento alterado por importação.',
          actorUserId,
        });
      }
      if (update.linkTarget) {
        pendingLinks.push({
          assetId: existing.id,
          assetCode: update.nextAssetCode,
          status: update.nextStatus,
          target: update.linkTarget,
        });
      }
    }

    for (const unit of equipmentPlan.newUnits) {
      let assetCode = unit.customCode;
      if (!assetCode) {
        assetCode = autoCodes[autoCodeCursor] ?? null;
        autoCodeCursor += 1;
        if (!assetCode) {
          const [allocated] = await nextWarehouseCodes(executor, 1);
          if (!allocated) throw new Error('Unable to allocate imported asset code');
          assetCode = allocated;
        }
      }
      const now = new Date();
      const [inserted] = await executor
        .insert(warehouseAssets)
        .values({
          assetCode,
          itemModelId,
          caseId: null,
          warehouseId:
            equipmentPlan.basic.warehouseId ?? modelPlan.warehouseId ?? null,
          status: unit.status,
          serialNumber: unit.serialNumber,
          acquiredAt: null,
          locationLabel: null,
          notes: unit.notes,
          retiredAt: unit.status === 'BAIXADO' ? now : null,
          retiredReason:
            unit.status === 'BAIXADO'
              ? (unit.notes ?? 'Equipamento importado com status baixado.')
              : null,
          updatedAt: now,
        })
        .returning({ id: warehouseAssets.id });
      if (!inserted) throw new Error('Unable to create imported asset');
      await addWarehouseHistory(executor, {
        entityType: 'ASSET',
        assetId: inserted.id,
        action: 'CREATED',
        toStatus: unit.status,
        notes: 'Equipamento criado por importação.',
        actorUserId,
      });
      if (unit.linkTarget) {
        pendingLinks.push({
          assetId: inserted.id,
          assetCode,
          status: unit.status,
          target: unit.linkTarget,
        });
      }
    }
  }

  // Receitas dos Modelos de Case ----------------------------------------
  for (const line of plan.recipeLines) {
    const caseModelId = caseModelIdByKey.get(line.caseModelKey);
    const itemModelId = itemModelIdByKey.get(line.itemModelKey);
    if (!caseModelId || !itemModelId) {
      throw new Error('Recipe references unresolved model');
    }
    if (line.mode === 'update' && line.existingLineId) {
      await executor
        .update(warehouseCaseModelItems)
        .set({ expectedQuantity: line.expectedQuantity })
        .where(eq(warehouseCaseModelItems.id, line.existingLineId));
    } else {
      await executor.insert(warehouseCaseModelItems).values({
        caseModelId,
        itemModelId,
        expectedQuantity: line.expectedQuantity,
      });
    }
  }

  // Vínculos Equipamento -> Case ----------------------------------------
  for (const link of pendingLinks) {
    const targetInfo = targetInfoByKey.get(link.target.key);
    if (!targetInfo) throw new Error('Link target case missing');
    await executor
      .update(warehouseAssets)
      .set({ caseId: targetInfo.caseId, updatedAt: new Date() })
      .where(eq(warehouseAssets.id, link.assetId));
    await addWarehouseHistory(executor, {
      entityType: 'ASSET',
      assetId: link.assetId,
      action: 'LINKED_TO_CASE',
      toStatus: link.status,
      relatedCaseId: targetInfo.caseId,
      notes: `Equipamento vinculado ao Case ${targetInfo.caseCode} por importação.`,
      actorUserId,
    });
  }

  // Integridade dos Cases ------------------------------------------------
  const caseIdsToRecalc = new Set<string>(newCaseIds);
  for (const link of pendingLinks) {
    const targetInfo = targetInfoByKey.get(link.target.key);
    if (targetInfo) caseIdsToRecalc.add(targetInfo.caseId);
  }
  if (plan.modifiedExistingCaseModelIds.length > 0) {
    const affectedCases = await executor
      .select({ id: warehouseCases.id, status: warehouseCases.status })
      .from(warehouseCases)
      .where(
        inArray(warehouseCases.caseModelId, plan.modifiedExistingCaseModelIds),
      );
    for (const caseRow of affectedCases) {
      if (caseRow.status !== 'BAIXADO') caseIdsToRecalc.add(caseRow.id);
    }
  }
  for (const caseId of caseIdsToRecalc) {
    await recalculateCaseIntegrity(executor, caseId);
  }

  // Kits de equipamentos --------------------------------------------------
  function resolveKitItemTargetIds(target: KitItemTarget): {
    itemModelId: string | null;
    caseModelId: string | null;
  } {
    if (target.kind === 'CASE') {
      if (target.existingId) {
        return { itemModelId: null, caseModelId: target.existingId };
      }
      if (target.caseModelKey) {
        const caseModelId = caseModelIdByKey.get(target.caseModelKey);
        if (caseModelId) {
          return { itemModelId: null, caseModelId };
        }
      }
    } else {
      if (target.existingId) {
        return { itemModelId: target.existingId, caseModelId: null };
      }
      if (target.itemModelKey) {
        const itemModelId = itemModelIdByKey.get(target.itemModelKey);
        if (itemModelId) {
          return { itemModelId, caseModelId: null };
        }
      }
    }
    throw new Error('Kit item target unresolved');
  }

  for (const kitPlan of plan.kitPlans) {
    if (kitPlan.action === 'SKIP') continue;
    const existingBundle = kitPlan.existingBundle;
    const categoryId = kitPlan.category
      ? categoryIdFor(kitPlan.category)
      : (existingBundle?.categoryId ?? null);
    let bundleId: string;

    if (existingBundle) {
      const nextBundleCode = kitPlan.finalCode ?? existingBundle.code;
      await executor
        .update(warehouseBundles)
        .set({
          code: nextBundleCode,
          name: kitPlan.name,
          description:
            kitPlan.description ?? existingBundle.description,
          categoryId,
          isActive: kitPlan.isActive,
          updatedAt: new Date(),
        })
        .where(eq(warehouseBundles.id, existingBundle.id));
      bundleId = existingBundle.id;
      await executor
        .delete(warehouseBundleItems)
        .where(eq(warehouseBundleItems.bundleId, bundleId));
    } else {
      let bundleCode = kitPlan.finalCode;
      if (!bundleCode) {
        const [allocated] = await nextWarehouseCodes(executor, 1);
        if (!allocated) throw new Error('Unable to allocate imported kit code');
        bundleCode = allocated;
      }
      const [inserted] = await executor
        .insert(warehouseBundles)
        .values({
          code: bundleCode,
          name: kitPlan.name,
          description: kitPlan.description,
          categoryId,
          isActive: kitPlan.isActive,
          updatedAt: new Date(),
        })
        .returning({ id: warehouseBundles.id });
      if (!inserted) throw new Error('Unable to create imported kit');
      bundleId = inserted.id;
    }

    if (kitPlan.items.length > 0) {
      const itemValues = kitPlan.items.map((item) => {
        const ids = resolveKitItemTargetIds(item.target);
        return {
          bundleId,
          itemModelId: ids.itemModelId,
          caseModelId: ids.caseModelId,
          quantity: item.quantity,
        };
      });
      await executor.insert(warehouseBundleItems).values(itemValues);
    }
  }
}

function uniqueMessages(messages: string[]): string[] {
  return [...new Set(messages.filter((message) => message.trim().length > 0))];
}

function buildCategoryPrefix(name: string, usedPrefixes: Set<string>): string {
  const ascii = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  let base = ascii.slice(0, 4);
  if (base.length < 2) base = `${base}GER`.slice(0, 3);
  if (base.length < 2) base = 'IMP';
  let candidate = base;
  let suffix = 2;
  while (usedPrefixes.has(candidate)) {
    const suffixText = String(suffix);
    const keep = Math.max(2, 8 - suffixText.length);
    candidate = `${base.slice(0, keep)}${suffixText}`.slice(0, 8);
    suffix += 1;
  }
  return candidate;
}

function normalizeStatus(
  raw: string | null,
): { status: WarehouseStatus | null; provided: boolean } {
  if (!raw || raw.trim() === '') {
    return { status: null, provided: false };
  }
  const key = normalizeImportKey(raw);
  if (key === 'disponivel') return { status: 'DISPONIVEL', provided: true };
  if (key === 'manutencao') return { status: 'MANUTENCAO', provided: true };
  if (key === 'avariado') return { status: 'AVARIADO', provided: true };
  if (key === 'baixado') return { status: 'BAIXADO', provided: true };
  return { status: null, provided: true };
}

function parseDecimalCell(
  raw: string | null,
  label: string,
  options: { allowZero: boolean },
): { value: number | null; error: string | null } {
  if (!raw || raw.trim() === '') return { value: null, error: null };
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  const value = Number(normalized);
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    (!options.allowZero && value <= 0) ||
    value > 999_999.99
  ) {
    return {
      value: null,
      error: options.allowZero
        ? `${label} inválido. Informe um número maior ou igual a 0.`
        : `${label} inválido. Informe um número maior que 0.`,
    };
  }
  return { value, error: null };
}

function parseBasicRow(
  row: { rowNumber: number; sheetName?: string; cells: Partial<Record<WarehouseImportField, string>> },
  index: number,
): ParsedBasicRow {
  const cells = row.cells;
  const rawType = (cells.type ?? '').trim();
  const typeKey = normalizeImportKey(rawType);
  const type: 'CASE' | 'EQUIPAMENTO' | 'KIT' | null =
    typeKey === 'case' || typeKey === 'cases'
      ? 'CASE'
      : typeKey === 'equipamento' ||
          typeKey === 'equipamentos' ||
          typeKey === 'equipment' ||
          typeKey === 'equipments'
        ? 'EQUIPAMENTO'
        : typeKey === 'kit' ||
            typeKey === 'kits' ||
            typeKey === 'kit de equipamentos' ||
            typeKey === 'kit de equipamento' ||
            typeKey === 'kits de equipamentos' ||
            typeKey === 'kits de equipamento' ||
            typeKey === 'equipment kit' ||
            typeKey === 'equipment kits'
          ? 'KIT'
          : null;
  const entityType: WarehouseImportEntityType = type ?? 'INVALID';
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawType) {
    errors.push('Informe o Tipo (CASE, EQUIPAMENTO ou KIT).');
  } else if (!type) {
    errors.push(
      `Tipo "${rawType.slice(0, 40)}" não aceito. Este importador aceita somente CASE (Cases), EQUIPAMENTO (Equipamentos) e KIT (Kits de equipamentos).`,
    );
  }

  const nameRaw = (cells.name ?? '').trim();
  let name = nameRaw;
  if (!nameRaw) {
    errors.push('Informe o Nome.');
  } else if (nameRaw.length < 2) {
    errors.push('O Nome deve ter pelo menos 2 caracteres.');
  } else if (nameRaw.length > 160) {
    errors.push('O Nome deve ter no máximo 160 caracteres.');
    name = nameRaw.slice(0, 160);
  }

  const codeRaw = (cells.code ?? '').trim();
  let code: string | null = codeRaw || null;
  if (code) {
    if (!/^\d+$/.test(code)) {
      errors.push('O código deve conter apenas números (ex.: 00001).');
    } else {
      const numeric = Number(code.replace(/^0+(?=\d)/, ''));
      if (
        !Number.isSafeInteger(numeric) ||
        numeric < 1 ||
        numeric > 2_147_483_647
      ) {
        errors.push('O código numérico informado é inválido.');
      } else {
        code = formatWarehouseCode(code);
      }
    }
  }

  const unitRaw = (cells.unit ?? '').trim();
  let unitName: string | null = unitRaw || null;
  if (unitName && unitName.length > 160) {
    errors.push('A Unidade deve ter no máximo 160 caracteres.');
    unitName = unitName.slice(0, 160);
  }

  const categoryRaw = (cells.category ?? '').trim();
  const categoryProvided = categoryRaw.length > 0;
  const categoryName = categoryRaw || 'Geral';
  if (categoryName.length > 120) {
    errors.push('A Categoria deve ter no máximo 120 caracteres.');
  }

  const brandRaw = (cells.brand ?? '').trim();
  let brand: string | null = brandRaw || null;
  if (brand && brand.length > 120) {
    errors.push('A Marca deve ter no máximo 120 caracteres.');
    brand = brand.slice(0, 120);
  }

  const modelCodeRaw = (cells.modelCode ?? '').trim();
  let modelCode: string | null = modelCodeRaw || null;
  if (modelCode && modelCode.length > 120) {
    errors.push('O Código do modelo deve ter no máximo 120 caracteres.');
    modelCode = modelCode.slice(0, 120);
  }

  const quantityRaw = (cells.quantity ?? '').trim();
  let quantity = 1;
  let quantityProvided = false;
  if (quantityRaw) {
    quantityProvided = true;
    if (!/^[+-]?\d+$/.test(quantityRaw)) {
      errors.push('Quantidade deve ser um número inteiro maior ou igual a 1.');
      quantity = 0;
    } else {
      const parsed = Number(quantityRaw);
      if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 999) {
        errors.push(
          'Quantidade deve ser um número inteiro entre 1 e 999.',
        );
        quantity = parsed >= 0 && parsed <= 999 ? parsed : 0;
      } else {
        quantity = parsed;
      }
    }
  }
  if (type === 'CASE' && quantity > 0 && quantity !== 1) {
    errors.push(
      'Cada linha de CASE representa um Case; utilize Quantidade 1.',
    );
  }
  const stockQuantityRaw = (cells.stockQuantity ?? '').trim();
  let stockQuantity: number | null = null;
  let stockQuantityProvided = false;
  if (stockQuantityRaw) {
    stockQuantityProvided = true;
    if (!/^[+-]?\d+$/.test(stockQuantityRaw)) {
      errors.push(
        'Quantidade em Estoque deve ser um número inteiro maior ou igual a 0.',
      );
    } else {
      const parsed = Number(stockQuantityRaw);
      if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 1_000_000) {
        errors.push(
          'Quantidade em Estoque deve ser um número inteiro entre 0 e 1000000.',
        );
      } else {
        stockQuantity = parsed;
      }
    }
  }

  const trackByAssetRaw = (cells.trackByAsset ?? '').trim();
  let trackByAsset = true;
  let trackByAssetProvided = false;
  if (trackByAssetRaw) {
    trackByAssetProvided = true;
    const trackKey = normalizeImportKey(trackByAssetRaw);
    if (
      ['sim', 's', 'true', '1', 'yes', 'codigo individual', 'individual',
        'por codigo individual', 'por codigo', 'codigo'].includes(trackKey)
    ) {
      trackByAsset = true;
    } else if (
      ['nao', 'n', 'false', '0', 'no', 'quantidade', 'por quantidade',
        'estoque', 'quantidade em estoque'].includes(trackKey)
    ) {
      trackByAsset = false;
    } else {
      errors.push(
        'Controle por Código Individual inválido. Use SIM (código individual) ou NÃO (quantidade em estoque).',
      );
    }
  }

  if (
    type === 'EQUIPAMENTO' &&
    quantity > 1 &&
    (code !== null || (cells.serialNumber ?? '').trim() !== '')
  ) {
    if (code !== null) {
      errors.push(
        'O Código específico só pode ser informado quando a Quantidade for 1.',
      );
    }
    if ((cells.serialNumber ?? '').trim() !== '') {
      errors.push(
        'Número de Série só pode ser informado quando a Quantidade for 1.',
      );
    }
  }

  const serialRaw = (cells.serialNumber ?? '').trim();
  let serialNumber: string | null = serialRaw || null;
  if (serialNumber && serialNumber.length > 200) {
    errors.push('O Número de Série deve ter no máximo 200 caracteres.');
    serialNumber = serialNumber.slice(0, 200);
  }

  const caseRefRaw = (cells.caseRef ?? '').trim();
  let caseRef: string | null = caseRefRaw || null;
  if (caseRef && /^\d+$/.test(caseRef)) {
    caseRef = formatWarehouseCode(caseRef);
  }
  if (caseRef && caseRef.length > 200) {
    errors.push('O Código do Case deve ter no máximo 200 caracteres.');
    caseRef = caseRef.slice(0, 200);
  }

  const notesRaw = (cells.notes ?? '').trim();
  let notes: string | null = notesRaw || null;
  if (notes && notes.length > 3_000) {
    errors.push('As Observações devem ter no máximo 3000 caracteres.');
    notes = notes.slice(0, 3_000);
  }

  const kitItemRaw = (cells.kitItem ?? '').trim();
  let kitItem: string | null = kitItemRaw || null;
  if (kitItem && /^\d+$/.test(kitItem)) {
    kitItem = formatWarehouseCode(kitItem);
  }
  if (kitItem && kitItem.length > 200) {
    errors.push('O Item do Kit deve ter no máximo 200 caracteres.');
    kitItem = kitItem.slice(0, 200);
  }

  const kitItemTypeRaw = (cells.kitItemType ?? '').trim();
  let kitItemType: 'CASE' | 'EQUIPAMENTO' | null = null;
  const kitItemTypeProvided = kitItemTypeRaw.length > 0;
  if (kitItemTypeProvided) {
    const kitItemTypeKey = normalizeImportKey(kitItemTypeRaw);
    if (kitItemTypeKey === 'case' || kitItemTypeKey === 'cases') {
      kitItemType = 'CASE';
    } else if (
      kitItemTypeKey === 'equipamento' ||
      kitItemTypeKey === 'equipamentos' ||
      kitItemTypeKey === 'equipment' ||
      kitItemTypeKey === 'equipments'
    ) {
      kitItemType = 'EQUIPAMENTO';
    } else {
      errors.push(
        `Tipo do Item "${kitItemTypeRaw.slice(0, 40)}" não aceito. Este importador aceita somente CASE (Cases) e EQUIPAMENTO (Equipamentos).`,
      );
    }
  }

  let status: WarehouseStatus | null = null;
  let kitActive: boolean | null = null;
  let statusProvided = false;

  if (type === 'KIT') {
    const statusRaw = (cells.status ?? '').trim();
    if (statusRaw) {
      statusProvided = true;
      const statusKey = normalizeImportKey(statusRaw);
      if (
        statusKey === 'ativo' ||
        statusKey === 'active' ||
        statusKey === 'sim' ||
        statusKey === '1' ||
        statusKey === 'disponivel'
      ) {
        kitActive = true;
      } else if (
        statusKey === 'inativo' ||
        statusKey === 'inactive' ||
        statusKey === 'arquivado' ||
        statusKey === 'nao' ||
        statusKey === '0'
      ) {
        kitActive = false;
      } else {
        errors.push('Status inválido para o kit. Use ATIVO ou INATIVO.');
      }
    }
  } else {
    const statusResult = normalizeStatus(cells.status ?? null);
    status = statusResult.status;
    statusProvided = statusResult.provided;
    if (statusResult.provided && !statusResult.status) {
      errors.push(
        'Status inválido. Use DISPONIVEL, MANUTENCAO, AVARIADO ou BAIXADO.',
      );
    }
  }

  const weightResult = parseDecimalCell(cells.weight ?? null, 'Peso', {
    allowZero: true,
  });
  if (weightResult.error) errors.push(weightResult.error);
  const heightResult = parseDecimalCell(cells.height ?? null, 'Altura', {
    allowZero: false,
  });
  if (heightResult.error) errors.push(heightResult.error);
  const lengthResult = parseDecimalCell(cells.length ?? null, 'Comprimento', {
    allowZero: false,
  });
  if (lengthResult.error) errors.push(lengthResult.error);
  const widthResult = parseDecimalCell(cells.width ?? null, 'Largura', {
    allowZero: false,
  });
  if (widthResult.error) errors.push(widthResult.error);

  return {
    index,
    rowNumber: row.rowNumber,
    ...(row.sheetName ? { sheetName: row.sheetName } : {}),
    rawType,
    entityType,
    type,
    code,
    unitName,
    warehouseId: null,
    name,
    categoryName,
    categoryProvided,
    brand,
    modelCode,
    quantity,
    quantityProvided,
    stockQuantity,
    stockQuantityProvided,
    trackByAsset,
    trackByAssetProvided,
    serialNumber,
    caseRef,
    notes,
    status,
    statusProvided,
    kitActive,
    kitItem,
    kitItemType,
    kitItemTypeProvided,
    weightKg: weightResult.value,
    heightCm: heightResult.value,
    lengthCm: lengthResult.value,
    widthCm: widthResult.value,
    errors,
    warnings,
  };
}
