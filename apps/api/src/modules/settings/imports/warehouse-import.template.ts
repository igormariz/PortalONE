import ExcelJS from 'exceljs';
import type { WarehouseImportFileFormat } from '@portalone/shared';

export const WAREHOUSE_IMPORT_HEADERS = [
  'Tipo',
  'Código',
  'Unidade',
  'Nome',
  'Categoria',
  'Marca',
  'Código do Modelo',
  'Quantidade',
  'Quantidade em Estoque',
  'Controle por Código Individual',
  'Número de Série',
  'Código do Case',
  'Status',
  'Peso (kg)',
  'Altura (cm)',
  'Largura (cm)',
  'Comprimento (cm)',
  'Observações',
  'Item do Kit',
  'Tipo do Item',
] as const;

const TEMPLATE_SAMPLE_ROWS: string[][] = [
  [
    'CASE',
    '00001',
    'Unidade Central',
    'Case de Som Principal',
    'Áudio',
    '',
    '',
    '1',
    '',
    '',
    '',
    '',
    'DISPONIVEL',
    '8,5',
    '65',
    '45',
    '55',
    'Case para transporte de equipamentos de áudio.',
    '',
    '',
  ],
  [
    'EQUIPAMENTO',
    '',
    'Unidade Central',
    'Caixa Ativa 15',
    'Áudio',
    'Marca Exemplo',
    '',
    '2',
    '',
    'SIM',
    '',
    '00001',
    'DISPONIVEL',
    '18,5',
    '70',
    '45',
    '45',
    'Equipamento vinculado ao Case.',
    '',
    '',
  ],
  [
    'EQUIPAMENTO',
    '',
    'Unidade Central',
    'Cabo Powercon 10m',
    'Áudio',
    'Marca Exemplo',
    '',
    '1',
    '25',
    'NÃO',
    '',
    '',
    'DISPONIVEL',
    '1,2',
    '',
    '',
    '',
    'Modelo controlado por quantidade em estoque.',
    '',
    '',
  ],
  [
    'EQUIPAMENTO',
    '',
    'Unidade Central',
    'Microfone Sem Fio',
    'Áudio',
    'Marca Exemplo',
    '',
    '1',
    '',
    'SIM',
    '',
    '',
    'DISPONIVEL',
    '0,9',
    '25',
    '8',
    '8',
    'Equipamento avulso.',
    '',
    '',
  ],
  [
    'KIT',
    '',
    '',
    'Kit Som Completo',
    'Áudio',
    '',
    '',
    '1',
    '',
    '',
    '',
    '',
    'ATIVO',
    '',
    '',
    '',
    '',
    'Kit para eventos com Case e microfone sem fio.',
    '00001',
    'CASE',
  ],
  [
    'KIT',
    '',
    '',
    'Kit Som Completo',
    'Áudio',
    '',
    '',
    '1',
    '',
    '',
    '',
    '',
    'ATIVO',
    '',
    '',
    '',
    '',
    'Kit para eventos com Case e microfone sem fio.',
    'Microfone Sem Fio',
    'EQUIPAMENTO',
  ],
];

export const WAREHOUSE_IMPORT_COLUMN_WIDTHS = [
  14, 18, 20, 32, 16, 18, 18, 12, 16, 20, 18, 18, 14, 10, 10, 10, 13, 42, 24, 16,
];

function csvEscape(value: string): string {
  if (/[";\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export type WarehouseImportTemplateFile = {
  buffer: Buffer;
  fileName: string;
  contentType: string;
};

export async function buildWarehouseImportTemplate(
  format: WarehouseImportFileFormat,
): Promise<WarehouseImportTemplateFile> {
  if (format === 'csv') {
    const lines = [
      WAREHOUSE_IMPORT_HEADERS.map(csvEscape).join(';'),
      ...TEMPLATE_SAMPLE_ROWS.map((row) => row.map(csvEscape).join(';')),
    ];
    return {
      buffer: Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8'),
      fileName: 'modelo-importacao-armazem.csv',
      contentType: 'text/csv; charset=utf-8',
    };
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PortalONE';
  workbook.lastModifiedBy = 'PortalONE';
  workbook.created = new Date();
  workbook.modified = new Date();

  const worksheet = workbook.addWorksheet('Equipamentos, Cases e Kits', {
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
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFB45309' } },
    };
  });

  for (const row of TEMPLATE_SAMPLE_ROWS) {
    const addedRow = worksheet.addRow(row);
    addedRow.height = 22;
    addedRow.eachCell((cell) => {
      cell.font = { color: { argb: 'FF27272A' }, size: 10 };
      cell.alignment = { vertical: 'middle', wrapText: true };
      cell.border = {
        bottom: { style: 'hair', color: { argb: 'FFE4E4E7' } },
      };
    });
  }

  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: WAREHOUSE_IMPORT_HEADERS.length },
  };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    fileName: 'modelo-importacao-armazem.xlsx',
    contentType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
}
