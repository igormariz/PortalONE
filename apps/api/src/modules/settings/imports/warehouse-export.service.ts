import ExcelJS from 'exceljs';
import type { WarehouseImportFileFormat } from '@portalone/shared';
import { eq } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import {
  warehouseAssets,
  warehouseBundleItems,
  warehouseBundles,
  warehouseCaseModels,
  warehouseCases,
  warehouseCategories,
  warehouseItemModels,
  warehouses,
} from '../../../db/schema/index.js';
import {
  WAREHOUSE_IMPORT_COLUMN_WIDTHS,
  WAREHOUSE_IMPORT_HEADERS,
} from './warehouse-import.template.js';

export type WarehouseExportCounts = {
  casesCount: number;
  equipmentModelsCount: number;
  equipmentUnitsCount: number;
  kitsCount: number;
  kitItemsCount: number;
};

export type WarehouseExportFile = {
  buffer: Buffer;
  fileName: string;
  contentType: string;
  counts: WarehouseExportCounts;
};

type ExportRecord = {
  type: 'CASE' | 'EQUIPAMENTO' | 'KIT';
  code: string;
  unitName: string;
  name: string;
  category: string;
  brand: string;
  modelCode: string;
  quantity: string;
  stockQuantity: string;
  trackByAsset: string;
  serialNumber: string;
  caseRef: string;
  status: string;
  weight: string;
  height: string;
  width: string;
  length: string;
  notes: string;
  kitItem: string;
  kitItemType: '' | 'CASE' | 'EQUIPAMENTO';
};

function compareNumericCodes(left: string, right: string): number {
  if (/^\d+$/.test(left) && /^\d+$/.test(right)) {
    const leftValue = BigInt(left);
    const rightValue = BigInt(right);
    if (leftValue < rightValue) return -1;
    if (leftValue > rightValue) return 1;
  }
  return left.localeCompare(right, 'pt-BR');
}

function decimalText(value: string | null): string {
  if (value === null) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const parsed = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(parsed)) return trimmed;
  return String(parsed);
}

function recordCells(record: ExportRecord): string[] {
  return [
    record.type,
    record.code,
    record.unitName,
    record.name,
    record.category,
    record.brand,
    record.modelCode,
    record.quantity,
    record.stockQuantity,
    record.trackByAsset,
    record.serialNumber,
    record.caseRef,
    record.status,
    record.weight,
    record.height,
    record.width,
    record.length,
    record.notes,
    record.kitItem,
    record.kitItemType,
  ];
}

function csvEscape(value: string): string {
  if (/[";\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

async function loadExportData(): Promise<{
  caseRecords: ExportRecord[];
  equipmentRecords: ExportRecord[];
  kitRecords: ExportRecord[];
  counts: WarehouseExportCounts;
}> {
  const [caseRows, modelRows, assetRows, bundleRows, bundleItemRows] =
    await Promise.all([
      db
        .select({
          caseCode: warehouseCases.caseCode,
          caseModelId: warehouseCases.caseModelId,
          status: warehouseCases.status,
          serialNumber: warehouseCases.serialNumber,
          notes: warehouseCases.notes,
          caseModelName: warehouseCaseModels.name,
          description: warehouseCaseModels.description,
          tareWeightKg: warehouseCaseModels.tareWeightKg,
          heightCm: warehouseCaseModels.heightCm,
          lengthCm: warehouseCaseModels.lengthCm,
          widthCm: warehouseCaseModels.widthCm,
          categoryName: warehouseCategories.name,
          warehouseName: warehouses.name,
        })
        .from(warehouseCases)
        .innerJoin(
          warehouseCaseModels,
          eq(warehouseCases.caseModelId, warehouseCaseModels.id),
        )
        .innerJoin(
          warehouseCategories,
          eq(warehouseCaseModels.categoryId, warehouseCategories.id),
        )
        .leftJoin(warehouses, eq(warehouseCases.warehouseId, warehouses.id)),
      db
        .select({
          id: warehouseItemModels.id,
          name: warehouseItemModels.name,
          brand: warehouseItemModels.brand,
          modelCode: warehouseItemModels.modelCode,
          trackByAsset: warehouseItemModels.trackByAsset,
          bulkStockQuantity: warehouseItemModels.bulkStockQuantity,
          description: warehouseItemModels.description,
          weightKg: warehouseItemModels.weightKg,
          heightCm: warehouseItemModels.heightCm,
          lengthCm: warehouseItemModels.lengthCm,
          widthCm: warehouseItemModels.widthCm,
          categoryName: warehouseCategories.name,
          warehouseName: warehouses.name,
        })
        .from(warehouseItemModels)
        .innerJoin(
          warehouseCategories,
          eq(warehouseItemModels.categoryId, warehouseCategories.id),
        )
        .leftJoin(
          warehouses,
          eq(warehouseItemModels.warehouseId, warehouses.id),
        ),
      db
        .select({
          assetCode: warehouseAssets.assetCode,
          itemModelId: warehouseAssets.itemModelId,
          status: warehouseAssets.status,
          serialNumber: warehouseAssets.serialNumber,
          notes: warehouseAssets.notes,
          caseCode: warehouseCases.caseCode,
        })
        .from(warehouseAssets)
        .leftJoin(warehouseCases, eq(warehouseAssets.caseId, warehouseCases.id)),
      db
        .select({
          id: warehouseBundles.id,
          code: warehouseBundles.code,
          name: warehouseBundles.name,
          description: warehouseBundles.description,
          isActive: warehouseBundles.isActive,
          categoryName: warehouseCategories.name,
        })
        .from(warehouseBundles)
        .leftJoin(
          warehouseCategories,
          eq(warehouseBundles.categoryId, warehouseCategories.id),
        ),
      db
        .select({
          bundleId: warehouseBundleItems.bundleId,
          quantity: warehouseBundleItems.quantity,
          caseModelId: warehouseBundleItems.caseModelId,
          itemModelId: warehouseBundleItems.itemModelId,
          caseModelName: warehouseCaseModels.name,
          itemModelName: warehouseItemModels.name,
        })
        .from(warehouseBundleItems)
        .leftJoin(
          warehouseCaseModels,
          eq(warehouseBundleItems.caseModelId, warehouseCaseModels.id),
        )
        .leftJoin(
          warehouseItemModels,
          eq(warehouseBundleItems.itemModelId, warehouseItemModels.id),
        ),
    ]);

  const modelById = new Map(modelRows.map((row) => [row.id, row]));

  const sortedCases = [...caseRows].sort((left, right) =>
    compareNumericCodes(left.caseCode, right.caseCode),
  );
  const sortedAssets = [...assetRows].sort((left, right) =>
    compareNumericCodes(left.assetCode, right.assetCode),
  );
  const sortedBundles = [...bundleRows].sort((left, right) =>
    compareNumericCodes(left.code, right.code),
  );

  const firstCaseCodeByModelId = new Map<string, string>();
  for (const row of sortedCases) {
    if (!firstCaseCodeByModelId.has(row.caseModelId)) {
      firstCaseCodeByModelId.set(row.caseModelId, row.caseCode);
    }
  }
  const firstAssetCodeByModelId = new Map<string, string>();
  for (const row of sortedAssets) {
    if (!firstAssetCodeByModelId.has(row.itemModelId)) {
      firstAssetCodeByModelId.set(row.itemModelId, row.assetCode);
    }
  }

  const caseRecords: ExportRecord[] = sortedCases.map((row) => ({
    type: 'CASE',
    code: row.caseCode,
    unitName: row.warehouseName ?? '',
    name: row.caseModelName,
    category: row.categoryName,
    brand: '',
    modelCode: '',
    quantity: '1',
    stockQuantity: '',
    trackByAsset: '',
    serialNumber: row.serialNumber ?? '',
    caseRef: '',
    status: row.status,
    weight: decimalText(row.tareWeightKg),
    height: decimalText(row.heightCm),
    width: decimalText(row.widthCm),
    length: decimalText(row.lengthCm),
    notes: row.notes ?? row.description ?? '',
    kitItem: '',
    kitItemType: '',
  }));

  const equipmentRecords: ExportRecord[] = sortedAssets.map((row) => {
    const model = modelById.get(row.itemModelId);
    return {
      type: 'EQUIPAMENTO',
      code: row.assetCode,
      unitName: model?.warehouseName ?? '',
      name: model?.name ?? '',
      category: model?.categoryName ?? '',
      brand: model?.brand ?? '',
      modelCode: model?.modelCode ?? '',
      quantity: '1',
      stockQuantity: '',
      trackByAsset: 'SIM',
      serialNumber: row.serialNumber ?? '',
      caseRef: row.caseCode ?? '',
      status: row.status,
      weight: decimalText(model?.weightKg ?? null),
      height: decimalText(model?.heightCm ?? null),
      width: decimalText(model?.widthCm ?? null),
      length: decimalText(model?.lengthCm ?? null),
      notes: row.notes ?? model?.description ?? '',
      kitItem: '',
      kitItemType: '',
    };
  });

  for (const model of [...modelRows].sort((left, right) =>
    left.name.localeCompare(right.name, 'pt-BR'),
  )) {
    if (model.trackByAsset) continue;
    equipmentRecords.push({
      type: 'EQUIPAMENTO',
      code: '',
      unitName: model.warehouseName ?? '',
      name: model.name,
      category: model.categoryName,
      brand: model.brand ?? '',
      modelCode: model.modelCode ?? '',
      quantity: '1',
      stockQuantity: String(model.bulkStockQuantity),
      trackByAsset: 'NÃO',
      serialNumber: '',
      caseRef: '',
      status: '',
      weight: decimalText(model.weightKg),
      height: decimalText(model.heightCm),
      width: decimalText(model.widthCm),
      length: decimalText(model.lengthCm),
      notes: model.description ?? '',
      kitItem: '',
      kitItemType: '',
    });
  }

  const itemsByBundle = new Map<string, typeof bundleItemRows>();
  for (const item of bundleItemRows) {
    const list = itemsByBundle.get(item.bundleId) ?? [];
    list.push(item);
    itemsByBundle.set(item.bundleId, list);
  }

  const kitRecords: ExportRecord[] = [];
  for (const bundle of sortedBundles) {
    const items = [...(itemsByBundle.get(bundle.id) ?? [])].sort((left, right) => {
      const leftType = left.caseModelId ? 'CASE' : 'EQUIPAMENTO';
      const rightType = right.caseModelId ? 'CASE' : 'EQUIPAMENTO';
      if (leftType !== rightType) return leftType.localeCompare(rightType);
      const leftName = left.caseModelName ?? left.itemModelName ?? '';
      const rightName = right.caseModelName ?? right.itemModelName ?? '';
      return leftName.localeCompare(rightName, 'pt-BR');
    });
    const base: ExportRecord = {
      type: 'KIT',
      code: bundle.code,
      unitName: '',
      name: bundle.name,
      category: bundle.categoryName ?? '',
      brand: '',
      modelCode: '',
      quantity: '1',
      stockQuantity: '',
      trackByAsset: '',
      serialNumber: '',
      caseRef: '',
      status: bundle.isActive ? 'ATIVO' : 'INATIVO',
      weight: '',
      height: '',
      width: '',
      length: '',
      notes: bundle.description ?? '',
      kitItem: '',
      kitItemType: '',
    };
    if (items.length === 0) {
      kitRecords.push(base);
      continue;
    }
    for (const item of items) {
      let kitItem = '';
      let kitItemType: '' | 'CASE' | 'EQUIPAMENTO' = '';
      if (item.caseModelId) {
        kitItemType = 'CASE';
        kitItem =
          firstCaseCodeByModelId.get(item.caseModelId) ??
          item.caseModelName ??
          '';
      } else if (item.itemModelId) {
        kitItemType = 'EQUIPAMENTO';
        kitItem =
          firstAssetCodeByModelId.get(item.itemModelId) ??
          item.itemModelName ??
          '';
      }
      kitRecords.push({
        ...base,
        quantity: String(item.quantity),
        kitItem,
        kitItemType,
      });
    }
  }

  const quantityModelsCount = modelRows.filter(
    (model) => !model.trackByAsset,
  ).length;

  return {
    caseRecords,
    equipmentRecords,
    kitRecords,
    counts: {
      casesCount: caseRecords.length,
      equipmentModelsCount:
        new Set(sortedAssets.map((row) => row.itemModelId)).size +
        quantityModelsCount,
      equipmentUnitsCount: sortedAssets.length,
      kitsCount: sortedBundles.length,
      kitItemsCount: bundleItemRows.length,
    },
  };
}

async function buildXlsx(
  sheets: Array<{ name: string; rows: ExportRecord[] }>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PortalONE';
  workbook.lastModifiedBy = 'PortalONE';
  workbook.created = new Date();
  workbook.modified = new Date();

  for (const sheet of sheets) {
    const worksheet = workbook.addWorksheet(sheet.name, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    WAREHOUSE_IMPORT_HEADERS.forEach((_, index) => {
      worksheet.getColumn(index + 1).width =
        WAREHOUSE_IMPORT_COLUMN_WIDTHS[index] ?? 16;
    });

    const headerRow = worksheet.addRow([...WAREHOUSE_IMPORT_HEADERS]);
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FF18181B' }, size: 11 };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF59E0B' },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'left',
        wrapText: true,
      };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFB45309' } },
      };
    });

    for (const record of sheet.rows) {
      const addedRow = worksheet.addRow(recordCells(record));
      addedRow.eachCell((cell) => {
        cell.font = { color: { argb: 'FF27272A' }, size: 10 };
        cell.alignment = { vertical: 'middle', wrapText: true };
      });
    }

    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: WAREHOUSE_IMPORT_HEADERS.length },
    };
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function buildCsv(rows: ExportRecord[]): Buffer {
  const lines = [
    WAREHOUSE_IMPORT_HEADERS.map(csvEscape).join(';'),
    ...rows.map((record) => recordCells(record).map(csvEscape).join(';')),
  ];
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

export async function buildWarehouseExport(
  format: WarehouseImportFileFormat,
): Promise<WarehouseExportFile> {
  const data = await loadExportData();
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    return {
      buffer: buildCsv([
        ...data.caseRecords,
        ...data.equipmentRecords,
        ...data.kitRecords,
      ]),
      fileName: `portalone-armazem-${dateStamp}.csv`,
      contentType: 'text/csv; charset=utf-8',
      counts: data.counts,
    };
  }

  const buffer = await buildXlsx([
    { name: 'Cases', rows: data.caseRecords },
    { name: 'Equipamentos', rows: data.equipmentRecords },
    { name: 'Kits de equipamentos', rows: data.kitRecords },
  ]);
  return {
    buffer,
    fileName: `portalone-armazem-${dateStamp}.xlsx`,
    contentType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    counts: data.counts,
  };
}
