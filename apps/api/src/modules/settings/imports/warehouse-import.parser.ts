import ExcelJS from 'exceljs';
import {
  WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES,
  WAREHOUSE_IMPORT_MAX_ROWS,
} from '@portalone/shared';
import { HttpError } from '../../../lib/http-error.js';

export type WarehouseImportField =
  | 'type'
  | 'code'
  | 'unit'
  | 'name'
  | 'category'
  | 'brand'
  | 'modelCode'
  | 'quantity'
  | 'stockQuantity'
  | 'trackByAsset'
  | 'equipmentMode'
  | 'serialNumber'
  | 'caseRef'
  | 'notes'
  | 'status'
  | 'weight'
  | 'height'
  | 'width'
  | 'length'
  | 'kitItem'
  | 'kitItemType';

export type ParsedWarehouseImportRow = {
  rowNumber: number;
  sheetName?: string;
  cells: Partial<Record<WarehouseImportField, string>>;
};

export type ParsedWarehouseImportFile = {
  fileFormat: 'xlsx' | 'csv';
  rows: ParsedWarehouseImportRow[];
};

const FIELD_ALIASES: Record<WarehouseImportField, string[]> = {
  type: [
    'tipo',
    'type',
    'tipo do registro',
    'tipo de registro',
    'tipo da linha',
    'tipo de linha',
    'tipo do cadastro',
    'tipo cadastro',
    'entity type',
  ],
  code: [
    'codigo',
    'code',
    'codigo identificador',
    'identificador',
    'codigo do item',
    'codigo item',
    'codigo do equipamento',
    'codigo equipamento',
  ],
  unit: [
    'unidade',
    'unidade de armazem',
    'unidade armazem',
    'unidade do armazem',
    'armazem',
    'unit',
    'warehouse',
  ],
  name: [
    'nome',
    'name',
    'titulo',
    'title',
    'nome do modelo',
    'nome do equipamento',
    'nome do item',
    'nome do case',
    'equipamento',
  ],
  category: ['categoria', 'category', 'setor', 'categoria setor', 'categoria ou setor'],
  brand: ['marca', 'brand', 'fabricante', 'manufacturer'],
  modelCode: [
    'codigo do modelo',
    'codigo modelo',
    'modelo codigo',
    'model code',
    'codigo de modelo',
  ],
  quantity: [
    'quantidade',
    'qtd',
    'qtde',
    'quantity',
    'unidades',
    'quantidade unidades',
    'qtd unidades',
    'quantidade de unidades',
  ],
  stockQuantity: [
    'quantidade em estoque',
    'quantidade estoque',
    'qtd em estoque',
    'qtd estoque',
    'estoque',
    'estoque quantidade',
    'quantidade em estoque total',
    'stock quantity',
    'stock',
  ],
  trackByAsset: [
    'controle por codigo individual',
    'controle por codigo',
    'controle individual',
    'codigo individual',
    'controlado por codigo individual',
    'track by asset',
    'controle',
  ],
  equipmentMode: [
    'enquadramento',
    'enquadramento operacional',
    'modo do equipamento',
    'equipment mode',
  ],
  serialNumber: [
    'numero de serie',
    'numero serie',
    'serial',
    'serial number',
    'ns',
    'sn',
  ],
  caseRef: [
    'codigo do case',
    'codigo case',
    'case',
    'case code',
    'codigo do case vinculado',
    'case vinculado',
    'codigo case vinculado',
  ],
  notes: ['observacoes', 'observacao', 'obs', 'descricao', 'description', 'notes'],
  status: ['status', 'situacao'],
  weight: [
    'peso',
    'peso kg',
    'peso em kg',
    'peso de tara',
    'peso de tara kg',
    'peso tara kg',
    'tare weight kg',
    'tare kg',
  ],
  height: ['altura', 'altura cm', 'altura em cm', 'height cm'],
  width: ['largura', 'largura cm', 'largura em cm', 'width cm'],
  length: [
    'comprimento',
    'comprimento cm',
    'comprimento em cm',
    'profundidade',
    'profundidade cm',
    'length cm',
  ],
  kitItem: [
    'item do kit',
    'item kit',
    'item do kit referencia',
    'referencia item',
    'referencia do item',
    'item referencia',
    'codigo nome do item',
    'codigo ou nome do item',
    'codigo e nome do item',
    'codigo nome item',
    'codigo do item do kit',
    'nome do item do kit',
  ],
  kitItemType: [
    'tipo do item',
    'tipo de item',
    'tipo item',
    'item tipo',
    'tipo do item do kit',
    'tipo item do kit',
    'tipo do componente',
  ],
};

export function normalizeImportKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const ALIAS_TO_FIELD = new Map<string, WarehouseImportField>();
for (const [field, aliases] of Object.entries(FIELD_ALIASES) as Array<
  [WarehouseImportField, string[]]
>) {
  for (const alias of aliases) {
    ALIAS_TO_FIELD.set(normalizeImportKey(alias), field);
  }
}

function emptyCellToNull(value: string | undefined): string | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function excelValueToString(value: unknown, depth = 0): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return Number.isFinite(value as number) || typeof value === 'boolean'
      ? String(value)
      : '';
  }
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (depth > 4 || typeof value !== 'object') return '';

  const record = value as Record<string, unknown>;
  if (Array.isArray(record.richText)) {
    return record.richText
      .map((part) => {
        if (typeof part === 'object' && part !== null && 'text' in part) {
          const text = (part as { text?: unknown }).text;
          return typeof text === 'string' ? text : '';
        }
        return '';
      })
      .join('');
  }
  if ('result' in record) return excelValueToString(record.result, depth + 1);
  if (typeof record.text === 'string') return record.text;
  if (record.text && typeof record.text === 'object') {
    return excelValueToString(record.text, depth + 1);
  }
  return '';
}

function mapHeaders(headerValues: string[]): {
  fieldByColumn: Map<number, WarehouseImportField>;
  mappedFields: Set<WarehouseImportField>;
} {
  const fieldByColumn = new Map<number, WarehouseImportField>();
  const mappedFields = new Set<WarehouseImportField>();
  for (let index = 0; index < headerValues.length; index += 1) {
    const normalized = normalizeImportKey(headerValues[index] ?? '');
    if (!normalized) continue;
    const field = ALIAS_TO_FIELD.get(normalized);
    if (!field || mappedFields.has(field)) continue;
    mappedFields.add(field);
    fieldByColumn.set(index, field);
  }
  return { fieldByColumn, mappedFields };
}

function defaultTypeFromSheetName(sheetName: string): string | null {
  const key = normalizeImportKey(sheetName);
  if (key === 'cases' || key === 'case') return 'CASE';
  if (
    key === 'equipamentos' ||
    key === 'equipamento' ||
    key === 'equipment'
  ) {
    return 'EQUIPAMENTO';
  }
  if (
    key === 'kits' ||
    key === 'kit' ||
    key === 'kits de equipamentos' ||
    key === 'kit de equipamentos' ||
    key === 'kits de equipamento' ||
    key === 'kit de equipamento'
  ) {
    return 'KIT';
  }
  return null;
}

function headersErrorMessage(sheetLabel: string): string {
  return `A ${sheetLabel} deve conter a coluna Nome e a coluna Tipo (CASE, EQUIPAMENTO ou KIT), ou usar o nome da aba Cases/Equipamentos/Kits de equipamentos.`;
}

export async function parseWarehouseImportFile(
  buffer: Buffer,
  filename: string,
): Promise<ParsedWarehouseImportFile> {
  if (buffer.length === 0) {
    throw new HttpError(
      400,
      'IMPORT_EMPTY_FILE',
      'O arquivo está vazio. Selecione uma planilha .xlsx ou .csv.',
    );
  }

  if (buffer.length > WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES) {
    throw new HttpError(
      400,
      'IMPORT_FILE_TOO_LARGE',
      `O arquivo deve ter no máximo ${Math.round(
        WAREHOUSE_IMPORT_MAX_FILE_SIZE_BYTES / (1024 * 1024),
      )} MB.`,
    );
  }

  const baseName = (filename.split(/[\\/]/).pop() ?? '').trim();
  const lowerName = baseName.toLowerCase();
  const fileFormat: 'xlsx' | 'csv' = lowerName.endsWith('.xlsx')
    ? 'xlsx'
    : lowerName.endsWith('.csv')
      ? 'csv'
      : (() => {
          throw new HttpError(
            400,
            'IMPORT_UNSUPPORTED_FILE',
            'Extensão não suportada. Envie um arquivo .xlsx ou .csv.',
          );
        })();

  return fileFormat === 'xlsx'
    ? parseXlsxFile(buffer)
    : parseCsvFile(buffer);
}

async function parseXlsxFile(buffer: Buffer): Promise<ParsedWarehouseImportFile> {
  const isZipSignature =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    [0x03, 0x05, 0x07].includes(buffer[2] ?? -1);
  if (!isZipSignature) {
    throw new HttpError(
      400,
      'IMPORT_INVALID_FILE',
      'O arquivo .xlsx está corrompido ou não é uma planilha Excel válida.',
    );
  }

  const workbook = new ExcelJS.Workbook();
  try {
    const workbookBuffer = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ) as ArrayBuffer;
    await workbook.xlsx.load(workbookBuffer);
  } catch {
    throw new HttpError(
      400,
      'IMPORT_INVALID_FILE',
      'O arquivo .xlsx está corrompido ou não é uma planilha Excel válida.',
    );
  }

  const rows: ParsedWarehouseImportRow[] = [];
  const sheetCount = workbook.worksheets.length;

  for (const sheet of workbook.worksheets) {
    const sheetRows: Array<{ rowNumber: number; values: string[] }> = [];
    let maxColumns = 0;

    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const columnCount = Math.min(row.cellCount, 80);
      maxColumns = Math.max(maxColumns, columnCount);
      const values: string[] = [];
      for (let column = 1; column <= columnCount; column += 1) {
        values.push(excelValueToString(row.getCell(column).value));
      }
      if (values.some((value) => value.trim().length > 0)) {
        sheetRows.push({ rowNumber, values });
      }
    });

    if (sheetRows.length === 0) continue;

    const header = sheetRows[0];
    if (!header) continue;
    const paddedHeader = Array.from({ length: maxColumns }, (_, index) =>
      header.values[index] ?? '',
    );
    const { fieldByColumn, mappedFields } = mapHeaders(paddedHeader);
    const sheetDefaultType = defaultTypeFromSheetName(sheet.name);

    if (!mappedFields.has('name')) {
      throw new HttpError(
        400,
        'IMPORT_INVALID_HEADERS',
        headersErrorMessage(`aba "${sheet.name}"`),
      );
    }
    if (!mappedFields.has('type') && !sheetDefaultType) {
      throw new HttpError(
        400,
        'IMPORT_INVALID_HEADERS',
        headersErrorMessage(`aba "${sheet.name}"`),
      );
    }

    const dataRows = sheetRows.slice(1);
    for (const row of dataRows) {
      const cells: Partial<Record<WarehouseImportField, string>> = {};
      for (const [columnIndex, field] of fieldByColumn.entries()) {
        const value = emptyCellToNull(row.values[columnIndex]);
        if (value !== null) cells[field] = value;
      }
      if (!cells.type && sheetDefaultType) {
        cells.type = sheetDefaultType;
      }
      rows.push({
        rowNumber: row.rowNumber,
        ...(sheetCount > 1 ? { sheetName: sheet.name } : {}),
        cells,
      });
    }
  }

  if (rows.length === 0) {
    throw new HttpError(
      400,
      'IMPORT_EMPTY_FILE',
      'A planilha não contém linhas para importar.',
    );
  }
  if (rows.length > WAREHOUSE_IMPORT_MAX_ROWS) {
    throw new HttpError(
      400,
      'IMPORT_TOO_MANY_ROWS',
      `A planilha deve ter no máximo ${WAREHOUSE_IMPORT_MAX_ROWS} linhas de dados.`,
    );
  }

  return { fileFormat: 'xlsx', rows };
}

type CsvRecord = { values: string[]; lineNumber: number };

function detectCsvDelimiter(text: string): ';' | ',' {
  const firstLine =
    text
      .split(/\r?\n/)
      .find((line) => line.trim().length > 0) ?? '';
  let semicolons = 0;
  let commas = 0;
  let inQuotes = false;
  for (let index = 0; index < firstLine.length; index += 1) {
    const char = firstLine[index];
    if (char === '"') {
      if (inQuotes && firstLine[index + 1] === '"') {
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && char === ';') {
      semicolons += 1;
    } else if (!inQuotes && char === ',') {
      commas += 1;
    }
  }
  return semicolons >= commas && semicolons > 0 ? ';' : ',';
}

function parseCsvRecords(text: string, delimiter: ';' | ','): CsvRecord[] {
  const records: CsvRecord[] = [];
  let values: string[] = [];
  let field = '';
  let inQuotes = false;
  let lineNumber = 1;
  let recordLine = 1;
  let index = 0;

  const finishRecord = () => {
    values.push(field);
    field = '';
    if (values.some((value) => value.trim().length > 0)) {
      records.push({ values, lineNumber: recordLine });
    }
    values = [];
  };

  while (index < text.length) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        inQuotes = false;
        index += 1;
        continue;
      }
      if (char === '\r') {
        if (text[index + 1] === '\n') index += 1;
        field += '\n';
        lineNumber += 1;
        index += 1;
        continue;
      }
      if (char === '\n') {
        field += '\n';
        lineNumber += 1;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }

    if (char === '"' && field.length === 0) {
      inQuotes = true;
      index += 1;
      continue;
    }
    if (char === delimiter) {
      values.push(field);
      field = '';
      index += 1;
      continue;
    }
    if (char === '\r' || char === '\n') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      finishRecord();
      lineNumber += 1;
      recordLine = lineNumber;
      index += 1;
      continue;
    }
    field += char;
    index += 1;
  }

  if (inQuotes) {
    throw new HttpError(
      400,
      'IMPORT_INVALID_FILE',
      'O arquivo .csv contém aspas não fechadas.',
    );
  }
  if (field.length > 0 || values.length > 0) {
    finishRecord();
  }
  return records;
}

function parseCsvFile(buffer: Buffer): ParsedWarehouseImportFile {
  if (buffer.includes(0)) {
    throw new HttpError(
      400,
      'IMPORT_INVALID_FILE',
      'O arquivo .csv não está em texto UTF-8 válido.',
    );
  }

  let text = buffer.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  if (text.trim().length === 0) {
    throw new HttpError(
      400,
      'IMPORT_EMPTY_FILE',
      'O arquivo está vazio. Selecione uma planilha .xlsx ou .csv.',
    );
  }

  const delimiter = detectCsvDelimiter(text);
  const records = parseCsvRecords(text, delimiter);
  if (records.length === 0) {
    throw new HttpError(
      400,
      'IMPORT_EMPTY_FILE',
      'O arquivo não contém linhas para importar.',
    );
  }

  const header = records[0];
  if (!header) {
    throw new HttpError(
      400,
      'IMPORT_EMPTY_FILE',
      'O arquivo não contém linhas para importar.',
    );
  }
  const { fieldByColumn, mappedFields } = mapHeaders(header.values);
  if (!mappedFields.has('name') || !mappedFields.has('type')) {
    throw new HttpError(
      400,
      'IMPORT_INVALID_HEADERS',
      headersErrorMessage('planilha CSV'),
    );
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length === 0) {
    throw new HttpError(
      400,
      'IMPORT_EMPTY_FILE',
      'A planilha não contém linhas para importar.',
    );
  }
  if (dataRecords.length > WAREHOUSE_IMPORT_MAX_ROWS) {
    throw new HttpError(
      400,
      'IMPORT_TOO_MANY_ROWS',
      `A planilha deve ter no máximo ${WAREHOUSE_IMPORT_MAX_ROWS} linhas de dados.`,
    );
  }

  const rows: ParsedWarehouseImportRow[] = dataRecords.map((record) => {
    const cells: Partial<Record<WarehouseImportField, string>> = {};
    for (const [columnIndex, field] of fieldByColumn.entries()) {
      const value = emptyCellToNull(record.values[columnIndex]);
      if (value !== null) cells[field] = value;
    }
    return { rowNumber: record.lineNumber, cells };
  });

  return { fileFormat: 'csv', rows };
}
