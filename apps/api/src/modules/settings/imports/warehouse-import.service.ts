import type {
  WarehouseImportDuplicateStrategy,
  WarehouseImportExecuteResponse,
  WarehouseImportFileFormat,
  WarehouseImportPreviewResponse,
} from '@portalone/shared';
import {
  warehouseImportExecuteResponseSchema,
  warehouseImportPreviewResponseSchema,
} from '@portalone/shared';
import { sql } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { HttpError } from '../../../lib/http-error.js';
import type { ParsedWarehouseImportFile } from './warehouse-import.parser.js';
import {
  applyWarehouseImportPlan,
  buildWarehouseImportPlan,
} from './warehouse-import.planner.js';
import {
  buildWarehouseImportTemplate,
  type WarehouseImportTemplateFile,
} from './warehouse-import.template.js';

export async function previewWarehouseImport(input: {
  parsed: ParsedWarehouseImportFile;
  fileName: string;
  duplicateStrategy: WarehouseImportDuplicateStrategy;
}): Promise<WarehouseImportPreviewResponse> {
  const plan = await buildWarehouseImportPlan(db, input.parsed, {
    duplicateStrategy: input.duplicateStrategy,
  });
  return warehouseImportPreviewResponseSchema.parse({
    fileName: input.fileName,
    fileFormat: input.parsed.fileFormat,
    totalRows: plan.previewRows.length,
    summary: plan.summary,
    rows: plan.previewRows,
  });
}

export async function executeWarehouseImport(input: {
  parsed: ParsedWarehouseImportFile;
  fileName: string;
  duplicateStrategy: WarehouseImportDuplicateStrategy;
  ignoreInvalidRows: boolean;
  actorUserId: string;
}): Promise<WarehouseImportExecuteResponse> {
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('warehouse_import'))`,
    );
    const plan = await buildWarehouseImportPlan(tx, input.parsed, {
      duplicateStrategy: input.duplicateStrategy,
    });

    if (plan.summary.errorCount > 0 && !input.ignoreInvalidRows) {
      const invalidRows = plan.previewRows.filter(
        (row) => row.action === 'ERROR',
      );
      throw new HttpError(
        400,
        'IMPORT_HAS_ERRORS',
        `O arquivo contém ${invalidRows.length} linha(s) com erro. Corrija o arquivo ou marque a opção para ignorar linhas inválidas.`,
        {
          summary: plan.summary,
          errors: invalidRows.slice(0, 100),
        },
      );
    }

    await applyWarehouseImportPlan(tx, plan, input.actorUserId);

    const skippedRows = plan.previewRows.filter(
      (row) => row.action === 'SKIP',
    );
    const ignoredRows = input.ignoreInvalidRows
      ? plan.previewRows.filter((row) => row.action === 'ERROR')
      : [];
    return warehouseImportExecuteResponseSchema.parse({
      fileName: input.fileName,
      fileFormat: input.parsed.fileFormat,
      duplicateStrategy: input.duplicateStrategy,
      ignoreInvalidRows: input.ignoreInvalidRows,
      summary: {
        casesCreated: plan.casePlans.filter(
          (item) => item.action === 'CREATE',
        ).length,
        casesUpdated: plan.casePlans.filter(
          (item) => item.action === 'UPDATE',
        ).length,
        casesSkipped: plan.casePlans.filter((item) => item.action === 'SKIP')
          .length,
        equipmentModelsCreated: plan.itemModelPlans.filter(
          (item) => item.shouldCreate,
        ).length,
        equipmentModelsUpdated: plan.itemModelPlans.filter(
          (item) => item.shouldUpdate,
        ).length,
        equipmentUnitsCreated: plan.summary.equipmentUnitsToCreate,
        equipmentSkipped: plan.summary.equipmentToSkip,
        linksCreated: plan.summary.linksToCreate,
        kitsCreated: plan.kitPlans.filter((item) => item.action === 'CREATE')
          .length,
        kitsUpdated: plan.kitPlans.filter((item) => item.action === 'UPDATE')
          .length,
        kitsSkipped: plan.kitPlans.filter((item) => item.action === 'SKIP')
          .length,
        kitItemsCreated: plan.kitPlans
          .filter((item) => item.action !== 'SKIP')
          .reduce((total, item) => total + item.items.length, 0),
        invalidRowsIgnored: input.ignoreInvalidRows
          ? plan.summary.errorCount
          : 0,
      },
      skippedRows,
      ignoredRows,
    });
  });

  return result;
}

export async function getWarehouseImportTemplate(
  format: WarehouseImportFileFormat,
): Promise<WarehouseImportTemplateFile> {
  return buildWarehouseImportTemplate(format);
}
